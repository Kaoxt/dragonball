import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, addPlayer, act, view} from '../public/game.js';
import {computerActions} from '../public/arena-computer.js';
import {changeAnger} from '../public/table-powers.js';
import {compileCard} from '../public/card-rules.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';
import {regionalDeck,printing as card} from './arena-regional-fixture.js';

function setup(seat=0) {
  const g=newGame('expanded');
  for(const i of [0,1]){
    addPlayer(g,'token'+i,'Player '+i);
    act(g,i,{type:'load',deck:i===seat?regionalDeck():practiceDeck(true)});
  }
  act(g,0,{type:'start'});
  return g;
}
function begin(g) {
  for(const i of [0,1])act(g,i,{type:'ready'});
  finishFirstPlayer(g);
}
function answer(g,...values){
  const q=g.pendingPower;
  assert.ok(q,'missing power choice');
  assert.ok(!q.manual&&!q.ruling,q.prompt);
  assert.equal(view(g,1-q.seat).pendingPower.options,undefined);
  act(g,q.seat,{type:'powerChoice',id:q.id,values});
}
const select=(g,...indexes)=>answer(g,...indexes.map(i=>g.pendingPower.options[i].value));
function table(phase='Combat'){
  const g=setup();
  begin(g);
  while(g.pendingPower)answer(g,'no');
  Object.assign(g,{phase,turn:0,combatActor:0,combatId:1,combatSequence:0});
  for(const p of g.players){p.mastery=p.sensei=null;p.stages=4;}
  return g;
}
function play(g,n){
  const c=card(n);g.players[0].zones.hand.push(c);
  act(g,0,{type:'play',uid:c.uid});return c;
}
function use(g,n){
  const c=card(n);g.players[0].zones.noncombat.push(c);
  act(g,0,{type:'usePower',key:'card',from:'noncombat',uid:c.uid,previousUse:0});
  return c;
}
const step=(g,combat)=>act(g,g.turn,{type:'turnAction',expectedVersion:g.version,combat});

test('all 63 regional printings have Arena rules without manual clauses',()=>{
  const d=regionalDeck();
  const cards=[...d.personalities,d.mastery,d.sensei,...d.cards,...d.senseiDeck];
  assert.equal(new Set(cards.map(c=>c.id)).size,63);
  for(const c of cards){
    // Masteries and Sensei use the separate table power registry.
    if(['Mastery','Sensei','Location'].includes(c.type))continue;
    assert.deepEqual(compileCard(c).warnings,[],c.name);
  }
});

test('Piccolo Sensei privately exchanges exact cards, then the two pregame effects finish before draw order',()=>{
  for(const seat of [0,1]){
    const g=setup(seat),p=g.players[seat],cpu=1-seat;
    assert.equal(view(g,cpu).players[seat].piccoloSwapCards,null);
    assert.equal(view(g,seat).players[seat].piccoloSwapCards.length,80);
    const incoming=p.zones.senseiDeck.find(c=>c.id===card(59).id),outgoing=p.zones.deck.find(c=>c.id===card(5).id);
    act(g,seat,{type:'senseiSwap',uids:[incoming.uid],deckUids:[outgoing.uid]});
    assert.ok(p.zones.deck.some(c=>c.id===incoming.id));
    assert.ok(p.zones.senseiDeck.some(c=>c.id===outgoing.id));
    begin(g);
    assert.equal(g.pendingPower.seat,seat);
    assert.equal(view(g,cpu).pendingPower.sourceName,'Sensei Deck');
    assert.equal(view(g,seat).pendingPower.sourceName,card(57).name);
    answer(g,'yes');
    assert.ok(p.zones.noncombat.some(c=>c.id===card(57).id));
    assert.equal(view(g,cpu).pendingPower.sourceName,'Life Deck');
    answer(g,'yes');if(g.pendingPower)select(g,0);
    assert.ok(p.zones.drills.some(c=>c.id===card(36).id));
    assert.equal(p.zones.deck.length,79);
    assert.equal(p.zones.senseiDeck.length,5);
    assert.equal(g.phase,'Draw');
    step(g);assert.ok(view(g,g.turn).pendingPower.drawOrder);
  }
});
test('You’re Invited offers a paid declaration during opposing Power Up and respects field and Long Journey skips',()=>{
  for(const skip of ['','field','journey']){
    const g=table('Planning'),[p,q]=g.players;
    q.zones.noncombat.push(card(57));q.zones.hand=[card(9)];
    if(skip==='field')play(g,5);
    if(skip==='journey')p.cardEffects={longJourneyTurns:2};
    step(g);
    assert.equal(g.phase,'Power Up');
    assert.equal(g.pendingPower.seat,1);
    answer(g,'yes');select(g,0);
    assert.equal(q.zones.discard.at(-1).id,card(9).id);
    assert.equal(q.zones.removed.at(-1).id,card(57).id);
    step(g);
    assert.equal(view(g,0).forceDeclaration,true);
    assert.equal(computerActions(view(g,0),0)[0].combat,true);
    assert.throws(()=>step(g,false),/Invited/);
    step(g,true);
    if(skip){
      assert.equal(g.phase,'Draw');
      assert.equal(g.turn,1);
      assert.equal(q.zones.hand.length,0);
      assert.equal(q.zones.discard.length,1);
    }else assert.equal(g.phase,'Combat');
  }
});
test('Winter Countryside caps gains by source per player, resets next turn and leaves losses intact',()=>{
  const g=table('Planning'),[p,q]=g.players;
  play(g,5);
  const first={owner:0,source:card(20)},second={owner:0,source:card(20)};
  changeAnger(g,first,0,3);changeAnger(g,first,0,2);changeAnger(g,first,1,5);
  assert.equal(p.anger,1);assert.equal(q.anger,1);
  changeAnger(g,second,0,4);assert.equal(p.anger,2);
  changeAnger(g,second,0,-2);assert.equal(p.anger,0);
  g.turnNumber++;changeAnger(g,first,0,4);assert.equal(p.anger,1);
  p.zones.location=[];changeAnger(g,first,0,2);assert.equal(p.anger,3);
});

