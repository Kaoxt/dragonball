"""Build vector components for the GT Backer in this release."""
import json
import sys
import runpy
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from lxml import etree as ET
from native_helpers import S, digest, get, parse, rules, wrap_rules
from align_power_icon import align_power_icon

NATIVE=Path(__file__).resolve().parent
ROOT=NATIVE.parent

def make(card, folder, extract):
    full=parse(ROOT/card['svg'])
    source=ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484')
    source.append(deepcopy(get(full,'concept-pur-number')))
    rows=get(full,'gt-backer-stages')
    for row in rows:
        cloned=deepcopy(row)
        for child in list(cloned):
            if not child.get('id','').startswith('backer-stage-value-'):cloned.remove(child)
        source.append(cloned)
    back=card['backer']
    # Keep the Backer's printed Endurance on its own playing card. A GT overlay supplies the selected power.
    effect={**card,'modern_rules':back['power'],'icon_prefix':'Starburst.' if back['power'].startswith('Starburst.') else card.get('restriction','')}
    for scale in (1,.96,.92,.88,.84,.80,.76,.72,.68,.64,.60,.56):
        effect['rules_text_scale']=scale
        try:
            effect['rule_lines']=wrap_rules(effect)
            break
        except AssertionError:
            continue
    else:
        raise ValueError('Backer rules overflow for '+card['code'])
    # The playing card has a wider text panel than a Hi-Tech Backer.
    # Keep 49-unit outlines, all numeric damage together and 58-unit baselines.
    if card['code']=='010':
        effect['rules_text_scale']=1
        effect['rules_max_width']=903
        effect['rule_lines']=[
            '@ICON@ Energy attack costing 3 stages. DAMAGE:',
            '12 life cards. Focused. For the rest of Combat, you',
            'only need to discard 1 card to use your Mastery.',
            'Empower 2. Prevent all damage from an energy',
            "attack in your opponent's next Attack Phase."
        ]
    power,icon_line=rules(source,effect,False)
    if card['code']=='010':
        for i in range(1,len(power)):
            line=get(source,f'rules-line-{i+1}')
            line.set('transform',f'translate(0 {-i}) '+line.get('transform'))
    if icon_line:align_power_icon(source,'power-icon',f'rules-line-{icon_line}')
    ids=[f'rules-line-{i+1}' for i in range(len(power))]
    joined=' '.join(get(source,identity).get('aria-label') for identity in ids)
    assert joined==back['power'] and not joined.startswith('Endurance ')
    if icon_line:ids.append('power-icon')
    selection={'pur':{'text':str(back['pur']),'ids':['concept-pur-number']},
               'stages':[{'text':f'{val:,}','ids':[f'backer-stage-value-{i}']}for i,val in enumerate(back['stages'])],
               'power':{'text':back['power'],'ids':ids}}
    dest=folder/(card['id']+'.json')
    with TemporaryDirectory()as temp:
        temp=Path(temp);svg=temp/'source.svg';sel=temp/'selection.json'
        svg.write_bytes(ET.tostring(source));sel.write_text(json.dumps(selection))
        extract(str(svg),str(sel),str(dest))
    native=json.loads(dest.read_text())
    assert native['pur']['text']==str(back['pur'])
    assert [s['text']for s in native['stages']]==[f'{v:,}'for v in back['stages']]
    assert native['power']['text']==back['power']
    return dict(id=card['id'],number=card['number'],name=card['name'],**back,
                native_path=str(dest.relative_to(ROOT)),native_sha256=digest(dest))

def main():
    cards=json.loads((ROOT/'cards.json').read_text())
    folder=NATIVE/'backers';folder.mkdir(exist_ok=True)
    extract=runpy.run_path(str(NATIVE/'scripts/extract-components.py'))['main']
    backers=[make(card,folder,extract) for card in cards if 'backer' in card]
    assert [int(b['number']) for b in backers]==[10,24,34,35,38,46]
    (ROOT/'gt-backers.json').write_text(json.dumps({'schema_version':1,'set':'lost-episodes-saga','backers':backers},indent=2)+'\n')

if __name__=='__main__':main()
