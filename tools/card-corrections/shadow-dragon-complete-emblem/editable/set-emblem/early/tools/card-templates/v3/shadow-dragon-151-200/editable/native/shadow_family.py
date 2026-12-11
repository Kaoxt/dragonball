from copy import deepcopy
from pathlib import Path
from native_helpers import get,parse,S,elem
from dragon_ball_v3 import star,FOUR
from star_layout import OFFSETS
from title_fit_v3 import title
from text_v3 import text
def shadow_identity(root):
    logo = Path(__file__).parent / 'assets' / 'Shadow-Dragon-Saga-Emblem.png'
    group = get(root, 'saga-emblem')
    group.clear()
    group.set('id', 'saga-emblem')
    group.set('aria-label', 'Shadow Dragon Saga')
    image = elem('image', group, id='saga-emblem-raster',
                 x=164.584276475, y=1372.311641067, width=94.248989491, height=74.459175424,
                 preserveAspectRatio='xMidYMid meet')
    image.set('data-source-size', '1143 903')
    image.set('data-alpha-footprint', '4 3 1140 899')
    image.set('{http://www.w3.org/1999/xlink}href', '../assets/' + logo.name)

def shadow_title(name,personal):
    inner=title(name,209.5,849.5) if personal else title(name)
    if inner[1]['scale_factor']>=.78:return inner[0]
    words=name.split();candidates=[]
    for i in range(1,len(words)):
        pair=(' '.join(words[:i]),' '.join(words[i:]))
        widths=[text(line,'Teko-SemiBold.ttf',56,529.5,58,'tmp')[1][0] for line in pair]
        candidates.append((max(widths),abs(widths[0]-widths[1]),pair))
    if not candidates:return inner[0]
    wide,_,pair=min(candidates);size=min(56,56*(640 if personal else 750)/wide)
    g=elem('g',id='card-title',aria_label=name,data_title_lines=2)
    for i,(v,y) in enumerate(zip(pair,[58,100]),1):g.append(text(v,'Teko-SemiBold.ttf',size,529.5,y,'card-title-line-'+str(i),vertical_ignore_punctuation=True)[0])
    return g
def cracked(root,count):
    # Approved V3 single-left-ball footprint. The Score Cracked set uses black stars and a blue-white fractured surface.
    g=get(root,'dragon-ball-left-emblem');g.clear();g.set('id','dragon-ball-left-emblem');g.set('data-star-count',str(count));g.set('aria-label',f'{count}-star Cracked Dragon Ball')
    defs=root.find('{'+S+'}defs');grad=elem('radialGradient',defs,id='cracked-glass',cx='.44',cy='.43',r='.60')
    for off,col in [(0,'#ffffff'),(.28,'#f1f4ff'),(.47,'#c4cde6'),(.68,'#788aa9'),(.82,'#485e80'),(.94,'#243748'),(1,'#16222a')]:elem('stop',grad,offset=off,stop_color=col)
    elem('circle',g,cx=130,cy=887,r=118,fill='url(#cracked-glass)')
    for pts in ['68,821 75,847 69,862 85,891 77,912 57,929','104,797 111,822 137,825 155,848 180,846 191,877 211,894','92,966 112,944 114,915 126,901','142,882 157,902 162,926 184,938 180,958']:
        for width,op in [(10,.14),(5,.29),(2.3,.87)]:elem('polyline',g,points=pts,fill='none',stroke='#f3fcff',stroke_width=width,opacity=op,stroke_linejoin='round',stroke_linecap='round')
    for i,(dx,dy) in enumerate({1:[(0,0)],2:[(-.24,-.24),(.24,.24)],3:[(0,-.31),(-.31,.24),(.31,.24)],4:FOUR,5:OFFSETS[5],6:OFFSETS[6],7:[(-.24,-.40),(.24,-.40),(-.47,0),(0,0),(.47,0),(-.24,.40),(.24,.40)]}[count]):
        elem('polygon',g,id=f'cracked-star-{i+1}',points=star(130+118*dx,887+118*dy,24),fill='#131619')
    root.set('data-dragon-ball-number',str(count))
