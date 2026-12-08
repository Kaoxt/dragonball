import assert from 'node:assert/strict';
import test from 'node:test';
import {readPriorFile as readFileSync} from './helpers/pre-gt-published-art.js';
import {createHash} from 'node:crypto';
import {catalog, codeCardIds, beforeBabyAdditionalFile} from './helpers/pre-baby-additional-promos.js';
import {catalog as previous, codeCardIds as previousIDs, beforeBabyExtrasFile} from './helpers/pre-baby-playable-extras.js';
import {cardPath, catalogRoute, browserSets, cardInSet, promoCategory, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {renderGTComposite, gtCompositeRequest} from '../src/gt-composite.js';
import {addCard, createDeck, snapshot, selectBacker, exportDeck, deckSize} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
const {powerChart} = await import('data:text/javascript;base64,' + readFileSync('public/personality-power.js').toString('base64'));
import {gtFixture} from './support/gt-backer-fixture.js';
import {isHiTech, isUltraRare} from '../public/card-surface.js';
const gtBackers=createBackerSystem(catalog);
const root='tools/card-templates/v3/baby-playable-extras/';
const evidence='tools/card-corrections/v3-baby-playable-extras/';
const json=p=>JSON.parse(readFileSync(p));
const source=json(root+'cards.json'), supplied=json(root+'site/catalog-additions.json'), additions=json(evidence+'catalog-import.json'), release=json(evidence+'release.json');
const hash=b=>createHash('sha256').update(b).digest('hex');
const get=n=>additions.find(c=>c.number===n);
const oldFile=p=>beforeBabyExtrasFile(p);

test('48 playable extras append stable IDs without changing any existing catalog record or numbered checklist',()=>{
 assert.equal(previous.length,2504);assert.equal(previousIDs.length,1722);
 assert.deepEqual(catalog,[...previous,...additions]);assert.deepEqual(codeCardIds,[...previousIDs,...additions.map(c=>c.id)]);
 assert.equal(new Set(catalog.map(c=>c.id)).size,2552);assert.equal(new Set(codeCardIds).size,1770);
 assert.equal(hash(oldFile('public/cards/catalog.js')),release.existingCatalogFileSha256);
 assert.deepEqual(catalog.filter(c=>c.set==='Baby Saga'&&/^\d+$/.test(c.number)).map(c=>Number(c.number)),Array.from({length:301},(_,i)=>i+1));
 assert.equal(hash(beforeBabyAdditionalFile('public/cards/card-links.js')),release.cardLinksSha256);
});

test('three subsets preserve their exact identifiers and appear in Baby Saga and Promotional Cards',()=>{
 assert.deepEqual(additions.map(c=>c.number),[...Array.from({length:36},(_,i)=>'M'+(i+1)),...Array.from({length:6},(_,i)=>'P'+(i+1)),...Array.from({length:6},(_,i)=>'Pre'+(i+1))]);
 assert.deepEqual(Object.fromEntries(Object.keys(release.subsets).map(s=>[s,additions.filter(c=>c.subset===s).length])),release.subsets);
 const sets=browserSets(catalog);assert.equal(sets.find(s=>s.name==='Baby Saga').count,349);assert.equal(sets.find(s=>s.name===PROMOTIONAL_SET).count,451);
 for(const c of additions){assert.equal(cardPath(c),'/cards/baby-saga/'+c.number.toLowerCase());assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);assert.equal(cardInSet(c,PROMOTIONAL_SET),true);assert.equal(promoCategory(c),c.subset);assert.equal(c.status,'Ready');}
 for(let i=1;i<=6;i++)assert.equal(get('Pre'+i).sourceNumber,'Preview '+i);
});

test('every original archive member is retained with its supplied bytes and native source links',()=>{
 const index=json(evidence+'package-index.json');assert.equal(index.originalZIPsha256,release.originalZIPsha256);assert.equal(index.members.length,322);
 const members=new Map(index.members.map(m=>[m.name.replace('Baby-Saga-Playable-Extras/',''),m]));
 for(const m of members.values()){const b=readFileSync(m.retained);assert.equal(b.length,m.bytes,m.name);assert.equal(hash(b),m.sha256,m.name);}
 const manifest=json(root+'manifest.json');assert.equal(manifest.files.length,321);
 for(const m of manifest.files){assert.equal(m.sha256,members.get(m.path).sha256);assert.equal(m.bytes,members.get(m.path).bytes);}
 for(const s of source){const a=json(root+'audit/'+s.code+'.json');const svg=readFileSync(root+s.svg,'utf8');assert.equal(hash(Buffer.from(svg)),a.svg_sha256);assert.equal(hash(readFileSync(root+s.artwork_path)),a.art_sha256);assert.doesNotMatch(svg,/<text(?:\s|>)/);assert.match(svg,/native|artwork/);}
});

