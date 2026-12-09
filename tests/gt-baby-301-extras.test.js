import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from './helpers/pre-dbz-hi-tech-backgrounds.js';
import {catalog as before} from './helpers/pre-baby-301-extras-reviewed.js';
import release from '../tools/card-corrections/v3-baby-301-extras-reviewed/release.json' with {type:'json'};
import review from '../tools/card-corrections/v3-baby-301-extras-reviewed/review.json' with {type:'json'};

test('Baby Saga #301 and the 49 playable extras match the reviewed release', () => {
  const edits = new Map(release.map(row => [row.id, row]));
  assert.equal(edits.size, 18);
  assert.equal(release.filter(card => card.art).length, 17);
  assert.equal(release.filter(card => card.edits.rules).length, 13);
  const expected = before.map(card => {
    const change = edits.get(card.id);
    if (!change) return card;
    return {...card, ...change.edits, ...Object.fromEntries(change.images.map(img => [img.field, img.after]))};
  });
  assert.deepEqual(catalog, expected);
  assert.equal(new Set(review.map(row => row.id)).size, 50);
  const byId = new Map(catalog.map(c => [c.id, c]));
  for (const row of review) {
    const card = byId.get(row.id);
    for (const [field, sha] of Object.entries(row.images)) {
      const [path, tag] = card[field].split('?v=');
      const data = readFileSync(new URL('../public' + path, import.meta.url));
      assert.equal(createHash('sha256').update(data).digest('hex'), sha, card.id);
      assert.equal(tag, sha.slice(0, 12));
      assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8L');
      const size = data.readUInt32LE(21);
      const scale = field.toLowerCase().includes('download') ? 2 : 1;
      assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [card.width * scale, card.height * scale]);
    }
    if (row.code === 'P4') assert.equal(card.printedCost, 4);
    if (row.code === '301') assert.equal(card.rules, '');
  }
});
