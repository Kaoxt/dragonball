import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {catalog} from '../public/cards/catalog.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';
import {compileCard} from '../public/card-rules.js';
import {crescentProtected} from '../public/card-effects.js';
import {moveForPower} from '../public/table-powers.js';

const lob='kid-buu-049-energy-lob',destruction='shadow-dragon-239-majin-destruction',stare='android-070-orange-stare-down';
const intensity='super-17-op34-super-android-17-s-ki-intensity',strike='majin-buu-p2-gokus-power-strike',scream='fusion-006-dimension-scream';
const assault='kid-buu-065-orange-vegeta-s-assault',crescent='super-17-025-hercules-crescent-punch',uppercut='lost-episodes-072-orange-uppercut';
const kick='cell-games-008-gohans-kick',maneuver='android-106-orange-searching-maneuver',reflex='fusion-113-orange-reflex';
const physical='saiyan-006-red-lunge-punch',block='frieza-p9-red-blocking-hand',energy='frieza-005-red-energy-disk';
const drill='saiyan-221-vegetas-quickness-drill',orange='frieza-067-orange-destruction-drill',guard='cell-games-111-caught-off-guard-drill';
const setup='z-judge-j1-fatherly-advice',field='android-093-winter-countryside',breakthrough='trunks-042-breakthrough-drill';
const end='saiyan-206-nappas-blinding-stare',stopAll='saiyan-121-nappas-physical-resistance',west='cosmic-anthology-ca1-supreme-west-kai';

function card(id){
  const data=catalog.find(c=>c.id===id);
  assert.ok(data,id);
  return {id,uid:crypto.randomUUID(),name:data.name};
}
function table(owner=0) {
  const g=newGame();
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});finishFirstPlayer(g);
  Object.assign(g,{format:'expanded',phase:'Combat',turn:0,combatActor:owner,combatId:1,combatSequence:0});
  for(const p of g.players){
    p.mastery=p.sensei=null;p.alignment='Hero';p.stages=8;p.tokui='Orange';
    p.zones.hand=[];p.zones.discard=[];
    p.zones.deck=Array.from({length:32},()=>card(physical));
  }
  return g;
}
function play(g,id) {
  const c=card(id),seat=g.combatActor;
  g.players[seat].zones.hand.push(c);
  act(g,seat,{type:'play',uid:c.uid});
  return c;
}
function choose(g,...values){
  const {id,seat,ruling,manual}=g.pendingPower;
  assert.ok(!ruling&&!manual);
  act(g,seat,{type:'powerChoice',id,values});
}
function defend(g,c) {
  const seat=1-g.pendingAttack.owner,attackVersion=g.pendingAttack.version;
  act(g,seat,{type:'respond',attackVersion,...c?{choice:'card',from:'hand',uid:c.uid}:{choice:'take'}});
}
const options=g=>g.pendingPower.options.map(o=>o.value);
const offered=(g,seat,c)=>view(g,seat).players[seat].availableCards.includes('hand:'+c.uid);

