import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, addPlayer, act, view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
import {availableCards} from '../public/arena-availability.js';
import {cardPhaseTriggers, cardPowerPlan, ballEffect, captureDragonBall} from '../public/card-effects.js';
import {beginGamePowers, drainPowers, moveForPower, levelUp} from '../public/table-powers.js';
import {attackDamage,damageTraits} from '../public/attack-damage.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const focus='saiyan-234-orange-focusing-drill', guard='cell-games-111-caught-off-guard-drill';
const blank='trunks-saga-previews-03-no-really-drill', kaio='kid-buu-025-red-kaio-ken-drill';
const victorious='scoring-zone-sz5-victorious-drill', quick='saiyan-221-vegetas-quickness-drill';
const vogue='kid-buu-071-recoome-s-vogue-drill', champion='scoring-zone-sz3-champion-drill';
const joint='saiyan-151-orange-joint-restraint-drill', destruction='frieza-067-orange-destruction-drill';
const hault='cell-147-orange-haulting-drill', king='cell-100-speaking-with-the-king-drill';
const guardian='android-125-trunks-guardian-drill', breakthrough='trunks-042-breakthrough-drill';
const cheer='babidi-048-chi-chis-cheering-drill', heroic='movie-8-broly-the-legendary-super-saiyan-022-heroic-drill';
const lifting='saiyan-126-orange-lifting-drill', training='shadow-dragon-210-orange-training-drill';
const hiding='majin-buu-086-orange-hiding-drill', water='trunks-030-black-water-confusion-drill';
const mastery='majin-buu-142-orange-style-mastery', punch='saiyan-006-red-lunge-punch';
const dende='cell-073-dende-dragon-ball-3', stare='android-070-orange-stare-down';
function card(id){
  const c=catalog.find(c=>c.id===id);
  assert.ok(c,id);
  return {...c,uid:crypto.randomUUID()};
}
function table(phase='Combat',turn=0){
  const g=newGame('expanded');
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});
  act(g,0,{type:'start'});
  for(const seat of [0,1])act(g,seat,{type:'ready'});
  finishFirstPlayer(g);
  Object.assign(g,{phase,turn,combatActor:turn,combatSequence:0,combatId:1});
  for(const p of g.players){
    p.sensei=p.mastery=null;p.stages=5;p.anger=0;p.tokui='Orange';p.alignment='Hero';
    p.zones.deck=Array.from({length:20},()=>card(punch));p.zones.hand=[];p.zones.discard=[];
  }
  return g;
}
function play(g,seat,id){
  const c=card(id);
  g.players[seat].zones.hand.push(c);
  act(g,seat,{type:'play',uid:c.uid});
  return c;
}
function answer(g,...values){
  assert.ok(g.pendingPower);
  assert.ok(!g.pendingPower.manual&&!g.pendingPower.ruling);
  act(g,g.pendingPower.seat,{type:'powerChoice',id:g.pendingPower.id,values});
}
function use(g,seat,c,from='drills',key='card'){
  act(g,seat,{type:'usePower',from,key,uid:c.uid,previousUse:c.lastPowerVersion||0});
}
const job=(g,owner)=>({owner,source:g.players[owner].personalities[0]});
const enter=g=>{cardPhaseTriggers(g,'Declare');drainPowers(g);};

test('all 20 Regional Drills have supported card powers in Expanded',()=>{
  const g=table('Planning'),p=g.players[0];
  for(const id of [focus,guard,blank,kaio,victorious,quick,vogue,champion,joint,destruction,hault,king,
    guardian,breakthrough,cheer,heroic,lifting,training,hiding,water]){
    const d=card(id);
    assert.deepEqual(cardPowerPlan(g,0,d,'drills').exceptions,[],d.name);
    p.zones.hand.push(d);
    assert.ok(availableCards(g,0).includes('hand:'+d.uid),d.name);
  }
});

test('Breakthrough is a Freestyle Drill and can join an Orange Drill in play',()=>{
  const g=table('Planning'),p=g.players[0];
  p.zones.drills=[card(focus)];
  play(g,0,breakthrough);
  assert.deepEqual(p.zones.drills.map(d=>d.id),[focus,breakthrough]);
});

