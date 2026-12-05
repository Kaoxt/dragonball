import {beforeKidBuuLogoHash} from './helpers/pre-kid-buu-logo.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {browserSets, cardFromPath, cardPath} from '../public/cards/card-links.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-kid-buu-051-100/release.json' with {type:'json'};
import {previousArray} from './helpers/pre-fusion-001-050.js';
import {beforeSecondKidBuuFile} from './helpers/pre-kid-buu-001-050.js';
import {beforeCellEyesAndStarsFile} from './helpers/pre-cell-eyes-dragon-balls.js';

const catalog = previousArray('public/cards/catalog.js', beforeCellEyesAndStarsFile);
const setCards = catalog.filter(card => card.set === release.set);
const cards = setCards.filter(card => Number(card.number) >= 51 && Number(card.number) <= 100);
const byNumber = new Map(cards.map(card => [Number(card.number), card]));

test('Kid Buu 51–100 extend the set in order and round-trip with the existing deck codes', async () => {
  assert.deepEqual(setCards.slice(0, 100).map(card => card.number), Array.from({length:100}, (_, i) => String(i + 1)));
  assert.deepEqual(release.cards.map(row => [row.id, String(row.number)]), cards.map(card => [card.id, card.number]));
  const oldCatalog = previousArray('public/cards/catalog.js', beforeSecondKidBuuFile);
  const oldIds = previousArray('public/decks/code-card-ids.js', beforeSecondKidBuuFile);
  assert.deepEqual(catalog.slice(0, oldCatalog.length + 50), [...oldCatalog, ...cards]);
  assert.deepEqual(codeCardIds.slice(0, oldIds.length + 50), [...oldIds, ...cards.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const set = browserSets(catalog).find(item => item.name === release.set);
  assert.equal(set.count, setCards.length);
  assert.equal(set.path, '/cards/kid-buu-saga/');
  for (const card of cards) {
    const route = set.path + card.number.padStart(3, '0');
    assert.equal(cardPath(card), route);
    assert.equal(cardFromPath(route, catalog), card);
  }
  const deck = createDeck();
  deck.cards = [setCards[0], ...cards].map(card => ({...snapshot(card), qty:1}));
  assert.deepEqual((await decodeDeck(await encodeDeck(deck), catalog)).cards, deck.cards);
});

test('the 50 approved display and download pairs match the delivered lossless exports', () => {
  for (const row of release.cards) {
    const card = byNumber.get(row.number);
    assert.deepEqual([card.width, card.height], [1060, 1484]);
    for (const [field, directory, scale] of [['image','/assets/cards/',1], ['downloadImage','/assets/cards/downloads/',2]]) {
      const filename = directory + card.id + '.webp';
      assert.equal(card[field], filename + '?v=' + row[field].slice(0, 12));
      const bytes = beforeCellEyesAndStarsFile('public' + filename);
      assert.equal(beforeKidBuuLogoHash(bytes), row[field], filename);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      assert.equal(bytes[20], 0x2f);
      const dimensions = bytes.readUInt32LE(21);
      assert.equal(1 + (dimensions & 0x3fff), card.width * scale);
      assert.equal(1 + ((dimensions >>> 14) & 0x3fff), card.height * scale);
    }
  }
  assert.equal(byNumber.get(81).name, 'Saiyan Energy Bullet');
  assert.equal(release.cards.find(row => row.number === 81).image, '47fd404ec22d59818a12d58fc4bcb30289131b3743d942f3e4ab879a356b550b');
});

test('the printed personality values, Dragon Balls and card-specific clarifications are preserved', () => {
  const personalities = cards.filter(card => card.type === 'Main Personality');
  assert.deepEqual(personalities.map(card => [Number(card.number), card.alignment, card.level, card.pur, card.powerStages[0]]), [
    [52,'Hero',1,1,2000000], [53,'Hero',1,3,1200000], [55,'Villain',2,3,8300000], [56,'Villain',3,4,9600000],
    [58,'Hero',1,2,1900000], [66,'Hero',1,1,1000000], [86,'Hero',1,1,1300000], [87,'Hero',2,3,3000000],
    [89,'Hero',1,2,32000], [91,'Hero',1,0,1000], [92,'Hero',2,3,1500000]
  ]);
  for (const card of personalities) {
    assert.equal(card.powerStages.length, 11);
    assert.equal(card.powerStages.at(-1), 0);
    assert.deepEqual(powerChart(snapshot(card)), [...card.powerStages].reverse());
  }
  assert.equal(byNumber.get(52).powerStages.at(-2), 137);
  assert.equal(byNumber.get(66).powerStages[1], 99000);
  for (const n of [55, 56]) {
    assert.equal(byNumber.get(n).name, 'Kid Buu, Majin Buu');
    assert.match(byNumber.get(n).rules, /For deckbuilding and play, title: Majin Buu, Kid Buu\./);
  }
  assert.equal(byNumber.get(83).type, 'Energy Combat');
  assert.match(byNumber.get(83).rules, /Physical attack\./);
  assert.equal(byNumber.get(88).name, "Vegeta's Temper");
  assert.deepEqual([byNumber.get(92).rarity, byNumber.get(92).rarityStars], ['Uncommon', 3]);
  assert.deepEqual(cards.filter(card => card.type === 'Dragon Ball').map(card => [card.number, card.name]), [
    ['93','Alternate Namek Dragon Ball 6'], ['94','Alternate Namek Dragon Ball 7']
  ]);
  assert.deepEqual(cards.filter(card => card.crd).map(card => Number(card.number)), [52, 53, 69, 76, 77, 96, 100]);
  assert.match(byNumber.get(96).rules, /^Sensei Deck only\./);
  assert.match(byNumber.get(100).rules, /^Limit 1 per deck\./);
});
