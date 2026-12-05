"""Independently verify exact bytes, native components and protected pixels."""
from pathlib import Path
from copy import deepcopy
import hashlib,json,sys
from PIL import Image,ImageChops,ImageFilter
import xml.etree.ElementTree as E

HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
XL='{http://www.w3.org/1999/xlink}href'
def structure(node,base):
 attrs=dict(node.attrib)
 if XL in attrs and not attrs[XL].startswith('#'):attrs[XL]=str((base/attrs[XL]).resolve())
 return node.tag,sorted(attrs.items()),(node.text or '').strip(),[structure(c,base) for c in node]

release=json.loads((HERE/'release.json').read_text())
for row in release['cards']:
 for p,h in [('native','native_sha256'),('original_native','original_native_sha256'),('original_artwork','original_artwork_sha256'),('background','background_sha256'),('foreground_mask','foreground_mask_sha256')]:assert sha(ROOT/row[p])==row[h],row[p]
 old=E.parse(ROOT/row['original_native']).getroot();new=E.parse(ROOT/row['native']).getroot()
 for parent in new.iter():
  for child in list(parent):
   if child.get('id') in ['background-only-revision','matched-hi-tech-eye-background']:parent.remove(child)
 new.set('data-artwork-treatment',old.get('data-artwork-treatment'))
 assert structure(old,(ROOT/row['original_native']).parent)==structure(new,(ROOT/row['native']).parent),row['id']+' native UI or foreground changed'
 for output in row['exports']:
  if '--apply' in sys.argv and not (ROOT/output['path']).exists():
   assert sha(ROOT/output['before_path'])==output['before_sha256']
   assert sha(ROOT/output['patch'])==output['patch_sha256']
   original=Image.open(ROOT/output['before_path']).convert('RGB')
   patch=Image.open(ROOT/output['patch']).convert('RGB');mask=Image.open(ROOT/output['mask']).convert('L')
   original.paste(patch,(0,0),mask)
   assert hashlib.sha256(original.tobytes()).hexdigest()==output['decoded_rgb_sha256']
   target=ROOT/output['path'];target.parent.mkdir(parents=True,exist_ok=True)
   original.save(target,'WEBP',lossless=True,quality=80,method=4,exact=True)
  for p,h in [('path','after_sha256'),('before_path','before_sha256'),('mask','mask_sha256')]:assert sha(ROOT/output[p])==output[h],output[p]
  if 'patch' in output:assert sha(ROOT/output['patch'])==output['patch_sha256']
  before=Image.open(ROOT/output['before_path']).convert('RGB');after=Image.open(ROOT/output['path']).convert('RGB');mask=Image.open(ROOT/output['mask']).convert('L')
  assert before.size==after.size==mask.size==tuple(output['size'])
  diff=ImageChops.difference(before,after);protected=ImageChops.invert(mask)
  if 'decoded_rgb_sha256' in output:assert hashlib.sha256(after.tobytes()).hexdigest()==output['decoded_rgb_sha256']
  assert ImageChops.multiply(diff,protected.convert('RGB')).getbbox() is None,output['path']+' changed protected pixels'
  # The interior of the retained silhouette remains exactly unchanged.
  foreground=Image.open(HERE/'masks'/f"{row['number']}-foreground.png").convert('L').filter(ImageFilter.MinFilter(7)).resize(after.size,Image.Resampling.NEAREST)
  assert ImageChops.multiply(diff,foreground.convert('RGB')).getbbox() is None,output['path']+' changed foreground pixels'
 print(row['number']+' verified both resolutions, foreground and all native components')
print('Verified all 10 cards / 20 exports.')
