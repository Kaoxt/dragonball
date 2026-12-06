"""Reference-matched native Dragon Ball star placement; no shape/size edits."""
import re
from lxml import etree as E

REVISION = 'dragon-ball-reference-star-layouts-2026-12-04-r2'
# Coordinates are relative to the orb center, in units of its radius.
# Based on the user's Black Star Dragon Ball 3, 5 and 6 reference images.
OFFSETS = {
    3: [(0, -.25), (-.29, .28), (.29, .28)],
    5: [(0, -.40), (-.30, 0), (.30, 0), (-.30, .44), (.30, .44)],
    6: [(-.30, -.36), (.30, -.36), (-.43, .17), (.43, .17), (0, .48), (0, 0)],
}


def geometry(raw):
    root = E.fromstring(raw.encode() if isinstance(raw, str) else raw)
    orb = root.xpath('//*[@id="dragon-ball-left-emblem"]')[0]
    group = root.xpath('//*[@id="dragon-ball-emblem-stars"]')[0]
    count = int(group.get('data-star-count'))
    cx, cy = map(float, orb.get('data-center').split())
    radius = float(orb.get('data-radius'))
    centers = []
    for star in group:
        assert E.QName(star).localname == 'polygon'
        points = [tuple(map(float, p.split(','))) for p in star.get('points').split()]
        assert len(points) == 10
        x, y = [sum(p[i] for p in points) / 10 for i in (0, 1)]
        transform = star.get('transform', '')
        if transform:
            m = re.fullmatch(r'translate\(([-.\d]+)[ ,]+([-.\d]+)\)', transform)
            assert m, transform
            dx, dy = map(float, m.groups())
            x, y = x + dx, y + dy
        centers.append((x, y))
    assert len(centers) == count
    return group, (cx, cy, radius), centers


def change(raw):
    group, (cx, cy, radius), old_centers = geometry(raw)
    target = [(cx + x*radius, cy + y*radius) for x,y in OFFSETS[len(old_centers)]]
    if all(abs(a-b) < .00001 for p,q in zip(old_centers,target) for a,b in zip(p,q)):
        return raw, []
    edits = []
    for star, (x, y), (tx, ty) in zip(group, old_centers, target):
        assert not star.get('transform'), 'Do not compound unknown prior star transforms'
        pattern = r'<(?:\w+:)?polygon\b[^>]*\bid="' + re.escape(star.get('id')) + r'"[^>]*/>'
        matches = list(re.finditer(pattern, raw))
        assert len(matches) == 1, star.get('id')
        old = matches[0].group()
        new = old[:-2] + f' transform="translate({tx-x:.6f} {ty-y:.6f})"/>'
        raw = raw.replace(old, new, 1)
        edits.append({'before': old, 'after': new})
    actual = geometry(raw)[2]
    assert all(abs(a-b) < .00001 for p,q in zip(actual,target) for a,b in zip(p,q))
    return raw, edits
