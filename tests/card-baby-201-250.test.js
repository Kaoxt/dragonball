import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPriorFile as readFileSync} from './helpers/pre-gt-published-art.js';
import test from 'node:test';
import {catalog, codeCardIds, beforeBaby251301File} from './helpers/pre-baby-251-301.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {isUltraRare,finishForImage} from '../public/card-surface.js';
import {ultraRareMask} from '../public/ultra-rare-profiles.js';
import {browserSets, cardInSet, cardPath, catalogRoute, PROMOTIONAL_SET, setPath} from '../public/cards/card-links.js';
import {setDirectoryHTML} from '../public/cards/set-directory.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck, deckSize, selectBacker, snapshot, exportDeck} from '../public/decks/store.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {parseDeck} from '../public/game.js';
import {powerChart} from '../public/personality-power.js';
import {samePersonalityCharacter,personalityStackError} from '../public/cards/personality-identity.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {gtFixture} from './support/gt-backer-fixture.js';
import {beforeAndroidsNameFile, beforeBaby201250File} from './helpers/pre-baby-201-250.js';
import release from '../tools/card-corrections/v3-baby-201-250/release.json' with {type:'json'};
import archive from '../tools/card-corrections/v3-baby-201-250/package-index.json' with {type:'json'};
import imported from '../tools/card-corrections/v3-baby-201-250/catalog-import.json' with {type:'json'};
import suppliedIDs from '../tools/card-corrections/v3-baby-201-250/deck-code-ids.json' with {type:'json'};
import supplied from '../tools/card-templates/v3/baby-201-250/catalog.json' with {type:'json'};
import manifest from '../tools/card-templates/v3/baby-201-250/cards-manifest.json' with {type:'json'};
import backers from '../tools/card-templates/v3/baby-201-250/gt-backers.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousArray = (path, read = beforeBaby201250File) => {
  const text = read(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
const entries = new Map(manifest.files.map(row => [row.path,row]));

test('50 Baby Saga cards preserve existing records, IDs, Personality charts and the current cover rules', () => {
  const previous = previousArray('public/cards/catalog.js');
  const previousIDs = previousArray('public/decks/code-card-ids.js');
  assert.equal(previous.length, 2403);
  assert.equal(hash(beforeBaby201250File('public/cards/catalog.js')), release.existingCatalogFileSha256);
  assert.equal(previousIDs.length, 1621);
  assert.deepEqual(previousArray('public/cards/catalog.js', beforeAndroidsNameFile), [...previous, ...imported]);
  assert.deepEqual(codeCardIds, [...previousIDs, ...suppliedIDs]);
  assert.deepEqual(suppliedIDs, supplied.map(card => card.id));
  assert.equal(new Set(catalog.map(card => card.id)).size, 2453);
  assert.equal(new Set(codeCardIds).size, 1671);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
  assert.equal(hash(beforeBaby251301File('public/personality-power.js')), release.personalityPowerAfterSha256);
  assert.equal(hash(beforeBaby201250File('public/cards/card-links.js')), release.cardLinksSha256);
});

test('Baby Saga 1–250 have GT routes, filters and the approved visible cover', () => {
  const sets = browserSets(catalog), baby = sets.find(set => set.name === 'Baby Saga');
  assert.equal(baby.count, 250);
  assert.equal(baby.series, 'Dragon Ball GT');
  assert.equal(baby.directoryReady, true);
  assert.equal(baby.path, '/cards/baby-saga/');
  assert.ok(setDirectoryHTML(sets).includes('href="/cards/baby-saga/"'));
  assert.equal(baby.cover, '/assets/sets/baby-saga-cover.webp?v=20261205-gt-covers');
  assert.equal(sets[sets.findIndex(set=>set.name===PROMOTIONAL_SET)+1], baby);
  assert.equal(catalogRoute(setPath('Baby Saga'), catalog).set, 'Baby Saga');
  assert.deepEqual(imported.map(card => card.number), Array.from({length:50},(_,i)=>String(i+201)));
  for (const card of imported) {
    assert.equal(cardPath(card), '/cards/baby-saga/'+card.number.padStart(3,'0'));
    assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
    assert.equal(cardInSet(card, PROMOTIONAL_SET), false);
  }
  assert.equal(catalog.filter(card => cardInSet(card,PROMOTIONAL_SET)).length, 403);
});

test('normalization retains printed types, costs including zero, rules, source scans and rarity stars', () => {
  for (const raw of supplied) {
    const card = imported.find(card => card.id === raw.id);
    assert.equal(card.name, raw.name);
    assert.equal(card.type, ['HERO','VILLAIN'].includes(raw.category)?'Main Personality':raw.category.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()));
    assert.equal(card.rules, raw.modern_rules);
    assert.equal(card.style, raw.style);
    assert.equal(card.endurance, raw.endurance);
    assert.equal(card.printedCost, raw.printed_cost);
    assert.equal(card.source, raw.source_url);
    assert.equal(card.sourceScan, raw.source_scan_url);
    assert.equal(card.sourceNumber, String(raw.number));
    assert.equal(card.game, 'Dragon Ball GT');
    assert.equal(card.status, 'Ready');
    assert.equal(card.rarity, raw.number<=245?'Rare':'Ultra Rare');
    assert.equal(card.rarityStars, raw.number<=245?5:6);
  }
  assert.ok(imported.some(card => card.printedCost === 0));
  assert.ok(imported.some(card => card.printedCost === null));
  assert.equal(imported.filter(card => card.gtHiTech).length,0);
});

