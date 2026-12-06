"""Confirm that the #83 overlay reflow translates every path without changing its shape."""
import json
from pathlib import Path
from fontTools.svgLib.path import parse_path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
here=Path(__file__).resolve().parent
root=here.parents[2]
original=json.loads((root/'tools/card-templates/v3/super-17-051-100/editable/native/backers/super-17-083-orange-lifting-barrage.json').read_text())
current=json.loads((here/'backer-083-power.json').read_text())
def shape(path):
    bounds=BoundsPen(None)
    parse_path(path['d'],bounds)
    x,y,*_=bounds.bounds
    pen=RecordingPen()
    parse_path(path['d'],TransformPen(pen,(1,0,0,1,-x,-y)))
    return pen.value
error=0
for original_path,current_path in zip(original['power']['paths'],current['power']['paths'],strict=True):
    assert original_path['fill']==current_path['fill']
    assert original_path['fillRule']==current_path['fillRule']
    for (op,points),(other_op,other_points) in zip(shape(original_path),shape(current_path),strict=True):
        assert op==other_op
        for a,b in zip(points,other_points,strict=True):
            error=max(error,*[abs(x-y)for x,y in zip(a,b,strict=True)])
assert error<0.00002,error
assert original['pur']==current['pur'] and original['stages']==current['stages']
assert original['power']['text']==current['power']['text']
print(f"All {len(current['power']['paths'])} glyph/icon paths preserve shape and scale; maximum numeric error {error}.")
