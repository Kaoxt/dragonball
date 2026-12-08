import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforeGTBabyFinalThree as readFileSync} from './helpers/pre-gt-baby-final-three.js';
import test from 'node:test';
import {catalog} from './helpers/pre-gt-baby-final-three.js';
import {catalog as currentCatalog} from '../public/cards/catalog.js';
import {catalog as previous, readBeforeGTBabyBatch03} from './helpers/pre-gt-baby-batch-03.js';
import release from '../tools/card-corrections/v3-gt-baby-batch-03/release.json' with {type:'json'};
import audit from '../tools/card-corrections/v3-gt-baby-batch-03/printed-review.json' with {type:'json'};

const sha = data => createHash('sha256').update(data).digest('hex');
const byID = new Map(catalog.map(c => [c.id,c]));
const edits = new Map(release.changes.map(c => [c.id,c]));
const held = audit.filter(c=>c.status === 'Artwork held');

test('only the reviewed fields and image routes on existing Baby Saga cards change', () => {
  assert.equal(audit.length,50);
  assert.equal(new Set(audit.map(c => c.id)).size,50);
  assert.equal(edits.size,47);
  assert.deepEqual(held.map(c=>c.number),[249,266,267]);
  assert.deepEqual(catalog.map(c=>c.id),previous.map(c=>c.id));
  for (const before of previous) {
    const expected=structuredClone(before);
    const revision=edits.get(before.id);
    if (revision) {
      assert.equal(before.set,'Baby Saga');
      for (const [key, edit] of Object.entries(revision.updates)) {
        assert.equal(Object.hasOwn(before,key),edit.beforePresent,`${before.id} ${key}`);
        if (edit.beforePresent) assert.deepEqual(before[key],edit.before);
        if (edit.afterPresent) expected[key]=edit.after;
        else delete expected[key];
      }
      for (const e of revision.exports) {
        assert.equal(before[e.field],e.beforeURL);
        expected[e.field] = e.path.slice(6) + '?v=' + e.sha256.slice(0,12);
      }
    }
    assert.deepEqual(byID.get(before.id),expected,before.id);
  }
});

test('printed rules, cost, attack side and both damage boxes remain distinct', () => {
  assert.equal(audit.filter(r=>r.attackSide).length,20);
  assert.equal(audit.filter(r=>r.number>=251 && r.gameFieldsChanged.includes('rules')).length,26);
  for (const r of audit.filter(r=>edits.has(r.id))) {
    const c=byID.get(r.id);
    assert.equal(c.type,r.type,r.id);
    assert.equal(c.rules,r.rules,r.id);
    assert.deepEqual(c.endurance??null,r.printedEndurance,r.id);
    if (r.attackSide) {
      assert.ok(c.rules.toLowerCase().includes(r.attackSide.toLowerCase()+' attack'),r.id);
      assert.equal(c.printedCost,r.cost??0,r.id);
      assert.deepEqual(c.attackPanel,{life_cards:r.life,stages:r.stageDamage},r.id);
    }
  }
  const get = n => byID.get(audit.find(c=>c.number===n).id);
  assert.equal(get(251).deckLimit,undefined);
  assert.match(get(251).rules,/one of your Orange attacks deals damage/);
  assert.deepEqual(get(252).attackPanel,{life_cards:null,stages:{base:'fixed',value:12}});
  assert.equal(get(269).printedCost,3);
  assert.equal(get(269).attackPanel.life_cards,10);
  assert.match(get(275).rules,/use 6 as the AT result/);
});

