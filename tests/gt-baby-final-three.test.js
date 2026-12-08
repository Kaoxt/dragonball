import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforeGTBabyBatch04 as readFileSync} from './helpers/pre-gt-baby-batch-04.js';
import test from 'node:test';
import {catalog} from './helpers/pre-gt-baby-batch-04.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as previous, readBeforeGTBabyFinalThree} from './helpers/pre-gt-baby-final-three.js';
import {addCard, createDeck, exportDeck, snapshot} from '../public/decks/store.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import patch from '../tools/card-corrections/v3-gt-baby-final-three/package/catalog-patch.json' with {type:'json'};
import supplied from '../tools/card-corrections/v3-gt-baby-final-three/package/cards.json' with {type:'json'};
import release from '../tools/card-corrections/v3-gt-baby-final-three/package/release.json' with {type:'json'};
import integration from '../tools/card-corrections/v3-gt-baby-final-three/integration.json' with {type:'json'};

const base='tools/card-corrections/v3-gt-baby-final-three/';
const bundle=base+'package/';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const byID=new Map(catalog.map(card=>[card.id,card]));
const changes=new Map(patch.cards.map(card=>[card.id,card.changes]));

test('the three completed holds change only their reviewed properties and preserve the other 47 cards',()=>{
  assert.deepEqual(patch.cards.map(card=>card.number),[249,266,267]);
  assert.deepEqual(catalog.map(card=>card.id),previous.map(card=>card.id));
  for (const before of previous) {
    const expected=structuredClone(before);
    for (const [field,edit] of Object.entries(changes.get(before.id)||{})) {
      assert.equal(Object.hasOwn(before,field),edit.beforePresent,`${before.id} ${field}`);
      if (edit.beforePresent) assert.deepEqual(before[field],edit.before,`${before.id} ${field}`);
      if (edit.afterPresent) expected[field]=edit.after;
      else delete expected[field];
    }
    assert.deepEqual(byID.get(before.id),expected,before.id);
  }
  for (const card of supplied) assert.deepEqual(byID.get(card.id),card,card.id);
});

test('all eight published lossless exports and the complete editable handoff retain their exact bytes',()=>{
  for (const line of readFileSync(bundle+'checksums.sha256','utf8').trim().split('\n')) {
    const [,digest,file]=/^([a-f0-9]{64})\s+\*?(.+)$/.exec(line);
    assert.equal(sha(readFileSync(bundle+file)),digest,file);
  }
  assert.equal(sha(readFileSync(base+'integration-files.json')),integration.historyDigest);
  let count=0;
  for (const card of release.cards) {
    assert.equal(sha(readFileSync(bundle+card.master)),card.masterSHA256);
    assert.equal(sha(readFileSync(bundle+card.nativeArtwork)),card.nativeArtworkSHA256);
    for (const entry of card.exports) {
      const bytes=readFileSync(entry.path);
      assert.equal(sha(bytes),entry.sha256,entry.path);
      assert.equal(sha(readBeforeGTBabyFinalThree(entry.path)),entry.beforeSHA256,entry.path);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const dimensions=bytes.readUInt32LE(21);
      assert.deepEqual([1+(dimensions&16383),1+((dimensions>>>14)&16383)],[entry.width,entry.height]);
      assert.equal(byID.get(card.id)[entry.field],entry.path.slice(6)+'?v='+entry.sha256.slice(0,12));
      count++;
    }
  }
  assert.equal(count,8);
});

test('printed attacks, constant power, levels, PUR and all 51 stage positions match the native cards',()=>{
  const [ss4,goku,ss1]=supplied.map(card=>byID.get(card.id));
  assert.deepEqual([ss4.level,ss4.pur,ss4.printedCost],[5,7,4]);
  assert.deepEqual(ss4.attackPanel,{life_cards:20,stages:null});
  assert.match(ss4.rules,/Energy attack costing 4 stages/);
  assert.deepEqual([goku.level,goku.pur],[1,3]);
  assert.equal(goku.rules,'You may banish 5 fewer cards from your discard pile to advance a Personality level.');
  assert.deepEqual([ss1.level,ss1.pur,ss1.printedCost],[2,4,0]);
  assert.deepEqual(ss1.attackPanel,{life_cards:null,stages:{base:'AT',modifier:5}});
  assert.equal(ss1.rules,'Physical attack. DAMAGE: AT +5 stages.');
  for (const card of supplied) {
    const master=readFileSync(bundle+release.cards.find(row=>row.id===card.id).master,'utf8');
    assert.doesNotMatch(master,/<text(?:\s|>)/);
    assert.equal(card.powerStages.length,17);
    assert.deepEqual(card.powerLevels,card.powerStages.toReversed());
    assert.deepEqual(powerChart(snapshot(card)),card.powerLevels,card.id);
    for (const [index,value] of card.powerStages.entries()) {
      const tag=new RegExp('<[^>]*id="power-stage-value-'+index+'"[^>]*>').exec(master)?.[0];
      assert.ok(tag?.includes('aria-label="'+value.toLocaleString('en-US')+'"') || (value===0&&tag?.includes('aria-label="000,000"')),card.id+' '+index);
    }
  }
});

test('older Goku decks use the corrected Arena charts without changing any unrelated chart',async()=>{
  const priorRuntime=await import('data:text/javascript;base64,'+readBeforeGTBabyFinalThree('public/personality-power.js').toString('base64'));
  const updated=new Set(['baby-266-goku','baby-267-goku-super-saiyan']);
  for (const card of previous) {
    if (!updated.has(card.id)) assert.deepEqual(powerChart(card),priorRuntime.powerChart(card),card.id);
    else {
      assert.deepEqual(powerChart(card),byID.get(card.id).powerLevels,card.id);
      assert.deepEqual(powerChart({id:card.id}),byID.get(card.id).powerLevels,card.id);
    }
  }
  const ids=['baby-266-goku','baby-267-goku-super-saiyan','baby-268-goku-super-saiyan-3'];
  const deck=createDeck();
  for (const id of ids) addCard(deck,previous.find(card=>card.id===id));
  addCard(deck,byID.get('baby-252-red-toe-pierce'));
  const decoded=await decodeDeck(await encodeDeck(deck),catalog);
  const legacy={...deck,personalities:ids.map(id=>previous.find(card=>card.id===id))};
  for (const imported of [parseDeck(exportDeck(decoded)),parseDeck(legacy)]) {
    for (const [index,id] of ids.entries()) {
      assert.equal(imported.personalities[index].id,id);
      assert.equal(imported.personalities[index].pur,byID.get(id).pur);
      assert.equal(imported.personalities[index].maxStages,16);
      assert.deepEqual(imported.personalities[index].powerLevels,byID.get(id).powerLevels,id);
    }
  }
});
