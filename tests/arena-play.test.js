import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {cardPlayPlan} from '../public/card-play.js';
import {practiceDeck, sampleCards} from '../public/practice-deck.js';
import {newGame, addPlayer, act, view} from '../public/game.js';
const lookup = id => {const c=catalog.find(c=>c.id===id);assert.ok(c,id);return c;};
const cases = [
 ['saiyan-006-red-lunge-punch','discard'],
 ['saiyan-029-yajirobes-physical-attack','removed'],
 ['frieza-014-gokus-righteous-force','removed'],
 ['frieza-013-empowerment','noncombat'],
 ['frieza-065-red-energy-defense-drill','drills'],
 ['trunks-025-namek-dragon-ball-1','dragonballs'],
 ['android-008-gravity-chamber','location'],
 ['android-007-blasted-land','location'],
 ['trunks-154-krillin','allies'],
 ['frieza-030-time-is-a-warriors-tool','discard'],
 ['cell-091-tien-s-tri-beam','combat'],
 ['saiyan-025-gokus-physical-attack','combat'],
 ['cell-games-118-vegetas-surprised','combat'],
 ['trunks-043-blue-thrusting-fist-strike','combat'],
 ['majin-buu-005-black-floating-popo-defense','combat'],
 ['majin-buu-106-saiyan-onslaught','combat'],
];
function table(id) {
 const g=newGame();addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
 const d=practiceDeck();d.cards=[{...lookup(id),qty:8}];
 act(g,0,{type:'load',deck:d});act(g,1,{type:'load',deck:practiceDeck(true)});act(g,0,{type:'start'});
 act(g,0,{type:'ready'});act(g,1,{type:'ready'});act(g,0,{type:'draw'});return g;
}
test('Play routes every supported card family using authoritative catalog data, and Undo restores it',()=>{
 for(const [id,to] of cases){
  const g=table(id),uid=g.players[0].zones.hand[0].uid;
  const version=g.version;
  act(g,0,{type:'play',uid,to:'deck'});
  assert.equal(g.version,version+1,'one transaction per play');
  assert.equal(g.players[0].zones.hand.length,0,id);
  assert.equal(g.players[0].zones[to][0].id,id);
  assert.deepEqual(view(g,1).lastPlay,{version:g.version,owner:0,uid,from:'hand',to});
  assert.match(g.log.at(-1).text,/played/);
  act(g,0,{type:'undo'});
  assert.equal(g.players[0].zones.hand[0].uid,uid);
  assert.equal(g.players[0].zones[to].length,0);
  assert.equal(view(g,0).lastPlay,null,'undo never replays an old animation');
 }
});
test('Setups enter play first and banish only when their power is used; repeat-use attacks finish separately',()=>{
 for(const [id,from] of [['frieza-013-empowerment','noncombat'],['cell-091-tien-s-tri-beam','combat']]){
  const g=table(id),uid=g.players[0].zones.hand[0].uid;
  act(g,0,{type:'play',uid});assert.equal(g.players[0].zones.removed.length,0);
  act(g,0,{type:'resolve',from,uid});assert.equal(g.players[0].zones.removed[0].uid,uid);
  assert.match(g.log.at(-1).text,/used/);
  act(g,0,{type:'undo'});assert.equal(g.players[0].zones[from][0].uid,uid);
 }
});
test('conditional destinations, other-card banishment, and non-catalog cards are not guessed',()=>{
 assert.equal(cardPlayPlan(lookup('saiyan-156-allys-sacrifice')).to,'discard');
 assert.equal(cardPlayPlan(lookup('trunks-043-blue-thrusting-fist-strike')).resolve,false);
 assert.equal(cardPlayPlan(lookup('majin-buu-005-black-floating-popo-defense')).resolve,false);
 assert.equal(cardPlayPlan(catalog.find(c=>/Hi-Tech/i.test(c.rarity||''))),null);
 assert.equal(cardPlayPlan({id:'custom',type:'Energy Combat',rules:'Banish after use.'}),null);
 assert.equal(cardPlayPlan({id:'saiyan-006-red-lunge-punch',type:'Setup',rules:'Banish after use.'}).to,'discard');
 const g=table('trunks-043-blue-thrusting-fist-strike'),uid=g.players[0].zones.hand[0].uid;
 act(g,0,{type:'play',uid});assert.throws(()=>act(g,0,{type:'resolve',from:'combat',uid}));
 act(g,0,{type:'move',from:'combat',to:'removed',uid});assert.equal(g.players[0].zones.removed[0].uid,uid);
});
test('Play validates ownership and phase, rejects stale double clicks, and hides events after private movement',()=>{
 const g=table(cases[0][0]),uid=g.players[0].zones.hand[0].uid;
 assert.throws(()=>act(g,1,{type:'play',uid}));assert.equal(g.players[0].zones.hand.length,1);
 g.status='setup';assert.throws(()=>act(g,0,{type:'play',uid}));g.status='playing';
 act(g,0,{type:'play',uid});assert.throws(()=>act(g,0,{type:'play',uid}));
 assert.equal(g.players[0].zones.discard.length,1);
 act(g,0,{type:'move',from:'discard',to:'hand',uid});
 assert.equal(view(g,1).lastPlay,null);assert.deepEqual(view(g,1).players[0].zones.hand,{count:1});
 assert.ok(!JSON.stringify(view(g,1)).includes(g.players[0].zones.hand[0].uid));
});
test('all practice slots and artwork come from the current public catalog with 50 Life Deck cards',()=>{
 for(const opponent of [false,true]){
  const d=practiceDeck(opponent);
  assert.equal(d.cards.reduce((n,c)=>n+(c.qty||1),0),50);
  for(const c of [...d.personalities,d.mastery,d.sensei,...d.cards]){
   const source=lookup(c.id);assert.equal(c.image,source.image);assert.equal(c.name,source.name);assert.equal(source.status,'Ready');
  }
 }
 assert.ok(sampleCards.every(c=>lookup(c.id).image===c.image));
});

