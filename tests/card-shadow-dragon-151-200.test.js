import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog, previousArray as beforeFifthBatch} from './helpers/pre-shadow-dragon-201-250.js';
const codeCardIds = beforeFifthBatch('public/decks/code-card-ids.js');
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import {createDeck,addCard} from '../public/decks/store.js';
import {assertDeckEligible} from '../public/decks/eligibility.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as previous, previousArray} from './helpers/pre-shadow-dragon-151-200.js';
import {verifyShadowDragonArt} from './helpers/verify-shadow-dragon-art.js';

const reviewRoot = 'tools/card-corrections/v3-shadow-dragon-151-200';
const editableRoot = 'tools/card-templates/v3/shadow-dragon-151-200/editable';
const read = path => JSON.parse(readFileSync(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const additions = read(reviewRoot + '/site/catalog-additions.json');
const assets = read(reviewRoot + '/site/asset-files.json');
const sources = read(editableRoot + '/cards.json');
const prints = read(reviewRoot + '/print-references.json');
const release = read(reviewRoot + '/release.json');
const batch = catalog.filter(c => c.set === release.set && Number(c.number) >= release.first && Number(c.number) <= release.last);
const numbered = n => batch.find(c => Number(c.number) === n);

test('Shadow Dragon #151–200 preserve the catalog, deck codes and canonical card routes', () => {
  assert.equal(release.card_count, 50);
  assert.deepEqual(batch.map(c => Number(c.number)), Array.from({length:50}, (_, i) => i+151));
  assert.deepEqual(catalog, [...previous, ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(c => c.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  const set = browserSets(catalog).find(s => s.name === release.set);
  assert.equal(set.count, 200);
  assert.ok(set.directoryReady);
  for (const card of batch) {
    assert.equal(card.status, 'Ready');
    assert.equal(card.game, 'Dragon Ball GT');
    assert.equal(cardPath(card), '/cards/shadow-dragon-saga/' + card.number);
    assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
  }
});

test('all 100 versioned lossless exports match the audits, editable fronts and original print references', () => {
  const printReview = prints.map((print,i) => {
    const card = batch[i];
    assert.deepEqual([print.number,print.name,print.reference,print.scan_url], [card.number,card.name,card.source,card.sourceScan]);
    assert.equal(hash(readFileSync(editableRoot + '/print-references/' + print.number + '.jpg')), print.sha256);
    const path = 'audit/' + print.number + '.json';
    const evidence = read(reviewRoot + '/' + path);
    assert.deepEqual(evidence,read(editableRoot + '/' + path));
    assert.ok(evidence.v3.native_outlined_text && evidence.v3.visible_ink_anchors_verified);
    for (const exp of Object.values(evidence.exports)) assert.ok(exp.native_png_pixel_match);
    return {title:print.name, export_proof:path, display_sha256:evidence.exports.image.sha256, download_sha256:evidence.exports.download.sha256};
  });
  verifyShadowDragonArt({batch, assets, sources, printReview, reviewRoot, editableRoot});
});

test('six Personalities, five Senseis, four GT Backers, two Masteries and three Dragon Balls retain the printed fields', () => {
  const personalities = batch.filter(c => c.type === 'Main Personality');
  assert.equal(personalities.length,release.main_personalities);
  for (const card of personalities) {
    const source = sources.find(s => s.id === card.id);
    assert.deepEqual([card.level,card.pur,card.powerStages],[source.level,source.pur,source.stages]);
    assert.deepEqual(powerChart({id:card.id}),[...source.stages].reverse());
    const portrait = portraitUrl(portraitCharacter(card));
    assert.ok(portrait,card.id);
    assert.equal(readFileSync('public'+portrait).toString('ascii',8,12),'WEBP');
  }
  assert.deepEqual(batch.filter(c => c.type === 'Sensei').map(c => [c.number,c.senseiDeckSize]),
    [['175',11],['190',14],['191',8],['194',12],['200',10]]);
  assert.deepEqual(batch.filter(c => c.type === 'Mastery').map(c => c.number),['167','177']);
  assert.deepEqual(batch.filter(c => c.type === 'Dragon Ball').map(c => c.name),
    ['Cracked Dragon Ball 5','Cracked Dragon Ball 6','Cracked Dragon Ball 7']);
  const backers = read(reviewRoot + '/gt-backers.json').backers;
  assert.deepEqual(backers.map(b => [b.number,b.style_restriction,b.characters]),
    [['166',null,['Vegeta']],['182','Blue',[]],['197',null,['Nouva Shenron']],['199',null,['Oceanus Shenron']]]);
  for (const backer of backers) {
    const card = numbered(Number(backer.number)), b = card.gtBacker;
    assert.equal(card.id,backer.id);
    assert.deepEqual([b.style,b.characters,b.pur,b.stages,b.power.rules,b.originalEndurance],
      [backer.style_restriction,backer.characters,backer.pur,backer.stages,backer.power,card.endurance]);
    assert.equal(hash(readFileSync(reviewRoot+'/'+backer.native_path)),backer.native_sha256);
    assert.equal(hash(readFileSync(editableRoot+'/'+backer.native_path)),backer.native_sha256);
  }
  const review = read(reviewRoot + '/rules-review.json');
  for (const card of batch) {
    const checked = review.card_specific.find(r => r.number === card.number);
    assert.deepEqual(card.crdReview.card_specific_clarifications,checked?.rulings || []);
    assert.equal(card.crdReview.sha256,review.sha256);
  }
});

test('Saiyan Discovery and the FUSION-only Gogeta keep their printed restrictions across deck zones', () => {
  const deck = createDeck(), discovery = numbered(158), gogeta = numbered(192);
  addCard(deck,gogeta);
  assert.equal(deck.senseiDeck[0].id,gogeta.id);
  assert.throws(() => addCard(deck,gogeta,'personalities'),/Sensei Deck/);
  addCard(deck,discovery,'cards');
  assert.throws(() => addCard(deck,discovery,'senseiDeck'),/one per deck/);
  assert.doesNotThrow(() => assertDeckEligible(deck));
  assert.throws(() => assertDeckEligible({...deck,cards:[...deck.cards,discovery]}),/one per deck/);
  assert.throws(() => assertDeckEligible({...deck,personalities:[gogeta]}),/Sensei Deck/);
});

test('the five GT family references match their original prints, reviewed faces and Expanded CRD', () => {
  const records = read('docs/card-type-audit-2026-10-25.json').reviewed_references;
  const rulings = read(reviewRoot + '/rules-review.json');
  for (const n of [163,165,172,178,187]) {
    const card = numbered(n);
    const documented = records.find(entry => entry.id === card.id);
    assert.equal(documented.rules,card.rules);
    assert.equal(documented.crd_sha256,rulings.sha256);
    const print = prints.find(p => p.number === card.number);
    assert.equal(documented.source_sha256,print.sha256);
    assert.equal(hash(readFileSync(documented.source_scan)),print.sha256);
    assert.equal(read(documented.native_rules_audit).rules.map(row => row.text).join(' '),card.rules);
    assert.equal(documented.status,[165,178].includes(n) ? 'resolved-broad-combat-family' : 'resolved-broad-non-combat-family');
  }
});
