"""Apply cards.json to the editable V3 SVGs, including the selected example GT backer."""
import argparse
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from copy import deepcopy
from pathlib import Path
import sys
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path
from lxml import etree as ET
from PIL import Image

NATIVE=Path(__file__).resolve().parent
ROOT=NATIVE.parent
sys.path.insert(0,str(NATIVE/'scripts'))
from native_helpers import S,X,elem,get,parse,rules,save,text,wrap_rules
from align_power_icon import align_power_icon


def clear(group):
    for child in list(group): group.remove(child)
    group.attrib.pop('data-backer-layout',None)
    group.set('data-state','filled')
    return group


def pic(parent,href,x,y,width,height,**attrs):
    image=elem('image',parent,x=x,y=y,width=width,height=height,preserveAspectRatio='xMidYMid meet',**attrs)
    image.set('{'+X+'}href',href)
    return image


def outline(parent, component, slot, align):
    left,top,w,h=component['bounds'];x,y,width,height=[slot[k] for k in ('x','y','width','height')]
    s=min(1,width/w,height/h)
    tx=x+width-w*s if align=='right' else x+(width-w*s)/2
    ty=y+(height-h*s)/2
    out=elem('g',parent,aria_label=component['text'],transform=f'translate({tx} {ty}) scale({s}) translate({-left} {-top})')
    for path in component['paths']:
        elem('path',out,d=path['d'],fill=path['fill'],fill_rule=path.get('fillRule','nonzero'))
    return out


def regular_art(root,c):
    n=c['number']; art= get(root,'artwork');art.set('data-state','filled')
    if c['level']:
        placement=get(root,'card-illustration'); offset=c.get('portrait_offset_x',-94); placement.set('x',str(offset));placement.set('data-horizontal-offset',str(offset-14))
        target=clear(get(root,'portrait-illustration'))
        pic(target,f'../assets/art/{n}.png',0,0,2066,1412,id='authored-illustration')
    else:
        clear(art);pic(art,f'../assets/art/{n}.png',14,146,1033,706,id='authored-illustration')


def hi_art(root,c):
    n=c['number']; art=get(root,'artwork');art.set('data-state','filled')
    back=clear(get(root,'continuous-hi-tech-background'));sil=clear(get(root,'hi-tech-silhouette'));front=clear(get(root,'hi-tech-foreground'))
    defs=root.find('{'+S+'}defs'); palette=c['palette']
    for ident in ['ocg-painted-palette','ocg-silhouette-ink']:
        for old in defs.xpath('*[@id=$i]',i=ident):defs.remove(old)
    tint=elem('filter',defs,id='ocg-painted-palette',x='0%',y='0%',width='100%',height='100%',color_interpolation_filters='sRGB')
    transfer=elem('feComponentTransfer',tint)
    for i,channel in enumerate('RGB'):
        values=' '.join(str(round(int(col[1+2*i:3+2*i],16)/255,5)) for col in palette)
        elem('feFunc'+channel,transfer,type='table',tableValues=values)
    painted=pic(back,'../assets/art/shared-hi-tech-paint.png',0,0,1060,1484,id='painted-backdrop',filter='url(#ocg-painted-palette)')
    if c['level']==2:painted.set('transform','translate(1060 0) scale(-1 1)')
    if c['level']==3:painted.set('transform','translate(1060 1484) scale(-1 -1)')
    ink=elem('filter',defs,id='ocg-silhouette-ink',x='-2%',y='-2%',width='104%',height='104%',color_interpolation_filters='sRGB')
    elem('feColorMatrix',ink,type='matrix',values='0 0 0 0 .048  0 0 0 0 .051  0 0 0 0 .088  0 0 0 .87 0')
    path=ROOT/c['artwork_path'];href=f'../assets/art/{n}.png'
    with Image.open(path) as im:
        w,h=im.size;box=im.getchannel('A').point(lambda a:255 if a>127 else 0).getbbox()
    ex,ey=json.loads((NATIVE/'eye-anchors.json').read_text())[str(n)];px=w*ex;py=h*ey
    fgscale=min(780/(box[2]-box[0]),815/(box[3]-box[1]));fgx=max(6-box[0]*fgscale,min(816-box[2]*fgscale,408-px*fgscale));fgy=923-box[3]*fgscale
    echo=fgscale*1.45; ex0,ey0=745-px*echo,303-py*echo
    pic(sil,href,ex0,ey0,w*echo,h*echo,id='enlarged-character-silhouette',filter='url(#ocg-silhouette-ink)')
    pic(sil,f'../assets/art/eyes-{n}.png',ex0,ey0,w*echo,h*echo,id='silhouette-eye-highlights',opacity='.83')
    pic(front,href,fgx,fgy,w*fgscale,h*fgscale,id='authored-illustration')


