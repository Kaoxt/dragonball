"""Localize the removal of a leading Starburst label on three inherited GT powers."""
from copy import deepcopy

from fontTools.misc.transform import Identity
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path


def box(path):
    pen=BoundsPen(None)
    parse_path(path,pen)
    return pen.bounds


def remove_marker(component, glyphs):
    assert component['text'].startswith('Starburst. ')
    assert len(glyphs)==len('Starburst.')
    paths=deepcopy(component['paths'])
    boxes=[box(p['d']) for p in paths]
    # Verify the actual outlines against the characters on the original front.
    # Backer components and front masters use the same type at the same proportions.
    for expected,actual in zip(glyphs,boxes):
        ow,oh=expected[2]-expected[0],expected[3]-expected[1]
        aw,ah=actual[2]-actual[0],actual[3]-actual[1]
        assert ow and oh and abs(ow/oh-aw/ah)<.002
    y=boxes[0][1]
    line=[i for i,b in enumerate(boxes) if y-18 <= b[1] < y+43]
    n=len(glyphs)
    assert set(range(n))<=set(line)
    rest=[i for i in line if i>=n]
    assert rest
    left=min(boxes[i][0] for i in line)
    right=max(boxes[i][2] for i in line)
    new_left=min(boxes[i][0] for i in rest)
    new_right=max(boxes[i][2] for i in rest)
    shift=(left+right-new_left-new_right)/2
    for i in rest:
        pen=SVGPathPen(None,ntos=lambda v:format(v,'.9g'))
        parse_path(paths[i]['d'], TransformPen(pen,Identity.translate(shift,0)))
        paths[i]['d']=pen.getCommands()
    paths=paths[n:]
    boxes=[box(p['d']) for p in paths]
    x,y=min(b[0] for b in boxes),min(b[1] for b in boxes)
    return {**component,'text':component['text'][len('Starburst. '):],'paths':paths,
            'bounds':[x,y,max(b[2] for b in boxes)-x,max(b[3] for b in boxes)-y]}
