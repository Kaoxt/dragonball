from copy import deepcopy
from pathlib import Path
from native_helpers import get,parse,S,elem

from title_fit_v3 import title
from text_v3 import text
def set_identity(root):
    ns='http://www.w3.org/1999/xlink'
    group=get(root,'saga-emblem')
    group.clear()
    group.set('id','saga-emblem')
    group.set('aria-label','Lost Episodes Saga')
    # Approved meaningful alpha bounds and reference height on a 1060-unit card.
    scale=73.88/895
    mark=elem('image',group,id='saga-emblem-raster',x=211.75-448*scale,
              y=1409.5-451.5*scale,width=897*scale,height=903*scale,
              data_alpha_footprint='4 4 892 899',data_source_size='897 903')
    mark.set('{'+ns+'}href','../assets/Lost-Episodes-Saga-Emblem.png')
def set_title(name,personal):
    inner=title(name,209.5,849.5) if personal else title(name)
    if personal or inner[1]['scale_factor']>=.78:return inner[0]
    words=name.split();candidates=[]
    for i in range(1,len(words)):
        pair=(' '.join(words[:i]),' '.join(words[i:]))
        widths=[text(line,'Teko-SemiBold.ttf',56,529.5,58,'tmp')[1][0] for line in pair]
        candidates.append((max(widths),abs(widths[0]-widths[1]),pair))
    if not candidates:return inner[0]
    wide,_,pair=min(candidates);size=min(56,56*750/wide)
    g=elem('g',id='card-title',aria_label=name,data_title_lines=2)
    for i,(v,y) in enumerate(zip(pair,[58,100]),1):g.append(text(v,'Teko-SemiBold.ttf',size,529.5,y,'card-title-line-'+str(i),vertical_ignore_punctuation=True)[0])
    return g
