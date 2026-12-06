"""Stage the ready card images and import records. Add --foil to render the 36 movie finishes."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
from PIL import Image,ImageChops

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'native'))

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def write_json(p,data):
    p.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def attack(c):
    if c['power_icon']!='attack':return None,None,None
    typ='energy' if 'Energy attack' in c['modern_rules'] else 'physical'
    rules=c['modern_rules']
    cost=re.search(r'attack costing (\d+) stages?',rules)
    cost=int(cost.group(1)) if cost else 0
    damage=rules.split('DAMAGE: ',1)[1].split('.',1)[0]
    at=re.search(r'AT \+(\d+) stages?',damage)
    fixed=re.search(r'(\d+) stages?',damage)
    lives=re.search(r'(\d+) life cards?',damage)
    stages={'base':'AT','modifier':int(at.group(1))} if at else {'base':'fixed','value':int(fixed.group(1))} if fixed else None
    panel={'life_cards':int(lives.group(1)) if lives else None,'stages':stages}
    power={'attack':typ,'cost':cost,'damage':stages if typ=='physical' else panel['life_cards']}
    return cost,panel,power

def base_row(c):
    cost,panel,power=attack(c)
    row={'id':c['id'],'name':c['name'],'number':c['code'].replace('Preview','Pre'),'sourceNumber':c['number'],
         'set':'Baby Saga','game':'Dragon Ball GT','subset':c['group'],'style':c['style'],
         'type':'Main Personality' if c['level'] else c['category'].title(),
         'rarity':c['rarity'],'rarityStars':c['rarity_stars'],'status':'Ready','rules':c['modern_rules'],
         'printedCost':cost,'endurance':c['endurance'],'templateVersion':3,'width':1060,'height':1484,
         'designOrigin':c['rule_origin']}
    if c['level']:
        row.update(alignment=c['category'].title(),level=c['level'],pur=c['pur'],personalityName=c['character'],
                   powerStages=c['stages'],powerLevels=list(reversed(c['stages'])))
    if panel:row['attackPanel']=panel
    if c['restriction'].startswith('Limit 1 per deck.'):row['deckLimit']=1
    if c['restriction']:row['restriction']=c['restriction']
    if c.get('backer'):
        b=c['backer'];nativefile=ROOT/'native/backers'/(c['id']+'.json')
        native=json.loads(nativefile.read_text());assert [part['text'] for part in native['stages']]==[f'{v:,}' for v in b['stages']]
        assert native['pur']['text']==str(b['pur']) and native['power']['text']==b['power']
        configuration={'verified':True,'characters':b['characters'],'style':b['style_restriction'],
                       'pur':b['pur'],'stages':b['stages'],'power':{'rules':b['power'],**power},
                       'originalEndurance':c['endurance'],'native':native}
        configuration['revision']=hashlib.sha256(json.dumps(configuration,sort_keys=True).encode()).hexdigest()[:16]
        row['gtBacker']=configuration
    return row

def stage_card(args):
    c,dest,foil,only_catalog=args
    row=base_row(c);proof=json.loads((ROOT/'audit'/(c['code']+'.json')).read_text())
    for kind,col,ff in [('image','image','foilImage'),('download','downloadImage','foilDownloadImage')]:
        source=ROOT/c[kind];sha=digest(source);assert sha==proof['exports'][kind]['sha256']
        folder=Path('assets/cards')/('downloads' if kind=='download' else '')
        relative=folder/(c['id']+'.webp');row[col]='/'+relative.as_posix()+'?v='+sha[:12]
        if not only_catalog:
            path=dest/relative;path.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(source,path)
        if foil and c['foil_capable']:
            from foil_material import master
            with Image.open(source) as image:finished,changed,protected=master(image.convert('RGB'),bool(c['level']))
            assert changed and protected
            relative=folder/'foil'/(c['id']+'-foil.webp');path=dest/relative;path.parent.mkdir(parents=True,exist_ok=True)
            finished.save(path,'WEBP',lossless=True,method=3,exact=True)
            with Image.open(path) as decoded:assert ImageChops.difference(decoded.convert('RGB'),finished).getbbox() is None
            row[ff]='/'+relative.as_posix()+'?v='+digest(path)[:12]
    return row

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output',type=Path,required=True);p.add_argument('--workers',type=int,default=2)
    p.add_argument('--foil',action='store_true');p.add_argument('--catalog-only',action='store_true')
    a=p.parse_args()
    if a.foil and a.catalog_only:p.error('--foil writes the foil images and needs a staging folder.')
    dest=a.output.resolve();dest.mkdir(exist_ok=True,parents=True)
    cards=json.loads((ROOT/'cards.json').read_text())
    with ProcessPoolExecutor(max_workers=a.workers) as pool:
        results=list(pool.map(stage_card,[(c,dest,a.foil,a.catalog_only) for c in cards]))
    write_json(dest/'catalog-additions.json',results)
    print(f'Staged {len(results)} Baby Saga extra records.',flush=True)
if __name__=='__main__':main()
