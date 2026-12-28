import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {catalog} from '../public/cards/catalog.js';
import {moveForPower} from '../public/table-powers.js';
import {computerActions} from '../public/arena-computer.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const battleground='android-007-blasted-land',location='android-008-gravity-chamber';
const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
function table(format='expanded') {
  const g=newGame(format);
  for(const name of ['Alice','Bob'])addPlayer(g,name,name);
  for(const i of [0,1])act(g,i,{type:'load',deck:practiceDeck(!!i)});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  finishFirstPlayer(g);
  g.turn=0;g.phase='Planning';
  for(const p of g.players){p.sensei=p.mastery=null;p.zones.hand=[];}
  return g;
}
const step=(g,combat)=>act(g,g.turn,{type:'turnAction',expectedVersion:g.version,combat});
for(const [before,after] of [[location,battleground],[battleground,location]]){
  test('A new '+after+' replaces the single shared field, skips Combat, allows recovery and expires next turn',()=>{
    const g=table(),[me,them]=g.players;
    const old=card(before),next=card(after),duplicate=card(before);
    them.zones.location=[old];
    me.zones.hand=[duplicate,next];
    me.zones.discard.push(card('saiyan-006-red-lunge-punch'));
    const legal=view(g,0).players[0].availableCards;
    assert.ok(legal.includes('hand:'+next.uid));
    assert.ok(!legal.includes('hand:'+duplicate.uid));
    assert.throws(()=>act(g,0,{type:'play',uid:duplicate.uid}),/already in play/);
    act(g,0,{type:'play',uid:next.uid});
    for(const seat of [0,1]){
      const v=view(g,seat);
      assert.deepEqual(v.players.flatMap(p=>p.zones.location.map(c=>c.uid)),[next.uid]);
      assert.equal(v.players[1].zones.removed.at(-1).uid,old.uid);
      assert.match(v.combatSkipReason,/Battleground or Location/);
    }
    assert.ok(g.log.some(entry=>entry.text.includes('Banished '+old.name)));
    step(g);step(g);
    assert.equal(g.phase,'Declare');
    assert.throws(()=>step(g,true),/Battleground or Location/);
    assert.equal(computerActions(view(g,0),0)[0].combat,false);
    step(g,false);
    assert.equal(g.phase,'Rejuvenation');
    assert.equal(g.pendingPower.job.key,'shared-rejuvenation');
    act(g,0,{type:'powerChoice',id:g.pendingPower.id,values:['yes']});
    assert.equal(g.turn,1);
    assert.equal(view(g,1).combatSkipReason,'');
  });
}
test('Field replacement via an effect and a manual move uses the same rule, with undo',()=>{
  const g=table('z'),[me,them]=g.players;
  them.zones.location=[card(location)];
  const next=card(battleground);
  me.zones.hand=[next];
  act(g,0,{type:'move',from:'hand',to:'location',uid:next.uid});
  assert.equal(g.players[1].zones.removed.at(-1).id,location);
  act(g,0,{type:'undo'});
  assert.equal(view(g,0).combatSkipReason,'');
  assert.equal(g.players[1].zones.location[0].id,location);
  moveForPower(g,{owner:0,source:{name:'Search'}},0,'hand','location',next);
  assert.equal(g.players[1].zones.location.length,0);
  assert.ok(view(g,0).combatSkipReason);
});
test('Planning is restricted to its owner, and Long Journey also prevents a forced declaration',()=>{
  const g=table('z'),[me,them]=g.players;
  them.zones.hand=[card(location)];
  assert.throws(()=>act(g,1,{type:'play',uid:them.zones.hand[0].uid}),/Planning/);
  const journey=card('irwin-toys-ir21-long-journey');
  me.zones.noncombat=[journey];
  assert.ok(view(g,0).players[0].availableCards.includes('noncombat:'+journey.uid));
  g.phase='Declare';me.cardEffects={longJourneyTurns:1};
  assert.throws(()=>step(g,true),/Long Journey/);
  assert.equal(computerActions(view(g,0),0)[0].combat,false);
  delete g.format;
  assert.throws(()=>act(g,0,{type:'phase',combat:true}),/Long Journey/);
});
