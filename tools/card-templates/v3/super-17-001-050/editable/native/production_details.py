"""Set identity, title layout and editable Dragon Ball star artwork for the Super 17 batch."""
from copy import deepcopy
from pathlib import Path
from lxml import etree as ET
from native_helpers import S, elem, get, parse, text
from title_fit_v3 import title
from dragon_ball_v3 import FOUR, star
from star_layout import OFFSETS

NATIVE=Path(__file__).resolve().parent
# These measured centers refer to the 826 x 565 art proof, cropped at the final art ratio.
ORBS=[(214,173,92),(421,139,90),(636,178,95),(162,326,105),
      (405,252,80),(626,333,103),(375,417,113)]
LAYOUTS={1:[(0,0)],2:[(-.23,-.24),(.24,.24)],4:FOUR,
         7:[(0,-.47),(-.405,-.235),(.405,-.235),(0,0),(-.405,.235),(.405,.235),(0,.47)],**OFFSETS}
TWO_LINES={
    "Black Frieza's Fierce Detonation":("Black Frieza's","Fierce Detonation"),
    "Black Frieza's Destructo Disk":("Black Frieza's","Destructo Disk"),
    "Orange Android 17's Palm Blast":("Orange Android 17's","Palm Blast"),
    "Orange Instant Transmission":("Orange Instant","Transmission"),
}

def set_identity(root):
    shell=get(root,'saga-emblem')
    for item in list(shell):shell.remove(item)
    shell.attrib.clear();shell.set('id','saga-emblem');shell.set('data-set','Super 17 Saga')
    shell.set('aria-label','Super 17 Saga gold RR shield')
    source=parse(NATIVE/'assets/Super-17-Saga-Emblem.svg')
    defs=root.find('{'+S+'}defs')
    for gradient in source.find('{'+S+'}defs'):defs.append(deepcopy(gradient))
    art=deepcopy(get(source,'super17-shield-design'))
    # The artwork spans (5,7) to (123,121), exactly centered at (64,64).
    art.set('transform','translate(170.79 1368.54) scale(.64)')
    shell.append(art)

def card_title(name,personality=False):
    if name not in TWO_LINES:
        return title(name,209.5,849.5)[0] if personality else title(name)[0]
    lines=TWO_LINES[name]
    group=elem('g',id='card-title',aria_label=name,data_title_lines=2,
               data_safe_region='149.5 909.5',data_title_fit='two-centered-outlined-lines')
    for i,(label,center) in enumerate(zip(lines,(58,100)),1):
        native,_=text(label,'Teko-SemiBold.ttf',56,529.5,center,'card-title-line-'+str(i),vertical_ignore_punctuation=True)
        group.append(native)
    return group

def star_group(code):
    if code=='036':
        width,height=826,565
        orbs=ORBS
        fill,stroke,edge='#f04a2a','#96271e',1
    else:
        assert code=='050'
        width,height=775,530
        orbs=[(385,273,17),(352,290,16.8),(416,290,16.8),(349,323,17),
              (385,306,16.8),(418,325,16.8),(383,337,17.1)]
        fill,stroke,edge='#b42d19','#b33718',.13
    group=elem('g',id='dragon-ball-art-stars',aria_label='Seven Dragon Balls, numbered one through seven')
    group.set('transform',f'scale({1033/width} {706/height})')
    for count,(cx,cy,r) in enumerate(orbs,1):
        orb=elem('g',group,id=f'illustration-orb-{count}',data_star_count=count)
        for j,(dx,dy) in enumerate(LAYOUTS[count],1):
            elem('polygon',orb,id=f'orb-{count}-star-{j}',points=star(cx+dx*r,cy+dy*r,r*.131),
                 fill=fill,stroke=stroke,stroke_width=edge,stroke_linejoin='round')
    return group

def add_star_art(root,code):
    image=get(root,'card-illustration')
    mount=elem('g',id='illustration-symbols',transform='translate(14 146)')
    mount.append(star_group(code))
    image.addnext(mount)

def art_only_svg(code,target):
    root=ET.Element('{'+S+'}svg',nsmap={None:S,'xlink':'http://www.w3.org/1999/xlink'},
                    width='2066',height='1412',viewBox='0 0 1033 706')
    root.set('aria-label','Red Cracked Balls illustration' if code=='036' else 'Saiyan Summoning illustration')
    plate=elem('image',root,id='illustration-plate',x=0,y=0,width=1033,height=706)
    plate.set('{http://www.w3.org/1999/xlink}href','../assets/art/'+code+'.png')
    root.append(star_group(code))
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(ET.tostring(root,encoding='utf-8',xml_declaration=True))