test('Focusing prevents discard and banishment in choices, submitted moves, and Drill attack costs',()=>{
  const g=table(),[p,q]=g.players;
  const f=card(focus),d=card(quick);
  q.zones.drills=[f,d];
  for(const to of ['discard','removed']){
    assert.throws(()=>act(g,1,{type:'move',from:'drills',to,uid:d.uid}),/protected/);
    assert.equal(moveForPower(g,job(g,0),1,'drills',to,d),false);
  }
  const attack=card(stare);p.zones.hand=[attack];
  act(g,0,{type:'attack',from:'hand',uid:attack.uid});
  assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),[focus]);
  answer(g,g.pendingPower.options[0].value);
  assert.ok(q.zones.removed.includes(f));
  assert.ok(q.zones.drills.includes(d));
  act(g,1,{type:'respond',choice:'take',attackVersion:g.pendingAttack.version});
  q.zones.drills.push(card(focus));
  q.cardEffects={uses:{},modifiers:[],assaultCombat:g.combatId};
  act(g,1,{type:'assaultAttack',expectedVersion:g.version});
  assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),[focus]);
});

test('Orange Mastery pays only a discardable Orange Drill and runs placement triggers on legal finds',()=>{
  const g=table(),p=g.players[0];
  p.mastery=card(mastery);
  const f=card(focus),d=card(guard),h=card(heroic),b=card(blank);
  p.zones.drills=[f,card(joint),card(heroic)];
  p.zones.deck.push(d,b,h,card(joint));
  const ball=card(dende);g.players[1].zones.dragonballs=[ball];
  use(g,0,p.mastery,'mastery','orange-buu');
  assert.deepEqual(g.pendingPower.options.map(o=>o.value),[f.uid]);
  answer(g,f.uid);
  assert.deepEqual(g.pendingPower.options.map(o=>o.value),[d.uid,b.uid]);
  answer(g,d.uid,b.uid);
  answer(g,card(punch).name);
  assert.equal(d.namedCard,card(punch).name);
  assert.equal(ball.ballBlanked,true);
  assert.equal(g.combatActor,1);
});

test('Lifting is own-turn only and its simultaneous discard respects Focusing in either order',()=>{
  for(const reverse of [true,false]){
    const g=table('Combat',1),[p,q]=g.players;
    const f=card(focus),d=card(training),l=card(lifting);
    p.zones.drills=[l];q.zones.drills=reverse?[d,f]:[f,d];
    g.combatActor=0;
    assert.ok(!availableCards(g,0).includes('drills:'+l.uid));
    assert.throws(()=>use(g,0,l),/own turn/);
    g.turn=0;
    use(g,0,l);
    assert.deepEqual(q.zones.drills,[d]);assert.deepEqual(q.zones.discard,[f]);
    g.combatActor=0;
    assert.throws(()=>use(g,0,l),/Already used/);
  }
});

test('Training discards only itself and Focusing on either level change, while explicit keep overrides it',()=>{
  for(const direction of ['up','down','keep']){
    const g=table(),p=g.players[0];
    const drills=[training,joint,focus,guard].map(card);
    p.zones.drills=[...drills];
    if(direction==='down'){
      p.level=2;g.phase='Planning';g.turn=1;
      play(g,1,'trunks-003-namek-dragon-ball-2');
      assert.equal(p.level,1);
    }else levelUp(g,job(g,0),0,{keepDrills:direction==='keep'});
    assert.deepEqual(p.zones.drills,direction==='keep'?drills:[drills[1],drills[3]]);
    assert.deepEqual(p.zones.discard,direction==='keep'?[]:[drills[0],drills[2]]);
  }
  const g=table(),p=g.players[0];
  p.zones.drills=[focus,quick,joint].map(card);
  levelUp(g,job(g,0),0);
  assert.equal(p.zones.drills.length,0);
});

test('Destruction chooses an opposing Setup or vulnerable Drill at the beginning of either turn',()=>{
  for(const turn of [0,1]){
    const g=table('Draw',turn),[p,q]=g.players,setup=card('z-judge-j1-fatherly-advice');
    p.zones.drills=[card(destruction)];q.zones.drills=[card(focus),card(quick)];q.zones.noncombat=[setup];
    cardPhaseTriggers(g,'Rejuvenation');drainPowers(g);
    assert.equal(g.pendingPower.seat,0);
    assert.deepEqual(g.pendingPower.options.map(o=>o.card.id),[setup.id,focus]);
    answer(g,g.pendingPower.options[0].value);
    assert.ok(q.zones.discard.includes(setup));assert.ok(!g.pendingPower);
  }
});

