import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforeGTBabyBatch03 as readFileSync} from './helpers/pre-gt-baby-batch-03.js';
import test from 'node:test';
import {catalog} from './helpers/pre-gt-baby-batch-03.js';
import {catalog as previous, readBeforeGTBabyBatch02} from './helpers/pre-gt-baby-batch-02-review.js';
import release from '../tools/card-corrections/v3-gt-baby-batch-02-review/release.json' with {type:'json'};
import audit from '../tools/card-corrections/v3-gt-baby-batch-02-review/printed-review.json' with {type:'json'};
const sha = b => createHash('sha256').update(b).digest('hex');
const byID = new Map(catalog.map(c => [c.id, c]));
const edits = new Map(release.changes.map(c => [c.id, c]));
const svg = file => readFileSync(file, 'utf8');
test('only existing, corrected Baby Saga fronts and the two printed Event types change', () => {
  assert.equal(audit.length,39);
  assert.equal(edits.size,35);
  assert.equal(catalog.length,previous.length);
  const expected = structuredClone(previous);
  for (const c of expected) {
    const r = edits.get(c.id);
    if (!r) continue;
    assert.equal(c.set,'Baby Saga');
    for (const e of r.exports) {
      assert.equal(c[e.field],e.path.slice(6)+'?v='+e.previous.slice(0,12));
      c[e.field]=e.path.slice(6)+'?v='+e.sha256.slice(0,12);
    }
    if (r.typeChange) {
      assert.equal(c.type,r.typeChange.before);
      c.type=r.typeChange.after;
    }
  }
  assert.deepEqual(catalog,expected);
  assert.deepEqual(release.changes.filter(r=>r.typeChange).map(r=>r.number),[15,40]);
  assert.deepEqual(audit.filter(r=>r.status==='Art proof held').map(r=>r.number),[79,94]);
  assert.deepEqual(audit.filter(r=>r.status==='Kept after review').map(r=>r.number),[62,179]);
});
test('attack panel side, life-card rectangle, stage icon and printed cost agree independently', () => {
  assert.equal(audit.filter(r=>r.printedAttackSide).length,14);
  let slots=0, charts=0;
  for (const r of audit) {
    const c=byID.get(r.id);
    assert.equal(c.type,r.printedType,r.id);
    assert.equal(c.rules,r.rules,r.id);
    assert.equal(c.endurance??null,r.printedEndurance,r.id);
    if (r.printedAttackSide) {
      assert.equal(c.printedCost,r.printedCost??0,r.id);
      assert.ok(c.rules.includes(r.printedAttackSide+' attack'),r.id);
      if (r.printedLifeCardBox !== null) assert.ok(c.rules.includes(r.printedLifeCardBox+' life card'),r.id);
      if (r.printedStageIcon !== null) assert.ok(c.rules.includes(r.printedStageIcon+' stages'),r.id);
    }
    if (r.printedStageChart) {
      const stat=c.gtBacker??c;
      assert.equal(stat.pur,r.printedPUR,r.id);
      assert.deepEqual(stat.stages??stat.powerStages,r.printedStageChart,r.id);
      if (r.printedLevel!==null) assert.equal(c.level,r.printedLevel,r.id);
      if (c.powerLevels) assert.deepEqual([...c.powerLevels].reverse(),r.printedStageChart,r.id);
      charts++; slots+=r.printedStageChart.length;
    }
  }
  assert.equal(charts,10);assert.equal(slots,104);
});
test('editable sources, previous bytes and both lossless card sizes match the review', () => {
  const digest = (file,h) => assert.equal(sha(readFileSync(file)),h,file);
  for (const r of edits.values()) {
    digest(r.originalMaster,r.originalMasterSHA256);digest(r.originalArt,r.sourceSHA256);
    digest(r.master,r.masterSHA256);digest(r.illustration,r.nativeArtSHA256);
    const master=svg(r.master);
    if (r.typeChange) {
      assert.ok(master.includes('aria-label="EVENT"'),r.id);
      assert.ok(master.includes('data-card-family="EVENT"'),r.id);
    }
    assert.deepEqual(r.exports.map(e=>e.field),['image','downloadImage']);
    for (const e of r.exports) {
      assert.equal(sha(readBeforeGTBabyBatch02(e.path)),e.previous);
      const b=readFileSync(e.path);
      assert.equal(sha(b),e.sha256);
      assert.equal(b.toString('ascii',8,16),'WEBPVP8L');
      const p=b.readUInt32LE(21);
      assert.deepEqual([(p&16383)+1,((p>>>14)&16383)+1],[e.width,e.height]);
      assert.equal(e.changedOutsideReviewedAreas,0);
      assert.ok(e.changedPixels>0);
      assert.ok(e.baselineAgreement>=.985);
    }
  }
});
