import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeGTReview as readFileSync} from './helpers/pre-gt-op2-super17.js';
import test from 'node:test';
import {catalog as previous151, beforeNumberedBaby151200} from './helpers/pre-numbered-baby-151-200.js';
import batch151 from '../tools/card-corrections/v3-baby-151-200-reviewed/image-versions.json' with {type:'json'};
import {catalog as previous201, beforeNumberedBaby201250} from './helpers/pre-numbered-baby-201-250.js';
import batch201 from '../tools/card-corrections/v3-baby-201-250-reviewed/image-versions.json' with {type:'json'};
import {catalog as previous251, beforeNumberedBaby251300} from './helpers/pre-numbered-baby-251-300.js';
import batch251 from '../tools/card-corrections/v3-baby-251-300-reviewed/image-versions.json' with {type:'json'};
import backers251 from '../tools/card-corrections/v3-baby-251-300-reviewed/backer-render-versions.json' with {type:'json'};
import {catalog as current} from './helpers/pre-baby-301-extras-reviewed.js';
import './gt-baby-301-extras.test.js';
import {catalog as beforeReview, beforeNumberedBaby101150} from './helpers/pre-numbered-baby-101-150.js';
import reviewed from '../tools/card-corrections/v3-baby-101-150-reviewed/image-versions.json' with {type:'json'};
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
  assert.deepEqual(beforeReview, expected);
});

test('Baby Saga #126 and #135 publish the four reviewed lossless images', () => {
  const expected = structuredClone(beforeReview);
  const ids = ['baby-126-dr-myuu-s-destiny', 'baby-135-hercule'];
  assert.deepEqual(reviewed.map(row => [row.id, row.key]),
    ids.flatMap(id => ['image', 'downloadImage'].map(key => [id, key])));
  for (const row of reviewed) {
    const card = expected.find(entry => entry.id === row.id);
    assert.equal(card[row.key], row.before_url);
    assert.equal(digest(beforeNumberedBaby101150(row.file)), row.before_sha256);
    const bytes = readFileSync(row.file);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
    const size = bytes.readUInt32LE(21);
    const scale = row.key === 'image' ? 1 : 2;
    assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
    assert.equal(digest(bytes), row.after_sha256);
    assert.equal(row.after_url, row.file.slice(6) + '?v=' + row.after_sha256.slice(0, 12));
    card[row.key] = row.after_url;
  }
  assert.deepEqual(previous151, expected);
});

test('Baby Saga #151–200 applies the reviewed regular artwork and preserves card data', () => {
  const numbers = [158, 165, 167, 169, 170, 180, 187, 192, 200];
  const expected = structuredClone(previous151);
  assert.deepEqual(batch151.map(row => [Number(row.id.split('-')[1]), row.key]),
    numbers.flatMap(number => ['image', 'downloadImage'].map(key => [number, key])));
  for (const row of batch151) {
    const card = expected.find(entry => entry.id === row.id);
    assert.equal(card[row.key], row.before_url);
    assert.equal(digest(beforeNumberedBaby151200(row.file)), row.before_sha256);
    const front = readFileSync(row.file);
    assert.equal(digest(front), row.after_sha256);
    assert.equal(front.toString('ascii', 8, 16), 'WEBPVP8L');
    const size = front.readUInt32LE(21);
    const scale = row.key === 'image' ? 1 : 2;
    assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
    assert.equal(row.after_url, row.file.slice(6) + '?v=' + row.after_sha256.slice(0, 12));
    card[row.key] = row.after_url;
  }
  assert.deepEqual(previous201, expected);
});

test('Baby Saga #201–250 applies reviewed regular and foil artwork and preserves card data', () => {
  const numbers = [213, 218, 223, 224, 227, 244, 247, 250];
  const expected = structuredClone(previous201);
  const keys = n => n >= 246
    ? ['image', 'downloadImage', 'foilImage', 'foilDownloadImage']
    : ['image', 'downloadImage'];
  assert.deepEqual(batch201.map(row => [Number(row.id.split('-')[1]), row.key]),
    numbers.flatMap(n => keys(n).map(key => [n, key])));
  for (const row of batch201) {
    const card = expected.find(entry => entry.id === row.id);
    assert.equal(card[row.key], row.before_url);
    assert.equal(digest(beforeNumberedBaby201250(row.file)), row.before_sha256);
    const image = readFileSync(row.file);
    assert.equal(digest(image), row.after_sha256);
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8L');
    const size = image.readUInt32LE(21);
    const scale = /download/i.test(row.key) ? 2 : 1;
    assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
    assert.equal(row.after_url, row.file.slice(6) + '?v=' + row.after_sha256.slice(0, 12));
    card[row.key] = row.after_url;
  }
  assert.deepEqual(previous251, expected);
});

test('Baby #251–300 and all GT Hi-Techs use the reviewed regular, foil and backer revisions', () => {
  const expected = structuredClone(previous251);
  const byId = new Map(expected.map(card => [card.id, card]));
  const high = expected.filter(card => card.game === 'Dragon Ball GT' && card.rarity === 'Hi-Tech');
  assert.equal(high.length, 28);
  const artworks = expected.filter(card => card.set === 'Baby Saga' && /^\d+$/.test(card.number) &&
    Number(card.number) >= 251 && Number(card.number) <= 277 && !['257','258','266'].includes(card.number));
  const pairs = [...high, ...artworks].flatMap(card =>
    ['image','downloadImage','foilImage','foilDownloadImage'].filter(key => card[key]).map(key => card.id + '/' + key));
  assert.equal(batch251.length, 166);
  assert.deepEqual(batch251.map(row => row.id + '/' + row.key).sort(), pairs.sort());
  for (const row of batch251) {
    const card = byId.get(row.id);
    assert.equal(card[row.key], row.before_url);
    assert.equal(digest(beforeNumberedBaby251300(row.file)), row.before_sha256);
    const bytes = readFileSync(row.file);
    assert.equal(digest(bytes), row.after_sha256);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
    const size = bytes.readUInt32LE(21);
    const scale = /download/i.test(row.key) ? 2 : 1;
    assert.deepEqual([(size & 16383) + 1, ((size >>> 14) & 16383) + 1], [1060 * scale, 1484 * scale]);
    assert.equal(row.after_url, row.file.slice(6) + '?v=' + row.after_sha256.slice(0, 12));
    card[row.key] = row.after_url;
  }
  assert.deepEqual(backers251.map(row => row.id).sort(), high.filter(card => card.gtHiTech).map(card => card.id).sort());
  for (const row of backers251) {
    const highData = byId.get(row.id).gtHiTech;
    assert.equal(highData.revision, row.before);
    assert.match(row.after, /^[a-f0-9]{16}$/);
    highData.revision = row.after;
  }
  assert.deepEqual(current, expected);
});
