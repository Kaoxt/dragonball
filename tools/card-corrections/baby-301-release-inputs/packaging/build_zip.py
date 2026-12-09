import json, os, zipfile, io, hashlib, subprocess, tempfile
from pathlib import Path
from PIL import Image,ImageChops
r=Path('cards')
base=Path('tools/card-corrections/v3-baby-301-extras-reviewed')
folder=r/base;changes=json.loads((folder/'release.json').read_text());assert len(changes)==18
source=Path('batch');out=Path('/mnt/data');out.mkdir(exist_ok=True,parents=True)
regions={'art':(14,146,1047,852),'rules':(16,972,1044,1350)}
meta=[]; name=out/'Baby-Saga-301-and-Extras-Codex.zip'
with zipfile.ZipFile(name,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4) as z:
 for c in changes:
  for field in ['art','master']:
   if c[field]:z.write(r/c[field],'files/'+c[field])
  for revision in c['images']:
   scale=1 if revision['field']=='image' else 2
   im=Image.open(r/revision['path']).convert('RGB')
   for kind,region in regions.items():
    if (kind=='art' and not c['art']) or (kind=='rules' and not c['edits']):continue
    box=tuple(n*scale for n in region);piece=im.crop(box);raw=io.BytesIO();piece.save(raw,'WEBP',lossless=True,exact=True,method=3);data=raw.getvalue()
    assert ImageChops.difference(piece,Image.open(io.BytesIO(data)).convert('RGB')).getbbox() is None
    path='panels/'+c['code']+'-'+revision['field']+'-'+kind+'.webp';z.writestr(path,data,compress_type=zipfile.ZIP_STORED)
    meta.append({'file':path,'target':revision['path'],'box':box,'sha256':hashlib.sha256(data).hexdigest()})
 for path in ['integration-files.json','release.json','review.json']:z.write(folder/path,'files/'+str(base/path))
 for path in ['tests/helpers/pre-numbered-baby-251-300.js','tests/helpers/pre-baby-301-extras-reviewed.js','tests/gt-baby-numbered-artwork.test.js','tests/gt-baby-301-extras.test.js','tools/test_card_type_references.py']:z.write(r/path,'files/'+path)
 z.writestr('panels.json',json.dumps(meta,indent=2));z.write('install.py')
 z.writestr('README.txt','Reviewed Baby Saga #301, M1–M36, P1–P6, Preview 1–6 and OP1. Includes 18 editable masters, 17 linked illustrations, 13 rules changes and exact lossless patches for 36 card images. Shared frame assets resolve within the existing Dragon Ball Online repository.\n\nExtract the complete archive and run python install.py /path/to/dragonball. Pillow with libwebp 1.6.0 is required. The installer validates all before/after checksums and safely supports a second run. The reference checkout is a71a86198792e0b531b6a829bceaa786ee08ee6d.\n'+Path('restoration-note.txt').read_text())
with zipfile.ZipFile(name) as z:assert z.testzip() is None
print(name,name.stat().st_size,hashlib.sha256(name.read_bytes()).hexdigest(),flush=True)
