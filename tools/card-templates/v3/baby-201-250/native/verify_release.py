"""Check the Baby Saga 201–250 masters, gameplay data, Regular prints and Foil prints."""
from hashlib import sha256
from pathlib import Path
import json
from lxml import etree as ET
from PIL import Image

ROOT=Path(__file__).resolve().parent.parent
SVG={'s':'http://www.w3.org/2000/svg'}
XLINK='{http://www.w3.org/1999/xlink}href'
MASTER_SHA='10948151b2cb82fa190ec88cdf52e8ab8db469acf4c3c7baaf13096f1a17a78c'
MASTERIES={220:'Orange',221:'Orange',229:'Red',230:'Red',238:'Saiyan',239:'Saiyan'}
# Every entry follows the original print from top to bottom, including the bottom zero.
PERSONALITIES={
  201:(4,5,[1400000,1350000,1300000,1250000,1200000,1100000,1000000,900000,800000,700000,600000,500000,400000,300000,200000,100000,0]),
  206:(4,6,[14000000,13775000,13550000,13225000,13000000,12775000,12550000,12225000,12000000,11775000,11550000,11225000,11000000,10775000,10550000,10225000,0]),
  209:(3,1,[1637,1537,1437,1337,1237,1137,1037,937,837,737,637,537,437,337,237,137,0]),
  210:(3,5,[8540000,8340000,8140000,7940000,7740000,7540000,7340000,7140000,6940000,6740000,6540000,6340000,6140000,5940000,5740000,5540000,0]),
  222:(4,9,[3825000,3670000,3515000,3360000,3205000,3050000,2895000,2740000,2585000,2430000,2275000,2120000,1965000,1810000,1655000,1500000,0]),
  243:(4,6,[4000000,3925000,3850000,3775000,3700000,3625000,3550000,3475000,3400000,3325000,3250000,3175000,3100000,3025000,2950000,2875000,0]),
  244:(4,8,[11000000,10650000,10300000,9950000,9600000,9250000,8900000,8550000,8200000,7850000,7500000,7150000,6800000,6450000,6100000,5750000,0]),
  246:(5,7,[16000000,15600000,15200000,14800000,14400000,14000000,13600000,13200000,12800000,12400000,12000000,11600000,11200000,10800000,10400000,10000000,0]),
  249:(5,7,[16000000,15800000,15600000,15400000,15200000,15000000,14800000,14600000,14400000,14200000,14000000,13800000,13600000,13400000,13200000,13000000,0])}
BACKERS={205:('General Rilldo',3,[9000000,8000000,7000000,6000000,5000000,4000000]),207:('Goku',2,[6700000,6600000,6500000,6400000,6300000,6200000])}
# Stage cost, life-card value, stage value. AT is read from the physical Score damage panel.
PANELS={203:(0,None,'AT+5'),206:(4,15,None),207:(0,None,'AT+5'),209:(0,5,None),210:(0,'AT','AT+4'),222:(4,16,None),223:(0,None,9),225:(3,10,None),226:(0,None,9),227:(4,7,None),233:(0,None,'AT+4'),234:(4,'AT',None),235:(0,None,'AT+4'),241:(6,6,None),246:(0,None,20),249:(4,20,None)}
FOOTER={5:[(0,-9.36),(-7.02,0),(7.02,0),(-7.02,10.296),(7.02,10.296)],6:[(-6,-10),(6,-10),(-12,0),(0,0),(12,0),(0,10)]}

def digest(p):return sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads((ROOT/p).read_text())
def member(svg,identity):
    items=svg.xpath('//*[@id=$key]',key=identity);assert len(items)==1,(identity,len(items));return items[0]

def decoded_file(file,size,record):
    with Image.open(file) as im:
        assert im.format=='WEBP' and im.size==size,(file,im.size)
        assert sha256(im.convert('RGB').tobytes()).hexdigest()==record['decoded_rgb_sha256'],file
    assert digest(file)==record['sha256']

def value(field):
    if not isinstance(field,dict):return field
    if field['base']=='fixed':return field['value']
    assert field['base']=='AT'
    return 'AT' if field['modifier']==0 else f"AT{field['modifier']:+d}"

