"""Render the four dual-power Hi-Techs from their original, independent exports."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from lxml import etree as ET
from PIL import Image, ImageChops, ImageFilter

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
PREVIOUS = Path('tools/card-corrections/portrait-gatefold-20261212/editable')
EARLIER = Path('tools/card-corrections/dbz-hi-tech-no-silhouettes/native')
SVG = '{http://www.w3.org/2000/svg}'
HREF = '{http://www.w3.org/1999/xlink}href'


def lookup(tree, ident):
    return tree.xpath('//*[@id=$ident]', ident=ident)[0]


def svg(parts):
    doc = ET.Element(SVG + 'svg', nsmap={None: SVG[1:-1]}, width='1060', height='1484', viewBox='0 0 1060 1484')
    for part in parts:
        doc.append(deepcopy(part))
    return doc


def render(tree, dest, width):
    source = dest.with_suffix('.svg')
    source.write_bytes(ET.tostring(tree))
    subprocess.run(['inkscape', str(source), '-w', str(width), '-o', str(dest)], check=True, capture_output=True)
    with Image.open(dest) as image:
        return image.convert('RGBA')


def paper_source(root):
    source = root / PREVIOUS / 'masters/majin-buu-200-majin-buu.svg'
    tree = ET.parse(source)
    panel = deepcopy(lookup(tree, 'shared-rules-component'))
    for image in panel.iter(SVG + 'image'):
        image.set(HREF, str((source.parent / image.get(HREF)).resolve()))
    defs = ET.Element(SVG + 'defs')
    defs.append(deepcopy(lookup(tree, 'paper-power-panel-clip')))
    return svg([defs, panel])


def build(job, source_root, work):
    num, field, previous = job
    card = f'majin-buu-{num:03}-majin-buu'
    master = (PREVIOUS if num in (198, 200) else EARLIER) / 'masters' / (card + '.svg')
    tree = ET.parse(source_root / master)
    old_nodes = tree.xpath('//*[@id="power-icon" or starts-with(@id, "rules-line-")]')
    before = Path('public' + previous.split('?')[0])
    dest = before.with_name(before.stem + '-powers.webp')
    with Image.open(source_root / before) as im:
        original = im.convert('RGB')
    width, height = original.size
    scale = width // 1060
    assert scale in (1, 2) and height == 1484 * scale
    prefix = f'{num}-{width}'
    old = render(svg(old_nodes), work / (prefix + '-old.png'), width)
    new = render(ET.parse(HERE / 'rules' / f'{num}.svg'), work / (prefix + '-new.png'), width)
    paper = Image.open(work / f'paper-{width}.png').convert('RGB')
    # Remove compression fringe around existing text, retaining the original grain everywhere else.
    remove = old.getchannel('A').point(lambda a: 255 if a else 0).filter(ImageFilter.MaxFilter(12 * scale + 1))
    updated = Image.composite(paper, original, remove)
    updated.paste(new, (0, 0), new.getchannel('A'))
    editable = ImageChops.lighter(remove, new.getchannel('A').point(lambda a: 255 if a else 0))
    changed = ImageChops.difference(updated, original)
    assert Image.composite(changed, Image.new('RGB', updated.size), ImageChops.invert(editable)).getbbox() is None
    bounds = changed.getbbox()
    assert bounds and bounds[1] >= 994 * scale and bounds[3] <= 1308 * scale
    out = REPO / dest
    out.parent.mkdir(parents=True, exist_ok=True)
    updated.save(out, 'WEBP', lossless=True, method=4)
    with Image.open(out) as encoded:
        assert encoded.size == original.size and ImageChops.difference(encoded.convert('RGB'), updated).getbbox() is None
    digest = sha256(out.read_bytes()).hexdigest()
    return {'number': num, 'field': field, 'before': previous, 'after': '/' + str(dest.relative_to('public')) + '?v=' + digest[:12],
            'path': str(dest), 'beforeSHA256': sha256((source_root / before).read_bytes()).hexdigest(), 'sha256': digest,
            'size': [width, height], 'changedBounds': bounds, 'changedOutsideMask': 0}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-root', type=Path, default=REPO, help='Checkout containing the published sources and prior card images')
    args = parser.parse_args()
    cards = json.loads((HERE / 'cards.json').read_text())
    jobs = [(card['number'], field, card[field]) for card in cards for field in ('image', 'downloadImage')]
    with TemporaryDirectory() as temp:
        work = Path(temp)
        for width in (1060, 2120):
            render(paper_source(args.source_root), work / f'paper-{width}.png', width)
        with ThreadPoolExecutor(max_workers=2) as pool:
            rows = list(pool.map(lambda job: build(job, args.source_root, work), jobs))
    (HERE / 'exports.json').write_text(json.dumps(rows, indent=2) + '\n')
