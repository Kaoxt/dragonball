import {validateCardUse, finishCardUse, runCardEffectJob, queueCardEffects} from '../public/card-effects.js';
import {finishFirstPlayer} from './arena-setup-fixture.js';
import {attackDamage} from '../public/attack-damage.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  catalog
} from '../public/cards/catalog.js';
import {
  newGame,
  addPlayer,
  act,
  view,
  parseDeck
} from '../public/game.js';
import {
  practiceDeck
} from '../public/practice-deck.js';
import {
  attackPower,
  defensePower
} from '../public/card-play.js';
import {
  tablePowerRegistry
} from '../public/table-power-registry.js';
import {
  beginGamePowers, drainPowers,
  activeMastery,
  tableDamageModifiers,
  controlledPersonality,
  changeAnger
} from '../public/table-powers.js';
const lookup = id => {
  const c = catalog.find(c => c.id === id);
  assert.ok(c, id);
  return c;
};
const card = id => ({
  ...lookup(id),
  uid: crypto.randomUUID(),
  maxStages: 10,
  stages: 3,
  faceDown: false
});
const red = 'saiyan-006-red-lunge-punch',
  blue = 'cell-001-blue-sliding-dodge',
  black = 'cell-games-003-black-preparation',
  energy = 'frieza-005-red-energy-disk';
const styleCard = (style, type) => card(catalog.find(c => c.style === style && (!type || c.type === type) && !
  c.banned).id);
