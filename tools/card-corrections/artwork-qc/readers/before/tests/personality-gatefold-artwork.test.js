import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousCatalog} from './helpers/pre-buu-hi-tech-powers.js';
import {catalog as previous} from './helpers/pre-portrait-gatefold.js';
import {finishForImage} from '../public/card-surface.js';
import release from '../tools/card-corrections/portrait-gatefold-20261212/verification.json' with {type: 'json'};
const catalog = previousCatalog();

test('the portrait release changes only the reviewed images at both resolutions', () => {
  const updates = new Map(release.cards.map(card => [card.id, card]));
  assert.equal(updates.size, 28);
  let count = 0;
  const expected = previous.map(card => {
    const patch = updates.get(card.id);
    if (!patch) return card;
    const revised = {...card};
    for (const file of patch.files) {
      assert.equal(file.before, card[file.field]);
      const bytes = readFileSync(file.path);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
      const size = bytes.readUInt32LE(21);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], file.size);
      assert.equal(file.after, file.path.slice(6) + '?v=' + file.sha256.slice(0,12));
      revised[file.field] = file.after;
      count++;
    }
    return revised;
  });
  assert.equal(count, 58);
  assert.deepEqual(catalog, expected);
});

test('the original and revised Hi-Tech images resolve to the same character', () => {
  const goku = catalog.find(card => card.id === 'majin-buu-159-goku');
  for (const suffix of ['', '-no-silhouette', '-no-silhouette-art-review']) {
    assert.equal(finishForImage('/assets/cards/majin-buu-159-goku' + suffix + '.webp')?.id, goku.id);
  }
});