test('all 50 cards preserve their type and identity through saved deck codes', async () => {
  for (const card of imported) {
    const deck = createDeck();addCard(deck,card);
    assert.equal(deckSize(deck),1);
    if(card.type==='Main Personality') {
      assert.equal(deck.personalities[card.level-1].id,card.id);
      assert.equal(deck.personalities[card.level-1].pur,card.pur);
    } else if(card.type==='Mastery') {assert.equal(deck.mastery.id,card.id);assert.equal(deck.cards.length,0);
    } else {assert.equal(deck.cards[0].type,card.type);assert.ok(deck.personalities.every(card=>card===null));}
    const decoded = await decodeDeck(await encodeDeck(deck),catalog);
    assert.deepEqual(decoded.cards,deck.cards);assert.deepEqual(decoded.personalities,deck.personalities);assert.deepEqual(decoded.mastery,deck.mastery);
    assert.equal(decoded.backer,null);
  }
});

test('two real Backers retain named restrictions, positional stages and source vector components', () => {
  assert.equal(imported.filter(card=>card.gtBacker).length,2);
  for (const source of backers.backers) {
    const card = imported.find(card=>card.id===source.id), b=card.gtBacker;
    assert.equal(b.verified,true);
    assert.deepEqual(b.characters,[source.character]);
    assert.equal(b.style,'');
    assert.equal(b.pur,source.pur);
    assert.deepEqual(b.stages,source.stages);
    assert.equal(b.stages.length,6);
    assert.equal(b.power.rules,source.power);
    assert.equal(b.originalEndurance,source.endurance);
    assert.equal(b.power.endurance,undefined);
    if(source.attack) {
      assert.equal(b.power.attack,source.attack.type);
      assert.equal(b.power.cost,source.attack.cost_stages);
      assert.equal(b.power.damage,source.attack.damage);
    }
    assert.deepEqual(b.native,JSON.parse(readFileSync(`${release.sourceRoot}/${source.native_path}`)));
    assert.equal(b.native.pur.text,String(source.pur));
    assert.deepEqual(b.native.stages.map(part=>part.text),source.stages.map(n=>n.toLocaleString('en-US')));
    assert.equal(b.native.power.text,source.power);
    assert.doesNotMatch(b.power.rules,/Endurance/i);
    assert.ok(card.rules.includes('Endurance '+source.endurance+'.'));
    assert.equal(hash(readFileSync(`${release.sourceRoot}/${source.native_path}`)),source.native_sha256);
    assert.ok(b.revision);
  }
});

