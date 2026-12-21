"""Continue the diagonal paint only beyond the lossless single-character R04 windows."""
from random import Random
from PIL import Image
from native_helpers import elem,X
from pathlib import Path
from window_edges import extend

def painted(layer,im,key,x,y,w,h,aw,dx,place):
    # Keep the print cut at the rail where it crosses an open hand.
    dx*=dict(R3=.66,R4=1,R5=0,R7=0,R8=.45,R9=.67).get(key,1)
    rng=Random('R04-'+key)
    ss=h/500
    # Use the same color runs on the outermost pixels as the supplied paint.
    # Open contours are reserved for separate foreground paths below.
    masks={('R3',0):[(139,500)],('R4',0):[(50,153),(458,500)],('R4',1):[(298,500)],
           ('R8',0):[(33,83),(189,255)],('R9',0):[(116,468),(483,500)],
           ('R10',0):[(180,301),(371,404),(466,480)],('R10',1):[(262,342)]}
    slopes={'R1':.88,'R2':1.95,'R3':.75,'R4':.75,'R5':.8,'R6':.8,'R7':.82,'R8':.82,'R9':.77,'R10':.77}
    out=[]
    for side in (0,1):
        depth=(w-aw-dx if side else dx)/ss
        if depth<.01:
            out.append(None);continue
        edge=x+dx+(aw if side else 0)
        g=elem('g',layer,id='paint-margin-'+str(side),transform=f'translate({edge} {y}) scale({ss if side else -ss} {ss})')
        out.append(g)
        ex=im.width-1 if side else 0
        def clr(v):
            return '#%02x%02x%02x'%im.getpixel((ex,min(im.height-1,max(0,round(v*im.height/500)))))
        excluded=masks.get((key,side),[])
        def paint(v):
            v=v%500
            for lo,hi in excluded:
                if lo-.5<=v<=hi+.5:
                    v=((v-lo)*1.37)%max(10,lo-7)+2
                    if any(a<=v<=b for a,b in excluded):v=v%26
            return clr(v)
        elem('rect',g,x=-1,y=0,width=depth+2,height=501,fill=paint(2))
        slope=slopes[key]*(-1 if side else 1)
        length=round(depth+2)
        n=round(length*abs(slope))+2
        def mark(color,u,v,dl,dv,th):
            elem('path',g,fill=color,d=f'M{u:.2f} {v:.2f}l{dl:.2f} {dv:.2f}v{th:.2f}l{-dl:.2f} {-dv:.2f}Z')
        for v in range(500+n if side or key!='R9' else 500):
            z=v if side else v-n
            extra=(v>499 if side else z<0)
            if extra:z0=(2*500-v if side else -z)
            else:z0=z
            mark(paint(z0),-.8,z,length+1,slope*(length+1),2.25)
        # Reuse the adjoining palette in broken, tapered strokes of different lengths.
        for i in range(round(5*length)):
            u=rng.uniform(1.5,length)
            v=rng.uniform(-5,505)
            near=v-slope*u
            dz=rng.uniform(-4,4)
            color=paint(500-abs(abs(near+dz)-500))
            dl=rng.uniform(3,34)
            dv=(slope+rng.uniform(-.08,.08))*dl
            th=rng.uniform(.25,2)
            elem('path',g,fill=color,d=f'M{u:.1f} {v:.1f}l{dl:.1f} {dv:.1f}l{-dl*.72:.1f} {-dv*.72+th:.1f}Z')
        # The templates' silhouette-free paint patches have generous areas of
        # untouched brushwork. Blend only that material into the uncovered rim.
        artid=['pikkon','krillin','android-16','android-16','android-17','android-17',
               'android-18','android-18','cell-perfect','cell-perfect'][int(key[1:])-1]
        name='paint-'+artid+'.png'
        paint=Path(__file__).resolve().parent/'assets'/name
        factor=1.03 if artid!='krillin' else .68
        iw,ih=Image.open(paint).size
        defs=elem('defs',g)
        ident='wash-'+str(side)
        grad=elem('linearGradient',defs,id=ident,gradientUnits='userSpaceOnUse',x1=0,y1=0,x2=min(50,depth*.72),y2=0)
        for at,op in [(0,.0),(.24,.32),(.74,.89),(1,1)]:
            elem('stop',grad,offset=at,stop_color='#ffffff',stop_opacity=op)
        masker=elem('mask',defs,id=ident+'-fade',maskUnits='userSpaceOnUse',x=0,y=0,width=depth+1,height=500)
        elem('rect',masker,x=0,y=0,width=depth+1,height=500,fill='url(#'+ident+')')
        wash=elem('g',g,mask='url(#'+ident+'-fade)')
        u=(720 if side else 600) if artid=='krillin' else 525 if side else 454
        # Choose the neighboring paint band by edge tone, away from any portrait.
        pos={
            "pikkon":[(295,35,.99),(94,53,1.2)],
            "krillin":[(837,79,.74),(741,27,.74)],
            "android-16":[(454,8,1.03),(95,53,.91)]
        }
        u,y0,factor=pos.get(artid,[(u,8,factor)]*2)[side]
        flip=1 if side else -1
        image=elem('image',wash,id=ident+'-paint',x=-u,y=-y0,width=iw,height=ih,transform=f'scale({flip*factor} {factor})',preserveAspectRatio='xMidYMid meet')
        image.set('{'+X+'}href','../assets/'+name)
    left,right=out
    def line(g,d,color,width=1.7,stroke='#0b0b0e'):
        elem('path',g,d=d,fill=color,stroke=stroke,stroke_width=width,stroke_linejoin='round',stroke_linecap='round')
    if key=='R3':
        line(left,'M-4 128 Q19 148 22 204 L14 249 Q28 257 26 320 Q23 371 35 415 L27 504 H-6','#15212d')
        line(left,'M-3 263 Q26 267 22 322 L16 368 L5 349 L-5 337','#293641',1.3)
        line(left,'M-5 125 Q32 162 25 218 Q21 249 6 272 L-6 296','#bac81f')
        line(left,'M-2 168 Q25 208 6 265 Q18 199 -2 174','#788905',0)
        line(left,'M-6 236 Q16 226 22 201 Q17 247 7 255 L3 276 Q15 316 -6 356','#758204')
        line(left,'M-7 282 Q3 296 10 284 M-9 321 L7 316','none',1.2)
        line(left,'M-3 421 Q21 450 26 506 L-6 505','#c3d037')
        line(left,'M-3 436 Q10 480 7 505 L-5 505','#829508',0)
    if key=='R4':
        line(left,'M-4 58 Q7 75 18 74 L4 100 Q21 115 -4 158 L-4 98','#ff5a07')
        line(left,'M-5 100 Q13 109 8 127 Q9 114 -4 113','#bf2607',0)
        line(left,'M-4 438 Q13 463 14 505 H-4','#9cad2f')
        line(right,'M-9 280 Q41 328 74 504 H-9','#9bac2e')
        line(right,'M-8 319 Q38 375 55 504 L-8 504','#5f7916',0)
        line(right,'M-10 304 Q15 331 22 355 M-4 444 L26 418','none',1.2)
    if key=='R8':
        line(left,'M-4 35 L7 30 L18 38 L15 59 Q18 73 -4 84','#dae0e9')
        line(left,'M-3 41 L10 39 L12 55 L3 67 L-4 60','#ffd3af')
        line(left,'M-4 58 Q10 64 9 77 L-4 84','#09223e')
        line(left,'M-5 184 Q13 198 10 222 Q9 244 -4 258','#c02a0c')
        for j in range(193,245,5):
            line(left,f'M-2 {j} l{max(1,11-(j-219)**2*.011)} 2','none',.77,'#5f1609')
    if key=='R9':
        line(left,'M-6 119 Q39 113 39 150 L25 267 Q27 289 22 305 L24 385 Q38 410 12 440 L-5 462','#338716')
        line(left,'M-5 185 Q23 171 26 202 L14 266 L-5 283','#d5c51e')
        line(left,'M-6 290 Q24 285 26 303 L21 313 Q16 301 -5 307','#146c73')
        line(left,'M-6 431 Q1 408 9 427 L7 471 L-2 456','#d6c636')
        line(left,'M-6 477 Q16 486 15 504 L-6 506','#3d8a1f')
        for a,b in [(15,135),(6,148),(22,159),(11,162),(19,175),(18,329),(7,349),(11,409),(18,416)]:
            elem('ellipse',left,cx=a,cy=b,rx=2.8,ry=4,fill='#101713')
    if key=='R10':
        for g,start,end,deep in [(left,180,301,83),(right,261,342,43)]:
            line(g,f'M-4 {start-3} Q{deep*.82} {start+57} {deep} {end+53} Q{deep*.42} {end+26} -4 {end-2}','#10111d')
            line(g,f'M-6 {end-10} Q{deep*.4} {end+16} {deep-4} {end+46} Q{deep-6} {end+34} -6 {start+34}','#272345',.8)
            line(g,f'M-6 {start} Q{deep*.55} {start+47} {deep-2} {end+46} Q{deep*.73} {start+60} -6 {start-10}','#243f0a')
        line(left,'M-3 359 Q6 371 3 404 L-5 416','#2f8116')
        line(left,'M-4 464 Q8 462 24 478 Q5 478 -5 483','#c4b717')
    return dx
