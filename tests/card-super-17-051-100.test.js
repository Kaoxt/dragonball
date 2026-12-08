import test from 'node:test';
import assert from 'node:assert/strict';
import {readPrevious as readFileSync} from './helpers/pre-super-17-footer.js';
import {createHash} from 'node:crypto';
import {catalog, codeCardIds} from './helpers/pre-super-17-footer.js';
import {catalog as previous, codeCardIds as previousIDs, beforeSuper17051100File} from './helpers/pre-super-17-051-100.js';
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
const root='tools/card-templates/v3/super-17-051-100/', evidence='tools/card-corrections/v3-super-17-051-100/';
const json=p=>JSON.parse(readFileSync(p)), hash=b=>createHash('sha256').update(b).digest('hex');
const source=json(root+'editable/cards.json'), supplied=json(root+'finished/site/catalog-additions.json'), additions=json(evidence+'catalog-import.json'), release=json(evidence+'release.json');
const get=n=>additions.find(c=>c.number===String(n)), backs=additions.filter(c=>c.gtBacker);

test('50 new identities append without changing any existing card, deck code or promo collection',()=>{
 assert.equal(previous.length,2624);assert.equal(previousIDs.length,1842);assert.deepEqual(catalog,[...previous,...additions]);assert.deepEqual(codeCardIds,[...previousIDs,...additions.map(c=>c.id)]);
 assert.equal(new Set(catalog.map(c=>c.id)).size,2674);assert.equal(new Set(codeCardIds).size,1892);assert.equal(new Set(catalog.map(cardPath)).size,catalog.length);
 assert.deepEqual(additions.map(c=>c.number),Array.from({length:50},(_,i)=>String(i+51)));const original=structuredClone(additions);original.find(c=>c.number==='83').gtBacker=supplied.find(c=>c.number==='83').gtBacker;assert.deepEqual(original,supplied);
 for(const row of json(evidence+'duplicate-check.json'))assert.deepEqual(row.publishedMatches,[]);
 assert.equal(catalog.filter(c=>c.set==='Baby Saga').length,371);assert.equal(catalog.filter(c=>cardInSet(c,PROMOTIONAL_SET)).length,473);
});

test('the second Super 17 release has a visible GT cover and working set and card links',()=>{
 const sets=browserSets(catalog),set=sets.find(s=>s.name==='Super 17 Saga');
 assert.equal(set.count,100);
 assert.equal(set.series,'Dragon Ball GT');
 assert.equal(set.directoryReady,true);
 assert.equal(set.path,'/cards/super-17-saga/');
 assert.equal(sets[sets.indexOf(set)-1].name,'Baby Saga');
 assert.equal(catalogRoute(set.path,catalog).set,'Super 17 Saga');
 assert.match(setDirectoryHTML(sets),/href="\/cards\/super-17-saga\/"/);
 assert.equal(hash(beforeSuper17051100File('public/cards/card-links.js')),release.cardLinksSha256);
 for(const c of additions){assert.equal(cardPath(c),'/cards/super-17-saga/'+c.number.padStart(3,'0'));assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);assert.equal(c.status,'Ready');assert.equal(cardInSet(c,PROMOTIONAL_SET),false);}
});

test('all 345 supplied archive members retain exact bytes and both complete manifests',()=>{
 const packages=json(evidence+'package-index.json');assert.deepEqual(packages.map(p=>p.members.length),[232,113]);assert.deepEqual(packages.map(p=>p.sha256),['0c4c020d2c2441da0fa06d564163056bb86b083a5bbeeadbecbfee5315d360a1','a83a025095afc59168732c1905345c5be68af9f8de592c5513f8d24aca903beb']);
 for(const [i,p] of packages.entries()){const members=new Map(p.members.map(m=>[m.name.split('/').slice(1).join('/'),m]));for(const m of members.values()){const b=readFileSync(m.retained);assert.equal(b.length,m.bytes,m.name);assert.equal(hash(b),m.sha256,m.name);}const manifest=json(root+(i===0?'editable':'finished')+'/manifest.json');assert.equal(manifest.files.length,p.members.length-1);for(const m of manifest.files){assert.equal(m.sha256,members.get(m.path).sha256);assert.equal(m.bytes,members.get(m.path).bytes);}}
});

