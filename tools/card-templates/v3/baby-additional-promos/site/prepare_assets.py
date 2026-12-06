"""Stage the 22 verified cards and their catalog entries for the existing Baby Saga set."""
import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageChops

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'native'))

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def fingerprint(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,separators=(',',':')).encode()).hexdigest()[:16]

def write_json(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    temporary=path.with_suffix('.tmp')
    temporary.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n')
    temporary.replace(path)

def attack(card):
    import re
    if card['power_icon']!='attack':return None,None
    text=card['modern_rules']
    typ='energy' if 'Energy attack' in text else 'physical'
    cost_match=re.search(r'attack costing (\d+) stages?',text)
    cost=int(cost_match[1]) if cost_match else 0
    phrase=re.search(r'DAMAGE: ([^.]+)\.',text)[1]
    life=re.search(r'(\d+) life cards?',phrase)
    fixed=re.search(r'^(\d+) stages?',phrase)
    at=re.search(r'AT \+(\d+) stages?',phrase)
    stages={'base':'AT','modifier':int(at[1])} if at else {'base':'fixed','value':int(fixed[1])} if fixed else None
    return cost,{'stages':stages,'life_cards':int(life[1]) if life else None}

def ensure_foil(card,kind,base):
    """Rebuild after a native change. The OCG material matches the main Baby Saga release."""
    from foil_material import master
    folder=ROOT/'foil'/('downloads' if kind=='download' else 'display')
    folder.mkdir(parents=True,exist_ok=True);dest=folder/(card['id']+'-foil.webp')
    with Image.open(base) as original:
        finished,changed,protected=master(original.convert('RGB'),bool(card['level']))
    assert changed and protected
    temp=dest.with_suffix('.partial')
    finished.save(temp,format='WEBP',lossless=True,method=2,exact=True)
    with Image.open(temp) as decoded:assert ImageChops.difference(decoded.convert('RGB'),finished).getbbox() is None
    temp.replace(dest)
    return dest

def record(card):
    cost,panel=attack(card)
    row={'id':card['id'],'number':card['code'],'sourceNumber':card['number'],'name':card['name'],
         'set':card['set'],'game':card['game'],'subset':card['group'],'style':card['style'],
         'type':'Main Personality' if card['level'] else card['category'].title(),
         'rarity':card['rarity'],'rarityStars':card['rarity_stars'],'status':'Ready',
         'rules':card['modern_rules'],'printedCost':cost,'endurance':card['endurance'],
         'templateVersion':3,'width':1060,'height':1484,'designOrigin':card['rule_origin']}
    if card.get('level'):
        row.update(alignment=card['category'].title(),level=card['level'],personalityName=card['character'],pur=card['pur'])
        if not card.get('backer_required'):
            row.update(powerStages=card['stages'],powerLevels=card['stages'][::-1])
    if panel:row['attackPanel']=panel
    if card['restriction']:
        row['restriction']=card['restriction']
    if card['code']=='OP13':
        row['deckLimitRule']={'limit':1,'unlessMainPersonality':'Hercule'}
    if card.get('backer'):
        b=card['backer'];native=json.loads((ROOT/'native/backers'/(card['id']+'.json')).read_text())
        conf={'verified':True,'characters':b['characters'],'style':b['style_restriction'],'pur':b['pur'],
              'stages':b['stages'],'power':{'rules':b['power']},'originalEndurance':card['endurance'],'native':native}
        assert native['power']['text']==b['power'] and [piece['text'] for piece in native['stages']]==[f'{n:,}' for n in b['stages']]
        conf['revision']=fingerprint(conf);row['gtBacker']=conf
    if card.get('gtHiTech'):row['gtHiTech']=dict(card['gtHiTech'])
    return row

def work(args):
    card,output,only_catalog,rebuild_foil=args
    row=record(card);proof=json.loads((ROOT/'audit'/(card['code']+'.json')).read_text())
    cache_file=ROOT/'audit'/'foil'/(card['code']+'.json')
    cached=json.loads(cache_file.read_text()) if cache_file.exists() else {}
    material=fingerprint([sha(ROOT/'native'/name) for name in ('foil_material.py','foil/generic-v3.svg','foil/brushed-foil.webp')]) if card['foil_capable'] else None
    for kind,field,foilfield in [('image','image','foilImage'),('download','downloadImage','foilDownloadImage')]:
        base=ROOT/card[kind];assert sha(base)==proof['exports'][kind]['sha256']
        destdir=Path('assets/cards')/('downloads' if kind=='download' else '')
        def stage(source,relative,field):
            row[field]='/'+relative.as_posix()+'?v='+sha(source)[:12]
            if not only_catalog:
                target=output/relative;target.parent.mkdir(parents=True,exist_ok=True)
                if target.resolve()!=source.resolve():shutil.copy2(source,target)
        stage(base,destdir/(card['id']+'.webp'),field)
        if card['foil_capable']:
            foil=ROOT/'foil'/('downloads' if kind=='download' else 'display')/(card['id']+'-foil.webp')
            signature=fingerprint([proof['exports'][kind]['sha256'],material,bool(card['level'])])
            if rebuild_foil or not foil.exists() or cached.get(kind,{}).get('signature')!=signature:
                foil=ensure_foil(card,kind,base)
            cached[kind]={'signature':signature,'sha256':sha(foil)}
            stage(foil,destdir/'foil'/foil.name,foilfield)
    if cached:write_json(cache_file,cached)
    if 'gtHiTech' in row:
        row['gtHiTech']['revision']=fingerprint([row['gtHiTech'],proof['art_sha256'],proof['svg_sha256'],row['image'],row['downloadImage'],row['foilImage'],row['foilDownloadImage']])
    return row

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--catalog-only',action='store_true')
    parser.add_argument('--rebuild-foil',action='store_true')
    parser.add_argument('--workers',type=int,default=2)
    args=parser.parse_args();cards=json.loads((ROOT/'cards.json').read_text());dst=args.output.resolve()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        result=list(pool.map(work,[(c,dst,args.catalog_only,args.rebuild_foil) for c in cards]))
    assert len(result)==len({r['id'] for r in result})==22
    write_json(dst/'catalog-additions.json',result)
    print('Verified and staged 22 promo records.',flush=True)
if __name__=='__main__':main()
