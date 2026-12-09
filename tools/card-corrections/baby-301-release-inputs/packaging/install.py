"""Install validated lossless Baby Saga panels into the existing site checkout."""
import hashlib,json,os,shutil,sys,tempfile
from pathlib import Path
from PIL import Image
package=Path(__file__).resolve().parent
repo=Path(sys.argv[1]).resolve()
base=Path('tools/card-corrections/v3-baby-301-extras-reviewed')
def read(p):return json.loads((package/p).read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def copy(src,dst):
 dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
history=read(Path('files')/base/'integration-files.json')
changes=read(Path('files')/base/'release.json')
panels=read('panels.json')
for h in history:
 if sha((repo/h['path']).read_bytes()) not in (h['before_sha256'],h['after_sha256']):raise ValueError('Existing revision differs: '+h['path'])
with tempfile.TemporaryDirectory(dir=repo) as tmp:
 stage=Path(tmp)
 for h in history:
  path=h['path'];current=(repo/path).read_bytes()
  if sha(current)==h['after_sha256']:
   assert sha((repo/h['before_file']).read_bytes())==h['before_sha256'];continue
  copy(repo/path,stage/h['before_file']);dest=stage/path;dest.parent.mkdir(parents=True,exist_ok=True)
  if path=='public/cards/catalog.js':
   cat=current.decode()
   for c in changes:
    pos=cat.index('    "id": "'+c['id']+'"');start=cat.rindex('\n  {\n',0,pos)+3
    row,end=json.JSONDecoder().raw_decode(cat,start);row.update(c['edits'])
    for img in c['images']:
     assert row[img['field']]==img['before'];row[img['field']]=img['after']
    cat=cat[:start]+json.dumps(row,ensure_ascii=False,indent=2).replace('\n','\n  ')+cat[end:]
   dest.write_bytes(cat.encode())
  else:
   im=Image.open(repo/path).convert('RGB')
   for pane in (p for p in panels if p['target']==path):
    f=package/pane['file'];assert sha(f.read_bytes())==pane['sha256'];im.paste(Image.open(f).convert('RGB'),tuple(pane['box'][:2]))
   im.save(dest,'WEBP',lossless=True,exact=True,method=3)
  assert sha(dest.read_bytes())==h['after_sha256'],path
 for p in (package/'files').rglob('*'):
  if p.is_file():copy(p,stage/p.relative_to(package/'files'))
 for p in sorted(stage.rglob('*')):
  if p.is_file():
   dest=repo/p.relative_to(stage);dest.parent.mkdir(parents=True,exist_ok=True);os.replace(p,dest)
print('Installed verified Baby Saga revision.')
