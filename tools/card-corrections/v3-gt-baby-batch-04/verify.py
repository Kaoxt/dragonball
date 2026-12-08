import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

BASE = Path(__file__).resolve().parent
REPO = BASE.parents[2]
plan = json.loads((BASE / 'package/release-input.json').read_text())
release = json.loads((BASE / 'release.json').read_text())
actual = {row['id']: row for row in release['changes']}
history = {row['path']: row for row in json.loads((BASE / 'integration-files.json').read_text())}
checks = []
encoding_changes = []
sha = lambda data: hashlib.sha256(data).hexdigest()

for row in plan['changes']:
    installed = actual[row['id']]
    for expected in row['exports']:
        entry = next(e for e in installed['exports'] if e['field'] == expected['field'])
        path = REPO / entry['path']
        previous = REPO / history[entry['path']]['before_file']
        assert sha(path.read_bytes()) == entry['sha256'], path
        assert sha(previous.read_bytes()) == expected['before'], path
        if entry['sha256'] != expected['sha256']:
            encoding_changes.append(entry['path'])
        before = np.asarray(Image.open(previous).convert('RGB'))
        after = np.asarray(Image.open(path).convert('RGB'))
        width = expected['width']
        scale = width // 1060
        assert after.shape == (width * 7 // 5, width, 3), path
        assert sha(after.tobytes()) == expected['pixelSHA256'], path
        changed = np.any(before != after, axis=2)
        assert int(changed.sum()) == expected['changedPixels'], path
        ys, xs = np.nonzero(changed)
        bounds = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        assert bounds == expected['changedBounds'], (path, bounds, expected['changedBounds'])
        allowed = np.zeros(changed.shape, dtype=bool)
        padding = 8 if 'foil' in expected['field'].lower() else 0
        for x, y, right, bottom in row['zones']:
            allowed[max(0,y-padding)*scale:min(1484,bottom+padding)*scale,
                    max(0,x-padding)*scale:min(1060,right+padding)*scale] = True
        assert not np.any(changed & ~allowed), path
        checks.append({'path': entry['path'], 'pixels': int(changed.sum()), 'bounds': bounds,
                       'changedOutsideReviewedAreas': 0, 'pixelSHA256': expected['pixelSHA256']})
    master = REPO / installed['master']
    assert sha(master.read_bytes()) == row['masterSHA256'], master
    tree = ET.parse(master)
    assert not tree.findall('.//{http://www.w3.org/2000/svg}text'), master
    for element in tree.iter():
        for key, value in element.attrib.items():
            if key.split('}')[-1] == 'href' and not value.startswith(('#', 'data:')):
                assert (master.parent / value).resolve().is_file(), (master, value)

assert len(checks) == 122 and len(actual) == 49
report = {'cards': 49, 'images': checks, 'encodingDifferencesFromPackage': encoding_changes,
          'nativeMastersWithResolvedDependencies': 49}
(BASE / 'pixel-verification.json').write_text(json.dumps(report, indent=2) + '\n')
print('Verified all 122 lossless images: exact reviewed pixels and change bounds, no changes outside approved areas.')
print('Verified all 49 native masters and linked dependencies.')
print('Encoded files differing from supplied byte hashes:', len(encoding_changes))
