"""Fit the five-line Saiyan Spear inherited power in the 279-unit Hi-Tech slot."""
from copy import deepcopy
from pathlib import Path
import json

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SOURCE = ROOT / 'tools/card-templates/v3/super-17-101-150/editable/native/backers/super-17-141-saiyan-spear.json'


def fit(original):
    result = deepcopy(original)
    total = BoundsPen(None)
    counts = [0] * 5
    for glyph in result['power']['paths']:
        original_path = glyph['d']
        bounds = BoundsPen(None)
        parse_path(original_path, bounds)
        _, top, _, bottom = bounds.bounds
        # The outlines occupy five disjoint vertical bands at 59-unit line pitch.
        line = round(((top + bottom) / 2 - 1030) / 59)
        assert 0 <= line < 5
        counts[line] += 1
        if line:
            pen = SVGPathPen(None, ntos=lambda v: format(v, '.9g'))
            parse_path(original_path, TransformPen(pen, (1, 0, 0, 1, 0, -line)))
            glyph['d'] = pen.getCommands()
            # Moving the outline back must restore every drawing operation and point.
            expected = RecordingPen()
            restored = RecordingPen()
            parse_path(original_path, expected)
            parse_path(glyph['d'], TransformPen(restored, (1, 0, 0, 1, 0, line)))
            assert len(expected.value) == len(restored.value)
            for (op, points), (other, actual) in zip(expected.value, restored.value):
                assert op == other and len(points) == len(actual)
                assert all(abs(x-u) < 0.00002 and abs(y-v) < 0.00002 for (x,y),(u,v) in zip(points,actual))
        parse_path(glyph['d'], total)
    assert counts == [35, 38, 30, 31, 30]
    left, top, right, bottom = total.bounds
    result['power']['bounds'] = [left, top, right-left, bottom-top]
    assert result['power']['bounds'][2] <= 903 and result['power']['bounds'][3] <= 279
    return result


if __name__ == '__main__':
    corrected = fit(json.loads(SOURCE.read_text()))
    (HERE / 'backer-141-native.json').write_text(json.dumps(corrected, separators=(',', ':')))
    print('All 164 translated or stationary outlines verified; bounds:', corrected['power']['bounds'])
