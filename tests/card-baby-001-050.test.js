import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPriorFile as readFileSync} from './helpers/pre-gt-published-art.js';
import test from 'node:test';
import {catalog, codeCardIds, beforeBaby051100File} from './helpers/pre-baby-051-100.js';
import {catalog as babyReleaseCatalog} from './helpers/pre-dbz-personality-metadata.js';
import {browserSets, cardInSet, cardPath, catalogRoute, PROMOTIONAL_SET, setPath} from '../public/cards/card-links.js';
import {setDirectoryHTML} from '../public/cards/set-directory.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck, deckSize, selectBacker, snapshot, exportDeck} from '../public/decks/store.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {parseDeck} from '../public/game.js';
import {gtFixture} from './support/gt-backer-fixture.js';
import {beforeBaby001050File} from './helpers/pre-baby-001-050.js';
import release from '../tools/card-corrections/v3-baby-001-050/release.json' with {type:'json'};
import archive from '../tools/card-corrections/v3-baby-001-050/package-index.json' with {type:'json'};
import imported from '../tools/card-corrections/v3-baby-001-050/catalog-import.json' with {type:'json'};
import suppliedIDs from '../tools/card-corrections/v3-baby-001-050/deck-code-ids.json' with {type:'json'};
import supplied from '../tools/card-templates/v3/baby-001-050/catalog.json' with {type:'json'};
import manifest from '../tools/card-templates/v3/baby-001-050/package-manifest.json' with {type:'json'};
import backers from '../tools/card-templates/v3/baby-001-050/gt-backers.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousArray = path => {
  const text = beforeBaby001050File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
const entries = new Map(manifest.files.map(row => [row.path,row]));

test('50 Baby Saga cards preserve existing records, IDs, Personality charts and the original cover-rule revision', () => {
  const previous = previousArray('public/cards/catalog.js');
  const previousIDs = previousArray('public/decks/code-card-ids.js');
  assert.equal(previous.length, 2203);
  assert.equal(hash(JSON.stringify(previous)), release.existingCatalogSha256);
  assert.equal(previousIDs.length, 1421);
  assert.deepEqual(babyReleaseCatalog, [...previous, ...imported]);
  assert.deepEqual(codeCardIds, [...previousIDs, ...suppliedIDs]);
  assert.deepEqual(suppliedIDs, supplied.map(card => card.id));
  assert.equal(new Set(catalog.map(card => card.id)).size, 2253);
  assert.equal(new Set(codeCardIds).size, 1471);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
  assert.equal(hash(beforeBaby051100File('public/personality-power.js')), release.personalityPowerSha256);
  assert.equal(hash(beforeBaby001050File('public/cards/card-links.js')), release.cardLinksSha256);
});

test('Baby Saga 1–50 have GT routes, filters and the approved visible cover', () => {
  const sets = browserSets(catalog), baby = sets.find(set => set.name === 'Baby Saga');
  assert.equal(baby.count, 50);
  assert.equal(baby.series, 'Dragon Ball GT');
  assert.equal(baby.directoryReady, true);
  assert.equal(baby.path, '/cards/baby-saga/');
  assert.ok(setDirectoryHTML(sets).includes('href="/cards/baby-saga/"'));
  assert.equal(baby.cover, '/assets/sets/baby-saga-cover.webp?v=20261205-gt-covers');
  assert.equal(sets[sets.findIndex(set=>set.name===PROMOTIONAL_SET)+1], baby);
  assert.equal(catalogRoute(setPath('Baby Saga'), catalog).set, 'Baby Saga');
  assert.deepEqual(imported.map(card => card.number), Array.from({length:50},(_,i)=>String(i+1)));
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
    assert.equal(card.type, raw.category.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()));
    assert.equal(card.rules, raw.modern_rules);
    assert.equal(card.style, raw.style);
    assert.equal(card.endurance, raw.endurance);
    assert.equal(card.printedCost, raw.printed_cost);
    assert.equal(card.source, raw.source_url);
    assert.equal(card.sourceScan, raw.source_scan_url);
    assert.equal(card.sourceNumber, String(raw.number));
    assert.equal(card.game, 'Dragon Ball GT');
    assert.equal(card.status, 'Ready');
    assert.equal(card.rarity, raw.number <= 9 ? 'Fixed' : 'Common');
    assert.equal(card.rarityStars, raw.number <= 9 ? 4 : 1);
  }
  assert.equal(imported.filter(card => card.printedCost === 0).length,11);
  assert.equal(imported.filter(card => card.gtHiTech || card.type === 'Main Personality').length,0);
});

