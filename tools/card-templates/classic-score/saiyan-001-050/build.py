"""Render the Classic Score masters at both published sizes. Run from anywhere."""
import argparse, json, os, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from string import Template
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from PIL import Image

ROOT=Path(__file__).resolve().parent
REPO=ROOT.parents[3]
FONTS=ROOT.parents[1]/'v3/fonts'
CARDS=json.loads((ROOT/'cards.json').read_text())
FRAME=Template((ROOT/'frame.svg.in').read_text())
SYMBOLS=ET.parse(ROOT/'symbols.svg').getroot()[0]
PALETTES={
 'orange':['#1c2823','#c2ac8a','#f8e8bb','#fff1c9','#cba874','#f8d396','#c78431','#985617'],
 'red':['#20262a','#bd9f99','#f8e2d4','#ffeade','#cc9b90','#f4cdc5','#b95749','#a83f36'],
 'blue':['#172129','#acacbc','#e3e5f0','#edf1fc','#a5a5b7','#dadceb','#6579a8','#465e88'],
 'green':['#1e2923','#b2b99f','#dfeccf','#f1f7df','#afbe92','#dceebf','#77a44e','#4a792e'],
}
def relative(path,source):return Path(os.path.relpath(path,source.parent)).as_posix()
class Face:
 def __init__(self,name,filename):
  font=TTFont(FONTS/filename);glyphs=font.getGlyphSet();self.name=name;self.metrics={}
  for char in set(''.join(json.dumps(CARDS,ensure_ascii=False))+'©®™0123456789 dbzcardgame.com FUNimation... Bird Studio/Shueisha, Toei Animation. Licensed by All Rights Reserved Score'):
   cid=font.getBestCmap().get(ord(char))
   if cid is None:continue
   g=glyphs[cid];path=SVGPathPen(glyphs);bounds=BoundsPen(glyphs);g.draw(path);g.draw(bounds)
   self.metrics[char]=(g.width,bounds.bounds,path.getCommands())
 def run(self,txt):
  ext=[];pos=0;items=[]
  for char in txt:
   adv,b,d=self.metrics[char]
   scale=.52 if self.name=='display' and char in '®™' else 1
   rise=370 if scale<1 else 0
   if b:
    ext.append((pos+b[0]*scale,rise+b[1]*scale,pos+b[2]*scale,rise+b[3]*scale))
    items.append((char,pos,rise,scale))
   pos+=adv*scale
  return items,(min(c[0] for c in ext),min(c[1] for c in ext),max(c[2] for c in ext),max(c[3] for c in ext))
