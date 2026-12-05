"""Validate and package the completed Baby Saga batch without duplicating PNG exports."""
from pathlib import Path
from lxml import etree as E
from PIL import Image,ImageChops,ImageDraw,ImageFont
import json,hashlib,zipfile,html,re,shutil
ROOT=Path(__file__).resolve().parent.parent
NS={'s':'http://www.w3.org/2000/svg'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
cards=json.loads((ROOT/'new-cards.json').read_text())
assert len(cards)==50 and [c['number'] for c in cards]==list(range(1,51))
used=set();details=[]
for c in cards:
 n=c['number'];svg=ROOT/'native/masters'/(c['id']+'.svg');r=E.parse(str(svg));audit=json.loads((ROOT/'audit'/f'{n:03d}.json').read_text())
 assert r.xpath('//*[@id="card-title"]')[0].get('aria-label')==c['name']
 assert r.xpath('//*[@id="footer-brand"]')[0].get('aria-label')=='DRAGON BALL GT'
 assert r.xpath('//*[@id="card-number"]')[0].get('aria-label')==str(n)
 assert r.xpath('//*[@id="card-category"]')[0].get('aria-label')==c['category']
 assert int(r.xpath('//*[@id="footer-rarity"]')[0].get('data-star-count'))==c['rarity_stars']
 assert not r.xpath('//*[local-name()="text"]')
 labels=[e.get('aria-label')for e in r.xpath('//*[starts-with(@id,"rules-line-")]')]
 assert ' '.join(labels)==c['modern_rules'],(n,'stale rules')
 if c.get('backer'):
  stages=[int(e.get('data-stage-value'))for e in r.xpath('//*[starts-with(@id,"backer-stage-") and @data-stage-value]')]
  assert stages==c['backer']['stages'],(n,'positional stages')
  assert r.xpath('//*[@id="concept-pur-number"]')[0].get('aria-label')==str(c['backer']['pur'])
  assert r.xpath('//*[@id="tokui-waza-symbol"]')[0].get('transform').startswith('translate(860 0)')
 if c['category']=='DRAGON BALL':
  stars=r.xpath('//*[@id="dragon-ball-emblem-stars"]/*');assert len(stars)==c['dragon_ball_number'] and all(s.get('fill')=='#080708'for s in stars)
 for image in r.xpath('//*[local-name()="image"]'):
  ref=image.get('{http://www.w3.org/1999/xlink}href')or image.get('href')
  assert ref and not ref.startswith(('data:','http:','https:','/')),(n,ref[:100])
  asset=(svg.parent/ref).resolve();assert asset.is_file(),asset;used.add(asset)
 p=ROOT/'png'/(c['id']+'.png');d=ROOT/'downloads'/(c['id']+'.webp');s=ROOT/'display'/(c['id']+'.webp')
 with Image.open(p)as a,Image.open(d)as b,Image.open(s)as v:
  assert a.size==b.size==(2120,2968)and v.size==(1060,1484)
  assert ImageChops.difference(a.convert('RGB'),b.convert('RGB')).getbbox() is None,(n,'lossless pixels')
 assert audit['source_svg_sha256']==sha(svg)
 assert all(ex['sha256']==sha(ROOT/ex['path'])for ex in audit['exports'])
 details.append({'number':n,'name':c['name'],'rule_line_count':len(labels),'backer':bool(c.get('backer')),'lossless':True})
logo=ROOT/'native/assets/Baby-Saga-Set-Emblem.png'
assert sha(logo)=='ed28af5bcdf4edb4ce44d4d18b6850ba9ab728684b6bfacdd488e8a222c2b342'
manifest=json.loads((ROOT/'artwork-generation.json').read_text())
for item in manifest:
 name='Ultimate-Shenron-Full-Art.png'if item['number']=='shenron'else f'art-{item["number"]:03d}.png'
 item['asset']='native/assets/'+name;item.pop('path',None);item['sha256']=sha(ROOT/item['asset']);item['native_size']=list(Image.open(ROOT/item['asset']).size)
(ROOT/'artwork-generation.json').write_text(json.dumps(manifest,indent=2)+'\n')
catalog=[{k:c[k]for k in ['id','number','name','set','game','category','style','endurance','rarity','rarity_stars','modern_rules','printed_cost','source_url','source_scan_url']}|{'image':'display/'+c['id']+'.webp','download':'downloads/'+c['id']+'.webp','svg':'native/masters/'+c['id']+'.svg',**({'backer':c['backer']}if c.get('backer')else{}),**({'dragon_ball_family':'Black Star','dragon_ball_number':c['dragon_ball_number']}if c.get('dragon_ball_number')else{})}for c in cards]
(ROOT/'catalog.json').write_text(json.dumps(catalog,indent=2)+'\n')
report={'cards':50,'missing_cards':[],'gt_footer_verified':50,'approved_logo_bytes_preserved':True,'native_outlined_text':50,'lossless_downloads_verified':50,'backers':7,'hi_tech_personalities_in_this_batch':0,'website_publication':'not_requested_not_deployed','details':details}
report['visually_reviewed_cards']=sum(json.loads((ROOT/'audit'/f'{c["number"]:03d}.json').read_text()).get('review_status')=='complete' for c in cards)
(ROOT/'validation.json').write_text(json.dumps(report,indent=2)+'\n')
# Side-by-side viewing in the package uses the original source and the new card.
items=[]
for c in cards:
 n=c['number'];items.append(f'<article data-name="{html.escape(c["name"].lower())}" data-number="{n}"><h2>{n:03d} · {html.escape(c["name"])}</h2><div class="pair"><a href="originals/{n:03d}.png"><img loading="lazy" src="originals/{n:03d}.png" alt="Original source"></a><a href="downloads/{c["id"]}.webp"><img loading="lazy" src="display/{c["id"]}.webp" alt="New GT card"></a></div><p>{html.escape(c["modern_rules"])}</p></article>')
gallery='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baby Saga · Cards 001–050</title><style>*{box-sizing:border-box}body{margin:0;background:#11151a;color:#e8edf3;font:16px system-ui,sans-serif}header{padding:28px;background:#1e2938}h1{margin:0 0 12px;font-size:28px}header p{max-width:820px;line-height:1.6}input{padding:13px;width:min(100%,500px);font:inherit;border:1px solid #718299;background:#11151a;color:white;border-radius:8px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:22px;padding:22px}article{padding:16px;border:1px solid #394659;background:#1a222e;border-radius:12px}h2{font-size:18px;margin:0 0 14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pair img{width:100%;height:auto;display:block}.pair a{align-self:start}article p{font-size:14px;line-height:1.6;color:#c8d4e3}[hidden]{display:none!important}</style><header><h1>Baby Saga · Cards 001–050</h1><p>Original scan on the left, v3 GT card on the right. Tap a new card for its full-resolution lossless download. Seven backers retain their six positional stages and PUR for future Hi-Tech compositions.</p><input id="filter" placeholder="Search by name or card number" aria-label="Search cards"></header><main>'''+''.join(items)+'''</main><script>document.querySelector('#filter').addEventListener('input',e=>{let q=e.target.value.trim().toLowerCase();document.querySelectorAll('article').forEach(a=>a.hidden=!(a.dataset.name.includes(q)||a.dataset.number===q||a.dataset.number.padStart(3,'0')===q))})</script></html>'''
(ROOT/'Preview.html').write_text(gallery)
# Produce clear four-card sheets for visual review. These are contact sheets, not artwork edits.
for first in range(1,51,4):
 page=Image.new('RGB',(1300,1850),'#121820');draw=ImageDraw.Draw(page)
 for j,c in enumerate(cards[first-1:first+3]):
  im=Image.open(ROOT/'display'/(c['id']+'.webp')).convert('RGB');im.thumbnail((630,882));x=20+(j%2)*650;y=20+(j//2)*925;page.paste(im,(x,y));draw.text((x,y+889),f'{c["number"]:03d}  {c["name"]}',fill='white')
 page.save(ROOT/'review'/f'cards-{first:03d}-{min(first+3,50):03d}.jpg',quality=94)
# Overall contact sheet for navigation, not text inspection.
sheet=Image.new('RGB',(2700,7560),'#121820')
for i,c in enumerate(cards):
 im=Image.open(ROOT/'display'/(c['id']+'.webp'));im.thumbnail((520,728));x=(i%5)*540+10;y=(i//5)*756+10;sheet.paste(im,(x,y))
sheet.save(ROOT/'Baby-Saga-001-050-Overview.jpg',quality=92)
(ROOT/'used-assets.json').write_text(json.dumps(sorted(str(p.relative_to(ROOT))for p in used),indent=2))
print(json.dumps(report|{'details':'50 verified cards; see validation.json'},indent=2))
