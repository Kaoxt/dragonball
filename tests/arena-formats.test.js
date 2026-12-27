import test from 'node:test';
import assert from 'node:assert/strict';
import {act,addPlayer,newGame,view} from '../public/game.js';
import {gtPracticeDeck,playtestDeck} from '../public/practice-deck.js';
import {computerActions} from '../public/arena-computer.js';
import {canAdvanceWithDiscard,cannotWinByAnger} from '../public/table-powers.js';

function match(format) {
  const game=newGame(format);
  for(const i of [0,1]){
    addPlayer(game,'private-'+i,'Player '+i);
    act(game,i,{type:'load',deck:(format==='gt'?gtPracticeDeck:playtestDeck)(!!i)});
  }
  act(game,0,{type:'start'});
  for(const i of [0,1])act(game,i,{type:'ready'});
  return game;
}
const turn=(game,combat)=>act(game,game.turn,{type:'turnAction',expectedVersion:game.version,combat});
const answer=(game,values,seat=game.pendingPower.seat)=>act(game,seat,{type:'powerChoice',id:game.pendingPower.id,values});
const ids=cards=>cards.map(c=>c.uid);

test('the host locks one card pool for all deck zones, using catalog identity',()=>{
  assert.throws(()=>newGame('other'),/format/);
  for(const format of ['z','gt']){
    const game=newGame(format);
    for(const seat of [0,1]){
      addPlayer(game,String(seat),'player');
      const base=(format==='gt'?gtPracticeDeck:playtestDeck)();
      const other=(format==='gt'?playtestDeck:gtPracticeDeck)();
      for(const zone of ['personalities','cards']){
        const deck={...base,[zone]:other[zone].map(c=>({...c,game:format==='z'?'Dragon Ball Z':'Dragon Ball GT'}))};
        assert.throws(()=>act(game,seat,{type:'load',deck}),/eligible/);
      }
      assert.equal(view(game,seat).format,format);
      assert.equal(game.players[seat].loaded,false);
    }
  }
  const mixed=newGame('expanded');
  addPlayer(mixed,'a','Player');
  act(mixed,0,{type:'load',deck:{...playtestDeck(),cards:gtPracticeDeck().cards}});
  assert.equal(mixed.players[0].zones.deck.length,51);
});

function drawInReverse(game,seat){
  const zone=game.players[seat].zones,original=ids(zone.deck);
  const query=view(game,seat).pendingPower;
  assert.equal(query.drawOrder,true);
  assert.equal(query.chooser,seat);
  assert.equal(view(game,1-seat).pendingPower.options,undefined);
  const order=query.options.map(o=>o.value).reverse();
  assert.deepEqual(order,original.slice(0,6).reverse());
  assert.throws(()=>answer(game,order,1-seat));
  assert.throws(()=>answer(game,order.slice(1)));
  assert.throws(()=>answer(game,order.map(()=>order[0])));
  assert.throws(()=>answer(game,[...order.slice(1),original.at(-1)]));
  assert.throws(()=>act(game,seat,{type:'draw',count:3}));
  answer(game,order);
  assert.deepEqual(ids(game.players[seat].zones.hand),order.slice(0,3));
  assert.deepEqual(ids(game.players[seat].zones.deck),[...order.slice(3),...original.slice(6)]);
  assert.throws(()=>act(game,seat,{type:'powerChoice',id:query.id,values:order}));
}

for(const format of ['expanded','gt']){
  test(format+' privately orders the active and defending draws, once each, through a reconnect',()=>{
    const game=match(format),seat=game.turn;
    turn(game);
    const resumed=JSON.parse(JSON.stringify(game));
    drawInReverse(resumed,seat);
    assert.equal(resumed.phase,'Planning');
    turn(resumed);turn(resumed);turn(resumed,true);
    assert.equal(resumed.phase,'Combat');
    assert.throws(()=>act(resumed,seat,{type:'passAttack'}));
    drawInReverse(resumed,1-seat);
    for(const i of [seat,1-seat])act(resumed,i,{type:'passAttack'});
    turn(resumed);
    for(const i of [seat,1-seat]){
      assert.equal(resumed.pendingPower.min,1);
      answer(resumed,[resumed.pendingPower.options[0].value],i);
    }
    assert.equal(resumed.turnNumber,2);
    assert.deepEqual(resumed.players.map(p=>p.zones.hand.length),[2,2]);
    assert.ok(resumed.players.every(p=>p.zones.discard.length===1));
  });
  test(format+' can skip or rejuvenate both players after skipping Combat',()=>{
    for(const recover of [true,false]){
      const g=match(format);
      for(const {zones:z} of g.players)z.discard.push(z.deck.shift());
      const discards=g.players.map(p=>p.zones.discard[0].id);
      g.phase='Declare';turn(g,false);
      assert.equal(g.pendingPower.job.key,'shared-rejuvenation');
      answer(g,[recover?'yes':'no']);
      assert.equal(g.turnNumber,2);
      assert.deepEqual(g.players.map(p=>p.zones.discard.length),recover?[0,0]:[1,1]);
      if(recover)assert.deepEqual(g.players.map(p=>p.zones.deck.at(-1).id),discards);
    }
  });
  test(format+' uses a short deck, orders for the computer, and bans repeat GT advancement',()=>{
    const g=match(format),seat=g.turn,p=g.players[seat];
    p.zones.discard=p.zones.deck.splice(4);
    turn(g);
    assert.equal(g.pendingPower.options.length,4);
    act(g,seat,computerActions(view(g,seat),seat)[0]);
    assert.equal(p.zones.hand.length,3);
    assert.equal(p.zones.deck.length,1);
    p.advancement='discard';
    turn(g);
    assert.ok(canAdvanceWithDiscard(g,seat));
    act(g,seat,{type:'ascend'});
    answer(g,g.pendingPower.options.slice(0,10).map(o=>o.value));
    assert.equal(p.level,2);assert.equal(p.zones.removed.length,10);
    assert.ok(cannotWinByAnger(g,seat));assert.ok(!canAdvanceWithDiscard(g,seat));
  });
}

