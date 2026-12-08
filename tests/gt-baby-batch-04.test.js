import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBeforeNumberedBaby as readFileSync, catalog} from './helpers/pre-numbered-baby.js';
import test from 'node:test';
import {catalog as previous,readBeforeGTBabyBatch04} from './helpers/pre-gt-baby-batch-04.js';
import audit from '../tools/card-corrections/v3-gt-baby-batch-04/printed-review.json' with {type:'json'};
import release from '../tools/card-corrections/v3-gt-baby-batch-04/release.json' with {type:'json'};

const sha=b=>createHash('sha256').update(b).digest('hex');
const edits=new Map(release.changes.map(c=>[c.id,c]));
const now=new Map(catalog.map(c=>[c.id,c]));
const expectedCodes=[
  ...Array.from({length:36},(_,i)=>'M'+(i+1)).filter(n=>!['M14','M18'].includes(n)),
  ...Array.from({length:15},(_,i)=>'OP'+(i+2)),'P1'
];

test('the exact fifty published GT queue entries are accounted for and only eligible cards change',()=>{
  assert.deepEqual(audit.map(r=>r.code),expectedCodes);
  assert.equal(new Set(audit.map(r=>r.id)).size,50);
  const eligible=audit.filter(r=>r.status==='Ready for Codex');
  assert.deepEqual(release.changes.map(c=>c.id),eligible.map(r=>r.id));
  assert.equal(catalog.length,previous.length);
  for (const [i,old] of previous.entries()) {
    const change=edits.get(old.id),expected=structuredClone(old);
    if (change) {
      assert.equal(old.set,'Baby Saga');
      for (const [name,v] of Object.entries(change.updates)) {
        assert.equal(Object.hasOwn(old,name),v.beforePresent);
        if (v.beforePresent) assert.deepEqual(old[name],v.before);
        if (v.afterPresent) expected[name]=v.after; else delete expected[name];
      }
      for (const e of change.exports) {
        assert.equal(old[e.field],e.beforeURL);
        expected[e.field]=e.path.slice(6)+'?v='+e.sha256.slice(0,12);
      }
    }
    assert.deepEqual(catalog[i],expected,old.id);
  }
});

test('printed card effects, Endurance, separate attack boxes, costs and the M30 CRD are retained',()=>{
  assert.equal(audit.filter(r=>r.attackSide).length,31);
  assert.equal(audit.filter(r=>Object.hasOwn(r.edits,'rules')).length,34);
  for (const r of audit.filter(r=>edits.has(r.id))) {
    const c=now.get(r.id);
    assert.equal(c.rules,r.rules,r.code);
    assert.equal(c.endurance??null,r.endurance,r.code);
    if (r.attackSide) {
      assert.ok(c.rules.toLowerCase().includes(r.attackSide.toLowerCase()+' attack'),r.code);
      assert.equal(c.printedCost,r.printedStageCost??0,r.code);
      assert.deepEqual(c.attackPanel,{life_cards:r.lifeDamage,stages:r.stageDamage},r.code);
    } else assert.equal(c.attackPanel??null,null,r.code);
  }
  const get=n=>audit.find(r=>r.code===n);
  assert.match(get('M1').rules,/Shuffle 3 Dragon Balls/);
  assert.equal(get('M11').lifeDamage,1);
  assert.deepEqual(get('M11').stageDamage,{base:'AT',modifier:6});
  assert.match(get('M30').crd,/current MP level/);
  assert.equal(get('M30').lifeDamage,3);
  assert.equal(get('M34').printedStageCost,5);
  assert.equal(get('M34').lifeDamage,10);
  assert.match(get('P1').rules,/Physical attack\. DAMAGE: 4 stages\. Remain 2\./);
});

test('the six Personality charts match the card data and every editable stage label',()=>{
  const charts=audit.filter(r=>r.stages);
  assert.deepEqual(charts.map(r=>r.code),['M11','M12','M13','M15','M20','OP10']);
  assert.equal(charts.reduce((s,r)=>s+r.stages.length,0),72);
  for (const r of charts.filter(r=>edits.has(r.id))) {
    const c=now.get(r.id);assert.equal(c.level,r.level);assert.equal(c.pur,r.pur);
    assert.deepEqual(c.powerStages,r.stages);
    assert.deepEqual(c.powerLevels,r.stages.toReversed());
    const svg=readFileSync(edits.get(r.id).master,'utf8');
    for (const [i,val] of r.stages.entries()) {
      const tag=new RegExp('<[^>]*id="power-stage-value-'+i+'"[^>]*>').exec(svg)?.[0];
      const num=tag?.match(/aria-label="([0-9,]+)"/)?.[1];
      assert.ok(num!==undefined && Number(num.replaceAll(',',''))===val,r.code+' '+i);
    }
  }
});

test('both lossless image sizes and all existing foil finishes have verified before and after bytes',()=>{
  for (const c of release.changes) {
    for (const [file,digest] of [[c.sourceMaster,c.sourceMasterSHA256],[c.master,c.masterSHA256],[c.sourceArt,c.sourceArtSHA256],[c.art,c.nativeArtSHA256]])
      assert.equal(sha(readFileSync(file)),digest,file);
    const actual=new Set(c.exports.map(e=>e.field)),card=now.get(c.id);
    assert.deepEqual(actual,new Set(['image','downloadImage','foilImage','foilDownloadImage'].filter(k=>card[k])));
    for (const e of c.exports) {
      const bytes=readFileSync(e.path);assert.equal(sha(bytes),e.sha256);
      assert.equal(sha(readBeforeGTBabyBatch04(e.path)),e.before);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const d=bytes.readUInt32LE(21);assert.deepEqual([1+(d&16383),1+((d>>>14)&16383)],[e.width,e.width*7/5]);
      assert.ok(e.changedPixels>0 && e.changedBounds);
    }
  }
});

test('held M3 proofs stay review-only and every original package member is retained',()=>{
  const root='tools/card-corrections/v3-gt-baby-batch-04/';
  for (const line of readFileSync(root+'package/checksums.sha256','utf8').trim().split('\n')) {
    const [digest,path]=line.split('  ');
    assert.equal(sha(readFileSync(root+'package/'+path)),digest,path);
  }
  const [held]=JSON.parse(readFileSync(root+'package/held-sources.json','utf8'));
  assert.equal(held.id,'baby-m3-black-broly-blast');
  assert.ok(!edits.has(held.id));
  const card=now.get(held.id);
  for (const e of held.exports) {
    assert.equal(card[e.field],e.beforeURL);
    assert.equal(sha(readFileSync(e.path)),e.before,e.path);
    assert.equal(sha(readFileSync(root+'package/'+held.proofFiles[e.field])),e.sha256);
  }
});
