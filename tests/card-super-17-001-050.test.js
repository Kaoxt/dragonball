import test from 'node:test';
import assert from 'node:assert/strict';
import {readPrevious as readFileSync} from './helpers/pre-super-17-footer.js';
import {createHash} from 'node:crypto';
import {catalog, codeCardIds} from './helpers/pre-super-17-051-100.js';
import {catalog as previous, codeCardIds as previousIDs, beforeSuper17001050File} from './helpers/pre-super-17-001-050.js';
import {cardPath, catalogRoute, browserSets, cardInSet, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {setDirectoryHTML} from '../public/cards/set-directory.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
const gtBackers=createBackerSystem(catalog);
import {renderGTComposite, gtCompositeRequest} from '../src/gt-composite.js';
import {createDeck, addCard, selectBacker, exportDeck, deckSize, snapshot} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
const {powerChart} = await import('data:text/javascript;base64,' + readFileSync('public/personality-power.js').toString('base64'));
import {finishForImage} from '../public/card-surface.js';
const root='tools/card-templates/v3/super-17-001-050/', evidence='tools/card-corrections/v3-super-17-001-050/';
const json=p=>JSON.parse(readFileSync(p)), hash=b=>createHash('sha256').update(b).digest('hex');
const source=json(root+'editable/cards.json'), supplied=json(root+'finished/site/catalog-additions.json'), additions=json(evidence+'catalog-import.json'), release=json(evidence+'release.json');
const get=n=>additions.find(c=>c.number===String(n)), backs=additions.filter(c=>c.gtBacker);

test('50 new identities append without changing any existing card, deck code or promo collection',()=>{
 assert.equal(previous.length,2574);assert.equal(previousIDs.length,1792);assert.deepEqual(catalog,[...previous,...additions]);assert.deepEqual(codeCardIds,[...previousIDs,...additions.map(c=>c.id)]);
 assert.equal(new Set(catalog.map(c=>c.id)).size,2624);assert.equal(new Set(codeCardIds).size,1842);assert.equal(new Set(catalog.map(cardPath)).size,catalog.length);
 assert.deepEqual(additions.map(c=>c.number),Array.from({length:50},(_,i)=>String(i+1)));assert.deepEqual(additions,supplied);
 for(const row of json(evidence+'duplicate-check.json'))assert.deepEqual(row.publishedMatches,[]);
 assert.equal(catalog.filter(c=>c.set==='Baby Saga').length,371);assert.equal(catalog.filter(c=>cardInSet(c,PROMOTIONAL_SET)).length,473);
});

test('the first Super 17 release has a visible GT cover and working set and card links',()=>{
 const sets=browserSets(catalog),set=sets.find(s=>s.name==='Super 17 Saga');
 assert.equal(set.count,50);
 assert.equal(set.series,'Dragon Ball GT');
 assert.equal(set.directoryReady,true);
 assert.equal(set.path,'/cards/super-17-saga/');
 assert.equal(sets[sets.indexOf(set)-1].name,'Baby Saga');
 assert.equal(catalogRoute(set.path,catalog).set,'Super 17 Saga');
 assert.match(setDirectoryHTML(sets),/href="\/cards\/super-17-saga\/"/);
 assert.equal(hash(beforeSuper17001050File('public/cards/card-links.js')),release.cardLinksSha256);
 for(const c of additions){assert.equal(cardPath(c),'/cards/super-17-saga/'+c.number.padStart(3,'0'));assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);assert.equal(c.status,'Ready');assert.equal(cardInSet(c,PROMOTIONAL_SET),false);}
});

test('all 338 supplied archive members retain exact bytes and both complete manifests',()=>{
 const packages=json(evidence+'package-index.json');assert.deepEqual(packages.map(p=>p.members.length),[227,111]);assert.deepEqual(packages.map(p=>p.sha256),['0bcf6b47118bc32b4fb3d0e75604dba26082cfa7399fd072dd9dfccc432a8e0b','59b72f5de05bfba7afefdfe077fcdea14637e7eb0d95cc75aa28da69cf667617']);
 for(const [i,p] of packages.entries()){const members=new Map(p.members.map(m=>[m.name.split('/').slice(1).join('/'),m]));for(const m of members.values()){const b=readFileSync(m.retained);assert.equal(b.length,m.bytes,m.name);assert.equal(hash(b),m.sha256,m.name);}const manifest=json(root+(i===0?'editable':'finished')+'/manifest.json');assert.equal(manifest.files.length,p.members.length-1);for(const m of manifest.files){assert.equal(m.sha256,members.get(m.path).sha256);assert.equal(m.bytes,members.get(m.path).bytes);}}
});

