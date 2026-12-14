"""Build the numbered Shadow Dragon Saga cards from cards.json and their separate illustrations."""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import math
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path
from concurrent.futures import ProcessPoolExecutor, as_completed
from copy import deepcopy
from pathlib import Path
from PIL import Image, ImageChops
from lxml import etree as ET

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent
sys.path.insert(0, str(NATIVE / 'scripts'))
from native_helpers import X, S, digest, get, parse, replace, rules, save, wrap_rules, text, rarity, elem, dependencies
from shadow_family import shadow_title as card_title, shadow_identity as set_identity, cracked
from personality_levels import apply_level
from middle_label_v3 import label
from text_layout_v3 import validate
from align_power_icon import align_power_icon
import footer_spacing
from editor_layers import label_layers
from sensei_details_v3 import capacity_number,CATEGORY_ANCHOR

def set_backer(root, spec):
    for i, value in enumerate(spec['stages']):
        row = get(root, f'backer-stage-{i}')
        row.set('data-stage-value', str(value))
        ident = f'backer-stage-value-{i}'
        string = f'{value:,}'
        _, bounds = text(string, 'Teko-SemiBold.ttf', 49, 0, 27, ident, vertical_ignore_punctuation=True)
        digits, _ = text(string, 'Teko-SemiBold.ttf', 49, 220-bounds[0]/2, 27, ident, vertical_ignore_punctuation=True)
        replace(root, ident, digits)
    pur, _ = text(str(spec['pur']), 'Teko-SemiBold.ttf', 95, 110, 908.5,
                  'concept-pur-number', fill='#f4f4f2', vertical_ignore_punctuation=True)
    replace(root, 'concept-pur-number', pur)

def set_personality(root, card):
    """Rebuild all printed rows within the shared V3 stage column."""
    # The illustration is composed for the visible width left of the stage column.
    apply_level(root, card['level'])
    glyphs = json.loads((NATIVE/'assets/text/personality-levels.json').read_text())
    pur = get(root, 'concept-pur-number')
    if card['pur'] is None:
        pur.getparent().remove(pur)
    else:
        shape = glyphs[str(card['pur'])]['d']
        pen = BoundsPen(None)
        parse_path(shape, pen)
        x0, y0, x1, y1 = pen.bounds
        scale = 65 / (y1 - y0)
        pur = get(root, 'concept-pur-number')
        pur.set('d', shape)
        pur.set('transform', f'translate({110-(x0+x1)*scale/2} {908.5-(y0+y1)*scale/2}) scale({scale})')
        pur.set('aria-label', str(card['pur']))
    column = get(root, 'power-stages-v3')
    panel = deepcopy(column[0][0])
    for row in list(column):
        column.remove(row)
    count = len(card['stages'])
    assert count in (11,17) and card['stages'][-1] == 0
    column.set('data-stage-count', str(count))
    # The master panel starts at y=-2.59 and centers its ink at y=27.
    # Fill all 706 units of the art window, with equally spaced rows and narrow clear gaps.
    pitch = 706 / count
    factor = (pitch - 3.2) / 58.6818181818182
    for index, value in enumerate(card['stages']):
        row = elem('g',column,id=f'power-stage-{index}',data_stage_value='backer' if value is None else value,
                   transform=f'translate(811 {146 + 2.590909090909*factor + index*pitch})')
        outline = deepcopy(panel)
        outline.set('transform', f'scale(1 {factor})')
        row.append(outline)
        if value is None:
            continue
        ink = f'{value:,}'
        ident = f'power-stage-value-{index}'
        _, (width, _) = text(ink,'Teko-SemiBold.ttf',49 if count == 11 else 39,0,27*factor,ident,
                             vertical_ignore_punctuation=True)
        digits, _ = text(ink,'Teko-SemiBold.ttf',49 if count == 11 else 39,220-width/2,27*factor,ident,
                         vertical_ignore_punctuation=True)
        row.append(digits)
    root.set('data-personality-level', str(card['level']))
    root.set('data-pur', str(card['pur']))
    root.set('data-hi-tech', str(card.get('hi_tech',False)).lower())


