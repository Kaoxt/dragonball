import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from '../public/cards/catalog.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {createDeck, addCard, selectBacker, exportDeck} from '../public/decks/store.js';
import {parseDeck} from '../public/game.js';
import {catalog as previous} from './helpers/pre-gt-portrait-pur.js';
import release from '../tools/card-corrections/v3-gt-portrait-pur/release.json' with {type:'json'};

const byID = new Map(catalog.map(c => [c.id, c]));
const revisions = new Map(release.cards.map(c => [c.id,c]));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('printed PURs and unbacked and selected GT card views agree', () => {
  const printedNumbers = {'280':5,'283':5,'286':4,'287':3,'288':4,'291':4,'293':4,'300':4,F1:4};
  const numbers = [...Array.from({length:24},(_,i)=>String(278+i)),'HT1','HT2','HT3','F1'];
  assert.deepEqual(new Set(release.printed.map(c=>c.number)), new Set(numbers));
  for (const row of release.printed) {
    const card = byID.get(row.id);
    assert.equal(card.pur, printedNumbers[row.number] ?? null, card.id);
    assert.equal(card.pur, row.pur);
    if (!card.gtHiTech) continue;
    assert.equal(gtBackers.preview(card, {}).pur, row.pur, card.id);
    assert.equal(card.gtHiTech.inherit.pur, row.pur === null, card.id);
    const compatible = catalog.filter(b=>b.gtBacker && gtBackers.eligible(card,b,b.gtBacker.style));
    assert.ok(compatible.length,card.id);
    for (const b of compatible) {
      const r = gtBackers.resolve(card,b,b.gtBacker.style);
      assert.equal(r.pur,row.pur ?? b.gtBacker.pur);
      const png = 'data:image/webp;base64,AAAA';
      const svg = renderGTComposite(r,png);
      const paths = (svg.match(/<path /g) || []).length;
      const others = r.inherit.stages.reduce((n,i)=>n+r.native.stages[i].paths.length,0) +
        (r.inherit.power ? r.native.power.paths.length : 0);
      assert.equal(paths-others,row.pur === null ? r.native.pur.paths.length : 0);
    }
  }
});

test('only reviewed GT base fields, cache versions and lossless art exports change', () => {
  assert.equal(revisions.size,24);
  const expected = structuredClone(previous);
  for (const c of expected) {
    const change=revisions.get(c.id);
    if (!change) continue;
    assert.equal(c.game,'Dragon Ball GT');
    assert.equal(c.gtHiTech.revision,change.oldRevision);
    assert.equal(c.pur,change.beforePur);
    c.pur=change.printedPur;
    c.gtHiTech.inherit.pur=c.pur===null;
    c.gtHiTech.revision=change.revision;
    assert.deepEqual(new Set(change.exports.map(e=>e.field)),new Set(['image','foilImage','downloadImage','foilDownloadImage']));
    for (const e of change.exports) {
      assert.equal(c[e.field],e.path.slice(6)+'?v='+e.before.slice(0,12));
      c[e.field]=e.path.slice(6)+'?v='+e.after.slice(0,12);
      const buf=readFileSync(e.path);
      assert.equal(sha(buf),e.after,e.path);
      assert.equal(buf.toString('ascii',8,16),'WEBPVP8L');
      const bits=buf.readUInt32LE(21);
      assert.deepEqual([1+(bits&16383),1+((bits>>>14)&16383)], [e.width,e.height]);
      assert.equal(e.width,e.field.toLowerCase().includes('download') ? 2120 : 1060);
      assert.equal(e.height,e.width*1.4);
      assert.ok(e.pixels>0 && e.agreement>.985);
    }
  }
  assert.deepEqual(catalog,expected);
  execFileSync('python3',['tools/card-corrections/v3-gt-portrait-pur/verify.py']);
});


test('Arena uses the chosen Baby backer PUR and Goku’s fixed printed 4', () => {
  for (const [start,backerId,observed,expected] of [
    [278,'baby-012-baby-s-evil-plans',0,5],[290,'baby-207-goku-s-brawling',1,4]
  ]) {
    const deck=createDeck();
    for (let n=start;n<start+3;n++) addCard(deck,catalog.find(c=>c.set==='Baby Saga' && c.number===String(n)));
    addCard(deck,catalog.find(c=>c.set==='Baby Saga' && c.number==='251'));
    selectBacker(deck,byID.get(backerId));
    assert.equal(parseDeck(exportDeck(deck)).personalities[observed].pur,expected);
  }
});
