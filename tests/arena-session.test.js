import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, view, parseDeck } from '../public/game.js';
import { practiceDeck } from '../public/practice-deck.js';
import { exportDeck } from '../public/decks/store.js';
import { characterHTML } from '../public/arena-character.js';
import { saveArenaSession, readArenaSession, clearArenaSession, sessionToRestore } from '../public/arena-session.js';

function storage(t) {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous); else delete globalThis.sessionStorage; });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, writable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  } });
  return values;
}
function practice() {
  const game = newGame();
  addPlayer(game, 'practice-a', 'You'); addPlayer(game, 'practice-b', 'Opponent');
  act(game, 0, { type: 'load', deck: practiceDeck() });
  act(game, 1, { type: 'load', deck: practiceDeck(true) });
  act(game, 0, { type: 'start' });
  act(game, 0, { type: 'ready' }); act(game, 1, { type: 'ready' });
  return game;
}
test('avatars travel with each deck through setup, both seats, level changes and refresh', t => {
  storage(t);
  const game = newGame();
  const forms = ['goku-ssj3-z','goku-ssj4-gt'];
  for (const [seat,avatarId] of forms.entries()) {
    const deck = exportDeck({...practiceDeck(),senseiDeck:[],avatarId});
    assert.equal(deck.avatarId, avatarId);
    addPlayer(game, 'secret-'+seat, 'Player '+seat);
    act(game, seat, {type:'load',deck});
  }
  act(game, 0, {type:'start'});
  act(game, 0, {type:'ready'});
  act(game, 1, {type:'ready'});
  act(game, 0, {type:'counter',counter:'level',delta:1});
  assert.equal(saveArenaSession({kind:'practice',seat:0,game}),true);
  const restored = readArenaSession().game;
  for (const seat of [0,1]) {
    const {players} = view(restored,seat);
    assert.deepEqual(players.map(p=>p.avatarId), forms);
    for (const [owner,p] of players.entries()) {
      const noCrop = () => assert.fail('A supported MP must use its avatar');
      assert.ok(characterHTML(p,noCrop).includes(`src="/arena/portraits/${forms[owner]}.webp"`));
      assert.ok(characterHTML(p,noCrop,{hd:true}).includes(`src="/arena/portraits/hd/${forms[owner]}.webp"`));
    }
  }
});
test('stale or untrusted form IDs revert to the MP default, even when reloading a different deck', () => {
  for (const avatarId of ['vegeta','../../bad','https://example.org/fake','" onerror="bad',{},['goku-ssj-z']]) {
    assert.equal(parseDeck({...practiceDeck(),avatarId}).avatarId,null);
  }
  const game = newGame();
  addPlayer(game,'secret','Tester');
  act(game,0,{type:'load',deck:{...practiceDeck(),avatarId:'goku-ssj-z'}});
  assert.equal(game.players[0].avatarId,'goku-ssj-z');
  act(game,0,{type:'load',deck:practiceDeck(true)});
  assert.equal(game.players[0].avatarId,null);
  const kai = {personalities:[1,2,3].map(level=>({id:`cosmic-anthology-ca${level}-supreme-west-kai`}))};
  for (const level of [1,2,3]) {
    const markup = characterHTML({...kai,level},()=>assert.fail('card crop'),{hd:true});
    assert.match(markup,/src="\/arena\/portraits\/hd\/supreme-west-kai\.webp"/);
  }
});
test('practice refresh restores exact deck order, cards, positions, counters, turn, log and Undo', t => {
  storage(t);
  const game = practice();
  act(game, 1, { type: 'draw', count: 3 });
  const uid = game.players[1].zones.hand[0].uid;
  act(game, 1, { type: 'move', from: 'hand', to: 'combat', uid, position: { x: .7, y: .3 } });
  act(game, 1, { type: 'rest', from: 'combat', uid });
  act(game, 1, { type: 'flip', from: 'combat', uid });
  act(game, 0, { type: 'phase' });
  const beforeCounter = structuredClone(game);
  act(game, 1, { type: 'counter', counter: 'stages', delta: 1 });
  assert.equal(saveArenaSession({ kind: 'practice', seat: 1, game }), true);
  const restored = readArenaSession();
  assert.equal(restored.seat, 1); assert.deepEqual(restored.game, game);
  assert.notEqual(restored.game, game);
  assert.deepEqual(view(restored.game, 1), view(game, 1));
  act(restored.game, 1, { type: 'undo' });
  assert.equal(restored.game.players[1].stages, beforeCounter.players[1].stages);
  assert.deepEqual(restored.game.players[1].zones, beforeCounter.players[1].zones);
});
test('multiplayer remembers only its room and an explicit invite wins over saved practice', t => {
  storage(t);
  const room = 'a'.repeat(32), other = 'b'.repeat(32);
  saveArenaSession({ kind: 'room', room });
  assert.deepEqual(readArenaSession(), { kind: 'room', room });
  assert.deepEqual(sessionToRestore('', readArenaSession()), { kind: 'room', room });
  assert.deepEqual(sessionToRestore('#' + other, { kind: 'practice', game: practice(), seat: 0 }), { kind: 'room', room: other });
  clearArenaSession(); assert.equal(readArenaSession(), null);
});
test('practice saved during the former Non-Combat step restores as Planning', t => {
  storage(t);
  const game = practice(); game.phase = 'Non-Combat';
  const players = structuredClone(game.players);
  saveArenaSession({ kind: 'practice', seat: 0, game });
  const restored = readArenaSession();
  assert.equal(restored.game.phase, 'Planning');
  assert.deepEqual(restored.game.players, players);
  act(restored.game, 0, { type: 'phase' });
  assert.equal(restored.game.phase, 'Power Up');
});
test('invalid or unavailable storage never prevents entering the Arena', t => {
  const values = storage(t);
  for (const invalid of ['{', '{"version":2}', JSON.stringify({ version: 1, kind: 'room', room: '../other' }),
    JSON.stringify({ version: 1, kind: 'practice', seat: 0, game: { ruleset: 'score-dbz-v1', players: [] } })]) {
    values.set('score-arena-session-v1', invalid); assert.equal(readArenaSession(), null);
  }
  globalThis.sessionStorage = { getItem() { throw Error('blocked'); }, setItem() { throw Error('full'); }, removeItem() { throw Error('blocked'); } };
  assert.equal(readArenaSession(), null); assert.equal(saveArenaSession({ kind: 'room', room: 'a'.repeat(32) }), false);
  assert.doesNotThrow(clearArenaSession);
});

