import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, addPlayer, act, view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
import {availableCards} from '../public/arena-availability.js';
import {cardPhaseTriggers, isNamedByGuard} from '../public/card-effects.js';
import {drainPowers, moveForPower} from '../public/table-powers.js';
import {attackDamage} from '../public/attack-damage.js';
import {assertDeckEligible, deckAdditionError} from '../public/decks/eligibility.js';

const guard='cell-games-111-caught-off-guard-drill';
const guardian='android-125-trunks-guardian-drill';
const champion='scoring-zone-sz3-champion-drill';
const king='cell-100-speaking-with-the-king-drill';
const kaioKen='kid-buu-025-red-kaio-ken-drill';
const orange='saiyan-126-orange-lifting-drill';
const red='frieza-065-red-energy-defense-drill';
const punch='saiyan-006-red-lunge-punch';
const setup='frieza-013-empowerment';
const ball='saiyan-015-earth-dragon-ball-1';
const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
const play=(g,c,seat=0)=>act(g,seat,{type:'play',uid:c.uid});
const choose=(g,value,seat=0)=>act(g,seat,{type:'powerChoice',id:g.pendingPower.id,values:[value]});
const use=(g,c,seat=0)=>act(g,seat,{type:'usePower',uid:c.uid,from:'drills',key:'card',previousUse:c.lastPowerVersion||0});
const combat=g=>Object.assign(g,{phase:'Combat',combatActor:0,combatId:1});
function game(format='z') {
  const g=newGame(format);
  addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck(!!seat)});
  act(g,0,{type:'start'});
  for(const seat of [0,1])act(g,seat,{type:'ready'});
  g.turn=0;g.phase='Planning';
  return g;
}

test('Caught Off Guard Drill names once on placement and stops both seats playing or using the named card',()=>{
  const g=game(),[p,q]=g.players;
  const first=card(guard),second=card(guard),named=card(champion),copy=card(champion);
  p.zones.hand=[first,second,named,card(setup)];
  q.zones.hand=[card(punch)];
  q.zones.drills=[copy];
  play(g,first);
  const options=new Set(view(g,0).pendingPower.options.map(x=>x.value));
  assert.ok(options.has(named.name));
  for(const excluded of [p.personalities[0],p.mastery,p.sensei,card(ball)])assert.ok(!options.has(excluded.name));
  assert.equal(view(g,1).pendingPower.options,undefined);
  assert.throws(()=>choose(g,card(ball).name));
  choose(g,named.name);
  assert.equal(view(g,1).players[0].zones.drills[0].namedCard,named.name);
  for(const seat of [0,1]){
    const notice=view(g,seat).lastTriggers.notices.at(-1);
    assert.equal(notice.source.id,guard);
    assert.ok(notice.detail.includes(named.name));
  }
  assert.ok(!availableCards(g,0).includes('hand:'+named.uid));
  assert.throws(()=>play(g,named),/Caught Off Guard Drill/);
  play(g,p.zones.hand.find(c=>c.id===setup));
  assert.ok(!g.pendingPower);
  combat(g);g.combatActor=1;
  assert.ok(!availableCards(g,1).includes('drills:'+copy.uid));
  assert.throws(()=>use(g,copy,1),/Caught Off Guard Drill/);

  // A second copy naming the Drill itself temporarily suspends the first.
  g.phase='Planning';delete g.combatActor;
  play(g,second);choose(g,first.name);
  assert.ok(!isNamedByGuard(g,named));
  assert.ok(isNamedByGuard(g,card(guard)));
  moveForPower(g,{owner:0,source:second},0,'drills','discard',second);
  assert.equal(second.namedCard,undefined);
  assert.ok(isNamedByGuard(g,named));
  act(g,0,{type:'move',from:'drills',to:'discard',uid:first.uid});
  assert.equal(first.namedCard,undefined);
  assert.ok(!isNamedByGuard(g,named));
});

