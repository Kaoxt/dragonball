"""Apply the reviewed Baby Saga batch to an existing OCG checkout, offline."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import contextlib
import gzip
import io
import json
import os
from pathlib import Path
import shutil
import tempfile

from PIL import Image
from render_fronts import foil_front, lossless, native_render, normalized_art, regular_front, sha, write_png

ROOT = Path('tools/card-corrections/v3-gt-baby-batch-04')
CAT = 'public/cards/catalog.js'
TEST = 'tests/gt-baby-batch-04.test.js'
HELP = 'tests/helpers/pre-gt-baby-batch-04.js'
BUNDLE = Path(__file__).resolve().parent


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def under(root, rel):
    rel = Path(rel)
    path = root / rel
    if rel.is_absolute() or '..' in rel.parts or not path.resolve().is_relative_to(root.resolve()):
        raise ValueError(f'Invalid batch path {rel}')
    return path


def checked(path, expect=None):
    data = path.read_bytes()
    if expect is not None and sha(data) != expect:
        raise ValueError(f'Checksum mismatch for {path}')
    return data


def replace_card(source, card_id, changes):
    marker = '    "id": "' + card_id + '"'
    if source.count(marker) != 1:
        raise ValueError(f'Expected exactly one existing card {card_id}')
    pos = source.index(marker)
    start = source.rindex('\n  {\n', 0, pos) + 3
    card, size = json.JSONDecoder().raw_decode(source, start)
    for key, edit in changes.items():
        if (key in card) != edit['beforePresent'] or card.get(key) != edit['before']:
            raise ValueError(f'Newer catalog edit for {card_id} / {key}')
        if edit['afterPresent']:
            card[key] = edit['after']
        else:
            card.pop(key)
    row = json.dumps(card, ensure_ascii=False, indent=2).replace('\n', '\n  ')
    return source[:start] + row + source[size:]


def once(source, needle, replacement):
    if source.count(needle) != 1:
        raise ValueError(f'Unrecognized revision chain near {needle}. Check for a newer integration.')
    return source.replace(needle, replacement)


def stage_file(stage, rel, data):
    dest = under(stage, rel)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return str(rel)


def prior_test(repo):
    for name in ['gt-baby-batch-03', 'gt-baby-batch-02-review', 'gt-portrait-pur', 'gt-personality-placement']:
        helper = f'tests/helpers/pre-{name}.js'
        if under(repo, helper).is_file():
            return helper, f'tests/{name}.test.js'
    raise ValueError('Missing the GT historical test chain')


def python_history(repo):
    path = 'tools/test_card_type_references.py'
    source = checked(under(repo, path)).decode()
    marker = '        def before_portrait(name):'
    setup = "        batch04_index = ROOT / 'tools/card-corrections/v3-gt-baby-batch-04/integration-files.json'\n        batch04_history = {row['path']: row for row in json.loads(batch04_index.read_text())}\n\n"
    source = once(source, marker, setup + marker)
    chain3 = 'for revision in (batch03_history, batch_history, portrait_history):'
    if chain3 in source:
        return path, once(source, chain3, 'for revision in (batch04_history, batch03_history, batch_history, portrait_history):').encode()
    chain = 'for revision in (batch_history, portrait_history):'
    if chain in source:
        return path, once(source, chain, 'for revision in (batch04_history, batch_history, portrait_history):').encode()
    if 'import gzip' not in source:
        source = once(source, 'import hashlib\n', 'import hashlib\nimport gzip\n')
    previous = """            history = portrait_history.get(name)
            if history is None:
                return current
            self.assertEqual(hashlib.sha256(current).hexdigest(), history['after_sha256'], name)
            self.assertEqual(history['before_encoding'], 'raw')
            previous = (ROOT / history['before_file']).read_bytes()
            self.assertEqual(hashlib.sha256(previous).hexdigest(), history['before_sha256'], name)
            return previous"""
    replacement = """            for revision in (batch04_history, portrait_history):
                history = revision.get(name)
                if history is None:
                    continue
                self.assertEqual(hashlib.sha256(current).hexdigest(), history['after_sha256'], name)
                self.assertIn(history['before_encoding'], ('raw', 'gzip'))
                current = (ROOT / history['before_file']).read_bytes()
                if history['before_encoding'] == 'gzip':
                    current = gzip.decompress(current)
                self.assertEqual(hashlib.sha256(current).hexdigest(), history['before_sha256'], name)
            return current"""
    return path, once(source, previous, replacement).encode()


def integration(repo):
    helper, test = prior_test(repo)
    old = checked(under(repo, helper)).decode()
    hook = "import {beforeGTBabyBatch04} from './pre-gt-baby-batch-04.js';\n"
    updated = {helper: (hook + once(old, 'revisionReader(history);', 'revisionReader(history, beforeGTBabyBatch04);')).encode()}
    old = checked(under(repo, test)).decode()
    old = once(old, "import {catalog} from '../public/cards/catalog.js';", "import {catalog} from './helpers/pre-gt-baby-batch-04.js';")
    old = once(old, "import {readFileSync} from 'node:fs';", "import {readBeforeGTBabyBatch04 as readFileSync} from './helpers/pre-gt-baby-batch-04.js';")
    updated[test] = old.encode()
    for path in ['package.json', 'tools/deployment/artwork-tests.json']:
        old = checked(under(repo, path)).decode()
        needle = test if path == 'package.json' else '  "' + test + '"'
        inserted = TEST + ' ' + needle if path == 'package.json' else '  "' + TEST + '",\n' + needle
        updated[path] = once(old, needle, inserted).encode()
    for path, member in [(HELP, 'history.js'), (TEST, 'verify.test.mjs')]:
        if under(repo, path).exists():
            raise ValueError(f'Unexpected existing revision file {path}')
        updated[path] = checked(under(BUNDLE, member))
    path, content = python_history(repo)
    updated[path] = content
    return updated


def url_changes(card, hashes=None):
    changes = dict(card['updates'])
    for entry in card['exports']:
        code = (hashes or {}).get(entry['field'], entry['sha256'])
        after = entry['path'].removeprefix('public') + '?v=' + code[:12]
        changes[entry['field']] = dict(before=entry['beforeURL'], beforePresent=True, after=after, afterPresent=True)
    return changes


def validate_installed(repo, release, plan_digest, audit_digest):
    if release['batchDigest'] != plan_digest or release['auditDigest'] != audit_digest:
        raise ValueError('A different Batch 04 is already installed')
    checked(under(repo, ROOT / 'printed-review.json'), audit_digest)
    catalog = checked(under(repo, CAT)).decode()
    for card in release['changes']:
        checked(under(repo, card['master']), card['masterSHA256'])
        checked(under(repo, card['art']), card['nativeArtSHA256'])
        for entry in card['exports']:
            checked(under(repo, entry['path']), entry['sha256'])
        changes = url_changes(card)
        marker = '    "id": "'+card['id']+'"'; pos=catalog.index(marker); start=catalog.rindex('\n  {\n',0,pos)+3
        row = json.JSONDecoder().raw_decode(catalog,start)[0]
        if any((key in row)!=v['afterPresent'] or row.get(key)!=v['after'] for key,v in changes.items()):
            raise ValueError('A reviewed catalog field has changed since installation: '+card['id'])
    index = json.loads(checked(under(repo, ROOT/'integration-files.json'), release['historyDigest']))
    for row in index:
        data=checked(under(repo,row['before_file']))
        if row['before_encoding']=='gzip':data=gzip.decompress(data)
        if sha(data)!=row['before_sha256']:raise ValueError('Damaged retained history '+row['path'])


def verify_sources(repo, card):
    checked(under(repo, card['sourceMaster']), card['sourceMasterSHA256'])
    checked(under(repo, card['sourceArt']), card['sourceArtSHA256'])
    for e in card['exports']:
        checked(under(repo, e['path']), e['before'])
    if not card.get('artMember'):
        raise ValueError('A card without approved artwork entered the release: '+card['id'])
    for p in (card['master'],card['art']):
        if under(repo,p).exists():raise ValueError('Existing editable revision '+p)


def backup_version(stage, path, before, after):
    zipped = path == CAT
    member = ROOT/'history'/(sha(before)+Path(path).suffix+('.gz' if zipped else ''))
    content = gzip.compress(before, compresslevel=5, mtime=0) if zipped else before
    stage_file(stage, member, content)
    return dict(path=path, before_file=str(member), before_encoding='gzip' if zipped else 'raw', before_sha256=sha(before), after_sha256=sha(after))


def render_card(repo, stage, card, reuse):
    verify_sources(repo, card)
    master = checked(under(BUNDLE, card['masterMember']), card['masterSHA256'])
    files = [stage_file(stage, card['master'], master)]
    source = normalized_art(checked(under(BUNDLE, card['artMember']), card['artMemberSHA256']))
    if sha(source.tobytes()) != card['artPixelSHA256']:
        raise ValueError('Illustration pixels differ for '+card['id'])
    art_path = under(stage, card['art'])
    write_png(source, art_path)
    files.append(card['art'])
    record = {**card, 'nativeArtSHA256':sha(art_path.read_bytes()), 'exports':[]}
    history=[]
    for scale in (1,2):
        fields = [e for e in card['exports'] if e['width'] == 1060*scale]
        approved = {}
        if reuse is not None:
            for entry in fields:
                candidate = under(reuse, entry['path'])
                if candidate.is_file():
                    data = candidate.read_bytes()
                    if sha(data) == entry['sha256']:
                        approved[entry['field']] = data
        if len(approved) != len(fields):
            normal = next(e for e in fields if 'foil' not in e['field'].lower())
            old = Image.open(io.BytesIO(checked(under(repo,normal['path']),normal['before']))).convert('RGB')
            native = native_render(under(stage,card['master']), 1060*scale)
            front = regular_front(old,native,card['zones'],scale)
        for e in fields:
            before = checked(under(repo,e['path']),e['before'])
            after = approved.get(e['field'])
            if after is None:
                if 'foil' in e['field'].lower():
                    foil = Image.open(io.BytesIO(before)).convert('RGB')
                    result = foil_front(repo/'tools/card-templates/v3',card['finishGroup'],card['personality'],old,front,foil,card['zones'],scale)
                else:
                    result = front
                if sha(result.tobytes()) != e['pixelSHA256']:
                    raise ValueError('Render differs from approved pixels: '+e['path']+' (check Inkscape and the template assets)')
                after = lossless(result)
            files.append(stage_file(stage,e['path'],after))
            retained=backup_version(stage,e['path'],before,after)
            files.append(retained['before_file']);history.append(retained)
            record['exports'].append({**e,'sha256':sha(after)})
    return files, history, record


def apply(repo, stage, plan, digest, audit, jobs, reuse):
    support=integration(repo)
    original={path:sha(under(repo,path).read_bytes()) for path in support if under(repo,path).exists()}
    before=checked(under(repo,CAT));original[CAT]=sha(before)
    templates=stage/'tools/card-templates';templates.parent.mkdir(parents=True,exist_ok=True)
    templates.symlink_to(repo/'tools/card-templates',target_is_directory=True)
    names=[];hist=[];records=[];catalog=before.decode()
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        for files, previous, record in pool.map(lambda c:render_card(repo,stage,c,reuse),plan['changes']):
            names.extend(files);hist.extend(previous);records.append(record)
            catalog=replace_card(catalog,record['id'],url_changes(record))
            for e in record['exports']:original[e['path']]=e['before']
    after=catalog.encode();stored=backup_version(stage,CAT,before,after);hist.append(stored)
    names.extend([stored['before_file'],stage_file(stage,CAT,after)])
    for path, content in support.items():
        if path in original:
            prior = backup_version(stage, path, checked(under(repo,path),original[path]), content)
            hist.append(prior)
            names.append(prior['before_file'])
    index=json_bytes(sorted(hist,key=lambda v:v['path']))
    for path,content in [(ROOT/'integration-files.json',index),(ROOT/'printed-review.json',audit),*support.items()]:
        names.append(stage_file(stage,path,content))
    record=dict(batchDigest=digest,auditDigest=sha(audit),historyDigest=sha(index),reviewed=plan['reviewed'],changes=records)
    names.append(stage_file(stage,ROOT/'release.json',json_bytes(record)))
    names=list(dict.fromkeys(names));restore=stage.parent/'before';done=[];prev={}
    for name in names:
        dst=under(repo,name)
        if name in original:checked(dst,original[name])
        elif dst.exists():raise ValueError('Destination was edited concurrently: '+name)
    try:
        for name in names:
            dst=under(repo,name);dst.parent.mkdir(parents=True,exist_ok=True)
            if dst.exists():
                backup=under(restore,name);backup.parent.mkdir(parents=True,exist_ok=True)
                try:os.link(dst,backup)
                except OSError:shutil.copy2(dst,backup)
                prev[name]=backup
            os.replace(under(stage,name),dst);done.append(name)
    except BaseException:
        for name in reversed(done):
            dst=under(repo,name)
            if name in prev:os.replace(prev[name],dst)
            else:dst.unlink(missing_ok=True)
        raise


@contextlib.contextmanager
def lock(root):
    import fcntl
    fd=os.open(root,os.O_RDONLY)
    try:
        fcntl.flock(fd,fcntl.LOCK_EX);yield
    finally:os.close(fd)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout',type=Path)
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check',action='store_true',help='verify preconditions or verify an installed release')
    mode.add_argument('--apply',action='store_true',help='render, validate, and install into the local checkout')
    parser.add_argument('--jobs',type=int,choices=range(1,5),default=2)
    parser.add_argument('--reuse-exports',type=Path,help='optional checkout with already rendered Batch 04 fronts')
    args=parser.parse_args();repo=args.checkout.resolve()
    reuse = args.reuse_exports.resolve() if args.reuse_exports else None
    if not (repo/CAT).is_file():parser.error('Supply the OCG repository checkout')
    for line in checked(BUNDLE/'checksums.sha256').decode().splitlines():
        h,name=line.split('  ',1);checked(under(BUNDLE,name),h)
    raw=checked(BUNDLE/'release-input.json');plan=json.loads(raw);digest=sha(raw);audit=checked(BUNDLE/'review.json')
    with lock(repo):
        if (repo/ROOT/'release.json').is_file():
            validate_installed(repo,json.loads(checked(repo/ROOT/'release.json')),digest,sha(audit))
            print('Verified installed Batch 04. No files changed.');return
        integration(repo)
        catalog=checked(under(repo,CAT)).decode()
        for card in plan['changes']:
            verify_sources(repo,card);catalog=replace_card(catalog,card['id'],url_changes(card))
        if args.check:
            print(f'Validated {len(plan["changes"])} existing cards and their previous exports.');return
        with tempfile.TemporaryDirectory(prefix='.baby-04-',dir=repo) as temp:
            apply(repo,Path(temp)/'stage',plan,digest,audit,args.jobs,reuse)
        print(f'Applied {len(plan["changes"])} reviewed Baby Saga cards locally. Publication remains on hold.')

if __name__=='__main__':main()