test('52 outlined masters and 104 lossless exports preserve their native and decoded pixel checksums',()=>{
 const proof=json(evidence+'independent-verification.json');assert.equal(proof.nativeMasters,52);assert.equal(proof.nativeLinks,true);assert.equal(proof.exportCount,104);let count=0;
 for(const c of source){const a=json(root+'editable/audit/'+c.code+'.json'),svg=readFileSync(root+'editable/'+c.svg,'utf8');assert.equal(hash(Buffer.from(svg)),a.svg_sha256);assert.doesNotMatch(svg,/<text(?:\s|>)/);
  for(const [kind,size]of [['image',[1060,1484]],['download',[2120,2968]]]){const p='public/assets/cards/'+(kind==='download'?'downloads/':'')+c[kind].split('/').at(-1),b=readFileSync(p),expected=a.exports[kind],record=proof.records.find(x=>x.code===c.code&&x.kind===kind);assert.equal(hash(b),expected.sha256);assert.equal(record.sha256,expected.sha256);assert.equal(record.decodedRGB,expected.decoded_rgb_sha256);assert.equal(b.length,expected.bytes);assert.equal(b.toString('ascii',8,16),'WEBPVP8L');const bits=b.readUInt32LE(21);assert.deepEqual([(bits&16383)+1,((bits>>>14)&16383)+1],size);count++;}
 }assert.equal(count,104);
 for(const asset of json(root+'finished/site/asset-files.json'))assert.equal(hash(readFileSync('public/'+asset.destination)),asset.sha256);
});

test('Android 17 numbers 54 and 55 each retain two artworks and one permanent identity',()=>{
 const variants=json('public/cards/super-17-051-100-artwork-variants.json');assert.equal(variants.cards.length,2);assert.equal(catalogRoute('/cards/super-17-051-100-artwork-variants.json',catalog),null);
 for(const c of variants.cards){assert.ok(['54','55'].includes(c.number));assert.equal(c.id,get(c.number).id);assert.deepEqual(c.portraits.map(p=>p.label),['Tan coat','Black shirt']);assert.deepEqual(c.portraits.map(p=>p.primary),[true,false]);assert.equal(get(c.number).image,c.portraits[0].image);assert.equal(catalog.filter(x=>x.set==='Super 17 Saga'&&x.number===c.number).length,1);assert.equal(codeCardIds.filter(id=>id===c.id).length,1);
 const [a,b]=source.filter(x=>x.number===c.number);for(const key of ['number','canonical_id','name','category','level','pur','stages','modern_rules','printed_cost'])assert.deepEqual(a[key],b[key],key);
 for(const portrait of c.portraits)for(const field of ['image','downloadImage']){const [path,v]=portrait[field].split('?v=');assert.equal(hash(readFileSync('public'+path)).slice(0,12),v);}}
});

test('supplied rules, provenance, costs and Endurance stay exact including the three CRD clarifications',()=>{
 for(const c of additions){const s=source.find(s=>s.id===c.id),a=json(root+'editable/audit/'+s.code+'.json');assert.equal(c.rules,s.modern_rules);assert.equal(a.rules.map(r=>r.text).join(' '),c.rules);assert.equal(c.endurance,s.endurance);assert.equal(c.printedCost,s.printed_cost);assert.equal(c.source,s.reference_page);assert.equal(c.sourceScan,s.reference);assert.equal(c.rarity,Number(c.number)<=52?'Common':'Uncommon');assert.equal(c.rarityStars,Number(c.number)<=52?1:3);assert.equal(finishForImage(c.image),null);}
 assert.equal(get(93).gtBacker.power.rules,'When you Ascend, you may banish 4 fewer cards from your discard pile.');assert.match(get(95).rules,/banish 7 cards from your discard pile/);assert.match(get(95).rules,/Using Endurance against an energy attack does not banish the card/);
 for(const n of [95,96,97])assert.match(get(n).rules,/Super Android 17 is a separate Personality from Android 17/);
 assert.equal(get(100).rules,'Stops an energy attack. For the rest of Combat, your opponent’s energy attacks cost +3 stages.');
});

