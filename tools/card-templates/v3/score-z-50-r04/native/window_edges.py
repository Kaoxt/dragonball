"""Extend only the exposed sides of a V3 art window behind the full illustration."""
from native_helpers import elem,X
from PIL import Image
from math import hypot
from bisect import bisect
from random import Random
# Coordinates are in 500ths of the corresponding print edge.
def extend(layer,im,key,x,y,w,h,side,depth,knots,subrange=(0,500),ink=15):
    if depth<.005:return
    vertical=side in ('l','r')
    span=h if vertical else w
    if not vertical:im=im.transpose(Image.Transpose.TRANSPOSE)
    a=im.width-2 if side in ('r','b')else 0
    r=im.crop((a,0,a+2,im.height)).resize((1,1000),Image.Resampling.BOX)
    scale=span/500
    t={'l':(-scale,0,0,scale,x,y),'r':(scale,0,0,scale,x+w,y),'t':(0,-scale,scale,0,x,y),'b':(0,scale,scale,0,x,y+h)}[side]
    g=elem('g',layer,id='art-contour-'+side+'-'+str(subrange[0]),transform='matrix('+' '.join(map(str,t))+')')
    k0,k1=subrange
    deep=depth/scale+1
    def offset(t):
        j=max(0,min(len(knots)-2,bisect([b for b,v in knots],t)-1))
        (a,u),(b,v)=knots[j:j+2]
        return u+(v-u)*(t-a)/(b-a)
    stops=[]
    for i in range(k0*2,k1*2):
        rgb=r.getpixel((0,i))
        if not stops or hypot(*(v-q for v,q in zip(rgb,stops[-1][1])))>ink:stops.append((i*.5,rgb))
    stops.append((k1,None))
    for (i,c),(j,_) in zip(stops,stops[1:]):
        a=i+offset(i);b=j+offset(j)
        if i==0:a=min(a,-2);i=-1
        if j==500:b=max(b,502);j=501
        elem('path',g,fill='#%02x%02x%02x'%tuple(c),d=f'M-.65 {i} Q{deep*.52:.2f} {i+(a-i)*.36:.2f} {deep:.2f} {a:.2f} L{deep:.2f} {b+.74:.2f} Q{deep*.52:.2f} {j+(b-j)*.36+.74:.2f} -.65 {j+.74}Z')
def complete_edges(layer,c,src,x,y,w,h,dx,dy,place,margins):
    key=c['number']
    im=Image.open(src).convert('RGB')
    aw=w-2*dx;ah=h-2*dy
    if key=='K1':
        margins(layer,src,x,y,w,h,dx,dy)
    elif key=='K2':
        # Two thin antenna tips cross the upper edge.
        dy*=2
        extend(layer,im,key,x,y+dy,w,ah,'t',dy,[(0,0),(250,-14),(395,26),(500,26)])
    elif key=='K3':
        dx*=1.18
        extend(layer,im,key,x+dx,y,aw,h,'l',dx,[(0,-46),(94,-42),(153,-36),(245,25),(278,41),(323,49),(388,48),(426,49),(500,45)])
        extend(layer,im,key,x+dx,y,aw,h,'r',w-aw-dx,[(0,-24),(171,-59),(177,-58),(195,-57),(220,-54),(357,-19),(421,-21),(500,-18)])
    elif key=='K4':
        dx=0
        extend(layer,im,key,x,y,aw,h,'r',w-aw,[(0,-17),(120,-15),(166,-17),(260,-36),(315,-46),(360,-34),(394,-15),(470,-18),(500,-18)])
    elif key=='K5':
        dy*=2
        extend(layer,im,key,x,y+dy,w,ah,'t',dy,[(0,10),(72,23),(125,24),(192,27),(212,37),(243,54),(290,58),(353,59),(434,67),(500,73)])
    elif c['hi_tech']:
        from paint_edges import painted
        dx=painted(layer,im,key,x,y,w,h,aw,dx,place)
    else:
        from portrait_edges import portrait
        dx=portrait(layer,im,key,x,y,w,h,aw,dx,extend)
    return dx,dy