test('Dragon Balls 3, 5 and 7 recover the correct discards and HUH??? can banish a ball from either player',()=>{
  for(const index of [6,7,8]){
    const g=table('Planning'),[p,q]=g.players;
    const discards=[9,10,11,12,13,14].map(card);p.zones.discard=[...discards];
    play(g,index);
    assert.equal(p.stages,p.personalities[0].maxStages);
    if(index===6)assert.deepEqual(p.zones.hand.map(c=>c.id),discards.slice(3).reverse().map(c=>c.id));
    if(index===7){assert.equal(g.pendingPower.max,5);select(g,1,3);assert.equal(p.zones.discard.length,4);assert.ok(g.lastShuffle);}
    if(index===8){select(g,3,0,5);assert.deepEqual(p.zones.deck.slice(0,3).map(c=>c.id),[12,9,14].map(i=>card(i).id));}
    q.zones.dragonballs=[card(index===8?7:8)];
    g.phase='Combat';use(g,59);
    assert.equal(g.pendingPower.options.length,2);
    const victim=index===6?0:1;
    select(g,victim);
    assert.equal(g.players[victim].zones.dragonballs.length,0);
    assert.equal(p.zones.removed.some(c=>c.id===card(59).id),true);
  }
});
test('Hero’s Lucky Break names before searching and Trunks’ Reconstruction plays only eligible Allies, Drills or Setups',()=>{
  for(const n of [14,15]) {
    const g=table(),p=g.players[0];
    p.zones.deck=[6,9,20,24,33,46].map(card);
    use(g,n);
    if(n===14) {
      assert.ok(g.pendingPower.options.some(o=>o.label===card(13).name));
      assert.throws(()=>answer(g,card(20).name));
      answer(g,card(33).name);
    }
    assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),(n===14?[33]:[9,33,46]).map(i=>card(i).id));
    select(g,n===14?0:1);
    assert.ok(g.lastShuffle);
    assert.match(g.pendingPower.prompt,/Name a card/);
    answer(g,card(20).name);
    assert.equal(p.zones.drills[0].namedCard,card(20).name);
    assert.equal(p.zones[n===14?'discard':'removed'].at(-1).id,card(n).id);
  }
});
test('Krillin’s Concentration takes an Event and Don’t You Just Hate That banishes up to two opposing permanents',()=>{
  const g=table(),[p,q]=g.players;
  p.zones.deck=[6,9,20,27,33].map(card);
  use(g,9);
  assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),[card(27).id]);
  select(g,0);
  assert.equal(p.zones.hand.at(-1).id,card(27).id);
  g.combatActor=0;
  q.zones.noncombat=[card(11)];q.zones.drills=[card(37),card(38)];q.zones.dragonballs=[card(6)];
  use(g,13);assert.equal(g.pendingPower.max,2);
  select(g,0,1);
  assert.equal(q.zones.removed.length,2);assert.equal(q.zones.dragonballs.length,1);
  assert.equal(p.zones.removed.at(-1).id,card(13).id);
});
