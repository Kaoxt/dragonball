"""Rebuild the Baby Saga 151–200 native cards and verify both lossless exports."""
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
from native_helpers import X, S, digest, get, parse, replace, rules, save, wrap_rules, text, rarity, elem
from title_fit_v3 import title
from personality_levels import apply_level
from dragon_ball_v3 import star
from star_layout import OFFSETS, REVISION
from middle_label_v3 import label
from text_layout_v3 import validate
from align_power_icon import align_power_icon
import footer_spacing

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
    """Rebuild all seventeen printed rows within the shared V3 stage column."""
    # Center the full-height portrait in the visible area left of the stage column.
    # Its unshifted background remains visible through the small gaps at the far right.
    portrait = get(root, 'card-illustration')
    base = deepcopy(portrait)
    base.set('id', 'stage-gap-illustration')
    portrait.addprevious(base)
    portrait.set('x', '-94')
    defs = root.find('{'+S+'}defs')
    gradient = elem('linearGradient',defs,id='portrait-stage-edge-blend',gradientUnits='userSpaceOnUse',
                    x1=815,y1=0,x2=935,y2=0)
    elem('stop',gradient,offset=0,stop_color='white')
    elem('stop',gradient,offset=1,stop_color='black')
    mask = elem('mask',defs,id='portrait-stage-edge-mask',maskUnits='userSpaceOnUse',x=14,y=146,width=1033,height=706)
    elem('rect',mask,x=14,y=146,width=1033,height=706,fill='url(#portrait-stage-edge-blend)')
    portrait.set('mask','url(#portrait-stage-edge-mask)')
    portrait.set('data-horizontal-offset','-108')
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
    assert len(card['stages']) == 17 and card['stages'][-1] == 0
    column.set('data-stage-count', '17')
    # The master panel starts at y=-2.59 and centers its ink at y=27.
    # Fill all 706 units of the art window, with 17 equal rows and narrow clear gaps.
    pitch = 706 / 17
    factor = (pitch - 3.2) / 58.6818181818182
    for index, value in enumerate(card['stages']):
        row = elem('g',column,id=f'power-stage-{index}',data_stage_value=value,
                   transform=f'translate(811 {146 + 2.590909090909*factor + index*pitch})')
        outline = deepcopy(panel)
        outline.set('transform', f'scale(1 {factor})')
        row.append(outline)
        ink = f'{value:,}'
        ident = f'power-stage-value-{index}'
        _, (width, _) = text(ink,'Teko-SemiBold.ttf',39,0,27*factor,ident,
                             vertical_ignore_punctuation=True)
        digits, _ = text(ink,'Teko-SemiBold.ttf',39,220-width/2,27*factor,ident,
                         vertical_ignore_punctuation=True)
        row.append(digits)
    root.set('data-personality-level', str(card['level']))
    root.set('data-pur', str(card['pur']))
    root.set('data-hi-tech', 'false')


def set_dragon_ball(root, card):
    count = card['dragon_ball_number']
    group = get(root, 'dragon-ball-emblem-stars')
    for member in list(group):
        group.remove(member)
    # Five and six use the approved December 4 offsets. Seven follows the printed 2–3–2 pattern.
    offsets = OFFSETS[count] if count in (5,6) else [(-.245,-.40),(.245,-.40),(-.50,0),(0,0),(.50,0),(-.245,.40),(.245,.40)]
    for index,(dx,dy) in enumerate(offsets,1):
        elem('polygon',group,id=f'dragon-ball-emblem-star-{index}',
             points=star(130+118*dx,887+118*dy,118*.21),fill='#080708')
    for el in (group, get(root,'dragon-ball-left-emblem')):
        el.set('data-star-count',str(count))
    group.set('data-layout', REVISION if count in (5,6) else 'original-score-seven-star-2-3-2')
    root.set('data-dragon-ball-number',str(count))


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
        rgb.save(temp,format='WEBP',lossless=True,method=3)
        with Image.open(temp) as restored:
            assert ImageChops.difference(rgb,restored.convert('RGB')).getbbox() is None
        temp.replace(dest)
        return {'width':rgb.width,'height':rgb.height,'decoded_rgb_sha256':hashlib.sha256(rgb.tobytes()).hexdigest(),
                'sha256':digest(dest),'bytes':dest.stat().st_size,'native_png_pixel_match':True}