test('Trunks Red pays the top discard, grants the printed anger, and undoes as one action', () => {
 for (const [id, gain] of [['saiyan-006-red-lunge-punch', 2], ['android-007-blasted-land', 1]]) {
  const g = table(id), p = g.players[0], cost = p.zones.hand[0];
  const use = {type:'useMastery', uid:p.mastery.uid, costUid:cost.uid, previousUse:0};
  assert.match(view(g,0).players[0].masteryPower.reason, /during Combat/);
  g.phase = 'Combat';
  assert.throws(() => act(g,0,use), /empty/);
  act(g,0,{type:'move', from:'hand', to:'discard', uid:cost.uid});
  assert.equal(view(g,0).players[0].masteryPower.gain, gain);
  assert.equal(view(g,1).players[0].masteryPower, null);
  const before = structuredClone(p);
  assert.throws(() => act(g,1,use), /own Mastery/);
  assert.throws(() => act(g,0,{...use, costUid:'old-top'}), /top discard changed/);
  assert.deepEqual(p,before);
  act(g,0,use);
  assert.equal(p.anger,gain);
  assert.equal(p.zones.discard.length,0);
  assert.equal(p.zones.removed.at(-1).uid,cost.uid);
  const effect = view(g,1).lastTableEffect;
  assert.deepEqual(effect,view(g,0).lastTableEffect);
  assert.equal(effect.type,'mastery');
  assert.deepEqual(effect.banished,{uid:cost.uid,id:cost.id,name:cost.name});
  assert.deepEqual(effect.anger,{before:0,after:gain,gain});
  assert.equal(effect.version,g.version);
  assert.match(g.log.at(-1).text,/Alice · Red Style Mastery/);
  act(g,1,{type:'chat',text:'OK'});
  assert.deepEqual(view(g,1).lastTableEffect,effect);
  assert.throws(()=>act(g,0,use),/already been processed/);
  assert.throws(()=>act(g,0,{...use,previousUse:p.mastery.lastPowerVersion}),/Already used this Combat/);
  act(g,0,{type:'undo'});
  assert.equal(view(g,0).lastTableEffect,null);
  assert.deepEqual(g.players[0],before);
  act(g,0,use);
  act(g,0,{type:'move',from:'removed',to:'discard',uid:cost.uid});
  g.turnNumber++;
  act(g,0,{...use,previousUse:g.players[0].mastery.lastPowerVersion});
  assert.equal(g.players[0].anger,2*gain);
 }
});

test('constant Masteries apply automatically and never spend the Trunks Red cost', () => {
 const g=table('frieza-013-empowerment'), p=g.players[0];
 Object.assign(p.mastery, {id:'world-games-147-red-style-mastery',name:'Red Style Mastery'});
 assert.equal(view(g,0).players[0].masteryPower.actions.length,0);
 assert.throws(()=>act(g,0,{type:'useMastery',uid:p.mastery.uid,previousUse:0}),/no activated power/);
 assert.equal(p.anger,0);assert.equal(p.zones.hand.length,1);
});

