"""Verify the complete playable-card mapping, the vector layout and the lossless exports."""
import hashlib,json,sys
from pathlib import Path
from xml.etree import ElementTree as E
from PIL import Image
ROOT=Path(__file__).resolve().parent
REPO=ROOT.parents[3]
records=json.loads((ROOT/'cards.json').read_text())
assert [r['number'] for r in records]==list(range(1,51))
assert len({r['id'] for r in records})==50
ns='http://www.w3.org/2000/svg';xlink='{http://www.w3.org/1999/xlink}href'
def test():
 result=[]
 for c in records:
  card=c['id'];source=ROOT/'native'/(card+'.svg');svg=E.parse(source).getroot()
  ids={el.get('id'):el for el in svg.iter() if el.get('id')}
  assert (svg.get('viewBox'),svg.get('width'),svg.get('height'))==('0 0 400 560','1060','1484')
  assert ids['title-line'].get('aria-label')==c['title']
  assert ids['card-type'].get('aria-label')==c['type']
  assert ids['card-number'].get('aria-label')==str(c['number'])
  assert ids['collector-number'].get('aria-label')==c['collector']
  assert not list(svg.iter('{%s}text'%ns))
  for el in svg.iter():
   link=el.get(xlink,'')
   if link.startswith('#'):assert link[1:] in ids,(card,link)
   elif link:assert (source.parent/link).is_file(),(card,link)
  assert ids['picture'][0].attrib=={'x':'27','y':'59','width':'343','height':'205','rx':'1.6'}
  assert ids['illustration'].get('clip-path')=='url(#picture)'
  for group in ['rules','flavor']:
   prev=0
   for i,line in enumerate(c[group],1):
    el=ids[('rule' if group=='rules' else 'flavor')+'-'+str(i)]
    assert el.get('aria-label')==line['text']
    if group=='rules':
     x,y,w,h=line['box'];assert 76<=x and x+w<=373 and y>=342 and y+h<=462 and y>=prev,(card,line)
     prev=y+h
  assert ids['title-line'].get('transform') and c['titleBox'][0]+c['titleBox'][2]<=313
  row={'number':c['number'],'id':card,'title':c['title']}
  for folder,w,h,label in [('',1060,1484,'display'),('downloads',2120,2968,'download')]:
   path=REPO/'public/assets/cards/classic'/folder/(card+'.webp');data=path.read_bytes()
   assert data[:4]==b'RIFF' and data[8:16]==b'WEBPVP8L',(card,label)
   with Image.open(path) as im:
    assert im.size==(w,h) and im.mode=='RGBA',(card,label)
    alpha=im.getchannel('A');assert all(alpha.getpixel(pos)==0 for pos in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)])
    assert all(alpha.getpixel(pos)==255 for pos in [(w//2,h//2),(w//2,0),(w//2,h-1)])
   row[label]={'sha256':hashlib.sha256(data).hexdigest(),'size':[w,h]}
  result.append(row)
 return result
if __name__=='__main__':
 result=test()
 if '--manifest' in sys.argv:(ROOT/'release.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
 else:assert result==json.loads((ROOT/'release.json').read_text())
 print(f'Verified {len(result)} cards, {2*len(result)} lossless WebPs and all native SVG dependencies.')