def build(card):
    key=card['id']; num=card['number']
    category=card['category']
    personality=category in ('HERO','VILLAIN')
    ball=category=='DRAGON BALL'
    donor=(category.title() if personality else 'Dragon-Ball' if ball else
           card['style']+'-Mastery' if category=='MASTERY' else 'Freestyle-Backer' if card.get('backer') else card['style'])
    root=parse(NATIVE/'donors'/(donor+'.svg'))
    root.attrib.pop('data-example-game-data',None)
    root.set('data-template-status','production-card')
    root.set('data-card-id',key)
    root.set('data-card-number',str(num))
    root.set('data-card-family',card['category'])
    root.set('aria-label',f"Baby Saga {num}: {card['name']}")
    root.find('{'+S+'}title').text=card['name']
    replace(root,'card-title',title(card['name'],209.5,849.5)[0] if personality else title(card['name'])[0])
    replace(root,'card-category',label(card['category'])[0])
    # Start with the shared native one-star orb and apply the verified regular-print rarity.
    ref=parse(NATIVE/'donors/Freestyle.svg')
    replace(root,'footer-rarity',deepcopy(get(ref,'footer-rarity')))
    rarity(root,card['rarity_stars'])
    replace(root,'card-number',text(str(num),'Teko-SemiBold.ttf',53,877.15,1409.5,'card-number')[0])
    art=ROOT/card['artwork_path']
    if ball:
        with Image.open(art) as im: assert im.size==(1060,1484)
        assert get(root,'retained-shenron-full-art').get('{'+X+'}href')=='../assets/'+art.name
        set_dragon_ball(root,card)
    else:
        with Image.open(art) as im: assert im.size==(2066,1412)
        get(root,'card-illustration').set('{'+X+'}href','../assets/'+art.name)
    if personality: set_personality(root,card)
    if 'backer' in card: set_backer(root,card['backer'])
    card['rule_lines']=wrap_rules(card)
    rule_report,iconline=rules(root,card,False)
    glyphs=get(root,'footer-brand')
    assert glyphs.get('aria-label')=='DRAGON BALL GT'
    assert get(root,'footer-rarity').get('data-star-count')==str(card['rarity_stars'])
    svg=ROOT/card['svg']
    for im in root.xpath('//*[local-name()="image"]'):
        href=im.get('{'+X+'}href') or im.get('href')
        assert href and not Path(href).is_absolute() and (svg.parent/href).is_file(),href
    icon_audit=None
    if iconline:
        # Only vector geometry is relevant to this measurement. Suppress unneeded raster decoding.
        probe=deepcopy(root)
        for im in probe.xpath('//*[local-name()="image"]'):
            im.getparent().remove(im)
        icon_audit=align_power_icon(probe,'power-icon',f'rules-line-{iconline}')
        repeated=align_power_icon(probe,'power-icon',f'rules-line-{iconline}')
        assert repeated['vertical_shift']==0
        replace(root,'power-icon',deepcopy(get(probe,'power-icon')))
    save(root,svg)
    footer_spacing.change(svg,normalize_gap=True)
    assert not footer_spacing.change(svg,normalize_gap=True)['changed']
    root=parse(svg)
    b=footer_spacing.bounds(svg)
    check=validate(root,b)
    for key_id,center in [('saga-emblem',(211.75,1409.5)),('card-category',(529.5,908.5))]:
        x,y,w,h=b[key_id];assert abs(x+w/2-center[0])<.03 and abs(y+h/2-center[1])<.03
    if personality:
        assert get(root,'v3-level-number').get('aria-label')==str(card['level'])
        assert get(root,'concept-pur-number').get('aria-label')==str(card['pur'])
        for i,value in enumerate(card['stages']):
            ident=f'power-stage-value-{i}';x,y,w,h=b[ident]
            assert get(root,ident).get('aria-label')==f'{value:,}'
            assert 812<x and abs(x+w-1031)<.04 and 146<=y and y+h<853
    if ball:
        assert len(get(root,'dragon-ball-emblem-stars'))==card['dragon_ball_number']
    if card.get('backer'):
        for i,value in enumerate(card['backer']['stages']):
            ident=f'backer-stage-value-{i}'; x,y,w,h=b[ident]
            assert get(root,ident).get('aria-label')==f'{value:,}'
            assert 812<x and abs(x+w-1031)<.04
        assert get(root,'concept-pur-number').get('aria-label')==str(card['backer']['pur'])
    assert not root.xpath('//*[local-name()="text"]')
    exports={kind:export_native(svg,width,ROOT/card[kind])
             for kind,width in [('image',1060),('download',2120)]}
    audit={'id':key,'number':num,'source_scan_sha256':card['source_scan_sha256'],
           'svg_sha256':digest(svg),'native_outline_checks':check,'rules_lines':rule_report,
           'icon_alignment':icon_audit,'footer_gap_and_group_idempotent':True,
           'backer':card.get('backer'),'level':card.get('level'),'pur':card.get('pur'),'stages':card.get('stages'),
           'dragon_ball_number':card.get('dragon_ball_number'),'rarity_stars':card['rarity_stars'],'exports':exports}
    (ROOT/'audit'/f'{num:03d}.json').write_text(json.dumps(audit,indent=2)+'\n')
    return num

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('numbers',nargs='*',type=int)
    p.add_argument('--workers',type=int,default=3);args=p.parse_args()
    cards=json.loads((ROOT/'new-cards.json').read_text())
    for folder in ['display','downloads','native/masters','audit']:(ROOT/folder).mkdir(parents=True,exist_ok=True)
    chosen=[c for c in cards if not args.numbers or c['number'] in args.numbers]
    if not chosen or (args.numbers and set(args.numbers)!={c['number'] for c in chosen}):p.error('Unknown Baby Saga card number')
    failures=[]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures={pool.submit(build,c):c['number'] for c in chosen}
        for future in as_completed(futures):
            try: print('Verified',future.result(),flush=True)
            except Exception as e:
                print('ERROR',futures[future],repr(e),str(e.__cause__),file=sys.stderr,flush=True)
                failures.append(futures[future])
    if failures:raise SystemExit(f'Failed: {failures}')
