import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {cardPlayPlan} from '../public/card-play.js';
import {practiceDeck, playtestDeck, sampleCards} from '../public/practice-deck.js';
import {newGame, addPlayer, act, view} from '../public/game.js';
import {automaticDrawAction, automaticPowerUpAction, decisionSeat} from '../public/arena-turn-flow.js';
import {computerActions} from '../public/arena-computer.js';
import {logKind} from '../public/arena-battle-log.js';
const lookup = id => {const c=catalog.find(c=>c.id===id);assert.ok(c,id);return c;};
test('automatic Draw uses the authoritative step once, resumes partial draws, and waits for choices',()=>{
 const g=newGame();
 for(const seat of [0,1]) {addPlayer(g,String(seat),seat?'Bob':'Alice');act(g,seat,{type:'load',deck:practiceDeck(!!seat)});}
 act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
 assert.equal(automaticDrawAction(view(g,1-g.turn),1-g.turn),null);
 const owner=g.turn;
 act(g,owner,{type:'draw',count:1});
 const state=view(g,owner), version=state.version;
 for(const patch of [{pendingPower:{}},{pendingAttack:{}},{turnResolving:true},{status:'setup'}])
   assert.equal(automaticDrawAction({...state,...patch},owner),null);
 const request=automaticDrawAction(state,owner);
 assert.equal(request.action.expectedVersion,version);
 assert.equal(automaticDrawAction(state,1-owner,true).owner,owner);
 act(g,owner,request.action);
 assert.equal(g.phase,'Planning');assert.equal(g.players[owner].zones.hand.length,3);
 assert.equal(g.players[owner].zones.deck.length,47);
 assert.equal(automaticDrawAction(view(g,owner),owner),null);
 assert.throws(()=>act(g,owner,request.action),/turn changed/);
 assert.equal(g.players[owner].zones.hand.length,3);
 assert.deepEqual(view(g,1-owner).players[owner].zones.hand,{count:3});
 // The last two cards are drawn and survival resolves without a stuck Draw step.
 g.turnNumber++;g.phase='Draw';g.players[owner].zones.deck.splice(2);
 act(g,owner,automaticDrawAction(view(g,owner),owner).action);
 assert.equal(g.players[owner].zones.deck.length,0);
 assert.equal(g.status,'finished');assert.equal(g.winner,1-owner);
});
test('Battle Log labels distinguish public damage, defense, draw and chat',()=>{
 for(const [message,kind] of [
  ['used Red Energy Disk for an energy attack. Bob may respond.','attack'],
  ['blocked with Blue Sliding Dodge.','defense'],['took the hit. 2 life cards applied.','damage'],
  ['drew 3 cards.','draw'],['raised anger 2 levels.','power'],
  ['played Empowerment! from hand to Setups.','action'],
  ['loaded 50 Life Deck cards and 4 MP levels.','setup'],
  ['Double Power: Kaoxt takes the first turn. Draw three cards in the Draw Step.','setup'],
  ['rejuvenated the top card.','recovery'],[': I drew an attack.','chat']
 ])assert.equal(logKind(message),kind);
});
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
test('Play plans route every supported family using authoritative catalog data',()=>{
 for(const [id,to] of cases)assert.equal(cardPlayPlan({...lookup(id),type:'Setup'}).to,to,id);
 for(const [id,to] of cases.filter(([,to])=>['noncombat','drills','location','allies'].includes(to))){
  const g=table(id),uid=g.players[0].zones.hand[0].uid,version=g.version;g.phase='Planning';
  act(g,0,{type:'play',uid,to:'deck'});assert.equal(g.version,version+1);
  assert.equal(g.players[0].zones[to][0].id,id);assert.equal(g.players[0].zones.hand.length,0);
  assert.deepEqual(view(g,1).lastPlay,{version:g.version,owner:0,uid,from:'hand',to});
  act(g,0,{type:'undo'});assert.equal(g.players[0].zones.hand[0].uid,uid);assert.equal(g.players[0].zones[to].length,0);
 }
});
test('Setups enter play first and automatically resolve before banishing on use',()=>{
 const g=table('frieza-013-empowerment'),uid=g.players[0].zones.hand[0].uid;
 act(g,0,{type:'play',uid});assert.equal(g.players[0].zones.removed.length,0);g.phase='Combat';
 act(g,0,{type:'resolve',from:'noncombat',uid});assert.equal(g.players[0].zones.removed[0].uid,uid);
 assert.equal(g.players[0].anger,1);act(g,0,{type:'undo'});assert.equal(g.players[0].zones.noncombat[0].uid,uid);assert.equal(g.players[0].anger,0);
});
test('conditional destinations and non-catalog cards remain explicit',()=>{
 assert.equal(cardPlayPlan(lookup('saiyan-156-allys-sacrifice')).to,'discard');
 assert.equal(cardPlayPlan(lookup('trunks-043-blue-thrusting-fist-strike')).resolve,false);
 assert.equal(cardPlayPlan(lookup('majin-buu-005-black-floating-popo-defense')).resolve,false);
 assert.equal(cardPlayPlan(catalog.find(c=>/Hi-Tech/i.test(c.rarity||''))),null);
 assert.equal(cardPlayPlan({id:'custom',type:'Energy Combat',rules:'Banish after use.'}),null);
 assert.equal(cardPlayPlan({id:'saiyan-006-red-lunge-punch',type:'Setup',rules:'Banish after use.'}).to,'discard');
});
test('Play validates ownership, phase and stale clicks; private movement hides the previous event',()=>{
 const g=table(cases[0][0]),uid=g.players[0].zones.hand[0].uid;
 assert.throws(()=>act(g,1,{type:'play',uid}));assert.throws(()=>act(g,0,{type:'play',uid}));
 g.phase='Combat';act(g,0,{type:'play',uid});assert.throws(()=>act(g,0,{type:'play',uid}));
 act(g,1,reply(g,'take'));assert.equal(g.players[0].zones.discard.length,1);
 act(g,0,{type:'move',from:'discard',to:'hand',uid});assert.equal(view(g,1).lastPlay,null);
 assert.deepEqual(view(g,1).players[0].zones.hand,{count:1});assert.ok(!JSON.stringify(view(g,1)).includes(g.players[0].zones.hand[0].uid));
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
 assert.equal(view(g,0).pendingAttack,null);assert.equal(view(g,0).lastDamage.life,1);
 assert.equal(g.players[1].zones.deck.length,before.zones.deck.length-1,'Master Roshi adds one life card');
 act(g,1,{type:'damage'});assert.equal(g.players[1].zones.deck.length,before.zones.deck.length-2);
});