test('all 50 ordinary cards preserve their type and identity through saved deck codes', async () => {
  for (const card of imported) {
    const deck = createDeck();addCard(deck,card);
    assert.equal(deckSize(deck),1);
    assert.equal(deck.cards[0].type,card.type);
    assert.ok(deck.personalities.every(card=>card===null));
    const decoded = await decodeDeck(await encodeDeck(deck),catalog);
    assert.deepEqual(decoded.cards,deck.cards);
    assert.equal(decoded.backer,null);
  }
});

test('seven real Backers retain named restrictions, positional stages and source vector components', () => {
  assert.equal(imported.filter(card=>card.gtBacker).length,7);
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
    assert.deepEqual(b.native,JSON.parse(readFileSync(`tools/card-corrections/v3-baby-001-050/backers/${card.id}-native.json`)));
    assert.equal(b.native.pur.text,String(source.pur));
    assert.deepEqual(b.native.stages.map(part=>part.text),source.stages.map(n=>n.toLocaleString('en-US')));
    assert.equal(b.native.power.text,source.power);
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

test('Black Star Dragon Balls stay Freestyle and retain their own family and numbered stars', () => {
  const balls=imported.filter(card=>card.type==='Dragon Ball');
  assert.deepEqual(balls.map(card=>card.number),['24','25']);
  assert.deepEqual(balls.map(card=>card.dragonBallNumber),[1,2]);
  for(const card of balls) {
    assert.equal(card.style,'Freestyle');assert.equal(card.dragonBallSet,'Black Star');
    const svg=readFileSync(`${release.sourceRoot}/native/masters/${card.id}.svg`,'utf8');
    const stars=[...svg.matchAll(/<[^>]+id="dragon-ball-emblem-star-\d+"[^>]*>/g)];
    assert.equal(stars.length,card.dragonBallNumber);
    assert.ok(stars.every(([tag])=>/fill="#080708"/.test(tag)));
  }
});

test('all 100 lossless image exports retain their bytes, sizes and matching cache revisions', () => {
  for(const card of imported) {
    const raw=supplied.find(row=>row.id===card.id);
    for(const [property,path,dimensions] of [['image',raw.image,[1060,1484]],['downloadImage',raw.download,[2120,2968]]]) {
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

test('all 433 supplied files and 50 original scans retain the package hashes', () => {
  assert.equal(archive.originalZIPsha256,release.originalZIPsha256);
  assert.equal(archive.members.length,433);
  assert.equal(manifest.files.length,432);
  for(const item of archive.members) {
    const relative=item.name.replace(/^Baby-Saga-001-050\//,'');
    const path=relative.startsWith('display/') ? 'public/assets/cards/'+relative.slice(8)
      : relative.startsWith('downloads/') ? 'public/assets/cards/'+relative
      : release.sourceRoot+'/'+relative;
    const bytes=readFileSync(path);
    assert.equal(hash(bytes),item.sha256,path);assert.equal(bytes.length,item.bytes,path);
    if(entries.has(relative)) assert.equal(item.sha256,entries.get(relative).sha256,path);
  }
  assert.equal(archive.members.filter(item=>item.name.includes('/native/masters/')&&item.name.endsWith('.svg')).length,50);
  assert.equal(archive.members.filter(item=>item.name.includes('/originals/')).length,50);
});
