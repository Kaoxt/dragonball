import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {catalog} from '../public/cards/catalog.js';
import {cardEndTurnPowers,cardPowerPlan} from '../public/card-effects.js';
import {computerActions} from '../public/arena-computer.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const physical='saiyan-006-red-lunge-punch',energy='frieza-005-red-energy-disk',dragonBall='saiyan-015-earth-dragon-ball-1';
const setup='frieza-013-empowerment',drill='frieza-065-red-energy-defense-drill',ally='saiyan-170-raditz';
const journey='irwin-toys-ir21-long-journey',advice='z-judge-j1-fatherly-advice',confrontation='trunks-p02-confrontation';
const orange='android-070-orange-stare-down',android='android-090-android-18s-stare-down';

function card(id) {
  const c=catalog.find(entry=>entry.id===id);
  assert.ok(c,id);
  return {...c,uid:crypto.randomUUID(),maxStages:10,stages:3};
}
function game(phase='Combat'){
  const g=newGame();
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase,turn:0,combatActor:0,combatId:1,combatSequence:0});
  for(const p of g.players){
    p.mastery=p.sensei=null;
    p.stages=10;p.alignment='Hero';
    p.zones.hand=[];p.zones.discard=[];
  }
  return g;
}
function play(g,id){
  const c=card(id);
  g.players[0].zones.hand.push(c);
  act(g,0,{type:'play',uid:c.uid});
  return c;
}
function use(g,c){
  act(g,0,{type:'usePower',from:'noncombat',uid:c.uid,key:'card',previousUse:0});
}
function choices(g){
  const q=view(g,0).pendingPower;
  assert.ok(q);
  assert.equal(q.chooser,0);
  assert.ok(!q.ruling&&!q.manual,q.prompt);
  assert.equal(view(g,1).pendingPower.options,undefined);
  return q.options;
}
function answer(g,values){
  act(g,0,{type:'powerChoice',id:g.pendingPower.id,values});
}

test('Long Journey is a Planning Setup, searches up to three Drills and skips only the next two own declarations',()=>{
  const g=game('Planning'),p=g.players[0],c=play(g,journey);
  p.zones.deck=[drill,setup,drill,drill,drill].map(card);
  assert.equal(cardPowerPlan(g,0,c,'noncombat').actions[0].reason,'');
  use(g,c);
  const options=choices(g);
  assert.deepEqual(options.map(o=>o.card.id),Array(4).fill(drill));
  assert.equal(g.pendingPower.min,0);assert.equal(g.pendingPower.max,3);
  assert.throws(()=>answer(g,options.map(o=>o.value)));
  answer(g,options.slice(0,2).map(o=>o.value));
  assert.deepEqual(p.zones.hand.map(c=>c.id),[drill,drill]);
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.equal(g.phase,'Planning');assert.equal(g.turn,0);
  assert.equal(p.zones.discard.at(-1).id,journey);
  assert.equal(p.cardEffects.longJourneyTurns,2);
  cardEndTurnPowers(g);cardEndTurnPowers(g);
  assert.equal(p.cardEffects.longJourneyTurns,1);
  g.turn=1;g.turnNumber++;cardEndTurnPowers(g);
  assert.equal(p.cardEffects.longJourneyTurns,1);
  g.turn=0;g.turnNumber++;cardEndTurnPowers(g);
  assert.ok(!p.cardEffects.longJourneyTurns);
});

test('Long Journey cannot be used in Combat, and an empty search still spends the Setup and skips Combat',()=>{
  const g=game(),p=g.players[0],c=card(journey);
  p.zones.noncombat.push(c);
  assert.throws(()=>use(g,c),/Planning/);
  g.phase='Planning';p.zones.deck=[card(energy),card(physical)];
  use(g,c);
  assert.ok(!g.pendingPower);
  assert.equal(p.cardEffects.longJourneyTurns,2);
  assert.deepEqual(g.lastShuffle.owners,[0]);
});

test('Fatherly Advice privately searches the chosen pile for exactly one Event, Physical or Energy Combat',()=>{
  for(const from of ['deck','discard']){
    const g=game(),p=g.players[0],c=card(advice);
    p.zones.noncombat.push(c);
    p.zones[from]=[physical,confrontation,drill,energy,setup,dragonBall].map(card);
    use(g,c);
    assert.deepEqual(choices(g).map(o=>o.value),['deck','discard']);
    answer(g,[from]);
    const options=choices(g);
    assert.deepEqual(options.map(o=>o.card.id),[physical,confrontation,energy]);
    assert.throws(()=>answer(g,[p.zones[from][2].uid]));
    answer(g,[options[1].value]);
    assert.deepEqual(p.zones.hand.map(c=>c.id),[confrontation]);
    assert.ok(!g.pendingPower);
    assert.equal(p.zones.discard.at(-1).id,advice);
    assert.equal(g.combatActor,1);
    assert.equal(!!g.lastShuffle,from==='deck');
  }
});

