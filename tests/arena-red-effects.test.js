import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../public/cards/catalog.js';
import {newGame,addPlayer,act,view,cardImage} from '../public/game.js';
import {attackPower} from '../public/card-play.js';
import {damageTraits} from '../public/attack-damage.js';
import {compileCard} from '../public/card-rules.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const doubleStrike='world-games-095-red-double-strike', slap='babidi-108-red-face-slap';
const physical='saiyan-006-red-lunge-punch', block='frieza-p9-red-blocking-hand';
const copy=id=>{
  const c=catalog.find(c=>c.id===id);
  assert.ok(c,id);
  return {...c,uid:crypto.randomUUID()};
};
function table(owner=0) {
  const g=newGame();
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1]) act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase:'Combat',combatActor:owner,combatId:1,combatSequence:0});
  for(const p of g.players){
    p.mastery=p.sensei=null;
    p.zones.deck=Array.from({length:20},()=>copy(physical));
  }
  return g;
}
function attack(g,id) {
  const c=copy(id),seat=g.combatActor;
  g.players[seat].zones.hand.push(c);
  act(g,seat,{type:'play',uid:c.uid});
  assert.equal(g.pendingPower,undefined);
  return c;
}
function defend(g,id) {
  const seat=1-g.pendingAttack.owner,reply={type:'respond',attackVersion:g.pendingAttack.version,choice:'take'};
  if(id){
    const c=copy(id);
    g.players[seat].zones.hand.push(c);
    Object.assign(reply,{choice:'card',from:'hand',uid:c.uid});
  }
  act(g,seat,reply);
  assert.equal(g.pendingPower,undefined);
}
function pass(g){act(g,g.combatActor,{type:'passAttack'});}

test('Red Double Strike stays after a hit or a block for exactly one more attack with a declared Tokui Waza',()=>{
  for(const owner of [0,1]){
    const g=table(owner),p=g.players[owner];
    p.tokui=owner?'Blue':'Red';
    const c=attack(g,doubleStrike);
    defend(g,owner?block:null);
    assert.equal(p.anger,1);
    assert.equal(p.zones.combat[0].uid,c.uid);
    assert.equal(g.combatActor,1-owner);
    assert.throws(()=>act(g,owner,{type:'attack',from:'combat',uid:c.uid}),/Attack Phase/);
    assert.equal(view(g,owner).attackPreviews[c.uid],undefined);
    pass(g);
    const snapshot=view(g,owner);
    assert.equal(snapshot.players[owner].cardPowers[c.uid].repeats,1);
    assert.ok(snapshot.players[owner].availableCards.includes('combat:'+c.uid));
    assert.ok(snapshot.attackPreviews[c.uid]);
    assert.equal(view(g,1-owner).players[owner].cardPowers[c.uid],undefined);
    act(g,owner,{type:'attack',from:'combat',uid:c.uid,previousUse:c.lastCombatUse||0});
    assert.equal(p.anger,2);
    defend(g,owner?null:block);
    assert.equal(p.zones.combat.length,0);
    assert.equal(p.zones.discard.at(-1).uid,c.uid);
    pass(g);
    assert.throws(()=>act(g,owner,{type:'attack',from:'combat',uid:c.uid}));
  }
});

test('Red Double Strike discards after one use without Tokui Waza and expires if the extra use is declined',()=>{
  for(const tokui of ['', 'Red']){
    const g=table(),p=g.players[0];
    p.tokui=tokui;
    g.players[1].tokui='Red';
    const c=attack(g,doubleStrike);
    defend(g);
    assert.equal(p.zones.combat.length,tokui?1:0);
    if(tokui){pass(g);pass(g);assert.equal(g.phase,'Discard');}
    assert.equal(p.zones.combat.length,0);
    assert.equal(p.zones.discard.at(-1).uid,c.uid);
  }
});

