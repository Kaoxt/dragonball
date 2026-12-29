import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {act, addPlayer, newGame, view} from '../public/game.js';
import {computerActions} from '../public/arena-computer.js';
import {practiceDeck} from '../public/practice-deck.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';

const even = 'saiyan-006-red-lunge-punch';
const odd = 'frieza-p9-red-blocking-hand';
const focused = 'cell-games-003-black-preparation';
const pure = 'movie-8-broly-the-legendary-super-saiyan-024-pure-defense';
function card(id) {
  const c = catalog.find(c => c.id === id);
  assert.ok(c, id);
  return {id, name:c.name, uid:crypto.randomUUID()};
}
function table(level = 1, attacker = 0) {
  const g = newGame();
  addPlayer(g,'a','Alice');
  addPlayer(g,'b','Bob');
  for (const seat of [0,1]) {
    const deck = practiceDeck();
    // Keep the defender's hidden #P9 distinct from the attacker's own decklist.
    if (seat === attacker) deck.cards = deck.cards.filter(c => c.id !== odd);
    act(g,seat,{type:'load',deck});
  }
  act(g,0,{type:'start'});
  for (const seat of [0,1]) act(g,seat,{type:'ready'});
  finishFirstPlayer(g);
  g.phase = 'Combat';
  g.combatId = 1;
  g.turn = g.combatActor = attacker;
  for (const p of g.players) {
    p.mastery = p.sensei = null;
    p.anger = 0;
    p.stages = 5;
    p.zones.deck = Array.from({length:20}, () => card(even));
  }
  const defender = g.players[1-attacker];
  defender.personalities = [1,2,3].map(i => card(`cosmic-anthology-ca${i}-supreme-west-kai`));
  defender.level = level;
  return g;
}
function attack(g, id = even) {
  const c = card(id);
  g.players[g.turn].zones.hand.push(c);
  act(g,g.turn,{type:'attack',from:'hand',uid:c.uid});
}
function choose(g,...values) {
  act(g,g.pendingPower.seat,{type:'powerChoice',id:g.pendingPower.id,values});
}

test('only the attacker can call parity, before secondary effects or any reveal', () => {
  const g = table();
  g.players[1].zones.deck[0] = card(odd);
  g.players[1].zones.hand.push(card(odd));
  attack(g);
  const q = view(g,0).pendingPower;
  assert.equal(q.sourceName,'Supreme West Kai');
  assert.deepEqual(q.options.map(o => o.value),['even','odd']);
  assert.equal(view(g,1).pendingPower.options,undefined);
  assert.ok(!JSON.stringify(view(g,0)).includes(odd));
  assert.throws(() => act(g,1,{type:'powerChoice',id:q.id,values:['even']}),/yours/);
  assert.throws(() => act(g,1,{type:'respond',choice:'take',attackVersion:g.pendingAttack.version}),/choice/);
  assert.throws(() => choose(g,'other'),/eligible/);
  assert.equal(g.players[0].anger,0);
  assert.equal(g.players[1].zones.deck.length,20);
  const restored = JSON.parse(JSON.stringify(g));
  choose(restored,'even');
  assert.equal(restored.lastDamage.blocked,true);
  assert.equal(restored.players[0].anger,1,'ordinary secondary effects still resolve on a miss');
  assert.equal(restored.players[1].zones.removed[0].id,odd);
  for (const seat of [0,1]) assert.match(view(restored,seat).log.map(l => l.text).join(' '),/called even.*#P9.*odd.*stopped/i);
  assert.equal(restored.combatActor,1);
  for (const seat of [0,1]) assert.throws(() => act(restored,seat,{type:'undo'}),/no action/);
  assert.throws(() => act(restored,0,{type:'powerChoice',id:q.id,values:['odd']}));
  assert.equal(restored.players[1].zones.removed.length,1);
});

test('all three levels stop Focused attacks on a miss and preserve floating prevention and HIT on success', () => {
  for (const level of [1,2,3]) for (const match of [true,false]) {
    const g = table(level,1), [defender,attacker] = g.players;
    defender.zones.deck[0] = card(odd);
    defender.zones.drills.push(card('saiyan-130-orange-tripping-drill'));
    attack(g,focused);
    assert.equal(attacker.stages,3);
    assert.equal(g.pendingPower.seat,1);
    choose(g,match?'odd':'even');
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.pendingAttack,undefined);
    assert.equal(g.lastDamage.blocked,!match);
    assert.equal(g.lastDamage.life,match?3:0);
    assert.equal(attacker.anger,match?1:0);
    assert.equal(defender.zones.deck.length,match?16:19);
    assert.throws(() => act(g,1,{type:'undo'}),/no action/);
  }
});

