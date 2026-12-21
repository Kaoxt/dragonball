"""Rebuild the seven review images with the OCG V3 native components."""
from copy import deepcopy
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
import os
import subprocess
import sys
import tempfile

from lxml import etree as ET
from PIL import Image
from native_helpers import X, S, digest, get, parse, replace, rules, save, text, rarity, elem
from title_fit_v3 import title
from middle_label_v3 import label
from text_layout_v3 import validate
from align_power_icon import align_power_icon
from editor_layers import label_layers
import footer_spacing

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent


def outline_card(card):
    root = parse(NATIVE / 'donors' / (card['style'] + '.svg'))
    number = card['number']
    root.set('role', 'img')
    root.set('aria-label', f"{card['set']} {number} {card['name']}")
    for key, value in [('card-id', card['id']), ('card-number', number), ('card-family', card['category']),
                       ('template-status', 'review'), ('subset', card['subset'])]:
        root.set('data-' + key, value)
    root.find('{' + S + '}title').text = card['name']
    description = elem('desc', root)
    description.text = ' · '.join([card['subset'], card['category'], card['modern_rules']])
    series = 'Z' if card['game'] == 'Dragon Ball Z' else 'GT'
    if series == 'Z':
        replace(root, 'footer-text-block', parse(NATIVE / 'assets/Z-footer-text-block.svg'))
    replace(root, 'saga-emblem', parse(NATIVE / 'assets' / (series + '-saga-emblem.svg')))
    replace(root, 'card-title', title(card['name'])[0])
    replace(root, 'card-category', label(card['category'])[0])
    rarity(root, card['rarityStars'])
    replace(root, 'card-number', text(number,'Teko-SemiBold.ttf',53,877.15,1409.5,'card-number')[0])
    target = ROOT / card['svg']
    illustration = get(root, 'card-illustration')
    illustration.set('{' + X + '}href',os.path.relpath(ROOT / card['artwork'], target.parent))
    illustration.set('preserveAspectRatio', 'xMidYMid meet')
    with Image.open(ROOT / card['artwork']) as picture:
        assert picture.size == (2066,1412)
    group = elem('g', root, id='rules', data_state='filled', aria_label=card['modern_rules'])
    report, line = rules(group, card, False)
    assert ' '.join(r['text'] for r in report) == card['modern_rules']
    icon = None
    if line:
        probe = ET.Element('{' + S + '}svg', nsmap={None:S}, width='1060', height='1484', viewBox='0 0 1060 1484')
        probe.append(deepcopy(group))
        icon = align_power_icon(probe, 'power-icon', f'rules-line-{line}')
        assert align_power_icon(probe, 'power-icon', f'rules-line-{line}')['vertical_shift'] == 0
        replace(root, 'power-icon', deepcopy(get(probe,'power-icon')))
    category = get(root, 'card-category')
    wrapper = ET.Element('{'+S+'}g', id='category-layer')
    root.replace(category, wrapper)
    wrapper.append(category)
    label_layers(root)
    assert get(root,'footer-brand').get('aria-label') == card['game'].upper()
    for item in root.xpath('//*[local-name()="image"]'):
        link = item.get('{' + X + '}href') or item.get('href')
        assert link and (target.parent/link).is_file(), link
    save(root,target)
    footer_spacing.change(target,normalize_gap=True)
    assert not footer_spacing.change(target,normalize_gap=True)['changed']
    bounds = footer_spacing.bounds(target)
    validation = validate(parse(target),bounds)
    for name, center in [('saga-emblem',211.75),('card-title',529.5),('card-category',529.5)]:
        x,y,w,h = bounds[name]
        assert abs(x+w/2-center)<.03, (name,bounds[name])
    orb = bounds['footer-rarity']
    digits = bounds['card-number']
    assert abs(digits[0] - (orb[0]+orb[2]) - 12.2)<.03
    assert abs((digits[0]+digits[2]+orb[0])/2-847.25)<.03
    for index, row in enumerate(report,1):
        x,y,w,h = bounds[f'rules-line-{index}']
        if row['icon_inline']:
            x0,y0,w0,h0 = bounds['power-icon']
            w = max(x+w,x0+w0)-min(x,x0)
            x = min(x,x0)
        assert abs(x+w/2-529.5)<.1,(x,w)
    return dict(v3=validation, icon=icon, rules=report, svg_sha256=digest(target),
                art_sha256=digest(ROOT/card['artwork']), footer_second_pass_changed=False)


def export(source, dest, width):
    with tempfile.TemporaryDirectory() as folder:
        png = Path(folder)/'native.png'
        staged = Path(folder)/'native.webp'
        subprocess.run(['inkscape',str(source),'--export-width='+str(width),
                        '--export-filename='+str(png)],check=True,capture_output=True)
        subprocess.run(['magick',str(png),'-alpha','off','-define','webp:lossless=true',
                        '-define','webp:method=3', str(staged)],check=True)
        with Image.open(png) as a, Image.open(staged) as b:
            assert a.size == b.size == (width,width*7//5)
            assert a.convert('RGBA').getchannel('A').getextrema() == (255,255)
            pixels = a.convert('RGB').tobytes()
            assert pixels == b.convert('RGB').tobytes()
            pixelhash = hashlib.sha256(pixels).hexdigest()
        dest.write_bytes(staged.read_bytes())
        return dict(width=width,height=width*7//5,native_png_pixel_match=True,
                    decoded_rgb_sha256=pixelhash,sha256=digest(dest))


def build(card):
    log = outline_card(card)
    log['exports'] = {key:export(ROOT/card['svg'],ROOT/card[key],width)
                      for key,width in [('image',1060),('download',2120)]}
    (ROOT/'audit'/(card['number']+'.json')).write_text(json.dumps(log,indent=2)+'\n')
    return card['number']


if __name__ == '__main__':
    cards = json.loads((ROOT/'cards.json').read_text())
    if sys.argv[1:]:
        cards = [c for c in cards if c['number'] in sys.argv[1:]]
    for directory in ['display','downloads','audit','native/masters']:
        (ROOT/directory).mkdir(parents=True,exist_ok=True)
    with ProcessPoolExecutor(max_workers=3) as pool:
        for number in pool.map(build,cards):
            print('Verified',number,flush=True)