test('The table marks the repeat attack and its inspector submits that exact card on its next Attack Phase',()=>{
  const g=table();
  g.players[0].tokui='Red';
  const c=attack(g,doubleStrike);
  defend(g);
  const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const ui=vm.createContext({seat:0,game:view(g,0),cardImage,attackPower,selected:null,esc:String,isLandscapeCard:()=>false});
  vm.runInContext(source.slice(source.indexOf('function cardHTML('),source.indexOf('function zoneHTML('))+
    source.slice(source.indexOf('function combatAction('),source.indexOf('function renderTableCardActions(')),ui);
  assert.doesNotMatch(ui.cardHTML(c,0,'combat',true),/>Again</);
  assert.match(ui.combatAction(c,'combat').reason,/Attack Phase/);
  pass(g);
  ui.game=view(g,0);
  assert.match(ui.cardHTML(c,0,'combat',true),/>Again</);
  const choice=ui.combatAction(c,'combat');
  assert.equal(choice.label,'Use Red Double Strike again');
  assert.equal(choice.reason,'');
  act(g,0,choice.action);
  assert.equal(g.pendingAttack.uid,c.uid);
  assert.equal(g.players[0].anger,2);
});

test('Red Face Slap checks only the defender’s current anger before defense, including after undo',()=>{
  assert.deepEqual(compileCard({id:slap}).warnings,[]);
  for(const owner of [0,1])for(const anger of [0,1,4]){
    const g=table(owner),p=g.players[owner],q=g.players[1-owner];
    p.anger=2;q.anger=anger;
    const c=attack(g,slap);
    assert.equal(p.anger,anger===0?3:2);
    assert.equal(q.anger,anger);
    assert.equal(damageTraits(g,g.pendingAttack).unpreventable,anger===0);
    assert.equal(damageTraits(g,g.pendingAttack).noEndurance,anger===0);
    assert.equal(g.pendingAttack.unstoppable,false);
    assert.throws(()=>act(g,owner,{type:'powerChoice',id:'fake',values:['yes']}));
    act(g,owner,{type:'undo'});
    assert.equal(g.players[owner].anger,2);
    assert.ok(g.players[owner].zones.hand.some(x=>x.uid===c.uid));
    assert.equal(g.players[1-owner].cardEffects?.personalityDisabled,undefined);
  }
});

test('Face Slap at zero anger bypasses Defense Shields and Endurance but permits a normal hand block',()=>{
  for(const anger of [0,1]){
    const g=table(),q=g.players[1];
    q.anger=anger;q.tokui='Red';q.stages=0;
    q.mastery=copy('trunks-144-red-style-mastery');
    q.zones.deck[0]=copy('cell-games-034-black-double-attack-drill');
    q.zones.drills.push(copy('cell-games-039-black-shifting-drill'));
    attack(g,slap);
    assert.equal(view(g,1).pendingAttack.passiveStop,anger>0);
    defend(g);
    assert.equal(g.pendingAttack,undefined);
    assert.equal(g.lastDamage.blocked,anger>0);
    assert.equal(g.lastDamage.life>0,anger===0);
  }
  const g=table();
  attack(g,slap);defend(g,block);
  assert.ok(g.lastDamage.blocked);
  assert.equal(g.players[0].anger,1);
});

test('Face Slap disables opposing Personality defenses, attacks and constants for this Combat only',()=>{
  const g=table(),q=g.players[1];
  q.anger=2;
  const mp=copy('trunks-182-vinegar');
  q.personalities[0]=mp;
  attack(g,slap);
  assert.ok(!view(g,1).players[1].availableCards.includes('mp:'+mp.uid));
  assert.throws(()=>act(g,1,{type:'respond',choice:'card',from:'mp',uid:mp.uid,attackVersion:g.pendingAttack.version}),/disabled/);
  defend(g);
  const level=copy('majin-buu-199-majin-buu');
  q.personalities[0]=level;
  assert.throws(()=>act(g,1,{type:'attack',from:'mp',uid:level.uid}),/disabled/);
  attack(g,physical);
  assert.equal(view(g,0).pendingAttack.damageEstimate.life,0);
  defend(g);pass(g);pass(g);
  assert.equal(g.phase,'Discard');
  assert.equal(q.cardEffects.personalityDisabled,undefined);
});

