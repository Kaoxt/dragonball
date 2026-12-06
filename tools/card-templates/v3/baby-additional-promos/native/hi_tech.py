"""Compose original character layers and the fixed or inherited fields of a GT promo."""
import json
from pathlib import Path
from copy import deepcopy
from PIL import Image
from native_helpers import S, X, elem, text, get, replace
from personality_levels import apply_level
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent
# These are eye shapes traced on the four original transparent character illustrations.
# Coordinates are in the figure's own 1024 by 1536 artwork space.
FIGURES = {
 'HT1': {'palette':['#091724','#163753','#256279','#71b6bd','#eee9b5'], 'eyes':[
 [(514,226),(526,232),(548,243),(529,241),(518,237)],[(568,245),(576,241),(590,234),(585,244),(574,247)]]},
 'HT2': {'palette':['#21111e','#571f33','#934129','#bd7836','#eccb75'], 'eyes':[
 [(516,201),(528,204),(554,222),(544,221),(522,214)],[(578,230),(599,223),(598,233),(586,234)]]},
 'HT3': {'palette':['#1b1727','#3a2341','#68354b','#b96755','#dfa374'], 'eyes':[
 [(509,107),(524,111),(546,124),(532,122),(517,115)],[(563,133),(584,134),(579,140),(567,137)]]},
 'F1': {'palette':['#101e2b','#153c49','#33735e','#79b371','#e0d37f'], 'eyes':[
 [(490,127),(505,130),(518,138),(502,137),(494,134)],[(532,137),(548,129),(547,138),(539,140)]]},
}

def empty(group):
    for child in list(group):
        group.remove(child)
    return group

def add_pic(group,ident,href,x,y,width,height,**kwargs):
    im=elem('image',group,id=ident,x=x,y=y,width=width,height=height,
            preserveAspectRatio='xMidYMid meet',**kwargs)
    im.set('{'+X+'}href',href)
    return im

def draw_art(root,c):
    code=c['code'];options=FIGURES[code];href='../assets/art/'+code+'.png'
    transfer=get(root,'ocg-painted-palette')[0]
    for i,node in enumerate(transfer):
        values=' '.join(f'{int(col[1+2*i:3+2*i],16)/255:.5f}' for col in options['palette'])
        node.set('tableValues',values)
    back=get(root,'continuous-hi-tech-background');bg=get(root,'painted-backdrop')
    bg.attrib.pop('transform',None)
    front=empty(get(root,'hi-tech-foreground'));echo=empty(get(root,'hi-tech-silhouette'))
    with Image.open(ROOT/c['artwork_path']) as im:
        w,h=im.size;assert im.mode=='RGBA';box=im.getchannel('A').point(lambda v:255 if v>127 else 0).getbbox()
    eyes=options['eyes'];points=[pair for eye in eyes for pair in eye]
    eye_x=sum(p[0]for p in points)/len(points);eye_y=sum(p[1]for p in points)/len(points)
    fg_scale=min(780/(box[2]-box[0]),815/(box[3]-box[1]))
    fgx=max(6-box[0]*fg_scale,min(816-box[2]*fg_scale,408-eye_x*fg_scale))
    fgy=923-box[3]*fg_scale
    echo_scale=fg_scale*1.55;ex=725-eye_x*echo_scale;ey=289-eye_y*echo_scale
    add_pic(echo,'enlarged-character-silhouette',href,ex,ey,w*echo_scale,h*echo_scale,filter='url(#ocg-silhouette-ink)')
    eye_group=elem('g',echo,id='silhouette-eye-highlights',transform=f'translate({ex} {ey}) scale({echo_scale})',fill='#efeee5',opacity='.86')
    for outline in eyes:elem('polygon',eye_group,points=' '.join(f'{x},{y}'for x,y in outline))
    add_pic(front,'authored-illustration',href,fgx,fgy,w*fg_scale,h*fg_scale)
    for group,label in ((back,'Painted backdrop'),(echo,'Character silhouette and eyes'),(front,'Foreground character')):
        group.set('{http://www.inkscape.org/namespaces/inkscape}label',label)
        group.set('{http://www.inkscape.org/namespaces/inkscape}groupmode','layer')

