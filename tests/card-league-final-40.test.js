import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {previousCatalog} from './helpers/pre-gt-inline-starburst.js';
const catalog = previousCatalog();
import {cardPath, promoCategory, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {promoDirectory, GT_PROMOTIONAL_SET} from '../public/cards/promo-collections.js';
import {previousArray as throughLeague} from './helpers/pre-score-z-gt-83.js';
const codeCardIds = throughLeague('public/decks/code-card-ids.js');
import {addCard, createDeck} from '../public/decks/store.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {cardPlayPlan} from '../public/card-play.js';
import {previousArray} from './helpers/pre-league-final-40.js';

const dir = 'tools/card-corrections/v3-league-final-40/';
const load = path => JSON.parse(readFileSync(path));
const meta = load(dir + 'release.json');
const supplied = load(dir + meta.catalogAdditions);
const ids = load(dir + meta.codeAdditions);
const cards = catalog.filter(c => ids.includes(c.id));
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const groups = [
  ['League Promos', PROMOTIONAL_SET, 'league-promos', ['L4-3','L6-6','L6-7','L6-8']],
  ['GT League Promos', GT_PROMOTIONAL_SET, 'gt-league-promos',
    [1,2,3,4].flatMap(n => Array.from({length:9}, (_, i) => 'L' + n + (i ? '-' + i : '')))]
];

test('League adds only the selected four Z and 36 GT cards while preserving all earlier cards and codes', () => {
  const records = supplied.map(c => c.rules.startsWith('(Limit 1 per deck.)') ? {...c, limitPerDeck:1} : c);
  assert.equal(records.length, 40);
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...records]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.deepEqual(cards.map(c => c.id), ids);
  const promos = promoDirectory(catalog);
  for (const [set, parent, slug, numbers] of groups) {
    const subset = catalog.filter(c => promos.includes(c, parent) && promoCategory(c) === 'League Promos');
    assert.deepEqual(subset.map(c => c.number), numbers);
    assert.equal(promos.parentOf(set), parent);
    assert.equal(promos.route('/cards/' + slug + '/').set, set);
    assert.equal(promos.route(promos.sets.find(s => s.name === parent).path, '?subset=League+Promos').set, parent);
    for (const c of subset) {
      assert.equal(c.set, set);
      assert.equal(c.status, 'Ready');
      assert.equal(c.game, parent === PROMOTIONAL_SET ? 'Dragon Ball Z' : 'Dragon Ball GT');
      assert.equal(cardPath(c), '/cards/' + slug + '/' + c.number.toLowerCase());
      assert.equal(promos.route(cardPath(c)).card, c);
      assert.equal(promos.includes(c, parent === PROMOTIONAL_SET ? GT_PROMOTIONAL_SET : PROMOTIONAL_SET), false);
    }
  }
  assert.deepEqual(cards.filter(c => c.number === 'L4-3').map(c => c.name), ["Goku's Jump Kick", 'Deserted Drill']);
});

test('League source scans, V3 masters, rule lines and 80 public lossless images match the supplied hashes', () => {
  const root = meta.editableRoot + '/';
  const audit = load(dir + meta.review);
  const source = load(root + 'new-cards.json');
  const assets = new Map(load(dir + meta.assetManifest).map(f => [f.source, f]));
  const sums = new Map(readFileSync(dir + 'checksums.sha256','utf8').trim().split('\n').map(s => [s.slice(66), s.slice(0,64)]));
  assert.equal(assets.size, 80);
  for (const [i, c] of cards.entries()) {
    const orig = source[i], review = audit.cards[i], proof = load(dir + 'audit/' + c.id + '.json');
    for (const record of [orig, review, proof]) assert.equal(record.id, c.id);
    assert.deepEqual([c.sourceScan,c.rules,c.name,c.number,c.endurance,c.printedCost],
      [orig.source_scan,orig.modern_rules,orig.name,orig.number,orig.endurance,orig.printed_cost]);
    assert.equal(proof.rules.map(r => r.text).join(' ').replace(/\s+/g,' '), c.rules);
    assert.equal(proof.approved_emblem, orig.emblem);
    assert.equal(hash(root + review.front), proof.source_svg_sha256);
    assert.ok(proof.native_text_outlines && review.rules_match && review.lossless_display_and_download);
    for (const file of [review.printing,review.artwork,review.front,...proof.assets.map(a => 'native/assets/' + a)]) {
      assert.equal(hash(root + file), sums.get(file));
    }
    assert.equal(proof.exports.length, 2);
    for (const [i, item] of proof.exports.entries()) {
      const asset = assets.get(item.path), scale = i + 1;
      assert.ok(item.lossless_verified);
      assert.equal(asset.sha256, item.sha256);
      assert.equal(asset.sha256, sums.get(item.path));
      assert.equal(createHash('sha256').update(beforeArtworkQC(asset.destination)).digest('hex'), asset.sha256);
      assert.equal('public' + c[i ? 'downloadImage' : 'image'], asset.destination + '?v=' + item.sha256.slice(0,12));
      const bytes = beforeArtworkQC(asset.destination);
      assert.equal(bytes.toString('ascii',8,16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383) + 1, ((packed >>> 14) & 16383) + 1], [1060*scale,1484*scale]);
      assets.delete(item.path);
    }
  }
  assert.equal(assets.size, 0);
});

test('League IDs round trip together and the seven printed limits apply across both deck areas', async () => {
  const deck = createDeck();
  for (const c of cards) {
    assert.ok(cardPlayPlan(c));
    addCard(deck, c, 'cards');
    if (c.limitPerDeck) assert.throws(() => addCard(deck, c, 'senseiDeck'), /one per deck/);
  }
  assert.equal(cards.filter(c => c.limitPerDeck === 1).length, 7);
  const result = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(result.cards.map(c => c.id), ids);
  const changed = result.cards.find(c => c.id === cards[0].id);
  changed.qty = 2;
  await assert.rejects(decodeDeck(await encodeDeck(result), catalog), /one per deck/);
  const clarified = cards.filter(c => c.crdReview.card_specific_clarifications.length);
  assert.deepEqual(clarified.map(c => c.name), ['Scientific Repatching','In Your Face']);
  assert.match(clarified[0].rules, /end of your turn.*neither Limit 1 per deck nor named "Scientific Repatching"/);
  assert.match(clarified[1].rules, /cannot add more than \+20 life cards and\/or stages/);
});
