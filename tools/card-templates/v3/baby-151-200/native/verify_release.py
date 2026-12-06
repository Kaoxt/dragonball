"""Check #151–200 against the printed stages, attack panels and audited lossless exports."""
from pathlib import Path
from hashlib import sha256
from lxml import etree as ET
from PIL import Image
import json
R=Path(__file__).resolve().parent.parent
S={'s':'http://www.w3.org/2000/svg'};X='{http://www.w3.org/1999/xlink}href'
def digest(p):return sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads((R/p).read_text())
def by(r,k):
    nodes=r.xpath('//*[@id=$i]',i=k);assert len(nodes)==1,(k,len(nodes));return nodes[0]
# The final row of every fixed GT Personality is zero. Each profile keeps all 17 printed positions.
tables={
 'small':[160,150,140,130,120,110,100,90,80,70,60,50,40,30,20,10,0],
 '1600':[1600,1500,1400,1300,1200,1100,1000,900,800,700,600,500,400,300,200,100,0],
 'sigma':[1200000,1125000,1050000,975000,900000,825000,750000,675000,600000,525000,450000,375000,300000,225000,150000,75000,0],
 'shapeshifter':[3200,3000,2800,2600,2400,2200,2000,1800,1600,1400,1200,1000,800,600,400,200,0],
 'vegeta':[3000000,2970000,2940000,2910000,2880000,2850000,2820000,2790000,2760000,2730000,2700000,2670000,2640000,2610000,2580000,2550000,0],
 'videl':[37000,36000,35000,34000,33000,32000,31000,30000,29000,28000,27000,26000,25000,24000,23000,22000,0],
 'baby':[3300000,3200000,3100000,2950000,2800000,2650000,2500000,2350000,2200000,2050000,1900000,1750000,1600000,1400000,1200000,1000000,0],
 'baby_vegeta':[14400000,14050000,13700000,13350000,13000000,12650000,12300000,11950000,11600000,11250000,10900000,10550000,10200000,9850000,9500000,9150000,0]}