test('27 fixed Personalities preserve every printed stage position, level and PUR',()=>{
 const personalities=additions.filter(c=>c.level);assert.equal(personalities.length,27);
 for(const c of personalities){const s=source.find(s=>s.id===c.id),svg=readFileSync(root+'editable/'+s.svg,'utf8'),tags=[...svg.matchAll(/<[^>]+id="power-stage-value-\d+"[^>]*>/g)].map(m=>m[0]);assert.equal(c.level,s.level);assert.equal(c.pur,s.pur);assert.equal(tags.length,17);assert.deepEqual(c.powerStages,s.stages);assert.deepEqual(c.powerLevels,[...s.stages].reverse());assert.equal(c.powerStages.at(-1),0);assert.deepEqual(powerChart(snapshot(c)),c.powerLevels);tags.forEach((tag,i)=>assert.ok(tag.includes('aria-label="'+c.powerStages[i].toLocaleString('en-US')+'"')));assert.equal(gtBackers.isHiTech(c),false);}
});

test('every new card retains its canonical identity through a saved deck code',async()=>{
 for(const c of additions){const d=createDeck();d.tokui=c.style==='Freestyle'?'':c.style;addCard(d,c);assert.equal(deckSize(d),1);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.deepEqual(saved.personalities,d.personalities);assert.deepEqual(saved.cards,d.cards);assert.equal(saved.backer,null);}
});

test('all seven Styled and Named Backers retain reviewed native components and separate their original Endurance',()=>{
 const supplied=json(root+'editable/gt-backers.json').backers;assert.deepEqual(backs.map(c=>c.number),['60','83','85','92','93','98','99']);assert.deepEqual(backs.map(c=>c.gtBacker.style),['Black','Orange','Orange','Red','Saiyan','','']);
 for(const c of backs){const s=supplied.find(x=>x.id===c.id),b=c.gtBacker,n=json(root+'editable/'+s.native_path);assert.equal(hash(readFileSync(root+'editable/'+s.native_path)),s.native_sha256);assert.deepEqual(b.native,c.number==='83'?json(evidence+'backer-083-power.json'):n);assert.deepEqual(b.native.pur,n.pur);assert.deepEqual(b.native.stages,n.stages);assert.deepEqual(b.characters,Number(c.number)>=98?['Super Android 17']:[]);assert.equal(b.style,s.style_restriction);assert.equal(b.pur,s.pur);assert.deepEqual(b.stages,s.stages);assert.equal(b.originalEndurance,c.endurance);assert.equal(b.power.rules,s.power);assert.doesNotMatch(b.power.rules,/Endurance [012]\./);assert.equal(n.power.text,b.power.rules);assert.equal(n.pur.text,String(b.pur));assert.deepEqual(n.stages.map(x=>x.text),b.stages.map(v=>v.toLocaleString('en-US')));assert.equal(b.verified,true);}
});

test('all 135 compatible Backer combinations preserve fixed fields, positional stages and printed zero',()=>{
 const hi=catalog.filter(c=>c.gtHiTech);assert.equal(hi.length,27);let count=0;
 for(const b of backs.filter(b=>b.gtBacker.style))for(const c of hi){const resolved=gtBackers.resolve(c,b,b.gtBacker.style);assert.deepEqual(resolved.stages,c.gtHiTech.stages.map((v,i)=>c.gtHiTech.inherit.stages.includes(i)?b.gtBacker.stages[i]:v));assert.equal(resolved.stages.at(-1),0);assert.equal(resolved.pur,c.gtHiTech.inherit.pur?b.gtBacker.pur:c.pur);assert.deepEqual(resolved.power,c.gtHiTech.inherit.power?b.gtBacker.power:c.gtHiTech.power);for(const download of [false,true])assert.doesNotThrow(()=>renderGTComposite(resolved,'data:image/webp;base64,AAAA',download));for(const tokui of ['','Black','Blue','Orange','Red','Saiyan','Namekian','Freestyle'].filter(t=>t!==b.gtBacker.style))assert.throws(()=>gtBackers.resolve(c,b,tokui),/matches/);count++;}assert.equal(count,135);
});

test('new Backers survive five-level deck codes and Arena with inherited power on Level 5',async()=>{
 const mp=['baby-290-goku','baby-291-goku-energized','baby-292-goku-earth-s-protector','baby-206-goku-golden-oozaru','baby-ht1-goku-the-victorious'].map(id=>catalog.find(c=>c.id===id));
 for(const b of backs.filter(b=>b.gtBacker.style)){const d=createDeck();d.tokui=b.gtBacker.style;mp.forEach(c=>addCard(d,c));addCard(d,b);const size=deckSize(d);selectBacker(d,b,gtBackers);assert.equal(deckSize(d),size);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.equal(saved.backer.id,b.id);const arena=parseDeck(exportDeck(saved), {backers: gtBackers});for(const [i,c]of mp.entries()){if(!c.gtHiTech)continue;const resolved=gtBackers.resolve(c,b,d.tokui);assert.deepEqual(arena.personalities[i].powerLevels,resolved.powerLevels);assert.equal(arena.personalities[i].pur,resolved.pur);assert.equal(arena.personalities[i].rules,resolved.power.rules);}assert.equal(arena.personalities[4].rules,b.gtBacker.power.rules);}
});

