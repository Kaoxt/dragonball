"""Apply the set's shield and the GT V3 type layout."""
from copy import deepcopy
from pathlib import Path
from native_helpers import S, elem, get, parse, text
from title_fit_v3 import title

NATIVE=Path(__file__).resolve().parent

def set_identity(root):
    shell=get(root,'saga-emblem')
    for item in list(shell):
        shell.remove(item)
    shell.attrib.clear()
    shell.set('id','saga-emblem')
    shell.set('data-set','Super 17 Saga')
    shell.set('aria-label','Super 17 Saga gold RR shield')
    source=parse(NATIVE/'assets/Super-17-Saga-Emblem.svg')
    defs=root.find('{'+S+'}defs')
    for gradient in source.find('{'+S+'}defs'):
        defs.append(deepcopy(gradient))
    art=deepcopy(get(source,'super17-shield-design'))
    art.set('transform','translate(170.79 1368.54) scale(.64)')
    shell.append(art)

def card_title(name,personality=False):
    left,right=(209.5,849.5) if personality else (149.5,909.5)
    line, report=title(name,left,right)
    if report['font_size'] >= 67:
        return line
    words=name.split()
    if ',' in name:
        position=next(i+1 for i,word in enumerate(words) if word.endswith(','))
    elif name=="Super Android 17's Overwhelming Assault":
        position=3
    elif name.startswith("Blue Android 18's"):
        position=3
    elif name.startswith("Super Android 17's"):
        position=3
    else:
        def measure_split(i):
            widths=[text(s,'Teko-SemiBold.ttf',56,0,0,'measure')[1][0]
                    for s in [' '.join(words[:i]),' '.join(words[i:])]]
            return max(widths)
        position=min(range(1,len(words)),key=measure_split)
    lines=[' '.join(words[:position]),' '.join(words[position:])]
    group=elem('g',id='card-title',aria_label=name,data_title_lines=2,
               data_safe_region=f'{left} {right}',data_title_fit='two-centered-outlined-lines')
    for i,(line,center) in enumerate(zip(lines,(58,100)),1):
        native,_=text(line,'Teko-SemiBold.ttf',56,529.5,center,'card-title-line-'+str(i),
                      maxwidth=right-left,vertical_ignore_punctuation=True)
        group.append(native)
    return group