test('Ally searches use the printed starting stage, recheck duplicates and shuffle only at the end',()=>{
  const g=game(),p=g.players[0],c=card('android-088-unexpected-company');
  p.zones.noncombat.push(c);
  p.zones.deck=[ally,ally,'saiyan-167-krillin',physical].map(card);
  use(g,c);
  assert.equal(choices(g).length,3);
  answer(g,[choices(g)[0].value]);
  assert.ok(!g.lastShuffle);
  assert.deepEqual(choices(g).map(o=>o.card.id),['saiyan-167-krillin']);
  answer(g,[choices(g)[0].value]);
  assert.deepEqual(p.zones.allies.map(c=>c.stages),[5,5]);
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.ok(!g.pendingPower);
  const other=game(),q=other.players[0];
  q.zones.discard=[card(ally)];
  play(other,'saiyan-218-unexpected-allies');
  answer(other,['discard']);
  answer(other,[choices(other)[0].value]);
  assert.equal(q.zones.allies[0].stages,10);
  assert.ok(!other.lastShuffle);
});

test('Goku’s Dragon Ball Quest excludes other sets and opposing copies already in play',()=>{
  const g=game(),[p,q]=g.players,ball='cell-039-dende-dragon-ball-1';
  p.zones.deck=[ball,dragonBall,'cell-040-dende-dragon-ball-2',physical].map(card);
  q.zones.dragonballs=[card('cell-040-dende-dragon-ball-2')];
  q.anger=4;
  play(g,'cell-games-116-gokus-dragon-ball-quest');
  assert.deepEqual(choices(g).map(o=>o.card.id),[ball]);
  answer(g,[choices(g)[0].value]);
  assert.equal(p.zones.dragonballs[0].id,ball);
  assert.equal(q.anger,1);
  assert.deepEqual(g.lastShuffle.owners,[0]);
});

test('Confrontation chooses any opposing hand card including a Dragon Ball and shuffles only that player’s deck',()=>{
  const g=game(),[p,q]=g.players,deck=p.zones.deck.map(c=>c.uid);
  q.zones.hand=[physical,dragonBall].map(card);
  const ball=q.zones.hand[1],uid=ball.uid;
  play(g,confrontation);
  const options=choices(g);
  assert.deepEqual(options.map(o=>o.card.id),[physical,dragonBall]);
  answer(g,[options[1].value]);
  assert.deepEqual(q.zones.hand.map(c=>c.id),[physical]);
  assert.ok(q.zones.deck.includes(ball));assert.notEqual(ball.uid,uid);
  assert.deepEqual(g.lastShuffle.owners,[1]);
  assert.deepEqual(p.zones.deck.map(c=>c.uid),deck);
  assert.equal(g.combatActor,1);assert.ok(!g.pendingPower);
});

test('Android 18’s Stare Down discards the chosen card, and both hand effects handle an empty hand',()=>{
  for(const id of [confrontation,android]){
    const g=game();
    g.players[0].alignment=id===android?'Villain':'Hero';
    play(g,id);
    assert.ok(!g.pendingPower);assert.equal(g.combatActor,1);assert.ok(!g.lastShuffle);
  }
  const g=game(),[p,q]=g.players;
  p.alignment='Villain';q.zones.hand=[physical,energy].map(card);
  play(g,android);answer(g,[choices(g)[1].value]);
  assert.deepEqual(q.zones.hand.map(c=>c.id),[physical]);
  assert.equal(q.zones.discard[0].id,energy);
  assert.equal(g.combatActor,1);
});

test('Orange Stare Down offers only opposing Setup, Drill and Ally targets and the computer resolves the choice',()=>{
  const g=game(),[p,q]=g.players;
  p.tokui='Orange';p.zones.noncombat=[card(setup)];
  q.zones.noncombat=[card(setup)];q.zones.drills=[card(drill)];
  q.zones.allies=[card(ally)];q.zones.dragonballs=[card(dragonBall)];
  play(g,orange);
  assert.deepEqual(choices(g).map(o=>o.card.id),[setup,drill,ally]);
  const [choice]=computerActions(view(g,0),0);
  assert.equal(choice?.type,'powerChoice');
  act(g,0,choice);
  assert.ok(!g.pendingPower);assert.equal(g.pendingAttack.owner,0);
  assert.equal(q.zones.removed.length,1);assert.equal(p.zones.noncombat.length,1);
  assert.ok(computerActions(view(g,1),1).length);
});

test('Orange Stare Down goes directly to defense without Tokui-Waza or without a target',()=>{
  for(const tokui of ['','Orange']){
    const g=game(),[p,q]=g.players;
    p.tokui=tokui;
    if(!tokui)q.zones.drills=[card(drill)];
    play(g,orange);
    assert.ok(!g.pendingPower);assert.equal(g.pendingAttack.owner,0);
    assert.equal(q.zones.removed.length,0);
  }
});

function takeHit(g) {
  act(g,1,{type:'respond',attackVersion:g.pendingAttack.version,choice:'take'});
}

