import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforePlacement as readFileSync, catalog} from './helpers/pre-gt-personality-placement.js';
import test from 'node:test';
import {catalog as before} from './helpers/pre-gt-hi-tech-poses.js';
import release from '../tools/card-corrections/v3-gt-hi-tech-poses-20261207/release.json' with {type:'json'};

function cardDetails(card) {
  const copy = structuredClone(card);
  for (const key of ['image','foilImage','downloadImage','foilDownloadImage']) delete copy[key];
  if (copy.gtHiTech) delete copy.gtHiTech.revision;
  return copy;
}

test('28 Baby Saga Hi-Techs keep their identities, statistics, rules and backers', () => {
  const previous = new Map(before.map(card => [card.id,card]));
  const expected = new Set([...Array.from({length:24},(_,i)=>String(i+278)),'HT1','HT2','HT3','F1']);
  assert.deepEqual(new Set(release.cards.map(card=>card.number)),expected);
  assert.equal(release.cards.length,28);
  for (const proof of release.cards) {
    const row = catalog.find(card=>card.id===proof.id);
    assert.equal(row.set,'Baby Saga');
    assert.equal(row.number,proof.number);
    assert.deepEqual(cardDetails(row),cardDetails(previous.get(row.id)));
    assert.equal(row.gtHiTech?.revision,proof.revision || undefined);
  }
});

test('all 112 lossless files have the reviewed sizes, image hashes and cache URLs', () => {
  let count = 0;
  for (const card of release.cards) {
    const row = catalog.find(item=>item.id===card.id);
    for (const [key,asset] of Object.entries(card.assets)) {
      const bytes = readFileSync('public/'+asset.path);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.equal((packed & 0x3fff)+1,asset.width);
      assert.equal(((packed >>> 14) & 0x3fff)+1,asset.height);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
      assert.equal(row[key],'/'+asset.path+'?v='+asset.sha256.slice(0,12));
      count++;
    }
  }
  assert.equal(count,112);
});
