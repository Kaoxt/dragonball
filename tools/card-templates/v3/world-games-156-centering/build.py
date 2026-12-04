"""Center retained West Kai artwork; use generated pixels only at the left edge."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import subprocess
import sys

from lxml import etree as E
import numpy as np
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
SOURCE = HERE.parent / 'world-games-151-200/world-games-156-west-kai-sensei.svg'
TARGET = HERE / SOURCE.name
EVIDENCE = REPO / 'tools/card-corrections/v3-world-games-156-centering-20261203'
WORK = REPO.parent / 'west-kai-centering'
S = 'http://www.w3.org/2000/svg'
X = 'http://www.w3.org/1999/xlink'
SHIFT = 201
BLEND_END = 225
digest = lambda p: sha256(p.read_bytes()).hexdigest()


def render(source, target):
    subprocess.run(['inkscape', str(source), '--export-type=png',
                    '--export-filename=' + str(target), '--export-width=2120'],
                   capture_output=True, check=True)
    image = Image.open(target).convert('RGB')
    image.load()
    return image


def build(extension):
    extension = Path(extension).resolve()
    asset = HERE.parent / 'assets' / (digest(extension) + '.png')
    if asset != extension:
        asset.write_bytes(extension.read_bytes())
    WORK.mkdir(parents=True, exist_ok=True)
    tree = E.parse(str(SOURCE))
    original = deepcopy(tree.getroot())
    root = tree.getroot()
    art = root.xpath('//*[@id="sensei-illustration"]')[0]
    old_art = dict(art.attrib)
    defs = root.find(f'{{{S}}}defs')
    gradient = E.SubElement(defs, f'{{{S}}}linearGradient',
                            id='west-kai-left-edge-fade', gradientUnits='userSpaceOnUse',
                            x1=str(SHIFT), y1='0', x2=str(BLEND_END), y2='0')
    E.SubElement(gradient, f'{{{S}}}stop', offset='0', style='stop-color:#000000')
    E.SubElement(gradient, f'{{{S}}}stop', offset='1', style='stop-color:#ffffff')
    mask = E.SubElement(defs, f'{{{S}}}mask', id='west-kai-retained-art-mask',
                        maskUnits='userSpaceOnUse', x='0', y='0', width='1320', height='1484')
    E.SubElement(mask, f'{{{S}}}rect', x='0', y='0', width='1320', height='1484',
                 fill='url(#west-kai-left-edge-fade)')
    clip = E.SubElement(defs, f'{{{S}}}clipPath', id='west-kai-left-continuation-clip',
                        clipPathUnits='userSpaceOnUse')
    E.SubElement(clip, f'{{{S}}}rect', x='0', y=old_art['y'], width=str(BLEND_END),
                 height=old_art['height'])
    scale = float(old_art['width']) / 1526
    ew, eh = Image.open(asset).size
    continuation = E.Element(f'{{{S}}}image', id='west-kai-left-edge-continuation',
                              x='0', y=str(float(old_art['y']) - scale),
                              width=str(ew * scale), height=str(eh * scale),
                              preserveAspectRatio='xMidYMid meet')
    continuation.set(f'{{{X}}}href', '../assets/' + asset.name)
    continuation.set('clip-path', 'url(#west-kai-left-continuation-clip)')
    continuation.set('data-scope', 'Left background and cropped shoulder continuation only')
    art.getparent().insert(art.getparent().index(art), continuation)
    art.set('x', str(SHIFT))
    art.set('mask', 'url(#west-kai-retained-art-mask)')
    art.set('data-centering-revision', '2026-12-03: horizontal translation only; original scale and pixels retained')
    TARGET.write_bytes(E.tostring(tree, encoding='utf-8', xml_declaration=True))

    # Native interface groups must remain exactly the same.
    protected = []
    for previous in original:
        ident = previous.get('id')
        if not ident or ident == 'retained-illustration':
            continue
        current = root.xpath('//*[@id=$ident]', ident=ident)[0]
        assert E.tostring(previous) == E.tostring(current), ident
        protected.append(ident)
    for key, value in old_art.items():
        if key != 'x':
            assert art.get(key) == value, key

    before = render(SOURCE, WORK / 'before-2120.png')
    after = render(TARGET, WORK / 'after-2120.png')
    assert before.size == after.size == (2120, 2968)
    exports = []
    for width, field, directory in [(1060, 'image', 'public/assets/cards'),
                                     (2120, 'downloadImage', 'public/assets/cards/downloads')]:
        size = (width, width * 1484 // 1060)
        prior = before if width == 2120 else before.resize(size, Image.Resampling.LANCZOS)
        current = after if width == 2120 else after.resize(size, Image.Resampling.LANCZOS)
        path = REPO / directory / SOURCE.with_suffix('.webp').name
        if not (EVIDENCE / 'export-validation.json').exists():
            assert ImageChops.difference(prior, Image.open(path).convert('RGB')).getbbox() is None
        delta = np.any(np.asarray(prior) != np.asarray(current), axis=2)
        factor = width // 1060
        outside = delta.copy()
        outside[138 * factor:862 * factor, :] = False
        assert not outside.any(), 'Pixels outside portrait window changed'
        current.save(path, 'WEBP', lossless=True, method=6)
        assert ImageChops.difference(current, Image.open(path).convert('RGB')).getbbox() is None
        current.save(WORK / f'after-{width}.png')
        exports.append({'field': field, 'path': str(path.relative_to(REPO)),
                        'after_sha256': digest(path), 'size': list(size),
                        'lossless_round_trip': True, 'changed_pixels_outside_artwork': 0,
                        'changed_pixels': int(delta.sum())})
    artwork = (SOURCE.parent / old_art[f'{{{X}}}href']).resolve()
    report = {'id': 'world-games-156-west-kai-sensei',
              'native_source_path': str(TARGET.relative_to(REPO)),
              'native_source_sha256': digest(TARGET),
              'previous_native_source_path': str(SOURCE.relative_to(REPO)),
              'previous_native_source_sha256': digest(SOURCE),
              'original_artwork': str(artwork.relative_to(REPO)),
              'original_artwork_sha256': digest(artwork),
              'extension': str(asset.relative_to(REPO)), 'extension_sha256': digest(asset),
              'horizontal_translation': SHIFT, 'scale_unchanged': True,
              'vertical_position_unchanged': True, 'retained_pixels_start_x': BLEND_END,
              'protected_native_groups': protected, 'exports': exports}
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / 'export-validation.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    build(sys.argv[1])
