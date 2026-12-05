"""Verify the native card fields, the physical stage transcription, and both lossless exports."""
import hashlib
import json
import re
from pathlib import Path
from lxml import etree as ET
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
NS = {'s': 'http://www.w3.org/2000/svg', 'x': 'http://www.w3.org/1999/xlink'}
# Values read from the original stage panels, in printed top-to-bottom order.
# Characters sharing the same stage table retain independent printed level and PUR.
stage_tables = {
    'gohan': [4025000,3825000,3625000,3425000,3225000,3025000,2825000,2625000,2425000,2225000,2025000,1825000,1625000,1425000,1225000,1025000,0],
    'goten': [2050000,1950000,1850000,1750000,1650000,1550000,1450000,1350000,1250000,1150000,1050000,950000,850000,750000,650000,550000,0],
    'bulla': [16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0],
    'bulma': [1600,1500,1400,1300,1200,1100,1000,900,800,700,600,500,400,300,200,100,0],
    'elder': [960000,900000,840000,780000,720000,660000,600000,540000,480000,420000,360000,300000,240000,180000,120000,60000,0],
    'pilaf': [80,75,70,65,60,55,50,45,40,35,30,25,20,15,10,5,0],
    'giru': [800,750,700,650,600,550,500,450,400,350,300,250,200,150,100,50,0],
    'hercule': [1637,1537,1437,1337,1237,1137,1037,937,837,737,637,537,437,337,237,137,0],
    'kabito': [1200000,1125000,1050000,975000,900000,825000,750000,675000,600000,525000,450000,375000,300000,225000,150000,75000,0],
    'mai':[160,150,140,130,120,110,100,90,80,70,60,50,40,30,20,10,0],
    'buu1':[4220000,4115000,4010000,3905000,3800000,3695000,3590000,3485000,3380000,3275000,3170000,3065000,2960000,2855000,2750000,2645000,0],
    'buu2':[6840000,6655000,6470000,6285000,6100000,5915000,5730000,5545000,5360000,5175000,4990000,4805000,4620000,4435000,4250000,4065000,0],
    'mutant':[3000,2900,2800,2700,2600,2500,2400,2300,2200,2100,2000,1900,1800,1700,1600,1500,0],
}
personality = {101:('gohan',1,4),102:('goten',1,3),124:('bulla',1,1),125:('bulma',1,1),
               128:('elder',1,2),129:('pilaf',1,1),131:('giru',1,1),132:('giru',2,3),
               133:('gohan',1,4),134:('goten',1,3),135:('hercule',1,1),136:('hercule',2,1),
               137:('kabito',1,3),138:('mai',1,2),139:('buu1',1,3),140:('buu2',2,4),141:('mutant',1,2)}
backers = {
    103:(3,[6550000,6475000,6400000,6325000,6250000,6175000]),
    104:(1,[1800000,1675000,1550000,1425000,1300000,1175000]),
    105:(3,[3200000,3100000,3000000,2900000,2800000,2700000]),
    126:(5,[1150000,1140000,1130000,1120000,1110000,1000000]),
    127:(3,[1450000,1400000,1350000,1300000,1250000,1200000]),
    130:(6,[3600000,3450000,3300000,3150000,3000000,2850000]),
}
# Original GT attack panels contain separate life-card and stage damage fields.
# A null field is unprinted. A physical attack can have two printed fields.
attacks = {
    101:(0,None,0),102:(4,10,None),103:(2,5,None),104:(4,8,None),
    110:(0,None,6),111:(0,None,3),114:(5,17,None),118:(5,15,None),119:(4,11,None),
    122:(5,10,None),130:(4,6,None),133:(4,12,None),134:(0,None,0),139:(0,None,4),
    140:(0,1,4),141:(0,2,6),143:(5,12,None),144:(4,10,None),145:(4,11,None),
    146:(4,4,None),147:(0,None,5)
}
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def load(path): return json.loads((ROOT/path).read_text())
def by_id(root,key):
    nodes=root.xpath('//*[@id=$key]',key=key)
    assert len(nodes)==1,(key,len(nodes))
    return nodes[0]
def centered_stars(root,count):
    group=by_id(root,'dragon-ball-emblem-stars')
    expected=[(0,-.25),(-.29,.28),(.29,.28)] if count==3 else [(-.40,-.22),(.20,-.22),(-.14,.22),(.46,.22)]
    assert len(group)==count
    for member,(x,y) in zip(group,expected):
        assert member.get('fill')=='#080708' and ET.QName(member).localname=='polygon'
        pts=[tuple(map(float,v.split(','))) for v in member.get('points').split()]
        assert len(pts)==10 and abs(sum(a for a,b in pts)/10-(130+118*x))<.001
        assert abs(sum(b for a,b in pts)/10-(887+118*y))<.001
