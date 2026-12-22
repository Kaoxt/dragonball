import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeBaby001050File} from './helpers/pre-baby-001-050.js';
const beforeBabyArray = path => {
  const text = beforeBaby001050File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
const catalog = beforeBabyArray('public/cards/catalog.js');
import {browserSets, cardInSet, cardPath, catalogRoute, promoCategory, PROMOTIONAL_SET, setPath, subsetCollections} from '../public/cards/card-links.js';
const codeCardIds = beforeBabyArray('public/decks/code-card-ids.js');
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {powerChart} from '../public/personality-power.js';
import {addCard, createDeck, snapshot} from '../public/decks/store.js';
import {beforePhysicalPromos05File} from './helpers/pre-physical-promos-05.js';
import release from '../tools/card-corrections/v3-physical-promos-05/release.json' with {type:'json'};
import archive from '../tools/card-corrections/v3-physical-promos-05/package-index.json' with {type:'json'};
import supplied from '../tools/card-templates/v3/physical-promos-05/catalog-import.json' with {type:'json'};
import suppliedIDs from '../tools/card-templates/v3/physical-promos-05/deck-code-ids.json' with {type:'json'};
import subsets from '../tools/card-templates/v3/physical-promos-05/subset-collections.json' with {type:'json'};
import manifest from '../tools/card-templates/v3/physical-promos-05/manifest.json' with {type:'json'};

import coverage from '../tools/card-templates/v3/physical-promos-05/checklist-coverage.json' with {type:'json'};
import earthReference from '../tools/card-templates/v3/physical-promos-05/sources/earth-dragon-ball-reference.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousArray = path => {
  const text = beforePhysicalPromos05File(path).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};

test('26 exact supplied rows extend the catalog and permanent IDs without changing existing cards', () => {
  const previous = previousArray('public/cards/catalog.js');
  const previousIDs = previousArray('public/decks/code-card-ids.js');
  assert.equal(previous.length, 2177);
  assert.equal(hash(JSON.stringify(previous)), release.existingCatalogSha256);
  assert.equal(previousIDs.length, 1395);
  assert.equal(supplied.length, 26);
  assert.deepEqual(catalog, [...previous, ...supplied]);
  assert.deepEqual(codeCardIds, [...previousIDs, ...suppliedIDs]);
  assert.deepEqual(suppliedIDs, supplied.map(card => card.id));
  assert.equal(new Set(catalog.map(card => card.id)).size, 2203);
  assert.equal(new Set(codeCardIds).size, 1421);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
});

test('existing promo subsets retain their URLs and reach 36 Irwin and 24 Cosmic Anthology cards', () => {
  const browser = browserSets(catalog);
  assert.equal(browser.find(set => set.name === PROMOTIONAL_SET).count, 403);
  assert.equal(catalog.filter(card => cardInSet(card, PROMOTIONAL_SET)).length, 403);
  assert.deepEqual(release.subsets, {'Irwin Toys':5, 'Cosmic Anthology':21});
  assert.deepEqual(release.subsetTotals, {'Irwin Toys':36, 'Cosmic Anthology':24});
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
  const numbers = name => catalog.filter(card => card.set === name).map(card => card.number).sort((a,b) => Number(a.replace(/\D/g,''))-Number(b.replace(/\D/g,'')));
  assert.deepEqual(numbers('Irwin Toys'), Array.from({length:36}, (_,i) => 'IR'+(i+3)));
  assert.deepEqual(numbers('Cosmic Anthology'), [4,5,6,10,11,12,...Array.from({length:18},(_,i)=>i+16)].map(n=>'CA'+n));
});

test('all 26 cards round-trip through saved deck codes and seven Personality charts survive snapshots', async () => {
  for (const card of supplied) {
    const deck = createDeck();
    addCard(deck, card);
    const decoded = await decodeDeck(await encodeDeck(deck), catalog);
    assert.deepEqual(decoded.cards, deck.cards);
    assert.deepEqual(decoded.personalities, deck.personalities);
    if (card.type === 'Main Personality') {
      assert.deepEqual(powerChart(snapshot(card)), card.powerLevels);
      assert.deepEqual(powerChart(decoded.personalities[card.level-1]), [...card.powerStages].reverse());
      assert.equal(decoded.personalities[card.level-1].level, card.level);
      assert.equal(decoded.personalities[card.level-1].pur, card.pur);
    }
  }
});

