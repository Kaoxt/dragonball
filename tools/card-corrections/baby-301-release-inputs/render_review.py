"""Rebuild reviewed card images from the source package and a matching site checkout."""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path
from PIL import Image, ImageChops
from lxml import etree as ET

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('checkout', type=Path)
parser.add_argument('--workers', type=int, default=2)
args = parser.parse_args()
repo = args.checkout.resolve()
package = Path(__file__).resolve().parent
output = repo/'tools/card-corrections/v3-baby-301-extras-reviewed'
for directory in ['native/art','native/masters','history']:
    (output/directory).mkdir(exist_ok=True, parents=True)
sys.path.insert(0, str(repo/'tools/card-templates/v3/baby-playable-extras/native'))
from native_helpers import get, wrap_rules, rules, save, X, S
from align_power_icon import align_power_icon

def read_json(filename):
    return json.loads((package/filename).read_text())

def digest(data):
    return hashlib.sha256(data).hexdigest()

def json_file(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')

def backup(path, before, after):
    name = digest(before)+('.webp' if path.endswith('.webp') else '.raw')
    copy = output/'history'/name
    copy.write_bytes(before)
    return {'path':path,'before_sha256':digest(before),'after_sha256':digest(after),
            'before_file':str(copy.relative_to(repo)),'before_encoding':'raw'}

cards = read_json('source.json')
updated_rules = read_json('rules.json')
catalog_path = 'public/cards/catalog.js'
old_catalog = (repo/catalog_path).read_bytes()
catalog = old_catalog.decode()
all_entries = json.loads(catalog[catalog.index('['):catalog.rindex(']')+1])
by_id = {card['id']: card for card in all_entries}
expected = read_json('baseline.json')
for code, info in cards.items():
    assert by_id[info['id']] == expected[code], 'Catalog revision differs for '+code

def build(item):
    code, info = item
    card = by_id[info['id']]
    source = repo/info['source']
    dest = output/'native/masters'/(card['id']+'.svg')
    svg = ET.parse(str(source)).getroot()
    regions = []
    art = None
    if info['hasArt']:
        art = output/'native/art'/(code+'.png')
        with Image.open(package/'art'/(code+'.png')) as im:
            assert abs(im.width/im.height - 2066/1412) < .01
        art.write_bytes((package/'art'/(code+'.png')).read_bytes())
        regions.append((14,146,1047,852))
    for el in svg.xpath('//*[local-name()="image"]'):
        key = '{'+X+'}href' if el.get('{'+X+'}href') else 'href'
        src = (source.parent/el.get(key)).resolve()
        if art and el.get('id') in ['card-illustration','stage-gap-illustration']:
            src = art
        assert src.exists(), src
        el.set(key, os.path.relpath(src,dest.parent))
    edits = {}
    if code in updated_rules:
        label = updated_rules[code]
        spec = {**info['spec'],'modern_rules':label}
        group = get(svg,'rules')
        group.set('aria-label',label)
        for el in list(group):
            group.remove(el)
        for scale in (1,.96,.92,.88,.84):
            spec['rules_text_scale'] = scale
            try:
                spec['rule_lines'] = wrap_rules(spec)
                break
            except AssertionError:
                continue
        else:
            raise ValueError('Rules exceed the panel for '+code)
        lines, icon_line = rules(group,spec,False)
        assert ' '.join(r['text'] for r in lines) == label
        if icon_line:
            probe = ET.Element('{'+S+'}svg',nsmap={None:S},width='1060',height='1484',viewBox='0 0 1060 1484')
            probe.append(deepcopy(group))
            align_power_icon(probe,'power-icon',f'rules-line-{icon_line}')
            icon=get(group,'power-icon')
            icon.getparent().replace(icon,deepcopy(get(probe,'power-icon')))
        desc = svg.find('{'+S+'}desc')
        if desc is not None:
            desc.text = spec.get('group',spec['set'])+'. '+spec['category'].title()+'. '+label
        edits = {'rules':label,'designOrigin':'Score GT printed rules adapted to Dragon Ball Online wording.'}
        if code=='P4':
            edits['printedCost']=4
        regions.append((16,972,1044,1350))
    save(svg,dest)
    images = []
    history = []
    for field,scale in [('image',1),('downloadImage',2)]:
        url = card[field]
        path = 'public'+url.split('?')[0]
        target = repo/path
        before = target.read_bytes()
        assert digest(before).startswith(url.split('?v=')[-1]), code
        env = {**os.environ,'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1'}
        render = subprocess.run(['inkscape',str(dest),'--export-type=png','--export-width='+str(1060*scale),'--export-filename=-'],capture_output=True,check=True,env=env)
        revised = Image.open(io.BytesIO(render.stdout)).convert('RGB')
        original = Image.open(io.BytesIO(before)).convert('RGB')
        assert original.size==revised.size==(1060*scale,1484*scale)
        result = original.copy()
        for rect in regions:
            box = tuple(v*scale for v in rect)
            result.paste(revised.crop(box),box[:2])
        delta = ImageChops.difference(original,result)
        bounds = delta.getbbox()
        assert bounds
        for rect in regions:
            delta.paste((0,0,0),tuple(v*scale for v in rect))
        assert delta.getbbox() is None
        result.save(target,'WEBP',lossless=True,exact=True,method=3)
        after = target.read_bytes()
        assert after[8:16]==b'WEBPVP8L'
        assert ImageChops.difference(result,Image.open(target).convert('RGB')).getbbox() is None
        h = backup(path,before,after)
        history.append(h)
        images.append({'field':field,'path':path,'before':url,'after':url.split('?')[0]+'?v='+digest(after)[:12],
                       'sha256':h['after_sha256'],'size':list(result.size),'protected_pixels_changed':0})
    print('Verified',code,flush=True)
    return {'code':code,'id':card['id'],'master':str(dest.relative_to(repo)),'art':str(art.relative_to(repo)) if art else None,
            'edits':edits,'images':images},history

with ThreadPoolExecutor(max_workers=args.workers) as pool:
    results = list(pool.map(build,cards.items()))
histories = []
changes = []
for change,h in results:
    changes.append(change)
    histories.extend(h)
    ident = change['id']
    pos = catalog.index('    "id": "'+ident+'"')
    start = catalog.rindex('\n  {\n',0,pos)+3
    entry,end = json.JSONDecoder().raw_decode(catalog,start)
    entry.update(change['edits'])
    for image in change['images']:
        entry[image['field']] = image['after']
    catalog = catalog[:start]+json.dumps(entry,ensure_ascii=False,indent=2).replace('\n','\n  ')+catalog[end:]
(repo/catalog_path).write_text(catalog)
histories.append(backup(catalog_path,old_catalog,catalog.encode()))
json_file(output/'integration-files.json',histories)
json_file(output/'release.json',changes)