def compose(root,c):
    apply_level(root,c['level'])
    for selected in root.xpath('//*[@id="selected-backer"]'):selected.getparent().remove(selected)
    root.set('data-hi-tech','true');root.set('data-personality-level',str(c['level']))
    draw_art(root,c)
    chart=get(root,'power-stages-v3')
    if c.get('backer_required'):chart.set('data-backer-layout','first-six-positional')
    else:chart.attrib.pop('data-backer-layout',None)
    for i,value in enumerate(c['stages']):
        row=get(root,f'power-stage-{i}')
        g=empty(get(root,f'power-stage-value-{i}'))
        for attr in ('aria-label','data-stage-value','data-backer-slot'):
            g.attrib.pop(attr,None);row.attrib.pop(attr,None)
        if value is None:
            assert c['backer_required'] and i<6
            g.set('data-state','backer');g.set('data-backer-slot',str(i))
        else:
            ink=f'{value:,}';g.set('data-state','filled');g.set('aria-label',ink);row.set('data-stage-value',str(value))
            y=165.25+i*(710/17)
            _,(width,_)=text(ink,'Teko-SemiBold.ttf',39,0,y,'measure',vertical_ignore_punctuation=True)
            digits,_=text(ink,'Teko-SemiBold.ttf',39,1031-width/2,y,f'stage-ink-{i}',vertical_ignore_punctuation=True)
            g.append(digits)
    pur=empty(get(root,'pur-value'));root.attrib.pop('data-pur',None);pur.attrib.pop('aria-label',None)
    if c['pur'] is None:
        pur.set('data-state','backer')
    else:
        digit=str(c['pur']);shape=json.loads((NATIVE/'assets/text/personality-levels.json').read_text())[digit]['d']
        pen=BoundsPen(None);parse_path(shape,pen);x0,y0,x1,y1=pen.bounds;scale=65/(y1-y0)
        elem('path',pur,id='concept-pur-number',aria_label=digit,d=shape,fill='#f4f4f2',transform=f'translate({110-(x0+x1)*scale/2} {908.5-(y0+y1)*scale/2}) scale({scale})')
        pur.set('data-state','filled');root.set('data-pur',digit)
    meta=get(root,'backer-data');meta.text=json.dumps(c.get('gtHiTech',{'fixed':True,'stages':c['stages'],'pur':c['pur']}),separators=(',',':'))

def component(parent,data,slot,align):
    left,top,w,h=data['bounds'];x,y,width,height=[slot[k]for k in ('x','y','width','height')]
    scale=min(1,width/w,height/h);tx=x+width-w*scale if align=='right' else x+(width-w*scale)/2
    ty=y+(height-h*scale)/2
    node=elem('g',parent,aria_label=data['text'],transform=f'translate({tx} {ty}) scale({scale}) translate({-left} {-top})')
    for path in data['paths']:elem('path',node,d=path['d'],fill=path['fill'],fill_rule=path.get('fillRule','nonzero'))
    return node

def demo(root,c):
    """Fill exactly the inherited slots with Preview 4 for a declared Black Style deck."""
    back=json.loads((NATIVE/'backers/baby-pre4-black-clash.json').read_text());source=back['native']
    overlay=elem('g',root,id='selected-backer',data_backer_id=back['id'])
    settings=c['gtHiTech'];render=settings['render']
    for idx in settings['inherit']['stages']:
        component(overlay,source['stages'][idx],render['stageSlots'][idx],'right').set('id',f'backed-stage-{idx}')
    component(overlay,source['pur'],render['pur'],'center').set('id','backed-pur')
    component(overlay,source['power'],render['power'],'center').set('id','backed-power')