test('No, Really Drill? blanks existing and new Dragon Balls on both sides until they leave play',()=>{
  const g=table('Planning'),[p,q]=g.players;
  const old=play(g,0,'majin-buu-040-alt-dende-dragon-ball-5');
  assert.ok(ballEffect(g,0,'pur3'));
  const drill=play(g,0,blank);
  assert.ok(!ballEffect(g,0,'pur3'));
  g.turn=1;
  q.zones.discard=[card(quick)];q.stages=1;
  const ball=play(g,1,dende);
  assert.equal(q.stages,1);assert.equal(q.zones.discard.length,1);
  act(g,0,{type:'move',from:'drills',to:'discard',uid:drill.uid});
  assert.ok(!ballEffect(g,0,'pur3'));
  captureDragonBall(g,1,old,job(g,1));
  drainPowers(g);
  assert.ok(!g.pendingPower);assert.ok(!ballEffect(g,1,'pur3'));
  act(g,1,{type:'move',from:'dragonballs',to:'hand',uid:ball.uid});
  act(g,1,{type:'play',uid:ball.uid});
  assert.equal(q.stages,q.personalities[0].maxStages);assert.equal(q.zones.discard.length,0);
});

test('Black Water Confusion stops placements for both hands and Dragon Ball Quest, without stopping captures',()=>{
  for(const turn of [0,1]){
    const g=table('Planning',turn),p=g.players[turn];
    g.players[0].zones.drills=[card(water)];
    const c=card(dende);p.zones.hand=[c];
    assert.ok(!availableCards(g,turn).includes('hand:'+c.uid));
    assert.throws(()=>act(g,turn,{type:'play',uid:c.uid}),/Black Water/);
    g.phase='Combat';p.zones.deck.push(card(dende));
    play(g,turn,'cell-games-116-gokus-dragon-ball-quest');
    assert.ok(!g.pendingPower);assert.equal(p.zones.dragonballs.length,0);
    const old=card(dende);g.players[1-turn].zones.dragonballs.push(old);
    captureDragonBall(g,turn,old,job(g,turn));drainPowers(g);
    answer(g,'no');
    assert.deepEqual(p.zones.dragonballs,[old]);
  }
});

test("Recoome's Vogue stops non-damage opposing deck loss and own personality discards, not attacks",()=>{
  const g=table(),q=g.players[1],d=card(vogue);q.zones.drills=[d];
  const top=q.zones.deck[0],own=job(g,1);
  assert.equal(moveForPower(g,job(g,0),1,'deck','removed',top),false);
  assert.equal(moveForPower(g,job(g,0),1,'deck','discard',top),false);
  assert.equal(moveForPower(g,own,1,'deck','discard',top),false);
  assert.equal(moveForPower(g,own,1,'deck','removed',top),true);
  const attack=card('frieza-005-red-energy-disk');g.players[0].zones.hand=[attack];
  act(g,0,{type:'attack',from:'hand',uid:attack.uid});
  act(g,1,{type:'respond',choice:'take',attackVersion:g.pendingAttack.version});
  assert.equal(q.zones.deck.length,13);
});

test("Crescent Punch protects against cost payments and effects without cancelling parity or discard-down",()=>{
  const g=table(),q=g.players[1],d=card(champion);
  q.zones.drills=[d,card(vogue)];
  q.cardEffects={uses:{},modifiers:[],crescentUntil:g.turnNumber+1};
  q.personalities[0]=card('cosmic-anthology-ca1-supreme-west-kai');
  q.zones.hand=[card(quick),card(punch),card(joint)];
  const attack=card(punch);g.players[0].zones.hand=[attack];
  act(g,0,{type:'attack',from:'hand',uid:attack.uid});
  answer(g,'odd');
  assert.equal(q.zones.removed.length,1);
  assert.ok(!g.pendingAttack);
  assert.throws(()=>use(g,1,d),/Crescent/);
  assert.equal(moveForPower(g,job(g,0),1,'hand','discard',q.zones.hand[0]),false);
  g.phase='Discard';g.turn=0;delete g.combatActor;
  act(g,0,{type:'turnAction',step:'end',expectedVersion:g.version});
  assert.equal(g.pendingPower.job.source.name,'Discard Step');
  answer(g,g.pendingPower.options[0].value);
  assert.equal(q.zones.hand.length,2);
});

