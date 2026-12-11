import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {catalog, beforeSuper17NextReview as readFileSync} from './helpers/pre-super17-080-129.js';
import variants from '../public/cards/super-17-051-100-artwork-variants.json' with {type: 'json'};
import review from '../tools/card-corrections/v3-super17-030-079-print-review/review.json' with {type: 'json'};
import {beforeSuper17Review, catalog as previousCatalog} from './helpers/pre-super17-030-079.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const primary = new Map(review.filter(row => !row.parent).map(row => [row.id, row]));
const alternate = new Map(review.filter(row => row.parent).map(row => [row.parent, row]));

function withReviewedImages(original, row) {
  const updated = {...original};
  for (const [field, image] of Object.entries(row.exports)) {
    assert.equal(original[field], image.before, row.code);
    updated[field] = image.after;
  }
  return updated;
}

test('the 50 Super 17 card numbers retain their printed gameplay data and two Android 17 alternates', () => {
  const expectedNumbers = Array.from({length: 50}, (_, i) => String(i + 30).padStart(3, '0'));
  assert.deepEqual([...primary.values()].map(row => row.code), expectedNumbers);
  assert.deepEqual([...alternate.values()].map(row => row.code), ['054b', '055b']);
  assert.deepEqual(review.filter(row => !row.nativeArt).map(row => row.code), ['043']);
  const expectedCatalog = previousCatalog.map(card => {
    const row = primary.get(card.id);
    return row ? withReviewedImages(card, row) : card;
  });
  assert.deepEqual(catalog, expectedCatalog);

  const path = 'public/cards/super-17-051-100-artwork-variants.json';
  const expectedVariants = JSON.parse(beforeSuper17Review(path));
  for (const card of expectedVariants.cards) {
    card.portraits = card.portraits.map(portrait => {
      const row = (portrait.primary ? primary : alternate).get(card.id);
      assert.ok(row, card.id);
      return withReviewedImages(portrait, row);
    });
  }
  assert.deepEqual(variants, expectedVariants);
});

test('regular and download fronts match the verified lossless exports for all 52 printings', () => {
  for (const row of review) {
    for (const [field, image] of Object.entries(row.exports)) {
      const bytes = readFileSync('public' + image.after.split('?')[0]);
      assert.equal(hash(bytes), image.sha256, row.code);
      assert.ok(image.after.endsWith('?v=' + image.sha256.slice(0, 12)));
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      const scale = field === 'image' ? 1 : 2;
      assert.deepEqual([(packed & 16383) + 1, ((packed >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
      assert.equal(image.changedOutsideArtwork, 0);
      if (row.nativeArt) {
        assert.ok(image.changedPixels > 0);
        assert.notEqual(image.after, image.before);
        const [left, top, right, bottom] = image.bounds;
        assert.ok(left >= 14 * scale - 1 && top >= 146 * scale - 1);
        assert.ok(right <= 1047 * scale + 1 && bottom <= 852 * scale + 1);
      }
    }
    if (row.nativeArt) assert.equal(hash(readFileSync(row.nativeArt)), row.artSha256);
  }
});
