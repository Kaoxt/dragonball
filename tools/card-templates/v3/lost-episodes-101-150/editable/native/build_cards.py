"""Build the numbered Lost Episodes Saga cards from cards.json and their separate illustrations."""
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
from PIL import Image, ImageChops, ImageStat
from lxml import etree as ET

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent
sys.path.insert(0, str(NATIVE / 'scripts'))
from native_helpers import X, S, digest, get, parse, replace, rules, save, wrap_rules, text, rarity, elem, dependencies
from lost_family import set_title as card_title, set_identity
from personality_levels import apply_level
from middle_label_v3 import label
from sensei_details_v3 import CATEGORY_ANCHOR,capacity_number
from text_layout_v3 import validate
from align_power_icon import align_power_icon
import footer_spacing
from editor_layers import label_layers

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

def place_portrait(root):
    # Keep the original illustration editable. Center the portrait on the open panel.
    illustration=get(root, 'card-illustration')
    underlying=deepcopy(illustration)
    underlying.set('id','portrait-under-stage-rail')
    illustration.addprevious(underlying)
    illustration.set('x','-98.5')
    defs=root.find('{'+S+'}defs')
    gradient=elem('linearGradient',defs,id='portrait-rail-fade',gradientUnits='userSpaceOnUse',
                  x1='813',y1='0',x2='933',y2='0')
    elem('stop',gradient,offset='0',stop_color='white')
    elem('stop',gradient,offset='1',stop_color='black')
    mask=elem('mask',defs,id='portrait-alignment-mask',maskUnits='userSpaceOnUse',
              x='14',y='146',width='1033',height='706')
    elem('rect',mask,x='14',y='146',width='1033',height='706',fill='url(#portrait-rail-fade)')
    illustration.set('mask','url(#portrait-alignment-mask)')

def set_personality(root, card):
    """Rebuild all printed rows within the shared V3 stage column."""
    # Individual portraits are composed for the open artwork area before the rails.
    apply_level(root, card['level'])
    glyphs = json.loads((NATIVE/'assets/text/personality-levels.json').read_text())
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
        row = elem('g',column,id=f'power-stage-{index}',data_stage_value=value,
                   transform=f'translate(811 {146 + 2.590909090909*factor + index*pitch})')
        outline = deepcopy(panel)
        outline.set('transform', f'scale(1 {factor})')
        row.append(outline)
        ink = f'{value:,}'
        ident = f'power-stage-value-{index}'
        _, (width, _) = text(ink,'Teko-SemiBold.ttf',49 if count == 11 else 39,0,27*factor,ident,
                             vertical_ignore_punctuation=True)
        digits, _ = text(ink,'Teko-SemiBold.ttf',49 if count == 11 else 39,220-width/2,27*factor,ident,
                         vertical_ignore_punctuation=True)
        row.append(digits)
    root.set('data-personality-level', str(card['level']))
    root.set('data-pur', str(card['pur']))
    root.set('data-hi-tech', 'false')