test('Regional combat cards use printed attacks and effects without manual exceptions',()=>{
  for(const id of [lob,destruction,stare,intensity,strike,scream,assault,crescent,uppercut,kick,maneuver,reflex])
    assert.deepEqual(compileCard(card(id)).warnings,[],id);
});
test('Energy Lob pays a chosen permanent and searches privately for a legal Setup or Drill',()=>{
  for(const owner of [0,1]){
    const g=table(owner),p=g.players[owner],cost=card(setup),target=card(drill);
    p.zones.noncombat=[cost];p.zones.deck.push(target,card(energy));
    play(g,lob);
    assert.equal(p.stages,6);
    choose(g,'yes');
    assert.deepEqual(options(g),[owner+':noncombat:'+cost.uid]);
    choose(g,...options(g));
    assert.equal(p.zones.discard[0].id,setup);
    assert.equal(view(g,1-owner).pendingPower.options,undefined);
    assert.deepEqual(options(g),[target.uid]);
    choose(g,target.uid);
    assert.equal(p.zones.drills[0].id,drill);
    assert.deepEqual(g.lastShuffle.owners,[owner]);
    defend(g);
    assert.equal(g.lastDamage.life,4);
    assert.equal(p.zones.removed[0].id,lob);
  }
  const g=table();
  play(g,lob);
  assert.ok(!g.pendingPower);
  defend(g);
});
test('Majin Destruction clears opposing Setups only, then banishes after 10 life damage',()=>{
  const g=table(),[p,q]=g.players;
  p.zones.noncombat=[card(setup)];q.zones.drills=[card(drill)];q.zones.noncombat=[card(setup),card(setup)];
  play(g,destruction);
  assert.equal(q.zones.noncombat.length,0);assert.equal(q.zones.discard.length,2);
  assert.equal(p.zones.noncombat.length,1);assert.equal(q.zones.drills.length,1);
  assert.equal(p.stages,5);defend(g);
  assert.equal(g.lastDamage.life,10);
  assert.equal(p.zones.removed[0].id,destruction);
});
test('Ki Intensity always banishes a card chosen by the defender. Empower removes only the HIT',()=>{
  for(const empower of [false,true]){
    const g=table(1),[q,p]=g.players,target=card(physical);
    q.zones.hand=[target,card(energy)];p.zones.drills=[card(drill),card(orange)];
    play(g,intensity);
    assert.equal(p.stages,5);
    choose(g,empower?'0':'none');
    assert.equal(g.pendingPower.seat,0);
    assert.equal(view(g,1).pendingPower.options,undefined);
    choose(g,'0:hand:'+target.uid);
    assert.equal(q.zones.removed[0].id,physical);
    defend(g);
    assert.equal(g.lastDamage.life,empower?17:13);
    assert.equal(p.level,empower?1:2);
    assert.deepEqual(p.zones.drills.map(c=>c.id),[drill,orange]);
  }
});
test('Goku’s Power Strike checks MP level on play, resolves physical damage and plays a Drill only on HIT',()=>{
  for(const level of [1,2]) {
    const g=table(),[p]=g.players,target=card(drill);
    p.level=level;p.zones.deck.push(target);
    play(g,strike);
    assert.equal(g.pendingAttack.focused,level>=2);
    assert.equal(g.pendingAttack.restricted,false);
    defend(g);
    assert.equal(g.lastDamage.life,level>=2?4:0);
    assert.deepEqual(options(g),[target.uid]);
    choose(g,target.uid);
    assert.equal(p.zones.drills[0].id,drill);
  }
  const g=table(),[p,q]=g.players,b=card(block);
  p.level=2;p.zones.deck.push(card(drill));q.zones.hand.push(b);
  play(g,strike);defend(g,b);
  assert.ok(!g.pendingPower&&g.lastDamage.blocked&&!p.zones.drills.length);
});
test('Dimension Scream discards either side’s shared field and grants anger to Majin Buu only',()=>{
  for(const owner of [0,1]){
    const g=table(1),p=g.players[1],holder=g.players[owner];
    if(owner)p.personalities[0]=card('majin-buu-114-majin-buu');
    holder.zones.location=[card(field)];
    play(g,scream);
    assert.equal(holder.zones.location.length,0);
    assert.ok(holder.zones.discard.some(c=>c.id===field));
    assert.equal(p.anger,owner);assert.equal(g.combatActor,0);
    assert.ok(!g.pendingAttack&&!g.pendingPower);
  }
});
test('An opposing discard triggers Hercule’s draw. His attack protects his cards until his next turn',()=>{
  const g=table(),[p,q]=g.players,c=card(crescent);
  q.zones.hand=[c];
  play(g,'baby-019-black-full-force-impact');
  choose(g,'1:hand:'+c.uid);
  assert.equal(q.zones.hand.length,2);
  assert.equal(q.zones.discard[0].id,crescent);
  assert.equal(crescentProtected(g,1),false);
  defend(g);
  play(g,crescent);
  assert.equal(crescentProtected(g,1),true);
  const job={owner:0,source:card(energy)};
  for(const [from,to] of [['hand','discard'],['deck','removed'],['discard','removed']]){
    const c=q.zones[from][0];
    assert.equal(moveForPower(g,job,1,from,to,c),false);
    assert.ok(q.zones[from].includes(c));
  }
  defend(g);assert.equal(g.lastDamage.stages,5);assert.equal(g.lastDamage.life,5);
  g.turn=1;g.turnNumber++;
  assert.equal(crescentProtected(g,1),false);
  const h=table();
  play(h,crescent);defend(h);
  h.combatActor=0;
  const cost=card('frieza-022-straining-energy-move');h.players[0].zones.hand=[cost];
  assert.equal(offered(h,0,cost),false);
  assert.throws(()=>act(h,0,{type:'play',uid:cost.uid}),/Crescent Punch/);
  h.turn=1;h.turnNumber++;
  assert.equal(crescentProtected(h,0),true);
  h.turn=0;h.turnNumber++;
  assert.equal(crescentProtected(h,0),false);
});
test('Orange Uppercut needs a Tokui-Waza and 2 stages for the Energy Combat search, which reveals and shuffles',()=>{
  for(const [tokui,stages,offer] of [['',5,false],['Orange',1,false],['Orange',2,true]]){
    const g=table(),p=g.players[0],c=card(scream);
    p.stages=stages;p.tokui=tokui;p.zones.deck.push(c);
    play(g,uppercut);assert.equal(!!g.pendingPower,offer);
    if(offer){
      choose(g,'yes');assert.equal(p.stages,0);
      assert.deepEqual(options(g),[c.uid]);choose(g,c.uid);
      assert.equal(p.zones.hand[0].id,scream);assert.equal(g.lastTableEffect.revealed.id,scream);
      assert.deepEqual(g.lastShuffle.owners,[0]);
    }
    defend(g);
    assert.equal(p.zones.removed[0].id,uppercut);
  }
});
test('Gohan’s Kick blocks all-stop and end-Combat cards for both players but does not revoke a floating effect',()=>{
  const g=table(),[p,q]=g.players,all=card(stopAll),ordinary=card(block),event=card(end);
  q.zones.hand=[all,ordinary,event];
  play(g,kick);
  assert.ok(!offered(g,1,all)&&offered(g,1,ordinary));
  assert.throws(()=>defend(g,all),/Gohan’s Kick/);
  defend(g,ordinary);
  assert.equal(offered(g,1,event),false);
  assert.throws(()=>act(g,1,{type:'play',uid:event.uid}),/Gohan’s Kick/);
  act(g,1,{type:'passAttack'});
  const another=card(end);p.zones.hand=[another];
  assert.equal(offered(g,0,another),false);
  g.combatId++;
  assert.equal(offered(g,0,another),true);
  const h=table();
  h.players[1].cardEffects={uses:{},modifiers:[],floatingStops:[{combat:1,attackType:'physical',uid:'stop',name:'Earlier defense'}]};
  play(h,kick);defend(h);
  assert.ok(h.lastDamage.blocked);
});
test('Breakthrough Drill also prevents playing Earth Dragon Balls 6 and 7 or using the saved Earth 6 action',()=>{
  for(const owner of [0,1]){
    const g=table(),p=g.players[0];
    const c=card('saiyan-186-earth-dragon-ball-6'),d=card('saiyan-187-earth-dragon-ball-7');
    g.phase='Planning';g.players[owner].zones.drills=[card(breakthrough)];p.zones.hand=[c,d];
    assert.ok(!offered(g,0,c)&&!offered(g,0,d));
    assert.throws(()=>act(g,0,{type:'play',uid:d.uid}),/Breakthrough Drill/);
    g.phase='Combat';p.zones.dragonballs.push(p.zones.hand.shift());
    p.cardEffects={uses:{},modifiers:[],floating:{[c.uid]:{endCombat:true}}};
    assert.throws(()=>act(g,0,{type:'usePower',from:'dragonballs',uid:c.uid,key:'endBallCombat',previousUse:0}),/Breakthrough Drill/);
    assert.throws(()=>play(g,end),/Breakthrough Drill/);
    g.players[owner].zones.drills=[];
    act(g,0,{type:'usePower',from:'dragonballs',uid:c.uid,key:'endBallCombat',previousUse:0});
    assert.equal(g.phase,'Discard');
  }
});
test('Orange Searching Maneuver sets eligible Drills aside until Combat ends and resolves placement triggers',()=>{
  for(const tokui of ['','Orange']){
    const g=table(),p=g.players[0],c=card(guard),d=card(orange);
    p.tokui=tokui;p.zones.deck.push(c,d);
    play(g,maneuver);
    choose(g,'yes');assert.deepEqual(options(g),[c.uid]);choose(g,c.uid);
    if(tokui){choose(g,'yes');assert.deepEqual(options(g),[d.uid]);choose(g,d.uid);}
    assert.equal(p.zones.drills.length,0);
    defend(g);
    assert.equal(p.zones.drills.length,0);
    act(g,1,{type:'passAttack'});act(g,0,{type:'passAttack'});
    assert.equal(g.phase,'Discard');
    assert.equal(p.zones.drills.length,tokui?2:1);
    choose(g,'Orange Stare Down');
    assert.equal(p.zones.drills[0].namedCard,'Orange Stare Down');
    assert.ok(!p.cardEffects.reservedDrills);
  }
});
test('Orange Reflex replaces a single attack, filters by printed type and uses the chosen attack for free',()=>{
  for(const id of [stare,destruction,'frieza-022-straining-energy-move']){
    const g=table(),[p,q]=g.players,c=card(id);
    p.stages=6;p.zones.deck.push(c,card(strike),card(scream));q.zones.noncombat=[card(setup)];
    play(g,reflex);
    assert.equal(p.stages,4);
    choose(g,'yes');
    assert.equal(p.stages,0);
    assert.deepEqual(options(g),[c.uid]);
    choose(g,c.uid);
    assert.equal(g.pendingAttack.cardId,id);
    assert.equal(g.effectSource.id,id);
    assert.equal(p.zones.discard.at(-1).id,reflex);
    assert.equal(p.zones.deck.length,34);
    if(id===stare){
      choose(g,...options(g));assert.equal(q.zones.removed[0].id,setup);
    }
    if(id===destruction)assert.equal(q.zones.discard[0].id,setup);
    defend(g);
    assert.ok(!g.pendingPower&&!g.pendingAttack);
    assert.equal(g.lastDamage.life,id===destruction?10:4);
    assert.equal(p.zones.combat.length,0);
    assert.ok(p.zones[id===stare?'discard':'removed'].some(x=>x.id===id));
  }
  const g=table();g.players[0].stages=5;play(g,reflex);
  assert.ok(!g.pendingPower);
  defend(g);assert.equal(g.lastDamage.life,4);
});
test('Supreme West Kai resolves one parity call against Orange Reflex, then the selected Empower and hand choice',()=>{
  const g=table(),[p,q]=g.players,c=card(intensity),cost=card(physical);
  p.zones.deck.push(c);q.personalities[0]=card(west);q.zones.hand.push(cost);
  play(g,reflex);choose(g,'even');choose(g,'yes');choose(g,c.uid);
  choose(g,'0');choose(g,'1:hand:'+cost.uid);
  assert.equal(q.zones.removed.length,2);
  assert.equal(g.lastDamage.life,17);
  assert.ok(!g.pendingAttack&&!g.pendingPower);
});
test('Orange Reflex waives the life-card cost that Crescent Punch normally prevents paying',()=>{
  const g=table(),p=g.players[0],c=card('frieza-022-straining-energy-move');
  play(g,crescent);defend(g);
  act(g,1,{type:'passAttack'});
  p.zones.deck.push(c);
  play(g,reflex);choose(g,'yes');
  assert.deepEqual(options(g),[c.uid]);
  choose(g,c.uid);
  assert.equal(p.zones.deck.length,32);
  assert.ok(!p.zones.discard.some(x=>x.id===physical));
  defend(g);assert.equal(g.lastDamage.life,4);
});
