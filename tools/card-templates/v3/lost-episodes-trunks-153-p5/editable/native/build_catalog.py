"""Build the Lost Episodes Saga catalog and image import records from the finished masters."""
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
    if 'DAMAGE: 5 stages and 5 life cards.' in card['modern_rules']:
        return {'life_cards':5,'stages':{'base':'fixed','value':5}}, {'attack':'physical','cost':card['printed_cost'],'damage':'5 stages and 5 life cards'}
    match=re.search(r'DAMAGE: (AT \+\d+ stages|\d+ stages|\d+ life cards)\.',card['modern_rules'])
    if not match:raise ValueError('Unrecognized damage formula on '+card['code'])
    damage=match[1]
    energy='Energy attack' in card['modern_rules']
    amount=int(re.search(r'\d+',damage)[0])
    fixed={'base':'fixed','value':amount}
    stages={'base':'AT','modifier':amount} if damage.startswith('AT') else fixed
    life_damage=damage.endswith('life cards')
    panel={'life_cards':amount if life_damage else None,'stages':None if life_damage else stages}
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
    result['subset']=c['subset']
    result['originalReleaseStatus']=c['original_release_status']
    if c['subset']=='Pack Preview':
        result.update(number=c['code'], subset='Lost Episodes Saga Preview', promoCategory='Lost Episodes Saga Previews')
    elif c['subset']=='Set Promo':
        result['promoCategory']='Lost Episodes Saga Promos'
    if 'sensei_deck_size' in c:result['senseiDeckSize']=c['sensei_deck_size']
    if c['level']:
        result.update(alignment=c['category'].title(),level=c['level'],pur=c['pur'],personalityName=c['character'],
                      powerStages=c['stages'],powerLevels=c['stages'][::-1])
    if c['restriction']:result['restriction']=c['restriction']
    for key in ['starburst','empower','remain']:
        if key in c:result[key]=c[key]
    if 'cost_modifier' in c:result['costModifier']=c['cost_modifier']
    if panel:result['attackPanel']=panel
    if c.get('attack_panel_printed') is False:
        result['printedAttackPanel']=False
        result['damageModifier']=c['printed_damage_modifier']
    if c.get('limit_per_deck'):result['limitPerDeck']=c['limit_per_deck']
    if 'backer' in c:
        b=c['backer'];native=read(ROOT/'native/backers'/(c['id']+'.json'))
        assert [x['text'] for x in native['stages']]==[f'{v:,}' for v in b['stages']]
        assert native['pur']['text']==str(b['pur']) and native['power']['text']==b['power']
        config=dict(verified=True,characters=b['characters'],style=b['style_restriction'],pur=b['pur'],
                    stages=b['stages'],power={'rules':b['power'],**(info or {})},originalEndurance=c['endurance'],native=native)
        if b.get('restriction'):config['restriction']=b['restriction']
        config['revision']=fingerprint(config)
        result['gtBacker']=config
    return result

def main():
    cards=read(ROOT/'cards.json')
    review=read(ROOT/'rules-review.json')
    entries,files=[],[]
    for card in cards:
        urls,assets=ready_images(card)
        entry=row(card,review)
        if 'finishes' in card:
            for key,field,folder in [('image','foilImage','assets/cards/foil'),('download','foilDownloadImage','assets/cards/downloads/foil')]:
                path=card['finishes']['foil'][key]
                digest=sha256((ROOT/path).read_bytes()).hexdigest()
                dest=folder+'/'+Path(path).name
                urls[field]='/'+dest+'?v='+digest[:12]
                assets.append({'source':path,'destination':dest,'sha256':digest})
        entry.update(urls)
        entries.append(entry)
        files.extend(assets)
    expected=['153','P5']
    assert len(files)==6 and [c['number'] for c in entries]==expected
    write(ROOT/'site/catalog-additions.json',entries)
    write(ROOT/'site/asset-files.json',files)

if __name__=='__main__':main()
