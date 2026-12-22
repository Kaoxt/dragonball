import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforePhysicalPromos04File} from './helpers/pre-physical-promos-04.js';
const before04Array = path => {
  const text = beforePhysicalPromos04File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
const catalog = before04Array('public/cards/catalog.js');
import {browserSets, cardInSet, cardPath, catalogRoute, promoCategory, PROMOTIONAL_SET, setPath, subsetCollections} from '../public/cards/card-links.js';
const codeCardIds = before04Array('public/decks/code-card-ids.js');
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import {beforePhysicalPromos03File} from './helpers/pre-physical-promos-03.js';
import release from '../tools/card-corrections/v3-physical-promos-03/release.json' with {type:'json'};
import archive from '../tools/card-corrections/v3-physical-promos-03/package-index.json' with {type:'json'};
import supplied from '../tools/card-templates/v3/physical-promos-03/catalog-import.json' with {type:'json'};
import suppliedIDs from '../tools/card-templates/v3/physical-promos-03/deck-code-ids.json' with {type:'json'};
import subsets from '../tools/card-templates/v3/physical-promos-03/subset-collections.json' with {type:'json'};
import manifest from '../tools/card-templates/v3/physical-promos-03/manifest.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousArray = path => {
  const text = beforePhysicalPromos03File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};

test('50 exact supplied rows extend the catalog and permanent IDs without changing existing cards', () => {
  const previous = previousArray('public/cards/catalog.js');
  const previousIDs = previousArray('public/decks/code-card-ids.js');
  assert.equal(previous.length, release.catalogBefore);
  assert.equal(hash(JSON.stringify(previous)), release.existingCatalogSha256);
  assert.equal(previousIDs.length, release.permanentIDsBefore);
  assert.equal(supplied.length, 50);
  assert.deepEqual(catalog, [...previous, ...supplied]);
  assert.deepEqual(codeCardIds, [...previousIDs, ...suppliedIDs]);
  assert.deepEqual(suppliedIDs, supplied.map(card => card.id));
  assert.equal(new Set(catalog.map(card => card.id)).size, 2127);
  assert.equal(new Set(codeCardIds).size, 1345);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
});

test('two subsets retain separate printed URLs and extend Promotional Cards to 327', () => {
  const browser = browserSets(catalog);
  assert.equal(browser.find(set => set.name === PROMOTIONAL_SET).count, 327);
  assert.equal(catalog.filter(card => cardInSet(card, PROMOTIONAL_SET)).length, 327);
  assert.equal(Object.keys(subsets).length, 2);
  for (const [name, config] of Object.entries(subsets)) {
    assert.deepEqual(subsetCollections[name], config);
    assert.ok(!browser.some(set => set.name === name));
    const cards = supplied.filter(card => card.set === name);
    assert.equal(cards.length, release.subsets[config.category]);
    assert.equal(catalogRoute(setPath(name), catalog).set, name);
    for (const card of cards) {
      assert.equal(promoCategory(card), config.category);
      assert.ok(cardInSet(card, PROMOTIONAL_SET));
      assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
      assert.equal(card.sourceNumber.toLowerCase(), card.number.toLowerCase());
    }
  }
});

