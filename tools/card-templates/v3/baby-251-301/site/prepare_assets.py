"""Build the site's ordinary and foil images, clean Hi-Tech bases, and catalog additions."""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from PIL import Image, ImageChops

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'native'))
from foil_material import master

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def write_webp(path,im):
    path.parent.mkdir(parents=True,exist_ok=True);tmp=path.with_suffix('.partial')
    im.save(tmp,format='WEBP',lossless=True,method=3,exact=True)
    with Image.open(tmp) as decoded:assert ImageChops.difference(im,decoded.convert('RGB')).getbbox() is None
    tmp.replace(path)

def package_url(relative,path):
    return '/'+relative.as_posix()+'?v='+sha(path)[:12]

def update_render_revision(row, audit, assets):
    """Refresh the composite URL whenever artwork, foil, numerals or geometry change."""
    configuration = row.get('gtHiTech')
    if configuration is None:
        return
    settings = {k: v for k, v in configuration.items() if k != 'revision'}
    image_hashes = []
    for kind in ('image', 'download'):
        image_hashes.append(assets[kind]['sha256'])
        image_hashes.append(assets[kind]['foil']['sha256'])
    fingerprint = [settings, audit['svg_sha256'], audit['art_sha256'], image_hashes]
    configuration['revision'] = hashlib.sha256(
        json.dumps(fingerprint, sort_keys=True).encode()
    ).hexdigest()[:16]

def attack_fields(c):
    if c['power_icon']!='attack':return None,None,None
    rules=c['modern_rules'];physical='Physical attack.' in rules
    cost_match=re.search(r'Energy attack costing (\d+) stages?\.',rules);cost=0 if physical else int(cost_match.group(1))
    if physical:
        m=re.search(r'DAMAGE: AT \+(\d+) stages?\.',rules);amount=int(m.group(1));panel={'life_cards':None,'stages':{'base':'AT','modifier':amount}};power={'attack':'physical','cost':cost,'damage':{'base':'AT','modifier':amount}}
    else:
        m=re.search(r'DAMAGE: (\d+) life cards?\.',rules);amount=int(m.group(1));panel={'life_cards':amount,'stages':None};power={'attack':'energy','cost':cost,'damage':amount}
    return cost,panel,power

def make(args):
    c,dest=args;key=c['id'];n=c['number'];audit=json.loads((ROOT/'audit'/f'{n}.json').read_text());cost,panel,attack=attack_fields(c)
    result={'id':key,'name':c['name'],'number':str(n),'set':'Baby Saga','game':'Dragon Ball GT','style':c['style'],'type':'Main Personality' if c['level'] else c['category'].title(),'rarity':c['rarity'],'rarityStars':c['rarity_stars'],'status':'Ready','rules':c['modern_rules'],'printedCost':cost,'endurance':None,'sourceNumber':str(n),'templateVersion':3,'width':1060,'height':1484,'designOrigin':c['rule_origin']}
    if panel:result['attackPanel']=panel
    if n==251:result['deckLimit']=1
    if c['level']:
        result.update(alignment=c['category'].title(),level=c['level'],pur=c['pur'],personalityName=c['character'])
        if not c['is_hi_tech']:result.update(powerStages=c['stages'],powerLevels=list(reversed(c['stages'])))
    if c['is_hi_tech']:
        conf=dict(c['gtHiTech']);conf['power']={'rules':c['modern_rules'],**(attack or {})};result['gtHiTech']=conf
    buildlog={}
    for k,k_site,k_foil in [('image','image','foilImage'),('download','downloadImage','foilDownloadImage')]:
        source=ROOT/c[k];rec=audit['exports'][k];assert sha(source)==rec['sha256'];folder=Path('assets/cards')/('downloads' if k=='download' else '');relative=folder/(key+'.webp');target=dest/relative;target.parent.mkdir(parents=True,exist_ok=True)
        with Image.open(source) as opened:base=opened.convert('RGB')
        for patchref in rec['site_patches']:
            with Image.open(ROOT/patchref['path']) as tile:base.paste(tile,tuple(patchref['xy']))
        assert hashlib.sha256(base.tobytes()).hexdigest()==rec['site_rgb_sha256']
        if rec['site_patches']:write_webp(target,base)
        else:shutil.copyfile(source,target)
        result[k_site]=package_url(relative,target);buildlog[k]={'sha256':sha(target),'bytes':target.stat().st_size}
        if c['is_hi_tech']:assert target.stat().st_size<16*1024*1024
        if c.get('foil_capable'):
            relative=folder/'foil'/(key+'-foil.webp');target=dest/relative
            foil,changed,protected=master(base,bool(c['level']));assert changed>0 and protected>0
            write_webp(target,foil);result[k_foil]=package_url(relative,target);buildlog[k]['foil']={'sha256':sha(target),'bytes':target.stat().st_size,'changed_pixels':int(changed),'protected_pixels':int(protected)}
    update_render_revision(result, audit, buildlog)
    return result,buildlog

def write_json(path, contents):
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=path.parent,
                                     delete=False) as temp:
        json.dump(contents, temp, ensure_ascii=False, indent=2)
        temp.write('\n')
    Path(temp.name).replace(path)


def save_catalog(output, rows, reports, partial=False):
    catalog_file = output / 'catalog-additions.json'
    checksum_file = output / 'asset-checksums.json'
    catalog = {}
    checksums = {}
    if partial and catalog_file.exists():
        catalog.update((row['number'], row) for row in json.loads(catalog_file.read_text()))
    if partial and checksum_file.exists():
        checksums.update(json.loads(checksum_file.read_text()))
    catalog.update((row['number'], row) for row in rows)
    checksums.update(reports)
    write_json(catalog_file, [catalog[key] for key in sorted(catalog, key=int)])
    write_json(checksum_file, {key: checksums[key] for key in sorted(checksums, key=int)})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True,
                        help='Staging folder to receive assets/cards and the catalog entries.')
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('numbers', nargs='*', type=int)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    cards = json.loads((ROOT / 'cards.json').read_text())
    missing = set(args.numbers) - {card['number'] for card in cards}
    if missing:
        parser.error('Unknown card numbers: ' + ', '.join(map(str, sorted(missing))))
    cards = [card for card in cards if not args.numbers or card['number'] in args.numbers]
    rows, reports = [], {}
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(make, (card, output)) for card in cards]
        for future in as_completed(futures):
            row, report = future.result()
            rows.append(row)
            reports[row['number']] = report
            print('Site assets', row['number'], flush=True)
    save_catalog(output, rows, reports, partial=bool(args.numbers))
    print(len(rows), 'cards prepared.')
