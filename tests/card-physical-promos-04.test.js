import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforePhysicalPromos05File} from './helpers/pre-physical-promos-05.js';
const before05Array = path => {
  const text = beforePhysicalPromos05File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
const catalog = before05Array('public/cards/catalog.js');
import {browserSets, cardInSet, cardPath, catalogRoute, promoCategory, PROMOTIONAL_SET, setPath, subsetCollections} from '../public/cards/card-links.js';
const codeCardIds = before05Array('public/decks/code-card-ids.js');
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck} from '../public/decks/store.js';
import {beforePhysicalPromos04File} from './helpers/pre-physical-promos-04.js';
import release from '../tools/card-corrections/v3-physical-promos-04/release.json' with {type:'json'};
import archive from '../tools/card-corrections/v3-physical-promos-04/package-index.json' with {type:'json'};
import supplied from '../tools/card-templates/v3/physical-promos-04/catalog-import.json' with {type:'json'};
import suppliedIDs from '../tools/card-templates/v3/physical-promos-04/deck-code-ids.json' with {type:'json'};
import subsets from '../tools/card-templates/v3/physical-promos-04/subset-collections.json' with {type:'json'};
import manifest from '../tools/card-templates/v3/physical-promos-04/manifest.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousArray = path => {
  const text = beforePhysicalPromos04File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};

test('50 exact supplied rows extend the catalog and permanent IDs without changing existing cards', () => {
  const previous = previousArray('public/cards/catalog.js');
  const previousIDs = previousArray('public/decks/code-card-ids.js');
  assert.equal(previous.length, 2127);
  assert.equal(hash(JSON.stringify(previous)), release.existingCatalogSha256);
  assert.equal(previousIDs.length, 1345);
  assert.equal(supplied.length, 50);
  assert.deepEqual(catalog, [...previous, ...supplied]);
  assert.deepEqual(codeCardIds, [...previousIDs, ...suppliedIDs]);
  assert.deepEqual(suppliedIDs, supplied.map(card => card.id));
  assert.equal(new Set(catalog.map(card => card.id)).size, 2177);
  assert.equal(new Set(codeCardIds).size, 1395);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
  assert.equal(hash(beforePhysicalPromos05File('public/personality-power.js')), release.personalityPowerSha256);
});

test('three distinct subsets extend Promotional Cards to 377 and complete Bojack numbering', () => {
  const browser = browserSets(catalog);
  assert.equal(browser.find(set => set.name === PROMOTIONAL_SET).count, 377);
  assert.equal(catalog.filter(card => cardInSet(card, PROMOTIONAL_SET)).length, 377);
  assert.deepEqual(release.subsets, {'Movie 9':22, 'Cosmic Anthology':3, 'Irwin Toys':25});
  assert.deepEqual(release.subsetTotals, {'Movie 9':36, 'Cosmic Anthology':3, 'Irwin Toys':31});
  for (const [name, config] of Object.entries(subsets)) {
    assert.deepEqual(subsetCollections[name], config);
    assert.ok(!browser.some(set => set.name === name));
    assert.equal(supplied.filter(card => card.set === name).length, release.subsets[config.category]);
    assert.equal(catalog.filter(card => card.set === name).length, release.subsetTotals[config.category]);
    assert.equal(catalogRoute(setPath(name), catalog).set, name);
    for (const card of supplied.filter(card => card.set === name)) {
      assert.equal(promoCategory(card), config.category);
      assert.ok(cardInSet(card, PROMOTIONAL_SET));
      assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
      assert.equal(card.sourceNumber.toLowerCase(), card.number.toLowerCase());
    }
  }
  const numbers = name => catalog.filter(card => card.set === name).map(card => card.number);
  assert.deepEqual(numbers('Movie 9: Bojack Unbound'), Array.from({length:36}, (_,i) => String(i+1)));
  assert.deepEqual(numbers('Irwin Toys'), Array.from({length:31}, (_,i) => 'IR'+(i+3)));
  assert.deepEqual(numbers('Cosmic Anthology'), ['CA24','CA25','CA26']);
});

test('all 50 cards round-trip through saved deck codes', async () => {
  for (const card of supplied) {
    const deck = createDeck();
    addCard(deck, card);
    const decoded = await decodeDeck(await encodeDeck(deck), catalog);
    assert.deepEqual(decoded.cards, deck.cards);
    assert.deepEqual(decoded.personalities, deck.personalities);
  }
});

test('reviewed rules retain conditional limits, timing, replacement exclusions and original print provenance', () => {
  const named = name => supplied.find(card => card.name === name);
  for (const [name, personality] of [['Stop Fighting','Bulma'],["Gohan's Nimbus Cloud",'Gohan']]) {
    const card = named(name);
    assert.deepEqual(card.conditionalDeckLimit, {limit:1, unlessMainPersonality:personality});
    assert.equal(card.deckLimit, undefined);
    assert.ok(card.rules.startsWith(`Limit 1 per deck unless ${personality} is your MP.`));
  }
  assert.match(named('Excitement').rules, /^POWER: Use during Combat in place of an attack\./);
  assert.equal(named('Pose with Style').deckLimit, 1);
  assert.match(named('Pose with Style').rules, /cannot do this for a restricted Setup or a Setup limited to 1 per deck/);
  assert.match(named('Ingrain in the Membrane').rules, /cannot save the attached card when it is discarded or banished after use/);
  assert.equal(named('Releasing the Sword').deckLimit, 1);
  assert.match(named('Releasing the Sword').rules, /Banish after use\.$/);
  assert.match(named("Trunks' Back Bash").rules, /HIT: If Trunks performed this attack/);
  assert.equal(supplied.filter(card => card.rarity === 'Promo' && card.rarityStars === 2).length, 50);
  assert.ok(supplied.every(card => card.width === 1060 && card.height === 1484));
  assert.equal(supplied.filter(card => card.type === 'Main Personality').length, 0);
  assert.equal(manifest.newIllustrations, 48);
  assert.equal(manifest.restoredOriginalIllustrations, 2);
  assert.equal(manifest.originalPrintingReferences, 50);
});

test('all 100 lossless exports retain the supplied hashes, cache revisions and dimensions', () => {
  assert.equal(manifest.items.length, 50);
  for (const row of manifest.items) {
    const card = supplied.find(card => card.id === row.id);
    assert.equal(row.exports.length, 2);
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
      assert.deepEqual(item.size, download ? [2120,2968] : [1060,1484]);
    }
  }
});

test('all 375 supplied files including 50 original scans retain their exact bytes', () => {
  assert.equal(archive.originalZIPsha256, release.originalZIPsha256);
  assert.equal(archive.members.length, 375);
  assert.equal(archive.archiveMembers, 375);
  assert.ok(archive.members.every(item => item.origin === 'supplied ZIP'));
  for (const item of archive.members) {
    const relative = item.name.replace(/^DBZ-Physical-Promos-04\//, '');
    const path = relative.startsWith('display/') ? 'public/assets/cards/' + relative.slice(8)
      : relative.startsWith('downloads/') ? 'public/assets/cards/' + relative
      : release.sourceRoot + '/' + relative;
    const bytes = beforeArtworkQC(path);
    assert.equal(hash(bytes), item.sha256, path);
    assert.equal(bytes.length, item.bytes, path);
  }
  assert.equal(archive.members.filter(item => item.name.includes('/native/masters/') && item.name.endsWith('.svg')).length, 50);
  assert.equal(archive.members.filter(item => item.name.includes('/sources/original-printings/')).length, 50);
});
