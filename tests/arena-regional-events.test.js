import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {cardPhaseTriggers} from '../public/card-effects.js';
import {computerActions} from '../public/arena-computer.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';
import {printing as card} from './arena-regional-fixture.js';

function extra(id) {
  const c=catalog.find(c=>c.id===id);
  assert.ok(c,id);
  return {...c,uid:crypto.randomUUID(),faceDown:false};
}
const punch=()=>extra('saiyan-006-red-lunge-punch');
function table(owner=0) {
  const g=newGame('expanded');
  addPlayer(g,'a','Player');addPlayer(g,'b','Opponent');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase:'Combat',turn:0,combatActor:owner,combatSequence:0,combatId:1,combatDeclared:true});
  for(const p of g.players) {
    p.mastery=p.sensei=null;p.stages=7;p.alignment='Hero';p.tokui='Orange';
    p.zones.deck=Array.from({length:18},punch);
    p.zones.hand=[];p.zones.discard=[];p.zones.senseiDeck=[];
  }
  return g;
}
function answer(g,...values) {
  const {seat,id}=g.pendingPower;
  act(g,seat,{type:'powerChoice',id,values});
}
function play(g,index) {
  const c=card(index);
  g.players[g.combatActor].zones.hand.push(c);
  act(g,g.combatActor,{type:'play',uid:c.uid});
  return c;
}
function wish(g) {
  const c=card(17);
  g.players[g.combatActor].zones.noncombat.push(c);
  act(g,g.combatActor,{type:'resolve',from:'noncombat',uid:c.uid});
}
function defend(g,c) {
  const seat=1-g.pendingAttack.owner;
  if(c)g.players[seat].zones.hand.push(c);
  act(g,seat,{type:'respond',attackVersion:g.pendingAttack.version,...(c?{choice:'card',from:'hand',uid:c.uid}:{choice:'take'})});
}
const ids=cards=>cards.map(c=>c.id);
test('Gust of Wind can target any legal level in one step or decline, with normal Drill cleanup',()=>{
  for(const target of ['1','3','stay']){
    const g=table(),[p,q]=g.players;
    q.level=target==='3'?1:3;
    q.zones.drills=[card(32),card(49),card(40)];
    play(g,24);
    assert.equal(view(g,1).pendingPower.options,undefined);
    assert.throws(()=>answer(g,'6'),/eligible/);
    answer(g,target);
    assert.equal(q.level,target==='stay'?3:Number(target));
    assert.ok(!q.tablePowers?.noMppv,'Only using a GT card to advance your own MP disables MPPV.');
    assert.equal(q.stages,target==='stay'?7:target==='1'?5:q.personalities[2].maxStages);
    assert.equal(q.zones.drills.length,target==='stay'?3:1);
    assert.equal(p.zones.removed[0].id,card(24).id);
    assert.equal(g.combatActor,1);
  }
});
test('Dazed forces two actual passes, expires at end of Combat and respects Breakfall in either pile',()=>{
  for (const zone of ['discard','removed',null]){
    const g=table(1),[p,q]=g.players;
    if(zone)p.zones[zone].push(extra('movie7-m27-breakfall'));
    play(g,26);
    assert.equal(g.combatActor,zone?0:1);
    assert.equal(q.zones.removed[0].id,card(26).id);
    if(zone)continue;
    play(g,29);
    assert.equal(g.combatActor,1);
    play(g,29);
    assert.equal(g.combatActor,0);
    assert.equal(g.log.filter(e=>e.text.includes('automatically passed because of Dazed')).length,2);
  }
  const g=table();
  play(g,26);act(g,0,{type:'passAttack'});
  assert.notEqual(g.phase,'Combat');
  assert.ok(!g.players[1].cardEffects.forcedPasses);
});
test('Mark of the Dragon finds only the three legal combat types, reveals the card, shuffles and banishes',()=>{
  const g=table(),p=g.players[0];
  const pool=[card(29),card(52),card(20),card(40),card(10),card(6)];
  p.zones.deck=pool;
  play(g,30);
  assert.deepEqual(ids(g.pendingPower.options.map(o=>o.card)),ids(pool.slice(0,3)));
  assert.ok(!JSON.stringify(view(g,1)).includes(pool[0].uid));
  answer(g,pool[0].uid);
  assert.equal(p.zones.hand[0].id,card(29).id);
  assert.ok(g.log.some(e=>e.text.includes('Found Super Saiyan Effect')));
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.equal(p.zones.removed[0].id,card(30).id);
});
test('Orange Breakout negates before any Event costs, then finds the first playable permanent and runs placement',()=>{
  const g=table(),[p,q]=g.players;
  const breakout=card(25),guard=card(33),duplicate=card(40);
  q.zones.hand=[breakout,card(31)];
  q.zones.drills=[card(40)];
  q.zones.discard=[card(9),guard,card(6),duplicate,punch()];
  const attack=extra('kid-buu-123-vile-energy');
  p.zones.hand=[attack];
  act(g,0,{type:'attack',from:'hand',uid:attack.uid});
  assert.deepEqual(g.pendingPower.options.map(x=>x.value),['yes','breakout','no']);
  answer(g,'breakout');
  assert.ok(!g.pendingAttack);
  assert.equal(p.stages,7);
  assert.deepEqual(ids(p.zones.discard),[attack.id]);
  assert.deepEqual(ids(q.zones.removed),[breakout.id]);
  assert.equal(q.zones.drills.at(-1).id,guard.id);
  assert.equal(g.pendingPower.seat,1);
  answer(g,card(27).name);
  assert.equal(q.zones.drills.at(-1).namedCard,card(27).name);
  assert.ok(!g.pendingPower);
  assert.equal(g.combatActor,1);
});
test('Orange Breakout requires a Tokui-Waza and can itself be negated by Sphere',()=>{
  const g=table(),[p,q]=g.players;
  p.zones.hand=[card(31)];
  q.zones.hand=[card(25)];q.zones.discard=[card(40)];
  play(g,26);
  assert.match(g.pendingPower.prompt,/Orange Breakout/);
  answer(g,'yes');answer(g,'yes');
  assert.equal(q.zones.drills.length,0);
  assert.equal(q.zones.discard.at(-1).id,card(25).id);
  assert.equal(g.combatActor,0);
  const g2=table();
  g2.players[0].tokui='';
  g2.players[0].zones.hand=[card(25)];
  assert.throws(()=>act(g2,0,{type:'play',uid:g2.players[0].zones.hand[0].uid}),/opponent plays an Event/);
  act(g2,0,{type:'passAttack'});play(g2,29);
  assert.ok(!g2.pendingPower);
});
test("Cell's Presence banishes Allies on both sides and leaves unrelated cards in play",()=>{
  const g=table();
  for(const p of g.players) {
    p.zones.allies=[extra('trunks-185-trunks'),extra('android-114-android-16')];
    p.zones.drills=[card(40)];
  }
  play(g,60);
  for(const p of g.players){
    assert.equal(p.zones.allies.length,0);
    assert.equal(p.zones.drills.length,1);
    assert.equal(p.zones.removed.length,p===g.players[0]?3:2);
  }
});
test("Hercule's Amazing Techniques plays and pays for a legal Sensei attack in the same Attack Phase",()=>{
  for(const owner of [0,1]){
    const g=table(owner),p=g.players[owner],q=g.players[1-owner];
    const energy=card(20);
    p.zones.senseiDeck=[card(60),energy,card(59)];q.zones.drills=[card(40)];
    play(g,62);
    assert.deepEqual(g.pendingPower.options.map(x=>x.value),[energy.uid]);
    assert.equal(view(g,1-owner).pendingPower.options,undefined);
    answer(g,energy.uid);
    assert.equal(p.stages,5);
    assert.equal(g.pendingAttack.cardId,energy.id);
    assert.equal(p.zones.removed.at(-1).id,card(62).id);
    answer(g,g.pendingPower.options[0].value);
    assert.equal(q.zones.drills.length,0);
    defend(g);
    assert.equal(g.combatActor,1-owner);
    assert.equal(g.lastDamage.life,4);
    assert.equal(p.zones.discard.at(-1).id,energy.id);
  }
});
test('Sensei search skips unaffordable attacks and can resolve with no legal targets',()=>{
  const g=table();
  g.players[0].stages=0;g.players[0].zones.senseiDeck=[card(58),card(59)];
  play(g,62);
  assert.ok(!g.pendingPower&&!g.pendingAttack);
  assert.equal(g.combatActor,1);
});
test("Your Wish Has Been Granted privately reveals the hand, blocks illegal choices and returns a used attack to its owner",()=>{
  const g=table(),[p,q]=g.players;
  const target=card(20),mp=card(0),block=extra('frieza-p9-red-blocking-hand');
  q.zones.hand=[mp,target,block];
  wish(g);
  assert.equal(view(g,1).pendingPower.options,undefined);
  const options=view(g,0).pendingPower.options;
  assert.deepEqual(options.map(c=>c.disabled),[true,false,true]);
  assert.throws(()=>answer(g,mp.uid),/eligible/);
  answer(g,target.uid);
  assert.equal(g.pendingAttack.owner,0);
  assert.equal(p.stages,p.personalities[0].maxStages-2);
  defend(g);
  assert.equal(q.zones.discard.at(-1).id,target.id);
  assert.deepEqual(ids(p.zones.discard),[card(17).id]);
  assert.equal(g.combatActor,1);
});
test('A borrowed Event can be negated. A borrowed Drill triggers on placement and returns when removed',()=>{
  const g=table(),[p,q]=g.players;
  const stolen=card(29);q.zones.hand=[stolen,card(31)];
  wish(g);answer(g,stolen.uid);
  assert.match(g.pendingPower.prompt,/Sphere/);
  answer(g,'yes');
  assert.deepEqual(ids(q.zones.discard),[card(31).id,stolen.id]);
  assert.equal(g.combatActor,1);
  const drill=card(33);p.zones.hand=[drill];
  wish(g);answer(g,drill.uid);answer(g,card(29).name);
  assert.equal(q.zones.drills.at(-1).namedCard,card(29).name);
  act(g,1,{type:'move',from:'drills',to:'discard',uid:drill.uid});
  assert.equal(p.zones.discard.at(-1).id,drill.id);
});
test('Old School Beatdown conceals its title and Focused status, then Empower replaces the later text',()=>{
  const g=table(),[p,q]=g.players;
  const attack=play(g,61);
  const opponent=JSON.stringify(view(g,1));
  assert.ok(!opponent.includes(attack.id)&&!opponent.includes(attack.name));
  assert.equal(view(g,1).pendingAttack.focused,undefined);
  assert.equal(view(g,1).pendingAttack.type,'physical');
  assert.equal(view(g,0).pendingAttack.cardId,attack.id);
  assert.equal(g.pendingPower,undefined);
  q.stages=0;
  defend(g,extra('shadow-dragon-156-saiyan-aegis'));
  assert.match(g.pendingPower.prompt,/Empower/);
  answer(g,'0');
  assert.ok(!g.pendingAttack&&!g.pendingPower);
  assert.ok(!g.lastDamage.blocked);
  assert.ok(g.lastDamage.life>=6);
  assert.equal(p.anger,0);
  assert.equal(p.zones.discard.at(-1).id,attack.id);
});
test('Unempowered Old School Beatdown shifts, augments, trains, raises anger and discards selected Sensei cards even when blocked',()=>{
  const g=table(),[p,q]=g.players;
  const cost=punch(),ultra=card(30),ability=extra('shadow-dragon-015-black-sinister-strike');
  p.mastery=card(3);p.zones.hand=[cost];p.zones.deck.push(ultra);
  p.zones.noncombat=[card(9)];p.zones.discard=[card(9),ability];
  q.zones.senseiDeck=[card(58),card(59)];
  play(g,61);defend(g,extra('frieza-p9-red-blocking-hand'));
  answer(g,'none');
  answer(g,cost.uid);
  assert.deepEqual(ids(g.pendingPower.options.map(o=>o.card)),[ultra.id]);
  answer(g,ultra.uid);
  assert.equal(p.zones.noncombat.length,2);
  answer(g,ability.uid);
  assert.equal(p.anger,2);
  assert.equal(view(g,1).pendingPower.options,undefined);
  answer(g,q.zones.senseiDeck[1].uid);
  assert.equal(q.zones.senseiDeck.length,1);
  assert.equal(p.zones.removed.at(-1).id,card(61).id);
  assert.ok(g.lastDamage.blocked);
  assert.equal(p.trained[0].id,ability.id);
  cardPhaseTriggers(g,'Declare');
  assert.equal(p.trained.length,0);
  assert.ok(ids(p.zones.hand).includes(ability.id));
});
test('The computer can resolve a masked Sensei attack through reload and West Kai’s parity call',()=>{
  const g=table(),[p,q]=g.players;
  q.personalities=[card(0),card(1),card(2)];
  p.zones.senseiDeck=[card(61)];
  play(g,62);
  let restored=JSON.parse(JSON.stringify(g));
  const steps=[];
  for(let n=0;n<8&&restored.pendingPower;n++){
    const {seat,key}=restored.pendingPower;
    steps.push(key);
    const [choice]=computerActions(view(restored,seat),seat);
    assert.ok(choice,key);
    act(restored,seat,choice);
    restored=JSON.parse(JSON.stringify(restored));
  }
  assert.ok(steps.includes('westKaiParity'));
  assert.ok(!restored.pendingPower&&!restored.pendingAttack);
  assert.equal(restored.combatActor,1);
  assert.equal(restored.players[0].zones.senseiDeck.length,0);
});
test('Wish may use an eligible opposing Setup now and returns the Setup to the correct discard pile',()=>{
  const g=table(),[p,q]=g.players,setup=card(9),event=card(26);
  p.zones.deck.push(event);q.zones.hand=[setup];
  wish(g);answer(g,setup.uid);
  assert.equal(g.pendingPower.seat,0);
  answer(g,event.uid);
  assert.equal(p.zones.hand[0].id,event.id);
  assert.equal(q.zones.discard[0].id,setup.id);
  assert.equal(g.combatActor,1);
});
test('If all cards in the revealed hand are illegal, the CPU can continue without targeting one',()=>{
  const g=table(),q=g.players[1];
  q.zones.hand=[card(0),card(25),card(31)];
  wish(g);
  assert.equal(g.pendingPower.max,0);
  const [choice]=computerActions(view(g,0),0);
  assert.deepEqual(choice.values,[]);
  act(g,0,choice);
  assert.equal(q.zones.hand.length,3);
  assert.equal(g.combatActor,1);
});