test('real Backer components resolve safely in test-only Hi-Tech fixtures without publishing demonstration cards', async () => {
  assert.equal(catalog.filter(card=>card.gtHiTech).length,0);
  for(const source of backers.backers) {
    const card=imported.find(card=>card.id===source.id), f=gtFixture();
    // No real Hi-Tech or inheritance mask is supplied in this batch.
    f.high.gtHiTech.character=source.character;
    f.high.gtHiTech.render.power={x:65,y:995,width:930,height:325};
    const system=createBackerSystem([...catalog,f.high,f.regular,f.life]);
    const resolved=system.resolve(f.high,card,'Blue');
    assert.deepEqual(resolved.stages,[source.stages[0],7500000,source.stages[2],0,source.stages[4],source.stages[5],5000000,4000000,0]);
    assert.equal(resolved.pur,source.pur);
    const svg=renderGTComposite(resolved,'data:image/webp;base64,AAAA');
    assert.match(svg,/width="1060" height="1484"/);
    assert.match(renderGTComposite(resolved,'data:image/webp;base64,AAAA',true),/width="2120" height="2968"/);
    f.deck.tokui='Blue';f.deck.backer=null;
    const size=deckSize(f.deck);selectBacker(f.deck,card,system);
    assert.equal(deckSize(f.deck),size);
    assert.deepEqual(f.deck.backer,snapshot(card));
    addCard(f.deck,card,'cards');assert.equal(deckSize(f.deck),size+1);
    const decoded=await decodeDeck(await encodeDeck(f.deck),[...catalog,f.high,f.regular,f.life]);
    assert.equal(decoded.backer.id,card.id);
    const exported=exportDeck(f.deck);assert.equal(exported.backer.gtBacker,undefined);
    const arena=parseDeck(exported,{backers:system});
    assert.equal(arena.personalities[0].backerId,card.id);
    assert.equal(arena.personalities[0].pur,source.pur);
    assert.deepEqual(arena.personalities[0].powerLevels,[...resolved.stages].reverse());
    f.high.gtHiTech.character='Incompatible character';assert.equal(system.eligible(f.high,card,'Blue'),false);
  }
});