const named = () => card(catalog.find(c => c.type === 'Physical Combat' && /^Goku's/.test(c.name)).id);
const drill = style => styleCard(style, 'Drill');

function game() {
  const g = newGame();
  addPlayer(g, 'secret-a', 'Alice');
  addPlayer(g, 'secret-b', 'Bob');
  for (let i = 0; i < 2; i++) act(g, i, {
    type: 'load',
    deck: practiceDeck(false)
  });
  act(g, 0, {
    type: 'start'
  });
  act(g, 0, {
    type: 'ready'
  });
  act(g, 1, {
    type: 'ready'
  });finishFirstPlayer(g);
  g.phase = 'Combat';
  for (const p of g.players) {
    p.mastery = null;
    p.sensei = null;
    p.stages = 10;
    p.zones.deck = Array.from({
      length: 40
    }, () => card(red));
    p.zones.hand = [];
    p.zones.discard = [];
  }
  return g;
}

function mastery(g, id, seat = 0) {
  return g.players[seat].mastery = card(id);
}

function sensei(g, id, seat = 0) {
  return g.players[seat].sensei = card(id);
}

function use(g, seat = 0, key) {
  const p = g.players[seat],
    zone = key?.startsWith('sensei:') ? 'sensei' : 'mastery',
    c = p[zone];
  act(g, seat, {
    type: 'usePower',
    from: zone,
    uid: c.uid,
    key: key?.replace(/^sensei:/, ''),
    previousUse: c.lastPowerVersion || 0,
    costUid: p.zones.discard.at(-1)?.uid
  });
}

function choose(g, values, seat = g.pendingPower.seat) {
  const id = g.pendingPower.id;
  act(g, seat, {
    type: 'powerChoice',
    id,
    values
  });
  return id;
}
const reply = (g, choice = 'take', extra = {}) => act(g, 1 - g.pendingAttack.owner, {
  type: 'respond',
  choice,
  attackVersion: g.pendingAttack.version,
  ...extra
});

function attack(g, id = red, seat = 0) {
  const c = card(id);
  g.players[seat].zones.hand.push(c);
  act(g, seat, {
    type: 'attack',
    from: 'hand',
    uid: c.uid
  });
  return c;
}
const styledAttack = (style, type, damage) => catalog.find(c => c.style === style && attackPower(c, 'hand')
  ?.type === type && attackPower(c, 'hand').damage === damage).id;

test('all 60 published Mastery/Sensei identities are explicitly audited', () => {
  assert.deepEqual(Object.keys(tablePowerRegistry).sort(), catalog.filter(c => ['Mastery', 'Sensei']
    .includes(c.type)).map(c => c.id).sort());
  assert.equal(Object.keys(tablePowerRegistry).length, 60);
});
test('Grand Kai Sensei prevents two stages before overflow, once per Combat for either defender', () => {
  for (const seat of [0,1]) {
    const g = game(), other = 1-seat;
    const action = () => view(g,seat).players[seat].senseiPower.actions[0];
    sensei(g,'world-games-lv4-grand-kai-sensei',seat);
    g.combatActor = other;
    g.players[seat].stages = 2;
    assert.match(action().reason,/defending/);
    attack(g,'cell-054-saiyan-strike',other);
    assert.equal(action().reason,'');
    use(g,seat,'sensei:grand-kai');
    assert.deepEqual([g.lastDamage.stages,g.lastDamage.life],[2,1]);
    assert.ok(!g.pendingAttack);
    g.combatActor = other;
    attack(g,'cell-054-saiyan-strike',other);
    assert.match(action().reason,/Already used/);
    assert.throws(() => use(g,seat,'sensei:grand-kai'),/Already used/);
    reply(g);
    assert.equal(g.lastDamage.life,5);
    g.combatId = (g.combatId ?? g.turnNumber)+1;
    g.combatActor = other;
    attack(g,black,other);
    assert.match(action().reason,/Focused/);
    assert.throws(() => use(g,seat,'sensei:grand-kai'),/Focused/);
    reply(g);
    g.combatActor = other;
    attack(g,'cell-054-saiyan-strike',other);
    assert.equal(action().reason,'');
    use(g,seat,'sensei:grand-kai');
    assert.equal(g.lastDamage.life,3);
  }
});
test('King Kai Sensei reduces opposing discards and banishments before either player chooses targets', () => {
  for (const seat of [0,1]) {
    const g = game(), other = 1-seat, zones = g.players[seat].zones;
    sensei(g,'lost-episodes-127-king-kai-sensei',seat);
    assert.equal(view(g,seat).players[seat].senseiPower.actions.length,0);
    zones.discard = Array.from({length:12}, () => card(red));
    g.combatActor = other;
    sensei(g,'shadow-dragon-175-black-smoke-dragon-sensei',other);
    use(g,other,'sensei:black-smoke-dragon');
    assert.equal(g.pendingPower.max,8);
    choose(g,g.pendingPower.options.slice(0,8).map(o => o.value));
    assert.equal(zones.discard.length,4);
    assert.equal(zones.removed.length,8);
  }
});
test('King Kai Sensei protects only the top of the Life Deck from opposing non-damage effects', () => {
  const g = game(), zones = g.players[1].zones;
  sensei(g,'lost-episodes-127-king-kai-sensei',1);
  const move = (owner,op) => runCardEffectJob(g,{owner,source:card(red),context:{},done:{},
    ops:[{op:'move',target:'opponent',from:'deck',edge:'top',to:'discard',amount:4,...op}]});
  move(0,{});
  assert.equal(zones.deck.length,38);
  move(0,{amount:1,to:'removed'});
  assert.equal(zones.deck.length,37);
  move(0,{edge:'bottom'});
  assert.equal(zones.deck.length,33);
  move(1,{target:'self',cost:true});
  assert.equal(zones.deck.length,29);
  g.players[0].zones.dragonballs.push(card('kid-buu-093-alternate-namek-dragon-ball-6'));
  move(0,{});
  assert.equal(zones.deck.length,25);
});
test('King Kai Sensei reduces World Games Red to one discard and leaves damage unchanged', () => {
  const g = game(), block = card(blue);
  mastery(g,'world-games-147-red-style-mastery');
  sensei(g,'lost-episodes-127-king-kai-sensei',1);
  g.players[1].zones.hand = [block];
  attack(g,energy);
  reply(g,'card',{from:'hand',uid:block.uid});
  assert.equal(g.players[1].zones.deck.length,39);
  const hit = game(), control = game();
  sensei(hit,'lost-episodes-127-king-kai-sensei',1);
  for (const state of [hit,control]) {
    attack(state,energy);
    reply(state);
  }
  assert.ok(control.players[1].zones.deck.length < 40);
  assert.equal(hit.players[1].zones.deck.length,control.players[1].zones.deck.length);
});
test('constant-only and blank cards have no fake activation', () => {
  const g = game();
  mastery(g, 'world-games-147-red-style-mastery');
  sensei(g, 'majin-buu-138-elder-kai-sensei');
  assert.equal(view(g, 0).players[0].masteryPower.actions.length, 0);
  assert.equal(view(g, 0).players[0].senseiPower.actions.length, 0);
  assert.match(view(g, 0).players[0].senseiPower.note, /no printed power/);
  assert.throws(() => use(g), /no activated power/);
});
test('Trunks Red anger advances at the opposing Blue threshold and Undo restores the cost', () => {
  for (const b of [false, true]) {
    const g = game();
    mastery(g, 'trunks-144-red-style-mastery');
    if (b) mastery(g, 'trunks-149-blue-style-mastery', 1);
    const p = g.players[0];
    p.anger = b ? 5 : 4;
    p.stages = 1;
    p.zones.discard = [card(red)];
    const before = structuredClone(p);
    use(g);
    assert.equal(p.level, 2);
    assert.equal(p.anger, 0);
    assert.equal(p.stages, 10);
    assert.equal(p.zones.removed.length, 1);
    act(g, 0, {
      type: 'undo'
    });
    assert.deepEqual(g.players[0], before);
  }
});
test('Trunks Namekian draws the bottom discard and fills stages only for Namekian cards', () => {
  for (const s of ['Namekian', 'Red']) {
    const g = game();
    mastery(g, 'trunks-147-namekian-style-mastery');
    const p = g.players[0];
    p.stages = 2;
    const c = styleCard(s);
    p.zones.discard = [c, card(red)];
    use(g);
    assert.equal(p.zones.hand[0].id, c.id);
    assert.equal(p.stages, s === 'Namekian' ? 10 : 2);
    assert.throws(() => use(g), /Already used/);
  }
});
test('Trunks Saiyan reveal stays private until chosen and survives a saved game', () => {
  let g = game();
  mastery(g, 'trunks-148-saiyan-style-mastery');
  g.players[0].zones.deck[0] = styleCard('Saiyan');
  g.players[1].zones.allies = [card('trunks-154-krillin')];
  use(g);
  const drawn = g.players[0].zones.hand[0];
  assert.ok(!JSON.stringify(view(g, 1)).includes(drawn.uid));
  assert.ok(!JSON.stringify(view(g, 1)).includes(drawn.id));
  assert.throws(() => choose(g, ['yes'], 1), /no longer yours/);
  g = JSON.parse(JSON.stringify(g));
  choose(g, ['yes']);
  assert.equal(g.players[1].stages, 6);
  assert.equal(g.players[1].zones.allies[0].stages, 3);
  assert.equal(view(g, 1).lastTableEffect.revealed.id, drawn.id);
});
test('Cell Saiyan entry resolves before normal defender drawing', () => {
  const g = game();
  mastery(g, 'cell-130-saiyan-style-mastery', 1);
  g.players[1].zones.deck[0] = styleCard('Saiyan');
  g.phase = 'Declare';
  act(g, 0, {
    type: 'phase',
    combat: true
  });
  assert.throws(() => act(g, 1, {
    type: 'draw',
    count: 3
  }), /Finish the current/);
  choose(g, ['yes']);
  assert.equal(g.players[1].zones.hand.length, 2);
  assert.equal(g.players[1].zones.discard.length, 1);
});
test('Cell Namekian shuffles and draws only for the Namekian discard', () => {
  for (const s of ['Namekian', 'Red']) {
    const g = game();
    mastery(g, 'cell-141-namekian-style-mastery');
    g.players[0].zones.discard = [styleCard(s)];
    use(g);
    assert.equal(g.players[0].zones.discard.length, 0);
    assert.equal(g.players[0].zones.hand.length, s === 'Namekian' ? 1 : 0);
    assert.equal(g.lastShuffle.version, g.version);
  }
});
test('Cell Red bonus expires after Combat', () => {
  const g = game();
  mastery(g, 'cell-131-red-style-mastery');
  g.players[0].zones.discard = [card(red)];
  use(g);
  const a = {
    owner: 0,
    cardId: red,
    type: 'physical',
    damage: '4 stages'
  };
  assert.equal(tableDamageModifiers(g, a).stages, 3);
  g.turnNumber++;
  assert.equal(tableDamageModifiers(g, a).stages, 0);
});
test('Cell Black non-Black cost asks the opponent without exposing their hand', () => {
  const g = game();
  mastery(g, 'cell-129-black-style-mastery');
  const cost = card(red),
    hidden = card(blue);
  g.players[0].zones.hand = [cost];
  g.players[1].zones.hand = [hidden, card(red)];
  use(g);
  choose(g, [cost.uid]);
  assert.equal(g.pendingPower.seat, 1);
  assert.ok(!JSON.stringify(view(g, 0)).includes(hidden.uid));
  choose(g, [hidden.uid]);
  assert.equal(g.players[0].zones.discard.length, 1);
  assert.equal(g.players[1].zones.hand.length, 1);
});
test('Cell Black Black cost discards a random opposing card automatically', () => {
  const g = game();
  mastery(g, 'cell-129-black-style-mastery');
  const cost = card(black);
  g.players[0].zones.hand = [cost];
  g.players[1].zones.hand = [card(red), card(blue)];
  use(g);
  choose(g, [cost.uid]);
  assert.equal(g.pendingPower, undefined);
  assert.equal(g.players[0].zones.discard.length, 1);
  assert.equal(g.players[1].zones.hand.length, 1);
});
test('Cell Blue pays its cost, lowers anger, stops damage and rejects a replay', () => {
  const g = game();
  mastery(g, 'cell-126-blue-style-mastery', 1);
  g.players[0].anger = 3;
  const cost = card(blue);
  g.players[1].zones.hand = [cost];
  attack(g);
  use(g, 1);
  const id = choose(g, [cost.uid]);
  assert.equal(g.players[0].anger, 2); // Red Lunge's +1 resolves before Cell Blue's -2.
  assert.equal(g.lastDamage.life + g.lastDamage.stages, 0);
  assert.throws(() => act(g, 1, {
    type: 'powerChoice',
    id,
    values: [cost.uid]
  }));
});
test('focused attacks bypass Cell Blue stopping while retaining its secondary effect', () => {
  const g = game();
  mastery(g, 'cell-126-blue-style-mastery', 1);
  g.players[0].anger = 2;
  const cost = card(blue);
  g.players[1].zones.hand = [cost];
  attack(g, black);
  use(g, 1);
  choose(g, [cost.uid]);
  assert.equal(g.players[0].anger, 1); // The focused attack's HIT power raises anger again.
  assert.ok(g.lastDamage.life + g.lastDamage.stages > 0);
});
test('Blue Summoning requires two distinct Blue costs atomically', () => {
  const g = game();
  mastery(g, 'baby-196-blue-summoning-mastery', 1);
  const a = card(blue),
    b = card(blue);
  g.players[1].zones.hand = [a, b];
  attack(g);
  use(g, 1);
  const before = JSON.stringify(g);
  assert.throws(() => choose(g, [a.uid, a.uid]));
  assert.equal(JSON.stringify(g), before);
  choose(g, [a.uid, b.uid]);
  assert.equal(g.players[1].zones.discard.length, 2);
  assert.equal(g.lastDamage.life, 0);
});
test('Buu Blue banishes selected Blue discards to prevent two life cards each', () => {
  const g = game();
  mastery(g, 'majin-buu-128-blue-style-mastery', 1);
  const a = card(blue),
    b = card(blue);
  g.players[1].zones.discard = [a, b];
  attack(g, energy);
  use(g, 1);
  choose(g, [a.uid, b.uid]);
  assert.equal(g.lastDamage.life, 2);
  assert.equal(g.players[1].zones.removed.length, 2);
});
test('East Kai is usable in either Planning Step once per game, including Undo', () => {
  const g = game();
  sensei(g, 'world-games-125-east-kai-sensei', 1);
  g.phase = 'Planning';
  g.players[1].stages = 0;
  use(g, 1, 'sensei:east-kai');
  assert.equal(g.players[1].stages, 10);
  assert.throws(() => use(g, 1, 'sensei:east-kai'), /Already used/);
  act(g, 1, {
    type: 'undo'
  });
  assert.equal(g.players[1].stages, 0);
  use(g, 1, 'sensei:east-kai');
});
test('North Kai suppresses all Mastery effects for the turn and only twice per game', () => {
  const g = game();
  sensei(g, 'world-games-140-north-kai-sensei');
  mastery(g, 'trunks-145-black-style-mastery', 1);
  g.phase = 'Planning';
  use(g, 0, 'sensei:north-kai');
  for (const seat of [0, 1]) {
    const {players, version} = view(g, seat);
    assert.equal(players[0].sensei.lastPowerVersion, version);
    assert.match(players[1].masteryDisabled, /rest of this turn/);
    assert.equal(players[0].masteryDisabled, '');
  }
  assert.equal(activeMastery(g, 1), '');
  assert.throws(() => validateCardUse(g, 1, g.players[1].mastery, 'mastery'), /disabled/);
  assert.equal(tableDamageModifiers(g, {
    owner: 1,
    cardId: black,
    type: 'physical'
  }).life, 0);
  g.turnNumber++;
  assert.equal(activeMastery(g, 1), 'trunks-145-black-style-mastery');
  assert.equal(view(g, 1).players[1].masteryDisabled, '');
  use(g, 0, 'sensei:north-kai');
  assert.throws(() => use(g, 0, 'sensei:north-kai'), /twice/);
});
test('Supreme Kai Sensei shuffles up to five styled discards on its owner’s Planning Step once per game', () => {
  for (const seat of [0, 1]) {
    const g = game(), p = g.players[seat], other = 1 - seat;
    const power = () => use(g, seat, 'sensei:supreme-kai');
    sensei(g, 'kraft-k3-supreme-kai-sensei', seat);
    const styled = [red, black, blue, energy, red, blue].map(card);
    const free = styleCard('Freestyle', 'Physical Combat');
    p.zones.discard = [...styled, free];
    const initial = p.zones.deck.length;
    const opponent = g.players[other].zones.deck.map(c => c.uid);
    assert.throws(power, /Planning Step/);
    g.phase = 'Planning';
    g.turn = other;
    assert.throws(power, /Planning Step/);
    g.turn = seat;
    power();
    assert.deepEqual(g.pendingPower.options.map(o => o.value).sort(), styled.map(c => c.uid).sort());
    assert.equal(g.pendingPower.min, 0);
    assert.equal(g.pendingPower.max, 5);
    const chosen = styled.slice(0, seat ? 2 : 5).map(c => c.uid);
    const expected = [...p.zones.deck, ...styled.slice(0, chosen.length)].map(c => c.id).sort();
    choose(g, chosen, seat);
    assert.equal(p.zones.deck.length, initial + chosen.length);
    assert.deepEqual(p.zones.deck.map(c => c.id).sort(), expected);
    assert.ok(p.zones.deck.every(c => !chosen.includes(c.uid)));
    assert.deepEqual(p.zones.discard.map(c => c.uid), [...styled.slice(chosen.length), free].map(c => c.uid));
    assert.deepEqual(g.players[other].zones.deck.map(c => c.uid), opponent);
    assert.equal(g.lastShuffle.version, g.version);
    g.turnNumber += 2;
    assert.throws(power, /Already used/);
  }
});
test('South Kai privately searches for a Level 1 Ally, then plays it at three stages', () => {
  const g = game();
  sensei(g, 'world-games-149-south-kai-sensei');
  g.phase = 'Planning';
  const c = card('trunks-154-krillin');
  g.players[0].zones.deck.push(c);
  use(g, 0, 'sensei:south-kai');
  assert.ok(!JSON.stringify(view(g, 1)).includes(c.uid));
  choose(g, [c.uid]);
  assert.equal(g.players[0].zones.allies[0].stages, 3);
  assert.equal(g.lastShuffle.version, g.version);
});
test('West Kai discards up to two opposing Drills and spends its Attack Phase', () => {
  const g = game();
  sensei(g, 'world-games-156-west-kai-sensei', 1);
  g.combatActor = 1;
  g.players[0].zones.drills = [drill('Red'), drill('Orange'), drill('Blue')];
  use(g, 1, 'sensei:west-kai');
  choose(g, g.players[0].zones.drills.slice(0, 2).map(c => c.uid));
  assert.equal(g.players[0].zones.drills.length, 1);
  assert.equal(g.combatActor, 0);
});
test('Buu Black accepts only Black costs and offers either Main Personality', () => {
  const g = game();
  mastery(g, 'majin-buu-126-black-style-mastery');
  const c = card(black);
  g.players[0].zones.hand = [c, card(red)];
  g.players[1].stages = 1;
  use(g);
  assert.deepEqual(g.pendingPower.options.map(x => x.value), [c.uid]);
  choose(g, [c.uid]);
  choose(g, ['1']);
  assert.equal(g.players[0].anger, 1);
  assert.equal(g.players[1].stages, 7);
});
test('Buu Black lets a non-Drill Black generic block stop a focused attack', () => {
  const g = game();
  mastery(g, 'majin-buu-126-black-style-mastery', 1);
  const c = catalog.find(c => c.style === 'Black' && c.type !== 'Drill' && defensePower(c, 'hand', {
      type: 'physical',
      focused: false
    })?.outcome === 'blocked' && defensePower(c, 'hand', {
      type: 'physical',
      focused: true
    })?.outcome === 'effect'),
    block = card(c.id);
  g.players[1].zones.hand = [block];
  attack(g, black);
  reply(g, 'card', {
    from: 'hand',
    uid: block.uid
  });
  assert.equal(g.lastDamage.life + g.lastDamage.stages, 0);
});
test('Buu Orange trades its Drill for two different legal Drills and rejuvenates', () => {
  const g = game();
  mastery(g, 'majin-buu-142-orange-style-mastery');
  const cost = drill('Orange'),
    a = drill('Orange'),
    b = card(catalog.find(c => c.type === 'Drill' && c.style === 'Orange' && c.id !== a.id).id);
  g.players[0].zones.drills = [cost];
  g.players[0].zones.deck.push(a, b);
  use(g, 0, 'orange-buu');
  choose(g, [cost.uid]);
  choose(g, [a.uid, b.uid]);
  assert.equal(g.players[0].zones.drills.length, 2);
  g.phase = 'Rejuvenation';
  use(g, 0, 'orange-rejuvenate');
  assert.equal(g.players[0].zones.deck.at(-1).id, cost.id);
});
test('Buu Freestyle protects Drills and reveals only the Named search result', () => {
  const g = game();
  mastery(g, 'majin-buu-131-freestyle-mastery');
  const d = drill('Red'),
    a = named(),
    b = named();
  g.players[0].zones.drills = [d];
  assert.throws(() => act(g, 0, {
    type: 'move',
    from: 'drills',
    to: 'discard',
    uid: d.uid
  }), /protected/);
  g.players[0].zones.hand = [a];
  g.players[0].zones.deck.push(b);
  use(g);
  choose(g, [a.uid]);
  assert.ok(!JSON.stringify(view(g, 1)).includes(b.uid));
  choose(g, [b.uid]);
  assert.equal(g.players[0].zones.hand[0].id, b.id);
  assert.equal(view(g, 1).lastTableEffect.revealed.id, b.id);
});
test('World Games Freestyle names publicly but only the opponent sees the searched copies', () => {
  const g = game();
  mastery(g, 'world-games-126-freestyle-mastery');
  g.players[0].zones.discard = [named()];
  const c = card(blue);
  g.players[1].zones.deck.push(c);
  use(g);
  choose(g, [c.name]);
  assert.equal(g.pendingPower.seat, 1);
  assert.ok(!JSON.stringify(view(g, 0)).includes(c.uid));
  choose(g, [c.uid]);
  assert.equal(g.players[1].zones.discard.at(-1).id, c.id);
});
test('World Games Namekian draws from the bottom and optionally reveals for another draw', () => {
  const g = game();
  mastery(g, 'world-games-139-namekian-style-mastery');
  const c = styleCard('Namekian');
  g.players[0].zones.deck.push(c);
  use(g);
  assert.equal(g.players[0].zones.hand[0].id, c.id);
  choose(g, ['yes']);
  assert.equal(g.players[0].zones.hand.length, 2);
});
test('World Games Saiyan prevention applies only to the first incoming attack', () => {
  const g = game();
  mastery(g, 'world-games-148-saiyan-style-mastery', 1);
  g.players[1].zones.deck[0] = styleCard('Saiyan');
  use(g, 1);
  choose(g, ['yes']);
  attack(g, energy);
  assert.equal(view(g, 1).pendingAttack.damageEstimate.life, 2);
  reply(g);
  g.players[0].stages = 10;
  attack(g, energy);
  assert.equal(view(g, 1).pendingAttack.damageEstimate.life, 6);
});
test('Trunks Black and GT damage bonuses use current style and public board', () => {
  const g = game(),
    a = {
      owner: 0,
      cardId: black,
      type: 'physical',
      damage: '4 stages'
    };
  mastery(g, 'trunks-145-black-style-mastery');
  assert.equal(tableDamageModifiers(g, a).stages, 2);
  assert.equal(tableDamageModifiers(g, {
    ...a,
    cardId: red
  }).life, 1);
  mastery(g, 'baby-229-red-rush-mastery');
  g.players[0].zones.hand = [card(red), card(blue)];
  assert.equal(tableDamageModifiers(g, {
    ...a,
    cardId: red
  }).stages, 2);
  mastery(g, 'baby-230-red-blazing-mastery');
  g.players[0].zones.dragonballs = [card('trunks-025-namek-dragon-ball-1')];
  assert.equal(tableDamageModifiers(g, {
    ...a,
    cardId: red
  }).life, 1);
});
test('Trunks Orange asks for the non-Orange choice and pays the reduced cost', () => {
  const g = game();
  mastery(g, 'trunks-146-orange-style-mastery');
  attack(g, energy);
  choose(g, ['cost']);
  assert.equal(g.pendingAttack.paidStages, 2);
  assert.equal(g.players[0].stages, 8);
  assert.equal(view(g, 1).pendingAttack.damageEstimate.life, 6);
});
test('World Games Blue anger and Orange stacking trigger only on hits', () => {
  const g = game();
  mastery(g, 'world-games-120-blue-style-mastery');
  attack(g, styledAttack('Blue', 'energy', '4 life cards'));
  reply(g);
  assert.equal(g.players[0].anger, 1);
  const h = game();
  mastery(h, 'world-games-142-orange-style-mastery');
  const id = styledAttack('Orange', 'physical', 'AT stages');
  attack(h, id);
  reply(h);
  assert.equal(tableDamageModifiers(h, {
    owner: 0,
    cardId: id,
    type: 'physical',
    damage: 'AT stages'
  }).stages, 3);
});
test('World Games Red applies declaration anger loss and stopped-attack discards', () => {
  const g = game();
  mastery(g, 'world-games-147-red-style-mastery');
  g.players[1].anger = 2;
  const c = card(blue);
  g.players[1].zones.hand = [c];
  attack(g, energy);
  assert.equal(g.players[1].anger, 0); // Mastery and Red Energy Disk both lower anger.
  reply(g, 'card', {
    from: 'hand',
    uid: c.uid
  });
  assert.equal(g.players[1].zones.deck.length, 38);
});
test('World Games Black HIT choices exclude Freestyle-protected Drills', () => {
  const g = game();
  mastery(g, 'world-games-119-black-style-mastery');
  mastery(g, 'majin-buu-131-freestyle-mastery', 1);
  const a = drill('Red'),
    b = drill('Blue');
  g.players[0].zones.drills = [a];
  g.players[1].zones.drills = [b];
  attack(g);
  reply(g);
  assert.ok(!g.pendingPower.options.some(x => x.value.endsWith(b.uid)));
  choose(g, ['0:' + a.uid]);
  assert.equal(g.players[1].zones.drills.length, 1);
});
test('Buu Red offers focused cost and recycles a non-banishing Red block', () => {
  const g = game();
  mastery(g, 'majin-buu-144-red-style-mastery');
  attack(g);
  choose(g, ['yes']);
  assert.equal(g.pendingAttack.focused, true);
  assert.equal(g.players[0].zones.deck.length, 39);
  reply(g);
  const h = game();
  mastery(h, 'majin-buu-144-red-style-mastery', 1);
  const b = card('frieza-p9-red-blocking-hand');
  h.players[1].zones.hand = [b];
  attack(h);
  reply(h, 'card', {
    from: 'hand',
    uid: b.uid
  });
  assert.equal(h.players[1].zones.deck.at(-1).id, b.id);
});
test('Buu Namekian banishes non-Namekian discards and recovers the bottom two on HIT', () => {
  const g = game();
  mastery(g, 'majin-buu-139-namekian-style-mastery');
  const r = card(red);
  g.players[0].zones.hand = [r];
  act(g, 0, {
    type: 'move',
    from: 'hand',
    to: 'discard',
    uid: r.uid
  });
  assert.equal(g.players[0].zones.removed[0].id, red);
  const a = styleCard('Namekian'),
    b = styleCard('Namekian');
  g.players[0].zones.discard = [a, b];
  g.players[0].stages = 2;
  g.players[0].personalities[0].id='saiyan-161-piccolo';
  attack(g, styledAttack('Namekian', 'physical', 'AT stages'));
  reply(g);
  assert.equal(g.players[0].stages, 9); // Braced Attack's HIT also gains 4 stages.
  assert.deepEqual(g.players[0].zones.deck.slice(-2).map(c => c.id), [a.id, b.id]);
});
test('Buu Saiyan applies declaration and Rejuvenation bonuses', () => {
  const g = game();
  mastery(g, 'majin-buu-146-saiyan-style-mastery');
  g.players[0].stages = 2;
  attack(g, styledAttack('Saiyan', 'physical', 'AT stages'));
  assert.equal(g.players[0].anger, 1);
  assert.equal(g.players[0].stages, 5);
  reply(g);
  g.phase = 'Rejuvenation';
  g.combatDeclared = false;
  g.players[0].zones.discard.push(styleCard('Saiyan'));
  act(g, 0, {
    type: 'rejuvenate'
  });
  assert.equal(g.players[0].anger, 3);
  assert.equal(g.players[0].stages, 9);
});
test('Goku Sensei protects anger against an opposing Mastery', () => {
  const g = game();
  mastery(g, 'world-games-147-red-style-mastery');
  sensei(g, 'kid-buu-102-goku-sensei', 1);
  g.players[1].anger = 3;
  attack(g, energy);
  assert.equal(g.players[1].anger, 3);
});
test('Piccolo Sensei privately swaps chosen Life Deck cards and validates counts', () => {
  const g = game();
  g.status = 'setup';
  g.players.forEach(p => p.ready = false);
  sensei(g, 'kid-buu-125-piccolo-sensei');
  const incoming = card(blue),
    outgoing = g.players[0].zones.deck[7];
  g.players[0].zones.senseiDeck = [incoming];
  const before = JSON.stringify(g);
  assert.throws(() => act(g, 0, {
    type: 'senseiSwap',
    uids: [incoming.uid],
    deckUids: []
  }));
  assert.equal(JSON.stringify(g), before);
  act(g, 0, {
    type: 'senseiSwap',
    uids: [incoming.uid],
    deckUids: [outgoing.uid]
  });
  assert.equal(g.players[0].zones.senseiDeck[0].id, outgoing.id);
  assert.ok(!JSON.stringify(view(g, 1)).includes(outgoing.uid));
});
test('Black Science banishes Black damage and captures at the end of its turn', () => {
  const g = game();
  mastery(g, 'baby-187-black-science-mastery');
  attack(g, styledAttack('Black', 'energy', '6 life cards'));
  reply(g);
  assert.equal(g.players[1].zones.removed.length, 6);
  g.players[1].zones.dragonballs = [card('trunks-025-namek-dragon-ball-1')];
  g.phase = 'Rejuvenation';
  act(g, 0, {
    type: 'phase'
  });
  choose(g, [g.players[1].zones.dragonballs[0].uid]);
  assert.equal(g.players[0].zones.dragonballs.length, 1);
  choose(g,['no']); // Complete the captured Dragon Ball's all-or-none power choice.
  assert.equal(g.turn, 1);
});
test('Black Energetic gives the opponent their discard choice and advances for another Black effect', () => {
  const g = game();
  mastery(g, 'baby-188-black-energetic-mastery');
  const c = card(red);
  g.players[1].zones.hand = [c];
  g.phase = 'Discard';
  act(g, 0, {
    type: 'phase'
  });
  choose(g, [c.uid]);
  assert.equal(g.players[0].level, 1);
  const source = card(black),
    target = card(red);
  g.players[0].zones.combat = [source];
  g.players[1].zones.hand = [target];
  act(g, 1, {
    type: 'move',
    from: 'hand',
    to: 'discard',
    uid: target.uid,
    effectSourceUid: source.uid
  });
  assert.equal(g.players[0].level, 2);
  assert.equal(g.players[0].tablePowers.noMppv, true);
});
test('Blue Destruction trades a Blue Setup for an opposing Setup or Drill', () => {
  const g = game();
  mastery(g, 'baby-197-blue-destruction-mastery');
  const cost = styleCard('Blue', 'Setup'),
    target = drill('Orange');
  g.players[0].zones.noncombat = [cost];
  g.players[1].zones.drills = [target];
  use(g);
  choose(g, [cost.uid]);
  choose(g, [target.uid]);
  assert.equal(g.players[0].zones.noncombat.length, 0);
  assert.equal(g.players[1].zones.drills.length, 0);
});
test('Orange Aura increases PUR and gives an Ally control until the next own Attack Phase', () => {
  const g = game();
  mastery(g, 'baby-220-orange-aura-mastery');
  g.players[0].stages = 0;
  act(g, 0, {
    type: 'powerUp'
  });
  assert.equal(g.players[0].stages, g.players[0].personalities[0].pur + 2);
  const ally = card('trunks-154-krillin');
  g.players[0].zones.allies = [ally];
  g.combatActor = 0;
  use(g);
  choose(g, [ally.uid]);
  assert.equal(controlledPersonality(g, 0).uid, ally.uid);
  attack(g);
  reply(g);
  assert.equal(controlledPersonality(g, 0).uid, ally.uid);
  act(g, 1, {
    type: 'passAttack'
  });
  assert.notEqual(controlledPersonality(g, 0).uid, ally.uid);
});
test('Orange Technique starts with a searched Orange Drill and permits exactly two identical copies', () => {
  const g = game();
  g.status = 'setup';
  g.players.forEach(p => p.ready = false);
  mastery(g, 'baby-221-orange-technique-mastery');
  const d = drill('Orange');
  g.players[0].zones.deck.push(d);
  act(g, 0, {
    type: 'ready'
  });
  act(g, 1, {
    type: 'ready'
  });finishFirstPlayer(g);
  choose(g, [d.uid]);
  const b = card(d.id),
    c = card(d.id);
  g.players[0].zones.hand = [b, c];
  act(g, 0, {
    type: 'play',
    uid: b.uid
  });
  assert.throws(() => act(g, 0, {
    type: 'play',
    uid: c.uid
  }), /allowed copies/);
});
test('Red Rush replaces only one returned card per source effect and prohibits playing Dragon Balls', () => {
  const g = game();
  mastery(g, 'baby-229-red-rush-mastery');
  const cause = styleCard('Red', 'Setup');
  g.players[0].zones.noncombat = [cause];
  const a = card(red),
    b = card(red);
  g.players[0].zones.discard = [a, b];
  act(g, 0, {
    type: 'move',
    from: 'discard',
    to: 'deck',
    bottom: true,
    uid: a.uid,
    effectSourceUid: cause.uid
  });
  choose(g, ['yes']);
  assert.equal(g.players[0].zones.hand[0].id, a.id);
  act(g, 0, {
    type: 'move',
    from: 'discard',
    to: 'deck',
    bottom: true,
    uid: b.uid,
    effectSourceUid: cause.uid
  });
  assert.equal(g.pendingPower, undefined);
  const ball = card('trunks-025-namek-dragon-ball-1');
  g.players[0].zones.hand.push(ball);
  assert.throws(() => act(g, 0, {
    type: 'play',
    uid: ball.uid
  }), /Red Rush/);
});
test('Red Blazing HIT captures a Dragon Ball even at zero damage', () => {
  const g = game();
  mastery(g, 'baby-230-red-blazing-mastery');
  const ball = card('trunks-025-namek-dragon-ball-1');
  g.players[1].zones.dragonballs = [ball];
  g.players[0].stages = 0;
  g.players[1].stages = 10;
  attack(g);
  reply(g);
  assert.equal(g.lastDamage.life + g.lastDamage.stages, 0);
  choose(g, [ball.uid]);
  assert.equal(g.players[0].zones.dragonballs[0].id, ball.id);
});
test('Saiyan Blitz skips the opposing Attack Phase for Saiyan Heritage-only attacks', () => {
  const g = game();
  mastery(g, 'baby-238-saiyan-blitz-mastery');
  g.combatActor = 0;
  const c = catalog.find(c => c.style === 'Saiyan' && /Saiyan Heritage only/.test(c.rules || '') &&
    attackPower(c, 'hand')?.type === 'physical' && /^AT/.test(attackPower(c, 'hand').damage));
  attack(g, c.id);
  reply(g);
  assert.equal(g.combatActor, 0);
  assert.match(g.log.at(-1).text, /skips/);
});
test('Saiyan Supreme starts at level two and returns Saiyan advancement costs to the bottom', () => {
  const g = game();
  g.status = 'setup';
  g.players.forEach(p => p.ready = false);
  mastery(g, 'baby-239-saiyan-supreme-mastery');
  act(g, 0, {
    type: 'ready'
  });
  act(g, 1, {
    type: 'ready'
  });finishFirstPlayer(g);
  assert.equal(g.players[0].level, 2);
  assert.equal(g.turn,1); // Its stronger starting level triggers Double Power.
  g.turn=0; // Exercise its later Power Up Step.
  g.phase = 'Power Up';
  g.players[0].advancement = 'discard';
  g.players[0].zones.discard = [...Array.from({
    length: 6
  }, () => styleCard('Saiyan')), ...Array.from({
    length: 4
  }, () => card(red))];
  act(g, 0, {
    type: 'ascend'
  });
  choose(g, g.players[0].zones.discard.map(c => c.uid));
  assert.equal(g.players[0].level, 3);
  assert.equal(g.players[0].zones.removed.length, 4);
  assert.equal(g.players[0].zones.deck.slice(-6).every(c => lookup(c.id).style === 'Saiyan'), true);
  assert.throws(() => act(g, 0, {
    type: 'ascend'
  }));
});
test('views never mutate pending damage or Mastery state', () => {
  const g = game();
  mastery(g, 'world-games-148-saiyan-style-mastery', 1);
  mastery(g, 'world-games-142-orange-style-mastery');
  attack(g);
  const before = JSON.stringify(g);
  view(g, 0);
  view(g, 1);
  assert.equal(JSON.stringify(g), before);
});
test('unaffordable attacks roll back card movements, usage and events', () => {
  const g = game(),
    c = card(energy);
  g.players[0].zones.hand = [c];
  g.players[0].stages = 0;
  const before = JSON.stringify(g);
  assert.throws(() => act(g, 0, {
    type: 'attack',
    from: 'hand',
    uid: c.uid
  }), /Not enough/);
  assert.equal(JSON.stringify(g), before);
});
test('defensive costs animate publicly without exposing the remaining hand', () => {
  const g = game();
  mastery(g, 'cell-126-blue-style-mastery', 1);
  const a = card(blue),
    hidden = card(red);
  g.players[1].zones.hand = [a, hidden];
  attack(g);
  use(g, 1);
  choose(g, [a.uid]);
  assert.equal(view(g, 0).lastTableEffect.moves[0].id, blue);
  assert.ok(!JSON.stringify(view(g, 0)).includes(hidden.uid));
});
test('survival from a Mastery draw is immediately detected and can be undone', () => {
  const g = game();
  mastery(g, 'trunks-148-saiyan-style-mastery');
  g.players[0].zones.deck = [card(red)];
  use(g);
  assert.equal(g.status, 'finished');
  assert.equal(g.winner, 1);
  act(g, 0, {
    type: 'undo'
  });
  assert.equal(g.status, 'playing');
  assert.equal(g.players[0].zones.deck.length, 1);
});
test('a winning anger power can be undone together with its banishment', () => {
  const g = game();
  mastery(g, 'trunks-144-red-style-mastery');
  const before = g.players[0].personalities.length - 1;
  g.players[0].level = before;
  g.players[0].anger = 4;
  g.players[0].zones.discard = [card(red)];
  use(g);
  assert.equal(g.status, 'finished');
  assert.equal(g.winner, 0);
  act(g, 0, {
    type: 'undo'
  });
  assert.equal(g.status, 'playing');
  assert.equal(g.players[0].level, before);
  assert.equal(g.players[0].zones.discard.length, 1);
});
test('Goku Sensei forbids MPPV and Freestyle protects Drills during level advancement', () => {
  const g = game();
  mastery(g, 'majin-buu-131-freestyle-mastery');
  sensei(g, 'kid-buu-102-goku-sensei');
  g.players[0].level = g.players[0].personalities.length - 1;
  g.players[0].anger = 4;
  g.players[0].zones.drills = [drill('Red')];
  changeAnger(g, {
    owner: 0,
    source: g.players[0].mastery
  }, 0, 1);
  assert.equal(g.players[0].level, g.players[0].personalities.length);
  assert.equal(g.status, 'playing');
  assert.equal(g.players[0].zones.drills.length, 1);
});
test('entry choices block attacks and two alternating passes end Combat', () => {
  const g = game();
  mastery(g, 'trunks-147-namekian-style-mastery');
  g.phase = 'Declare';
  act(g, 0, {
    type: 'phase',
    combat: true
  });
  assert.throws(() => act(g, 1, {
    type: 'phase'
  }));
  choose(g, ['no']);
  act(g, 0, {
    type: 'passAttack'
  });
  assert.equal(g.combatActor, 1);
  assert.throws(() => act(g, 0, {
    type: 'passAttack'
  }));
  act(g, 1, {
    type: 'passAttack'
  });
  assert.equal(g.phase, 'Discard');
});
test('mixed-style Drill searches fail atomically while Freestyle duplicates remain legal', () => {
  const g = game();
  mastery(g, 'majin-buu-142-orange-style-mastery');
  const cost = drill('Orange'),
    a = drill('Red'),
    b = drill('Blue');
  g.players[0].zones.drills = [cost];
  g.players[0].zones.deck.push(a, b);
  use(g, 0, 'orange-buu');
  choose(g, [cost.uid]);
  const before = JSON.stringify(g);
  assert.throws(() => choose(g, [a.uid, b.uid]), /same Style/);
  assert.equal(JSON.stringify(g), before);
  const h = game(),
    f = drill('Freestyle');
  h.players[0].zones.drills = [f];
  const copy = card(f.id);
  h.players[0].zones.hand = [copy];
  act(h, 0, {
    type: 'play',
    uid: copy.uid
  });
  assert.equal(h.players[0].zones.drills.length, 2);
});
test('Saiyan Supreme rejects Kid Buu Vegeta 122 and Sensei capacity is enforced', () => {
  const d = practiceDeck(true);
  d.mastery = lookup('baby-239-saiyan-supreme-mastery');
  d.personalities[1] = lookup('kid-buu-122-vegeta-settled-down');
  assert.throws(() => parseDeck(d), /Kid Buu #122/);
  const e = practiceDeck();
  e.sensei = lookup('majin-buu-138-elder-kai-sensei');
  e.senseiDeck = [{
    ...lookup(red),
    qty: 22
  }];
  assert.throws(() => parseDeck(e), /at most 21/);
});

test('audited printed text remains current',()=>{const audit=JSON.parse(readFileSync(new URL('../docs/arena-table-power-audit.json',import.meta.url),'utf8'));for(const c of audit.cards)assert.equal(lookup(c.id).rules,c.rules,c.id);});

test('an attack breaks the consecutive pass sequence',()=>{const g=game();g.combatActor=0;act(g,0,{type:'passAttack'});attack(g,red,1);reply(g);act(g,0,{type:'passAttack'});assert.equal(g.phase,'Combat');assert.equal(g.combatActor,1);});

test('Orange Aura current PUR feeds variable attack damage and Ally powering up',()=>{
 const g=game();mastery(g,'baby-220-orange-aura-mastery');
 const c=catalog.find(c=>/X is the PUR of the Personality performing this attack/.test(c.rules||''));assert.ok(c);
 const a={owner:0,cardId:c.id,from:'hand',type:'energy',damage:'X life cards'};
 assert.equal(attackDamage(g,a).life,Number(g.players[0].personalities[0].pur)+2);
 const ally=card('trunks-154-krillin');g.players[0].zones.allies=[ally];ally.stages=0;act(g,0,{type:'powerUp'});
 assert.equal(ally.stages,Number(ally.pur)+2);
});
test('Trunks Orange does not give a non-Orange Ally its MP-only bonus',()=>{
 const g=game();mastery(g,'trunks-146-orange-style-mastery');
 assert.equal(tableDamageModifiers(g,{owner:0,cardId:energy,from:'allies',type:'energy'}).life,0);
});

test('legacy saved Red activations keep their once-per-Combat limit',()=>{const g=game();const m=mastery(g,'trunks-144-red-style-mastery');m.usedCombatTurn=g.turnNumber;m.lastPowerVersion=12;g.players[0].zones.discard=[card(red)];assert.throws(()=>use(g),/Already used this Combat/);g.turnNumber++;use(g);assert.equal(g.players[0].anger,2);});

test('the Shadow Dragon Senseis enforce the printed target, alignment and once-per-game limits', () => {
  const g = game(), p = g.players[0], q = g.players[1];
  q.zones.discard = Array.from({length:12}, () => card(red));
  g.combatActor = 0;
  sensei(g,'shadow-dragon-175-black-smoke-dragon-sensei');
  use(g,0,'sensei:black-smoke-dragon');
  choose(g,g.pendingPower.options.slice(0,10).map(o => o.value));
  assert.equal(q.zones.discard.length,2);
  assert.equal(q.zones.removed.length,10);
  g.combatActor = 0;
  assert.throws(() => use(g,0,'sensei:black-smoke-dragon'),/used/i);
  g.phase = 'Planning'; g.turn = 0; p.alignment = 'villain';
  sensei(g,'shadow-dragon-190-eternal-dragon-sensei');
  assert.throws(() => use(g,0,'sensei:eternal-dragon'),/Hero/);
  p.alignment = 'hero'; p.zones.discard = [card('saiyan-170-raditz')];
  use(g,0,'sensei:eternal-dragon');
  choose(g,[g.pendingPower.options[0].value]);
  if (g.pendingPower) choose(g,[]);
  assert.equal(p.zones.allies.length,1);
});

test('the new Mastery damage and Sensei PUR use the active controller and current alignment', async () => {
  const {personalityPur} = await import('../public/table-powers.js');
  const g = game(), p = g.players[0], q = g.players[1];
  const baseline = personalityPur(g,0);
  mastery(g,'shadow-dragon-177-blue-amplified-mastery');
  assert.equal(personalityPur(g,0),baseline+3);
  sensei(g,'shadow-dragon-200-omega-shenron-sensei',1);
  q.alignment='villain';
  assert.equal(personalityPur(g,0),baseline+1);
  q.alignment='hero';
  assert.equal(personalityPur(g,0),baseline+3);
  mastery(g,'shadow-dragon-167-black-concealed-mastery');
  const attack = {owner:0,from:'hand',cardId:'shadow-dragon-151-red-torso-crash',type:'physical',damage:'8 stages'};
  assert.equal(tableDamageModifiers(g,attack).life,3);
  p.masteryDisabledTurn = g.turnNumber;
  assert.equal(tableDamageModifiers(g,attack).life,0);
});

test('Red Mentor Mastery offers only differently titled Red Style cards from its owner’s Sensei Deck at setup', () => {
  const g=game(), p=g.players[0];
  mastery(g,'shadow-dragon-219-red-mentor-mastery');
  const first=card(red), duplicate=card(red), second=card('shadow-dragon-215-red-dragon-booster'), offStyle=card(blue);
  p.zones.senseiDeck=[first,duplicate,second,offStyle];
  beginGamePowers(g);
  assert.deepEqual(g.pendingPower.options.map(option => option.value),[first.uid,duplicate.uid,second.uid]);
  assert.throws(() => choose(g,[first.uid,duplicate.uid]),/different|distinct|title|name/i);
  choose(g,[first.uid,second.uid]);
  assert.deepEqual(p.zones.senseiDeck.map(c => c.id),[duplicate.id,offStyle.id]);
  assert.deepEqual(p.zones.discard.map(c => c.id),[first.id,second.id]);
});

test('Vegeta Sensei permits six discards and retains the choice to pay ten', () => {
  for (const cost of [6,10]) {
    const g=game(), p=g.players[0];
    sensei(g,'shadow-dragon-234-vegeta-sensei');
    g.phase='Power Up'; g.turn=0; p.advancement='discard';
    p.zones.discard=Array.from({length:10},() => card(red));
    act(g,0,{type:'ascend'});
    choose(g,[cost===6?'yes':'no']);
    assert.equal(g.pendingPower.min,cost);
    assert.equal(g.pendingPower.max,cost);
    choose(g,p.zones.discard.slice(0,cost).map(c => c.uid));
    assert.equal(p.level,2);
    assert.equal(p.zones.removed.length,cost);
  }
});

test('Orange Pinpoint returns a Focused Combat card to the bottom and respects banishment', () => {
  const g=game(), p=g.players[0];
  mastery(g,'shadow-dragon-208-orange-pinpoint-mastery');
  const block=catalog.find(c => /^Stops? all (?:physical|energy) attacks\b/im.test(c.rules || ''));
  assert.ok(block);
  const type=/stops? all physical/i.test(block.rules) ? 'physical':'energy';
  assert.equal(defensePower(block,'hand',{type,focused:true,orangePinpoint:true}).outcome,'effect');
  for (const id of [red,'shadow-dragon-241-moment-of-distress']) {
    const c=card(id);p.zones.combat=[c];
    finishCardUse(g,{owner:0,source:{...c,zone:'combat'},context:{pinpoint:true}});
    assert.equal((id===red?p.zones.deck:p.zones.removed).at(-1).id,id);
  }
});

test('Bulma Sensei waits for both swap windows, keeps the search private and enforces the four-title limit', () => {
  for (const seat of [0,1]) {
    const g = game(), other = 1-seat, p = g.players[seat], q = g.players[other];
    g.status = 'setup';
    p.ready = q.ready = false;
    p.personalities[0] = card('lost-episodes-134-pan');
    sensei(g,'lost-episodes-151-bulma-sensei',seat);
    sensei(g,'world-games-125-east-kai-sensei',other);
    const ball = card(catalog.find(c => c.type === 'Dragon Ball').id);
    const star = card('lost-episodes-141-saiyan-catch');
    const incoming = card(blue);
    q.zones.senseiDeck = [incoming];
    q.zones.deck = [card(energy),ball,star,card(red),card(red),card(black),card(energy),card('lost-episodes-125-gust-of-wind')];
    act(g,seat,{type:'ready'});
    assert.ok(!g.pendingPower);
    act(g,other,{type:'senseiSwap',uids:[incoming.uid]});
    act(g,other,{type:'ready'});
    assert.equal(g.pendingPower.seat,seat);
    assert.deepEqual(g.pendingPower.options.map(o => o.value),['yes','no']);
    choose(g,['yes']);
    const options = view(g,seat).pendingPower.options;
    assert.equal(options.length,8);
    assert.ok(options.some(o => o.card.id === blue));
    assert.equal(view(g,other).pendingPower.options,undefined);
    assert.equal(g.pendingPower.max,4);
    for (const id of [ball.id,star.id]) {
      const option = options.find(o => o.card.id === id);
      assert.ok(option.disabled);
      assert.throws(() => choose(g,[option.value]),/eligible/);
    }
    const playable = options.filter(o => !o.disabled);
    assert.throws(() => choose(g,playable.filter(o => o.card.id === red).map(o => o.value)),/different titles/);
    const different = [...new Map(playable.map(o => [o.label,o.value])).values()];
    assert.throws(() => choose(g,different),/number/);
    choose(g,different.slice(0,4));
    assert.equal(g.players[other].zones.discard.length,4);
    assert.equal(g.players[other].zones.deck.length,4);
    assert.ok(!g.pendingPower);
  }
});

test('Bulma Sensei is optional and requires one of the seven printed MP identities', () => {
  for (const id of ['saiyan-087-bulma','saiyan-086-chi-chi','lost-episodes-135-pan','baby-124-bulla',
    'baby-138-mai','android-116-android-18','world-games-198-videl-the-student','trunks-185-trunks']) {
    const g = game(), before = structuredClone(g.players[1].zones.deck);
    g.players[0].personalities[0] = card(id);
    sensei(g,'lost-episodes-151-bulma-sensei');
    beginGamePowers(g);
    if (id !== 'trunks-185-trunks') choose(g,['no']);
    assert.ok(!g.pendingPower,id);
    assert.deepEqual(g.players[1].zones.deck,before);
  }
});

test('Cosmic Anthology Blue requires six anger and gives either attacker the HIT choice', () => {
  for (const seat of [0,1]) {
    for (const direction of ['raise','lower']) {
      const g=game(), other=1-seat, q=g.players[other];
      g.combatActor=seat;
      mastery(g,'cosmic-anthology-ca34-blue-style-mastery',seat);
      q.anger=4;
      changeAnger(g,{owner:other,source:q.personalities[0]},other,1);
      assert.deepEqual([q.level,q.anger],[1,5]);
      attack(g,'world-games-053-blue-quick-blast',seat);
      reply(g);
      assert.equal(g.pendingPower.seat,seat);
      assert.deepEqual(g.pendingPower.options.map(x=>x.value),['raise','lower']);
      choose(g,[direction]);
      assert.deepEqual([q.level,q.anger],direction==='raise'?[2,0]:[1,4]);
    }
    for (const scenario of ['blocked','disabled','other style']) {
      const g=game(), other=1-seat;
      g.combatActor=seat;
      mastery(g,'cosmic-anthology-ca34-blue-style-mastery',seat);
      if (scenario==='disabled') g.players[seat].masteryDisabledTurn=g.turnNumber;
      attack(g,scenario==='other style'?red:'world-games-053-blue-quick-blast',seat);
      if (scenario==='blocked') {
        const stop=card(blue);
        g.players[other].zones.hand.push(stop);
        reply(g,'card',{from:'hand',uid:stop.uid});
      } else reply(g);
      assert.ok(!g.pendingPower);
      if (scenario==='disabled') {
        changeAnger(g,{owner:other,source:g.players[other].personalities[0]},other,5);
        assert.equal(g.players[other].level,2);
      }
    }
  }
});

test('Cosmic Anthology Zarbon pays for the focused MP attack and gains stages and anger only on a hit', () => {
  for (const seat of [0,1]) {
    const g=game(), p=g.players[seat], q=g.players[1-seat];
    g.combatActor=seat;
    const zarbon=card('cosmic-anthology-ca7-zarbon');
    p.personalities[0]=zarbon;
    act(g,seat,{type:'attack',from:'mp',uid:zarbon.uid});
    assert.equal(g.pendingAttack.focused,true);
    assert.equal(p.stages,8);
    reply(g);
    assert.deepEqual([q.zones.deck.length,p.stages,p.anger],[36,10,1]);
  }
});

test('Cosmic Anthology Zarbon draws only from the bottom three and drops a level only at zero', () => {
  for (const stages of [0,1]) {
    const g=game(), p=g.players[0];
    const zarbon=card('cosmic-anthology-ca9-zarbon-fanatical');
    p.personalities[2]=zarbon;
    p.level=3;
    p.stages=stages;
    const pile=[card(blue),card(red),card(blue),card(energy)];
    p.zones.discard=[...pile];
    queueCardEffects(g,0,zarbon,'mp','entry');
    drainPowers(g);
    assert.deepEqual(g.pendingPower.options.map(x=>x.value),pile.slice(0,3).map(c=>'0:discard:'+c.uid));
    choose(g,[g.pendingPower.options[1].value]);
    assert.equal(p.zones.hand[0].uid,pile[1].uid);
    queueCardEffects(g,0,zarbon,'mp','afterDamaged');
    drainPowers(g);
    assert.equal(p.level,stages?3:2);
  }
});

test('Cosmic Anthology Caterpy adds physical stages and A Hero’s Heart Is Strong banishes both discards', () => {
  for (const seat of [0,1]) {
    const g=game(), p=g.players[seat], other=g.players[1-seat];
    const strike = {owner:seat,from:'hand',type:'physical',cardId:red,damage:'2 stages'};
    for (const [i,id] of ['ca13-caterpy','ca14-caterpy-the-grappler','ca15-caterpy-the-tenacious'].entries()) {
      const actor=card('cosmic-anthology-'+id);
      p.personalities[i]=actor;
      p.level=i+1;
      const impact=attackDamage(g,strike);
      assert.ok(impact.notes.includes(actor.name+': +'+(i+1)+(i?' stages':' stage')));
      assert.ok(!attackDamage(g,{...strike,type:'energy',cardId:energy,damage:'4 life cards'}).notes.some(n=>n.startsWith(actor.name)));
    }
    const setup=card('cosmic-anthology-ca35-a-heros-heart-is-strong');
    p.zones.noncombat.push(setup);
    p.zones.discard=[card(red),card(blue)];
    other.zones.discard=[card(energy)];
    queueCardEffects(g,seat,setup,'noncombat','immediate',{cleanup:true});
    drainPowers(g);
    assert.equal(p.zones.discard.length+other.zones.discard.length,0);
    assert.deepEqual(p.zones.removed.map(c=>c.id).sort(),[red,blue,setup.id].sort());
    assert.deepEqual(other.zones.removed.map(c=>c.id),[energy]);
  }
});
