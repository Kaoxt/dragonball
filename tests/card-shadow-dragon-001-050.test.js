import assert from 'node:assert/strict';
import {verifyShadowDragonArt} from './helpers/verify-shadow-dragon-art.js';
import test from 'node:test';
import {catalog, previousArray as throughFirstBatch} from './helpers/pre-shadow-dragon-051-100.js';
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as priorCatalog, previousArray} from './helpers/pre-shadow-dragon-001-050.js';
import additions from '../tools/card-corrections/v3-shadow-dragon-001-050/site/catalog-additions.json' with {type: 'json'};
import assets from '../tools/card-corrections/v3-shadow-dragon-001-050/site/asset-files.json' with {type: 'json'};
import printReview from '../tools/card-corrections/v3-shadow-dragon-001-050/print-review.json' with {type: 'json'};
import sources from '../tools/card-templates/v3/shadow-dragon-001-050/editable/cards.json' with {type: 'json'};

const codeCardIds = throughFirstBatch('public/decks/code-card-ids.js');
const setName = 'Shadow Dragon Saga';
const batch = catalog.filter(card => card.set === setName);

test('Shadow Dragon #1–50 append their supplied catalog rows and permanent deck IDs in order', () => {
  const ids = additions.map(card => card.id);
  assert.deepEqual(batch, additions);
  assert.deepEqual(catalog, [...priorCatalog, ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.deepEqual(batch.map(card => card.number), Array.from({length: 50}, (_, i) => String(i + 1)));
  assert.equal(new Set(catalog.map(card => card.id)).size, catalog.length);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const set = browserSets(catalog).find(set => set.name === setName);
  assert.equal(set.series, 'Dragon Ball GT');
  assert.equal(set.count, 50);
  assert.equal(set.directoryReady, true);
  assert.match(set.image, /^\/assets\/sets\/shadow-dragon-saga-emblem\.svg\?v=/);
  for (const card of batch) {
    assert.equal(card.rarity, 'Common');
    assert.equal(card.status, 'Ready');
    assert.equal(catalogRoute(cardPath(card), catalog).card, card);
  }
});

test('all Shadow Dragon display fronts, downloads and editable artwork agree with the print review', () => {
  verifyShadowDragonArt({
    batch, assets, sources, printReview,
    reviewRoot: 'tools/card-corrections/v3-shadow-dragon-001-050',
    editableRoot: 'tools/card-templates/v3/shadow-dragon-001-050/editable'
  });
});

test('Shadow Dragon keeps the printed stage slots, Named and Styled Backers, and Expanded CRD entries', () => {
  const get = n => batch.find(card => card.number === String(n));
  const backers = batch.filter(card => card.gtBacker);
  assert.equal(backers.length, 13);
  for (const {gtBacker: backer} of backers) {
    assert.equal(backer.verified, true);
    assert.equal(backer.native.pur.text, String(backer.pur));
    assert.equal(backer.native.power.text, backer.power.rules);
    assert.deepEqual(backer.native.stages.map(stage => stage.text), backer.stages.map(n => n.toLocaleString('en-US')));
  }
  assert.deepEqual(get(45).gtBacker.stages, [6500000, 6400000, 10000000, 6200000, 11000000, 11500000]);
  const system = createBackerSystem(catalog);
  const goku = catalog.find(card => card.gtHiTech?.character.toLowerCase() === 'goku');
  assert.ok(goku);
  assert.doesNotThrow(() => system.resolve(goku, get(35), 'Blue'));
  assert.doesNotThrow(() => system.resolve(goku, get(11), 'Black'));
  assert.equal(system.eligible(goku, get(11), 'Blue'), false);
  assert.equal(system.eligible(goku, get(45), 'Black'), false);
  for (const card of [get(38), get(39)]) {
    assert.deepEqual([card.type, card.alignment, card.level], ['Main Personality', 'Villain', 1]);
    assert.deepEqual(powerChart({id: card.id}), [...card.powerStages].reverse());
  }
  assert.deepEqual([get(30).dragonBallNumber, get(31).dragonBallNumber], [1, 2]);
  assert.deepEqual(batch.filter(card => card.crdReview.card_specific_clarifications.length).map(card => card.number), ['10', '17', '34']);
  assert.ok(!get(17).starburst);
});