test('Z draws three directly, keeps one, and gives Allies one stage instead of printed PUR',()=>{
  for(const format of ['z','expanded','gt']){
    const g=match(format),p=g.players[g.turn];
    turn(g);
    if(format==='z')assert.equal(g.pendingPower,undefined);
    else answer(g,g.pendingPower.options.map(o=>o.value));
    assert.equal(p.zones.hand.length,3);
    p.zones.allies.push({id:'test-ally',uid:'ally',pur:3,stages:1,maxStages:10});
    turn(g);turn(g);
    assert.equal(p.zones.allies[0].stages,format==='z'?2:4);
    turn(g,false);
    assert.equal(g.pendingPower.max,format==='z'?2:1);
  }
});

test('Z offers the active player Rejuvenation without recovering the other player’s discard',()=>{
  for(const recover of [true,false]){
    const g=match('z');
    for(const {zones:z} of g.players)z.discard.push(z.deck.shift());
    const current=g.turn;
    g.phase='Declare';turn(g,false);
    assert.doesNotMatch(g.pendingPower.prompt,/opponent/);
    answer(g,[recover?'yes':'no']);
    assert.equal(g.turnNumber,2);
    assert.equal(g.players[current].zones.discard.length,recover?0:1);
    assert.equal(g.players[1-current].zones.discard.length,1);
  }
});

test('all attacker entry effects resolve before the defender’s Mastery, Personality and draw',()=>{
  const g=match('expanded'),seat=g.turn,p=g.players[seat],q=g.players[1-seat];
  const card=id=>({id,uid:crypto.randomUUID(),maxStages:10});
  p.personalities[0]=card('saiyan-185-nappa-lvl-1-ht');
  p.stages=1;
  p.zones.drills.push(card('saiyan-221-vegetas-quickness-drill'));
  q.personalities[0]=card('saiyan-182-krillin-lvl-1-ht');
  for(const player of g.players){
    player.mastery=card('cell-131-red-style-mastery');
    player.zones.discard.push(player.zones.deck.shift());
  }
  g.phase='Declare';turn(g,true);
  assert.equal(g.pendingPower.seat,seat);
  answer(g,['no']);
  assert.equal(g.pendingPower.seat,1-seat);
  assert.equal(g.pendingPower.job.key,'red-cell');
  assert.equal(p.stages,3);
  assert.equal(p.zones.hand.length,1);
  assert.equal(q.zones.hand.length,0);
  for(const player of [0,1])assert.deepEqual(view(g,player).lastTriggers.notices.map(n=>n.source.id),
    [p.personalities[0].id,p.zones.drills[0].id]);
  answer(g,['yes']);
  assert.equal(q.zones.removed.length,1);
  assert.equal(q.zones.hand.length,1);
  assert.equal(g.pendingPower.job.key,'draw-order');
  answer(g,g.pendingPower.options.map(o=>o.value));
  assert.equal(q.zones.hand.length,4);
});

test('Allies can match an opposing Ally but cannot match either current MP, even at a different level',()=>{
  for(const format of ['z','expanded','gt']){
    const g=match(format),seat=g.turn,p=g.players[seat],q=g.players[1-seat];
    g.phase='Planning';
    q.level=2;
    const shared={id:format==='gt'?'shadow-dragon-vi21-saibaimen':'trunks-154-krillin',uid:'shared',maxStages:10};
    q.zones.allies.push({...shared,uid:'other'});
    p.zones.hand.push({...p.personalities[0],uid:'own'},{...q.personalities[0],uid:'opposing'},shared);
    if(format==='z') {
      assert.throws(()=>act(g,seat,{type:'play',uid:'shared'}),/at that level/);
      q.zones.allies[0].id='saiyan-168-krillin';
    }
    assert.deepEqual(view(g,seat).players[seat].availableCards,['hand:shared']);
    assert.throws(()=>act(g,seat,{type:'play',uid:'own'}),/already in play/);
    assert.throws(()=>act(g,seat,{type:'play',uid:'opposing'}),/opponent’s Main Personality/);
    act(g,seat,{type:'play',uid:'shared'});
    assert.deepEqual(ids(g.players[seat].zones.allies),['shared']);
  }
});