test('all 96 public images retain lossless dimensions, content revisions and decoded-pixel audit coverage',()=>{
 const independent=json(evidence+'independent-verification.json');assert.equal(independent.exportCount,96);assert.equal(independent.records.length,96);
 for(const c of additions){const s=source.find(s=>s.id===c.id),a=json(root+'audit/'+s.code+'.json');
  for(const [field,kind,size]of [['image','image',[1060,1484]],['downloadImage','download',[2120,2968]]]){
   const [path,version]=c[field].split('?v='),b=readFileSync('public'+path),e=a.exports[kind];assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);assert.equal(version,e.sha256.slice(0,12));assert.equal(b.toString('ascii',8,16),'WEBPVP8L');const bits=b.readUInt32LE(21);assert.deepEqual([(bits&16383)+1,((bits>>>14)&16383)+1],size);assert.equal(independent.records.find(r=>r.id===c.id&&r.kind===kind).decodedRGB,e.decoded_rgb_sha256);
  }
 }
});

test('supplied OCG wording, reference provenance, costs, Endurance and attack panels remain exact',()=>{
 for(const c of additions){const s=source.find(s=>s.id===c.id),original=supplied.find(s=>s.id===c.id);const {promoCategory,sourceScan,...rest}=c;assert.deepEqual(rest,original);assert.equal(sourceScan,s.reference);assert.equal(promoCategory,s.group);assert.equal(c.rules,s.modern_rules);assert.equal(c.endurance,s.endurance);assert.equal(c.designOrigin,s.rule_origin);assert.match(c.designOrigin,/Dragon Ball Online V3/);assert.equal(json(root+'audit/'+s.code+'.json').rules.map(r=>r.text).join(' '),c.rules);}
 assert.equal(get('M18').deckLimit,1);assert.equal(get('M31').restriction,'Saiyan Heritage only.');assert.equal(get('M33').restriction,'Saiyan Heritage only.');assert.equal(get('Pre3').restriction,'Villains only.');
 assert.match(get('M30').rules,/3 life cards plus 5 life cards for each level of your current MP/);assert.equal(get('M30').attackPanel.life_cards,3);assert.equal(get('M34').printedCost,12);assert.equal(get('P4').printedCost,0);assert.equal(get('M1').printedCost,null);
 assert.deepEqual(get('Pre2').attackPanel,{life_cards:8,stages:{base:'fixed',value:1}});assert.deepEqual(get('Pre4').attackPanel,{life_cards:null,stages:{base:'AT',modifier:5}});
});

test('all seven fixed Personality charts preserve their own native level, PUR and physical stage positions',()=>{
 const personalities=additions.filter(c=>c.type==='Main Personality');assert.equal(personalities.length,7);assert.deepEqual(['M11','M12','M13','M14','M15'].map(n=>get(n).level),[4,5,2,1,3]);let stages=0;
 for(const c of personalities){const s=source.find(s=>s.id===c.id),svg=readFileSync(root+s.svg,'utf8');const tags=[...svg.matchAll(/<[^>]+id="power-stage-value-\d+"[^>]*>/g)].map(m=>m[0]);assert.equal(tags.length,c.number==='Pre6'?17:11);assert.deepEqual(c.powerStages,s.stages);assert.deepEqual(c.powerLevels,[...s.stages].reverse());assert.equal(c.powerLevels[0],0);assert.deepEqual(powerChart(snapshot(c)),c.powerLevels);
  tags.forEach((tag,i)=>{assert.ok(tag.includes('id="power-stage-value-'+i+'"'));assert.ok(tag.includes('aria-label="'+s.stages[i].toLocaleString('en-US')+'"'));});
  assert.match(svg,new RegExp('id="v3-level-number"[^>]*aria-label="'+c.level+'"'));assert.match(svg,new RegExp('id="concept-pur-number"[^>]*aria-label="'+c.pur+'"'));stages+=tags.length;
 }
 assert.equal(stages,83);assert.equal(hash(beforeBabyAdditionalFile('public/personality-power.js')),release.personalityPowerAfterSha256);
});

test('the five-level Broly stack survives deck codes and Arena with the unusual printed card order',async()=>{
 const deck=createDeck();deck.tokui='Saiyan';for(const n of ['M14','M13','M15','M11','M12'])addCard(deck,get(n));addCard(deck,get('M1'));
 assert.deepEqual(deck.personalities.filter(Boolean).map(c=>c.level),[1,2,3,4,5]);const saved=await decodeDeck(await encodeDeck(deck),catalog);assert.deepEqual(saved.personalities,deck.personalities);const arena=parseDeck(exportDeck(saved));
 for(const c of arena.personalities)assert.deepEqual(c.powerLevels,additions.find(a=>a.id===c.id).powerLevels);
 assert.equal(deckSize(deck),6);
});

test('the Black Clash Backer preserves canonical native values and keeps Endurance out of its power',()=>{
 const c=get('Pre4'),b=c.gtBacker,s=json(root+'gt-backers.json').backers[0],n=json(root+s.native_path);
 assert.equal(hash(readFileSync(root+s.native_path)),s.native_sha256);assert.deepEqual(b.native,n);assert.equal(b.style,'Black');assert.deepEqual(b.characters,[]);assert.equal(b.pur,3);assert.deepEqual(b.stages,[4600000,4100000,3600000,3100000,2600000,2100000]);assert.equal(b.power.rules,s.power);assert.equal(b.power.attack,'physical');assert.equal(b.power.cost,0);assert.deepEqual(b.power.damage,{base:'AT',modifier:5});assert.equal(b.originalEndurance,0);assert.doesNotMatch(b.power.rules,/Endurance/);assert.equal(n.pur.text,'3');assert.deepEqual(n.stages.map(s=>s.text),b.stages.map(n=>n.toLocaleString('en-US')));assert.equal(n.power.text,b.power.rules);
 assert.match(b.revision,/^[a-f0-9]{16}$/);assert.equal(b.revision,supplied.find(c=>c.id===s.id).gtBacker.revision);
});