test('51 outlined masters and 102 lossless exports preserve their native and decoded pixel checksums',()=>{
 const proof=json(evidence+'independent-verification.json');assert.equal(proof.nativeMasters,51);assert.equal(proof.nativeLinks,true);assert.equal(proof.exportCount,102);let count=0;
 for(const c of source){const a=json(root+'editable/audit/'+c.code+'.json'),svg=readFileSync(root+'editable/'+c.svg,'utf8');assert.equal(hash(Buffer.from(svg)),a.svg_sha256);assert.doesNotMatch(svg,/<text(?:\s|>)/);
  for(const [kind,size]of [['image',[1060,1484]],['download',[2120,2968]]]){const p='public/assets/cards/'+(kind==='download'?'downloads/':'')+c[kind].split('/').at(-1),b=readFileSync(p),expected=a.exports[kind],record=proof.records.find(x=>x.code===c.code&&x.kind===kind);assert.equal(hash(b),expected.sha256);assert.equal(record.sha256,expected.sha256);assert.equal(record.decodedRGB,expected.decoded_rgb_sha256);assert.equal(b.length,expected.bytes);assert.equal(b.toString('ascii',8,16),'WEBPVP8L');const bits=b.readUInt32LE(21);assert.deepEqual([(bits&16383)+1,((bits>>>14)&16383)+1],size);count++;}
 }assert.equal(count,102);
 for(const asset of json(root+'finished/site/asset-files.json'))assert.equal(hash(readFileSync('public/'+asset.destination)),asset.sha256);
});

test('Android 17 retains two published artworks but one canonical identity and permanent deck ID',()=>{
 const variants=json('public/cards/super-17-001-050-artwork-variants.json');assert.equal(variants.set,'Super 17 Saga');assert.equal(catalogRoute('/cards/super-17-001-050-artwork-variants.json',catalog),null);assert.equal(variants.cards.length,1);const c=variants.cards[0];assert.equal(c.id,get(1).id);assert.equal(c.number,'1');assert.deepEqual(c.portraits.map(p=>p.label),['Tan coat','Black shirt']);assert.deepEqual(c.portraits.map(p=>p.primary),[true,false]);assert.equal(get(1).image,c.portraits[0].image);assert.equal(get(1).downloadImage,c.portraits[0].downloadImage);
 assert.equal(catalog.filter(x=>x.set==='Super 17 Saga'&&x.number==='1').length,1);assert.equal(codeCardIds.filter(id=>id===c.id).length,1);assert.ok(!catalog.some(x=>x.id==='super-17-001-android-17-black-shirt'));
 const [a,b]=source.filter(x=>x.number==='1');for(const key of ['number','canonical_id','name','category','level','pur','stages','modern_rules','printed_cost'])assert.deepEqual(a[key],b[key],key);
 for(const p of c.portraits)for(const field of ['image','downloadImage']){const [path,v]=p[field].split('?v=');assert.equal(hash(readFileSync('public'+path)).slice(0,12),v);}
});

test('supplied rules, provenance, costs and Endurance stay exact including the three CRD clarifications',()=>{
 for(const c of additions){const s=source.find(s=>s.id===c.id),a=json(root+'editable/audit/'+s.code+'.json');assert.equal(c.rules,s.modern_rules);assert.equal(a.rules.map(r=>r.text).join(' '),c.rules);assert.equal(c.endurance,s.endurance);assert.equal(c.printedCost,s.printed_cost);assert.equal(c.source,s.reference_page);assert.equal(c.sourceScan,s.reference);assert.equal(c.rarity,'Common');assert.equal(c.rarityStars,1);assert.equal(finishForImage(c.image),null);}
 assert.match(get(31).rules,/Banish after use\.$/);assert.match(get(50).rules,/During one of your Attack Phases this Combat, you may Ascend as if it were your Power Up Step/);assert.match(get(50).rules,/When you do, capture a Dragon Ball/);assert.match(get(25).crdReview.card_specific_clarifications.join(' '),/100/);assert.equal(get(25).attackPanel.stages.value,10);
});

test('six fixed Level-1 Personalities preserve all 102 printed stage positions and PUR values',()=>{
 const personalities=additions.filter(c=>c.level);assert.deepEqual(personalities.map(c=>c.number),['1','2','3','20','24','33']);assert.deepEqual(personalities.map(c=>c.pur),[3,4,2,4,4,4]);
 for(const c of personalities){const s=source.find(s=>s.id===c.id),svg=readFileSync(root+'editable/'+s.svg,'utf8'),tags=[...svg.matchAll(/<[^>]+id="power-stage-value-\d+"[^>]*>/g)].map(m=>m[0]);assert.equal(c.level,1);assert.equal(tags.length,17);assert.deepEqual(c.powerStages,s.stages);assert.deepEqual(c.powerLevels,[...s.stages].reverse());assert.equal(c.powerStages.at(-1),0);assert.deepEqual(powerChart(snapshot(c)),c.powerLevels);tags.forEach((tag,i)=>assert.ok(tag.includes('aria-label="'+c.powerStages[i].toLocaleString('en-US')+'"')));assert.equal(gtBackers.isHiTech(c),false);}
});

test('every new card retains its canonical identity through a saved deck code',async()=>{
 for(const c of additions){const d=createDeck();d.tokui=c.style==='Freestyle'?'':c.style;addCard(d,c);assert.equal(deckSize(d),1);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.deepEqual(saved.personalities,d.personalities);assert.deepEqual(saved.cards,d.cards);assert.equal(saved.backer,null);}
});

