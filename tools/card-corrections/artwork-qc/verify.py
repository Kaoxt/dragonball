"""Replay retained local repairs against the lossless exports in revision order."""
import gzip, hashlib, json, re
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageChops

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
CAT = 'public/cards/catalog.js'
PROFILES = 'public/ultra-rare-profiles.js'
def sha(b):
    return hashlib.sha256(b).hexdigest()
def check(ok, msg):
    if not ok:
        raise ValueError(str(msg))
def decode(blob):
    return json.loads(blob.decode().split(' = ',1)[1].strip().removesuffix(';'))
def restore(row):
    b=(ROOT / row['before_file']).read_bytes()
    if row['before_encoding']=='gzip':
        b=gzip.decompress(b)
    check(sha(b)==row['before_sha256'], row['before_file'])
    return b
def diff(a,b):
    channels=ImageChops.difference(a,b).split()
    result=channels[0]
    for c in channels[1:]:
        result=ImageChops.lighter(result,c)
    return result
def check_patch(row, old, new, patch, size):
    name=row['path']
    check(sha(old)==row['source'] and sha(new)==row['final'] and old!=new, name)
    check(new[8:16]==b'WEBPVP8L' and len(new)==row['bytes'], name)
    a=Image.open(BytesIO(old)).convert('RGBA')
    b=Image.open(BytesIO(new)).convert('RGBA')
    check(a.size==b.size==size, name)
    check(sha(a.tobytes())==row['originalRGBA'] and sha(b.tobytes())==row['correctedRGBA'], name)
    check(sha(patch)==row['patchSHA256'], name)
    p=Image.open(BytesIO(patch))
    check(p.mode=='RGBA' and p.format=='PNG', name)
    change=diff(a,b)
    bounds=change.getbbox()
    check(bounds and list(bounds)==row['changedBounds'],name)
    check(row['changedPixels']==a.width*a.height-change.histogram()[0]>0,name)
    check(row['outsideMaskChangedPixels']==0,name)
    x,y=row['patchOrigin']
    check(0<=x<=a.width-p.width and 0<=y<=a.height-p.height,name)
    a.paste(p,(x,y),p.getchannel('A'))
    check(diff(a,b).getbbox() is None,name+' has pixels outside the approved correction')
def main():
    # Replay the test-reader migration separately. These are code snapshots,
    # so they cannot authorize an image, catalog or foil-profile change.
    readers=json.loads((BASE/'readers/revisions.json').read_bytes())
    current={row['path']:row for row in readers}
    check(len(current)==len(readers) and set(current)=={
        'tests/buu-open-portraits.test.js',
        'tests/card-freestyle-stroke-weight.test.js',
        'tests/card-v3-cell-games-p5.test.js',
        'tests/card-physical-promos-05.test.js',
        'tests/card-score-unreleased-7-r02.test.js',
        'tests/card-v3-cell-promos.test.js',
        'tests/gt-hi-tech-artwork-61.test.js',
        'tests/personality-gatefold-artwork.test.js',
        'tools/test_card_type_references.py',
        'tools/card-corrections/artwork-qc/verify.py'
    },'Incomplete revision-reader history')
    for name,row in current.items():
        check(sha((ROOT/name).read_bytes())==row['after_sha256'],name)
        restore(row)
    log=json.loads((BASE/'batches.json').read_bytes())
    seen=set()
    total=0
    for record in reversed(log):
        batch=record['batch']
        check(batch not in seen and re.fullmatch('[a-zA-Z0-9_-]+',batch),batch)
        seen.add(batch)
        folder=BASE/'batches'/batch
        def read(name):
            data=(folder/name).read_bytes()
            check(sha(data)==record['files'][name],name)
            return json.loads(data)
        files=read('integration-files.json')
        history={r['path']:r for r in files}
        check(len(history)==len(files), batch)
        def new(path):
            return restore(current[path]) if path in current else (ROOT/path).read_bytes()
        rows=read('verification.json')
        original=restore(history[CAT]) if CAT in history else new(CAT)
        expected=decode(original)
        cards={c['id']:c for c in expected}
        paths=set()
        groups={}
        patches=read('repairs.json')
        edits=read('catalog-edits.json')
        check(record['cards']==len(edits) and record['repairs']==len(patches) and record['exports']==len(rows)>0,batch)
        checked_patches=set()
        for r in rows:
            name,key,cid=r['path'],r['field'],r['id']
            check(name not in paths and key in ('image','downloadImage','foilImage','foilDownloadImage','classicImage','classicDownloadImage'),name)
            paths.add(name)
            card=cards[cid]
            classic=key.startswith('classic')
            repair=cid+'@classic' if classic else (cid+'@foil' if key.startswith('foil') else cid)
            if key.startswith('foil'):
                check(re.fullmatch('[1-9][0-9]*foil',str(r['index'])),name)
                check('/foil/' in name and card.get(key),name)
            checked_patches.add(repair)
            check(repair in patches and str(r['index'])==str(patches[repair]['index']),name)
            check(key not in groups.setdefault(cid,set()),name)
            groups[cid].add(key)
            old_url,new_url=edits[cid][key]
            if classic:
                basis='downloadImage' if key=='classicDownloadImage' else 'image'
                check(card['set']=='Saiyan Saga' and int(card['number']) in [*range(1,51),158],name)
                url=card[basis].split('?')[0].replace('/assets/cards/','/assets/cards/classic/')
                check(url==old_url==new_url and 'public'+url==name,name)
            else:
                check(card[key]==old_url and 'public'+old_url.split('?')[0]==name,name)
                check('public'+new_url==name+'?v='+r['final'][:12],name)
                card[key]=new_url
            s=2 if 'download' in key.lower() else 1
            check_patch(r,restore(history[name]),new(name),(folder/r['patch']).read_bytes(),
                        (s*card['width'],s*card['height']))
        for cid,keys in groups.items():
            check(keys==edits[cid].keys() and ('image' in keys)==('downloadImage' in keys)
                  and ('foilImage' in keys)==('foilDownloadImage' in keys)
                  and ('classicImage' in keys)==('classicDownloadImage' in keys),cid)
        check(set(groups)==set(edits) and checked_patches==set(patches),batch)
        check(decode(new(CAT))==expected,batch+' has unrelated catalog edits')
        check({p for p in history if p.startswith('public/assets/cards/')}==paths,batch)
        if PROFILES in history:
            pins=restore(history[PROFILES]).decode()
            for fields in edits.values():
                if 'image' in fields:
                    before,after=fields['image']
                    pins=pins.replace('"'+before+'"','"'+after+'"')
            check(pins.encode()==new(PROFILES),batch+' changed unrelated foil settings')
        for name,row in history.items():
            check(sha(new(name))==row['after_sha256'],name)
            restore(row)
        current.update(history)
        total+=len(rows)
    cumulative=json.loads((BASE/'integration-files.json').read_bytes())
    check(len(cumulative)==len(current)>0,'Incomplete history')
    for row in cumulative:
        path=row['path']
        check(current[path]['before_file']==row['before_file'] and
              current[path]['before_sha256']==row['before_sha256'],path)
        check(sha((ROOT/path).read_bytes())==row['after_sha256'],path)
    print(f'Verified {total} lossless exports and all protected pixels across {len(log)} batches.')
if __name__=='__main__':
    main()
