import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog as before} from './helpers/pre-dbz-hi-tech-backgrounds.js';
import {catalog} from './helpers/pre-gt-op2-super17.js';
import {isHiTech, finishForImage} from '../public/card-surface.js';
import release from '../tools/card-corrections/dbz-hi-tech-no-silhouettes/release.json' with {type: 'json'};

test('only the two image URLs of the 57 reviewed Z Hi-Tech personalities change', () => {
  const edits = new Map(release.cards.map(card => [card.id, card]));
  const zSets = new Set(Object.keys(release.sets));
  assert.equal(edits.size, 57);
  assert.deepEqual(new Set(before.filter(card => zSets.has(card.set) && isHiTech(card)).map(card => card.id)), new Set(edits.keys()));
  const expected = before.map(original => {
    const row = edits.get(original.id);
    if (!row) return original;
    const revised = {...original};
    assert.deepEqual(row.exports.map(item => item.field), ['image', 'downloadImage']);
    for (const item of row.exports) {
      assert.equal(item.before_url, original[item.field]);
      revised[item.field] = item.after_url;
    }
    return revised;
  });
  assert.deepEqual(catalog, expected);
});

test('every lossless export has the reviewed dimensions, checksum and Hi-Tech finish', () => {
  for (const card of release.cards) {
    for (const item of card.exports) {
      const bytes = beforeArtworkQC(item.after);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const size = bytes.readUInt32LE(21);
      assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], item.size);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), item.after_sha256);
      assert.equal(finishForImage(item.after_url)?.id, card.id);
      assert.equal(finishForImage(item.before_url)?.id, card.id);
      assert.equal(item.changed_outside_allowed, 0);
    }
  }
});
