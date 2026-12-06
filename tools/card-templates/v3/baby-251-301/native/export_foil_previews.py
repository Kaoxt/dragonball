"""Export standalone foil fronts, including the selected GT backer's vector numerals."""

import argparse
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import shutil
import subprocess

from lxml import etree
from PIL import Image

from render_cards import encoded


ROOT = Path(__file__).resolve().parents[1]
SVG = 'http://www.w3.org/2000/svg'


def backer_ink(card, width):
    tree = etree.parse(str(ROOT / card['svg']))
    layer, = tree.xpath('//*[@id="selected-backer"]')
    svg = etree.Element(f'{{{SVG}}}svg', nsmap={None: SVG}, width='1060',
                        height='1484', viewBox='0 0 1060 1484')
    svg.append(deepcopy(layer))
    png = subprocess.run(
        ['inkscape', '--pipe', '--export-type=png', f'--export-width={width}',
         '--export-filename=-'], input=etree.tostring(svg), capture_output=True, check=True,
    ).stdout
    with Image.open(BytesIO(png)) as ink:
        return ink.convert('RGBA')


def export(card, staged, download=False):
    filename = card['id'] + '-foil.webp'
    folder = staged / 'assets/cards'
    if download:
        folder /= 'downloads'
    source = folder / 'foil' / filename
    directory = ROOT / 'foil' / ('downloads' if download else 'display')
    directory.mkdir(parents=True, exist_ok=True)
    output = directory / filename
    if not card['is_hi_tech']:
        shutil.copyfile(source, output)
        return output
    with Image.open(source) as image:
        result = image.convert('RGBA')
    result.alpha_composite(backer_ink(card, result.width))
    encoded(result.convert('RGB'), output)
    return output


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--site-staging', type=Path, required=True)
    ap.add_argument('--downloads', action='store_true', help='Also render full-size standalone foil downloads.')
    ap.add_argument('numbers', nargs='*', type=int)
    args = ap.parse_args()
    cards = json.loads((ROOT / 'cards.json').read_text())
    for card in cards:
        if card.get('foil_capable', False) and (not args.numbers or card['number'] in args.numbers):
            export(card, args.site_staging)
            if args.downloads:
                export(card, args.site_staging, download=True)