test('Caught Off Guard Drill blocks named attacks and defense cards, including submitted actions',()=>{
  const g=game(),[p,q]=g.players;
  const attack=card(punch),defense=card('frieza-030-time-is-a-warriors-tool');
  const drill=card(guard);
  p.zones.hand=[drill,attack];q.zones.hand=[defense];
  play(g,drill);choose(g,attack.name);combat(g);
  assert.throws(()=>act(g,0,{type:'attack',from:'hand',uid:attack.uid,previousUse:0}),/Caught Off Guard Drill/);
  drill.namedCard=defense.name;
  act(g,0,{type:'attack',from:'hand',uid:attack.uid,previousUse:0});
  assert.ok(!availableCards(g,1).includes('hand:'+defense.uid));
  assert.throws(()=>act(g,1,{type:'respond',choice:'card',from:'hand',uid:defense.uid,attackVersion:g.pendingAttack.version}),/Caught Off Guard Drill/);
});

test("Trunks' Guardian Drill offers legal Setups and Drills, triggers placement, and spends the attack once per Combat",()=>{
  const g=combat(game()),p=g.players[0];
  const drill=card(guardian),other=card(guard),support=card(setup);
  p.zones.drills=[drill,card(orange)];
  p.zones.hand=[other,support,card(red),card(punch),card(ball)];
  for(const option of ['drills:'+drill.uid,'hand:'+other.uid,'hand:'+support.uid])assert.ok(availableCards(g,0).includes(option));
  use(g,drill);
  assert.deepEqual(g.pendingPower.options.map(x=>x.value),[other.uid,support.uid]);
  assert.equal(view(g,1).pendingPower.options,undefined);
  choose(g,other.uid);choose(g,card(punch).name);
  assert.equal(p.zones.drills.at(-1).namedCard,card(punch).name);
  assert.equal(g.combatActor,1);
  g.combatActor=0;
  assert.throws(()=>use(g,drill),/Already used/);
  assert.ok(!availableCards(g,0).includes('hand:'+support.uid));
  assert.throws(()=>play(g,support),/printed limit/);
  g.combatId++;
  play(g,support);
  assert.equal(p.zones.noncombat.at(-1).id,setup);
  assert.equal(g.combatActor,1);
  g.combatActor=0;
  assert.throws(()=>use(g,drill),/Already used/);
});

test("Trunks' Guardian Drill resolves the chosen Setup's placement power during Expanded Combat",()=>{
  const g=combat(game('expanded')),p=g.players[0],drill=card(guardian),bean=card('saiyan-043-senzu-bean');
  p.zones.drills=[drill];p.zones.hand=[bean];p.stages=0;
  use(g,drill);choose(g,bean.uid);
  assert.equal(p.stages,p.personalities[0].maxStages);
  assert.equal(p.zones.removed.at(-1),bean);
  assert.equal(g.combatActor,1);
});

test("Trunks' Guardian Drill and Caught Off Guard Drill are Heroes only and Guardian requires a valid target",()=>{
  const g=game(),p=g.players[0];
  p.alignment='Villain';
  p.zones.hand=[card(guardian),card(guard)];
  for(const c of p.zones.hand)assert.throws(()=>play(g,c),/Heroes only/);
  p.alignment='Hero';play(g,p.zones.hand[0]);
  p.zones.hand=[card(punch),card(ball)];combat(g);
  assert.throws(()=>use(g,p.zones.drills[0]),/No eligible Setup or Drill/);
});

test('Speaking with the King Drill privately offers the top three, banishes even Dragon Balls, and works once per turn',()=>{
  const g=combat(game()),p=g.players[0],drill=card(king);
  p.zones.drills=[drill];p.zones.hand=[];
  const top=[card(ball),card(punch),card(setup)];
  const next=p.zones.deck[0];
  p.zones.deck.unshift(...top);
  use(g,drill);
  assert.deepEqual(view(g,0).pendingPower.options.map(x=>x.value),top.map(c=>c.uid));
  assert.equal(view(g,1).pendingPower.options,undefined);
  assert.throws(()=>choose(g,next.uid));
  choose(g,top[1].uid);
  assert.equal(p.zones.deck[0],next);
  assert.deepEqual(p.zones.hand.map(c=>c.id),[punch]);
  assert.deepEqual(p.zones.removed.map(c=>c.id),[ball,setup]);
  assert.equal(g.combatActor,1);
  g.combatActor=0;g.combatId++;
  assert.throws(()=>use(g,drill),/Already used this turn/);
  g.turnNumber++;use(g,drill);
  assert.equal(g.pendingPower.options.length,3);
});