def main():
    cards=read('new-cards.json');catalog=read('catalog.json');numbers=list(range(201,251))
    assert [c['number']for c in cards]==[c['number']for c in catalog]==numbers
    assert [c['id']for c in cards]==[c['id']for c in catalog] and len(set(c['id']for c in cards))==50
    assert [c['number']for c in cards if 'stages' in c]==sorted(PERSONALITIES)
    assert [c['number']for c in cards if c['attack']]==sorted(PANELS)
    assert [c['number']for c in cards if c['category']=='MASTERY']==sorted(MASTERIES)
    assert [c['number']for c in cards if c.get('finishes')]==list(range(246,251))
    back={c['number']:c for c in read('gt-backers.json')['backers']};assert sorted(back)==sorted(BACKERS)
    foil={c['number']:c['exports'] for c in read('foil/finish-audit.json')['cards']};assert sorted(foil)==list(range(246,251))
    art_hashes=set(); references=read('artwork-generation.json')['cards']; assert [c['number'] for c in references]==numbers
    for card,ref in zip(cards,references):
        n=card['number'];source_file=ROOT/card['svg'];root=ET.parse(source_file);audit=read(f'audit/{n}.json')
        ids=root.xpath('//@id');assert len(ids)==len(set(ids)),n
        assert root.getroot().get('data-template-status')=='production-card'
        for key,expected in [('card-title',card['name']),('card-number',str(n)),('card-category',card['category']),('footer-brand','DRAGON BALL GT')]:
            assert member(root,key).get('aria-label')==expected,(n,key)
        assert not root.xpath('//s:text',namespaces=SVG) and audit['native_outline_checks']['native_outlined_text'] and audit['footer_gap_and_group_idempotent']
        for im in root.xpath('//s:image',namespaces=SVG):
            link=im.get(XLINK) or im.get('href');assert link and not Path(link).is_absolute() and (source_file.parent/link).is_file(),(n,link)
        assert audit['source_scan_sha256']==card['source_scan_sha256']==digest(ROOT/card['original_scan']) and audit['svg_sha256']==digest(source_file)
        lines=sorted((int(e.get('id').split('-')[-1]),e.get('aria-label'))for e in root.xpath('//*[starts-with(@id,"rules-line-")]'))
        assert ' '.join(v for _,v in lines)==card['modern_rules'] and 1<=len(lines)<=5
        count=5 if n<=245 else 6; stars=member(root,'footer-rarity').xpath('./s:polygon',namespaces=SVG)
        assert len(stars)==card['rarity_stars']==count
        assert card['rarity']==('Rare' if count==5 else 'Ultra Rare')
        for star,position in zip(stars,FOOTER[count]):
            coords=tuple(map(float,star.get('transform')[10:-1].split()));assert coords==position
        if n in PERSONALITIES:
            level,pur,stages=PERSONALITIES[n];assert (card['level'],card['pur'],card['stages'],card['is_hi_tech'])==(level,pur,stages,False)
            assert [member(root,k).get('aria-label') for k in ['v3-level-number','concept-pur-number']]==[str(level),str(pur)]
            assert [member(root,f'power-stage-value-{i}').get('aria-label') for i in range(17)]==[f'{v:,}' for v in stages]
        if n in BACKERS:
            name,pur,stages=BACKERS[n];spec=back[n];component=read(spec['native_path']);assert digest(ROOT/spec['native_path'])==spec['native_sha256']
            assert (spec['character'],spec['pur'],spec['stages'])==(name,pur,stages)
            assert member(root,'concept-pur-number').get('aria-label')==component['pur']['text']==str(pur)
            assert [member(root,f'backer-stage-value-{i}').get('aria-label') for i in range(6)]==[f'{v:,}'for v in stages]==[s['text'] for s in component['stages']]
            assert component['power']['text']==spec['power'] and 'Endurance' not in spec['power'] and 'Limit 1' not in spec['power']
        if n in PANELS:
            panel=card['attack_panel'];assert (card['printed_cost'],value(panel['life_cards']),value(panel['stages']))==PANELS[n],n
            assert 'DAMAGE: '+card['attack']['damage']+'.' in card['modern_rules']
        img=ROOT/card['artwork_path'];assert Image.open(img).size==(2066,1412)
        artwork_hash=digest(img);assert artwork_hash==ref['artwork_sha256'];art_hashes.add(artwork_hash)
        if n in MASTERIES:
            assert root.getroot().get('data-master-sha256')==MASTER_SHA
            assert member(root,'v2-artwork-window')[0].get('d')=='M16 146H1043V600L529.5 852L16 600Z'
            assert member(root,'mastery-style-emblem').get('data-style')==MASTERIES[n] and len(member(root,'mastery-pointed-artwork-rails'))==2
            donor=ET.parse(ROOT/'native/donors'/(card['style']+'.svg'))
            def paints(svg):return [(v.get('fill'),v.get('stroke')) for v in member(svg,'matching-upper-left-power-corner').iter()]
            assert paints(root)==paints(donor)
        for key,size in [('image',(1060,1484)),('download',(2120,2968))]:
            regular=audit['exports'][key];decoded_file(ROOT/card[key],size,regular);assert regular['native_png_pixel_match']
            if n in foil:
                f=foil[n][key];assert card['finishes']['regular'][key]==card[key] and card['finishes']['foil'][key]==f['path']
                decoded_file(ROOT/f['path'],size,f);assert f['sha256']!=regular['sha256'] and f['protected_pixels_unchanged']>size[0]*size[1]*.20
    assert len(art_hashes)==50 and all(len(list((ROOT/f).glob('*.webp')))==n for f,n in [('display',50),('downloads',50),('foil/display',5),('foil/downloads',5)])
    assert digest(ROOT/'native/assets/Baby-Saga-Set-Emblem.png')==read('native/assets/emblem-approval.json')['sha256']
    grouped=[c['number']for c in cards if 'deck_copy_group'in c];assert grouped==[202,204,211,212]
    report={'range':[201,250],'cards':50,'rares':45,'ultra_rares':5,'lossless_webp_exports':110,'regular_native_png_pixel_matches':100,'foil_lossless_pixel_matches':10,'unique_illustrations':50,'fixed_personalities':9,'personality_stage_rows_checked':153,'named_backers':2,'backer_stage_rows_checked':12,'total_stage_rows_checked':165,'pur_values_checked':11,'attack_panels_checked':16,'masteries':sorted(MASTERIES),'native_mastery_source_sha256':MASTER_SHA,'grouped_deck_copy_limits':grouped,'crd_and_deck_construction_entries_checked':[c['number']for c in cards if c['crd_review']['card_specific_clarifications']]}
    (ROOT/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
    print('Verified all 50 cards, 110 lossless WebPs, 165 stage values, 16 attack panels, six Masteries and two Backers.')

if __name__=='__main__':main()
