import assert from 'node:assert/strict';
import test from 'node:test';
import {readPriorFile as readFileSync} from './helpers/pre-gt-hi-tech-poses.js';
import {createHash} from 'node:crypto';
import {catalog, codeCardIds} from './helpers/pre-super-17-001-050.js';
import {catalog as previous, codeCardIds as previousIDs, beforeBabyAdditionalFile} from './helpers/pre-baby-additional-promos.js';
import {cardPath, catalogRoute, browserSets, promoCategory, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
const gtBackers=createBackerSystem(catalog);
import {renderGTComposite, gtCompositeRequest} from '../src/gt-composite.js';
import {createDeck, addCard, selectBacker, exportDeck, deckSize, snapshot} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
const {powerChart} = await import('data:text/javascript;base64,' + readFileSync('public/personality-power.js').toString('base64'));
import {isHiTech, isUltraRare, usesBrushedFoil, finishForImage} from '../public/card-surface.js';
import {finishDownload} from '../public/cards/finish-download.js';
const root='tools/card-templates/v3/baby-additional-promos/', evidence='tools/card-corrections/v3-baby-additional-promos/';
const json=p=>JSON.parse(readFileSync(p)), hash=b=>createHash('sha256').update(b).digest('hex');
const source=json(root+'cards.json'), supplied=json(root+'site/catalog-additions.json'), additions=json(evidence+'catalog-import.json');
const get=n=>additions.find(c=>c.number===n);
const styles=['','Black','Blue','Orange','Red','Saiyan','Namekian','Freestyle'];
function combinations(card){const found=new Map();for(const tokui of styles)for(const backer of gtBackers.choices({personalities:[card],tokui}))found.set(backer.id,{backer,tokui});return [...found.values()];}

test('only 22 missing identities append; all existing cards and permanent deck positions remain unchanged',()=>{
 assert.equal(previous.length,2552);assert.equal(previousIDs.length,1770);assert.deepEqual(catalog,[...previous,...additions]);assert.deepEqual(codeCardIds,[...previousIDs,...additions.map(c=>c.id)]);
 assert.equal(new Set(catalog.map(c=>c.id)).size,2574);assert.equal(new Set(codeCardIds).size,1792);
 assert.deepEqual(additions.map(c=>c.number),[...Array.from({length:16},(_,i)=>'OP'+(i+1)),'HT1','HT2','HT3','V1','V2','F1']);
 for(const row of json(evidence+'duplicate-check.json'))assert.deepEqual(row.publishedMatches,[]);
 assert.deepEqual(catalog.filter(c=>c.set==='Baby Saga'&&/^\d+$/.test(c.number)).map(c=>Number(c.number)),Array.from({length:301},(_,i)=>i+1));
});

test('all new routes and four promotional groups retain original set and collector numbers',()=>{
 const sets=browserSets(catalog);assert.equal(sets.find(s=>s.name==='Baby Saga').count,371);assert.equal(sets.find(s=>s.name===PROMOTIONAL_SET).count,473);
 for(const c of additions){assert.equal(cardPath(c),'/cards/baby-saga/'+c.number.toLowerCase());assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);assert.equal(promoCategory(c),c.subset);assert.equal(c.status,'Ready');}
 assert.deepEqual(Object.fromEntries([...new Set(additions.map(c=>c.subset))].map(s=>[s,additions.filter(c=>c.subset===s).length])),json(evidence+'release.json').subsets);
});

test('all 239 archive members and 22 outlined masters retain exact source bytes',()=>{
 const index=json(evidence+'package-index.json');assert.equal(index.members.length,239);const members=new Map(index.members.map(m=>[m.name.replace('Baby-Saga-Additional-Promos/',''),m]));
 for(const m of members.values()){const b=readFileSync(m.retained);assert.equal(b.length,m.bytes,m.name);assert.equal(hash(b),m.sha256,m.name);}
 const manifest=json(root+'manifest.json');assert.equal(manifest.files.length,238);for(const m of manifest.files){assert.equal(m.sha256,members.get(m.path).sha256);assert.equal(m.bytes,members.get(m.path).bytes);}
 for(const c of source){const a=json(root+'audit/'+c.code+'.json'),svg=readFileSync(root+c.svg,'utf8');assert.equal(hash(Buffer.from(svg)),a.svg_sha256);assert.doesNotMatch(svg,/<text(?:\s|>)/);}
});

test('all 76 lossless regular and foil exports preserve source checksums, dimensions and pixel evidence',()=>{
 const independent=json(evidence+'independent-verification.json');assert.equal(independent.exportCount,76);assert.equal(independent.nativeLinks,true);let count=0;
 for(const c of additions){const s=source.find(s=>s.id===c.id),a=json(root+'audit/'+s.code+'.json');
  for(const [field,kind,size]of [['image','image',[1060,1484]],['downloadImage','download',[2120,2968]],['foilImage','foil-image',[1060,1484]],['foilDownloadImage','foil-download',[2120,2968]]]){
   if(!c[field])continue;const [path,version]=c[field].split('?v='),b=readFileSync('public'+path),proof=independent.records.find(r=>r.id===c.id&&r.kind===kind);assert.equal(hash(b),proof.sha256);assert.equal(version,proof.sha256.slice(0,12));assert.equal(b.toString('ascii',8,16),'WEBPVP8L');const bits=b.readUInt32LE(21);assert.deepEqual([(bits&16383)+1,((bits>>>14)&16383)+1],size);if(!kind.startsWith('foil-'))assert.equal(proof.decodedRGB,a.exports[kind].decoded_rgb_sha256);count++;
  }
 }assert.equal(count,76);
});

