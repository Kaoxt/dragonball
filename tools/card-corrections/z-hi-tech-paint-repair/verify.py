"""Verify the editable paint layers against every published lossless pixel."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
exports = json.loads((HERE / 'exports.json').read_text())
assert len(exports) == 10 and len({(row['id'], row['scale']) for row in exports}) == 10
for row in exports:
    def load_front(version):
        path = ROOT / ('public' + row[version].split('?')[0])
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        assert digest == row[version + 'Sha256']
        assert row[version].endswith('?v=' + digest[:12])
        assert path.read_bytes()[8:16] == b'WEBPVP8L'
        return Image.open(path).convert('RGBA')

    prior = load_front('before')
    published = load_front('after')
    scale = row['scale']
    assert prior.size == published.size == (1060 * scale, 1484 * scale)
    brush = Image.open(HERE / row['layer']).convert('RGBA')
    mask = Image.open(HERE / row['mask']).convert('L')
    assert brush.size == mask.size and brush.getchannel('A').tobytes() == mask.tobytes()
    x, y = row['xy']
    right, bottom = x + mask.width, y + mask.height
    assert x >= 14*scale and y >= 146*scale and right <= 813*scale and bottom <= 852*scale
    # Composite color only. Alpha on the published card comes from the original front.
    rebuilt = prior.convert('RGB')
    rebuilt.paste(brush.convert('RGB'), (x,y), mask)
    assert rebuilt.tobytes() == published.convert('RGB').tobytes()
    assert prior.getchannel('A').tobytes() == published.getchannel('A').tobytes()
    changed = np.any(np.asarray(published) != np.asarray(prior), axis=2)
    assert int(changed.sum()) == row['changedPixels']
    assert list(Image.fromarray(changed).getbbox()) == row['bounds']
    eligible = np.zeros(changed.shape, dtype=bool)
    eligible[y:bottom, x:right] = np.asarray(mask) > 0
    assert np.count_nonzero(changed & ~eligible) == row['changedOutsideMask'] == 0
    print(f"{row['id']} {scale}x: {row['changedPixels']} background pixels, 0 outside mask")