def export_native(path, width, dest):
    env = {**os.environ, 'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1'}
    result = subprocess.run(['inkscape',str(path),'--export-type=png',
                             f'--export-width={width}','--export-filename=-'],
                            env=env,check=True,capture_output=True)
    if b'ImageMagick' in result.stderr and b'not found' in result.stderr:
        raise ValueError(result.stderr.decode()[:600])
    with Image.open(io.BytesIO(result.stdout)) as source:
        rgb=source.convert('RGB')
        assert rgb.size==(width, width*7//5)
        temp=dest.with_name(dest.name+'.tmp')
        rgb.save(temp,format='WEBP',lossless=True,method=3,exact=True)
        with Image.open(temp) as restored:
            assert ImageChops.difference(rgb,restored.convert('RGB')).getbbox() is None
        temp.replace(dest)
        return {'width':rgb.width,'height':rgb.height,'decoded_rgb_sha256':hashlib.sha256(rgb.tobytes()).hexdigest(),
                'sha256':digest(dest),'bytes':dest.stat().st_size,'native_png_pixel_match':True}


def build(card):
    code=card['code']
    personal=bool(card['level'])
    is_ball=card['category']=='DRAGON BALL'
    donor=card['category'].title() if personal or is_ball else card['style']
    is_sensei=card['category']=='SENSEI'
    if is_sensei:donor='Sensei'
    if card['category']=='MASTERY':donor=card['style']+'-Mastery'
    root=parse(NATIVE/'donors'/(donor+'.svg'))
    root.attrib.pop('data-example-game-data',None)
    root.set('role','img')
    for key,value in {'template-status':'production-card','card-id':card['id'],
                      'card-number':card['number'],'card-family':card['category'],
                      'rules-origin':card['rule_origin'],'subset':card['group']}.items():
        root.set('data-'+key,value)
    root.set('aria-label',f"{card['set']} {card['number']} {card['name']}")
    root.find('{'+S+'}title').text=card['name']
    desc=root.find('{'+S+'}desc')
    if desc is None:desc=elem('desc',root)
    desc.text=card['group']+'. '+card['category'].title()+'. '+card['modern_rules']
    is_z = card['game']=='Dragon Ball Z'
    if is_z:
        fields=parse(NATIVE/'assets/world-games-footer.svg')
        for field in ('saga-emblem','footer-text-block'):
            replace(root,field,deepcopy(get(fields,field)))
    else:
        set_identity(root)
    replace(root,'card-title',card_title(card['name'],personal))
    if is_sensei:replace(root,'sensei-deck-capacity',capacity_number(str(card['sensei_deck_size'])))
    else:replace(root,'card-category',label(card['category'])[0])
    orb=parse(NATIVE/'donors/Freestyle.svg')
    replace(root,'footer-rarity',deepcopy(get(orb,'footer-rarity')))
    rarity(root,card['rarity_stars'])
    replace(root,'card-number',text(card['number'],'Teko-SemiBold.ttf',53,877.15,1409.5,'card-number')[0])
    art=ROOT/card['artwork_path']
    svg=ROOT/card['svg']
    if card['hi_tech']:
        for ident in ('original-site-frame','retained-illustration','clean-native-artwork-rails'):
            found=root.xpath('//*[@id=$id]',id=ident)
            if found:found[0].getparent().remove(found[0])
        layer=elem('g',id='hi-tech-artwork')
        root.insert(root.index(get(root,'power-stages-v3')),layer)
        backdrop=elem('image',layer,id='painted-backdrop',x=0,y=0,width=1060,height=1484)
        ink_plate = NATIVE / 'art' / ('Ink-' + code + '.png')
        if ink_plate.is_file():
            backdrop.set('{'+X+'}href', '../art/' + ink_plate.name)
        else:
            backdrop.set('{'+X+'}href','../art/Back-'+card['character'].replace(' ','-')+'.png')
        with Image.open(art) as im: iw,ih=im.size
        # Fit all visible ink between the title and the middle bar.
        scale=min(744/iw,716/ih)
        width,height=iw*scale,ih*scale
        # These two source poses extend beyond a print edge. Place that edge under
        # the title rail and the lower edge behind the middle bar.
        placement=json.loads((NATIVE/'portrait-framing.json').read_text())[code]
        x,y,width=placement
        height=width*ih/iw
        clip=elem('clipPath',root.find('{'+S+'}defs'),id='character-art-boundary')
        elem('rect',clip,x=0,y=0,width=1060,height=852)
        face=elem('g',layer,id='print-matched-portrait',clip_path='url(#character-art-boundary)')
        fg=elem('image',face,id='card-illustration',x=x,y=y,width=width,height=height)
        fg.set('{'+X+'}href',os.path.relpath(art,svg.parent))
    elif is_ball:
        cracked(root,card['dragon_ball_number'])
        get(root,'retained-shenron-full-art').set('{'+X+'}href',os.path.relpath(art,svg.parent))
    else:
        with Image.open(art) as im:assert im.size==(2066,1412)
        get(root,'card-illustration').set('{'+X+'}href',os.path.relpath(art,svg.parent))
    if card.get('starburst'):root.set('data-gt-starburst','true')
    if personal:set_personality(root,card)
    if card.get('backer'):
        # GT backers put the style mark on the right, opposite the PUR.
        for marker in ('tokui-waza-symbol','tokui-waza-smoky-backing'):
            node=get(root,'red-tokui-waza-symbol' if marker=='tokui-waza-symbol' and card['style']=='Red' else marker);node.set('transform','translate(860 0) '+node.get('transform',''))
        backed=parse(NATIVE/'donors/Freestyle-Backer.svg')
        for group in ['gt-backer-stages','pur-brushstroke-horizontal']:
            layer=deepcopy(get(backed,group))
            dependencies(root,backed,layer)
            root.append(layer)
        set_backer(root,card['backer'])
    group=elem('g',root,id='rules',data_state='filled',aria_label=card['modern_rules'])
    if card.get('hi_tech') and card['modern_rules']=='':
        group.set('data-state','inherited-from-backer')
    c=dict(card)
    if is_sensei:
        c['rules_max_width']=548
        c['rule_left']=74
    for scale in (1,.96,.92,.88,.84,.80,.76,.72,.68,.64,.60,.58,.56):
        c['rules_text_scale']=scale
        try:c['rule_lines']=wrap_rules(c) if c['modern_rules'] else [];break
        except AssertionError:continue
    else:raise ValueError('Rules overflow '+code)
    report,line=rules(group,c,False)
    if line:
        probe=ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484')
        probe.append(deepcopy(group))
        icon=align_power_icon(probe,'power-icon',f'rules-line-{line}')
        replace(root,'power-icon',deepcopy(get(probe,'power-icon')))
    else:icon=None
    assert get(root,'footer-brand').get('aria-label')==card['game'].upper()
    for im in root.xpath('//*[local-name()="image"]'):
        href=im.get('{'+X+'}href') or im.get('href')
        assert href and not Path(href).is_absolute() and (svg.parent/href).is_file(),href
    label_layers(root)
    save(root,svg)
    footer_spacing.change(svg,normalize_gap=True)
    root=parse(svg)
    b=footer_spacing.bounds(svg); checks=validate(root,b)
    for det,target in [('saga-emblem',(211.75,1409.5)),('card-category',CATEGORY_ANCHOR if is_sensei else (529.5,908.5))]:
        x,y,w,h=b[det];assert abs(x+w/2-target[0])<.03 and abs(y+h/2-target[1])<.03
    assert ' '.join(r['text'] for r in report)==card['modern_rules']
    # Check the Shadow Dragon orb footer mark at the 1060-unit master size.
    shield_width,shield_height=b['saga-emblem'][2:]
    if not is_z: assert abs(shield_width-93.671787)<.03 and abs(shield_height-73.881973)<.03
    if personal:
        x,y,w,h=b['v3-level-number']
        assert 20 < x < 100 and x+w < 170 and 0 <= y < 40 and 70 < h < 115,(code,'level badge bounds',b['v3-level-number'])
    if personal or card.get('backer'):
        src=card if personal else card['backer']
        if src['pur'] is not None: assert get(root,'concept-pur-number').get('aria-label')==str(src['pur'])
        for i,v in enumerate(src['stages']):
            ident=('power-stage-value-' if personal else 'backer-stage-value-')+str(i)
            if v is None:
                assert ident not in b
                continue
            x,y,w,h=b[ident];assert get(root,ident).get('aria-label')==f'{v:,}'
            assert x>810 and abs(x+w-1031)<.035 and 146<=y and y+h<=853,(code,ident,b[ident])
    exports={kind:export_native(svg,width,ROOT/card[kind]) for kind,width in [('image',1060),('download',2120)]}
    proof={'id':card['id'],'number':card['number'],'svg_sha256':digest(svg),'art_sha256':digest(art),
           'v3':checks,'rule_scale':c['rules_text_scale'],'rules':report,'icon':icon,
           'stage_count':len((card.get('backer') or card).get('stages') or []),'exports':exports}
    (ROOT/'audit'/(code+'.json')).write_text(json.dumps(proof,indent=2)+'\n')
    return code

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('codes',nargs='*')
    parser.add_argument('--workers',type=int,default=3)
    args=parser.parse_args()
    cards=json.loads((ROOT/'cards.json').read_text())
    if args.codes:
        unknown=set(args.codes)-{c['code'] for c in cards}
        if unknown:parser.error(f'Unknown codes {unknown}')
        cards=[c for c in cards if c['code'] in args.codes]
    for folder in ['display','downloads','native/masters','audit']:(ROOT/folder).mkdir(parents=True,exist_ok=True)
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        pending={pool.submit(build,c):c['code'] for c in cards}
        failed=[]
        for future in as_completed(pending):
            try:print('Verified',future.result(),flush=True)
            except Exception as error:
                failed.append(pending[future]);print('ERROR',pending[future],str(error.__cause__),file=sys.stderr,flush=True)
        if failed:raise SystemExit(f'Failed {failed}')
