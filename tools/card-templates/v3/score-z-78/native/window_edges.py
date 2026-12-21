"""Native background and stroke continuations outside the supplied print windows."""
from native_helpers import elem
from PIL import Image
from bisect import bisect
from math import hypot
from random import Random
# Coordinates are defined on a 410-unit-wide illustration. Bind the print edge
# with the tightest foreground crop to the rail and continue the opposite edge.
upper={'CC1','CC3','CC5','F3','SZ2'}
lower={'CC2','CC4','CC6','CC7','CC8','SZ1'}
def shape(layer,points,color):
    elem('path',layer,d='M'+' '.join('%.3f,%.3f'%tuple(p)for p in points)+'Z',fill=color)
def continuation(layer,source,key,x,y,w,h,dy):
    is_top=key in upper
    depth=2*dy*410/w
    edge_y=y+(dy*2 if is_top else h-2*dy)
    area=elem('g',layer,id='illustration-edge',transform=f'translate({x} {edge_y}) scale({w/410} {w/410*(-1 if is_top else 1)})')
    if key in ('CC5','SZ2'):
        elem('rect',area,x=0,y=-.6,width=410,height=depth+1,fill='#0a1729' if key=='CC5' else '#fce74a')
    elif key=='CC1':
        elem('rect',area,x=0,y=-.6,width=410,height=depth+1,fill='#e2aa3b')
        rng=Random(1)
        for i in range(220):
            a,b=rng.uniform(0,410),rng.uniform(0,depth)
            l=rng.uniform(1,13)
            shape(area,[(a,b),(a+l,b+l*.08),(a+.4*l,b+l*.17),(a-1,b+l*.09)],rng.choice(['#eeb34e','#ffcb55','#d0922b','#c58a2d','#efc253','#ecb445']))
    elif key=='CC3':
        with Image.open(source) as im:
            r=im.convert('RGB').crop((0,0,im.width,2)).resize((16,1),Image.Resampling.BOX)
        gradient=elem('linearGradient',area,id='ceiling')
        for i in range(16):elem('stop',gradient,offset=(i+.5)/16,stop_color='#%02x%02x%02x'%r.getpixel((i,0)))
        elem('rect',area,x=0,y=-.6,width=410,height=depth+1,fill='url(#ceiling)')
        for u in [0,36,90,153,195,258,315,362,407]:
            v=u+(u-205)*depth/255
            shape(area,[(u-.62,-.3),(u+.35,-.3),(v+.35,depth+.5),(v-.57,depth+.5)],'#634024')
    elif key=='F3':
        elem('rect',area,x=0,y=-.6,width=410,height=depth+1,fill='#10a2ed')
        for a,b,delta,k in [(191,259,33,'#1eb1e2'),(207,244,33,'#49bfc4'),(214,239,33,'#b5e152'),(218,232,32,'#fff60d'),(225,229,28,'#ffffab')]:
            shape(area,[(a,-1),(b,-1),(b+delta,depth+1),(a+delta,depth+1)],k)
    else:
        # Continue each color region along the direction of its printed line.
        knots={
            'CC2':[(0,-4),(40,-7),(71,3),(107,7),(128,4),(166,14),(187,8),(213,-5),(245,2),(264,12),(286,7),(319,-14),(341,-12),(357,-3),(374,-12),(392,7),(410,6)],
            'CC4':[(0,-4),(22,-17),(44,-13),(65,4),(93,9),(111,11),(131,24),(172,26),(193,0),(263,7),(294,21),(327,0),(352,-7),(410,0)],
            'CC6':[(0,0),(21,15),(45,25),(68,22),(128,12),(180,20),(219,3),(246,1),(270,-15),(279,-8),(310,25),(333,22),(409,-9)],
            'CC7':[(0,-8),(10,-16),(53,-5),(81,21),(104,27),(141,-12),(159,-13),(189,33),(225,39),(410,38)],
            'CC8':[(0,-10),(82,-20),(109,-20),(123,-18),(156,-15),(166,-22),(204,3),(230,8),(336,40),(410,47)],
            'SZ1':[(0,-21),(76,-18),(121,-17),(132,-6),(162,-3),(198,8),(274,27),(295,18),(345,0),(410,13)]
        }[key]
        def end(u):
            l=max(0,min(len(knots)-2,bisect([p[0] for p in knots],u)-1))
            (a,b),(c,d)=knots[l:l+2]
            return u+(b+(d-b)*(u-a)/(c-a))*depth/31
        with Image.open(source) as im:
            r=im.convert('RGB').crop((0,im.height-2,im.width,im.height)).resize((820,1),Image.Resampling.BOX)
        colors=[]
        for j in range(820):
            clr=r.getpixel((j,0))
            if not colors or hypot(*(v-k for v,k in zip(clr,colors[-1][1])))>47:colors.append((j*.5,clr))
        colors.append((410,None))
        elem('rect',area,x=0,y=-.7,width=410,height=depth+1,fill='#%02x%02x%02x'%colors[0][1])
        for i,((a,rgb),(b,_)) in enumerate(zip(colors,colors[1:])):
            right=435 if b==410 else b
            left=-35 if not a else a
            shape(area,[(left,-.65),(right+.8,-.65),(end(right)+.8,depth+.5),(end(left),depth+.5)],'#%02x%02x%02x'%rgb)
    return dy*2 if is_top else 0