test('Mastery anger animation records automatic advancement and only the top public discard', () => {
 for (const blue of [false,true]) {
  const g=table('saiyan-006-red-lunge-punch'), p=g.players[0], cost=p.zones.hand[0];
  g.phase='Combat';p.anger=4;
  if(blue)g.players[1].mastery.id='trunks-149-blue-style-mastery';
  const older={...lookup('frieza-013-empowerment'),uid:'older-public-discard'};
  p.zones.discard.push(older);
  act(g,0,{type:'move',from:'hand',to:'discard',uid:cost.uid});
  act(g,0,{type:'useMastery',uid:p.mastery.uid,costUid:cost.uid,previousUse:0});
  assert.deepEqual(g.lastTableEffect.anger,{before:4,after:0,gain:2});
  assert.equal(p.level,2);assert.equal(p.anger,0);
  assert.equal(p.zones.discard.length,1);
  assert.equal(p.zones.discard[0].uid,older.uid);
  assert.equal(p.zones.removed.at(-1).uid,cost.uid);
  assert.deepEqual(view(g,1).lastTableEffect,view(g,0).lastTableEffect);
 }
});

test('draw events expose only the owner and count, and cannot replay after Undo or a failed draw', () => {
 const g=table('frieza-013-empowerment'), p=g.players[1];
 act(g,1,{type:'draw',count:3});
 const event={type:'draw',version:g.version,owner:1,count:3};
 assert.deepEqual(view(g,1).lastTableEffect,event);
 assert.deepEqual(view(g,0).lastTableEffect,event);
 const observer=view(g,0);
 assert.deepEqual(observer.players[1].zones.hand,{count:3});
 for(const card of p.zones.hand) assert.ok(!JSON.stringify(observer).includes(card.uid));
 act(g,1,{type:'undo'});
 assert.equal(view(g,0).lastTableEffect,null);
 assert.equal(view(g,0).players[1].zones.hand.count,0);
 g.players[0].zones.deck.length=2;
 assert.throws(()=>act(g,0,{type:'draw',count:3}),/Not enough/);
 assert.equal(view(g,0).lastTableEffect,null);
 const uid=g.players[0].zones.hand[0].uid;
 act(g,0,{type:'move',from:'hand',to:'discard',uid});
 act(g,0,{type:'move',from:'discard',to:'hand',uid});
 assert.equal(view(g,0).lastTableEffect,null);
});

function give(g, seat, id, zone='hand') {
 const card = {...lookup(id), uid:crypto.randomUUID(), faceDown:false};
 g.players[seat].zones[zone].push(card);
 return card;
}
function reply(g, choice, extra={}) {
 return {type:'respond', attackVersion:g.pendingAttack.version, choice, ...extra};
}
test('the defending seat chooses whether to block; no cards, stages or damage are spent while it waits', () => {
 const g=table('saiyan-006-red-lunge-punch'), [alice,bob]=g.players;
 g.phase='Combat';
 const attack=alice.zones.hand[0], block=give(g,1,'frieza-p9-red-blocking-hand'), energy=give(g,1,'cell-001-blue-sliding-dodge');
 bob.zones.deck.unshift({...lookup('saiyan-006-red-lunge-punch'),uid:crypto.randomUUID()});
 const before=structuredClone(bob);
 act(g,0,{type:'play',uid:attack.uid});
 const pending=view(g,0).pendingAttack;
 assert.deepEqual(view(g,1).pendingAttack,pending);
 assert.equal(pending.name,'Red Lunge Punch');assert.equal(pending.damage,'AT stages');
 assert.equal(view(g,1).lastPlay.cue.label,'Physical attack');
 assert.ok(!JSON.stringify(view(g,0)).includes(block.uid));
 assert.ok(!JSON.stringify(view(g,0)).includes(energy.name));
 const single=reply(g,'card',{from:'hand',uid:block.uid});
 for (const [seat,action] of [[0,single],[1,{...single,uid:energy.uid}],[1,{...single,attackVersion:-1}],[0,{type:'phase'}],[1,{type:'damage'}],[1,{type:'play',uid:block.uid}]]) {
  assert.throws(()=>act(g,seat,action));
  assert.deepEqual(view(g,1).pendingAttack,pending);assert.deepEqual(bob,before);
 }
 act(g,1,{type:'chat',text:'Thinking'});assert.deepEqual(bob,before);
 act(g,1,single);
 assert.equal(view(g,0).pendingAttack,null);
 assert.deepEqual(bob.zones.hand,[energy]);assert.equal(bob.zones.discard.at(-1).uid,block.uid);
 assert.equal(view(g,0).lastPlay.cue.label,'Physical block');assert.deepEqual(view(g,0).lastPlay,view(g,1).lastPlay);
 assert.match(g.log.at(-1).text,/Bob blocked Red Lunge Punch with Red Blocking Hand/);
 assert.throws(()=>act(g,1,single));assert.equal(bob.zones.discard.length,1);
 act(g,1,{type:'undo'});assert.deepEqual(g.players[1],before);
 assert.ok(g.pendingAttack.version>pending.version);assert.throws(()=>act(g,1,single));
 act(g,1,reply(g,'take'));assert.deepEqual(g.players[1],{...before,stages:before.stages-1,power:null,
  zones:{...before.zones,deck:before.zones.deck.slice(1),discard:[before.zones.deck[0]]}});
 assert.equal(view(g,0).pendingAttack,null);assert.equal(view(g,0).lastTableEffect.choice,'take');
 assert.equal(g.players[1].zones.deck.length,before.zones.deck.length-1,'Master Roshi adds one life card');
 act(g,1,{type:'damage'});assert.equal(g.players[1].zones.deck.length,before.zones.deck.length-2);
});

