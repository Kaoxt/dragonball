"""Reflow only the transferable #83 power; retain 49-unit type and 59-unit pitch."""
import json, sys, runpy, hashlib
from pathlib import Path
from lxml import etree as ET
ROOT=Path(__file__).resolve().parents[3]
SOURCE=ROOT/'tools/card-templates/v3/super-17-051-100/editable'
OUT=Path(__file__).resolve().parent
sys.path.insert(0,str(SOURCE/'native'))
from native_helpers import rules,S,get,parse
from copy import deepcopy
from align_power_icon import align_power_icon
c=next(c for c in json.loads((SOURCE/'cards.json').read_text())if c['number']=='83')
lines=['@ICON@ Physical attack. DAMAGE: AT +4 stages. For',
       'the rest of Combat, when your opponent uses a',
       'card with Remain, that card loses its Remain and',
       'the next Combat card you use this Combat gains',
       'that Remain.']
effect={**c,'modern_rules':c['backer']['power'],'icon_prefix':'','rules_text_scale':1,'rules_max_width':890,'rule_lines':lines}
svg=ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484')
report,iconline=rules(svg,effect,False)
align_power_icon(svg,'power-icon',f'rules-line-{iconline}')
full=parse(SOURCE/c['svg'])
svg.append(deepcopy(get(full,'concept-pur-number')))
for row in get(full,'gt-backer-stages'):
 cloned=deepcopy(row)
 for child in list(cloned):
  if not child.get('id','').startswith('backer-stage-value-'):cloned.remove(child)
 svg.append(cloned)
(OUT/'backer-083-power.svg').write_bytes(ET.tostring(svg,encoding='utf-8',xml_declaration=True))
selection={'power':{'text':c['backer']['power'],'ids':[f'rules-line-{i+1}'for i in range(5)]+['power-icon']}}
selection['pur']={'text':str(c['backer']['pur']),'ids':['concept-pur-number']}
selection['stages']=[{'text':f'{value:,}','ids':[f'backer-stage-value-{i}']}for i,value in enumerate(c['backer']['stages'])]
(OUT/'backer-083-selection.json').write_text(json.dumps(selection,indent=2)+'\n')
extract=runpy.run_path(str(SOURCE/'native/scripts/extract-components.py'))['main']
extract(str(OUT/'backer-083-power.svg'),str(OUT/'backer-083-selection.json'),str(OUT/'backer-083-power.json'))
power=json.loads((OUT/'backer-083-power.json').read_text())['power']
assert power['bounds'][2]<=903 and power['bounds'][3]<=279
(OUT/'backer-083-reflow.json').write_text(json.dumps(dict(card=c['id'],reason='Supplied five-line power is 281.913 native units high; inherited power slots are 279. Reflow the final descender-bearing word to line four.',fontSize=49,linePitch=59,scale=1,rules=c['backer']['power'],lines=report,bounds=power['bounds'],originalNativeSha256=hashlib.sha256((SOURCE/'native/backers'/f"{c['id']}.json").read_bytes()).hexdigest(),componentSha256=hashlib.sha256((OUT/'backer-083-power.json').read_bytes()).hexdigest()),indent=2)+'\n')
print(power['bounds'])
