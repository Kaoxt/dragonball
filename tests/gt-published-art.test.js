import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforePlacement as readFileSync, catalog} from './helpers/pre-gt-personality-placement.js';
import test from 'node:test';
import changes from '../tools/card-corrections/v3-gt-published-art/active.json' with {type:'json'};
import {readPriorFile} from './helpers/pre-gt-published-art.js';

const digest = data => createHash('sha256').update(data).digest('hex');
const read = file => readFileSync(file, 'utf8');
const variants = ['001-050', '051-100'].flatMap(range =>
  JSON.parse(read('public/cards/super-17-' + range + '-artwork-variants.json')).cards.flatMap(card => card.portraits)
);
const stripped = ({image, downloadImage, ...other}) => other;
const previousText = readPriorFile('public/cards/catalog.js', 'utf8');
const previous = JSON.parse(previousText.slice(previousText.indexOf('['), previousText.lastIndexOf(']') + 1));

test('published GT artwork corrections preserve the catalog order, rules, stats and every unrelated entry', () => {
  const changed = new Set(changes.map(card=>card.id));
  assert.equal(changed.size, changes.length);
  assert.equal(catalog.length, previous.length);
  for (let i = 0; i < previous.length; i++) {
    if (changed.has(previous[i].id)) {
      assert.deepEqual(stripped(catalog[i]), stripped(previous[i]));
    } else {
      assert.deepEqual(catalog[i], previous[i]);
    }
  }
});

test('all corrected GT fronts retain editable artwork and both matching lossless images', () => {
  for (const card of changes) {
    const row = catalog.find(c=>c.id===card.id) || variants.find(p=>p.image.split('?')[0].endsWith('/'+card.id+'.webp'));
    assert.ok(row,card.id);
    assert.ok(read(card.master).includes('card-illustration'),card.id);
    assert.equal(digest(readFileSync(card.illustration)),card.nativeArtSha256,card.id);
    assert.equal(card.exports.length,2,card.id);
    for (const e of card.exports) {
      const bytes=readFileSync(e.path);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L',card.id);
      const packed=bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1],[e.width,e.height]);
      assert.equal(digest(bytes),e.sha256,e.path);
      assert.equal(row[e.field],e.path.slice(6)+'?v='+e.sha256.slice(0,12));
      assert.equal(e.changedOutsideIllustration,0);
      assert.ok(e.changedPixels>0);
    }
  }
});
