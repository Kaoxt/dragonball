"""Complete #32 from its retained native template and the approved illustration."""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import shutil
import subprocess
import sys

from lxml import etree as E
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
DONOR = HERE.parent / 'majin-buu-001-050/native/masters/majin-buu-032-saiyan-energy-deflection.svg'
SOURCE = HERE / 'native/masters/majin-buu-032-saiyan-energy-deflection.svg'
ART_HASH = 'd1ad8418a6191b6a9ded5b1aa8bb924de0d2f59647c258aaa36a3cb17ea89b5f'
ART = HERE / f'native/assets/{ART_HASH}.png'
EVIDENCE = REPO / 'tools/card-corrections/v3-majin-buu-032-20261203'
sys.path.insert(0, str(HERE.parent / 'majin-buu-001-050/native/scripts'))
from footer_spacing import bounds
from text_layout_v3 import validate
from align_power_icon import align_power_icon

S = 'http://www.w3.org/2000/svg'
X = 'http://www.w3.org/1999/xlink'
digest = lambda p: sha256(p.read_bytes()).hexdigest()


def render(svg, width):
    result = subprocess.run(['inkscape', str(svg), '--export-type=png',
                             '--export-filename=-', f'--export-width={width}'],
                            capture_output=True, check=True)
    image = Image.open(BytesIO(result.stdout)).convert('RGB')
    image.load()
    return image


def build():
    assert digest(ART) == ART_HASH
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    tree = E.parse(str(DONOR))
    layer = tree.xpath('//*[@id="retained-illustration"]')[0]
    for child in list(layer):
        layer.remove(child)
    image = E.SubElement(layer, f'{{{S}}}image', id='card-illustration', x='14', y='146',
                         width='1033', height='706', preserveAspectRatio='xMidYMid meet')
    image.set(f'{{{X}}}href', '../assets/' + ART.name)
    image.set('data-source', 'User-approved artwork, December 3, 2026')
    for image in tree.xpath('//*[local-name()="image"]'):
        key = f'{{{X}}}href' if image.get(f'{{{X}}}href') else 'href'
        ref = image.get(key)
        if ref == '../assets/' + ART.name:
            continue
        asset = (DONOR.parent / ref).resolve()
        shutil.copyfile(asset, HERE / 'native/assets' / asset.name)
        image.set(key, '../assets/' + asset.name)
    tree.getroot().set('data-artwork-status', 'user-approved')
    SOURCE.write_bytes(E.tostring(tree, encoding='utf-8', xml_declaration=True))

    measured = bounds(SOURCE)
    text_check = validate(tree.getroot(), measured)
    # Alignment validation runs on an isolated copy and must not move the icon.
    check = deepcopy(tree.getroot())
    for image in check.xpath('//*[local-name()="image"]'):
        key = f'{{{X}}}href' if image.get(f'{{{X}}}href') else 'href'
        image.set(key, str((SOURCE.parent / image.get(key)).resolve()))
    icon = check.xpath('//*[@id="power-icon"]')[0]
    icon_before = E.tostring(icon)
    icon_check = align_power_icon(check, 'power-icon', 'rules-line-1')
    assert E.tostring(icon) == icon_before, 'Retained shield alignment changed'
    for ident, center in [('saga-emblem', 211.75)]:
        x, y, w, h = measured[ident]
        assert abs(x + w / 2 - center) < .02
        assert abs(y + h / 2 - 1409.5) < .02
    left = min(measured[k][0] for k in ['footer-rarity', 'card-number'])
    right = max(measured[k][0] + measured[k][2] for k in ['footer-rarity', 'card-number'])
    assert abs((left + right) / 2 - 847.25) < .02

    exports = []
    for width, folder in [(1060, 'public/assets/cards'), (2120, 'public/assets/cards/downloads')]:
        output = render(SOURCE, width)
        previous = render(DONOR, width)
        scale = width // 1060
        delta = ImageChops.difference(output, previous)
        # Only the illustration changes; all native UI pixels remain intact.
        delta.paste(0, (14 * scale, 146 * scale, 1047 * scale, 852 * scale))
        assert delta.getbbox() is None, 'Pixels changed outside the artwork window'
        target = REPO / folder / SOURCE.with_suffix('.webp').name
        target.parent.mkdir(parents=True, exist_ok=True)
        output.save(target, 'WEBP', lossless=True, method=6)
        assert output.size == (width, 1484 * scale)
        assert ImageChops.difference(output, Image.open(target).convert('RGB')).getbbox() is None
        exports.append({'path': str(target.relative_to(REPO)), 'sha256': digest(target),
                        'bytes': target.stat().st_size, 'size': list(output.size),
                        'lossless_decoded_pixels_match': True,
                        'changed_pixels_outside_artwork': 0})
    report = {'id': 'majin-buu-032-saiyan-energy-deflection', 'number': 32,
              'native_source': str(SOURCE.relative_to(REPO)), 'native_sha256': digest(SOURCE),
              'template_source': str(DONOR.relative_to(REPO)), 'template_sha256': digest(DONOR),
              'approved_artwork': str(ART.relative_to(REPO)), 'artwork_sha256': ART_HASH,
              'artwork_size': list(Image.open(ART).size), 'artwork_fit': 'proportional, complete image',
              'native_text_checks': text_check, 'shield_alignment': icon_check,
              'bounds': {k: v for k, v in measured.items() if k in ['card-title', 'card-category',
                         'saga-emblem', 'footer-rarity', 'card-number', 'power-icon'] or k.startswith('rules-line-')},
              'exports': exports}
    (EVIDENCE / 'export-validation.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    build()