test('supplied rules, attacks, Endurance, conditional limit and reference provenance remain exact',()=>{
 for(const c of additions){const s=source.find(s=>s.id===c.id);const {promoCategory,source:reference,sourceScan,foilProfile,conditionalDeckLimit,...rest}=c;assert.deepEqual(rest,supplied.find(x=>x.id===c.id));assert.equal(reference,s.reference);assert.equal(sourceScan,s.reference_scan);assert.equal(promoCategory,s.group);assert.equal(c.rules,s.modern_rules);assert.equal(c.endurance,s.endurance);assert.equal(c.designOrigin,s.rule_origin);assert.equal(json(root+'audit/'+s.code+'.json').rules.map(r=>r.text).join(' '),c.rules);}
 for(const n of ['OP5','OP9','OP15','OP16'])assert.equal(get(n).printedCost,4);
 assert.equal(get('OP5').attackPanel.life_cards,10);assert.match(get('OP5').rules,/Remain 1/);assert.equal(get('OP16').attackPanel.life_cards,10);assert.match(get('OP16').rules,/Remain 2.*only once/);
 assert.deepEqual(get('OP8').attackPanel.stages,{base:'fixed',value:8});assert.deepEqual(get('OP11').attackPanel.stages,{base:'AT',modifier:3});assert.equal(get('OP15').attackPanel.life_cards,6);assert.match(get('OP15').rules,/Empower 4\. Discard up to 2 Drills/);
 assert.deepEqual(get('OP13').conditionalDeckLimit,{limit:1,unlessMainPersonality:'Hercule'});assert.equal(get('OP14').type,'Event');assert.match(get('OP14').rules,/Stops an attack/);
});

test('16 supplied foil choices use brushed material without promoting Promo rarity to Ultra Rare',()=>{
 assert.equal(additions.filter(usesBrushedFoil).length,16);assert.equal(additions.filter(isHiTech).length,4);assert.equal(additions.filter(isUltraRare).length,0);
 for(const c of additions){for(const field of ['image','downloadImage'])assert.equal(finishForImage(c[field])?.id??null,c.foilImage?c.id:null);assert.equal(finishDownload(c,'regular').href,c.downloadImage);assert.equal(finishDownload(c,'foil').href,c.foilDownloadImage||c.downloadImage);if(c.foilImage)assert.equal(c.foilProfile,'brushed-v3');}
 assert.equal(additions.filter(c=>c.rarity==='Promo'&&usesBrushedFoil(c)).length,12);
});

test('fixed Valese and Broly values enter Arena without requiring a Backer',()=>{
 assert.equal(get('OP10').pur,1);assert.deepEqual(get('OP10').powerStages,Array.from({length:17},(_,i)=>16-i));assert.equal(get('F1').level,2);assert.equal(get('F1').pur,4);
 for(const n of ['OP10','F1']){const c=get(n),s=source.find(s=>s.id===c.id);assert.equal(gtBackers.isHiTech(c),false);assert.equal(c.powerStages.length,17);assert.deepEqual(c.powerStages,s.stages);assert.deepEqual(powerChart(snapshot(c)),[...s.stages].reverse());assert.equal(c.powerStages.at(-1),0);}
});

test('new Hi-Tech masks leave only six upper stages, PUR and power blank in the native masters',()=>{
 for(const n of ['HT1','HT2','HT3']){const c=get(n),s=source.find(s=>s.id===c.id),svg=readFileSync(root+s.svg,'utf8'),tags=[...svg.matchAll(/<[^>]+id="power-stage-value-\d+"[^>]*>/g)].map(m=>m[0]);assert.equal(c.level,n==='HT3'?1:5);assert.equal(c.gtHiTech.stages.length,17);assert.deepEqual(c.gtHiTech.inherit,{stages:[0,1,2,3,4,5],pur:true,power:true});assert.equal(c.rules,'');assert.equal(c.pur,null);assert.equal(tags.length,17);
  tags.forEach((tag,i)=>{if(i<6){assert.equal(c.gtHiTech.stages[i],null);assert.doesNotMatch(tag,/aria-label/);}else assert.ok(tag.includes('aria-label="'+c.gtHiTech.stages[i].toLocaleString('en-US')+'"'));});assert.equal(c.gtHiTech.stages.at(-1),0);
 }
});