test('the Backer endpoint retains display/download bases and rejects the wrong style',async()=>{
 const c=catalog.find(c=>c.id==='baby-ht1-goku-the-victorious');let requested;const opts={loadAsset:async req=>{requested=new URL(req.url).pathname;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/webp'}});}};
 for(const b of backs.filter(b=>b.gtBacker.style))for(const download of [false,true]){const path=gtBackers.imageURL(c,b,b.gtBacker.style,download),response=await gtCompositeRequest(new Request('https://dragonballocg.com'+path),opts);assert.equal(response.status,200);assert.equal(requested,(download?c.downloadImage:c.image).split('?')[0]);assert.match(await response.text(),download?/width="2120" height="2968"/:/width="1060" height="1484"/);const bad=await gtCompositeRequest(new Request('https://dragonballocg.com'+path.replace('tokui='+b.gtBacker.style,'tokui=Namekian')),opts);assert.equal(bad.status,400);}
});

test('all prior fixed Personality charts remain unchanged',async()=>{
 const old=await import('data:text/javascript;base64,'+beforeSuper17051100File('public/personality-power.js').toString('base64'));for(const c of previous)assert.deepEqual(powerChart(c),old.powerChart(c),c.id);
});

test('the only terminology flag is reviewed against the original GT Combat-family wording',()=>{
 const review=json(evidence+'terminology.json');assert.equal(review.checked_files,54);assert.equal(review.findings.length,6);for(const finding of review.findings)assert.match(finding.review,/Resolve Combat card reference/);
 const resolved=json('docs/card-type-audit-2026-10-25.json').reviewed_references.find(c=>c.id===get(83).id);assert.equal(resolved.rules,get(83).rules);assert.equal(resolved.status,'resolved-broad-combat-family');assert.ok(readFileSync(resolved.source_scan).length>1000);
});

test('Named Backers apply only to the existing Super Android 17 Hi-Tech, in any style',async()=>{
 const hi=catalog.find(c=>c.id==='baby-ht3-super-android-17');
 for(const b of backs.filter(b=>b.gtBacker.characters.length)){
  for(const c of catalog.filter(c=>c.gtHiTech))assert.equal(gtBackers.eligible(c,b,''),c.id===hi.id);
  for(const style of ['','Black','Blue','Orange','Red','Saiyan','Namekian']){const resolved=gtBackers.resolve(hi,b,style);assert.equal(resolved.power.rules,b.gtBacker.power.rules);for(const download of [false,true])assert.doesNotThrow(()=>renderGTComposite(resolved,'data:image/webp;base64,AAAA',download));}
  const d=createDeck();addCard(d,hi);for(const n of [97,96])addCard(d,get(n));addCard(d,b);selectBacker(d,b,gtBackers);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.equal(saved.backer.id,b.id);const arena=parseDeck(exportDeck(saved), {backers: gtBackers});assert.equal(arena.personalities[0].rules,b.gtBacker.power.rules);
  const android17={...hi,id:'test-android-17',gtHiTech:{...hi.gtHiTech,character:'Android 17'}};assert.equal(createBackerSystem([android17,b]).eligible(android17,b,''),false);
 }
});

test('the #83 transfer reflow preserves type size, line pitch, wording, PUR and stages',()=>{
 const audit=json(evidence+'backer-083-reflow.json');assert.equal(audit.fontSize,49);assert.equal(audit.linePitch,59);assert.equal(audit.scale,1);assert.equal(audit.allPathShapesPreserved,true);assert.equal(audit.translatedPaths,164);assert.equal(audit.rules,get(83).gtBacker.power.rules);assert.equal(audit.lines.map(r=>r.text).join(' '),audit.rules);assert.ok(audit.bounds[2]<=903&&audit.bounds[3]<=279);assert.equal(hash(readFileSync(evidence+'backer-083-power.json')),audit.componentSha256);
});