test('mixed damage, fixed stage attacks, grouped limits and CRD changes retain their supplied meanings', () => {
  const get=n=>imported.find(card=>card.number===String(n));
  for(const [n,damage] of [[223,9],[226,9],[246,20]]) {
    assert.deepEqual(get(n).attackPanel,{life_cards:null,stages:{base:'fixed',value:damage}});
    assert.ok(get(n).rules.includes('DAMAGE: '+damage+' stages.'));
  }
  assert.deepEqual(get(210).attackPanel,{life_cards:{base:'AT',modifier:0},stages:{base:'AT',modifier:4}});
  assert.deepEqual(get(234).attackPanel,{life_cards:{base:'AT',modifier:0},stages:null});
  assert.equal(get(209).attackPanel.life_cards,5);assert.match(get(209).rules,/Physical attack/);
  assert.match(get(201).rules,/including a Dragon Ball.*without revealing/);
  for(const n of [202,204,211]){assert.equal(get(n).deckLimit,1);assert.equal(get(n).deckCopyGroup.max_total,1);}
  for(const n of [205,245])assert.equal(get(n).deckLimit,1);
  assert.equal(get(212).name,'Meanacing Evil');assert.equal(get(212).deckCopyGroup.max_total,3);
  assert.deepEqual(get(212).deckCopyGroup.exception,{mp:'Android 18',max_total:4});
  assert.match(get(220).rules,/except while defending/);assert.match(get(235).rules,/MP and Dragon Balls are exempt/);
  assert.match(get(239).rules,/starts at level 2.*cannot win by MPPV.*Kid Buu #122/);
  assert.equal(get(205).gtBacker.power.attack,undefined);assert.equal(get(207).gtBacker.power.attack,'physical');
});

test('all 110 lossless image exports retain their bytes, sizes and matching cache revisions', () => {
  for(const card of imported) {
    const raw=supplied.find(row=>row.id===card.id);
    const exports=[['image',raw.image,[1060,1484]],['downloadImage',raw.download,[2120,2968]]];
    if(raw.finishes)exports.push(['foilImage',raw.finishes.foil.image,[1060,1484]],['foilDownloadImage',raw.finishes.foil.download,[2120,2968]]);
    for(const [property,path,dimensions] of exports) {
      const record=entries.get(path),url=card[property];
      assert.equal(url.split('?')[1],'v='+record.sha256.slice(0,12));
      const bytes=readFileSync('public'+url.split('?')[0]);
      assert.equal(hash(bytes),record.sha256);
      assert.equal(bytes.length,record.bytes);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      assert.equal(bytes[20],47);
      const bits=bytes.readUInt32LE(21);
      assert.deepEqual([1+(bits&0x3fff),1+((bits>>>14)&0x3fff)],dimensions);
    }
  }
});

test('all 226 supplied files and 50 original scans retain the package hashes', () => {
  assert.equal(archive.originalZIPsha256,release.originalZIPsha256);
  assert.equal(archive.members.length,226);
  assert.equal(manifest.files.length,225);
  for(const item of archive.members) {
    const relative=item.name.replace(/^Baby-Saga-201-250\//,'');
    const path=relative.startsWith('display/') ? 'public/assets/cards/'+relative.slice(8)
      : relative.startsWith('downloads/') ? 'public/assets/cards/'+relative
      : relative.startsWith('foil/display/') ? 'public/assets/cards/foil/'+relative.slice(13)
      : relative.startsWith('foil/downloads/') ? 'public/assets/cards/downloads/foil/'+relative.slice(15)
      : release.sourceRoot+'/'+relative;
    const bytes=readFileSync(path);
    assert.equal(hash(bytes),item.sha256,path);assert.equal(bytes.length,item.bytes,path);
    if(entries.has(relative)) assert.equal(item.sha256,entries.get(relative).sha256,path);
  }
  assert.equal(archive.members.filter(item=>item.name.includes('/native/masters/')&&item.name.endsWith('.svg')).length,0);
  assert.equal(release.editableMastersIncluded,true);
  assert.equal(archive.members.filter(item=>item.name.includes('/native/backers/')&&item.name.endsWith('.json')).length,2);
  assert.equal(archive.members.filter(item=>item.name.includes('/originals/')).length,50);
});

test('9 regular Personalities keep all printed chart positions, levels and PUR through saves and Arena', async () => {
  const personalities=imported.filter(c=>c.type==='Main Personality');assert.equal(personalities.length,9);
  for(const card of personalities) {
    const raw=supplied.find(c=>c.id===card.id);
    const audit=JSON.parse(readFileSync(`${release.sourceRoot}/audit/${card.number}.json`));
    assert.equal(card.alignment,raw.personality_alignment);assert.equal(card.level,raw.level);assert.equal(card.pur,raw.pur);
    assert.equal(card.powerStages.length,17);assert.equal(card.powerStages.at(-1),0);
    assert.deepEqual(card.powerStages,raw.stages);assert.deepEqual(card.powerStages,audit.stages);
    const svg=readFileSync(`${release.sourceRoot}/native/masters/${card.id}.svg`,'utf8');
    assert.equal(hash(Buffer.from(svg)),audit.svg_sha256);
    const stageTags=[...svg.matchAll(/<[^>]+id="power-stage-value-\d+"[^>]*>/g)].map(([tag])=>tag);
    assert.equal(stageTags.length,17);
    for(let i=0;i<17;i++)assert.ok(stageTags[i].includes('aria-label="'+raw.stages[i].toLocaleString('en-US')+'"'));
    for(const [id,value]of [['concept-pur-number',raw.pur],['v3-level-number',raw.level]])assert.ok(svg.match(new RegExp('<[^>]+id="'+id+'"[^>]*>'))?.[0].includes('aria-label="'+value+'"'));
    assert.equal(audit.exports.image.native_png_pixel_match,true);
    assert.equal(audit.exports.download.native_png_pixel_match,true);
    assert.deepEqual(card.powerLevels,[...raw.stages].reverse());assert.deepEqual(powerChart(snapshot(card)),card.powerLevels);
    const deck=createDeck();
    const goku=catalog.find(c=>c.set==='Saiyan Saga'&&c.number==='158');
    const stack=samePersonalityCharacter(goku,card)?['173','174','175']:['158','159','160'];
    for(const n of stack)addCard(deck,catalog.find(c=>c.set==='Saiyan Saga'&&c.number===n));
    addCard(deck,card,'cards');
    const decoded=await decodeDeck(await encodeDeck(deck),catalog);
    assert.deepEqual(powerChart(decoded.cards[0]),card.powerLevels);
    const arena=parseDeck(exportDeck(decoded));
    assert.equal(arena.cards[0].id,card.id);assert.equal(arena.cards[0].pur,card.pur);assert.equal(arena.cards[0].maxStages,16);
    assert.deepEqual(arena.cards[0].powerLevels,card.powerLevels);
    assert.equal(gtBackers.isHiTech(card),false);
  }
  const get=n=>imported.find(c=>c.number===String(n));
  for(const [previous,newNumber] of [[177,246],[206,249],[135,209],[139,210]]) {
    const old=catalog.find(c=>c.set==='Baby Saga'&&c.number===String(previous)), next=get(newNumber);
    assert.ok(samePersonalityCharacter(old,next));const deck=createDeck();addCard(deck,old);addCard(deck,next);
    assert.equal(deck.personalities[next.level-1].id,next.id);assert.equal(personalityStackError(deck.personalities),'');
    assert.equal(gtBackers.needsBacker(deck),false);
  }
  assert.equal(samePersonalityCharacter(get(246),get(249)),false);
  assert.ok(samePersonalityCharacter(get(244),{type:'Main Personality',name:'Uub'}));
});

test('existing Personality power charts remain unchanged when the new 9 are added', async () => {
  const bytes=beforeBaby201250File('public/personality-power.js');assert.equal(hash(bytes),release.personalityPowerBeforeSha256);
  const old=await import('data:text/javascript;base64,'+bytes.toString('base64'));
  for(const c of previousArray('public/cards/catalog.js').filter(c=>c.type==='Main Personality')) {
    assert.deepEqual(powerChart(c),old.powerChart(c),c.id);
    assert.deepEqual(powerChart(snapshot(c)),old.powerChart(snapshot(c)),c.id);
  }
});

test('six Masteries retain their source metadata and survive Arena exports', async () => {
  const cards=imported.filter(c=>c.type==='Mastery');assert.deepEqual(cards.map(c=>c.number),['220','221','229','230','238','239']);
  const validation=JSON.parse(readFileSync(`${release.sourceRoot}/validation.json`));
  assert.equal(validation.native_mastery_source_sha256,'10948151b2cb82fa190ec88cdf52e8ab8db469acf4c3c7baaf13096f1a17a78c');
  for(const c of cards) {
    const svg=readFileSync(`${release.sourceRoot}/native/masters/${c.id}.svg`,'utf8');
    assert.ok(svg.includes('data-master-sha256="'+validation.native_mastery_source_sha256+'"'));
    assert.ok(svg.includes('M16 146H1043V600L529.5 852L16 600Z'));
    const deck=createDeck();deck.tokui=c.style;
    for(const n of ['158','159','160'])addCard(deck,catalog.find(c=>c.set==='Saiyan Saga'&&c.number===n));
    addCard(deck,c);addCard(deck,imported.find(card=>card.number==='242'));
    assert.equal(deck.mastery.id,c.id);assert.equal(deckSize(deck),5);
    const saved=await decodeDeck(await encodeDeck(deck),catalog);assert.equal(saved.mastery.id,c.id);assert.equal(saved.tokui,c.style);
    const arena=parseDeck(exportDeck(saved));assert.equal(arena.mastery.id,c.id);
  }
});

test('Ultra Rare controls retain canonical cards and choose supplied regular or foil downloads', () => {
  const ultra=imported.filter(c=>isUltraRare(c));assert.deepEqual(ultra.map(c=>c.number),['246','247','248','249','250']);
  for(const c of ultra){
    assert.equal(ultraRareMask(c),'/card-effects/ultra-rare/generic-v3.svg');
    assert.equal(finishForImage(c.image)?.id,c.id);assert.equal(finishForImage(c.downloadImage)?.id,c.id);
    assert.deepEqual(finishDownload(c,'regular'),{href:c.downloadImage,filename:c.id+'.webp'});
    assert.deepEqual(finishDownload(c,'foil'),{href:c.foilDownloadImage,filename:c.id+'-foil.webp'});
    assert.equal(finishForImage(c.foilImage),null,'finished foil exports must not receive a second foil layer');
  }
  for(const c of catalog.filter(c=>!c.foilDownloadImage))assert.equal(finishDownload(c,'foil').href,c.downloadImage||c.image);
  assert.equal(imported.filter(c=>finishForImage(c.image)).length,5);
});

test('all supplied rule-line records match the catalog and native terminology review', () => {
  const review=JSON.parse(readFileSync('tools/card-corrections/v3-baby-201-250/terminology-review.json'));
  assert.deepEqual(review.findings,[]);
  for(const c of imported) {
    const a=JSON.parse(readFileSync(`${release.sourceRoot}/audit/${c.number}.json`));
    assert.equal(a.rules_lines.map(l=>l.text).join(' '),c.rules);
  }
});

test('the complete editable companion and all 50 native masters retain their supplied bytes', () => {
  const index=JSON.parse(readFileSync('tools/card-corrections/v3-baby-201-250/editable-package-index.json'));
  const manifest=JSON.parse(readFileSync(`${release.sourceRoot}/editable-sources-manifest.json`));
  assert.equal(index.originalZIPsha256,release.companionZIPsha256);assert.equal(index.members.length,280);assert.equal(manifest.files.length,279);
  assert.equal(index.members.filter(m=>m.name.includes('/native/masters/')).length,50);
  for(const m of index.members){const b=readFileSync(release.sourceRoot+'/'+m.name.replace('Baby-Saga-201-250/',''));assert.equal(b.length,m.bytes);assert.equal(hash(b),m.sha256);}
  for(const c of imported){const a=JSON.parse(readFileSync(`${release.sourceRoot}/audit/${c.number}.json`));assert.equal(hash(readFileSync(`${release.sourceRoot}/native/masters/${c.id}.svg`)),a.svg_sha256);}
});
