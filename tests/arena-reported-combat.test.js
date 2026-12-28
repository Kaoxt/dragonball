import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {catalog} from '../public/cards/catalog.js';
import {computerActions} from '../public/arena-computer.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const physical='saiyan-006-red-lunge-punch', block='frieza-p9-red-blocking-hand', energy='frieza-005-red-energy-disk';
const sphere='trunks-084-trunks-energy-sphere', effect='androids-saga-previews-04-super-saiyan-effect';
const assault='kid-buu-065-orange-vegeta-s-assault', drill='frieza-072-black-energy-stamina-drill';
const doubleStrike='world-games-095-red-double-strike', confrontation='trunks-p02-confrontation';
function card(id) {
  const c=catalog.find(c=>c.id===id);
  assert.ok(c,id);
  return {...c,uid:crypto.randomUUID()};
}
function table(owner=0) {
  const g=newGame();
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for (const seat of [0,1]) act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase:'Combat',turn:0,combatActor:owner,combatId:1,combatSequence:0});
  for (const p of g.players) {
    p.mastery=p.sensei=null;
    p.stages=8;p.alignment='Hero';
    p.zones.deck=Array.from({length:30},()=>card(physical));
    p.zones.hand=[];p.zones.discard=[];
  }
  return g;
}
function play(g,id) {
  const c=card(id),seat=g.combatActor;
  g.players[seat].zones.hand.push(c);
  act(g,seat,{type:'play',uid:c.uid});
  return c;
}
function answer(g,...values) {
  const {id,seat}=g.pendingPower;
  act(g,seat,{type:'powerChoice',id,values});
}
function defend(g,id) {
  const seat=1-g.pendingAttack.owner,action={type:'respond',attackVersion:g.pendingAttack.version,choice:'take'};
  if (id) {
    const c=card(id);
    g.players[seat].zones.hand.push(c);
    Object.assign(action,{choice:'card',from:'hand',uid:c.uid});
  }
  act(g,seat,action);
}
const computer=(g,seat)=>computerActions(view(g,seat),seat);
const offered=(g,seat,c,zone='hand')=>view(g,seat).players[seat].availableCards.includes(zone+':'+c.uid);

test('Super Saiyan Effect blocks opposing physical attack cards in hand and repeat attacks for one Combat only',()=>{
  for (const owner of [0,1]) {
    const other=1-owner,g=table(other),p=g.players[other];
    p.tokui='Red';
    const repeat=play(g,doubleStrike);
    defend(g,block);
    const punch=card(physical),disk=card(energy);
    p.zones.hand.push(punch,disk);
    play(g,effect);
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.combatActor,other);
    assert.ok(offered(g,other,disk));
    assert.ok(!offered(g,other,punch));
    assert.ok(!offered(g,other,repeat,'combat'));
    assert.ok(!computer(g,other).some(a=>a.type==='attack'&&[repeat.uid,punch.uid].includes(a.uid)));
    assert.throws(()=>act(g,other,{type:'play',uid:punch.uid}),/Super Saiyan Effect/);
    assert.throws(()=>act(g,other,{type:'attack',from:'combat',uid:repeat.uid,previousUse:repeat.lastCombatUse||0}),/Super Saiyan Effect/);
    act(g,other,{type:'passAttack'});
    play(g,physical);
    defend(g,block);
    assert.equal(g.pendingAttack,undefined);
    assert.ok(!offered(g,other,punch));
    g.combatId++;
    assert.ok(offered(g,other,punch));
  }
});

test('Sphere waits for the opponent’s Event, negates it before revealing hands and spends both cards',()=>{
  const g=table(),p=g.players[0],q=g.players[1],counter=card(sphere),secret=card(energy);
  p.zones.hand.push(counter);
  assert.ok(!offered(g,0,counter));
  assert.throws(()=>act(g,0,{type:'play',uid:counter.uid}),/opponent plays an Event/);
  p.zones.hand=[];
  q.zones.hand.push(counter,secret);
  const event=play(g,confrontation),request=view(g,1).pendingPower;
  assert.equal(request.chooser,1);
  assert.match(request.prompt,/Energy Sphere.*Confrontation/);
  assert.equal(view(g,0).pendingPower.options,undefined);
  assert.ok(!JSON.stringify(view(g,0)).includes(secret.uid));
  assert.throws(()=>act(g,0,{type:'powerChoice',id:request.id,values:['yes']}),/no longer yours/);
  const ai=computer(g,1)[0];
  assert.deepEqual(ai.values,['yes']);
  act(g,1,ai);
  assert.equal(g.pendingPower,undefined);
  assert.equal(g.combatActor,1);
  assert.equal(p.zones.discard[0].uid,event.uid);
  assert.equal(q.zones.discard[0].uid,counter.uid);
  assert.deepEqual(q.zones.hand.map(c=>c.uid),[secret.uid]);
  assert.throws(()=>act(g,1,ai),/no longer yours/);
});

