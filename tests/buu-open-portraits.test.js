import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import {catalog as liveCatalog} from '../public/cards/catalog.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeHiTechPaint} from './helpers/pre-hi-tech-paint.js';

const baseline = beforeHiTechPaint(new URL('../public/cards/catalog.js',import.meta.url)).toString();
const catalog = JSON.parse(baseline.slice(baseline.indexOf('['),baseline.lastIndexOf(']')+1));
import {gatefoldPair} from '../public/cards/gatefolds.js';
import {cardViewImage} from '../public/cards/card-view.js';
import {finishForImage} from '../public/card-surface.js';
import artwork from '../tools/card-corrections/buu-open-portraits/artwork.json' with {type:'json'};
import files from '../tools/card-corrections/buu-open-portraits/exports.json' with {type:'json'};
import {beforeBuuOpenPortraits} from './helpers/pre-buu-open-portraits.js';

test('every opened two-pose print has a portrait preview and a matching lossless download', () => {
  const faces=catalog.filter(c=>c.set==='Majin Buu Saga' && gatefoldPair(c)?.[1].id===c.id);
  assert.deepEqual(faces.map(c=>c.id).sort(),artwork.map(row=>row.id).sort());
  assert.equal(faces.length,8);
  assert.equal(files.length,16);
  const source=beforeBuuOpenPortraits(new URL('../public/cards/catalog.js',import.meta.url)).toString();
  const previous=JSON.parse(source.slice(source.indexOf('['),source.lastIndexOf(']')+1));
  const changes=new Map(faces.map(card=>[card.id,card]));
  assert.deepEqual(catalog,previous.map(old=>{
    const face=changes.get(old.id);
    if(!face) return old;
    const revised={...old};
    for(const [field,scale] of [['image',1],['downloadImage',2]]){
      const file=files.find(row=>row.number===Number(old.number) && row.field===field);
      assert.equal(file.before,old[field]);
      const bytes=beforeArtworkQC(new URL('../'+file.path,import.meta.url));
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);
      const dimensions=bytes.readUInt32LE(21);
      assert.deepEqual([(dimensions&16383)+1,((dimensions>>>14)&16383)+1],[1060*scale,1484*scale]);
      assert.equal(file.after,file.path.slice(6)+'?v='+file.sha256.slice(0,12));
      const [x,y,right,bottom]=file.changedBounds;
      assert.ok(x>=0 && y>=145*scale && right<=813*scale && bottom<=899*scale);
      revised[field]=file.after;
      // Preserve the original opened print above and test the live legacy redirect independently.
      const current=liveCatalog.find(card=>card.id===face.id);
      const served=readFileSync(new URL('../'+file.path,import.meta.url));
      const revision=createHash('sha256').update(served).digest('hex').slice(0,12);
      assert.equal(current[field],file.path.slice(6)+'?v='+revision);
      assert.equal(cardViewImage(old[field],'modern','https://dragonballocg.com'),current[field]);
      assert.equal(finishForImage(old[field])?.id,face.id);
    }
    return revised;
  }));
});
