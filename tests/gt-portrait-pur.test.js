import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readBeforeGTBabyBatch02 as readFileSync} from './helpers/pre-gt-baby-batch-02-review.js';
import test from 'node:test';
import {catalog} from './helpers/pre-gt-baby-batch-02-review.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {createDeck, addCard, selectBacker, exportDeck, snapshot} from '../public/decks/store.js';
import {parseDeck} from '../public/game.js';
import {catalog as previous} from './helpers/pre-gt-portrait-pur.js';
import release from '../tools/card-corrections/v3-gt-portrait-pur/release.json' with {type:'json'};
import audit from '../tools/card-corrections/v3-gt-portrait-pur/printed-game-fields.json' with {type:'json'};

const byID = new Map(catalog.map(c => [c.id, c]));
const edits = new Map(release.cards.map(c => [c.id,c]));
const reviewed = new Map(audit.map(r => [r.id,r]));
const printedPur = {'280':5,'283':5,'286':4,'287':3,'288':4,'291':4,'293':4,'300':4,F1:4};
const fixedPowers = new Set(['278','279','282','284','288','290','296','298','299','F1']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const number = n => catalog.find(c=>c.set==='Baby Saga' && c.number===String(n));
const printedAttack = {
  278:['energy',2,7], 279:['energy',3,11], 282:['energy',3,10], 298:['physical',0,{base:'AT',modifier:5}]
};

test('all 28 fronts distinguish fixed powers, printed PUR and the positions supplied by a legal Backer', () => {
  assert.deepEqual(new Set(audit.map(c=>c.number)),new Set([...Array.from({length:24},(_,i)=>String(278+i)),'HT1','HT2','HT3','F1']));
  let count=0;
  for (const row of audit) {
    const card=byID.get(row.id);
    const printed=row.printedStages;
    const openSlots=printed.flatMap((v,i)=>v===null ? [i] : []);
    assert.equal(printed.length,17);
    assert.equal(printed.at(-1),0);
    assert.ok(openSlots.every(i=>i<6));
    assert.equal(card.pur,printedPur[row.number] ?? null,card.id);
    assert.equal(snapshot(card).pur,card.pur ?? undefined,card.id);
    assert.equal(card.rules,row.printedPower.rules,card.id);
    assert.equal(Boolean(card.rules),fixedPowers.has(row.number),card.id);
    if (!card.gtHiTech) {
      assert.equal(row.number,'F1');
      assert.deepEqual([...card.powerLevels].reverse(),printed);
      continue;
    }
    const h=card.gtHiTech;
    assert.deepEqual(h.stages,printed);
    assert.deepEqual(h.inherit,{pur:card.pur===null,power:!card.rules,stages:openSlots});
    assert.deepEqual(h.power,row.printedPower);
    assert.equal(gtBackers.preview(card,{}).pur,card.pur);
    assert.equal(gtBackers.preview(card,{}).rules,card.rules);
    const attack = printedAttack[row.number];
    if (attack) {
      assert.deepEqual([h.power.attack,h.power.cost,h.power.damage],attack);
      assert.equal(card.printedCost,attack[1]);
      assert.deepEqual(card.attackPanel,{life_cards:attack[0]==='energy'?attack[2]:null,stages:attack[0]==='physical'?attack[2]:null});
    } else {
      assert.equal(card.attackPanel,undefined);
      assert.equal(card.printedCost,null);
      assert.equal(h.power.attack,undefined);
    }
    const options=catalog.filter(b=>b.gtBacker && gtBackers.eligible(card,b,b.gtBacker.style));
    assert.ok(options.length);
    for (const backer of options) {
      const b=backer.gtBacker;
      const result=gtBackers.resolve(card,backer,b.style);
      assert.deepEqual(result.stages,printed.map((v,i)=>v===null ? b.stages[i] : v));
      assert.equal(result.pur,card.pur ?? b.pur);
      assert.deepEqual(result.power,card.rules ? h.power : b.power);
      const img=renderGTComposite(result,'data:image/webp;base64,AAAA');
      const expectedPaths=openSlots.reduce((acc,i)=>acc+b.native.stages[i].paths.length,0) +
        (h.inherit.pur ? b.native.pur.paths.length : 0) + (h.inherit.power ? b.native.power.paths.length : 0);
      assert.equal((img.match(/<path /g)||[]).length,expectedPaths);
      count++;
    }
  }
  assert.ok(count>=500);
});

test('only the 25 reviewed existing cards change and all lossless exports match the recorded dimensions and hashes', () => {
  assert.equal(edits.size,25);
  const expected=structuredClone(previous);
  for (const c of expected) {
    const edit=edits.get(c.id);
    if (!edit) continue;
    const row=reviewed.get(c.id);
    const h=c.gtHiTech;
    assert.equal(c.set,'Baby Saga');
    assert.equal(h.revision,edit.oldRevision);
    assert.equal(c.pur,edit.beforePur);
    c.pur=row.printedPUR;
    h.inherit.pur=c.pur===null;
    h.revision=edit.revision;
    if (edit.gameFieldsRevised) {
      c.rules=row.printedPower.rules;
      c.printedCost=row.printedPower.cost ?? null;
      if (row.printedPower.attack) {
        const p=row.printedPower;
        c.attackPanel={life_cards:p.attack==='energy' ? p.damage : null,stages:p.attack==='physical'? p.damage : null};
      } else delete c.attackPanel;
      h.power=row.printedPower;
      h.stages=row.printedStages;
      h.inherit.power=row.printedPowerIsBlank;
      h.inherit.stages=row.inheritedStageIndices;
      if (['287','289'].includes(c.number)) h.render.power.height=282;
    }
    assert.deepEqual(new Set(edit.exports.map(e=>e.field)),new Set(['image','foilImage','downloadImage','foilDownloadImage']));
    for (const e of edit.exports) {
      assert.equal(c[e.field],e.path.slice(6)+'?v='+e.before.slice(0,12));
      c[e.field]=e.path.slice(6)+'?v='+e.after.slice(0,12);
      const buf=readFileSync(e.path);
      assert.equal(hash(buf),e.after,e.path);
      assert.equal(buf.toString('ascii',8,16),'WEBPVP8L');
      const bits=buf.readUInt32LE(21);
      assert.deepEqual([1+(bits&16383),1+((bits>>>14)&16383)],[e.width,e.height]);
      assert.equal(e.width,e.field.toLowerCase().includes('download')?2120:1060);
      assert.equal(e.height,e.width*1.4);
      assert.ok(e.pixels>0 && e.agreement>.985);
    }
  }
  assert.deepEqual(catalog,expected);
  execFileSync('python3',['tools/card-corrections/v3-gt-portrait-pur/verify.py']);
});

test('Arena keeps the printed power, cost and damage or inherits the chosen Backer for each numbered stack', () => {
  for (let first=278;first<=299;first+=3) {
    const stack=[number(first),number(first+1),number(first+2)];
    const backer=byID.get(edits.get(stack[0].id).selectedBacker);
    const deck=createDeck();
    deck.tokui=backer.gtBacker.style;
    for (const c of stack) addCard(deck,c);
    addCard(deck,number(251));
    selectBacker(deck,backer);
    const ready=parseDeck(exportDeck(deck));
    for (let i=0;i<stack.length;i++) {
      const card=stack[i], rule=reviewed.get(card.id), player=ready.personalities[i];
      const result=gtBackers.resolve(card,backer,deck.tokui);
      assert.equal(player.pur,rule.printedPUR ?? backer.gtBacker.pur);
      assert.deepEqual(player.powerLevels,[...result.stages].reverse());
      assert.deepEqual(player.gtPower,rule.printedPowerIsBlank ? backer.gtBacker.power : rule.printedPower);
      assert.equal(player.rules,player.gtPower.rules);
      assert.equal(player.backerId,backer.id);
    }
  }
  assert.equal(gtBackers.resolve(number(278),'baby-012-baby-s-evil-plans').pur,5);
  const goku=gtBackers.resolve(number(291),'baby-207-goku-s-brawling');
  assert.equal(goku.pur,4);
  assert.deepEqual(goku.inherit.stages,[0,1,2]);
  for (const n of [287,289]) {
    const r=gtBackers.resolve(number(n),'baby-130-general-rilldo-s-metalization');
    assert.equal(r.power.rules,r.backer.gtBacker.power.rules);
    assert.ok(renderGTComposite(r,'data:image/webp;base64,AAAA').includes('<path'));
  }
});
