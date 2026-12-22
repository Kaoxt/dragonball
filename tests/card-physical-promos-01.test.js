import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeKidBuuLogoFile, beforeKidBuuLogoHash} from './helpers/pre-kid-buu-logo.js';
const catalog = previousArray('public/cards/catalog.js', beforeKidBuuLogoFile);
import {browserSets, cardInSet, cardPath, catalogRoute, promoCategory, PROMOTIONAL_SET, subsetCollections} from '../public/cards/card-links.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-physical-promos-01/release.json' with {type:'json'};
import {previousArray} from './helpers/pre-fusion-001-050.js';
import {beforePhysicalPromosFile} from './helpers/pre-physical-promos-01.js';

const cards = release.cards.map(row => catalog.find(card => card.id === row.id));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('50 physical printings retain the source catalog data and extend the permanent deck IDs', () => {
  const previous = previousArray('public/cards/catalog.js', beforePhysicalPromosFile);
  const previousIDs = previousArray('public/decks/code-card-ids.js', beforePhysicalPromosFile);
  assert.equal(cards.length, 50);
  assert.deepEqual(catalog.slice(0, previous.length + cards.length), [...previous, ...cards]);
  assert.deepEqual(codeCardIds.slice(0, previousIDs.length + cards.length), [...previousIDs, ...cards.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const sourceRows = cards.map(({rarityStars, banned, legality, banReason, ...source}) => source);
  assert.equal(hash(JSON.stringify(sourceRows, null, 2) + '\n'), release.catalogImportSha256);
  for (const card of cards) assert.equal(card.rarityStars, {Promo:2, Common:1, Uncommon:3, Rare:5}[card.rarity]);
});

test('four standalone promos and five preview runs appear in their printed sets and promotional collection', () => {
  const groups = [
    ['Burger King', 'Burger King', 'BK', 7],
    ['Cell Games Redemptions', 'Cell Games Redemptions', 'CGR', 4],
    ['Cell Saga Wrapper Redemptions', 'Cell Saga Wrapper Redemptions', 'CR', 4],
    ['X Promos', 'X Promos', 'X', 5],
    ['Trunks Saga Previews', 'Frieza Saga', 'Pre', 6],
    ['Androids Saga Previews', 'Trunks Saga', 'Pre', 6],
    ['Cell Saga Previews', 'Android Saga', 'C', 6],
    ['Fusion Saga Previews', 'Majin Buu Saga', 'Pre', 6],
    ['Kid Buu Saga Previews', 'Fusion Saga', 'Pre', 6]
  ];
  const browser = browserSets(catalog);
  for (const [category, set, prefix, count] of groups) {
    const group = cards.filter(card => promoCategory(card) === category);
    assert.equal(group.length, count);
    assert.equal(release.subsets[category], count);
    assert.deepEqual(group.map(card => card.number), Array.from({length:count}, (_, i) => prefix + (i + 1)));
    const standalone = category === set;
    assert.equal(browser.some(option => option.name === set), !standalone);
    if (standalone) assert.deepEqual(subsetCollections[set], {group:'promos-subsets', category});
    const base = '/cards/' + set.toLowerCase().replaceAll(' ', '-') + '/';
    assert.equal(catalogRoute(base, catalog).set, set);
    for (const card of group) {
      assert.ok(cardInSet(card, set) && cardInSet(card, PROMOTIONAL_SET));
      assert.equal(card.sourceNumber, card.number.toUpperCase());
      assert.equal(cardPath(card), base + card.number.toLowerCase());
      assert.equal(catalogRoute(base + card.sourceNumber, catalog).card.id, card.id);
    }
  }
});

test('the released previews keep their deck rulings and both printed Personality charts', async () => {
  const restrictions = cards.filter(card => card.expandedLegality === 'Restricted to one per deck');
  assert.deepEqual(restrictions.map(card => card.name), ["Vegeta's Smirk", 'Super Saiyan Effect']);
  for (const card of restrictions) assert.match(card.rules, /^Limit 1 per deck\./);
  const banned = cards.filter(card => card.banned);
  assert.deepEqual(banned.map(card => [card.name, card.legality, card.expandedLegality]), [['The Talking Ends Here!', 'banned', 'Banned']]);
  const deck = createDeck();
  assert.throws(() => addCard(deck, banned[0]), /banned in Expanded tournaments/);
  deck.cards = [{...snapshot(banned[0]), qty:1}];
  await assert.rejects(decodeDeck(await encodeDeck(deck), catalog), /banned in Expanded tournaments/);
  const personalities = cards.filter(card => card.type === 'Main Personality');
  assert.deepEqual(personalities.map(card => [card.name, card.level, card.pur, card.alignment]), [
    ['Gohan, Mystic', 4, 5, 'Hero'], ['Majin Bibidi, the Mastermind', 1, 1, 'Villain']
  ]);
  for (const card of cards.filter(card => !card.banned)) {
    const original = createDeck();
    addCard(original, card);
    const decoded = await decodeDeck(await encodeDeck(original), catalog);
    assert.deepEqual(decoded.cards, original.cards);
    assert.deepEqual(decoded.personalities, original.personalities);
    if (card.type === 'Main Personality') {
      assert.deepEqual(powerChart(decoded.personalities[card.level - 1]), [...card.powerStages].reverse());
    }
  }
});

test('all 100 display and download files match the original lossless exports', () => {
  for (const [index, card] of cards.entries()) {
    const row = release.cards[index];
    assert.deepEqual([card.width, card.height], [1060, 1484]);
    for (const [field, dir, scale] of [['image', '', 1], ['downloadImage', 'downloads/', 2]]) {
      const path = '/assets/cards/' + dir + card.id + '.webp';
      assert.equal(card[field], path + '?v=' + row[field].slice(0, 12));
      const bytes = beforeArtworkQC('public' + path);
      assert.equal(beforeKidBuuLogoHash(bytes), row[field], path);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      assert.equal(bytes[20], 47);
      const bits = bytes.readUInt32LE(21);
      assert.deepEqual([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1], [1060 * scale, 1484 * scale]);
    }
  }
});