test('all four Styled Backers retain reviewed native components and separate their original Endurance',()=>{
 const supplied=json(root+'editable/gt-backers.json').backers;assert.deepEqual(backs.map(c=>c.number),['7','14','17','18']);assert.deepEqual(backs.map(c=>c.gtBacker.style),['Black','Black','Blue','Blue']);
 for(const c of backs){const s=supplied.find(x=>x.id===c.id),b=c.gtBacker,n=json(root+'editable/'+s.native_path);assert.equal(hash(readFileSync(root+'editable/'+s.native_path)),s.native_sha256);assert.deepEqual(b.native,n);assert.deepEqual(b.characters,[]);assert.equal(b.style,s.style_restriction);assert.equal(b.pur,s.pur);assert.deepEqual(b.stages,s.stages);assert.equal(b.originalEndurance,c.endurance);assert.equal(b.power.rules,s.power);assert.doesNotMatch(b.power.rules,/Endurance [012]\./);assert.equal(n.power.text,b.power.rules);assert.equal(n.pur.text,String(b.pur));assert.deepEqual(n.stages.map(x=>x.text),b.stages.map(v=>v.toLocaleString('en-US')));assert.equal(b.verified,true);}
});

test('all 108 compatible Backer combinations preserve fixed fields, positional stages and printed zero',()=>{
 const hi=catalog.filter(c=>c.gtHiTech);assert.equal(hi.length,27);let count=0;
 for(const b of backs)for(const c of hi){const resolved=gtBackers.resolve(c,b,b.gtBacker.style);assert.deepEqual(resolved.stages,c.gtHiTech.stages.map((v,i)=>c.gtHiTech.inherit.stages.includes(i)?b.gtBacker.stages[i]:v));assert.equal(resolved.stages.at(-1),0);assert.equal(resolved.pur,c.gtHiTech.inherit.pur?b.gtBacker.pur:c.pur);assert.deepEqual(resolved.power,c.gtHiTech.inherit.power?b.gtBacker.power:c.gtHiTech.power);for(const download of [false,true])assert.doesNotThrow(()=>renderGTComposite(resolved,'data:image/webp;base64,AAAA',download));for(const tokui of ['','Black','Blue','Orange','Red','Saiyan','Namekian','Freestyle'].filter(t=>t!==b.gtBacker.style))assert.throws(()=>gtBackers.resolve(c,b,tokui),/matches/);count++;}assert.equal(count,108);
});

test('new Backers survive five-level deck codes and Arena with inherited power on Level 5',async()=>{
 const mp=['baby-290-goku','baby-291-goku-energized','baby-292-goku-earth-s-protector','baby-206-goku-golden-oozaru','baby-ht1-goku-the-victorious'].map(id=>catalog.find(c=>c.id===id));
 for(const b of backs){const d=createDeck();d.tokui=b.gtBacker.style;mp.forEach(c=>addCard(d,c));addCard(d,b);const size=deckSize(d);selectBacker(d,b,gtBackers);assert.equal(deckSize(d),size);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.equal(saved.backer.id,b.id);const arena=parseDeck(exportDeck(saved), {backers: gtBackers});for(const [i,c]of mp.entries()){if(!c.gtHiTech)continue;const resolved=gtBackers.resolve(c,b,d.tokui);assert.deepEqual(arena.personalities[i].powerLevels,resolved.powerLevels);assert.equal(arena.personalities[i].pur,resolved.pur);assert.equal(arena.personalities[i].rules,resolved.power.rules);}assert.equal(arena.personalities[4].rules,b.gtBacker.power.rules);}
});

test('the Backer endpoint retains display/download bases and rejects the wrong style',async()=>{
 const c=catalog.find(c=>c.id==='baby-ht1-goku-the-victorious');let requested;const opts={loadAsset:async req=>{requested=new URL(req.url).pathname;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/webp'}});}};
 for(const b of backs)for(const download of [false,true]){const path=gtBackers.imageURL(c,b,b.gtBacker.style,download),response=await gtCompositeRequest(new Request('https://dragonballocg.com'+path),opts);assert.equal(response.status,200);assert.equal(requested,(download?c.downloadImage:c.image).split('?')[0]);assert.match(await response.text(),download?/width="2120" height="2968"/:/width="1060" height="1484"/);const bad=await gtCompositeRequest(new Request('https://dragonballocg.com'+path.replace('tokui='+b.gtBacker.style,'tokui=Saiyan')),opts);assert.equal(bad.status,400);}
});

test('all prior fixed Personality charts remain unchanged',async()=>{
 const old=await import('data:text/javascript;base64,'+beforeSuper17001050File('public/personality-power.js').toString('base64'));for(const c of previous)assert.deepEqual(powerChart(c),old.powerChart(c),c.id);
});

test('all 53 source/catalog/native text inputs pass terminology review without exceptions',()=>{
 const review=json(evidence+'terminology.json');assert.equal(review.checked_files,53);assert.deepEqual(review.findings,[]);
});
