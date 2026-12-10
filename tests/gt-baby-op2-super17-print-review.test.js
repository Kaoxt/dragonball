import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from './helpers/pre-super17-030-079.js';
import {catalog as previous} from './helpers/pre-gt-op2-super17.js';
import release from '../tools/card-corrections/v3-gt-op2-super17-print-review/release.json' with {type:'json'};
import review from '../tools/card-corrections/v3-gt-op2-super17-print-review/review.json' with {type:'json'};
import variants from '../public/cards/super-17-001-050-artwork-variants.json' with {type:'json'};

test('the next 50 GT entries and Android 17 alternate match the print review', () => {
  const scope = [...Array.from({length:15}, (_, i) => 'OP' + (i+2)), 'HT1','HT2','HT3','V1','V2','F1',
    ...Array.from({length:29}, (_, i) => String(i+1).padStart(3,'0'))];
  assert.deepEqual(review.filter(row => row.code !== '001b').map(row => row.code), scope);
  assert.equal(review.length, 51);
  const changes = new Map(release.map(row => [row.id, row]));
  assert.equal(changes.size, 43);
  assert.deepEqual(catalog, previous.map(card => {
    const row = changes.get(card.id);
    if (!row) return card;
    for (const img of row.images) assert.equal(card[img.field], img.before);
    return {...card, ...row.edits, ...Object.fromEntries(row.images.map(img => [img.field, img.after]))};
  }));
  const byId = new Map(catalog.map(row => [row.id, row]));
  for (const row of review) {
    const card = byId.get(row.id) ?? variants.cards[0].portraits.find(p => !p.primary);
    for (const [field, digest] of Object.entries(row.images)) {
      const url = card[field];
      assert.ok(url.endsWith('?v=' + digest.slice(0,12)), row.code);
      const data = readFileSync('public' + url.split('?')[0]);
      assert.equal(createHash('sha256').update(data).digest('hex'), digest, row.code);
      assert.equal(data.toString('ascii',8,16), 'WEBPVP8L');
      const packed = data.readUInt32LE(21);
      const scale = /download/i.test(field) ? 2 : 1;
      assert.deepEqual([(packed & 16383)+1, ((packed >>> 14)&16383)+1], [1060*scale,1484*scale]);
    }
  }
  const primary = variants.cards[0].portraits.find(p => p.primary);
  for (const field of ['image','downloadImage']) assert.equal(primary[field], byId.get(variants.cards[0].id)[field]);
  const sideCrash = byId.get('baby-op11-saiyan-side-crash');
  assert.match(sideCrash.rules, /DAMAGE: AT \+5 stages/);
  assert.deepEqual(sideCrash.attackPanel.stages, {base:'AT',modifier:5});
  const sideBlock = byId.get('baby-op14-goten-s-side-block');
  assert.equal(sideBlock.starburst,true);
  assert.match(sideBlock.rules,/Starburst\./);
  const hi = byId.get('baby-ht2-baby-vegeta-the-maniacal');
  assert.equal(hi.rules,'');
  assert.ok(hi.gtHiTech.inherit.power);
  assert.notEqual(hi.gtHiTech.revision,changes.get(hi.id).previousHiTechRevision);
});