def build_chart(root,c):
    high=c['is_hi_tech'];num=c['number'];column=get(root,'power-stages-v3');column.set('data-state','filled');column.set('data-stage-count','17');column.attrib.pop('data-backer-layout',None)
    if high:column.set('data-backer-layout','first-six-positional')
    for i,value in enumerate(c['stages']):
        group=clear(get(root,f'power-stage-value-{i}'));row=get(root,f'power-stage-{i}');row.attrib.pop('data-stage-value',None)
        if value is None:
            assert high and i in c['gtHiTech']['inherit']['stages'];group.set('data-state','backer');continue
        val=f'{value:,}';row.set('data-stage-value',str(value));group.set('aria-label',val)
        if high:cx=1031;cy=c['gtHiTech']['render']['stageSlots'][i]['y']+13.7
        else:cx=220;cy=27*.6531735544721372
        _,(width,height)=text(val,'Teko-SemiBold.ttf',39,0,cy,'measure',vertical_ignore_punctuation=True)
        digits,_=text(val,'Teko-SemiBold.ttf',39,cx-width/2,cy,f'stage-ink-{i}',vertical_ignore_punctuation=True);group.append(digits)
    pur=clear(get(root,'pur-value'))
    if c['pur'] is None:
        pur.set('data-state','backer');root.attrib.pop('data-pur',None)
    else:
        val=str(c['pur']);glyph=json.loads((NATIVE/'assets/text/personality-levels.json').read_text())[val]['d'];pen=BoundsPen(None);parse_path(glyph,pen);x0,y0,x1,y1=pen.bounds
        scale=float(pur.get('data-ink-height',65))/(y1-y0)
        elem('path',pur,id='concept-pur-number',aria_label=val,d=glyph,fill='#f4f4f2',transform=f'translate({110-(x0+x1)*scale/2} {908.5-(y0+y1)*scale/2}) scale({scale})');root.set('data-pur',val)
    if not high:return
    for old in root.xpath('//*[@id="selected-backer"]'):old.getparent().remove(old)
    b=json.loads((NATIVE/'backers'/f"{c['default_backer']['number']}.json").read_text());g=elem('g',root,id='selected-backer',data_backer_id=b['id']);conf=c['gtHiTech']
    for i in conf['inherit']['stages']:
        item=outline(g,b['native']['stages'][i],conf['render']['stageSlots'][i],'right');item.set('id',f'backed-stage-{i}')
    if conf['inherit']['pur']:outline(g,b['native']['pur'],conf['render']['pur'],'center').set('id','backed-pur')
    get(root,'backer-data').text=json.dumps({'character':conf['character'],'inherit':conf['inherit'],'slot_order':'top-to-bottom','fixed_stages':c['stages'],'default_backer':b['id']})


def power(root,card):
    g=get(root,'rules');rule=card['modern_rules']
    if card['number']==265:
        current=' '.join(q.get('aria-label') for q in g if q.get('id','').startswith('rules-line'))
        if current==rule:
            return {'lines':len(g.xpath('*[starts-with(@id,"rules-line")]')),'preserved_existing_power':True}
    clear(g);c=dict(card);lines=None
    for scale in [1,.96,.92,.88,.84]:
        c['rules_text_scale']=scale
        try:lines=wrap_rules(c);break
        except AssertionError:continue
    if lines is None: raise ValueError(f"Rules exceed panel on {c['number']}")
    c['rule_lines']=lines;report,iconline=rules(g,c,False)
    if iconline:
        probe=ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484');probe.append(deepcopy(g))
        alignment=align_power_icon(probe,'power-icon',f'rules-line-{iconline}');again=align_power_icon(probe,'power-icon',f'rules-line-{iconline}');assert again['vertical_shift']==0
        old=get(root,'power-icon');old.getparent().replace(old,deepcopy(get(probe,'power-icon')))
    assert ' '.join(row['text'] for row in report)==rule
    return {'lines':len(report),'scale':c['rules_text_scale'],'lines_and_widths':report}


def describe(c):
    kind=c['category'].title()+(f" Personality, Level {c['level']}" if c['level'] else '')
    extra=(" The selected GT backer is "+c['default_backer']['name']+".") if c['is_hi_tech'] else ''
    return f"{kind}. Original Baby Saga OCG illustration. {c['modern_rules']}"+extra


def build(c):
    path=ROOT/c['svg'];root=parse(path);root.set('data-template-status','production-card');root.set('data-rules-origin',c['rule_origin']);root.set('role','img')
    root.set('aria-label',f"Baby Saga {c['number']} {c['name']}"+(f", Level {c['level']}" if c['level'] else ''))
    root.find('{'+S+'}desc').text=describe(c)
    if c['is_hi_tech']:hi_art(root,c)
    else:regular_art(root,c)
    if c['level']:build_chart(root,c)
    check=power(root,c)
    for img in root.xpath('//*[local-name()="image"]'):
        link=img.get('{'+X+'}href') or img.get('href');assert link and not Path(link).is_absolute() and (path.parent/link).is_file(),link
    assert not root.xpath('//*[@data-state="open"]')
    assert not root.xpath('//*[local-name()="text"]')
    save(root,path)
    (ROOT/'audit'/f"{c['number']}-layout.json").write_text(json.dumps(check,indent=2)+'\n');return c['number']

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('numbers',nargs='*',type=int);p.add_argument('--workers',type=int,default=3);a=p.parse_args();cs=json.loads((ROOT/'cards.json').read_text());cs=[c for c in cs if not a.numbers or c['number'] in a.numbers]
    with ProcessPoolExecutor(max_workers=a.workers) as pool:
        for n in pool.map(build,cs):print('Filled',n,flush=True)
