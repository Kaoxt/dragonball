"""Reframe the retained West Kai illustration beneath the unchanged native card."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import subprocess

from lxml import etree as E
import numpy as np
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
SOURCE = HERE.parent / 'world-games-156-centering/world-games-156-west-kai-sensei.svg'
TARGET = HERE / SOURCE.name
EVIDENCE = REPO / 'tools/card-corrections/v3-world-games-156-framing-20261204'
WORK = REPO.parent / 'west-kai-framing'
S = 'http://www.w3.org/2000/svg'
X = 'http://www.w3.org/1999/xlink'
SCALE = 1.25
DX = 529.5 * (1 - SCALE)
DY = -160


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def render(source, target):
    subprocess.run(['inkscape', str(source), '--export-type=png',
                    '--export-filename=' + str(target), '--export-width=2120'],
                   capture_output=True, check=True)
    image = Image.open(target).convert('RGB')
    image.load()
    return image


def build():
    WORK.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    tree = E.parse(str(SOURCE))
    root = tree.getroot()
    original = deepcopy(root)
    art = root.xpath('//*[@id="sensei-illustration"]')[0]
    retained = root.xpath('//*[@id="retained-illustration"]')[0]
    # Preserve the previous artwork footprint, including transparent title edges.
    clip = E.SubElement(root.find(f'{{{S}}}defs'), f'{{{S}}}clipPath',
                        id='west-kai-framing-footprint', clipPathUnits='userSpaceOnUse')
    E.SubElement(clip, f'{{{S}}}rect', x='0', y=art.get('y'), width='1060',
                 height=art.get('height'))
    viewport = E.Element(f'{{{S}}}g', id='west-kai-framing-viewport',
                         attrib={'clip-path': 'url(#west-kai-framing-footprint)'})
    placement = E.SubElement(viewport, f'{{{S}}}g', id='west-kai-framing',
                            transform=f'translate({DX} {DY}) scale({SCALE})')
    for child in list(retained):
        placement.append(child)
    retained.append(viewport)
    placement.set('data-revision', '2026-12-04: closer, higher portrait framing; retained artwork unchanged')
    TARGET.write_bytes(E.tostring(tree, encoding='utf-8', xml_declaration=True))

    protected = []
    for previous in original:
        ident = previous.get('id')
        if not ident or ident == 'retained-illustration':
            continue
        assert E.tostring(previous) == E.tostring(root.xpath('//*[@id=$id]', id=ident)[0]), ident
        protected.append(ident)
    # Both the original drawing and its existing continuation remain byte-identical.
    previous_art = original.xpath('//*[@id="retained-illustration"]')[0]
    for previous, current in zip(previous_art, placement):
        assert E.tostring(previous) == E.tostring(current)
    assets = []
    for href in sorted(set(root.xpath('//@xlink:href', namespaces={'xlink': X}))):
        if href.startswith(('data:', '#')):
            continue
        path = (TARGET.parent / href).resolve()
        assert path.is_file(), path
        assets.append({'path': str(path.relative_to(REPO)), 'sha256': digest(path)})

    before = render(SOURCE, WORK / 'before-2120.png')
    after = render(TARGET, WORK / 'after-2120.png')
    assert before.size == after.size == (2120, 2968)
    exports = []
    for width, field, folder in [(1060, 'image', 'public/assets/cards'),
                                  (2120, 'downloadImage', 'public/assets/cards/downloads')]:
        size = (width, width * 1484 // 1060)
        prior = before if width == 2120 else before.resize(size, Image.Resampling.LANCZOS)
        current = after if width == 2120 else after.resize(size, Image.Resampling.LANCZOS)
        path = REPO / folder / SOURCE.with_suffix('.webp').name
        baseline = EVIDENCE / 'before' / path.relative_to(REPO)
        if not baseline.exists():
            baseline.parent.mkdir(parents=True, exist_ok=True)
            baseline.write_bytes(path.read_bytes())
        assert ImageChops.difference(prior, Image.open(baseline).convert('RGB')).getbbox() is None
        delta = np.any(np.asarray(prior) != np.asarray(current), axis=2)
        factor = width // 1060
        outside = delta.copy()
        outside[138 * factor:862 * factor, :] = False
        assert not outside.any(), 'Pixels outside the portrait changed'
        current.save(path, 'WEBP', lossless=True, method=6)
        assert ImageChops.difference(current, Image.open(path).convert('RGB')).getbbox() is None
        current.save(WORK / f'after-{width}.png')
        ys, xs = np.where(delta)
        exports.append({'field': field, 'path': str(path.relative_to(REPO)),
                        'before_sha256': digest(baseline), 'after_sha256': digest(path),
                        'size': list(size), 'lossless_round_trip': True,
                        'changed_pixels_outside_artwork': 0,
                        'changed_pixels': int(delta.sum()),
                        'changed_pixel_bounds': [int(xs.min()), int(ys.min()),
                                                 int(xs.max()) + 1, int(ys.max()) + 1]})
    report = {'id': 'world-games-156-west-kai-sensei',
              'native_source_path': str(TARGET.relative_to(REPO)),
              'native_source_sha256': digest(TARGET),
              'previous_native_source_path': str(SOURCE.relative_to(REPO)),
              'previous_native_source_sha256': digest(SOURCE),
              'placement_transform': [SCALE, 0, 0, SCALE, DX, DY],
              'source_artwork_bytes_unchanged': True, 'assets': assets,
              'protected_native_groups': protected, 'exports': exports}
    (EVIDENCE / 'export-validation.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'native': str(TARGET), 'exports': exports}, indent=2))


if __name__ == '__main__':
    build()
