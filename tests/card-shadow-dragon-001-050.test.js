import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from '../public/cards/catalog.js';
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as priorCatalog, previousArray} from './helpers/pre-shadow-dragon-001-050.js';
import additions from '../tools/card-corrections/v3-shadow-dragon-001-050/site/catalog-additions.json' with {type: 'json'};
import assets from '../tools/card-corrections/v3-shadow-dragon-001-050/site/asset-files.json' with {type: 'json'};
import printReview from '../tools/card-corrections/v3-shadow-dragon-001-050/print-review.json' with {type: 'json'};
import sources from '../tools/card-templates/v3/shadow-dragon-001-050/editable/cards.json' with {type: 'json'};

const setName = 'Shadow Dragon Saga';
const batch = catalog.filter(card => card.set === setName);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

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
  const files = new Map(assets.map(file => [file.source, file]));
  assert.equal(assets.length, 100);
  assert.equal(files.size, 100);
  assert.equal(sources.length, 50);
  assert.equal(printReview.length, 50);
  for (const [index, card] of batch.entries()) {
    const source = sources[index];
    const print = printReview[index];
    const audit = JSON.parse(readFileSync('tools/card-corrections/v3-shadow-dragon-001-050/' + print.export_proof));
    assert.equal(source.id, card.id);
    assert.equal(audit.id, card.id);
    assert.equal(print.title, card.name);
    const root = 'tools/card-templates/v3/shadow-dragon-001-050/editable/';
    assert.equal(digest(readFileSync(root + source.svg)), audit.svg_sha256, card.id);
    assert.equal(digest(readFileSync(root + source.artwork_path)), audit.art_sha256, card.id);
    for (const [field, scale, reviewed] of [['image', 1, print.display_sha256], ['downloadImage', 2, print.download_sha256]]) {
      const [path, version] = card[field].split('?v=');
      const asset = files.get('public' + path);
      assert.equal('/' + asset.destination, path);
      assert.equal(asset.sha256, reviewed);
      assert.equal(version, reviewed.slice(0, 12));
      const bytes = readFileSync(asset.source);
      assert.equal(digest(bytes), reviewed, card.id);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([1 + (packed & 16383), 1 + ((packed >>> 14) & 16383)], [1060 * scale, 1484 * scale]);
    }
  }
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