test('all nine legal new Hi-Tech and Backer pairs fit native power text without shrinking or replacing fixed values',()=>{
 let count=0;for(const c of additions.filter(c=>c.gtHiTech))for(const {backer,tokui} of combinations(c)){const result=gtBackers.resolve(c,backer,tokui);assert.deepEqual(result.stages,[...backer.gtBacker.stages,...c.gtHiTech.stages.slice(6)]);assert.equal(result.pur,backer.gtBacker.pur);assert.deepEqual(result.power,backer.gtBacker.power);assert.equal(result.stages.at(-1),0);for(const download of [false,true])assert.doesNotThrow(()=>renderGTComposite(result,'data:image/webp;base64,AAAA',download));count++;}assert.equal(count,9);
});

test('Dr. Myuu’s named Backer keeps six positional values, native power and separate Endurance',()=>{
 const c=get('OP1'),b=c.gtBacker,s=json(root+'gt-backers.json').backers[0];assert.deepEqual(b.native,json(root+s.native_path));assert.equal(hash(readFileSync(root+s.native_path)),s.native_sha256);assert.equal(b.pur,2);assert.deepEqual(b.characters,['Dr. Myuu']);assert.equal(b.style,'');assert.deepEqual(b.stages,[2999999,2999998,2999997,2999996,2999995,2999994]);assert.equal(b.originalEndurance,2);assert.doesNotMatch(b.power.rules,/Endurance/);assert.equal(b.native.power.text,b.power.rules);assert.deepEqual(b.native.stages.map(s=>s.text),b.stages.map(n=>n.toLocaleString('en-US')));
 let count=0;for(const hi of catalog.filter(c=>c.gtHiTech)){if(hi.gtHiTech.character.toLowerCase()==='dr. myuu'){const resolved=gtBackers.resolve(hi,c);assert.equal(resolved.power.rules,hi.rules);assert.deepEqual(resolved.stages.slice(0,6),b.stages);assert.doesNotThrow(()=>renderGTComposite(resolved,'data:image/webp;base64,AAAA'));count++;}else assert.throws(()=>gtBackers.resolve(hi,c),/matches/);}assert.equal(count,3);
});

test('new Hi-Tech draft selections retain canonical Backer values through deck codes without counting the Backer',async()=>{
 for(const c of additions.filter(c=>c.gtHiTech)){const d=createDeck();d.tokui='Black';addCard(d,c);addCard(d,get('OP4'));const size=deckSize(d);selectBacker(d,catalog.find(c=>c.id==='baby-pre4-black-clash'),gtBackers);assert.equal(deckSize(d),size);const saved=await decodeDeck(await encodeDeck(d),catalog);assert.equal(saved.backer.id,d.backer.id);const resolved=gtBackers.resolve(saved.personalities.filter(Boolean)[0],saved.backer,'Black');assert.deepEqual(resolved.powerLevels,[...resolved.stages].reverse());assert.equal(resolved.pur,3);assert.throws(()=>parseDeck(exportDeck(saved), {backers: gtBackers}),/consecutive Main Personality/);}
});

test('Goku and Baby Vegeta level-five Hi-Techs complete five-level Arena stacks with the chosen Backer',async()=>{
 for(const [number,lower] of [['HT1',['baby-290-goku','baby-291-goku-energized','baby-292-goku-earth-s-protector','baby-206-goku-golden-oozaru']],['HT2',['baby-281-baby-vegeta','baby-282-baby-vegeta','baby-283-baby-vegeta','baby-177-baby-vegeta']]]){
  const d=createDeck();d.tokui='Black';for(const id of lower)addCard(d,catalog.find(c=>c.id===id));addCard(d,get(number));addCard(d,get('OP4'));selectBacker(d,catalog.find(c=>c.id==='baby-pre4-black-clash'),gtBackers);
  const saved=await decodeDeck(await encodeDeck(d),catalog),arena=parseDeck(exportDeck(saved), {backers: gtBackers});assert.deepEqual(saved.personalities.filter(Boolean).map(c=>c.level),[1,2,3,4,5]);const resolved=gtBackers.resolve(get(number),saved.backer,'Black');assert.deepEqual(arena.personalities[4].powerLevels,resolved.powerLevels);assert.equal(arena.personalities[4].pur,3);assert.equal(deckSize(saved),6);
 }
});

test('live composition handler uses requested base resolution and rejects incompatible backers',async()=>{
 const c=get('HT1'),b='baby-pre4-black-clash';let requested;const opts={loadAsset:async req=>{requested=new URL(req.url).pathname;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/webp'}});}};
 for(const download of [false,true]){const path=gtBackers.imageURL(c,b,'Black',download),response=await gtCompositeRequest(new Request('https://dragonballocg.com'+path),opts);assert.equal(response.status,200);assert.equal(requested,(download?c.downloadImage:c.image).split('?')[0]);assert.match(await response.text(),download?/width="2120" height="2968"/:/width="1060" height="1484"/);}
 const bad=await gtCompositeRequest(new Request('https://dragonballocg.com'+gtBackers.imageURL(c,b,'Black').replace('tokui=Black','tokui=Blue')),opts);assert.equal(bad.status,400);
});

test('all earlier fixed Personality charts remain unchanged',async()=>{
 const old=await import('data:text/javascript;base64,'+beforeBabyAdditionalFile('public/personality-power.js').toString('base64'));for(const c of previous)assert.deepEqual(powerChart(c),old.powerChart(c),c.id);
});