test('Black Clash fills every compatible GT Hi-Tech only in inherited slots and rejects other styles',()=>{
 const backing=get('Pre4');const ht=catalog.filter(c=>c.gtHiTech);assert.equal(ht.length,24);let wrongStyles=0;
 for(const card of ht){const result=gtBackers.resolve(card,backing,'Black');assert.deepEqual(result.stages,[...backing.gtBacker.stages,...card.gtHiTech.stages.slice(6)]);assert.equal(result.pur,card.gtHiTech.inherit.pur?3:card.pur);assert.equal(result.power.rules,card.rules);assert.ok(gtBackers.choices({personalities:[card],tokui:'Black'}).some(c=>c.id===backing.id));for(const style of ['','Blue','Orange','Red','Saiyan','Namekian','Freestyle']){assert.throws(()=>gtBackers.resolve(card,backing,style),/matches/);wrongStyles++;}
  for(const download of [false,true]){const svg=renderGTComposite(result,'data:image/webp;base64,AAAA',download);assert.match(svg,download?/width="2120" height="2968"/:/width="1060" height="1484"/);assert.ok(svg.includes(backing.name));assert.doesNotMatch(svg,/<text/);}
 }
 assert.equal(wrongStyles,168);
});

test('every three-level GT stack saves the new Backer through deck codes and Arena without counting it as a deck card',async()=>{
 for(let n=278;n<=299;n+=3){const deck=createDeck();deck.tokui='Black';for(let i=0;i<3;i++)addCard(deck,catalog.find(c=>c.set==='Baby Saga'&&c.number===String(n+i)));addCard(deck,get('P1'));const size=deckSize(deck);selectBacker(deck,get('Pre4'),gtBackers);assert.equal(deckSize(deck),size);const saved=await decodeDeck(await encodeDeck(deck),catalog);assert.equal(saved.backer.id,get('Pre4').id);const arena=parseDeck(exportDeck(saved),{backers:gtBackers});for(const c of arena.personalities){const resolved=gtBackers.resolve(c.id,get('Pre4'),'Black');assert.deepEqual(c.powerLevels,resolved.powerLevels);assert.equal(c.pur,resolved.pur);}}
});

test('native Black Clash power fits a blank GT power field without resizing and cannot overwrite printed zero',()=>{
 const f=gtFixture();f.high.gtHiTech.render.power={x:65,y:995,width:930,height:325};const system=createBackerSystem([f.high,get('Pre4')]);const resolved=system.resolve(f.high,get('Pre4'),'Black');assert.equal(resolved.stages[3],0);assert.equal(resolved.power.rules,get('Pre4').gtBacker.power.rules);assert.doesNotThrow(()=>renderGTComposite(resolved,'data:image/webp;base64,AAAA'));
});

test('the public Backer endpoint uses the requested full-size base and rejects incompatible Tokui',async()=>{
 const card=catalog.find(c=>c.gtHiTech&&c.level===2);let requested='';const opts={loadAsset:async req=>{requested=new URL(req.url).pathname;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/webp'}});}};
 const path=gtBackers.imageURL(card,get('Pre4'),'Black',true),r=await gtCompositeRequest(new Request('https://dragonballocg.com'+path),opts);assert.equal(r.status,200);assert.equal(requested,card.downloadImage.split('?')[0]);assert.match(await r.text(),/width="2120" height="2968"/);
 const bad=await gtCompositeRequest(new Request('https://dragonballocg.com'+path.replace('tokui=Black','tokui=Blue')),opts);assert.equal(bad.status,400);
});

test('all existing Personality power charts are unchanged and promo rarities remain distinct from Hi-Tech and Ultra Rare',async()=>{
 const bytes=oldFile('public/personality-power.js');assert.equal(hash(bytes),release.personalityPowerBeforeSha256);const old=await import('data:text/javascript;base64,'+bytes.toString('base64'));for(const c of previous){assert.deepEqual(powerChart(c),old.powerChart(c),c.id);}
 assert.equal(additions.filter(isHiTech).length,0);assert.equal(additions.filter(isUltraRare).length,0);assert.equal(additions.filter(c=>c.rarity==='Promo').length,42);assert.deepEqual(Array.from({length:6},(_,i)=>get('Pre'+(i+1)).rarityStars),[1,1,3,3,5,5]);
});

test('the native rules and catalog pass terminology review without new exceptions',()=>{
 const audit=json(evidence+'terminology.json');assert.equal(audit.checked_files,50);assert.deepEqual(audit.findings,[]);
});