test('Personality stage counts and separate Turles powers retain their supplied mechanics', async () => {
  const oldModule = await import('data:text/javascript;base64,' + beforePhysicalPromos05File('public/personality-power.js').toString('base64'));
  for (const card of previousArray('public/cards/catalog.js').filter(card => card.type === 'Main Personality')) {
    assert.deepEqual(powerChart(card), oldModule.powerChart(card), card.id);
    assert.deepEqual(powerChart(snapshot(card)), oldModule.powerChart(snapshot(card)), card.id);
  }
  const personalities = supplied.filter(card => card.type === 'Main Personality');
  assert.equal(personalities.length, 7);
  const willow = personalities.filter(card => card.name === 'Dr. Willow');
  assert.deepEqual(willow.map(card => card.powerLevels.length), [11,12,13]);
  assert.deepEqual(willow.map(card => card.powerLevels.at(-1)), [10,110,12000]);
  assert.ok(willow.every(card => card.canWinByMPPV === false && card.pur === 3));
  const turles = personalities.filter(card => card.name.startsWith('Turles'));
  assert.equal(turles.length, 3);
  for (const card of turles) {
    assert.deepEqual(card.heritage, ['Saiyan']);
    assert.equal(card.canWinByMPPV, true);
    assert.deepEqual(card.powers.map(power => power.type), ['Constant Combat Power','Attack']);
    assert.ok(card.rules.includes(card.powers[0].text));
    assert.ok(card.rules.includes(card.powers[1].text));
  }
  assert.deepEqual(supplied.filter(card => card.width > card.height).map(card => card.name), ['Tree of Might']);
  assert.ok(supplied.every(card => card.rarity === 'Promo' && card.rarityStars === 2));
});

test('all 176 approved printings appear exactly once with their original scan and printed number', () => {
  assert.equal(coverage.approvedPrintings, 176);
  assert.equal(coverage.remainingPrintings, 0);
  assert.equal(coverage.entries.length, 176);
  assert.equal(new Set(coverage.entries.map(row => row.catalogId)).size, 176);
  for (const row of coverage.entries) {
    const matches = catalog.filter(card => card.id === row.catalogId);
    assert.equal(matches.length, 1, row.catalogId);
    assert.equal(matches[0].source, row.scan);
    assert.equal(matches[0].sourceNumber, row.printedNumber);
  }
  assert.deepEqual(coverage.entries.filter(row => row.batch === '05').map(row => row.catalogId).sort(), [...suppliedIDs].sort());
});

test('CA27 retains approved Shenron artwork and three-star geometry with its own power and footer', () => {
  const card = supplied.find(card => card.number === 'CA27');
  assert.equal(card.dragonBallNumber, 3);
  assert.equal(card.dragonBallSet, 'Earth');
  assert.equal(card.alternate, true);
  assert.match(card.rules, /Styled cards in your Life Deck without Endurance gain ENDURANCE 1/);
  assert.match(card.rules, /at least 7 life cards of damage/);
  const row = manifest.items.find(row => row.id === card.id);
  assert.equal(row.illustration.sha256, earthReference.artworkSha256);
  const svg = readFileSync(release.sourceRoot+'/'+row.native.path, 'utf8');
  for (const star of earthReference.nativeStars) {
    const tag = svg.match(new RegExp('<[^>]+id="'+star.id+'"[^>]*>'))?.[0];
    assert.ok(tag, star.id);
    for (const key of ['points','fill','transform']) assert.ok(tag.includes(key+'="'+star[key]+'"'), star.id+' '+key);
  }
  assert.equal(manifest.newIllustrations, 25);
  assert.equal(manifest.retainedApprovedIllustrations, 1);
});

test('all 52 lossless exports retain the supplied hashes, cache revisions and dimensions', () => {
  assert.equal(manifest.items.length, 26);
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
      assert.deepEqual(item.size, [card.width,card.height].map(value => value*(download ? 2 : 1)));
    }
  }
});

test('all 247 supplied files including 26 original scans retain their exact bytes', () => {
  assert.equal(archive.originalZIPsha256, release.originalZIPsha256);
  assert.equal(archive.members.length, 247);
  assert.equal(archive.archiveMembers, 247);
  assert.ok(archive.members.every(item => item.origin === 'supplied ZIP'));
  for (const item of archive.members) {
    const relative = item.name.replace(/^DBZ-Physical-Promos-05\//, '');
    const path = relative.startsWith('display/') ? 'public/assets/cards/' + relative.slice(8)
      : relative.startsWith('downloads/') ? 'public/assets/cards/' + relative
      : release.sourceRoot + '/' + relative;
    const bytes = beforeArtworkQC(path);
    assert.equal(hash(bytes), item.sha256, path);
    assert.equal(bytes.length, item.bytes, path);
  }
  assert.equal(archive.members.filter(item => item.name.includes('/native/masters/') && item.name.endsWith('.svg')).length, 26);
  assert.equal(archive.members.filter(item => item.name.includes('/sources/original-printings/')).length, 26);
});
