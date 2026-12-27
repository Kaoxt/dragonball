import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act} from '../public/game.js';
import {catalog} from '../public/cards/catalog.js';
import {compileCard,playerCondition} from '../public/card-rules.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

function card(id) {
  const entry=catalog.find(c=>c.id===id);
  assert.ok(entry,id);
  return {...entry,uid:crypto.randomUUID()};
}
function combat() {
  const g=newGame();
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase:'Combat',turn:0,combatActor:0,combatId:1,combatSequence:0});
  for(const p of g.players){p.mastery=p.sensei=null;p.stages=2;}
  return g;
}
function play(g,id) {
  const c=card(id);
  g.players[0].zones.hand.push(c);
  act(g,0,{type:'play',uid:c.uid});
  assert.ok(!g.pendingPower?.ruling,g.pendingPower?.prompt);
}

test('Dragon Ball thresholds count the correct sides and keep the actual card choices',()=>{
  for(const count of [2,3]){
    const g=combat(),[p,q]=g.players;
    p.zones.dragonballs=[card('saiyan-015-earth-dragon-ball-1')];
    q.zones.dragonballs=['saiyan-016-earth-dragon-ball-2','saiyan-075-earth-dragon-ball-3'].slice(0,count-1).map(card);
    p.zones.allies=[card('saiyan-167-krillin')];
    play(g,'baby-157-red-torso-pound');
    if(count===2)assert.equal(g.pendingPower,undefined);
    else {
      assert.equal(g.pendingPower.min,0);
      assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),['saiyan-167-krillin']);
    }
  }
  for(const count of [2,3]){
    const g=combat(),[p,q]=g.players;
    p.zones.dragonballs=[card('saiyan-076-earth-dragon-ball-4')];
    q.zones.dragonballs=['saiyan-015-earth-dragon-ball-1','saiyan-016-earth-dragon-ball-2','saiyan-075-earth-dragon-ball-3'].slice(0,count).map(card);
    play(g,'babidi-041-black-surprise-maneuver');
    if(count===2)assert.equal(g.pendingPower,undefined);
    else assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),q.zones.dragonballs.map(c=>c.id));
  }
});

test('Circle of Power counts only the user’s Allies and Orange Ki Assault counts Drills',()=>{
  for(const count of [3,4]){
    const g=combat(),[p,q]=g.players;
    p.zones.allies=['saiyan-167-krillin','saiyan-161-piccolo','saiyan-171-raditz','saiyan-173-vegeta'].slice(0,count).map(card);
    q.zones.allies=[card('saiyan-175-vegeta')];
    play(g,'baby-op3-circle-of-power');
    assert.equal(g.pendingPower,undefined);
    assert.equal(p.level,count===4?2:1);
  }
  for(const count of [3,4]){
    const g=combat(),[p,q]=g.players;
    p.stages=10;
    p.zones.drills=['saiyan-124-red-penetrating-defense-drill','saiyan-128-red-knee-pick-drill',
      'saiyan-132-red-rolling-drill','saiyan-139-red-wrist-control-drill'].slice(0,count).map(card);
    q.zones.noncombat=[card('frieza-013-empowerment')];
    play(g,'baby-144-orange-ki-assault');
    if(count===3)assert.equal(g.pendingPower,undefined);
    else assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),['frieza-013-empowerment']);
  }
});

test('each Flying Kick gains stages only for its counterpart in its own discard pile',()=>{
  const kicks=['world-games-009-blue-flying-kick','world-games-028-red-flying-kick'];
  for(const index of [0,1])for(const owner of [0,1]){
    const g=combat();
    g.players[owner].zones.discard=[card(kicks[1-index])];
    play(g,kicks[index]);
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.players[0].stages,owner===0?7:2);
  }
});

test('discard conditions use the printed edge and require the full count',()=>{
  const red='saiyan-006-red-lunge-punch',saiyan='saiyan-018-saiyan-arm-throw';
  for(const [ids,returned] of [[[],0],[[red],0],[[red,red,saiyan],0],[[saiyan,red,red],2]]){
    const g=combat(),[p]=g.players;
    p.zones.discard=ids.map(card);
    const before=p.zones.deck.length;
    play(g,'baby-073-red-hypersonic-knockout');
    assert.equal(g.pendingPower,undefined);
    assert.equal(p.zones.deck.length,before+returned);
  }
  const [p,q]=combat().players;
  p.zones.discard=[saiyan,red,red,red].map(card);
  assert.equal(playerCondition('the bottom card of your discard pile is Saiyan Style')(p,q),true);
  assert.equal(playerCondition('the top card of your discard pile is Saiyan')(p,q),false);
  assert.equal(playerCondition('the bottom 3 cards of your discard pile are Red Style')(p,q),false);
  p.zones.discard.reverse();
  assert.equal(playerCondition('the bottom 3 cards of your discard pile are Red Style')(p,q),true);
  const more=playerCondition('your opponent has more cards in their discard pile than you do in yours');
  assert.equal(more(p,q),false);
  assert.equal(more(q,p),true);
});

test('Kami’s Idea compares stages strictly and Krillin’s Surprise checks the current MP and level',()=>{
  for(const stages of [1,2,3]){
    const g=combat(),[p,q]=g.players;
    q.stages=stages;
    const setup=card('cell-p3-kamis-idea');
    p.zones.noncombat=[setup];p.zones.discard=[card('saiyan-006-red-lunge-punch')];
    act(g,0,{type:'usePower',from:'noncombat',uid:setup.uid,key:'card',previousUse:0});
    assert.equal(g.pendingPower,undefined);
    assert.equal(p.stages,stages>2?10:2);
  }
  const check=playerCondition(compileCard({id:'cell-games-p10-krillins-surprise'}).immediate[0].condition);
  const [p,q]=combat().players;
  p.zones.allies=[card('saiyan-167-krillin')];
  assert.equal(check(p,q),false);
  p.personalities[0]=p.zones.allies.pop();
  assert.equal(check(p,q),true);
  p.personalities[1]=card('saiyan-168-krillin');
  p.level=2;
  assert.equal(check(p,q),false);
});