test('a defender with no blocks gets the same prompt and can save, resume or undo a response', () => {
 const g=table('frieza-005-red-energy-disk'), c=g.players[0].zones.hand[0];
 act(g,0,{type:'attack',from:'hand',uid:c.uid});
 const empty=view(g,0).pendingAttack;
 assert.equal(empty.type,'energy');assert.equal(empty.damage,'6 life cards');
 const clone=JSON.parse(JSON.stringify(g)), hidden=give(clone,1,'cell-001-blue-sliding-dodge');
 assert.deepEqual(view(clone,0).pendingAttack,empty);
 const actions=reply(clone,'take');
 act(clone,1,actions);assert.equal(clone.players[1].zones.hand[0].uid,hidden.uid);
 const next=give(clone,1,'saiyan-001-orange-standing-fist-punch');
 act(clone,1,{type:'attack',from:'hand',uid:next.uid});assert.equal(clone.pendingAttack.owner,1);
 assert.throws(()=>act(clone,0,actions));
 act(clone,0,reply(clone,'manual'));assert.equal(view(clone,1).lastTableEffect.choice,'manual');
 act(g,0,{type:'undo'});assert.equal(view(g,1).pendingAttack,null);assert.equal(g.players[0].zones.hand[0].uid,c.uid);
});

test('table powers use the active card, keep repeat-use attacks, and apply focused and unstoppable defense rules', () => {
 const g=table('cell-091-tien-s-tri-beam');g.players[0].stages=10;
 const c=g.players[0].zones.hand[0];act(g,0,{type:'attack',from:'hand',uid:c.uid});
 act(g,1,reply(g,'take'));act(g,0,{type:'attack',from:'combat',uid:c.uid,previousUse:0});
 act(g,1,reply(g,'take'));
 assert.throws(()=>act(g,0,{type:'attack',from:'combat',uid:c.uid,previousUse:0}));
 assert.equal(g.players[0].zones.combat[0].uid,c.uid);
 const attack=give(g,0,'cell-games-003-black-preparation');
 const broad=give(g,1,'cell-078-smokescreen');act(g,0,{type:'attack',from:'hand',uid:attack.uid});
 assert.equal(g.pendingAttack.focused,true);
 act(g,1,reply(g,'card',{from:'hand',uid:broad.uid}));assert.equal(g.lastPlay.cue.kind,'defense');
 assert.match(g.log.at(-1).text,/still hits/);
 g.players[0].stages=10; // The earlier attacks paid their printed costs.
 const beam=give(g,0,'trunks-130-krillins-heat-seeking-blast'), pouch=give(g,1,'cosmic-anthology-ca29-energy-pouch');
 act(g,0,{type:'attack',from:'hand',uid:beam.uid});assert.equal(g.pendingAttack.unstoppable,true);
 act(g,1,reply(g,'card',{from:'hand',uid:pouch.uid}));assert.equal(g.lastPlay.cue.kind,'block');
 const mp=g.players[0].personalities[1];
 assert.throws(()=>act(g,0,{type:'attack',from:'mp',uid:mp.uid,previousUse:0}));
 g.players[0].level=2;act(g,0,{type:'attack',from:'mp',uid:mp.uid,previousUse:0});
 assert.equal(g.pendingAttack.damage,'4 stages');assert.equal(g.lastPlay.to,'mp');
 act(g,1,{type:'concede'});assert.equal(view(g,0).pendingAttack,null);
});


