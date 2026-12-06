"""Build the Super 17 numbered import records and artwork index from the finished masters."""
from pathlib import Path
from hashlib import sha256
import csv
import json
import re

ROOT=Path(__file__).resolve().parents[1]
def read(path):return json.loads(path.read_text(encoding='utf-8'))
def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix('.part')
    temp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    temp.replace(path)
def fingerprint(value):
    return sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()[:16]

def attack(card):
    if card['power_icon']!='attack':return None,None
    match=re.search(r'DAMAGE: (AT \+\d+ stages|\d+ stages|\d+ life cards)\.',card['modern_rules'])
    if not match:raise ValueError('Unrecognized damage formula on '+card['code'])
    damage=match[1]
    energy='Energy attack' in card['modern_rules']
    amount=int(re.search(r'\d+',damage)[0])
    fixed={'base':'fixed','value':amount}
    stages={'base':'AT','modifier':amount} if damage.startswith('AT') else fixed
    panel={'life_cards':amount if energy else None,'stages':None if energy else stages}
    info=dict(attack='energy' if energy else 'physical',cost=card['printed_cost'],damage=damage)
    return panel,info

def ready_images(card):
    proof=read(ROOT/'audit'/(card['code']+'.json'))
    urls={}
    files=[]
    for key,field,folder in [('image','image','assets/cards'),('download','downloadImage','assets/cards/downloads')]:
        src=ROOT/card[key]
        digest=sha256(src.read_bytes()).hexdigest()
        assert digest==proof['exports'][key]['sha256']
        relative=f'{folder}/{src.name}'
        urls[field]='/'+relative+'?v='+digest[:12]
        files.append({'source':card[key],'destination':relative,'sha256':digest})
    return urls,files

def row(c,review):
    panel,info=attack(c)
    result=dict(id=c['id'],number=c['number'],name=c['name'],set=c['set'],game=c['game'],
                style=c['style'],type='Main Personality' if c['level'] else c['category'].title(),
                rarity=c['rarity'],rarityStars=c['rarity_stars'],status='Ready',
                image=None,downloadImage=None,width=1060,height=1484,templateVersion=3,
                rules=c['modern_rules'],endurance=c['endurance'],printedCost=c['printed_cost'],
                source=c['reference_page'],sourceScan=c['reference'],sourceNumber=c['number'],
                crdReview=dict(source=review['document'],sha256=review['sha256'],
                               card_specific_clarifications=c.get('rulings',[])))
    if c['level']:
        result.update(alignment=c['category'].title(),level=c['level'],pur=c['pur'],personalityName=c['character'],
                      powerStages=c['stages'],powerLevels=c['stages'][::-1])
    if c['restriction']:result['restriction']=c['restriction']
    for key in ['starburst','empower','remain']:
        if key in c:result[key]=c[key]
    if 'cost_modifier' in c:result['costModifier']=c['cost_modifier']
    if panel:result['attackPanel']=panel
    if 'backer' in c:
        b=c['backer'];native=read(ROOT/'native/backers'/(c['id']+'.json'))
        assert [x['text'] for x in native['stages']]==[f'{v:,}' for v in b['stages']]
        assert native['pur']['text']==str(b['pur']) and native['power']['text']==b['power']
        config=dict(verified=True,characters=b['characters'],style=b['style_restriction'],pur=b['pur'],
                    stages=b['stages'],power={'rules':b['power'],**(info or {})},originalEndurance=c['endurance'],native=native)
        config['revision']=fingerprint(config)
        result['gtBacker']=config
    return result

def main():
    cards=read(ROOT/'cards.json');review=read(ROOT/'rules-review.json')
    entries=[];all_files=[];portraits=[];checklist=[]
    for card in cards:
        urls,files=ready_images(card);all_files.extend(files)
        if card['number']=='1':
            portraits.append({'label':card['art_variant'],'primary':card['id']==card['canonical_id'],
                              'source':card['reference_page'],'sourceScan':card['reference'],**urls})
        if card['id']!=card['canonical_id']:continue
        data=row(card,review);data.update(urls);entries.append(data)
        panel,details=attack(card);back=card.get('backer') or {}
        checklist.append([card['number'],card['name'],data['type'],card['style'],card['rarity'],
                          card['endurance'],card['level'],card['pur'],card['printed_cost'],
                          (details or {}).get('damage',''),back.get('pur',''),card['modern_rules'],card['reference_page']])
    assert [int(c['number']) for c in entries]==list(range(1,51)) and len(portraits)==2 and len(all_files)==102
    write(ROOT/'site/catalog-additions.json',entries)
    write(ROOT/'site/artwork-variants.json',{'set':'Super 17 Saga','cards':[{'id':entries[0]['id'],'number':'1','portraits':portraits}]})
    write(ROOT/'site/asset-files.json',all_files)
    with (ROOT/'checklist.csv').open('w',newline='',encoding='utf-8-sig') as out:
        w=csv.writer(out);w.writerow(['Number','Name','Type','Style','Rarity','Endurance','Level','PUR','Cost in stages',
                                      'Base damage','Backer PUR','Rules','Printed reference'])
        w.writerows(checklist)
    print(f'{len(entries)} playable cards, {len(portraits)} Android 17 portraits, {len(all_files)} lossless images.')
if __name__=='__main__':main()