# Shoulder lines / action streaks measured in a standard 268-unit high view.
# Each family extends the printed contour only in the uncovered side margins.
import bisect as _bisect
def shoulders(layer,src,x,y,w,h,dx,key):
    sx=268/h
    with Image.open(src) as im:
        source=im.convert('RGB')
    for j in range(2):
        edge=x+w-dx if j else x+dx
        group=elem('g',layer,id='continuation-'+str(j),transform=f'translate({edge} {y}) scale({1/sx if j else -1/sx} {1/sx})')
        deep=dx*sx
        a=(source.width-2)if j else 0
        row=source.crop((a,0,a+2,source.height)).resize((1,536),Image.Resampling.BOX)
        lines={
        ('CR1',0):[(0,6),(127,6),(136,9),(142,10),(204,-7),(228,0),(232,0),(267,13)],
        ('CR1',1):[(0,-5),(132,-5),(183,-3),(206,27),(219,30),(243,23),(269,27)],
        ('CR2',0):[(0,7),(149,7),(173,5),(184,10),(203,15),(215,7),(224,8),(240,-2),(254,6),(268,-2)],
        ('CR2',1):[(0,-10),(165,-10),(194,24),(200,29),(208,30),(216,22),(220,22),(249,11),(268,22)],
        ('CR3',0):[(0,0),(180,18),(190,26),(206,22),(257,-1),(268,2)],
        ('CR3',1):[(0,0),(149,27),(158,28),(220,-4),(237,-13),(268,-8)],
        ('K1',0):[(0,0),(159,-1),(174,15),(190,5),(212,-6),(230,-1),(244,3),(269,-4)],
        ('K1',1):[(0,0),(169,2),(195,-24),(208,-27),(218,1),(231,-5),(240,4),(263,-4),(269,-4)]
        }[(key,j)]
        def target(t):
            k=max(0,min(len(lines)-2,_bisect.bisect([p[0]for p in lines],t)-1))
            (s,u),(b,v)=lines[k:k+2]
            return t+u+(t-s)*(v-u)/(b-s)
        elem('rect',group,x=-.5,y=0,width=deep+2,height=268,fill='#%02x%02x%02x'%row.getpixel((0,0)))
        stops=[]
        for k in range(536):
            rgb=row.getpixel((0,k))
            if not stops or hypot(*(v-q for v,q in zip(rgb,stops[-1][1])))>19:stops.append((k*.5,rgb))
        stops.append((268,None))
        for (b,color),(e,_) in zip(stops,stops[1:]):
            t0=target(b);t1=target(e)
            if b==0:b=t0=-12
            if e==268:e=t1=300
            l=deep+1
            elem('path',group,d=f'M-.45 {b} Q{l*.5} {b+.36*(t0-b)} {l} {t0} L{l} {t1+1} Q{l*.5} {e+.36*(t1-e)+1} -.45 {e+1}Z',fill='#%02x%02x%02x'%color)

