"""Verify every reviewed background change, including unchanged protected pixels."""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageChops

base = Path(__file__).resolve().parent
root = base.parents[2]
release = json.loads((base / 'release.json').read_text())
verified = 0
for card in release['cards']:
    for item in card['exports']:
        for key in ('before', 'after'):
            path = root / item[key]
            with path.open('rb') as stream:
                digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            if digest != item[key + '_sha256']:
                raise ValueError(f'Unexpected bytes in {path}')
        with Image.open(root / item['before']) as image:
            original = image.convert('RGB')
        with Image.open(root / item['after']) as image:
            edited = image.convert('RGB')
        if original.size != edited.size or list(edited.size) != item['size']:
            raise ValueError(f'Incorrect export dimensions for {card["id"]}')
        red, green, blue = ImageChops.difference(original, edited).split()
        changed = ImageChops.lighter(red, ImageChops.lighter(green, blue)).point(lambda v: 255 if v else 0, '1')
        with Image.open(root / item['pixel_mask']) as reference:
            if reference.size != changed.size or reference.tobytes() != changed.tobytes():
                raise ValueError(f'Pixel changes differ from the reviewed mask for {card["id"]}')
        if changed.histogram()[255] != item['changed_pixels']:
            raise ValueError(f'Unexpected number of changed pixels for {card["id"]}')
        if changed.crop((0,970*edited.width//1060, edited.width, edited.height)).getbbox():
            raise ValueError(f'Rules or footer changed on {card["id"]}')
        verified += 1
print(f'Verified the exact changed areas and original rules and footer pixels on {verified} exports.')
