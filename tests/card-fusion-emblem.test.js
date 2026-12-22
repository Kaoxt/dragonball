import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {previousArray} from './helpers/pre-fusion-001-050.js';
import {beforeKidBuuFile} from './helpers/pre-kid-buu-001-050.js';
import {beforeFusionEmblemFile} from './helpers/pre-fusion-emblem.js';
import release from '../tools/card-corrections/v3-fusion-emblem-20261204/release.json' with {type:'json'};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = previousArray('public/cards/catalog.js', beforeKidBuuFile);
const codeCardIds = previousArray('public/decks/code-card-ids.js', beforeKidBuuFile);
const previous = previousArray('public/cards/catalog.js', beforeFusionEmblemFile);
const withoutImages = ({image,downloadImage,...card}) => card;
const revised = new Map(release.cards.map(card => [card.id,card]));

test('all 135 Fusion cards receive only image revisions; gameplay, routes and deck IDs stay intact', () => {
  assert.equal(release.card_count,135);
  assert.equal(release.export_count,270);
  assert.equal(revised.size,135);
  assert.deepEqual(catalog.map(withoutImages),previous.map(withoutImages));
  assert.deepEqual(codeCardIds,previousArray('public/decks/code-card-ids.js', beforeFusionEmblemFile));
  assert.deepEqual(catalog.filter(c=>c.set!=='Fusion Saga'),previous.filter(c=>c.set!=='Fusion Saga'));
  assert.deepEqual(new Set(release.cards.map(c=>c.number)),new Set([...Array.from({length:125},(_,i)=>String(i+1)),...Array.from({length:10},(_,i)=>'P'+(i+1))]));
});

test('both lossless resolutions match the verified logo-only revision and cache keys', () => {
  for (const card of catalog.filter(c=>c.set==='Fusion Saga')) {
    const row=revised.get(card.id);
    assert.ok(row,card.id);
    assert.equal(row.exports.length,2);
    assert.match(row.native_unchanged_bytes_sha256,/^[0-9a-f]{64}$/);
    for (const output of row.exports) {
      const bytes=beforeArtworkQC(output.path);
      assert.equal(hash(bytes),output.after_sha256,output.path);
      assert.equal(card[output.field],'/'+output.path.slice(7)+'?v='+output.after_sha256.slice(0,12));
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const size=bytes.readUInt32LE(21);
      assert.equal(1+(size&0x3fff),card.width*output.scale);
      assert.equal(1+((size>>>14)&0x3fff),card.height*output.scale);
      assert.equal(output.changed_pixels_outside_logo,0);
      assert.equal(output.lossless_roundtrip,true);
      assert.ok(output.native_baseline_max_rounding<=3);
      for (const file of ['before_crop','after_crop','mask']) assert.equal(hash(readFileSync(output[file])),output[file+'_sha256']);
      const [l,t,r,b]=output.crop_bbox;
      const [cl,ct,cr,cb]=output.changed_bbox;
      assert.ok(l<=cl && t<=ct && r>=cr && b>=cb);
    }
  }
});

test('the approved vector emblem retains its dimensions, gray borders and current proportions',()=>{
  const base='tools/card-corrections/v3-fusion-emblem-20261204/';
  assert.equal(hash(readFileSync(base+'approved-emblem.svg')),release.approved_emblem_sha256);
  assert.equal(hash(readFileSync(base+'approved-footer.svg')),release.approved_footer_sha256);
  assert.equal(release.visible_width,70);
  assert.deepEqual(release.portrait_center,[211.75,1409.5]);
  assert.deepEqual(release.landscape_translation,[84.8,-424]);
  const svg=readFileSync(base+'approved-emblem.svg','utf8');
  assert.match(svg,/#333537/);
  assert.match(svg,/1\.9/);
  assert.match(svg,/1\.08/);
});
