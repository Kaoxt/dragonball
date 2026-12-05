import {beforeKidBuuLogoHash} from './helpers/pre-kid-buu-logo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {browserSets, cardPath, cardFromPath} from '../public/cards/card-links.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {powerChart} from '../public/personality-power.js';
import {beforeKidBuuFile, beforeSecondKidBuuFile} from './helpers/pre-kid-buu-001-050.js';
import {previousArray} from './helpers/pre-fusion-001-050.js';
import release from '../tools/card-corrections/v3-kid-buu-001-050/release.json' with {type:'json'};

const catalog = previousArray('public/cards/catalog.js', beforeSecondKidBuuFile);
const codeCardIds = previousArray('public/decks/code-card-ids.js', beforeSecondKidBuuFile);
const cards = catalog.filter(card => card.set === release.set);
const numbers = Array.from({length:50}, (_, index) => String(index + 1));

test('Kid Buu 1–50 have distinct routes, append-only deck IDs and a set directory entry', async () => {
  assert.deepEqual(cards.map(card => card.number), numbers);
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js', beforeKidBuuFile), ...cards]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js', beforeKidBuuFile), ...cards.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const set = browserSets(catalog).find(item => item.name === release.set);
  assert.equal(set.path, '/cards/kid-buu-saga/');
  assert.equal(set.count, 50);
  for (const card of cards) {
    const route = set.path + card.number.padStart(3, '0');
    assert.equal(cardPath(card), route);
    assert.equal(cardFromPath(route, catalog), card);
  }
  const deck = createDeck();
  deck.cards = cards.map(card => ({...snapshot(card), qty:1}));
  assert.deepEqual((await decodeDeck(await encodeDeck(deck), catalog)).cards, deck.cards);
});

test('all 100 lossless Kid Buu exports have the source hashes, dimensions and cache revisions', () => {
  assert.deepEqual(release.cards.map(row => [row.id, String(row.number)]), cards.map(card => [card.id, card.number]));
  for (const [index, row] of release.cards.entries()) {
    const card = cards[index];
    assert.deepEqual([card.width, card.height], [1060, 1484]);
    for (const [field, scale] of [['image',1], ['downloadImage',2]]) {
      const [path, revision] = card[field].split('?v=');
      const bytes = beforeSecondKidBuuFile('public' + path);
      assert.equal(beforeKidBuuLogoHash(bytes), row[field], path);
      assert.equal(revision, row[field].slice(0, 12));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const dimensions = bytes.readUInt32LE(21);
      assert.equal(1 + (dimensions & 0x3fff), card.width * scale);
      assert.equal(1 + ((dimensions >>> 14) & 0x3fff), card.height * scale);
    }
  }
});

test('the five Alternate Namek Dragon Balls, three Heroes and rules notes retain their supplied values', () => {
  const balls = cards.filter(card => card.type === 'Dragon Ball');
  assert.deepEqual(balls.map(card => card.number), ['1','2','3','32','33']);
  assert.deepEqual(balls.map(card => card.name), [1,2,3,4,5].map(number => 'Alternate Namek Dragon Ball ' + number));
  const heroes = cards.filter(card => card.type === 'Main Personality');
  assert.deepEqual(heroes.map(card => [card.number,card.alignment,card.level,card.pur,card.powerStages[0]]), [
    ['34','Hero',1,2,1200000], ['45','Hero',1,1,1000000], ['47','Hero',1,1,1000000]
  ]);
  for (const card of heroes) {
    assert.equal(card.powerStages.length, 11);
    assert.equal(card.powerStages.at(-1), 0);
    assert.deepEqual(powerChart(snapshot(card)), [...card.powerStages].reverse());
  }
  const charge = cards.find(card => card.number === '46');
  assert.deepEqual([...charge.rules.matchAll(/Empower (\d):/g)].map(match => match[1]), ['5','4','3','2','1']);
  assert.match(charge.crd, /removes all following text/);
  assert.match(cards.find(card => card.number === '49').crd, /Limit 1 per deck/);
});
