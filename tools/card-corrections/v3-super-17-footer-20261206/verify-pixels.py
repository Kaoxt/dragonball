"""Compare the previous 103 published fronts at both sizes with the current assets."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json

from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def read(path):
    return json.loads(path.read_text())


def verify(row):
    old, current = ROOT / revisions[row['path']]['before_file'], ROOT / row['path']
    assert sha256(old.read_bytes()).hexdigest() == row['previousSha256']
    assert sha256(current.read_bytes()).hexdigest() == row['sha256']
    scale = 1 if row['kind'] == 'image' else 2
    with Image.open(old) as previous, Image.open(current) as updated:
        assert previous.mode == updated.mode == 'RGB'
        assert previous.size == updated.size == (1060*scale,1484*scale)
        diff = ImageChops.difference(previous, updated)
    assert list(diff.getbbox()) == row['bounds']
    mask_box = tuple(v*scale for v in (132,1337,292,1481))
    left, top, right, bottom = row['bounds']
    assert mask_box[0] <= left < right <= mask_box[2] and mask_box[1] <= top < bottom <= mask_box[3]
    red, green, blue = diff.crop(mask_box).split()
    changed = ImageChops.lighter(ImageChops.lighter(red, green), blue).point(lambda v: 255 if v else 0)
    with Image.open(HERE / f'shield-mask-{scale}.png') as mask:
        assert ImageChops.multiply(changed, ImageChops.invert(mask)).getbbox() is None
    assert changed.histogram()[255] == row['changedPixels']


if __name__ == '__main__':
    revisions = {r['path']:r for r in read(HERE / 'integration-files.json')}
    existing = [r for c in read(HERE / 'release.json')['cards'] for r in c['exports'] if r.get('previousSha256')]
    assert len(existing) == 206
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(verify, existing))
    print('All 206 existing site images have zero changed pixels outside the vector shield.')