test('Pure Defense is offered before the call, draws first, and moves secondaries to HIT', () => {
  for (const match of [true,false]) {
    const g = table(), zones = g.players[1].zones;
    zones.hand = [card(pure)];
    zones.deck[1] = card(odd);
    attack(g);
    assert.equal(g.pendingPower.seat,1);
    assert.match(g.pendingPower.prompt,/Pure Defense/);
    assert.ok(!JSON.stringify(view(g,0)).includes(pure));
    choose(g,'yes');
    assert.equal(zones.hand[0].id,even);
    assert.equal(zones.discard[0].id,pure);
    assert.equal(g.pendingPower.seat,0);
    choose(g,match?'odd':'even');
    assert.equal(zones.removed[0].id,odd);
    assert.equal(g.players[0].anger,match?1:0);
  }
});

test('a variable cost is paid before the call, and a later secondary choice cannot replay it', () => {
  const g = table();
  attack(g,'frieza-024-straining-blocking-move');
  assert.match(g.pendingPower.prompt,/cost X/);
  choose(g,'7');
  assert.equal(g.players[0].zones.deck.length,13);
  choose(g,'even');
  assert.equal(g.lastDamage.life,7);
  assert.equal(g.players[0].zones.deck.length,13);

  const next = table();
  next.players[0].tokui = 'Orange';
  attack(next,'android-072-orange-uppercut');
  choose(next,'odd');
  assert.match(next.pendingPower.prompt,/pay 2 stages/);
  choose(next,'no');
  assert.equal(next.lastDamage.blocked,true);
  assert.equal(next.players[1].zones.removed.length,1);
});

test('a computer can call parity for a Final Physical Attack', () => {
  const g = table(2,1), cost = card(even);
  g.players[1].zones.hand.push(cost);
  act(g,1,{type:'finalPhysicalAttack',expectedVersion:g.version,uid:cost.uid});
  const action = computerActions(view(g,1),1)[0];
  assert.equal(action.type,'powerChoice');
  act(g,1,action);
  assert.equal(g.players[0].zones.removed.length,1);
  assert.equal(g.lastDamage.blocked,action.values[0] === 'odd');
  assert.equal(g.pendingAttack,undefined);
});

function enterCombat(level, count) {
  const g = table(level);
  g.players[1].zones.discard = Array.from({length:count}, () => card(odd));
  g.phase = 'Declare';
  act(g,0,{type:'turnAction',expectedVersion:g.version,combat:true});
  return g;
}

test('the entry shuffle accepts up to five different discard cards and level 3 resumes its next choice', () => {
  for (const level of [1,3]) {
    const g = enterCombat(level,7), q = view(g,1).pendingPower;
    assert.equal(q.shuffle,true);
    assert.equal(q.min,0);
    assert.equal(q.max,5);
    assert.match(q.prompt,/up to 5 cards to shuffle/);
    assert.equal(view(g,0).pendingPower.options,undefined);
    const values = q.options.map(o => o.value);
    assert.throws(() => choose(g,...values.slice(0,6)),/different cards/);
    assert.throws(() => choose(g,values[0],values[0]),/different cards/);
    choose(g,...values.slice(0,5));
    assert.deepEqual(g.lastShuffle.owners,[1]);
    const zones = g.players[1].zones;
    assert.equal(zones.discard.length,2);
    if (level===3) {
      assert.equal(g.pendingPower.shuffle,undefined);
      choose(g,'0');
      assert.equal(zones.discard.length,1);
      assert.equal(zones.hand[0].id,odd);
    }
    assert.equal(g.pendingPower,undefined);
  }
});

test('skipping an optional shuffle or having no discards preserves deck order and card identities', () => {
  for (const count of [0,1]) {
    const g = enterCombat(1,count), zones = g.players[1].zones;
    if (count) {
      assert.equal(g.pendingPower.max,1);
      const before = structuredClone(zones.deck);
      choose(g);
      assert.deepEqual(zones.deck,before);
    }
    assert.equal(g.lastShuffle,undefined);
    assert.equal(g.pendingPower,undefined);
    assert.equal(zones.discard.length,count);
  }
});

test('level 3 finishes without a top or bottom choice when every discard was shuffled', () => {
  const g = enterCombat(3,2);
  choose(g,...g.pendingPower.options.map(o => o.value));
  assert.equal(g.players[1].zones.discard.length,0);
  assert.equal(g.pendingPower,undefined);
});
