"""Place the entire illustration inside its visible V3 aperture at a uniform scale."""
from pathlib import Path
from PIL import Image
from native_helpers import get,parse,replace,elem,save,S,X,digest,text,rarity,dependencies
import os
from copy import deepcopy
from middle_label_v3 import label
from sensei_details_v3 import CATEGORY_ANCHOR,capacity_number
from shadow_family import shadow_title as card_title
import footer_spacing
from window_edges import upper,lower,continuation,shoulders,hi_tech_edges
NATIVE=Path(__file__).resolve().parent
ROOT=NATIVE.parent
def margins(layer,src,x,y,w,h,dx,dy):
    # Continue the edge palette on the exposed border only, with no repeated or cropped subjects.
    with Image.open(src) as im:
        im=im.convert('RGB')
        vert=dx>.001
        for j in range(2):
            stops=128
            if vert:
                i=0 if not j else im.width-2
                strip=im.crop((i,0,i+2,im.height)).resize((1,stops),Image.Resampling.BOX)
                g=elem('linearGradient',layer,id='art-edge-'+str(j),x1=0,y1=0,x2=0,y2=1)
                rect=(x+(w-dx-1 if j else 0),y,dx+1,h)
            else:
                i=0 if not j else im.height-2
                strip=im.crop((0,i,im.width,i+2)).resize((stops,1),Image.Resampling.BOX)
                g=elem('linearGradient',layer,id='art-edge-'+str(j),x1=0,y1=0,x2=1,y2=0)
                rect=(x,y+(h-dy-1 if j else 0),w,dy+1)
            for k,rgb in enumerate(strip.getdata()):
                elem('stop',g,offset=(k+.5)/stops,stop_color='#%02x%02x%02x'%rgb)
            elem('rect',layer,x=rect[0],y=rect[1],width=rect[2],height=rect[3],fill=f'url(#art-edge-{j})')
def compose(root,c,svg,land,sensei):
    personal=bool(c['level'])
    fy=985.5 if land else 1409.5
    footer_spacing.SAGA_CENTER_X=296.55 if land else 211.75
    footer_spacing.RIGHT_GROUP_CENTER_X=1186.45 if land else 847.25
    footer_spacing.TOLERANCE=.012
    for el in list(root.xpath('//*[starts-with(@id,"rules-line-") or @id="power-icon" or @id="attack-icon" or @id="block-icon" or @id="power-line-block"]')):
        el.getparent().remove(el)
    if not land:
        fields=parse(NATIVE/'assets/world-games-footer.svg')
        replace(root,'footer-text-block',deepcopy(get(fields,'footer-text-block')))
    em=parse(NATIVE/'assets'/(c['emblem']+'.svg'))
    if land:em.set('transform','translate(84.8 -424) '+em.get('transform',''))
    replace(root,'saga-emblem',em)
    if land:
        title=text(c['name'],'Teko-SemiBold.ttf',86.0349127182045,741.5,79,'card-title',vertical_ignore_punctuation=True)[0]
    else:title=card_title(c['name'],personal)
    replace(root,'card-title',title)
    mid=label(c['category'])[0]
    if land:mid.set('transform','translate(212 -223.333333333333) '+mid.get('transform'))
    if sensei:
        mid.set('transform',f'translate({CATEGORY_ANCHOR[0]-529.5:.12f} 0) '+mid.get('transform'))
        replace(root,'sensei-deck-capacity',capacity_number(str(c['capacity'])))
    replace(root,'card-category',mid)
    orb=parse(NATIVE/'donors/Freestyle.svg')
    ball=deepcopy(get(orb,'footer-rarity'))
    ball.set('transform',f'translate(0 {fy-1416})')
    dependencies(root,orb,ball)
    replace(root,'footer-rarity',ball)
    rarity(root,c['rarity_stars'])
    num=text(c['number'],'Teko-SemiBold.ttf',53,footer_spacing.RIGHT_GROUP_CENTER_X+29.9,fy,'card-number')[0]
    replace(root,'card-number',num)
    x,y,w,h=c['aperture']
    clip='artwork-window' if land else 'sensei-portrait-clip' if sensei else 'new-art-window'
    layer=elem('g',id='retained-illustration',clip_path='url(#'+clip+')')
    replace(root,'retained-illustration',layer)
    src=ROOT/c['artwork_path']
    assert digest(src)==c['artwork_sha256']
    with Image.open(src) as im:sw,sh=im.size
    s=min(w/sw,h/sh)
    dx=(w-sw*s)/2;dy=(h-sh*s)/2
    def place(p,ident,x,y,w,h,fit):
        el=elem('image',layer,x=x,y=y,width=w,height=h,id=ident,preserveAspectRatio='xMidYMid '+fit)
        el.set('{'+X+'}href',os.path.relpath(p,svg.parent))
    if c['layers']:
        info=c['layers']
        bg=ROOT/'input'/info['background']
        src=ROOT/'input'/info['character']
        assert digest(bg)==info['backgroundHash'] and digest(src)==info['characterHash']
        place(bg,'painted-background',x,y,w,h,'slice')
        hi_tech_edges(layer,c['number'],x+dx,y+dy,s,sw,sh)
    elif c['number'] in upper|lower:
        dy=continuation(layer,src,c['number'],x,y,w,h,dy)
    elif c['number']=='SJ1':
        defs=parse(ROOT/'input/Source/65-Z-SJ1-Background.svg').find('{'+S+'}defs')
        ge=defs[0]
        ge.set('gradientUnits','userSpaceOnUse')
        ge.set('gradientTransform',f'translate({x+dx} {y+dy}) scale({sw*s} {sh*s})')
        layer.append(defs)
        elem('rect',layer,x=x,y=y,width=w,height=h,fill='url(#field)')
    elif c['number'] in {'CR1','CR2','CR3'} or c['code']=='64-Z-K1':
        shoulders(layer,src,x,y,w,h,dx,c['number'])
    elif c['number']=='K10':
        elem('rect',layer,x=x,y=y,width=w,height=h,fill='#011c58')
        dx=0
    elif c['number'] in {'CP31','F2','R12','R13','IR1','IR2','R11'}:
        # Extend the empty scenery on these margins only. The foreground figure is
        # contained in the central image. The extra sky and trees sit behind it.
        if c['number']=='CP31':dx=0
        for side,edge in (('left',x+dx),('right',x+dx+sw*s)):
            if side=='left' and not dx:continue
            assert (dx if side=='left' else w-sw*s-dx)/(sw*s)<.23
            border=elem('use',layer,id='garden-'+side,transform=f'translate({2*edge} 0) scale(-1 1)')
            border.set('{'+X+'}href','#card-illustration')
    else:
        margins(layer,src,x,y,w,h,dx,dy)
    place(src,'card-illustration',x+dx,y+dy,sw*s,sh*s,'meet')
    return dict(window=[x,y,w,h],art=[x+dx,y+dy,sw*s,sh*s],source=[sw,sh],scale=s)