test('Declining Sphere resumes Confrontation once and lets its user choose a card to shuffle back',()=>{
  const g=table(),p=g.players[0],q=g.players[1],counter=card(sphere),target=card(physical);
  q.zones.hand.push(counter,target);
  const event=play(g,confrontation);
  answer(g,'no');
  const request=view(g,0).pendingPower;
  assert.deepEqual(request.options.map(o=>o.value),['1:hand:'+counter.uid,'1:hand:'+target.uid]);
  answer(g,request.options[1].value);
  assert.equal(g.pendingPower,undefined);
  assert.equal(g.combatActor,1);
  assert.equal(p.cardEffects.uses[event.uid].count,1);
  assert.deepEqual(q.zones.hand.map(c=>c.uid),[counter.uid]);
  assert.equal(q.zones.deck.length,31);
});

test('Sphere can negate another Sphere and the original Event then resolves',()=>{
  const g=table(1);
  for (const p of g.players) p.zones.hand.push(card(sphere));
  const punch=card(physical);
  g.players[0].zones.hand.push(punch);
  play(g,effect);
  answer(g,'yes');
  assert.equal(view(g,1).pendingPower.chooser,1);
  answer(g,'yes');
  assert.equal(g.pendingPower,undefined);
  assert.equal(g.combatActor,0);
  assert.ok(!offered(g,0,punch));
  for (const p of g.players) assert.equal(p.zones.discard.filter(c=>c.id===sphere).length,1);
});

test('Sphere can interrupt an Event attack before costs and never interrupts an Energy Combat attack',()=>{
  const g=table(),p=g.players[0],q=g.players[1];
  q.zones.hand.push(card(sphere));
  play(g,'kid-buu-123-vile-energy');
  assert.equal(p.stages,8);
  assert.equal(g.pendingAttack,undefined);
  answer(g,'yes');
  assert.equal(p.stages,8);
  assert.equal(g.pendingAttack,undefined);
  assert.equal(g.combatActor,1);
  p.zones.hand.push(card(sphere));
  const attack=play(g,'android-070-orange-stare-down');
  assert.equal(g.pendingAttack.cardId,attack.id);
  assert.equal(g.pendingPower,undefined);
  defend(g);
  assert.equal(g.combatActor,0);
});

test('Sphere can interrupt an Event defense before stage payment or allow the block to resolve',()=>{
  for (const negate of [true,false]) {
    const g=table(),p=g.players[0],q=g.players[1];
    p.zones.hand.push(card(sphere));
    play(g,energy);
    defend(g,'trunks-017-black-defensive-aura');
    assert.equal(view(g,0).pendingPower.chooser,0);
    assert.equal(q.stages,8);
    answer(g,negate?'yes':'no');
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.pendingAttack,undefined);
    assert.equal(q.stages,negate?8:7);
    assert.equal(q.zones.deck.length,negate?24:30);
    assert.equal(g.combatActor,1);
  }
});

test('Orange Vegeta’s Assault survives a block and can pay one Drill for each subsequent AT +3 attack',()=>{
  const g=table(),p=g.players[0],one=card(drill),two=card(drill);
  p.zones.drills.push(one,two);
  assert.equal(view(g,0).assaultAttackOption,false);
  play(g,assault);
  assert.equal(g.pendingPower,undefined);
  defend(g,block);
  assert.equal(view(g,0).assaultAttackOption,false);
  act(g,1,{type:'passAttack'});
  const repeat=()=>act(g,0,{type:'assaultAttack',expectedVersion:g.version});
  assert.equal(view(g,0).assaultAttackOption,true);
  assert.equal(view(g,1).assaultAttackOption,false);
  assert.throws(()=>act(g,0,{type:'assaultAttack',expectedVersion:g.version-1}),/changed/);
  repeat();
  assert.deepEqual(view(g,0).pendingPower.options.map(o=>o.value),[one.uid,two.uid]);
  assert.throws(()=>answer(g,one.uid,two.uid),/required number/);
  assert.throws(()=>answer(g,'not-a-drill'),/eligible/);
  answer(g);
  assert.equal(p.zones.drills.length,2);
  assert.equal(g.combatActor,0);
  repeat();
  answer(g,two.uid);
  assert.deepEqual(p.zones.drills.map(c=>c.uid),[one.uid]);
  assert.equal(p.zones.discard.at(-1).uid,two.uid);
  assert.equal(g.pendingAttack.type,'physical');
  assert.equal(g.pendingAttack.damage,'AT +3 stages');
  assert.equal(g.pendingAttack.from,'rule');
  defend(g,block);
  act(g,1,{type:'passAttack'});
  act(g,0,computer(g,0).find(a=>a.type==='assaultAttack'));
  act(g,0,computer(g,0)[0]);
  assert.equal(p.zones.drills.length,0);
  const before=g.players[1].stages;
  defend(g);
  assert.ok(g.players[1].stages<=before-3);
  act(g,1,{type:'passAttack'});
  assert.equal(view(g,0).assaultAttackOption,false);
  assert.throws(repeat,/eligible Drill/);
  p.zones.drills.push(card(drill));
  p.mastery=card('majin-buu-131-freestyle-mastery');
  assert.equal(view(g,0).assaultAttackOption,false);
  p.mastery=null;
  assert.equal(view(g,0).assaultAttackOption,true);
  g.combatId++;
  assert.equal(view(g,0).assaultAttackOption,false);
});

