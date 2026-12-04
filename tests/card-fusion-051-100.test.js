import {beforeFusionEmblemFile, beforeFusionEmblemHash} from './helpers/pre-fusion-emblem.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {beforeWestKaiFramingFile} from './helpers/pre-west-kai-framing.js';
import {cardFromPath, cardPath} from '../public/cards/card-links.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-fusion-051-100/release.json' with {type:'json'};
import {beforeSecondFusionRelease, previousArray} from './helpers/pre-fusion-001-050.js';

const catalog = previousArray('public/cards/catalog.js', beforeWestKaiFramingFile);
const cards = catalog.filter(card => card.set === release.set && Number(card.number) >= 51 && Number(card.number) <= 100);
const numbers = Array.from({length:50}, (_, i) => i + 51).filter(number => number !== 81);

test('Fusion 51–100 appends all ready cards and preserves existing deck-code positions', async () => {
  assert.deepEqual(cards.map(card => Number(card.number)), numbers);
  assert.deepEqual(release.pendingNumbers, [81]);
  const previous = previousArray('public/cards/catalog.js', beforeSecondFusionRelease);
  const previousIds = previousArray('public/decks/code-card-ids.js', beforeSecondFusionRelease);
  assert.deepEqual(catalog.slice(0, previous.length + cards.length), [...previous, ...cards]);
  assert.deepEqual(codeCardIds.slice(0, previousIds.length + cards.length), [...previousIds, ...cards.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  for (const card of cards) assert.equal(cardFromPath(cardPath(card), catalog), card);
  const deck = createDeck();
  deck.cards = cards.map(card => ({...snapshot(card), qty:1}));
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(decoded.cards, deck.cards);
});

test('all 98 Fusion 51–100 image exports have their source hashes and orientation', () => {
  assert.deepEqual(release.cards.map(row => row.number), numbers);
  for (const [index, row] of release.cards.entries()) {
    const card = cards[index];
    assert.equal(card.id, row.id);
    assert.deepEqual([card.width, card.height], row.number === 61 ? [1484, 1060] : [1060, 1484]);
    for (const [field, scale] of [['image', 1], ['downloadImage', 2]]) {
      const [url, revision] = card[field].split('?v=');
      const bytes = readFileSync('public' + url);
      assert.equal(beforeFusionEmblemHash('public' + url), row[field], url);
      assert.equal(revision, row[field].slice(0, 12));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const dimensions = bytes.readUInt32LE(21);
      assert.equal(1 + (dimensions & 0x3fff), card.width * scale);
      assert.equal(1 + ((dimensions >>> 14) & 0x3fff), card.height * scale);
    }
  }
});

test('the five Fusion Personalities retain their alignment, level, PUR and Arena power stages', () => {
  const personalities = cards.filter(card => card.type === 'Main Personality');
  assert.deepEqual(personalities.map(card => [card.number, card.alignment, card.level, card.pur, card.powerStages[0]]), [
    ['57', 'Villain', 3, 4, 9000000],
    ['58', 'Villain', 2, 3, 8100000],
    ['92', 'Hero', 1, 2, 1500000],
    ['99', 'Hero', 1, 5, 3300000],
    ['100', 'Hero', 5, 7, 10000000]
  ]);
  for (const card of personalities) {
    assert.equal(card.powerStages.length, 11);
    assert.equal(card.powerStages.at(-1), 0);
    assert.deepEqual(powerChart(card), [...card.powerStages].reverse());
  }
});
