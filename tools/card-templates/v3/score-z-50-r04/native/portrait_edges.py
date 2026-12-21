"""Retain the approved angle of the shoulder, horizon and motion lines at the rails."""
from native_helpers import elem,X
# Offsets are in a view 500 high. The other coordinate is the line's height on the boundary.
edges={
'R14':(.92,[(0,0),(180,-32),(214,-29),(253,-24),(274,-3),(328,11),(474,40),(500,40)],[(0,-14),(210,-3),(235,6),(285,32),(333,46),(382,57),(479,48),(500,46)]),
'R15':(1.52,6,[(0,-22),(199,-20),(246,-23),(340,-4),(400,34),(468,11),(500,27)]),
'R16':(2,12,None),
'R17':(2,18,None),
'R18':(.96,[(0,0),(244,39),(270,27),(337,27),(369,6),(410,6),(485,21),(500,33)],[(0,-6),(222,-6),(249,8),(331,12),(415,8),(445,5),(470,-7),(500,-6)]),
'CP1':(0,None,[(0,-4),(162,6),(322,50),(376,50),(440,2),(500,6)]),
'CP2':(0,None,[(0,5),(250,49),(268,56),(394,75),(462,67),(500,72)]),
'CP3':(.54,[(0,3),(150,5),(203,8),(290,23),(342,41),(407,-3),(462,-11),(500,-27)],30),
'CP4':(.18,[(0,3),(33,-12),(47,-7),(71,3),(105,-4),(146,10),(178,2),(217,21),(254,33),(330,22),(391,33),(435,15),(500,3)],[(0,5),(160,6),(218,60),(274,71),(320,70),(400,28),(425,26),(496,12)]),
'CP5':(0,None,[(0,5),(40,23),(97,56),(140,80),(251,-6),(287,-16),(334,5),(363,32),(481,63)]),
'CP6':(.12,[(0,2),(30,-5),(75,-3),(135,1),(194,7),(240,14),(305,0),(365,-6),(444,-11),(500,-35)],[(0,2),(124,12),(223,69),(284,60),(348,76),(437,70),(475,80),(500,75)]),
'CP7':(.48,[(0,-3),(146,18),(205,45),(260,43),(377,8),(399,10),(477,8),(500,3)],2.1),
'CP8':(2,[(0,0),(156,52),(225,53),(357,56),(413,20),(485,20),(500,20)],None),
'CP9':(0,None,5),
'CP10':(.94,10,2.5),
'CP11':(1,[(0,122),(220,108),(269,94),(335,78),(381,72),(405,66),(426,58),(464,46),(482,40),(500,34)],[(0,0),(361,14),(421,11),(449,63),(487,77),(500,81)]),
'CP12':(0,None,7.2),
'CP13':(0,None,[(0,-104),(111,-104),(231,-98),(337,-90),(412,-108),(500,-93)]),
'CP14':(0,None,12),
'CP15':(1,2.2,2.2),
'CP16':(.5,28,3.4),
'CP17':(.77,[(0,4),(73,-5),(112,2),(170,4),(200,16),(283,25),(412,31),(500,7)],[(0,15),(217,29),(260,29),(394,32),(500,35)]),
'CP18':(0,None,1.75),
'CP19':(0,None,[(0,-316),(46,-305),(127,-267),(191,-220),(233,-194),(349,-111),(418,-67),(469,2),(500,0)]),
'CP20':(.8,7,2.8),
'CP21':(0,None,22),
'CP22':(0,None,7),
'CP23':(0,None,12),
'CP24':(0,None,3.3),
'CP25':(.96,[(0,2),(171,-5),(245,12),(272,16),(336,32),(412,61),(451,37),(479,23),(500,18)],[(0,1),(177,-11),(277,-10),(357,16),(449,42),(469,48),(500,53)]),
'CP26':(.85,[(0,-2),(256,-11),(410,19),(448,49),(500,58)],[(0,16),(194,9),(250,55),(311,6),(339,7),(349,7),(386,13),(434,18),(500,30)]),
'CP27':(0,None,6.5),
'CP28':(0,None,5),
'CP29':(1,[(0,-4),(275,1),(396,7),(449,33),(473,51),(500,18)],3.2),
'CP30':(0,None,3.9)
}
def portrait(layer,im,key,x,y,w,h,aw,dx,extend):
    factor,left,right=edges[key]
    dx*=factor
    for side,depth,style in [('l',dx,left),('r',w-aw-dx,right)]:
        if depth<.005:continue
        edge=x+dx+(aw-.24 if side=='r' else .24)
        if key in ('CP14','CP15'):
            elem('rect',layer,x=x,y=y,width=w,height=h,fill='#13061c')
            continue
        if isinstance(style,list):
            extend(layer,im,key,x+dx,y,aw,h,side,depth,style)
        else:
            # Only the unoccupied portion of sky, wall or field touches this edge.
            reuse=elem('use',layer,id='scenery-'+side,transform=f'translate({edge} 0) scale(-{style} 1) translate({-edge} 0)')
            reuse.set('{'+X+'}href','#card-illustration')
    if key=='CP15':
        # Complete the orange shoulder plates cut off by both print rails.
        for side in [-1,1]:
            g=elem('g',layer,id='pauldron-'+str(side),transform=f'translate({x+dx+(0 if side<0 else aw)} {y}) scale({side*h/500} {h/500})')
            def line(d,fill,thick=2):elem('path',g,d=d,fill=fill,stroke='#0d0b11',stroke_width=thick,stroke_linejoin='round')
            line('M-4 61 Q36 63 56 79 Q43 103 -4 113','#fafbff')
            line('M-4 67 Q28 67 52 79 Q27 87 -4 107','#df7b2c')
            line('M-5 91 Q20 83 50 79 L-5 107','#8b390d',.6)
            line('M7 67 Q3 84 5 102 M18 68 Q14 79 16 97 M28 70 Q26 80 27 92 M37 74 L36 87','none',1.3)
            line('M-4 146 Q6 156 -4 177','#d7e2ff',1.6)
            line('M-6 165 Q8 193 -3 219','#5088d6',1.8)
    # Complete cut-off silhouettes using paths masked by the opaque illustration.
    def outside(side):
        return elem('g',layer,id='framing-'+side,transform=f'translate({x+dx+(aw if side=="r" else 0)} {y}) scale({h/500 if side=="r" else -h/500} {h/500})')
    def contour(g,d,color,width=1.8,stroke='#0b0710'):
        elem('path',g,d=d,fill=color,stroke=stroke,stroke_width=width,stroke_linejoin='round',stroke_linecap='round')
    if key in ('R14','R18'):
        g=outside('r')
        high=208 if key=='R14' else 216
        ink='#0c1c40' if key=='R14' else '#000000'
        contour(g,f'M-2 {high-34} L93 {high-34} L93 {high+110} L-2 {high+97}Z',ink,0)
        contour(g,f'M-2 {high} Q67 {high} 91 {high+52} Q51 {high+15} -3 {high+26}Z','#7594b6' if key=='R14' else '#4c5870',0)
    elif key=='R16':
        g=outside('l')
        contour(g,'M-3 53 L28 39 L67 90 L88 48 L153 98 V508 H-3 Z','#1b1d2c',0)
        contour(g,'M-4 58 L28 39 L27 80 L-2 123 Z M43 113 L70 77 L90 53 L80 131 L60 141 L42 194 L29 169 Z M67 270 L144 135 L151 206 L99 253 L65 332 Z','#3d3540',0)
        contour(g,'M-2 218 L13 210 L39 241 L69 238 L66 292 L55 271 L22 281 L-4 342 Z M107 333 L149 300 V432 L112 458 L79 432 Z','#12121c',0)
        contour(g,'M-5 300 L8 283 L23 290 L18 305 L35 324 L12 316 L6 322 L-3 315 Z','#674c3a',0)
    elif key in ('CP4','CP5','CP6'):
        g=outside('r')
        defs=elem('defs',g)
        grad=elem('linearGradient',defs,id='fabric-blend',gradientUnits='userSpaceOnUse',x1=0,x2=17,y1=0,y2=0)
        for v,alpha in [(0,0),(.3,.35),(.7,.85),(1,1)]:
            elem('stop',grad,offset=v,stop_color='#ffffff',stop_opacity=alpha)
        mask=elem('mask',defs,id='fabric-layer',maskUnits='userSpaceOnUse',x=0,y=0,width=300,height=500)
        elem('rect',mask,x=0,y=0,width=300,height=500,fill='url(#fabric-blend)')
        g=elem('g',g,mask='url(#fabric-layer)')
        if key=='CP4':
            contour(g,'M-5 -4 H260 V510 H-5 Z','#360914',0)
            contour(g,'M-5 225 Q75 249 108 347 Q127 421 169 491 L175 504 H-5','#301021')
            contour(g,'M-8 222 Q35 231 65 262 Q102 314 110 407 Q48 372 -9 398','#fdb507')
            contour(g,'M-6 243 Q15 253 43 244 L22 265 Q44 266 66 260 Q29 283 -5 328 M-6 358 Q43 321 79 301 Q45 331 40 366 L81 352 L105 403 Q48 368 -9 398','#a06603',0)
            contour(g,'M-5 442 Q27 399 71 397 L50 436 L80 429 L105 499 H-4','#57193e',0)
        elif key=='CP5':
            contour(g,'M-5 -3 H190 V510 H-4 Z','#5a1021',0)
            contour(g,'M-5 42 Q36 33 74 -6 H136 Q76 53 -5 69Z','#8b3042',0)
            contour(g,'M-5 497 Q14 411 54 397 Q103 399 151 462 L169 510 H-4Z','#280f21')
            contour(g,'M-6 110 Q60 150 81 226 L62 250 Q105 262 120 289 Q65 345 15 348 L70 382 L48 388 L85 448 L59 446 L77 509 H-5','#fdbb02')
            contour(g,'M-6 125 Q27 152 56 205 L27 166 L-5 155 M-5 238 Q31 203 54 181 Q40 224 -5 281 M-6 293 Q36 276 66 242 Q65 287 35 300 L115 288 Q82 307 59 304 L36 320 L-7 335 M-4 365 L51 404 L37 403 L-6 393','#ab6701',0)
            contour(g,'M-5 321 L27 320 L64 300 M-3 349 L25 353','none',1)
        else:
            contour(g,'M-5 0 H170 V504 H-5Z','#29141c',0)
            contour(g,'M-6 241 Q48 290 61 360 Q88 434 113 453 L76 443 Q98 473 114 508 H-6','#0a0a12')
            contour(g,'M-6 247 Q44 287 52 340 Q27 291 -7 293 M-4 454 Q37 462 48 507 H39 Z','#242436',0)
    elif key=='CP29':
        # Use only the edge of the night sky above the ledge.
        g=outside('l')
        defs=elem('defs',g)
        grad=elem('linearGradient',defs,id='sky-blend',x1=0,x2=0,y1=0,y2=1)
        for v,alpha in [(0,1),(.78,1),(.95,0),(1,0)]:
            elem('stop',grad,offset=v,stop_color='#ffffff',stop_opacity=alpha)
        mask=elem('mask',defs,id='sky-layer',maskUnits='userSpaceOnUse',x=0,y=0,width=120,height=450)
        elem('rect',mask,x=0,y=0,width=120,height=450,fill='url(#sky-blend)')
        sky=elem('g',g,mask='url(#sky-layer)')
        scale=500/h
        src=elem('use',sky,transform=f'scale({scale*2} {scale}) translate({-x-dx} {-y})')
        src.set('{'+X+'}href','#card-illustration')
    return dx
