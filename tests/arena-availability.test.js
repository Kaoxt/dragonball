import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {availableCards} from '../public/arena-availability.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
const card = id => ({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
function game() {
 const g=newGame();addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
 act(g,0,{type:'load',deck:practiceDeck()});act(g,1,{type:'load',deck:practiceDeck(true)});act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
 g.turn=0;g.phase='Planning';return g;
}
test('fixed identity cards reject repositioning in setup and play',()=>{
 for(const status of ['setup','playing'])for(const from of ['mp','mastery','sensei']){
  const g=game();g.status=status;g.players[0].ready=false;const c=from==='mp'?g.players[0].personalities[0]:g.players[0][from];
  const before=structuredClone(g);assert.throws(()=>act(g,0,{type:'position',from,uid:c.uid,position:{x:.5,y:.5}}),/starting areas/);assert.deepEqual(g,before);
 }
});
test('Planning glow is private and validates duplicate cards and turn ownership',()=>{
 const g=game(),p=g.players[0];const setup=card('frieza-013-empowerment'),drill=card('frieza-065-red-energy-defense-drill'),attack=card('saiyan-006-red-lunge-punch');
 p.zones.hand=[setup,drill,attack];p.zones.drills=[{...drill,uid:'existing'}];
 assert.deepEqual(availableCards(g,0),['hand:'+setup.uid]);
 assert.deepEqual(view(g,1).players[0].availableCards,[]);assert.deepEqual(view(g,1).players[0].zones.hand,{count:3});
 g.turn=1;assert.deepEqual(availableCards(g,0),[]);
});
test('attack reminders honor costs, once-per-Combat use and pending choices without mutating state',()=>{
 const g=game(),p=g.players[0];g.phase='Combat';g.combatActor=0;p.stages=0;
 const mp=p.personalities[0];assert.ok(!availableCards(g,0).includes('mp:'+mp.uid));
 p.stages=10;assert.ok(availableCards(g,0).includes('mp:'+mp.uid));
 const before=structuredClone(g);availableCards(g,0);view(g,0);assert.deepEqual(g,before);
 act(g,0,{type:'attack',from:'mp',uid:mp.uid,previousUse:0});assert.ok(!availableCards(g,0).includes('mp:'+mp.uid));
 act(g,1,{type:'respond',attackVersion:g.pendingAttack.version,choice:'take'});g.combatActor=0;
 assert.ok(!availableCards(g,0).includes('mp:'+mp.uid));g.pendingPower={};assert.deepEqual(availableCards(g,0),[]);
});
test('Mastery glow ends after use and automatic constants never pulse',()=>{
 const g=game(),p=g.players[0];g.phase='Combat';g.combatActor=0;p.zones.discard=[card('saiyan-006-red-lunge-punch')];
 assert.ok(availableCards(g,0).includes('mastery:'+p.mastery.uid));
 assert.ok(!availableCards(g,0).includes('sensei:'+p.sensei.uid));
 act(g,0,{type:'usePower',from:'mastery',uid:p.mastery.uid,key:'red-trunks',previousUse:0,costUid:p.zones.discard.at(-1).uid});g.combatActor=0;
 assert.ok(!availableCards(g,0).includes('mastery:'+p.mastery.uid));
});
test('available defensive cards pulse only for the defender and stop after use',()=>{
 const g=game(),p=g.players[0],q=g.players[1];g.phase='Combat';g.combatActor=0;p.stages=10;
 const defense=card('frieza-030-time-is-a-warriors-tool');q.zones.hand=[defense];
 act(g,0,{type:'attack',from:'mp',uid:p.personalities[0].uid,previousUse:0});
 assert.ok(availableCards(g,1).includes('hand:'+defense.uid));assert.deepEqual(availableCards(g,0),[]);
 act(g,1,{type:'respond',attackVersion:g.pendingAttack.version,choice:'card',from:'hand',uid:defense.uid});assert.ok(!availableCards(g,1).includes('hand:'+defense.uid));
});
test('checking a legal Ally power does not take control or append a log entry',()=>{
 const g=game(),p=g.players[0];g.phase='Combat';g.combatActor=0;p.stages=0;
 p.zones.allies=[{...card('trunks-154-krillin'),stages:3,maxStages:10}];const before=structuredClone(g);
 const available=availableCards(g,0);assert.ok(available.includes('allies:'+p.zones.allies[0].uid));assert.deepEqual(g,before);
});
