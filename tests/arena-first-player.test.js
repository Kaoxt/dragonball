import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {powerChart} from '../public/personality-power.js';
import {newGame,addPlayer,act,view,parseDeck} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {alignmentOptions,printedAlignment,firstPlayerRule} from '../public/arena-setup-rules.js';
const custom=(rating,alignment)=>({alignment,personalities:[1,2,3].map(level=>({id:`custom-${alignment}-${level}`,level,pur:1,powerLevels:[0,10,20,30,40,rating,rating+1]})),cards:[{id:'test-life',qty:20}]});
function setup(decks) {
  const g=newGame();
  for(const seat of [0,1]){addPlayer(g,'secret-'+seat,['Alice','Bob'][seat]);act(g,seat,{type:'load',deck:decks[seat]});}
  act(g,0,{type:'start'});return g;
}
function ready(g){for(const seat of [0,1])act(g,seat,{type:'ready'});return g;}
const choose=(g,seat,choice,round=g.firstPlayer.round)=>act(g,seat,{type:'firstChoice',round,choice});

test('Double Power overrides alignment at the exact double threshold in either seat',()=>{
  for(const reversed of [false,true]) {
    const decks=[custom(100,'villain'),custom(200,'hero')];if(reversed)decks.reverse();
    const g=ready(setup(decks)),weaker=reversed?1:0;
    assert.equal(g.status,'playing');assert.equal(g.turn,weaker);assert.equal(g.firstPlayer.method,'double-power');
    assert.equal(g.players[weaker].stages,6);assert.equal(g.players[1-weaker].stages,2);
    assert.equal(g.players[0].zones.hand.length,0);assert.equal(g.players[1].zones.hand.length,0);
  }
});
test('below double, the Hero starts; equal zero does not trigger Double Power',()=>{
  const g=ready(setup([custom(199,'villain'),custom(100,'hero')]));assert.equal(g.turn,1);assert.equal(g.firstPlayer.method,'hero');
  assert.deepEqual(g.players.map(p=>p.stages),[5,5]);
  const zero=ready(setup([custom(0,'hero'),custom(0,'villain')]));assert.equal(zero.firstPlayer.method,'hero');
});
test('matching Heroes and matching Villains use secret, persistent rock-paper-scissors',()=>{
  for(const alignment of ['hero','villain']) {
    let g=ready(setup([custom(100,alignment),custom(100,alignment)]));
    assert.equal(g.status,'setup');assert.equal(g.firstPlayer.method,'rps');
    choose(g,1,'scissors');
    assert.equal(view(g,0).firstPlayer.choice,null);assert.equal(view(g,0).firstPlayer.opponentChosen,true);
    assert.equal(JSON.stringify(view(g,0)).includes('scissors'),false);
    assert.equal(JSON.stringify(view(g,0)).includes('secret-'),false);
    assert.equal(view(g,1).firstPlayer.choice,'scissors');
    assert.throws(()=>choose(g,1,'paper'),/submitted/);assert.throws(()=>act(g,1,{type:'undo'}));
    g=JSON.parse(JSON.stringify(g));choose(g,0,'rock');
    assert.equal(g.status,'playing');assert.equal(g.turn,0);assert.deepEqual(view(g,0).firstPlayer.choices,['rock','scissors']);
    assert.throws(()=>choose(g,0,'paper'),/not available/);
  }
});
test('RPS ties start a fresh round; invalid and stale submissions are rejected atomically',()=>{
  const g=ready(setup([custom(100,'hero'),custom(100,'hero')]));
  const before=JSON.stringify(g);assert.throws(()=>choose(g,0,'lizard'));assert.equal(JSON.stringify(g),before);
  choose(g,0,'paper');choose(g,1,'paper');assert.equal(g.firstPlayer.round,2);assert.equal(g.status,'setup');
  assert.deepEqual(g.firstPlayer.choices,[null,null]);assert.throws(()=>choose(g,0,'rock',1),/submitted/);
  choose(g,0,'rock');choose(g,1,'paper');assert.equal(g.turn,1);
});
test('Z power ratings bypass Double Power and use alignment or RPS',()=>{
  const king=catalog.find(c=>c.id==='kid-buu-104-king-kai-earth-s-mentor');assert.equal(powerChart(king)[5],'Z');
  const players=[{personalities:[king],alignment:'hero'},{personalities:[{powerLevels:[0,1,2,3,4,99999999]}],alignment:'villain'}];
  assert.equal(firstPlayerRule(players).method,'hero');players[1].alignment='hero';assert.equal(firstPlayerRule(players).method,'rps');
});
test('Rogue alignment must be declared and locks when ready; fixed alignment cannot be spoofed',()=>{
  const rogue=practiceDeck(true);delete rogue.alignment;
  const g=setup([rogue,practiceDeck()]);assert.equal(g.players[0].alignment,null);
  assert.throws(()=>act(g,0,{type:'ready'}),/Declare/);
  act(g,0,{type:'alignment',alignment:'hero'});act(g,0,{type:'ready'});
  assert.throws(()=>act(g,0,{type:'alignment',alignment:'villain'}),/locks/);
  assert.throws(()=>act(g,0,{type:'counter',counter:'stages',delta:1}),/locks/);
  assert.throws(()=>act(g,0,{type:'first',seat:0}));
  assert.throws(()=>parseDeck({...practiceDeck(),alignment:'villain'}),/must be a hero/);
});
test('Majin Buu may be Hero only with an all-Fat-Buu stack',()=>{
  const byId=id=>catalog.find(c=>c.id===id);
  const stack=['majin-buu-194-majin-buu','majin-buu-195-majin-buu-the-rotund','majin-buu-196-majin-buu-pink-people-eater'].map(byId);
  assert.deepEqual(alignmentOptions({personalities:stack}),['hero','villain']);
  stack[1]=byId('fusion-058-majin-buu-super-buu');assert.deepEqual(alignmentOptions({personalities:stack}),['villain']);
});
test('Saiyan Supreme begins at level two before Double Power and retains its adjusted stages',()=>{
  const supreme={...practiceDeck(),mastery:{id:'baby-239-saiyan-supreme-mastery'},tokui:'Saiyan'};
  const g=ready(setup([supreme,practiceDeck()]));
  assert.equal(g.players[0].level,2);assert.equal(g.firstPlayer.ratings[0],powerChart(g.players[0].personalities[1])[5]);
  assert.equal(g.turn,1);assert.equal(g.players[0].stages,2);assert.equal(g.players[1].stages,10);
  assert.equal(g.players[0].tablePowers.noMppv,true);
});
test('unknown starting charts block setup without locking deck replacement',()=>{
  const d=custom(100,'hero');delete d.personalities[0].powerLevels;
  const g=newGame();for(const seat of [0,1]){addPlayer(g,''+seat,'Player');act(g,seat,{type:'load',deck:seat?custom(100,'villain'):d});}
  assert.throws(()=>act(g,0,{type:'start'}),/printed power chart/);assert.equal(g.status,'waiting');
  act(g,0,{type:'load',deck:custom(100,'hero')});act(g,0,{type:'start'});assert.equal(g.status,'setup');
});
test('all published personality alignments have catalog or retained-source evidence',()=>{
  const evidence=JSON.parse(readFileSync(new URL('../docs/arena-first-player-sources.json',import.meta.url),'utf8'));
  for(const card of catalog.filter(c=>/Personality/.test(c.type))) {
    assert.ok(printedAlignment(card),card.id);
    if(!card.alignment)assert.equal(printedAlignment(card),evidence.saiyanAlignments[card.id].alignment);
  }
});
test('first-player rules do not restart an already-playing saved match',()=>{
  const g=ready(setup([custom(100,'hero'),custom(100,'villain')]));delete g.firstPlayer;
  g.turn=1;g.players[0].stages=3;act(g,1,{type:'chat',text:'Reconnected'});
  assert.equal(g.turn,1);assert.equal(g.players[0].stages,3);assert.equal(view(g,1).firstPlayer,null);
});
