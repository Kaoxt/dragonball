import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const flight='world-games-071-namekian-flight',chain='babidi-002-black-chained-strike';
const speed='babidi-010-blue-speediness',squeal='kraft-k9-overhead-squeal';
const card=id=>({id,uid:crypto.randomUUID()});
function table() {
  const g=newGame('expanded');
  for(const seat of [0,1]) {
    addPlayer(g,String(seat),'Player '+seat);
    act(g,seat,{type:'load',deck:practiceDeck()});
  }
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});finishFirstPlayer(g);
  Object.assign(g,{phase:'Combat',turn:0,combatActor:0,combatSequence:0,combatId:1,combatDeclared:true});
  for(const p of g.players) {
    p.mastery=p.sensei=null;
    p.stages=10;
    p.tokui='';
    p.zones.deck=Array.from({length:12},()=>card('saiyan-006-red-lunge-punch'));
  }
  return g;
}
function attack(g,id,borrowedFrom){
  const c=card(id);
  if(borrowedFrom!=null)c.borrowedFrom=borrowedFrom;
  g.players[0].zones.hand.push(c);
  act(g,0,{type:'play',uid:c.uid});
  assert.ok(!g.pendingPower);
  assert.equal(g.pendingAttack.uid,c.uid);
  assert.ok(!g.lastShuffle,'The attack must stay in combat through the defense window.');
}
function respond(g,id){
  const c=id&&card(id);
  if(c)g.players[1].zones.hand.push(c);
  act(g,1,{type:'respond',attackVersion:g.pendingAttack.version,...(c?{choice:'card',from:'hand',uid:c.uid}:{choice:'take'})});
  assert.ok(!g.pendingPower&&!g.pendingAttack,'No manual ruling is needed.');
}
function destination(g,owner,id,zone){
  const matches=Object.values(g.players[owner].zones).flat().filter(c=>c.id===id);
  assert.equal(matches.length,1);
  assert.ok(g.players[owner].zones[zone].includes(matches[0]),id+' should end in '+zone);
  for(const seat of [0,1])assert.deepEqual(view(g,seat).lastShuffle?.owners,zone==='deck'?[owner]:undefined);
}

test('Namekian Flight uses the opponent’s Saiyan style for damage and the attacker’s declaration for reshuffling',()=>{
  for(const tokui of ['','Namekian']){
    const g=table();
    g.players[0].tokui=tokui;
    g.players[1].tokui='Saiyan';
    attack(g,flight);
    respond(g);
    assert.equal(g.lastDamage.stages,7);
    destination(g,0,flight,tokui?'deck':'discard');
  }
});
test('Black Chained Strike uses one condition for +3 life and the return to the Life Deck',()=>{
  for(const [self,other,bonus] of [['Black','Namekian',3],['','Namekian',0],['Black','Red',0]]){
    const g=table();
    g.players[0].tokui=self;
    g.players[1].tokui=other;
    attack(g,chain);
    assert.equal(view(g,1).pendingAttack.damageEstimate.life,bonus);
    respond(g);
    assert.equal(g.lastDamage.life,bonus);
    destination(g,0,chain,bonus?'deck':'discard');
  }
});
test('Blue Speediness blocks, then either raises anger and reshuffles or is banished',()=>{
  for(const [self,other,anger] of [['Blue','',2],['','',0],['Blue','Red',0]]){
    const g=table();
    g.players[0].tokui=other;
    g.players[1].tokui=self;
    attack(g,'saiyan-006-red-lunge-punch');
    respond(g,speed);
    assert.ok(g.lastDamage.blocked);
    assert.equal(g.players[1].anger,anger);
    destination(g,1,speed,anger?'deck':'removed');
  }
});
test('Overhead Squeal checks the 5-stage threshold even if blocked, discards only an Ally actually damaged',()=>{
  for(const stages of [4,5])for(const block of [false,true]){
    const g=table(),[p,q]=g.players;
    p.stages=stages;
    const target={...card('trunks-154-krillin'),stages:9,maxStages:10};
    q.zones.allies=[target];
    q.tablePowers={allyControl:{uid:target.uid,combat:1,forced:true}};
    attack(g,squeal);
    respond(g,block?'frieza-p9-red-blocking-hand':null);
    assert.equal(q.zones.allies.length,block?1:0);
    assert.equal(q.zones.discard.some(c=>c.id===target.id),!block);
    destination(g,0,squeal,stages===5?'deck':'discard');
  }
});
test('A borrowed attack returns to and reshuffles only its original owner’s pile',()=>{
  const g=table(),[p,q]=g.players;
  p.tokui='Orange';
  const before=p.zones.deck.map(c=>c.uid);
  const original=new Set(q.zones.deck.map(c=>c.uid));
  attack(g,flight,1);
  respond(g);
  destination(g,1,flight,'deck');
  assert.deepEqual(p.zones.deck.map(c=>c.uid),before);
  assert.ok(q.zones.deck.every(c=>!original.has(c.uid)));
});
