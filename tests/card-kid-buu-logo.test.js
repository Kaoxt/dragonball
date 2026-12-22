import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {beforePhysicalPromos02File} from './helpers/pre-physical-promos-02.js';
const currentText = beforePhysicalPromos02File('public/cards/catalog.js').toString();
const catalog = JSON.parse(currentText.slice(currentText.indexOf('['), currentText.lastIndexOf(']') + 1));
import {beforeKidBuuLogoFile} from './helpers/pre-kid-buu-logo.js';
import release from '../tools/card-corrections/v3-kid-buu-logo-size-20261205/release.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previousText = beforeKidBuuLogoFile('public/cards/catalog.js').toString();
const previous = JSON.parse(previousText.slice(previousText.indexOf('['), previousText.lastIndexOf(']') + 1));
const revised = new Map(release.cards.map(card => [card.id,card]));

test('all 125 Kid Buu cards, ten promos and six preview promos receive only image URL revisions', () => {
  assert.equal(release.card_count,141);
  assert.equal(release.export_count,282);
  assert.equal(revised.size,141);
  assert.deepEqual(new Set(release.cards.map(c=>c.number)),new Set([...Array.from({length:125},(_,i)=>String(i+1)),...Array.from({length:10},(_,i)=>'P'+(i+1)),...Array.from({length:6},(_,i)=>'Pre'+(i+1))]));
  assert.equal(release.cards.filter(c=>c.category==='Kid Buu Saga').length,135);
  assert.equal(release.cards.filter(c=>c.category==='Kid Buu Saga Previews').length,6);
  assert.deepEqual(catalog,previous.map(card=>{
    const update=revised.get(card.id);
    if (!update) return card;
    assert.equal(card.set,update.category==='Kid Buu Saga Previews'?'Fusion Saga':'Kid Buu Saga');
    const expected={...card};
    for (const row of update.exports) {
      assert.equal(card[row.field],'/'+row.path.slice(7)+'?v='+row.before_sha256.slice(0,12));
      expected[row.field]='/'+row.path.slice(7)+'?v='+row.after_sha256.slice(0,12);
    }
    return expected;
  }));
  assert.equal(catalog.filter(c=>c.set==='Kid Buu Saga'&&c.number.startsWith('Pre')).length,6);
});

test('both lossless exports preserve every pixel outside the verified emblem change',()=>{
  for (const card of release.cards) for (const row of card.exports) {
    const bytes=beforeArtworkQC(row.path);
    assert.equal(hash(bytes),row.after_sha256,row.path);
    assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
    const bits=bytes.readUInt32LE(21);
    assert.deepEqual([1+(bits&0x3fff),1+((bits>>>14)&0x3fff)],[1060*row.scale,1484*row.scale]);
    assert.equal(row.changed_pixels_outside_logo,0);
    assert.equal(row.lossless_roundtrip,true);
    assert.ok(row.native_baseline_max_rounding<=3);
    for (const key of ['before_crop','after_crop','mask']) assert.equal(hash(readFileSync(row[key])),row[key+'_sha256']);
    const [x,y,w,h]=row.changed_bbox;
    assert.ok(x>=140*row.scale&&y>=1340*row.scale&&w<=285*row.scale&&h<=1480*row.scale);
  }
});

test('the exact approved emblem is reduced once and centered by visible alpha bounds',()=>{
  assert.equal(release.approved_emblem_sha256,'fc357a74ca007049257055f0189e3afdba0bb6cf23f4de27c783637cf500f614');
  assert.equal(release.scale,.85);
  assert.deepEqual(release.portrait_center,[211.75,1409.5]);
  for (const card of release.cards) {
    assert.deepEqual(card.visible_center,[211.75,1409.5]);
    assert.equal(card.visible_height_before,96);
    assert.equal(card.visible_height_after,81.6);
    assert.match(card.native_unchanged_bytes_sha256,/^[0-9a-f]{64}$/);
    const bytes=readFileSync(card.native_group);
    assert.equal(hash(bytes),card.native_group_sha256);
    assert.match(bytes.toString(),/translate\(211\.75 1409\.5\) scale\(0\.85\) translate\(-211\.75 -1409\.5\)/);
  }
});