def main():
    data=load('new-cards.json')
    assert [c['number'] for c in data]==list(range(101,151)) and len({c['id'] for c in data})==50
    assert [c['id'] for c in load('catalog.json')]==[c['id'] for c in data]
    components={q['number']:q for q in load('gt-backers.json')['backers']}
    assert set(components)==set(backers)
    verified=[]
    for c in data:
        n=c['number'];svg=ROOT/c['svg'];r=ET.parse(svg);audit=load(f'audit/{n}.json')
        assert by_id(r,'card-title').get('aria-label')==c['name'] and by_id(r,'card-number').get('aria-label')==str(n)
        assert by_id(r,'card-category').get('aria-label')==c['category']
        assert len(by_id(r,'footer-rarity').xpath('./s:polygon',namespaces=NS))==3
        assert by_id(r,'footer-brand').get('aria-label')=='DRAGON BALL GT'
        assert not r.xpath('//s:text',namespaces=NS)
        assert audit['source_scan_sha256']==digest(ROOT/c['original_scan']) and audit['svg_sha256']==digest(svg)
        for im in r.xpath('//s:image',namespaces=NS):
            h=im.get('{'+NS['x']+'}href') or im.get('href')
            assert h and not Path(h).is_absolute() and (svg.parent/h).is_file(),(n,h)
        lines=sorted([(int(e.get('id').split('-')[-1]),e.get('aria-label')) for e in r.xpath('//*[starts-with(@id,"rules-line-")]')])
        assert ' '.join(text for _,text in lines)==c['modern_rules'],n
        assert audit['native_outline_checks']['native_outlined_text'] and audit['footer_gap_and_group_idempotent']
        if n in personality:
            table,level,pur=personality[n];expected=stage_tables[table]
            assert c['level']==level and by_id(r,'v3-level-number').get('aria-label')==str(level)
            assert c['pur']==pur and by_id(r,'concept-pur-number').get('aria-label')==str(pur)
            assert c['stages']==expected and len(by_id(r,'power-stages-v3'))==17
            assert [by_id(r,f'power-stage-value-{i}').get('aria-label') for i in range(17)]==[f'{x:,}' for x in expected]
        if n in backers:
            pur,stages=backers[n];desc=components[n];assert desc['pur']==pur and desc['stages']==stages
            assert by_id(r,'concept-pur-number').get('aria-label')==str(pur)
            assert [by_id(r,f'backer-stage-value-{i}').get('aria-label') for i in range(6)]==[f'{x:,}' for x in stages]
            comp=load(desc['native_path'])
            assert [v['text'] for v in comp['stages']]==[f'{x:,}' for x in stages]
            assert comp['power']['text']==c['backer']['power'] and 'Endurance' not in comp['power']['text']
        if n in (112,113):centered_stars(r,n-109)
        if n in attacks:
            cost,life,mod=attacks[n];assert c['printed_cost']==cost
            assert c['attack_panel']=={'life_cards':life,'stages':None if mod is None else {'base':'AT','modifier':mod}}
        else:assert not c.get('attack')
        for which,w,h in [('image',1060,1484),('download',2120,2968)]:
            f=ROOT/c[which];record=audit['exports'][which]
            with Image.open(f) as im:
                assert im.format=='WEBP' and im.size==(w,h)
                assert hashlib.sha256(im.convert('RGB').tobytes()).hexdigest()==record['decoded_rgb_sha256']
            assert digest(f)==record['sha256'] and record['native_png_pixel_match']
        verified.append(n)
    expected_emblem=load('native/assets/emblem-approval.json')['sha256']
    assert digest(ROOT/'native/assets/Baby-Saga-Set-Emblem.png')==expected_emblem
    assert len(list((ROOT/'display').glob('*.webp')))==len(list((ROOT/'downloads').glob('*.webp')))==50
    art=[c for c in data if c['category']!='DRAGON BALL']
    for c in art:
        with Image.open(ROOT/c['artwork_path']) as im:assert im.size==(2066,1412)
    assert len(art)==48 and len({digest(ROOT/c['artwork_path']) for c in art})==48
    summary={'verified_card_numbers':verified,'range':[101,150],'cards':50,'lossless_webp_exports':100,'native_png_pixel_matches':100,
             'fixed_personalities':17,'personality_stage_rows_checked':289,'named_backers':6,'backer_stage_rows_checked':36,
             'total_stage_rows_checked':325,'pur_values_checked':23,'separate_attack_panels_checked':len(attacks),
             'black_star_dragon_ball_numbers':[3,4],'approved_gt_emblem_sha256':expected_emblem,
             'source_guided_new_illustrations':47,'print_sourced_illustrations':[121],'retained_ultimate_shenron_plate_used_on':[112,113]}
    (ROOT/'validation.json').write_text(json.dumps(summary,indent=2)+'\n')
    print('Verified 50 native cards, 100 exports and 325 original stage values.')
if __name__=='__main__':main()
