"""Build the combined delivery ZIP, retaining every dependency of the native masters."""
from pathlib import Path
from lxml import etree as E
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT.parent / 'Baby-Saga-001-050-Complete.zip'
PREFIX = 'Baby-Saga-001-050'
files = set()
for name in [
    'README.md', 'GT-Hi-Tech-Backer-Handoff.md', 'Preview.html',
    'Expanded-CRD.txt', 'new-cards.json', 'catalog.json', 'gt-backers.json',
    'source-products.json', 'artwork-generation.json', 'used-assets.json',
    'validation.json', 'Baby-Saga-001-050-Overview.jpg',
    'Baby-Saga-001-050-Preview.webp',
]:
    files.add(ROOT / name)
for directory in ['display', 'downloads', 'originals', 'audit', 'approved-logo',
                  'native/masters', 'native/donors', 'native/fonts', 'native/scripts']:
    files.update(p for p in (ROOT / directory).rglob('*')
                 if p.is_file() and '__pycache__' not in p.parts and p.suffix != '.pyc')
for name in ['build_new_cards.py', 'create_data.py', 'native_helpers.py',
             'finish_package.py', 'make_zip.py']:
    files.add(ROOT / 'native' / name)
files.update(ROOT / p for p in json.loads((ROOT / 'used-assets.json').read_text()))
for donor in (ROOT / 'native/donors').glob('*.svg'):
    for e in E.parse(str(donor)).xpath('//*[local-name()="image"]'):
        ref = e.get('{http://www.w3.org/1999/xlink}href') or e.get('href')
        if ref and not ref.startswith(('data:', '#')):
            files.add((donor.parent / ref).resolve())
files.update(p for p in (ROOT / 'review').iterdir()
             if re.fullmatch(r'\d{3}\.txt|cards-\d{3}-\d{3}\.jpg|card-type-check\.json', p.name))
assert all(p.is_file() for p in files)
files = sorted(files)
manifest = {
    'set': 'Baby Saga', 'series': 'Dragon Ball GT', 'card_range': [1, 50],
    'card_count': 50, 'backer_count': 7, 'hi_tech_personality_count': 0,
    'files': [{'path': str(p.relative_to(ROOT)), 'bytes': p.stat().st_size,
               'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p in files],
}
mp = ROOT / 'package-manifest.json'
mp.write_text(json.dumps(manifest, indent=2) + '\n')
files.append(mp)
with zipfile.ZipFile(DEST, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as z:
    for p in files:
        compression = zipfile.ZIP_STORED if p.suffix.lower() in ['.png', '.webp', '.jpg', '.jpeg'] else zipfile.ZIP_DEFLATED
        z.write(p, f'{PREFIX}/{p.relative_to(ROOT)}', compress_type=compression)
with zipfile.ZipFile(DEST) as z:
    assert z.testzip() is None
    names = set(z.namelist())
    assert sum('/display/' in p for p in names) == 50
    assert sum('/downloads/' in p for p in names) == 50
    assert sum('/native/masters/' in p for p in names) == 50
    assert sum('/originals/' in p for p in names) == 50
    for c in json.loads((ROOT / 'catalog.json').read_text()):
        assert all(f'{PREFIX}/{c[k]}' in names for k in ['image', 'download', 'svg'])
print(json.dumps({'path': str(DEST), 'files': len(files), 'bytes': DEST.stat().st_size,
                  'sha256': hashlib.sha256(DEST.read_bytes()).hexdigest(),
                  'zip_integrity': 'passed'}, indent=2))