test('Orange Joint Restraint, Haulting, Hiding and Cheering stack without converting printed life damage into stages',()=>{
  const g=table(),[p,q]=g.players;
  const attack={uid:'test',owner:0,type:'physical',damage:'3 stages and 4 life cards',cardId:punch};
  p.zones.drills=[card(joint),card(cheer)];
  q.stages=10;
  const damage=(a=attack)=>{const result=attackDamage(g,a);return [result.stages,result.life];};
  assert.deepEqual(damage(),[7,4]);
  assert.equal(damageTraits(g,attack).noEndurance,true);
  q.zones.drills=[card(hault),card(hiding)];
  assert.deepEqual(damage(),[3,2]);
  q.stages=1;
  assert.deepEqual(damage(),[1,4]);
  assert.deepEqual(damage({...attack,type:'energy',damage:'4 stages and 4 life cards'}),[1,5]);
  q.zones.drills.push({...card(guard),namedCard:card(cheer).name});
  assert.equal(damageTraits(g,attack).noEndurance,false);
});

test('Victorious offers a private pregame search, then Quickness and Heroic use the right pile, role and targets',()=>{
  const g=table('Draw'),[p,q]=g.players;
  const v=card(victorious),h=card(heroic),target=card(guardian);
  p.zones.deck.push(v,target);
  beginGamePowers(g);
  assert.equal(view(g,1).pendingPower.sourceName,'Life Deck');
  answer(g,'yes');answer(g,v.uid);
  assert.ok(p.zones.drills.includes(v));
  p.zones.drills.push(card(quick),h);q.zones.drills=[card(heroic)];
  const bottom=card(kaio);
  p.zones.discard=[bottom,card(dende)];
  q.anger=4;
  g.phase='Combat';enter(g);
  assert.equal(q.anger,2);assert.equal(p.stages,7);
  assert.deepEqual(p.zones.hand,[bottom]);
  answer(g,'yes');
  assert.deepEqual(g.pendingPower.options.map(o=>o.value),[target.uid]);
  answer(g,target.uid);
  assert.ok(p.zones.hand.includes(target));assert.ok(!g.pendingPower);
  g.phase='Planning';
  assert.throws(()=>play(g,0,heroic),/Only one/);
});

test('Champion Drill counts a discarded Dragon Ball before drawing and banishes a matching in-play alternate',()=>{
  for(const duplicate of [true,false]){
    const g=table(),[p,q]=g.players;
    const d=card(champion),ball=card('cell-075-dende-dragon-ball-5'),uid=ball.uid;
    p.zones.drills=[d];p.zones.hand=[ball];
    if(duplicate)q.zones.dragonballs=[card('majin-buu-040-alt-dende-dragon-ball-5')];
    use(g,0,d);
    answer(g,g.pendingPower.options[0].value);
    assert.equal(p.zones.hand.length,2);
    assert.equal(p.zones.discard.length,0);
    assert.equal(p.zones.deck.length,duplicate?18:19);
    if(duplicate)assert.ok(p.zones.removed.includes(ball));
    else{
      assert.equal(p.zones.deck.at(-1),ball);
      assert.notEqual(ball.uid,uid);
      assert.ok(!JSON.stringify(view(g,1)).includes(ball.uid));
    }
  }
});
test('Discarding down and non-attack Life Deck loss return a Dragon Ball to the bottom exactly once',()=>{
  const g=table('Discard'),p=g.players[0],ball=card(dende);
  p.zones.hand=[ball,card(quick),card(joint)];
  g.combatDeclared=true;
  act(g,0,{type:'turnAction',step:'end',expectedVersion:g.version});
  answer(g,g.pendingPower.options.find(o=>o.card.id===dende).value);
  assert.equal(p.zones.discard.length,0);assert.equal(p.zones.deck.at(-1),ball);
  assert.equal(p.zones.hand.length,2);
  const next=card('cell-122-dende-dragon-ball-7');
  p.zones.deck.unshift(next);
  assert.equal(moveForPower(g,job(g,1),0,'deck','discard',next),true);
  assert.equal(p.zones.deck.at(-1),next);assert.equal(p.zones.deck.length,22);
  assert.equal(p.zones.discard.length,0);
  const first=p.zones.deck[0];
  act(g,0,{type:'move',from:'deck',to:'discard',uid:ball.uid});
  assert.equal(p.zones.discard.at(-1),first);
  p.zones.deck.unshift(card(dende));
  act(g,0,{type:'move',from:'deck',to:'discard'});
  assert.equal(p.zones.deck.at(-1).id,dende);
  assert.equal(p.zones.discard.length,1);
});