def export_native(path, width, dest, art):
    env = {**os.environ, 'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1'}
    result = subprocess.run(['inkscape',str(path),'--export-type=png',
                             f'--export-width={width}','--export-filename=-'],
                            env=env,check=True,capture_output=True)
    if b'ImageMagick' in result.stderr and b'not found' in result.stderr:
        raise ValueError(result.stderr.decode()[:600])
    with Image.open(io.BytesIO(result.stdout)) as source:
        rgb=source.convert('RGB')
        assert rgb.size==(width, width*7//5)
        factor = width // 1060
        # Sample the unobstructed artwork region inside every family of V3 frame.
        box = (90, 260, 720, 740)
        visible = rgb.crop(tuple(n * factor for n in box))
        family=parse(path).get('data-card-family')
        portrait = family in ('HERO','VILLAIN')
        offset_x = 225 if portrait else 0
        with Image.open(art) as original:
            image=original.convert('RGB')
            if family=='SENSEI':
                # Sensei art has its own full-width viewport and vertical rails.
                box=(210,270,700,700)
                visible=rgb.crop(tuple(n*factor for n in box))
                scale=min(1060/2066,706.6666666666666/1412)
                x0=(1060-2066*scale)/2
                y0=146+(706.6666666666666-1412*scale)/2
                expected=image.crop((round((box[0]-x0)/scale),round((box[1]-y0)/scale),round((box[2]-x0)/scale),round((box[3]-y0)/scale)))
            else:
                expected=image.crop(((box[0]-14)*2+offset_x,(box[1]-146)*2,(box[2]-14)*2+offset_x,(box[3]-146)*2))
        metric_size = (42, 32)
        def sample(image):
            return image.resize(metric_size, Image.Resampling.BOX)
        artwork_error = sum(ImageStat.Stat(ImageChops.difference(sample(visible), sample(expected))).mean) / 3
        assert artwork_error < 5.0, f'Artwork differs from its source inside {path.name}: {artwork_error:.2f}'
        temp=dest.with_name(dest.name+'.tmp')
        rgb.save(temp,format='WEBP',lossless=True,method=2,exact=True)
        with Image.open(temp) as restored:
            assert ImageChops.difference(rgb,restored.convert('RGB')).getbbox() is None
        temp.replace(dest)
        return {'width':rgb.width,'height':rgb.height,'decoded_rgb_sha256':hashlib.sha256(rgb.tobytes()).hexdigest(),
                'sha256':digest(dest),'bytes':dest.stat().st_size,'native_png_pixel_match':True,'source_art_mean_channel_error':round(artwork_error,3)}


def build(card):
    code=card['code']
    personal=bool(card['level'])
    sensei=card['category']=='SENSEI'
    donor=card['category'].title() if personal or sensei else card['style']
    root=parse(NATIVE/'donors'/(donor+'.svg'))
    root.attrib.pop('data-example-game-data',None)
    root.set('role','img')
    for key,value in {'template-status':'production-card','card-id':card['id'],
                      'card-number':card['number'],'card-family':card['category'],
                      'rules-origin':card['rule_origin'],'subset':card['group']}.items():
        root.set('data-'+key,value)
    root.set('aria-label',f"Lost Episodes Saga {card['number']} {card['name']}")
    root.find('{'+S+'}title').text=card['name']
    desc=root.find('{'+S+'}desc')
    if desc is None:desc=elem('desc',root)
    desc.text=card['group']+'. '+card['category'].title()+'. '+card['modern_rules']
    set_identity(root)
    replace(root,'card-title',card_title(card['name'],personal))
    if sensei:
        replace(root,'sensei-deck-capacity',capacity_number(str(card['sensei_deck_size'])))
    else:
        replace(root,'card-category',label(card['category'])[0])
    orb=parse(NATIVE/'donors/Freestyle.svg')
    replace(root,'footer-rarity',deepcopy(get(orb,'footer-rarity')))
    rarity(root,card['rarity_stars'])
    replace(root,'card-number',text(card['number'],'Teko-SemiBold.ttf',53,877.15,1409.5,'card-number')[0])
    art=ROOT/card['artwork_path']
    svg=ROOT/card['svg']
    with Image.open(art) as im:assert im.size==(2066,1412)
    get(root,'card-illustration').set('{'+X+'}href',os.path.relpath(art,svg.parent))
    if card.get('starburst'):root.set('data-gt-starburst','true')
    if personal:
        place_portrait(root)
        set_personality(root,card)
    if card.get('backer'):
        # GT backers put the style mark on the right, opposite the PUR.
        mark_id='red-tokui-waza-symbol' if card['style']=='Red' else 'tokui-waza-symbol'
        for marker in (mark_id,'tokui-waza-smoky-backing'):
            node=get(root,marker);node.set('transform','translate(860 0) '+node.get('transform',''))
        backed=parse(NATIVE/'donors/Freestyle-Backer.svg')
        for group in ['gt-backer-stages','pur-brushstroke-horizontal']:
            layer=deepcopy(get(backed,group))
            dependencies(root,backed,layer)
            root.append(layer)
        set_backer(root,card['backer'])
    group=elem('g',root,id='rules',data_state='filled',aria_label=card['modern_rules'])
    c=dict(card)
    if sensei:
        c.update(rules_max_width=548,rule_left=74)
    for scale in (1,.96,.92,.88,.84,.80,.76,.72,.68,.64,.60,.56):
        c['rules_text_scale']=scale
        try:c['rule_lines']=wrap_rules(c);break
        except AssertionError:continue
    else:raise ValueError('Rules overflow '+code)
    report,line=rules(group,c,False)
    if line:
        probe=ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484')
        probe.append(deepcopy(group))
        icon=align_power_icon(probe,'power-icon',f'rules-line-{line}')
        replace(root,'power-icon',deepcopy(get(probe,'power-icon')))
    else:icon=None
    assert get(root,'footer-brand').get('aria-label')=='DRAGON BALL GT'
    for im in root.xpath('//*[local-name()="image"]'):
        href=im.get('{'+X+'}href') or im.get('href')
        assert href and not Path(href).is_absolute() and (svg.parent/href).is_file(),href
    label_layers(root)
    save(root,svg)
    footer_spacing.change(svg,normalize_gap=True)
    root=parse(svg)
    b=footer_spacing.bounds(svg); checks=validate(root,b)
    for det,target in [('saga-emblem',(211.75,1409.5)),('card-category',CATEGORY_ANCHOR if sensei else (529.5,908.5))]:
        x,y,w,h=b[det];assert abs(x+w/2-target[0])<.03 and abs(y+h/2-target[1])<.03
    assert ' '.join(r['text'] for r in report)==card['modern_rules']
    # Check the Lost Episodes footer mark at the 1060-unit master size.
    shield_width,shield_height=b['saga-emblem'][2:]
    assert abs(shield_width-(888*73.88/895))<.03 and abs(shield_height-73.88)<.03
    if personal or card.get('backer'):
        src=card if personal else card['backer']
        assert get(root,'concept-pur-number').get('aria-label')==str(src['pur'])
        for i,v in enumerate(src['stages']):
            ident=('power-stage-value-' if personal else 'backer-stage-value-')+str(i)
            x,y,w,h=b[ident];assert get(root,ident).get('aria-label')==f'{v:,}'
            assert x>810 and abs(x+w-1031)<.035 and 146<=y and y+h<=853,(code,ident,b[ident])
    exports={kind:export_native(svg,width,ROOT/card[kind],art) for kind,width in [('image',1060),('download',2120)]}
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