test('Red Slide checks anger after lowering it, then banishes up to ten bottom discards',()=>{
  for(const anger of [1,2,3]){
    const g=table(),p=g.players[0];
    p.anger=anger;
    p.zones.discard=Array.from({length:12},()=>copy(physical));
    const bottom=p.zones.discard.slice(0,10).map(c=>c.uid);
    attack(g,'frieza-005-red-energy-disk');
    defend(g,'babidi-023-red-slide');
    assert.equal(p.anger,anger-1);
    assert.deepEqual(p.zones.removed.map(c=>c.uid),anger<=2?bottom:[]);
  }
});

test('Red Physical Fortification uses its defender’s declaration and the other player’s anger together',()=>{
  for(const tokui of ['', 'Red'])for(const anger of [0,1]){
    const g=table();
    g.players[1].tokui=tokui;
    // Red Lunge Punch raises anger, so use an attack without an anger change.
    g.players[0].anger=anger;
    attack(g,'frieza-085-straining-outburst-move');
    defend(g,'fusion-074-red-physical-fortification');
    assert.equal(!!g.players[1].cardEffects?.floatingStops?.length,!!tokui&&anger===0);
  }
});

test('Red Uppercut offers focus at the actual cost and never asks whether the anger condition holds',()=>{
  for(const [anger,hasDrill,focus] of [[0,false,true],[1,true,false],[2,false,false],[3,true,true],[4,true,false]]){
    const g=table(),p=g.players[0],q=g.players[1],drill=copy('frieza-065-red-energy-defense-drill');
    q.anger=anger;
    if(hasDrill)p.zones.drills.push(drill);
    const c=copy('babidi-025-red-uppercut');
    p.zones.hand.push(c);
    act(g,0,{type:'play',uid:c.uid});
    if(anger<=1||hasDrill){
      const choice=g.pendingPower;
      assert.ok(choice&&!choice.ruling&&!choice.manual);
      const answer=values=>act(g,0,{type:'powerChoice',id:choice.id,values});
      if(anger<=1){
        assert.match(choice.prompt,/without discarding/);
        answer([focus?'yes':'no']);
      }else{
        assert.deepEqual(choice.options.map(o=>o.value),[drill.uid]);
        assert.throws(()=>answer(['yes']));
        answer(focus?[drill.uid]:[]);
      }
    }
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.pendingAttack.focused,focus);
    assert.equal(p.zones.discard.some(x=>x.uid===drill.uid),focus&&anger>1);
  }
});

test('An opponent’s declared style gates Orange Power Kick independently of the attacker’s style',()=>{
  for(const style of ['Red','Black','']){
    const g=table(),p=g.players[0];
    p.tokui='Black';g.players[1].tokui=style;
    const c=attack(g,'world-games-088-orange-power-kick');
    defend(g,block);
    assert.equal(p.zones.combat.includes(c),style==='Black');
    assert.equal(p.zones.removed.includes(c),style!=='Black');
  }
});

test('Conditional repeat attacks retain the extra use earned by the original performer',()=>{
  for(const hercule of [true,false]){
    const g=table(),p=g.players[0],goku=p.personalities[0];
    if(hercule)p.personalities[0]=copy('majin-buu-133-hercule');
    const c=attack(g,'world-games-005-black-quick-strike');
    defend(g,block);
    assert.equal(p.zones.combat.includes(c),hercule);
    if(hercule){
      p.personalities[0]=goku;
      pass(g);
      assert.equal(view(g,0).players[0].cardPowers[c.uid].repeats,1);
      act(g,0,{type:'attack',from:'combat',uid:c.uid});
      defend(g);
    }
    assert.equal(p.zones.removed.at(-1).uid,c.uid);
  }
});
