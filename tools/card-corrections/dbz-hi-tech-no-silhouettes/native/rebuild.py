"""Recreate the approved editable bitmap layers from the repository's original art."""
from pathlib import Path
import hashlib
import json
import os
from PIL import Image

base = Path(__file__).resolve().parent
root = base.parents[3]
for row in json.loads((base / 'patches.json').read_text()):
    source = root / row['original']
    if hashlib.sha256(source.read_bytes()).hexdigest() != row['original_sha256']:
        raise ValueError(f"Original image differs: {source}")
    with Image.open(source) as original:
        pixels = original.convert('RGBA')
    with Image.open(root / row['patch']) as brush:
        brush = brush.convert('RGBA')
        pixels.paste(brush, tuple(row['xy']), brush.getchannel('A'))
    if hashlib.sha256(pixels.tobytes()).hexdigest() != row['rgba_sha256']:
        raise ValueError(f"Incorrect editable pixels: {source}")
    target = root / row['native']
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix('.tmp.png')
    pixels.save(temp, compress_level=2)
    os.replace(temp, target)
print(f"Rebuilt {len(list((base/'masters').glob('*.svg')))} editable card masters.")