test('An unaffordable Event never opens a Sphere window or traps a defender',()=>{
  const g=table(),p=g.players[0],q=g.players[1];
  const aura=card('trunks-017-black-defensive-aura');
  p.zones.hand.push(card(sphere));
  q.zones.hand.push(aura);
  q.stages=0;
  play(g,energy);
  assert.equal(offered(g,1,aura),false);
  assert.throws(()=>act(g,1,{type:'respond',choice:'card',from:'hand',uid:aura.uid,
    attackVersion:g.pendingAttack.version}),/Not enough power stages/);
  assert.equal(g.pendingPower,undefined);
  defend(g);
  assert.equal(g.combatActor,1);
  const meeting=card('lost-episodes-001-a-meeting-of-the-minds');
  q.zones.hand.push(meeting);
  assert.throws(()=>act(g,1,{type:'play',uid:meeting.uid}),/Not enough cards in hand/);
  q.zones.hand.push(card(sphere));
  act(g,1,{type:'play',uid:meeting.uid});
  answer(g,'yes');
  // A counter-Sphere would leave fewer than the two cards required for the cost.
  assert.equal(g.pendingPower,undefined);
  assert.equal(g.combatActor,0);
  assert.equal(q.zones.hand.length,2);
});

test('Caught Off Guard Drill suppresses a named Sphere without stopping the Event',()=>{
  const g=table(),q=g.players[1],counter=card(sphere),punch=card(physical);
  q.zones.hand.push(counter,punch);
  g.players[0].zones.drills.push({...card('cell-games-111-caught-off-guard-drill'),namedCard:counter.name});
  play(g,effect);
  assert.equal(g.pendingPower,undefined);
  assert.equal(g.combatActor,1);
  assert.ok(!offered(g,1,punch));
  assert.equal(q.zones.hand.length,2);
});

test('Sphere interrupts West Kai’s Pure Defense before the draw and resumes her parity choice once',()=>{
  for (const negate of [true,false]) {
    const g=table(),p=g.players[0],q=g.players[1];
    q.personalities=[1,2,3].map(n=>card('cosmic-anthology-ca'+n+'-supreme-west-kai'));
    p.zones.hand.push(card(sphere));
    q.zones.hand.push(card('movie-8-broly-the-legendary-super-saiyan-024-pure-defense'));
    play(g,physical);
    assert.equal(g.pendingPower.key,'pure');
    answer(g,'yes');
    assert.equal(g.pendingPower.job.key,'energy-sphere');
    assert.equal(q.zones.deck.length,30);
    const restored=JSON.parse(JSON.stringify(g));
    answer(restored,negate?'yes':'no');
    assert.equal(restored.pendingPower.key,'westKaiParity');
    assert.equal(restored.players[1].zones.deck.length,negate?30:29);
    assert.equal(restored.players[1].zones.discard.length,1);
    answer(restored,'odd');
    assert.equal(restored.pendingPower,undefined);
    assert.equal(restored.pendingAttack,undefined);
    assert.equal(restored.lastDamage.blocked,true);
    assert.equal(restored.players[0].anger,negate?1:0);
  }
});

test('A negated Event defense still permits manual damage resolution without a second defense',()=>{
  const g=table();
  g.players[0].zones.hand.push(card(sphere));
  play(g,energy);
  g.pendingAttack.damage='Variable damage';
  defend(g,'cell-078-smokescreen');
  answer(g,'yes');
  assert.equal(g.players[1].zones.discard[0].id,'cell-078-smokescreen');
  assert.equal(g.pendingPower.manual,true);
  assert.match(g.pendingPower.prompt,/attack hits/);
  answer(g,'done');
  assert.equal(g.pendingAttack,undefined);
  assert.equal(g.combatActor,1);
});