test('all 50 cards round-trip through deck codes and all fifteen saved Personalities retain their printed charts', async () => {
  const personalities = supplied.filter(card => card.type === 'Main Personality');
  assert.equal(personalities.length, 15);
  for (const card of supplied) {
    const deck = createDeck();
    addCard(deck, card);
    const decoded = await decodeDeck(await encodeDeck(deck), catalog);
    assert.deepEqual(decoded.cards, deck.cards);
    assert.deepEqual(decoded.personalities, deck.personalities);
    if (card.type === 'Main Personality') {
      assert.deepEqual(powerChart(snapshot(card)), card.powerLevels);
      const saved = decoded.personalities[card.level - 1];
      assert.deepEqual(powerChart(saved), [...card.powerStages].reverse());
      assert.equal(saved.level, card.level);
      assert.equal(saved.pur, card.pur);
      assert.ok(['Hero', 'Villain'].includes(card.alignment));
      assert.equal(card.powerLevels.length, 11);
      assert.equal(card.powerLevels[0], 0);
    }
  }
  const movie8 = supplied.filter(card => card.promoCategory === 'Movie 8');
  const movie9 = supplied.filter(card => card.promoCategory === 'Movie 9');
  assert.deepEqual(movie8.map(card => card.number), Array.from({length:36}, (_, i) => String(i + 1)));
  assert.deepEqual(movie9.map(card => card.number), Array.from({length:14}, (_, i) => String(i + 1)));
  assert.equal(movie8.find(card => card.name === 'Pure Defense').deckLimit, 1);
  assert.match(movie8.find(card => card.name === 'Pure Defense').rules, /^Limit 1 per deck\./);
  const might = movie8.find(card => card.name === "Broly's Might");
  assert.equal(might.type, 'Physical Combat');
  assert.match(might.rules, /^Energy attack/);
  assert.equal(movie8.find(card => card.name === "Broly's Energy Burst").style, 'Freestyle');
  assert.ok(movie8.some(card => card.name === "Vegeta's Energy Detonation"));
  assert.ok(movie9.some(card => card.name === 'Zangya'));
  const outburst = movie9.find(card => card.name === 'Saiyan Outburst');
  assert.match(outburst.rules, /DAMAGE: AT \+4 stages\. EMPOWER 2\. If you declared/);
  assert.ok(outburst.senseiDeckOnly);
  assert.equal(supplied.filter(card => card.rarity === 'Promo' && card.rarityStars === 2).length, 50);
  assert.deepEqual(supplied.filter(card => card.width > card.height).map(card => card.name), ['New Vegeta', 'Snake Way']);

});

test('all 100 lossless exports retain the supplied hashes, cache revisions and dimensions', () => {
  assert.equal(manifest.items.length, 50);
  for (const row of manifest.items) {
    const card = supplied.find(card => card.id === row.id);
    for (const item of row.exports) {
      const download = item.path.startsWith('downloads/');
      const url = '/assets/cards/' + (download ? 'downloads/' : '') + card.id + '.webp';
      assert.equal(card[download ? 'downloadImage' : 'image'], url + '?v=' + item.sha256.slice(0, 12));
      const bytes = beforeArtworkQC('public' + url);
      assert.equal(hash(bytes), item.sha256, item.path);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      assert.equal(bytes[20], 47);
      const bits = bytes.readUInt32LE(21);
      assert.deepEqual([1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)], item.size);
      assert.deepEqual(item.size, [card.width, card.height].map(value => value * (download ? 2 : 1)));
      assert.deepEqual([...item.size].sort((a,b) => a-b), download ? [2120, 2968] : [1060, 1484]);
    }
  }
});

test('all 339 supplied files and 50 recovered references match their recorded hashes', () => {
  assert.equal(archive.originalZIPsha256, release.originalZIPsha256);
  assert.equal(archive.members.length, 389);
  assert.equal(archive.archiveMembers, 339);
  assert.equal(archive.recoveredOriginalScans, 50);
  assert.equal(archive.members.filter(item => item.origin === 'supplied ZIP').length, 339);
  for (const item of archive.members) {
    const relative = item.name.replace(/^DBZ-Physical-Promos-03\//, '');
    const path = relative.startsWith('display/') ? 'public/assets/cards/' + relative.slice(8)
      : relative.startsWith('downloads/') ? 'public/assets/cards/' + relative
      : release.sourceRoot + '/' + relative;
    assert.equal(hash(beforeArtworkQC(path)), item.sha256, path);
  }
  assert.equal(archive.members.filter(item => item.name.includes('/native/masters/') && item.name.endsWith('.svg')).length, 50);
  assert.equal(archive.members.filter(item => item.name.includes('/sources/original-printings/')).length, 50);
});
