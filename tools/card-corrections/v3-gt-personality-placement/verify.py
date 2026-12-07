"""Compare each native SVG with the retained master in a full production checkout."""
from pathlib import Path
from xml.etree import ElementTree
import hashlib
import json
import math

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
HREF = '{http://www.w3.org/1999/xlink}href'

def fingerprint(node, directory, placement_ids):
    attrs = dict(node.attrib)
    for href in (HREF, 'href'):
        value = attrs.get(href, '')
        if value and not value.startswith(('#', 'data:')):
            target = (directory / value).resolve()
            assert target.is_file() and target.is_relative_to(ROOT), target
            attrs[href] = str(target.relative_to(ROOT))
    if attrs.get('id') in placement_ids:
        for name in ('x', 'y', 'width', 'height', 'data-horizontal-offset'):
            attrs.pop(name, None)
    return (node.tag, attrs, (node.text or '').strip(),
            [fingerprint(child, directory, placement_ids) for child in node])

def verify(row, original_field, revised_field, subject_id):
    prior = ROOT / row[original_field]
    revised = ROOT / row[revised_field]
    assert hashlib.sha256(prior.read_bytes()).hexdigest() == row[original_field + 'Sha256'], prior
    assert hashlib.sha256(revised.read_bytes()).hexdigest() == row[revised_field + 'Sha256'], revised
    before = ElementTree.parse(prior).getroot()
    after = ElementTree.parse(revised).getroot()
    move = {subject_id} if subject_id == 'authored-illustration' else {subject_id, 'stage-gap-illustration'}
    assert fingerprint(before, prior.parent, move) == fingerprint(after, revised.parent, move), revised
    for root, field in [(before, 'beforePlacement'), (after, 'afterPlacement')]:
        element = root.find(f".//*[@id='{subject_id}']")
        sizes = [float(element.attrib[key]) for key in ('x', 'y', 'width', 'height')]
        assert all(math.isclose(a, b, abs_tol=0.00001) for a, b in zip(sizes, row[field], strict=True)), row['id']
    before_width, before_height = row['beforePlacement'][2:]
    after_width, after_height = row['afterPlacement'][2:]
    assert math.isclose(after_width / before_width, after_height / before_height, rel_tol=0.000001), row['id']
    assert math.isclose(after_width / before_width, row['scaleFactor'], rel_tol=0.000001), row['id']
    anchor = row['horizontalAnchor']
    assert 0 < anchor < 1
    assert abs(row['afterPlacement'][0] + anchor * after_width - 414.875) < 0.01, row['id']

def main():
    for row in json.loads((BASE / 'release.json').read_bytes())['cards']:
        art = ROOT / row['foreground']
        assert hashlib.sha256(art.read_bytes()).hexdigest() == row['foregroundSha256'], art
        if row.get('sourceStandalone'):
            verify(row, 'sourceStandalone', 'master', 'authored-illustration')
            verify(row, 'sourceMaster', 'siteMaster', 'authored-illustration')
        else:
            verify(row, 'sourceMaster', 'siteMaster', 'card-illustration')

if __name__ == '__main__':
    main()
