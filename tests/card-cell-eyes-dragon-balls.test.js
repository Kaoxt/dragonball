import {beforeKidBuuLogoFile} from './helpers/pre-kid-buu-logo.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {cardFromPath, cardPath} from '../public/cards/card-links.js';
import {isHiTech, finishForImage} from '../public/card-surface.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {beforeCellEyesAndStarsFile} from './helpers/pre-cell-eyes-dragon-balls.js';
import {beforeKidBuuCompletionFile} from './helpers/pre-kid-buu-completion.js';
import {previousArray} from './helpers/pre-fusion-001-050.js';
import handoff from '../tools/card-corrections/v3-cell-eyes-dragon-balls-20261205/publish-manifest.json' with {type:'json'};
import eyes from '../tools/card-corrections/v3-cell-hi-tech-eyes-20261204/release.json' with {type:'json'};
import stars from '../tools/card-corrections/v3-cell-eyes-dragon-balls-20261205/audit/dragon-balls/release.json' with {type:'json'};

const catalog = previousArray('public/cards/catalog.js', beforeKidBuuCompletionFile);
const base = 'tools/card-corrections/v3-cell-eyes-dragon-balls-20261205';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const updated = new Map(handoff.cards.map(card => [card.id,card]));

test('the 27 approved image replacements preserve catalog membership, gameplay, card routes and deck codes', async () => {
  const original = previousArray('public/cards/catalog.js', beforeCellEyesAndStarsFile);
  assert.equal(updated.size, 27);
  const numberedDragonBalls = original.filter(card => card.type === 'Dragon Ball' && / [356]$/.test(card.name));
  assert.deepEqual(new Set(stars.cards.map(card => card.id)), new Set(numberedDragonBalls.map(card => card.id)));
  assert.deepEqual(catalog, original.map(card => {
    const edit = updated.get(card.id);
    if (!edit) return card;
    const revised = {...card};
    for (const item of edit.images) {
      assert.equal(card[item.field], item.before_url);
      revised[item.field] = item.after_url;
    }
    assert.equal(cardFromPath(cardPath(revised), catalog)?.id, card.id);
    return revised;
  }));
  for (const card of original.filter(card => updated.has(card.id))) {
    const deck = createDeck();
    if (isHiTech(card)) deck.personalities[card.level - 1] = snapshot(card);
    else deck.cards = [{...snapshot(card), qty:1}];
    const decoded = await decodeDeck(await encodeDeck(deck), catalog);
    const restored = isHiTech(card) ? decoded.personalities[card.level - 1] : decoded.cards[0];
    const current = catalog.find(c => c.id === card.id);
    assert.equal(restored.id, current.id);
    assert.equal(restored.image, current.image);
  }
});

test('both resolutions of every corrected card match the source and have a verified historical image', () => {
  for (const card of updated.values()) {
    assert.deepEqual(card.images.map(item => item.field), ['image','downloadImage']);
    for (const item of card.images) {
      assert.equal(item.after_url, item.destination.slice('public'.length) + '?v=' + item.sha256.slice(0,12));
      const bytes = beforeKidBuuLogoFile(item.destination);
      assert.equal(digest(bytes), item.sha256, item.destination);
      const oldPath = 'public' + item.before_url.split('?')[0];
      assert.equal(digest(beforeCellEyesAndStarsFile(oldPath)), item.before_sha256, oldPath);
      assert.equal(bytes.toString('ascii',8,16), 'WEBPVP8L');
      assert.equal(bytes[20], 47);
      const bits = bytes.readUInt32LE(21);
      assert.deepEqual([1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)], item.size);
      assert.deepEqual(item.size, item.field === 'image' ? [1060,1484] : [2120,2968]);
    }
  }
});

test('the ten Cell Hi-Techs retain their finish and the 17 star corrections resolve to the approved native masters', () => {
  assert.deepEqual(eyes.cards.map(card => Number(card.number)), Array.from({length:10}, (_, i) => 191+i));
  for (const source of eyes.cards) {
    const card = catalog.find(c => c.id === source.id);
    assert.equal(card.set, 'Cell Saga');
    assert.ok(isHiTech(card));
    for (const exportRow of source.exports) {
      assert.equal(finishForImage(card[exportRow.field])?.id, card.id);
      assert.equal(exportRow.changed_pixels_outside_background, 0);
      assert.equal(exportRow.changed_native_ui_pixels, 0);
    }
    assert.equal(digest(readFileSync(source.native)), source.native_sha256);
  }
  assert.equal(stars.cards.length, 17);
  for (const source of stars.cards) {
    const card = catalog.find(c => c.id === source.id);
    assert.equal(card.type, 'Dragon Ball');
    assert.ok([3,5,6].includes(source.star_count));
    assert.equal(Number(card.name.split(' ').at(-1)), source.star_count);
    const native = path.join(base, updated.get(card.id).native_source);
    assert.equal(digest(readFileSync(native)), source.portable_native_sha256);
    for (const item of source.exports) {
      assert.ok(item.changed_pixels > 0);
      assert.equal(item.pixels_changed_outside_star_delta, 0);
    }
  }
});