test('all printed stage values and PURs agree with the regular Personality master and Backer', () => {
  const charts=audit.filter(r=>r.stages);
  assert.equal(charts.length,32);
  assert.equal(charts.reduce((sum,r)=>sum+r.stages.length,0),533);
  assert.equal(charts.filter(r=>r.number>=254 && r.number<=277).length,24);
  assert.equal(audit.find(r=>r.number===272).stages.at(-2),625000);
  for (const r of charts.filter(r=>edits.has(r.id))) {
    const c=byID.get(r.id);const stat=c.gtBacker??c;
    assert.deepEqual(stat.stages??stat.powerStages,r.stages,r.id);
    assert.equal(stat.pur,r.pur,r.id);
    if (!r.backer) {
      assert.equal(c.level,r.level,r.id);
      assert.deepEqual(c.powerLevels,r.stages.toReversed(),r.id);
      const svg=readFileSync(edits.get(r.id).master,'utf8');
      for (const [index,value] of r.stages.entries()) {
        const label = new RegExp('<[^>]*id="power-stage-value-'+index+'"[^>]*>').exec(svg)?.[0];
        assert.ok(label?.includes('aria-label="'+value.toLocaleString('en-US')+'"') || (value===0 && label?.includes('aria-label="000,000"')), r.id+' '+index);
      }
    }
  }
});

test('each regular and foil export is lossless, versioned and linked to its editable source and prior bytes', () => {
  let count=0;
  for (const r of edits.values()) {
    for (const [name,digest] of [[r.sourceMaster,r.sourceMasterSHA256],[r.sourceArt,r.sourceArtSHA256],[r.master,r.masterSHA256],[r.art,r.nativeArtSHA256]]) {
      assert.equal(sha(readFileSync(name)),digest,name);
    }
    for (const e of r.exports) {
      count++;
      assert.equal(sha(readBeforeGTBabyBatch03(e.path)),e.before,e.path);
      const buf=readFileSync(e.path);
      assert.equal(sha(buf),e.sha256,e.path);
      assert.equal(buf.toString('ascii',8,16),'WEBPVP8L');
      const wh=buf.readUInt32LE(21);
      assert.deepEqual([1+(wh&16383),1+((wh>>>14)&16383)],[e.width,e.width*7/5]);
      assert.ok(e.changedPixels>0 && e.changedBounds, e.path);
    }
  }
  assert.equal(count,104);
});


test('reviewed Personality charts and PUR survive stale decks, deck codes and Arena imports', async () => {
  const {powerChart} = await import('../public/personality-power.js');
  const {createDeck, addCard, exportDeck} = await import('../public/decks/store.js');
  const {encodeDeck, decodeDeck} = await import('../public/decks/deck-code.js');
  const {parseDeck} = await import('../public/game.js');
  const oldByID = new Map(previous.map(c => [c.id,c]));
  const revised = release.changes.filter(c => c.updates.powerLevels);
  assert.equal(revised.length,22);
  const oldRuntime = await import('data:text/javascript;base64,' + readBeforeGTBabyBatch03('public/personality-power.js').toString('base64'));
  const auditedRuntime = await import('data:text/javascript;base64,' + readFileSync('public/personality-power.js').toString('base64'));
  const changedIDs = new Set(revised.map(c => c.id));
  for (const card of previous.filter(c => !changedIDs.has(c.id))) {
    assert.deepEqual(auditedRuntime.powerChart(card),oldRuntime.powerChart(card),card.id);
  }
  for (const row of revised) {
    const printed = audit.find(c => c.id === row.id).stages.toReversed();
    assert.deepEqual(powerChart({id:row.id}),printed,row.id);
    assert.deepEqual(powerChart(oldByID.get(row.id)),printed,row.id);
  }
  for (let first=254;first<=275;first+=3) {
    const cards=[first,first+1,first+2].map(n=>currentCatalog.find(c=>c.set==='Baby Saga'&&Number(c.number)===n));
    const deck=createDeck();
    for (const card of cards) addCard(deck,oldByID.get(card.id));
    addCard(deck,byID.get('baby-252-red-toe-pierce'));
    const decoded=await decodeDeck(await encodeDeck(deck),currentCatalog);
    for (const imported of [parseDeck(exportDeck(decoded)),parseDeck({...deck,personalities:cards.map(c=>oldByID.get(c.id))})]) {
      for (const [i,card] of cards.entries()) {
        assert.equal(imported.personalities[i].id,card.id);
        assert.equal(imported.personalities[i].pur,card.pur,card.id);
        assert.deepEqual(imported.personalities[i].powerLevels,card.powerLevels,card.id);
        assert.deepEqual(powerChart(imported.personalities[i]),card.powerLevels,card.id);
      }
    }
  }
});