faces={k:Face(k,v) for k,v in {'display':'RussoOne-Regular.ttf','body':'Michroma-Regular.ttf','micro':'BarlowCondensed-Bold.ttf'}.items()}
def source(c):
 svg=ROOT/'native'/(c['id']+'.svg');used=set();lines=[]
 def outline(id,text,box,face,fill,slant=False):
  x,y,w,h=box;items,(xl,yl,X,Y)=face.run(text);sx=w/(X-xl);sy=h/(Y-yl)
  uses=[]
  for char,off,rise,scale in items:
   used.add((face.name,char));uses.append(f'<use xlink:href="#{face.name}-{ord(char)}" transform="translate({off:g} {rise}) scale({scale})"/>')
  skew=f' skewX(8)' if slant else ''
  lines.append(f'<g id="{id}" aria-label="{escape(text,chr_map)}" fill="{fill}" transform="translate({x-sx*xl:.4f} {y+sy*Y:.4f}) scale({sx:.7f} {-sy:.7f}){skew}">'+''.join(uses)+'</g>')
 chr_map={'"':'&quot;'}
 ink='#242129';outline('title-line',c['title'],c['titleBox'],faces['display'],ink)
 typ=c['type'];left={'Physical Combat':97,'Non-Combat':176,'Energy Combat':126}[typ]
 outline('card-type',typ,(left,272.7,369-left,20.3),faces['display'],'#24222e',True)
 cardnum=str(c['number']);w=5+len(cardnum)*4;outline('card-number',cardnum,(374-w,26,w,11),faces['micro'],'#fbf5e3')
 for i,line in enumerate(c['rules']):outline(f'rule-{i+1}',line['text'],line['box'],faces['body'],'#302d32')
 # Flavor uses a single scale for the whole inscription, preserving relative line lengths.
 fs=c['flavor'];face=faces['body'];bounds=[face.run(l['text'])[1] for l in fs]
 natural=[b[2]-b[0] for b in bounds];cap=face.run('E')[1][3]
 natural_widths=[n*9.5/cap for n in natural]; fit=min(1,196/max(natural_widths))
 longest=max(natural_widths)*fit;start=122 if len(fs)>1 else 122+(197-longest)/2
 for i,(li,width) in enumerate(zip(fs,natural_widths)):
  top={1:498.5,2:492.3,3:485.8}[len(fs)]+i*13
  outline('flavor-'+str(i+1),li['text'],(start,top,width*fit,10.3),face,'#342c31')
 outline('collector-number',c['collector'],(47,517,56,9),faces['display'],'#292332',True)
 outline('print-website','dbzcardgame.com',(168,527,62,6.3),faces['micro'],'#312b2e')
 outline('copyright','©2000 Bird Studio/Shueisha, Toei Animation. Licensed by FUNimation® All Rights Reserved ©2000 Score',(23,537,351,7.1),faces['micro'],'#f5f3ed')
 glyphs=''.join(f'<path id="{name}-{ord(ch)}" d="{faces[name].metrics[ch][2]}"/>' for name,ch in sorted(used))
 shape=c['art'];artpath=ROOT/shape['asset'] if shape['source']=='registered-print' else REPO/shape['asset']
 if not artpath.is_file():raise FileNotFoundError(artpath)
 if 'crop' in shape:
  x,y,X,Y=shape['crop'];W,H=shape['dimensions']
  # Uniformly fit the measured crop. The artwork never stretches.
  sc=max(343/(X-x),205/(Y-y));ix=27+(343-(X-x)*sc)/2-x*sc;iy=59+(205-(Y-y)*sc)/2-y*sc
  art=f'<image x="{ix:.5f}" y="{iy:.5f}" width="{W*sc:.5f}" height="{H*sc:.5f}" xlink:href="{relative(artpath,svg)}"/>'
 else:art=f'<image x="27" y="59" width="343" height="205" preserveAspectRatio="xMidYMid slice" xlink:href="{relative(artpath,svg)}"/>'
 typ=c['type'];typeid=typ.lower().replace(' ','-');bend={'Physical Combat':85.5,'Energy Combat':116,'Non-Combat':156}[typ]
 wanted={'power-'+c['powerSymbol'],'mark-'+c['color']}
 symbols=''.join(f'<path id="{p.get("id")}" d="{p.get("d")}" fill-rule="evenodd"/>' for p in SYMBOLS if p.get('id') in wanted)
 vals=dict(zip(['rim','paperEdge','paperLight','paperGlow','titleEdge','titleLight','ink','mark'],PALETTES[c['color']]))
 # Uneven metallic strands follow the vertical grain visible on the printed paper.
 streaks=''.join(f'<path d="M{x} 303v168" stroke="{co}" opacity="{op}" stroke-width="{width}"/>' for x,co,op,width in [(79,'#fff',.26,.8),(86,'#fff',.18,1.6),(90,'#575762',.08,.6),(106,'#fff',.32,2),(112,'#fff',.15,.7),(141,'#fff',.22,1.4),(158,'#fff',.22,.7),(164,'#fff',.27,2),(175,'#fff',.26,.7),(209,'#fff',.24,1.3),(218,'#70616b',.05,.7),(226,'#fff',.22,1.1),(267,'#fff',.25,.8),(274,'#fff',.17,2),(290,'#fff',.26,.8),(317,'#fff',.18,1.3),(342,'#fff',.24,.7),(355,'#fff',.16,1.5)])
 data=FRAME.substitute(**vals,title=escape(c['title']),description=escape(typ+'. '+' '.join(l['text'] for l in c['rules'])+' '+' '.join(l['text'] for l in fs)),glyphs=glyphs,symbols=symbols,material='../materials/'+c['color']+'.png',cameo='../materials/cameo-'+str(c['number']).zfill(3)+'.png',illustration=art,labelLeft=bend+7,labelBend=bend,typeId=typeid,streaks=streaks,power=c['powerSymbol'],color=c['color'],lettering=''.join(lines))
 svg.write_text(data);return svg
def render(c,out,web_only):
 svg=source(c);folder=out
 for w,h in [(1060,1484)]+([] if web_only else [(2120,2968)]):
  if w>1060:folder=out/'downloads'
  folder.mkdir(parents=True,exist_ok=True)
  with tempfile.TemporaryDirectory() as temp:
   png=Path(temp)/'card.png'
   subprocess.run(['inkscape',str(svg),'--export-type=png','--export-filename='+str(png),'-w',str(w),'-h',str(h)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,env={**os.environ,'OMP_NUM_THREADS':'1','INKSCAPE_PROFILE_DIR':temp})
   with Image.open(png) as im:
    im=im.convert('RGBA');im.save(folder/(c['id']+'.webp'),lossless=True,method=3,exact=True)
    with Image.open(folder/(c['id']+'.webp')) as encoded:
     if im.tobytes()!=encoded.convert('RGBA').tobytes():raise ValueError('WebP mismatch '+c['id'])
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--only',type=int,nargs='+');parser.add_argument('--out',type=Path,default=REPO/'public/assets/cards/classic');parser.add_argument('--web-only',action='store_true');parser.add_argument('--jobs',type=int,default=3);opts=parser.parse_args();chosen=[c for c in CARDS if not opts.only or c['number'] in opts.only]
 with ThreadPoolExecutor(opts.jobs) as pool:list(pool.map(lambda c:render(c,opts.out,opts.web_only),chosen))
