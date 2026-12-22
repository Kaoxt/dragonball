import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {beforeArtworkQC, preQCCatalog} from './helpers/pre-artwork-qc.js';
const catalog = preQCCatalog();

test('every artwork repair reproduces the approved lossless export with protected pixels intact', () => {
  const result = execFileSync(process.env.ARTWORK_PYTHON || 'python3',
    ['tools/card-corrections/artwork-qc/verify.py'], {encoding:'utf8'});
  assert.match(result, /Verified [1-9]\d* lossless exports and all protected pixels/);
});
import {beforeSolid, previousCatalog} from './helpers/pre-solid-starbursts.js';
import edits from '../tools/card-corrections/solid-starbursts-161/catalog-edits.json' with {type:'json'};
import proof from '../tools/card-corrections/solid-starbursts-161/verification.json' with {type:'json'};
import layout from '../tools/card-corrections/solid-starbursts-161/layout.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const images = ['image', 'downloadImage', 'foilImage', 'foilDownloadImage'];

test('the audit corrects only the reviewed fields, keeping card order and attack data', () => {
  const previous = previousCatalog();
  const changed = new Set();
  const types = {}, added = [];
  const expected = previous.map(card => {
    const fields = edits[card.id];
    if (!fields) return card;
    changed.add(card.id);
    const updated = {...card};
    for (const [key, [old, value]] of Object.entries(fields)) {
      assert.equal(old, card[key] ?? null);
      if (key === 'type') types[card.id] = value;
      else if (key === 'starburst') {
        assert.equal(old, null);
        assert.equal(value, true);
        added.push(card.id);
      } else if (key === 'rules') {
        assert.equal(card.id, 'colossal-redemption-cr7-interview-with-the-green-guy');
        assert.equal(value, old.replaceAll('Saibamen', 'Saibaimen'));
        assert.equal(value.match(/Saibaimen/g).length, 2);
      } else {
        assert.ok(images.includes(key));
        assert.equal(value.split('?')[0], old.split('?')[0]);
      }
      updated[key] = value;
    }
    return updated;
  });
  assert.deepEqual(types, {
    'baby-016-black-energy-dodge': 'Event',
    'baby-038-blue-power-absorption': 'Event',
    'baby-v3-overwhelming-odds': 'Physical Combat',
    'lost-episodes-029-orange-emperor-pilafs-command': 'Event',
    'lost-episodes-op52-awestruck': 'Setup',
    'lost-episodes-op54-nap-time': 'Setup',
    'lost-episodes-op57-unhinged': 'Setup',
    'shadow-dragon-t4-old-school-beatdown': 'Event',
  });
  assert.equal(changed.size, 161);
  assert.equal(added.length, 71);
  assert.deepEqual(new Set(added), new Set(Object.keys(layout)));
  assert.equal(catalog.filter(c => c.starburst).length, 146);
  assert.deepEqual(catalog, expected);
});

test('all corrected files are the approved lossless exports and match their versioned URLs', () => {
  const remaining = new Set(Object.entries(edits).flatMap(([id, fields]) =>
    images.filter(key => fields[key]).map(key => id + '/' + key)));
  assert.equal(remaining.size, 326);
  for (const row of proof) {
    assert.ok(remaining.delete(row.id + '/' + row.field));
    const [old, current] = edits[row.id][row.field];
    assert.equal('public' + old, row.path + '?v=' + row.source.slice(0,12));
    assert.equal('public' + current, row.path + '?v=' + row.final.slice(0,12));
    const bytes = beforeArtworkQC(row.path);
    assert.equal(hash(bytes), row.final);
    assert.equal(hash(beforeSolid(row.path)), row.source);
    assert.equal(bytes.toString('ascii',8,16), 'WEBPVP8L');
    const packed = bytes.readUInt32LE(21);
    const scale = /download/i.test(row.field) ? 2 : 1;
    assert.deepEqual([(packed & 16383)+1, ((packed >>> 14)&16383)+1], [1060*scale,1484*scale]);
    assert.ok(row.changedPixels > 0);
    assert.equal(row.outsideMaskChangedPixels, 0);
  }
  assert.equal(remaining.size, 0);
});
