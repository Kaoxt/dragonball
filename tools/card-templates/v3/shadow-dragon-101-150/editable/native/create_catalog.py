from pathlib import Path
import json,csv,sys
from build_catalog import read,write,ready_images,row,ROOT
cards=read(ROOT/'cards.json')
review=read(ROOT/'rules-review.json');entries=[];files=[]
for c in cards:
    urls,paths=ready_images(c);item=row(c,review);item.update(urls)
    if c['category']=='DRAGON BALL':
        item['dragonBallNumber']=c['dragon_ball_number']
    entries.append(item);files.extend(paths)
assert [int(v['number']) for v in entries]==list(range(101,151))
assert len(files)==100
assert sum('gtBacker' in r for r in entries)==5
for entry in files:
    entry['source']='public/'+entry['destination']
write(ROOT/'site/catalog-additions.json',entries);write(ROOT/'site/asset-files.json',files)