def hi_tech_edges(layer,key,x,y,scale,width,height):
    # The printed frame interrupted a few contour lines. Finish these only in
    # the exposed paint margins, below the unchanged foreground PNG.
    if key not in {'P12','P13','P15','P16'}:
        return
    group=elem('g',layer,id='hi-tech-edges',transform=f'translate({x} {y}) scale({scale})')
    def edge(side):
        ref='clip-margin-'+side
        clip=elem('clipPath',group,id=ref,clipPathUnits='userSpaceOnUse')
        elem('rect',clip,x=-240 if side=='left' else 0,y=0,width=242 if key=='P16' else 240,height=height)
        return elem('g',group,transform='translate(%d 0)'%(0 if side=='left' else width),clip_path='url(#'+ref+')')
    def path(parent,commands,fill='none',stroke='#0c0911',weight=5):
        elem('path',parent,d=commands,fill=fill,stroke=stroke,stroke_width=weight,stroke_linejoin='round')
    left=edge('left')
    if key=='P12':
        path(left,'M5 896 L-8 905 Q-6 936 3 963 Z','#c5d0df')
        path(left,'M6 821 C-26 848 -34 864 -27 892 Q-20 912 3 917 L10 898','#e3e4ee')
        path(left,'M5 893 Q-12 898 -26 886 Q-21 909 3 914','#98adc0','none')
    elif key=='P13':
        path(left,'M6 597 C-74 604 -107 662 -121 798 Q-52 788 6 782','#e7e8f6')
        path(left,'M4 747 Q-60 761 -115 789 L-117 795 Q-64 788 4 779','#9395c5','none')
        path(left,'M6 706 Q-70 719 -121 798 Q-95 733 -69 692 Q-92 718 -105 727','#f5f6fc','#080815',4)
        right=edge('right')
        path(right,'M-6 724 L22 737 Q27 792 -8 814','#338674')
        path(right,'M-8 745 L12 740 L1 756 L-7 764','#191d34')
        path(right,'M-8 609 Q49 622 95 673 Q52 719 -6 746','#f2f3f9')
        path(right,'M-4 637 Q38 646 87 671 Q34 667 -4 694','#a1a1c9','none')
        path(right,'M-4 664 Q42 675 91 673 Q47 706 -3 734','#f3f3f9','#10111c',4)
        path(right,'M-3 731 Q43 710 88 679 Q52 717 -4 741','#9b9dc8','none')
    elif key=='P15':
        path(left,'M4 558 Q-35 601 5 650','#e4e6ed','#0c0909',6)
        path(left,'M5 943 Q-66 1041 -33 1141 Q-24 1170 4 1196','#c3a3d4','#10071a',7)
        path(left,'M4 966 Q-49 1033 -39 1114 Q-31 1048 4 1019','#eeedf0','#110d16',6)
        path(left,'M4 1083 Q-28 1128 -25 1152 C-43 1112 -17 1100 4 1083','#21112a','none')
        path(left,'M4 1090 Q-44 1150 4 1196','#bb9aca')
        right=edge('right')
        path(right,'M-4 726 Q106 795 89 876 Q71 949 41 947 L-5 934','#f9f7f7')
        path(right,'M-5 725 Q99 790 85 861 Q71 931 41 922 L-6 911','#a46732')
        path(right,'M-4 826 Q30 813 79 816 Q91 843 77 881 Q64 926 42 920 L-4 908','#613714','none')
        path(right,'M-5 748 L13 739 M-4 809 Q19 786 49 771','none','#160a04',4)
    elif key=='P16':
        path(left,'M6 922 L-72 892 L-64 939 L4 994','#1a1a19')
        path(left,'M5 1022 C-71 988 -128 999 -132 1099 Q-129 1268 -14 1350 L4 1350','#970b3a')
        path(left,'M6 1026 Q-101 975 -118 1079 L5 1117','#b2325b')
        path(left,'M5 1084 Q-116 1040 -117 1119 Q-119 1192 5 1327','#f8f8f8')
        path(left,'M-99 1133 Q-77 1238 7 1307 L5 1350 L-16 1350 Z','#46061c','none')
        path(left,'M5 1111 Q-102 1063 -100 1122 Q-97 1232 5 1312','#aad7db')
        path(left,'M-84 1108 Q-89 1202 3 1294 L3 1306 Q-124 1190 -84 1108','#639ca3','none')
