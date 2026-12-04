import {beforeFusionEmblemFile, beforeFusionEmblemHash} from './helpers/pre-fusion-emblem.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardFromPath, cardPath} from '../public/cards/card-links.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-fusion-001-050/release.json' with {type:'json'};
import {beforeFusionFile, beforeSecondFusionRelease, previousArray} from './helpers/pre-fusion-001-050.js';

const catalog = previousArray('public/cards/catalog.js', beforeSecondFusionRelease);
const codeCardIds = previousArray('public/decks/code-card-ids.js', beforeSecondFusionRelease);
const fusion = catalog.filter(card => card.set === release.set);
const readyNumbers = Array.from({length:50}, (_, index) => index + 1).filter(number => number !== 21);

test('the Fusion release appends playable cards and permanent deck IDs in printed order', async () => {
  assert.deepEqual(fusion.map(card => Number(card.number)), readyNumbers);
  assert.deepEqual(release.pendingNumbers, [21]);
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js', beforeFusionFile), ...fusion]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js', beforeFusionFile), ...fusion.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(cardFromPath('/cards/fusion-saga/021', catalog), null);
  for (const card of fusion) assert.equal(cardFromPath(cardPath(card), catalog), card);

  const buu = fusion.find(card => card.number === '10');
  assert.deepEqual([buu.type, buu.alignment, buu.level, buu.pur], ['Main Personality', 'Villain', 1, 2]);
  assert.deepEqual(powerChart(buu), [0,3600000,3700000,3800000,3900000,4000000,4100000,4200000,4300000,4400000,4500000]);
  assert.deepEqual(buu.powerStages, [...powerChart(buu)].reverse());
  const deck = createDeck();
  deck.personalities[0] = snapshot(buu);
  deck.cards = fusion.filter(card => card !== buu).map(card => ({...snapshot(card), qty:1}));
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(decoded.personalities, deck.personalities);
  assert.deepEqual(decoded.cards, deck.cards);
});

test('each display and download matches the supplied lossless WebP', () => {
  assert.deepEqual(release.cards.map(card => card.number), readyNumbers);
  for (const [index, expected] of release.cards.entries()) {
    const card = fusion[index];
    assert.equal(card.id, expected.id);
    for (const field of ['image', 'downloadImage']) {
      const [url, revision] = card[field].split('?v=');
      const data = readFileSync('public' + url);
      assert.equal(beforeFusionEmblemHash('public' + url), expected[field], url);
      assert.equal(revision, expected[field].slice(0, 12));
    }
  }
});
