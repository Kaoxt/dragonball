"""Rebuild the Baby Saga 051–100 native cards and verify both lossless exports."""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from copy import deepcopy
from pathlib import Path
from PIL import Image, ImageChops
from lxml import etree as ET

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent
sys.path.insert(0, str(NATIVE / 'scripts'))
from native_helpers import X, S, digest, get, parse, replace, rules, save, wrap_rules, text
from title_fit_v3 import title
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
    donor='Freestyle-Backer' if card.get('backer') else card['style']
    root=parse(NATIVE/'donors'/(donor+'.svg'))
    root.set('data-card-id',key)
    root.set('data-card-number',str(num))
    root.set('data-card-family',card['category'])
    root.set('aria-label',f"Baby Saga {num}: {card['name']}")
    root.find('{'+S+'}title').text=card['name']
    replace(root,'card-title',title(card['name'])[0])
    replace(root,'card-category',label(card['category'])[0])
    # All 50 prints are common. The one-star frame supplies the original centered star.
    ref=parse(NATIVE/'donors/Freestyle.svg')
    replace(root,'footer-rarity',deepcopy(get(ref,'footer-rarity')))
    replace(root,'card-number',text(str(num),'Teko-SemiBold.ttf',53,877.15,1409.5,'card-number')[0])
    art=ROOT/card['artwork_path']
    with Image.open(art) as im: assert im.size==(2066,1412)
    get(root,'card-illustration').set('{'+X+'}href','../assets/'+art.name)
    if 'backer' in card: set_backer(root,card['backer'])
    card['rule_lines']=wrap_rules(card)
    rule_report,iconline=rules(root,card,False)
    glyphs=get(root,'footer-brand')
    assert glyphs.get('aria-label')=='DRAGON BALL GT'
    assert get(root,'footer-rarity').get('data-star-count')=='1'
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
           'backer':card.get('backer'),'exports':exports}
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
