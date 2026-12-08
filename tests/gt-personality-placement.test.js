import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readBeforePortraitPUR as readFileSync, catalog} from './helpers/pre-gt-portrait-pur.js';
import test from 'node:test';
import {createBackerSystem} from '../public/cards/gt-backers.js';
const gtBackers = createBackerSystem(catalog);
import release from '../tools/card-corrections/v3-gt-personality-placement/release.json' with {type:'json'};
import {catalog as previous, readBeforePlacement} from './helpers/pre-gt-personality-placement.js';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const update = new Map(release.cards.map(row => [row.id, row]));
const paths = new Map(release.cards.flatMap(row => row.exports.map(image => [
  image.path.slice(6) + '?v=' + image.previous.slice(0, 12),
  image.path.slice(6) + '?v=' + image.sha256.slice(0, 12)
])));

test('only reviewed image URLs and backer cache revisions change on published GT personalities', () => {
  assert.equal(update.size, release.cards.length);
  assert.ok(update.size <= 50);
  const personalities = previous.filter(card => card.game === 'Dragon Ball GT' && card.type === 'Main Personality');
  assert.deepEqual(release.review.catalogPersonalities, personalities.map(card => card.id));
  assert.equal(release.review.hiTechsReviewed, personalities.filter(card => card.rarity === 'Hi-Tech').length);
  const alternates = [];
  const expected = structuredClone(previous);
  for (const row of expected) {
    const change = update.get(row.id);
    if (!change) continue;
    assert.equal(row.game, 'Dragon Ball GT');
    assert.equal(row.type, 'Main Personality');
    for (const image of change.exports) {
      assert.ok(paths.has(row[image.field]), row.id);
      row[image.field] = paths.get(row[image.field]);
    }
    if (row.gtHiTech) {
      assert.equal(row.gtHiTech.revision, change.priorRevision);
      assert.notEqual(change.revision, change.priorRevision);
      row.gtHiTech.revision = change.revision;
    }
  }
  assert.deepEqual(catalog, expected);
  for (const range of ['001-050', '051-100']) {
    const file = 'public/cards/super-17-' + range + '-artwork-variants.json';
    const before = JSON.parse(readBeforePlacement(file));
    for (const card of before.cards) for (const portrait of card.portraits) {
      if (!portrait.primary) alternates.push(portrait.image.split('?')[0].split('/').at(-1).replace(/\.webp$/, ''));
      for (const field of ['image', 'downloadImage']) portrait[field] = paths.get(portrait[field]) || portrait[field];
    }
    assert.deepEqual(JSON.parse(readFileSync(file)), before);
  }
  assert.deepEqual(alternates.sort(), [...release.review.hostedAlternateFronts].sort());
});

test('both sizes of each supported finish match the reviewed image hashes', () => {
  for (const row of update.values()) {
    const ht = Boolean(row.sourceStandalone);
    assert.deepEqual(new Set(row.exports.map(e => e.field)), new Set(ht
      ? ['image','downloadImage','foilImage','foilDownloadImage'] : ['image','downloadImage']));
    assert.ok(row.scaleFactor >= 1);
    if (ht) {
      const backer = catalog.find(card => card.id === row.selectedBacker);
      const composite = gtBackers.imageURL(row.id, backer.id, backer.gtBacker.style);
      assert.ok(decodeURIComponent(composite).includes(row.revision));
    }
    for (const image of row.exports) {
      assert.equal(sha(readBeforePlacement(image.path)), image.previous);
      const data = readFileSync(image.path);
      assert.equal(sha(data), image.sha256, image.path);
      assert.equal(data.toString('ascii',8,16), 'WEBPVP8L');
      const packed = data.readUInt32LE(21);
      const scale = image.field.toLowerCase().includes('download') ? 2 : 1;
      assert.deepEqual([1+(packed&16383),1+((packed>>>14)&16383)], [1060*scale,1484*scale]);
      const [left,top,right,bottom] = image.bounds.map(v => v/scale);
      assert.ok(left >= (ht?12:14) && top >= (ht?130:146) && right <= (ht?809:1047) && bottom <= (ht?945:852), image.path);
      assert.ok(image.changedPixels > 0 && image.baselineAgreement >= 0.985);
    }
  }
});

test('editable masters retain the original illustration, background, controls and type', () => {
  execFileSync('python3', ['tools/card-corrections/v3-gt-personality-placement/verify.py']);
});
