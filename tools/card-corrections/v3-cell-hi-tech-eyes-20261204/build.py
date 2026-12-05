"""Rebuild the reviewed Cell Hi-Tech background-only revision from native sources.

Original art and all native UI are retained. The reviewed vector contours limit
the new background to the visible portrait. Historical published files remain
immutable; these exports receive new filenames and cache revisions.
"""
from pathlib import Path
from copy import deepcopy
from concurrent.futures import ThreadPoolExecutor
import hashlib,json,os,subprocess,sys
import numpy as np
from PIL import Image,ImageChops,ImageDraw
from lxml import etree as E

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
NS='http://www.w3.org/2000/svg'; XL='{http://www.w3.org/1999/xlink}href'
SVG=lambda tag:'{'+NS+'}'+tag
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
rel=lambda p:str(Path(p).relative_to(ROOT))
BG={191:'goku-ss',192:'gohan-ss',193:'vegeta-ss',194:'piccolo',195:'trunks-ss',196:'android-16',197:'android-17',198:'android-18',199:'android-20',200:'cell-perfect'}
Y={191:0,192:-130,193:-90,194:-240,195:-80,196:-330,197:-55,198:-100,199:-90,200:-130}

def render(svg,out,scale):
 if out.exists() and ('native-before' in out.name or out.name.endswith('-ui.png') or out.stat().st_mtime>=svg.stat().st_mtime):
  try:
   with Image.open(out) as check:check.verify()
   return
  except (OSError,SyntaxError):out.unlink()
 subprocess.run(['inkscape',str(svg),'--export-area-page',f'--export-width={1060*scale}',f'--export-filename={out}'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)

def build(num):
 old=next((ROOT/'tools/card-templates/v3/cell-191-200').glob(f'cell-{num}-*.svg'))
 id=old.stem;dest=HERE/'native'/old.name
 r=E.parse(str(old));orig=deepcopy(r)
 for image in r.xpath('//*[@*[local-name()="href"]]'):
  link=image.get(XL)
  if link and not link.startswith('#'):image.set(XL,os.path.relpath((old.parent/link).resolve(),dest.parent))
 art=r.xpath('//*[@id="full-bleed-artwork"]')[0]
 original_art=(old.parent/orig.xpath('//*[@id="card-illustration"]')[0].get(XL)).resolve()
 mask=E.SubElement(r.find(SVG('defs')),SVG('mask'),id='background-only-revision',maskUnits='userSpaceOnUse',x='0',y='0',width='1060',height='1484')
 E.SubElement(mask,SVG('rect'),x='0',y='0',width='1060',height='1484',fill='white')
 shape=deepcopy(E.parse(str(HERE/'masks'/f'{num}-foreground.svg')).getroot()[0]);shape.set('fill','black');shape.set('stroke','black');shape.set('stroke-width','2');shape.set('stroke-linejoin','miter' if num==194 else 'round');mask.append(shape)
 bg=HERE/'backgrounds'/f'{BG[num]}.png'
 if not bg.exists():bg=HERE.parent/'v3-world-games-majin-buu-hi-tech/backgrounds'/f'{BG[num]}.png'
 bgscale=1-Y[num]/1484
 E.SubElement(art,SVG('image'),id='matched-hi-tech-eye-background',x=str(530*(1-bgscale)),y=str(Y[num]),width=str(1060*bgscale),height=str(1484*bgscale),preserveAspectRatio='none',mask='url(#background-only-revision)',attrib={XL:os.path.relpath(bg,dest.parent)})
 r.getroot().set('data-artwork-treatment','retained-foreground-cropped-eye-brush-background')
 native_bytes=E.tostring(r,xml_declaration=True,encoding='UTF-8')
 if not dest.exists() or dest.read_bytes()!=native_bytes:dest.write_bytes(native_bytes)
 # Native UI and foreground protection mask for independent pixel checks.
 ui=deepcopy(orig);ui.getroot().remove(ui.xpath('//*[@id="full-bleed-artwork"]')[0])
 for image in ui.xpath('//*[@*[local-name()="href"]]'):
  link=image.get(XL)
  if link and not link.startswith('#'):image.set(XL,str((old.parent/link).resolve()))
 uitmp=HERE/'renders'/f'{num}-ui.svg';ui.write(str(uitmp))
 exports=[]
 for scale,folder,field in [(1,'','image'),(2,'downloads/','downloadImage')]:
  before=ROOT/f'public/assets/cards/{folder}{id}.webp'
  after=ROOT/f'public/assets/cards/{folder}{id}-eye-background.webp'
  native_before=HERE/'renders'/f'{num}-{scale}-native-before.png'
  native_after=HERE/'renders'/f'{num}-{scale}-native-after.png'
  native_ui=HERE/'renders'/f'{num}-{scale}-ui.png'
  render(old,native_before,scale);render(dest,native_after,scale);render(uitmp,native_ui,scale)
  b=Image.open(before).convert('RGB');oldn=Image.open(native_before).convert('RGB');newn=Image.open(native_after).convert('RGB')
  a=np.asarray(oldn);n=np.asarray(newn);original=np.asarray(b);u=np.asarray(Image.open(native_ui).convert('RGBA'))[:,:,3]
  # Every opaque or antialiased native UI pixel is protected, including stages.
  delta=np.any(a!=n,axis=2)&(u==0)
  allowed=np.ones(delta.shape,bool)
  final=original.copy();final[delta]=n[delta]
  finalim=Image.fromarray(final);finalim.save(after,'WEBP',lossless=True,quality=80,method=4,exact=True)
  roundtrip=np.asarray(Image.open(after).convert('RGB'));assert np.array_equal(roundtrip,final)
  changed=np.any(final!=original,axis=2)
  assert not np.any(changed&~allowed);assert not np.any(changed&(u>0))
  maskpath=HERE/'masks'/f'{num}-{scale}-approved-pixels.png';Image.fromarray(delta.astype('uint8')*255).save(maskpath)
  ys,xs=np.where(changed)
  exports.append({'field':field,'path':rel(after),'before_path':rel(before),'before_sha256':sha(before),'after_sha256':sha(after),'size':list(b.size),'scale':scale,'mask':rel(maskpath),'mask_sha256':sha(maskpath),'changed_pixels':int(changed.sum()),'changed_bbox':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],'changed_pixels_outside_background':0,'changed_native_ui_pixels':0,'lossless_roundtrip':True,'native_baseline_max_difference':int(np.abs(a.astype('int16')-original.astype('int16')).max())})
 row={'id':id,'number':str(num),'native':rel(dest),'native_sha256':sha(dest),'original_native':rel(old),'original_native_sha256':sha(old),'original_artwork':rel(original_art),'original_artwork_sha256':sha(original_art),'background':rel(bg),'background_sha256':sha(bg),'background_y':Y[num],'foreground_mask':rel(HERE/'masks'/f'{num}-foreground.svg'),'foreground_mask_sha256':sha(HERE/'masks'/f'{num}-foreground.svg'),'exports':exports}
 print(num,[(e['changed_pixels'],e['native_baseline_max_difference']) for e in exports],flush=True)
 (HERE/'renders'/f'{num}-release.json').write_text(json.dumps(row,indent=2)+'\n')
 return row

if __name__=='__main__':
 (HERE/'renders').mkdir(exist_ok=True)
 selected=[int(n) for n in sys.argv[1:]] or list(range(191,201))
 with ThreadPoolExecutor(max_workers=3) as pool:updated=list(pool.map(build,selected))
 previous=json.loads((HERE/'release.json').read_text())['cards'] if len(selected)<10 else []
 rows=sorted([r for r in previous if int(r['number']) not in selected]+updated,key=lambda r:int(r['number']))
 release={'description':'All ten Cell Saga Hi-Tech backgrounds match the cropped-eye brush style while retaining existing foreground and native UI.','card_count':10,'export_count':20,'cards':rows}
 (HERE/'release.json').write_text(json.dumps(release,indent=2)+'\n')
 out=Image.new('RGB',(1590,2*480),'#111')
 for i,row in enumerate(rows):
  im=Image.open(ROOT/row['exports'][0]['path']);im.thumbnail((318,446));out.paste(im,(i%5*318,i//5*480+28));ImageDraw.Draw(out).text((i%5*318+5,i//5*480+8),row['id'],fill='white')
 out.save(HERE/'preview.jpg',quality=92)