test('Champion Drill pays a chosen discard before drawing two, once per Combat',()=>{
  const g=combat(game()),p=g.players[0],drill=card(champion);
  const [first,second]=p.zones.deck,keep=card(punch),cost=card(setup);
  p.zones.drills=[drill];p.zones.hand=[];
  assert.throws(()=>use(g,drill),/Not enough cards in hand/);
  p.zones.hand=[keep,cost];use(g,drill);
  assert.equal(p.zones.deck[0],first);
  choose(g,g.pendingPower.options[1].value);
  assert.ok(!g.pendingPower);
  assert.equal(p.zones.discard.at(-1),cost);
  assert.deepEqual(p.zones.hand,[keep,first,second]);
  assert.equal(g.combatActor,1);
  g.combatActor=0;
  assert.throws(()=>use(g,drill),/Already used this combat/);
});

test('Red Kaio-Ken Drill ignores style conflicts in either order without allowing duplicates or other cross-style Drills',()=>{
  for(const order of [[kaioKen,orange],[orange,kaioKen]]){
    const g=game(),p=g.players[0];
    p.tokui='Orange';
    p.zones.hand=[...order,kaioKen,red].map(card);
    play(g,p.zones.hand[0]);play(g,p.zones.hand[0]);
    assert.deepEqual(p.zones.drills.map(c=>c.id),order);
    for(const c of p.zones.hand)assert.throws(()=>play(g,c),/copies|Style/);
  }
});

test('Red Kaio-Ken Drill applies attack damage and own-turn banish unless named by Caught Off Guard Drill',()=>{
  const g=combat(game()),[p,q]=g.players,drill=card(kaioKen),attack=card(punch);
  p.zones.drills=[drill];p.zones.hand=[attack];q.stages=10;
  act(g,0,{type:'attack',from:'hand',uid:attack.uid,previousUse:0});
  const boosted=attackDamage(g,g.pendingAttack);
  q.zones.drills=[{...card(guard),namedCard:drill.name}];
  assert.equal(boosted.stages,attackDamage(g,g.pendingAttack).stages+2);
  delete g.pendingAttack;g.phase='Draw';
  const cards=[red,orange,champion,king].map(card);
  q.zones.discard=[...cards];
  cardPhaseTriggers(g,'Rejuvenation');drainPowers(g);
  assert.equal(q.zones.discard.length,4);
  q.zones.drills=[];g.turn=1;
  cardPhaseTriggers(g,'Rejuvenation');drainPowers(g);
  assert.equal(q.zones.discard.length,4);
  g.turn=0;
  cardPhaseTriggers(g,'Rejuvenation');drainPowers(g);
  assert.deepEqual(q.zones.discard,[cards[3]]);
  assert.deepEqual(q.zones.removed,cards.slice(0,3));
});

test('Deck checks allow Red Kaio-Ken with Orange Tokui-Waza and limit Caught Off Guard to two across both decks',()=>{
  const deck={tokui:'Orange',cards:[card(kaioKen),card(guard)],senseiDeck:[card(guard)]};
  assert.equal(deckAdditionError(card(kaioKen),'cards','Orange',deck),'');
  assert.doesNotThrow(()=>assertDeckEligible(deck));
  assert.match(deckAdditionError(card(guard),'cards','Orange',deck),/limited to 2/);
  deck.cards.push(card(guard));
  assert.throws(()=>assertDeckEligible(deck),/limited to 2/);
});