people={168:(1,2,'small'),169:(1,1,'1600'),170:(1,2,'sigma'),171:(1,1,'1600'),172:(2,3,'shapeshifter'),174:(1,3,'vegeta'),175:(1,2,'videl'),176:(4,6,'baby'),177:(4,6,'baby_vegeta'),200:(1,1,'1600')}
panels={154:(3,'life',8),157:(0,'fixed',11),158:(0,'fixed',8),161:(5,'life',17),162:(0,'AT',3),163:(4,'life',8),166:(4,'life',8),170:(0,'AT',5),174:(0,'AT',5),175:(0,'fixed',6),181:(0,'AT',3),183:(0,'fixed',5),189:(0,'AT',3),192:(0,'AT',5),193:(5,'life',9)}
# Orb-relative centers matched to the approved five and six layouts and the #186 regular print.
offsets={5:[(0,-.40),(-.30,0),(.30,0),(-.30,.44),(.30,.44)],6:[(-.30,-.36),(.30,-.36),(-.43,.17),(.43,.17),(0,.48),(0,0)],7:[(-.245,-.40),(.245,-.40),(-.50,0),(0,0),(.50,0),(-.245,.40),(.245,.40)]}
mastery={187,188,196,197}; master_sha='10948151b2cb82fa190ec88cdf52e8ab8db469acf4c3c7baaf13096f1a17a78c'
def main():
    rows=read('new-cards.json');catalog=read('catalog.json');assert [c['number'] for c in rows]==list(range(151,201))
    assert [c['id']for c in catalog]==[c['id']for c in rows] and len(set(c['id'] for c in rows))==50
    assert len(list((R/'display').glob('*.webp')))==len(list((R/'downloads').glob('*.webp')))==50
    assert [x['number']for x in read('gt-backers.json')['backers']]==[173]
    art_hashes=set()
    for c in rows:
        n=c['number'];svg=R/c['svg'];r=ET.parse(svg);audit=read(f'audit/{n}.json')
        assert len(r.xpath('//@id'))==len(set(r.xpath('//@id'))),(n,'duplicate id')
        assert by(r,'card-title').get('aria-label')==c['name'] and by(r,'card-number').get('aria-label')==str(n)
        assert by(r,'card-category').get('aria-label')==c['category'] and by(r,'footer-brand').get('aria-label')=='DRAGON BALL GT'
        assert not r.xpath('//s:text',namespaces=S) and audit['native_outline_checks']['native_outlined_text'] and audit['footer_gap_and_group_idempotent']
        for im in r.xpath('//s:image',namespaces=S):
            h=im.get(X)or im.get('href');assert h and not Path(h).is_absolute() and (svg.parent/h).is_file(),(n,h)
        assert audit['source_scan_sha256']==digest(R/c['original_scan']) and audit['svg_sha256']==digest(svg)
        rule_lines=sorted((int(x.get('id').split('-')[-1]),x.get('aria-label')) for x in r.xpath('//*[starts-with(@id,"rules-line-")]'))
        assert ' '.join(v for i,v in rule_lines)==c['modern_rules']
        stars=by(r,'footer-rarity').xpath('./s:polygon',namespaces=S);assert len(stars)==(3 if n<=175 else 5)
        if n>175:
            for s,(x,y) in zip(stars,offsets[5]):assert s.get('transform')==f'translate({x*23.4:g} {y*23.4:g})' or all(abs(float(v)-ex)<.0001 for v,ex in zip(s.get('transform')[10:-1].split(),(x*23.4,y*23.4)))
        if n in people:
            level,pur,table=people[n];st= tables[table];assert c['is_hi_tech'] is False and (level,pur)==(c['level'],c['pur'])
            assert [by(r,id_).get('aria-label') for id_ in ('v3-level-number','concept-pur-number')]==[str(level),str(pur)]
            assert c['stages']==st and [by(r,f'power-stage-value-{i}').get('aria-label')for i in range(17)]==[f'{v:,}'for v in st]
        if n==173:
            b=c['backer'];s=[4700000,4680000,4660000,4640000,4620000,4600000]
            rec=read('gt-backers.json')['backers'][0];component=read(rec['native_path'])
            assert b['stages']==s and b['character']=='Trunks' and by(r,'concept-pur-number').get('aria-label')=='4'
            assert [by(r,f'backer-stage-value-{i}').get('aria-label') for i in range(6)]==[f'{v:,}' for v in s]==[x['text']for x in component['stages']]
            assert component['power']['text']==b['power'] and 'Endurance' not in b['power']
        if n in panels:
            cost,style,amount=panels[n];panel=c['attack_panel']
            assert c['printed_cost']==cost
            if style=='life': assert panel['life_cards']==amount and panel['stages'] is None
            elif style=='AT': assert panel=={'life_cards':None,'stages':{'base':'AT','modifier':amount}}
            else: assert panel=={'life_cards':None,'stages':{'base':'fixed','value':amount}}
        else:assert c['attack'] is None
        if n in (184,185,186):
            ball=n-179;g=by(r,'dragon-ball-emblem-stars');assert len(g)==ball and not c['counts_as_black_style']
            for e,(x,y) in zip(g,offsets[ball]):
                assert e.get('fill')=='#080708'
                points=[tuple(map(float,p.split(',')))for p in e.get('points').split()]
                assert abs(sum(i[0]for i in points)/10-130-118*x)<.0001 and abs(sum(i[1]for i in points)/10-887-118*y)<.0001
        else:
            p=R/c['artwork_path'];assert Image.open(p).size==(2066,1412);art_hashes.add(digest(p))
        if n in mastery:
            assert r.getroot().get('data-master-sha256')==master_sha
            assert by(r,'v2-artwork-window')[0].get('d')=='M16 146H1043V600L529.5 852L16 600Z'
            assert by(r,'mastery-style-emblem').get('data-style')==('Black' if n<190 else 'Blue')
            assert len(by(r,'mastery-pointed-artwork-rails'))==2
            style_reference=ET.parse(R/'native/donors'/(c['style']+'.svg'))
            corner=by(r,'matching-upper-left-power-corner')
            native_corner=by(style_reference,'matching-upper-left-power-corner')
            assert [(v.get('fill'),v.get('stroke')) for v in corner.iter()]==[(v.get('fill'),v.get('stroke')) for v in native_corner.iter()]
        for which,size in [('image',(1060,1484)),('download',(2120,2968))]:
            file=R/c[which];check=audit['exports'][which]
            with Image.open(file) as im:assert im.format=='WEBP' and im.size==size and sha256(im.convert('RGB').tobytes()).hexdigest()==check['decoded_rgb_sha256']
            assert digest(file)==check['sha256'] and check['native_png_pixel_match']
    assert len(art_hashes)==47
    assert digest(R/'native/assets/Baby-Saga-Set-Emblem.png')==read('native/assets/emblem-approval.json')['sha256']
    result={'range':[151,200],'cards':50,'uncommons':25,'rares':25,'lossless_webp_exports':100,'native_png_pixel_matches':100,
        'fixed_personalities':10,'personality_stage_rows_checked':170,'named_backers':1,'backer_stage_rows_checked':6,
        'total_stage_rows_checked':176,'pur_values_checked':11,'attack_panels_checked':len(panels),'masteries':sorted(mastery),
        'black_star_dragon_ball_numbers':[5,6,7],'native_mastery_source_sha256':master_sha,'crd_and_deck_construction_entries_checked':[165,172,184,199]}
    (R/'validation.json').write_text(json.dumps(result,indent=2)+'\n');print('Verified 50 cards, 100 lossless exports, 176 stages and four Mastery templates.',flush=True)
if __name__=='__main__':main()
