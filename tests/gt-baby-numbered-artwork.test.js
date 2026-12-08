import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog as current} from '../public/cards/catalog.js';
import {catalog, beforeNumberedBaby051100} from './helpers/pre-numbered-baby-051-100.js';
import nextRelease from '../tools/card-corrections/v3-gt-baby-numbered-051-100/release.json' with {type:'json'};
import {catalog as previous, beforeNumberedBaby} from './helpers/pre-numbered-baby.js';
import release from '../tools/card-corrections/v3-gt-baby-numbered-001-050/release.json' with {type:'json'};

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('numbered Baby artwork replaces only the eight reviewed image references', () => {
  const expected = structuredClone(previous);
  assert.deepEqual(release.cards.map(card => card.number), [15, 41, 42, 49]);
  for (const card of release.cards) {
    const entry = expected.find(item => item.id === card.id);
    assert.deepEqual(card.exports.map(row => row.field), ['image', 'downloadImage']);
    for (const row of card.exports) {
      const url = row.path.slice('public'.length);
      assert.equal(entry[row.field], url + '?v=' + row.before.slice(0, 12));
      assert.equal(digest(beforeNumberedBaby(row.path)), row.before);
      const front = readFileSync(row.path);
      assert.equal(digest(front), row.sha256);
      assert.equal(front.toString('ascii', 8, 16), 'WEBPVP8L');
      const size = front.readUInt32LE(21);
      assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [row.width, row.height]);
      entry[row.field] = url + '?v=' + row.sha256.slice(0, 12);
    }
  }
  assert.deepEqual(catalog, expected);
});

test('Baby Saga #51–100 changes only the approved nine artwork pairs', () => {
  const expected = structuredClone(catalog);
  assert.deepEqual(nextRelease.cards.map(c => c.number), [51,59,73,75,76,79,93,94,97]);
  for (const card of nextRelease.cards) {
    const row = expected.find(x => x.id === card.id);
    assert.equal(row.set, 'Baby Saga');
    assert.deepEqual(card.exports.map(e => e.field), ['image', 'downloadImage']);
    for (const e of card.exports) {
      const url = e.path.slice('public'.length);
      assert.equal(row[e.field], url + '?v=' + e.before.slice(0, 12));
      assert.equal(digest(beforeNumberedBaby051100(e.path)), e.before);
      const front = readFileSync(e.path);
      assert.equal(digest(front), e.sha256);
      assert.equal(front.toString('ascii', 8, 16), 'WEBPVP8L');
      const size = front.readUInt32LE(21);
      assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [e.width, e.height]);
      row[e.field] = url + '?v=' + e.sha256.slice(0, 12);
    }
  }
  assert.deepEqual(current, expected);
});
