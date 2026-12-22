import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {catalog, previousArray as beforeFourthBatch} from './helpers/pre-shadow-dragon-151-200.js';
const codeCardIds = beforeFourthBatch('public/decks/code-card-ids.js');
import {cardPath, catalogRoute} from '../public/cards/card-links.js';
import {finishForImage} from '../public/card-surface.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {catalog as previous, previousArray} from './helpers/pre-gt-artwork-review-49.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = 'tools/card-corrections/gt-artwork-review-49';
const read = file => JSON.parse(readFileSync(new URL('../' + directory + '/' + file, import.meta.url)));
const patches = read('site/catalog-image-patch.json');
const review = read('verification.json');
const parent = read('parent/records.json');
const changes = new Map(patches.map(p => [p.id,p]));
const current = new Map(catalog.map(c => [c.id,c]));

test('49 reviewed GT corrections preserve the existing card data and restore the three archived promo baselines', () => {
  assert.deepEqual(parent.map(c => c.number), ['P1','OP17','OP30']);
  const expected = [...previous, ...parent].map(card => {
    const next = {...card};
    for (const [field, change] of Object.entries(changes.get(card.id)?.fields || {})) {
      assert.equal(card[field], change.before, card.id);
      next[field] = change.after;
    }
    return next;
  });
  assert.equal(changes.size, 49);
  assert.deepEqual(catalog, expected);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...parent.map(c => c.id)]);
  assert.equal(current.size, catalog.length);
  const setCounts = {};
  for (const patch of patches) {
    const card = current.get(patch.id);
    assert.equal(catalogRoute(cardPath(card),catalog).card, card);
    setCounts[card.set] = (setCounts[card.set] || 0) + 1;
  }
  assert.deepEqual(setCounts, {'Baby Saga':36, 'Super 17 Saga':10, 'Shadow Dragon Saga':3});
});

test('regular and foil controls resolve the reviewed files, including the five foil-only corrections', () => {
  const foilOnly = patches.filter(p => !p.fields.image);
  assert.equal(foilOnly.length,5);
  const foils = patches.filter(p => p.fields.foilImage);
  assert.equal(foils.length,8);
  for (const p of foils) {
    const card = current.get(p.id);
    for (const url of [card.image,card.downloadImage]) assert.equal(finishForImage(url)?.id, card.id);
    for (const url of [card.foilImage,card.foilDownloadImage]) {
      assert.equal(finishForImage(url),null,'A finished foil bypasses the animated renderer');
      assert.equal(finishForImage(url,undefined,{includePrinted:true})?.id,card.id);
    }
    for (const change of Object.values(p.fields)) {
      assert.equal(finishForImage(change.before,undefined,{includePrinted:true})?.id,card.id);
    }
    assert.equal(finishDownload(card,'regular').href,card.downloadImage);
    assert.equal(finishDownload(card,'foil').href,p.fields.foilDownloadImage.after);
  }
  const stars = review.cards.find(c => c.id === 'super-17-036-red-cracked-balls');
  assert.match(stars.artist_brief, /28 duplicate SVG stars/);
  assert.equal(review.cards.filter(c => c.master).length,44);
});

test('the batch audit verifies both sizes, all changed pixels and the editable layers for all 49 cards', () => {
  const output = execFileSync(process.env.ARTWORK_PYTHON || 'python3',
    [
      'tools/deployment/check-artwork-batch.py', '--image-patch', directory,
      '--before', 'tools/card-corrections/artwork-qc/integration-files.json',
      '--before', 'tools/card-corrections/solid-starbursts-161/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-unreleased-7-r02/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-50-r04/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-78/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-op60-r2/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-gt-83/integration-files.json',
      '--before', 'tools/card-corrections/gt-inline-starburst/integration-files.json',
      '--before', 'tools/card-corrections/v3-league-final-40/integration-files.json',
      '--before', 'tools/card-corrections/majin-buu-116-cel-shading/integration-files.json',
      '--before', 'tools/card-corrections/v3-cosmic-anthology-completion/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-50-op37-gold/integration-files.json',
      '--before', 'tools/card-corrections/v3-lost-episodes-completion/integration-files.json',
      '--before', 'tools/card-corrections/v3-lost-episodes-trunks-153-p5/integration-files.json',
      '--before', 'tools/card-corrections/v3-lost-episodes-101-150/integration-files.json',
      '--before', 'tools/card-corrections/v3-lost-episodes-051-100/integration-files.json',
      '--before', 'tools/card-corrections/v3-lost-episodes-001-050/integration-files.json',
      '--before', 'tools/card-corrections/z-hi-tech-paint-repair/integration-files.json',
      '--before', 'tools/card-corrections/buu-open-portraits/integration-files.json',
      '--before', 'tools/card-corrections/buu-hi-tech-powers/integration-files.json',
      '--before', 'tools/card-corrections/portrait-gatefold-20261212/integration-files.json',
      '--before', 'tools/card-corrections/shadow-dragon-complete-emblem/integration-files.json',
      '--before', 'tools/card-corrections/gt-hi-tech-artwork-61/integration-files.json'
    ], {cwd:root,encoding:'utf8'});
  assert.match(output,/Verified 49 card IDs, 104 lossless exports, 5 foil masks/);
});