test('a defender with no blocks gets the same prompt and can save, resume or undo a response', () => {
 const g=table('frieza-005-red-energy-disk'), c=g.players[0].zones.hand[0];g.phase='Combat';g.combatActor=0;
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
 const g=table('cell-091-tien-s-tri-beam');g.phase='Combat';g.players[0].stages=10;
 const c=g.players[0].zones.hand[0];act(g,0,{type:'attack',from:'hand',uid:c.uid});
 act(g,1,reply(g,'take'));act(g,0,{type:'attack',from:'combat',uid:c.uid,previousUse:0});
 act(g,1,reply(g,'take'));
 assert.throws(()=>act(g,0,{type:'attack',from:'combat',uid:c.uid,previousUse:0}));
 assert.equal(g.players[0].zones.combat[0].uid,c.uid);
 const attack=give(g,0,'cell-games-003-black-preparation');
 const broad=give(g,1,'cell-078-smokescreen');act(g,0,{type:'attack',from:'hand',uid:attack.uid});
 assert.equal(g.pendingAttack.focused,true);
 act(g,1,reply(g,'card',{from:'hand',uid:broad.uid}));assert.equal(g.lastPlay.cue.kind,'defense');
 assert.ok(g.log.some(x=>/still hits/.test(x.text)));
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



function computerTable() {
  const game = newGame();
  game.computerSeat = 1;
  for (const seat of [0,1]) {
    addPlayer(game, String(seat), seat ? 'Computer' : 'Player');
    act(game,seat,{type:'load',deck:playtestDeck(!!seat)});
  }
  act(game,0,{type:'start'});
  act(game,0,{type:'ready'});
  act(game,1,{type:'ready'});
  return game;
}

test('computer match draws for the defender once after entry choices, including across a save', () => {
  const game = computerTable();
  const turn = game.turn, defender = 1-turn, p = game.players[turn];
  const drill = p.zones.deck.find(c => c.id === 'saiyan-128-red-knee-pick-drill');
  p.zones.deck = p.zones.deck.filter(c => c !== drill);
  p.zones.drills.push(drill);
  game.phase = 'Declare';
  act(game,turn,{type:'turnAction',expectedVersion:game.version,combat:true});
  assert.equal(game.pendingPower.seat,turn);
  assert.equal(game.players[defender].zones.hand.length,0);
  const saved = JSON.parse(JSON.stringify(game));
  act(saved,turn,{type:'powerChoice',id:saved.pendingPower.id,values:['no']});
  assert.equal(saved.players[defender].zones.hand.length,3);
  assert.deepEqual(view(saved,turn).players[defender].zones.hand,{count:3});
  act(saved,turn,{type:'passAttack'});
  assert.equal(saved.players[defender].zones.hand.length,3);
});

test('computer decisions respect private choices, distinct targets, Endurance and printed rulings', () => {
  const game = computerTable(), v = view(game,1);
  const power = {id:'effect',chooser:1,min:2,max:2,distinctNames:true,sourceName:'Test',prompt:'Choose cards.',
    options:[{value:'a',label:'One'},{value:'b',label:'One'},{value:'c',label:'Two',disabled:true},{value:'d',label:'Three'}]};
  assert.deepEqual(computerActions({...v,pendingPower:power},1)[0].values,['a','d']);
  for (const patch of [{chooser:0}, {manual:true}, {ruling:true}])
    assert.deepEqual(computerActions({...v,pendingPower:{...power,...patch}},1),[]);
  const attack = {owner:0,version:17,endurance:{value:2},resolution:{remaining:2}};
  assert.equal(computerActions({...v,pendingAttack:attack},1)[0].choice,'endurance');
  assert.equal(decisionSeat({...v,pendingAttack:attack}),1);
  assert.deepEqual(computerActions({...v,pendingAttack:{...attack,owner:1}},1),[]);
  assert.deepEqual(computerActions({...v,pendingAttack:{owner:0,damageEstimate:{reason:'Uncharted power'}}},1),[]);
});

test('computer weighs the risk of a Final Physical Attack and discards its least useful card', () => {
  const game = computerTable();
  game.phase='Combat'; game.combatActor=1;
  give(game,0,'saiyan-006-red-lunge-punch');
  give(game,1,'frieza-p9-red-blocking-hand');
  const cost = give(game,1,'frieza-013-empowerment');
  const v = view(game,1), opponent = v.players[0];
  const choice = {type:'finalPhysicalAttack',uid:cost.uid,expectedVersion:game.version};
  const decide = (life,final=true) => computerActions({...v,handAttackOption:{final,stages:0,life}},1)[0];
  assert.deepEqual(opponent.zones.hand,{count:1});
  assert.equal(decide(2).type,'passAttack');
  assert.deepEqual(decide(opponent.zones.deck.count),choice);
  assert.deepEqual(decide(2,false),{...choice,type:'berserkAttack'});
  opponent.finalPhysicalUsed = true;
  assert.equal(decide(0).type,'passAttack');
  assert.deepEqual(decide(2),choice);
  const attack = give(game,1,'saiyan-006-red-lunge-punch');
  const ready = view(game,1);
  ready.handAttackOption = {final:true,stages:0,life:opponent.zones.deck.count};
  assert.equal(computerActions(ready,1)[0].uid,attack.uid);
});

test('after a Final Physical Attack the computer passes and takes hits but can use Endurance', () => {
  const game = computerTable();
  game.phase='Combat'; game.combatActor=1;
  const block = give(game,1,'frieza-p9-red-blocking-hand');
  give(game,1,'saiyan-006-red-lunge-punch');
  const v = view(game,1);
  assert.equal(computerActions(v,1)[0].type,'attack');
  v.players[1].finalPhysicalUsed=true;
  assert.deepEqual(computerActions(v,1),[{type:'passAttack'}]);
  v.pendingAttack = {owner:0,type:'physical',version:17};
  v.players[1].availableCards=['hand:'+block.uid];
  v.players[1].finalPhysicalUsed=false;
  assert.equal(computerActions(v,1)[0].uid,block.uid);
  v.players[1].finalPhysicalUsed=true;
  assert.deepEqual(computerActions(v,1),[{type:'respond',attackVersion:17,choice:'take'}]);
  v.pendingAttack.endurance={value:2};
  assert.equal(computerActions(v,1)[0].choice,'endurance');
});

test('computer plays a complete match using seat views and reducer actions', () => {
  const game = computerTable();
  const seen = new Set();
  while (game.status === 'playing' && game.version < 800) {
    const owner = game.pendingPower?.seat ?? (game.pendingAttack ? 1-game.pendingAttack.owner
      : game.phase === 'Combat' ? game.combatActor : game.turn);
    const before = view(game,owner);
    assert.equal(decisionSeat(before),owner);
    assert.deepEqual(computerActions(view(game,1-owner),1-owner),[]);
    const [action] = computerActions(before,owner);
    assert.ok(action, before.pendingPower?.prompt || game.phase);
    act(game,owner,action);
    seen.add(action.type);
  }
  assert.equal(game.status,'finished');
  assert.ok([0,1].includes(game.winner));
  assert.ok(seen.has('attack') && seen.has('respond'));
});

test('attack seats cannot spend a hand block for its secondary effect, but can use a printed attack option',()=>{
 for(const seat of [0,1]) {
  const g=table('saiyan-006-red-lunge-punch');g.phase='Combat';g.combatActor=seat;
  for(const id of ['kid-buu-029-saiyan-stop','trunks-022-red-blazing-aura','world-games-093-pikkon-s-truce','cell-games-051-caught-in-the-act']) {
   const block=give(g,seat,id),before=structuredClone(g);
   assert.ok(!view(g,seat).players[seat].availableCards.includes('hand:'+block.uid));
   assert.throws(()=>act(g,seat,{type:'play',uid:block.uid}),/defend/i);
   assert.deepEqual(g,before);
  }
  const dual=give(g,seat,'saiyan-013-blue-round-throw');
  assert.ok(view(g,seat).players[seat].availableCards.includes('hand:'+dual.uid));
  act(g,seat,{type:'play',uid:dual.uid});
  assert.equal(g.pendingAttack.uid,dual.uid);
  const defense=give(g,1-seat,'kid-buu-029-saiyan-stop');
  act(g,1-seat,reply(g,'card',{from:'hand',uid:defense.uid}));
  assert.equal(g.pendingAttack,undefined);
 }
});
test('Power Up automatically uses PUR for the active MP and Allies once and preserves discard advancement',()=>{
 for (const seat of [0,1]) {
  const g=table('saiyan-006-red-lunge-punch'),p=g.players[seat];
  g.turn=seat;g.phase='Power Up';p.stages=0;
  const ally={...p.personalities[0],uid:crypto.randomUUID(),stages:0};p.zones.allies.push(ally);
  const state=view(g,seat);assert.equal(automaticPowerUpAction(state,1-seat),null);
  for(const patch of [{pendingPower:{}},{pendingAttack:{}},{turnResolving:true},{canAdvanceWithDiscard:true}])assert.equal(automaticPowerUpAction({...state,...patch},seat),null);
  const action=automaticPowerUpAction(state,seat).action;
  act(g,seat,action);assert.equal(g.phase,'Declare');assert.ok(p.stages>0&&ally.stages>0);
  assert.equal(g.lastTableEffect.gain,p.stages);assert.equal(g.lastTableEffect.allies[0].gain,ally.stages);
  assert.throws(()=>act(g,seat,action),/turn changed/);
  g.phase='Power Up';p.advancement='discard';
  assert.equal(view(g,seat).canAdvanceWithDiscard,false);
  for(let i=0;i<10;i++)give(g,seat,'saiyan-006-red-lunge-punch','discard');
  assert.equal(view(g,seat).canAdvanceWithDiscard,true);
  assert.equal(automaticPowerUpAction(view(g,seat),seat),null);
 }
});

test('Playtest can finish Combat with two real Final Physical Attacks and no handoff', () => {
  const game=computerTable();
  game.phase='Combat';
  game.turn=game.combatActor=0;
  for (const p of game.players) {
    p.stages=5;
    p.mastery=p.sensei=null;
  }
  const cost=give(game,0,'frieza-013-empowerment');
  give(game,1,'frieza-013-empowerment');
  act(game,0,{type:'finalPhysicalAttack',uid:cost.uid,expectedVersion:game.version});
  const move = () => computerActions(view(game,1),1)[0];
  const response=move();
  assert.equal(response.choice,'take');
  act(game,1,response);
  const attack=move();
  assert.equal(attack.type,'finalPhysicalAttack');
  act(game,1,attack);
  act(game,0,reply(game,'take'));
  assert.equal(game.phase,'Discard');
});
