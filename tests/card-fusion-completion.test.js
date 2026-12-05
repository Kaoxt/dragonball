import {beforeFusionEmblemFile, beforeFusionEmblemHash} from './helpers/pre-fusion-emblem.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const catalog = previousArray('public/cards/catalog.js', beforeFusionEmblemFile);
import {cardFromPath, cardPath, promoCategory} from '../public/cards/card-links.js';
const codeCardIds = previousArray('public/decks/code-card-ids.js', beforeFusionEmblemFile);
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-fusion-completion/release.json' with {type:'json'};
import {previousArray} from './helpers/pre-fusion-001-050.js';
import {beforeFusionCompletionFile} from './helpers/pre-west-kai-framing.js';

const numbered = Array.from({length:125}, (_, i) => String(i + 1));
const promos = Array.from({length:10}, (_, i) => 'P' + (i + 1));
const fusion = catalog.filter(card => card.set === 'Fusion Saga');
const byNumber = new Map(fusion.map(card => [card.number, card]));
const added = ['21', '81', ...numbered.slice(100), ...promos].map(number => byNumber.get(number));

test('the completed set has all 135 distinct card routes and keeps previously issued deck codes', async () => {
  assert.equal(fusion.length, 135);
  assert.deepEqual(new Set(byNumber.keys()), new Set([...numbered, ...promos]));
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js', beforeFusionCompletionFile), ...added]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js', beforeFusionCompletionFile), ...added.map(card => card.id)]);
  for (const card of fusion) assert.equal(cardFromPath(cardPath(card), catalog), card);
  for (const number of promos) {
    const card = byNumber.get(number);
    assert.equal(promoCategory(card), 'Fusion Saga Promos');
    assert.equal(card.rarityStars, 2);
  }
  assert.match(byNumber.get('120').rules, /DAMAGE: 4 \+X life cards/);
  const deck = createDeck();
  deck.cards = added.map(card => ({...snapshot(card), qty:1}));
  assert.deepEqual((await decodeDeck(await encodeDeck(deck), catalog)).cards, deck.cards);
});

test('both lossless exports for every addition match the handoff bytes and printed orientation', () => {
  assert.deepEqual(release.cards.map(row => [row.id, String(row.number)]), added.map(card => [card.id, card.number]));
  for (const [index, expected] of release.cards.entries()) {
    const card = added[index];
    assert.deepEqual([card.width, card.height], card.number === '109' ? [1484, 1060] : [1060, 1484]);
    for (const [field, scale] of [['image',1], ['downloadImage',2]]) {
      const [url, revision] = card[field].split('?v=');
      const bytes = readFileSync('public' + url);
      assert.equal(beforeFusionEmblemHash('public' + url), expected[field], url);
      assert.equal(revision, expected[field].slice(0, 12));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const dimensions = bytes.readUInt32LE(21);
      assert.equal(1 + (dimensions & 0x3fff), scale * card.width);
      assert.equal(1 + ((dimensions >>> 14) & 0x3fff), scale * card.height);
    }
  }
});

test('all nine new Personality charts resolve from saved deck snapshots', () => {
  const personalities = added.filter(card => card.type === 'Main Personality');
  assert.deepEqual(personalities.map(card => [card.number, card.alignment, card.level, card.pur]), [
    ['101','Hero',4,6], ['103','Hero',1,3], ['105','Villain',5,6], ['106','Villain',4,5],
    ['108','Villain',1,1], ['123','Hero',1,5], ['124','Hero',3,8], ['125','Hero',2,6], ['P7','Hero',1,2]
  ]);
  for (const card of personalities) {
    assert.equal(card.powerStages.length, 11);
    assert.equal(card.powerStages.at(-1), 0);
    assert.deepEqual(powerChart(snapshot(card)), [...card.powerStages].reverse());
  }
  assert.deepEqual(byNumber.get('125').powerStages, [...Array.from({length:10}, (_, i) => 15000000 - i), 0]);
});
