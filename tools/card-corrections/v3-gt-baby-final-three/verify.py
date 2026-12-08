import gzip
import io
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

WORK = Path(__file__).resolve().parent
BUNDLE = WORK / 'package'
REPO = WORK.parents[2]
HISTORY = {row['path']:row for row in json.loads((WORK/'integration-files.json').read_text())}
def prior(name):
    row=HISTORY[name]
    data=(REPO/row['before_file']).read_bytes()
    return gzip.decompress(data) if row['before_encoding']=='gzip' else data
sha = lambda b: hashlib.sha256(b).hexdigest()
for line in (BUNDLE / 'checksums.sha256').read_text().splitlines():
    digest, name = line.split(None, 1)
    name = name.removeprefix('*')
    path = (BUNDLE / name).resolve()
    assert path.is_relative_to(BUNDLE.resolve()), name
    assert sha(path.read_bytes()) == digest, name

release = json.loads((BUNDLE / 'release.json').read_text())
patch = json.loads((BUNDLE / 'catalog-patch.json').read_text())
final = {c['id']:c for c in json.loads((BUNDLE / 'cards.json').read_text())}
text = prior(patch['catalog']).decode()
catalog = {c['id']:c for c in json.loads(text[text.index('['):text.rindex(']')+1])}
assert {c['number'] for c in patch['cards']} == {249,266,267}
for row in patch['cards']:
    card = dict(catalog[row['id']])
    for field, edit in row['changes'].items():
        assert (field in card) == edit['beforePresent'], (row['id'],field)
        assert card.get(field) in [edit['before'], *edit.get('beforeAlternatives',[])], (row['id'],field)
        if edit['afterPresent']: card[field] = edit['after']
        else: card.pop(field,None)
    assert card == final[row['id']], (row['id'], {k:(card.get(k),final[row['id']].get(k)) for k in card.keys()|final[row['id']].keys() if card.get(k)!=final[row['id']].get(k)})

checks = []
for card in release['cards']:
    master = BUNDLE / card['master']
    assert sha(master.read_bytes()) == card['masterSHA256'], master
    assert sha((BUNDLE/card['nativeArtwork']).read_bytes()) == card['nativeArtworkSHA256']
    tree = ET.parse(master)
    assert not tree.findall('.//{http://www.w3.org/2000/svg}text'), master
    for element in tree.iter():
        for key,value in element.attrib.items():
            if key.split('}')[-1] == 'href' and not value.startswith(('#','data:')):
                dependency = (master.parent/value).resolve()
                assert dependency.is_relative_to(BUNDLE.resolve()) and dependency.is_file(), (master,value)
    for entry in card['exports']:
        before_bytes = prior(entry['path'])
        after_bytes = (BUNDLE/entry['path']).read_bytes()
        assert sha(before_bytes) == entry['beforeSHA256'], entry['path']
        assert sha(after_bytes) == entry['sha256'], entry['path']
        assert sha((REPO/entry['path']).read_bytes()) == entry['sha256'], entry['path']
        assert after_bytes[8:16] == b'WEBPVP8L', entry['path']
        after = np.asarray(Image.open(BUNDLE/entry['path']).convert('RGB'))
        before = np.asarray(Image.open(io.BytesIO(prior(entry['path']))).convert('RGB'))
        assert after.shape == before.shape == (entry['height'],entry['width'],3)
        assert sha(after.tobytes()) == entry['decodedPixelSHA256'], entry['path']
        delta = np.any(before != after,axis=2)
        yy,xx = np.nonzero(delta)
        bounds = [int(xx.min()),int(yy.min()),int(xx.max())+1,int(yy.max())+1]
        assert int(delta.sum()) == entry['changedPixels'], (entry['path'],int(delta.sum()),entry['changedPixels'])
        assert bounds == entry['changedBounds'], (entry['path'],bounds)
        allowed = np.zeros(delta.shape,dtype=bool)
        padding = 8 if 'foil' in entry['field'].lower() else 0
        scale = entry['width']//1060
        for x,y,right,bottom in card['allowedChangeZones']:
            allowed[max(0,y-padding)*scale:min(1484,bottom+padding)*scale,
                    max(0,x-padding)*scale:min(1060,right+padding)*scale] = True
        assert not np.any(delta & ~allowed), entry['path']
        checks.append({'path':entry['path'],'sha256':entry['sha256'],
                       'decodedPixelSHA256':entry['decodedPixelSHA256'],
                       'changedPixels':int(delta.sum()),'changedBounds':bounds,'changesOutsideApprovedAreas':0})
assert len(checks)==8
(WORK/'pixel-verification.json').write_text(json.dumps({'cards':3,'exports':checks,'nativeMasters':3},indent=2)+'\n')
print('Validated complete package checksums, exact current baselines, 3 catalog patches, 8 lossless exports and 3 native masters.')
print('All decoded pixels and change bounds match the supplied review; no changes outside approved areas.')
