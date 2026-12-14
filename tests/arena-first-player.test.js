import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {powerChart} from '../public/personality-power.js';
import {newGame,addPlayer,act,view,parseDeck} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {alignmentOptions,printedAlignment,firstPlayerRule} from '../public/arena-setup-rules.js';
import {needsSenseiChoice} from '../public/arena-sensei-setup.js';
const custom=(rating,alignment)=>({alignment,personalities:[1,2,3].map(level=>({id:`custom-${alignment}-${level}`,level,pur:1,powerLevels:[0,10,20,30,40,rating,rating+1]})),cards:[{id:'test-life',qty:20}]});
function setup(decks) {
  const g=newGame();
  for(const seat of [0,1]){addPlayer(g,'secret-'+seat,['Alice','Bob'][seat]);act(g,seat,{type:'load',deck:decks[seat]});}
  act(g,0,{type:'start'});return g;
}
function ready(g){for(const seat of [0,1])act(g,seat,{type:'ready'});return g;}

test('Sensei swaps use a fresh setup shuffle, hide outgoing cards and shuffle incoming cards',t=>{
  const outgoingIds=[];
  for(const randomValue of [0,1]){
    const rng=t.mock.method(crypto,'getRandomValues',array=>{array.fill(randomValue);return array;});
    const deck={...custom(100,'hero'),sensei:{id:'test-sensei'},
      cards:Array.from({length:20},(_,i)=>({id:'private-'+i,name:'Private Life Card '+i})),
      senseiDeck:[{id:'side-a',name:'Chosen Sensei Card'},{id:'side-b',name:'Unchosen Sensei Card'}]};
    const g=setup([deck,custom(100,'villain')]),p=g.players[0];
    assert.ok(rng.mock.callCount()>=38,'both decks are randomized before the choice');
    assert.equal(needsSenseiChoice(view(g,0),0),true);
    const top={...p.zones.deck[0]},beforeUids=new Set(p.zones.deck.map(c=>c.uid));
    outgoingIds.push(top.id);
    const beforeSwaps=rng.mock.callCount();
    act(g,0,{type:'senseiSwap',uids:[p.zones.senseiDeck[0].uid]});
    assert.equal(p.zones.deck.length,20);assert.equal(p.zones.senseiDeck.length,2);
    assert.equal(p.zones.deck.some(c=>c.id===top.id),false);
    assert.ok(p.zones.deck.some(c=>c.id==='side-a'));
    assert.deepEqual(p.zones.senseiDeck.map(c=>c.id),['side-b',top.id]);
    assert.ok(rng.mock.callCount()-beforeSwaps>=19,'the resulting Life Deck is shuffled again');
    assert.ok(p.zones.deck.every(c=>!beforeUids.has(c.uid)),'shuffle renews hidden tracking IDs');
    const opponent=view(g,1);
    assert.deepEqual(opponent.players[0].zones.senseiDeck,{count:2});
    assert.ok(opponent.log.at(-1).text.includes('Chosen Sensei Card'));
    assert.equal(JSON.stringify(opponent).includes(top.name),false);
    assert.equal(needsSenseiChoice(view(g,0),0),false);
    assert.throws(()=>act(g,0,{type:'senseiSwap',uids:[p.zones.senseiDeck[0].uid]}));
    rng.mock.restore();
  }
  assert.notEqual(outgoingIds[0],outgoingIds[1],'fresh random draws can choose different outgoing cards');
});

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
test('matching Heroes and Villains flip once, with the same persisted result for both players',t=>{
  for(const alignment of ['hero','villain'])for(const winner of [0,1]) {
    let g=setup([custom(100,alignment),custom(100,alignment)]);
    act(g,0,{type:'ready'});
    const rng=t.mock.method(crypto,'getRandomValues',array=>{array[0]=winner;return array;});
    // Submitted outcomes have no authority over the room's random draw.
    act(g,1,{type:'ready',winner:1-winner,face:winner?'heads':'tails',seed:123});
    assert.equal(rng.mock.callCount(),1);rng.mock.restore();
    assert.equal(g.status,'playing');assert.equal(g.turn,winner);assert.equal(g.firstPlayer.method,'coin');
    assert.equal(g.firstPlayer.face,winner?'tails':'heads');assert.ok(g.firstPlayer.flipId);
    assert.deepEqual(g.players.map(p=>p.stages),[5,5]);
    assert.deepEqual(g.players.map(p=>p.zones.hand.length),[0,0]);
    const result=structuredClone(view(g,0).firstPlayer);
    assert.deepEqual(view(g,1).firstPlayer,result);
    assert.equal(JSON.stringify(view(g,0)).includes('secret-'),false);
    g=JSON.parse(JSON.stringify(g));act(g,0,{type:'chat',text:'Reconnected'});
    assert.deepEqual(view(g,1).firstPlayer,result);assert.equal(g.turn,winner);
    for(const action of [{type:'ready'},{type:'flipFirst'}, {type:'firstChoice',round:1,choice:'rock'}, {type:'undo'}]) {
      const before=JSON.stringify(g);assert.throws(()=>act(g,0,action));assert.equal(JSON.stringify(g),before);
    }
  }
});
test('waiting legacy RPS tables migrate to one coin flip, including a previously submitted choice',t=>{
  for(const action of [{type:'flipFirst'},{type:'firstChoice',round:2,choice:'paper'}]) {
    const g=setup([custom(100,'hero'),custom(100,'hero')]);
    g.players.forEach(p=>{p.ready=true;});
    g.firstPlayer={method:'rps',winner:null,ratings:[100,100],stages:[5,5],round:2,choices:['rock',null]};
    const rng=t.mock.method(crypto,'getRandomValues',array=>{array[0]=1;return array;});
    act(g,1,action);assert.equal(rng.mock.callCount(),1);rng.mock.restore();
    assert.equal(g.status,'playing');assert.equal(g.turn,1);assert.equal(g.firstPlayer.face,'tails');
    assert.equal(g.firstPlayer.choices,undefined);assert.deepEqual(view(g,0).firstPlayer,view(g,1).firstPlayer);
    assert.throws(()=>act(g,1,action));
  }
});
test('a coin cannot be requested before both players are ready',()=>{
  const g=setup([custom(100,'hero'),custom(100,'hero')]);act(g,0,{type:'ready'});
  const before=JSON.stringify(g);assert.throws(()=>act(g,0,{type:'flipFirst'}));assert.equal(JSON.stringify(g),before);
});
test('Z power ratings bypass Double Power and use alignment or the Arena coin',()=>{
  const king=catalog.find(c=>c.id==='kid-buu-104-king-kai-earth-s-mentor');assert.equal(powerChart(king)[5],'Z');
  const players=[{personalities:[king],alignment:'hero'},{personalities:[{powerLevels:[0,1,2,3,4,99999999]}],alignment:'villain'}];
  assert.equal(firstPlayerRule(players).method,'hero');players[1].alignment='hero';assert.equal(firstPlayerRule(players).method,'coin');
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

test('each seat uses the advancement method from its loaded deck',()=>{
  const a=practiceDeck(), b=practiceDeck(true);
  const g=setup([{...a,advancement:'discard'},b]);
  for(const seat of [0,1]) assert.deepEqual(view(g,seat).players.map(p=>p.advancement),['discard','anger']);
  assert.throws(()=>parseDeck({...a,advancement:'invalid'}),/advancement/);
});