test('target wording on Red Energy Blast and Saiyan Heads Up restricts choices to opposing permanents',()=>{
  for(const id of ['trunks-077-red-energy-blast','android-078-saiyan-heads-up']){
    const g=game(),[p,q]=g.players,hit=id.startsWith('android');
    p.tokui='Saiyan';p.zones.drills=[card(drill)];
    q.zones.noncombat=[card(setup)];q.zones.drills=[card(drill)];q.zones.allies=[card(ally)];
    q.zones.deck=Array.from({length:20},()=>card(physical));
    play(g,id);
    if(hit)takeHit(g);
    const options=choices(g);
    assert.deepEqual(options.map(o=>o.card.id),hit?[setup,drill,ally]:[drill,ally]);
    assert.equal(g.pendingPower.min,hit?0:1);assert.equal(g.pendingPower.max,hit?2:1);
    answer(g,options.slice(0,g.pendingPower.max).map(o=>o.value));
    assert.equal(p.zones.drills.length,1);
    assert.equal(q.zones.drills.length,0);
    assert.equal(q.zones.noncombat.length,hit?0:1);
    assert.ok(!g.pendingPower);
  }
});

test('Bujin skips unaffordable HIT costs and lets a computer decline a branch that needs manual resolution',()=>{
  for(const handSize of [0,1]){
    const g=game(),[p,q]=g.players,c=card('movie-9-bojack-unbound-006-bujin');
    p.personalities[0]=c;p.zones.hand=handSize?[card(physical)]:[];
    q.zones.deck=Array.from({length:20},()=>card(physical));
    act(g,0,{type:'attack',from:'mp',uid:c.uid,previousUse:0});
    takeHit(g);
    if(handSize){
      assert.match(choices(g)[0].label,/manual/i);
      const [action]=computerActions(view(g,0),0);
      assert.deepEqual(action.values,['no']);
      act(g,0,action);
    }
    assert.ok(!g.pendingPower);assert.ok(!g.pendingAttack);
    assert.equal(p.zones.hand.length,handSize);
    assert.equal(g.combatActor,1);
  }
});

test('the computer can pass on manual attacks and blocks, but cannot confirm a mandatory human ruling',()=>{
  const g=game(),[p]=g.players,attack=card('super-17-pre1-goku-s-cosmic-ball');
  p.zones.hand=[attack];
  const actions=computerActions(view(g,0),0);
  assert.ok(actions.some(action=>action.type==='passAttack'));
  assert.ok(!actions.some(action=>action.type==='attack'&&action.uid===attack.uid));
  act(g,0,{type:'play',uid:attack.uid});
  assert.ok(g.pendingPower.manual);
  assert.match(g.pendingPower.prompt,/skip an Attack Phase/i);
  assert.deepEqual(computerActions(view(g,0),0),[]);
  const other=game(),block=card('lost-episodes-044-red-swift-dodge');
  other.players[1].zones.hand=[block];
  play(other,physical);
  const defenses=computerActions(view(other,1),1);
  assert.ok(defenses.some(action=>action.choice==='take'));
  assert.ok(!defenses.some(action=>action.uid===block.uid));
});

test('Caterpy searches for the discarded card type, including Dragon Balls',()=>{
  const g=game(),p=g.players[0],c=card('cosmic-anthology-ca15-caterpy-the-tenacious');
  p.personalities[0]=c;
  p.zones.hand=[card(dragonBall)];
  p.zones.deck=[energy,'saiyan-016-earth-dragon-ball-2',physical].map(card);
  act(g,0,{type:'usePower',from:'mp',uid:c.uid,key:'card',previousUse:0});
  answer(g,[choices(g)[0].value]);
  // The cost put the first Ball at the bottom of the deck before the search.
  assert.deepEqual(choices(g).map(o=>o.card.id),['saiyan-016-earth-dragon-ball-2',dragonBall]);
  answer(g,[choices(g)[0].value]);
  assert.deepEqual(g.lastShuffle.owners,[0]);assert.ok(!g.pendingPower);
});

test('Black Buffer Block lets the defending computer retrieve only opposing hand discard effects',()=>{
  const g=game(),q=g.players[1],block=card('kid-buu-036-black-buffer-block');
  q.zones.hand=[block];
  q.zones.discard=[android,confrontation,'kid-buu-096-black-disarray-drill','frieza-p11-vegeta-s-lunge'].map(card);
  play(g,physical);
  const action=computerActions(view(g,1),1).find(a=>a.uid===block.uid);
  assert.ok(action);
  act(g,1,action);
  assert.deepEqual(view(g,1).pendingPower.options.map(o=>o.card.id),[android,'frieza-p11-vegeta-s-lunge']);
  assert.equal(view(g,0).pendingPower.options,undefined);
  act(g,1,computerActions(view(g,1),1)[0]);
  assert.equal(q.zones.hand.length,1);
  assert.ok(!g.pendingAttack&&!g.pendingPower);
});
