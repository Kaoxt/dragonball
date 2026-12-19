import {beforeStarburst} from './helpers/pre-gt-inline-starburst.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from './helpers/pre-super17-130-150.js';
import {catalog as previousCatalog} from './helpers/pre-super17-080-129.js';
import review from '../tools/card-corrections/v3-super17-080-129-print-review/review.json' with {type: 'json'};

const hash = data => createHash('sha256').update(data).digest('hex');
const byId = new Map(review.map(row => [row.id, row]));

test('Super 17 #80–129 change only the two reviewed image links for each card', () => {
  const numbers = Array.from({length: 50}, (_, i) => String(80 + i).padStart(3, '0'));
  assert.deepEqual(review.map(row => row.code), numbers);
  const expected = previousCatalog.map(card => {
    const row = byId.get(card.id);
    if (!row) return card;
    const next = {...card};
    for (const [field, image] of Object.entries(row.exports)) {
      assert.equal(card[field], image.before, row.code);
      next[field] = image.after;
    }
    return next;
  });
  assert.deepEqual(catalog, expected);
  const updated = catalog.filter(card => byId.has(card.id));
  assert.equal(updated.length, 50);
  assert.equal(updated.filter(card => card.gtBacker).length, 8);
  assert.equal(updated.filter(card => card.type === 'Main Personality').length, 11);
});

test('50 editable illustrations and 100 lossless fronts match their reviewed checksums', () => {
  for (const row of review) {
    assert.equal(hash(readFileSync(row.nativeArt)), row.artSha256, row.code);
    for (const [field, image] of Object.entries(row.exports)) {
      const bytes = beforeStarburst('public' + image.after.split('?')[0]);
      assert.equal(hash(bytes), image.sha256, row.code);
      assert.ok(image.after.endsWith('?v=' + image.sha256.slice(0, 12)));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      const scale = field === 'image' ? 1 : 2;
      assert.deepEqual([(packed & 16383) + 1, ((packed >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
      assert.equal(image.changedOutsideArtwork, 0);
      const [left, top, right, bottom] = image.bounds;
      assert.ok(left >= 14 * scale - 1 && top >= 146 * scale - 1);
      assert.ok(right <= 1047 * scale + 1 && bottom <= 852 * scale + 1);
      assert.ok(image.changedPixels > 0);
    }
  }
});
