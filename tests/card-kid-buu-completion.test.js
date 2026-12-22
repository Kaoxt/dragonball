import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeKidBuuLogoFile, beforeKidBuuLogoHash} from './helpers/pre-kid-buu-logo.js';
import {browserSets, cardInSet, cardFromPath, cardPath, promoCategory, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import release from '../tools/card-corrections/v3-kid-buu-completion/release.json' with {type:'json'};
import {previousArray} from './helpers/pre-fusion-001-050.js';
import {beforeKidBuuCompletionFile} from './helpers/pre-kid-buu-completion.js';

import {beforeKidBuuTitleFile} from './helpers/pre-kid-buu-059-title.js';
import titleRevision from '../tools/card-corrections/v3-kid-buu-059-title/release.json' with {type:'json'};

const liveCatalog = previousArray('public/cards/catalog.js', beforeKidBuuLogoFile);
const catalog = previousArray('public/cards/catalog.js', beforeKidBuuTitleFile);
const setCards = catalog.filter(card => card.set === release.set);
const byNumber = new Map(setCards.map(card => [card.number, card]));
const additions = release.cards.map(row => byNumber.get(String(row.number)));
const numbered = Array.from({length:125}, (_, index) => String(index + 1));
const promos = Array.from({length:10}, (_, index) => 'P' + (index + 1));
const previews = Array.from({length:6}, (_, index) => 'Pre' + (index + 1));

test('Kid Buu completes the numbered set, promos and GT previews with distinct routes and permanent deck IDs', async () => {
  assert.deepEqual(setCards.map(card => card.number), [...numbered, ...promos, ...previews]);
  assert.deepEqual(release.cards.map(row => String(row.number)), [...numbered.slice(100), ...promos, ...previews]);
  const previous = previousArray('public/cards/catalog.js', beforeKidBuuCompletionFile);
  const previousIDs = previousArray('public/decks/code-card-ids.js', beforeKidBuuCompletionFile);
  assert.deepEqual(catalog.slice(0, previous.length + additions.length), [...previous, ...additions]);
  assert.deepEqual(codeCardIds.slice(0, previousIDs.length + additions.length), [...previousIDs, ...release.cards.map(row => row.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const set = browserSets(catalog).find(item => item.name === release.set);
  assert.equal(set.count, 141);
  const paths = new Set();
  for (const card of additions) {
    const segment = /^\d+$/.test(card.number) ? card.number.padStart(3,'0') : card.number.toLowerCase();
    const route = set.path + segment;
    paths.add(route);
    assert.equal(cardPath(card), route);
    assert.equal(cardFromPath(route,catalog), card);
    const isPromo = promos.includes(card.number);
    const isPreview = previews.includes(card.number);
    assert.equal(cardInSet(card,PROMOTIONAL_SET), isPromo || isPreview);
    assert.equal(promoCategory(card), isPromo ? 'Kid Buu Saga Promos' : isPreview ? 'GT Previews' : '');
    if (isPreview) assert.equal(card.subset, 'GT Preview');
    const deck = createDeck();
    if (card.type === 'Main Personality') deck.personalities[card.level - 1] = snapshot(card);
    else if (card.type === 'Sensei') deck.sensei = snapshot(card);
    else deck.cards = [{...snapshot(card), qty:1}];
    const decoded = await decodeDeck(await encodeDeck(deck), catalog);
    for (const key of ['cards','personalities','sensei']) assert.deepEqual(decoded[key], deck[key]);
  }
  assert.equal(paths.size, 41);
});

test('Kid Buu 59 has a centered two-line title in both published image sizes', () => {
  const route = '/cards/kid-buu-saga/059';
  const card = cardFromPath(route, liveCatalog);
  const prior = cardFromPath(route, catalog);
  assert.equal(card.id, titleRevision.card_id);
  assert.equal(titleRevision.title_lines.join(' '), card.name);

  const source = readFileSync(titleRevision.native);
  assert.equal(createHash('sha256').update(source).digest('hex'), titleRevision.native_sha256);
  const bounds = titleRevision.bounds_xywh;
  for (const [index, text] of titleRevision.title_lines.entries()) {
    const id = 'card-title-line-' + (index + 1);
    const group = source.toString().match(new RegExp('<[^<>]* id="' + id + '"[^<>]*>'))?.[0];
    assert.ok(group?.includes('aria-label="' + text + '"'));
    const [x, y, width, height] = bounds[id];
    assert.ok(Math.abs(x + width / 2 - 529.5) < 0.01);
    assert.ok(y >= 12 && y + height <= 146);
  }
  assert.equal(titleRevision.title_lines.length, 2);
  const [first, second] = [bounds['card-title-line-1'], bounds['card-title-line-2']];
  assert.ok(second[1] > first[1] + first[3]);

  const expected = {...prior};
  assert.deepEqual(titleRevision.exports.map(row => row.field), ['image', 'downloadImage']);
  for (const row of titleRevision.exports) {
    const bytes = beforeKidBuuLogoFile(row.path);
    const hash = createHash('sha256').update(bytes).digest('hex');
    assert.equal(hash, row.sha256);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
    const dimensions = bytes.readUInt32LE(21);
    assert.deepEqual([1 + (dimensions & 0x3fff), 1 + ((dimensions >>> 14) & 0x3fff)], row.size);
    assert.deepEqual(row.size, row.field === 'image' ? [1060, 1484] : [2120, 2968]);
    assert.equal(row.pixels_changed_outside_title_ink, 0);
    expected[row.field] = row.path.slice('public'.length) + '?v=' + hash.slice(0, 12);
  }
  assert.deepEqual(card, expected);
});

test('all 82 finished card images retain the original lossless bytes, size and cache revision', () => {
  for (const [i,row] of release.cards.entries()) {
    const card = additions[i];
    assert.equal(row.id, card.id);
    assert.deepEqual([card.width,card.height],[1060,1484]);
    for (const [field,directory,scale] of [['image','/assets/cards/',1],['downloadImage','/assets/cards/downloads/',2]]) {
      const filename = directory + row.id + '.webp';
      assert.equal(card[field], filename + '?v=' + row[field].slice(0,12));
      const image = beforeArtworkQC('public' + filename);
      assert.equal(beforeKidBuuLogoHash(image),row[field],filename);
      assert.equal(image.toString('ascii',8,16),'WEBPVP8L');
      assert.equal(image[20],47);
      const bits = image.readUInt32LE(21);
      assert.deepEqual([(bits & 0x3fff)+1,((bits >>> 14) & 0x3fff)+1],[1060*scale,1484*scale]);
    }
  }
});

test('printed stages, Sensei capacities, rarity stars, source titles and rulings survive import', () => {
  const personalities = additions.filter(card => card.type === 'Main Personality');
  assert.deepEqual(personalities.map(card => [card.number,card.level,card.pur]), [
    ['101',1,2],['104',1,2],['105',4,6],['106',5,8],['121',3,5],['122',2,3],['Pre5',1,2]
  ]);
  for (const card of personalities) assert.deepEqual(powerChart(snapshot(card)), [...card.powerStages].reverse());
  assert.deepEqual(powerChart(snapshot(byNumber.get('104'))), [0,...Array(10).fill('Z')]);
  assert.equal(byNumber.get('106').powerStages[2], 13500000);
  const sensei = additions.filter(card => card.type === 'Sensei');
  assert.deepEqual(sensei.map(card => [card.name,card.senseiDeckSize]), [['Goku Sensei',10],['Piccolo Sensei',6]]);
  assert.deepEqual(additions.filter(card => card.rarity === 'Ultra Rare').map(card => [card.number,card.rarityStars]), [['124',6],['125',6]]);
  assert.deepEqual(previews.map(number => byNumber.get(number).rarityStars), [1,1,3,3,5,5]);
  assert.equal(byNumber.get('101').name, 'Gohan, the Bookworm');
  assert.equal(byNumber.get('118').name, 'Saiyan Handstand');
  assert.equal(byNumber.get('Pre1').name, "Trunks' Aerial Kick");
  for (const number of ['105','106']) assert.match(byNumber.get(number).rules, /Majin Buu, Kid Buu/);
  assert.match(byNumber.get('107').rules, /Majin Buu, Prepped Crash/);
  for (const number of ['109','P6']) assert.match(byNumber.get(number).rules, /^Limit 1 per deck\./);
  assert.match(byNumber.get('109').rules, /Banish after use\./);
  assert.match(byNumber.get('122').rules, /opponent plays an Event/);
  assert.match(byNumber.get('123').rules, /opponent has more Drills/);
});
