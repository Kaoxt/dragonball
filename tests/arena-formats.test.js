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

import {catalog} from '../public/cards/catalog.js';
import {formatError,validateFormat} from '../public/arena-formats.js';
import {parseDeck} from '../public/game.js';
import {regionalDeck} from './arena-regional-fixture.js';

test('Focused pools and Tuff Enuff exclusions apply to the whole published catalog, including restricted promos',()=>{
  const excluded=catalog.filter(c=>c.set==='Tuff Enuff'||/Tuff Enuff.*only/i.test(c.formatRestriction||'')||
    /Tuff Enuff only/i.test(c.rules||''));
  assert.ok(excluded.length>22);
  for(const c of catalog) {
    const gt=c.game==='Dragon Ball GT';
    assert.ok(formatError(c,gt?'z':'gt'),c.id);
    if(excluded.includes(c)){
      for(const f of ['z','gt','expanded']) assert.match(formatError(c,f),/Tuff Enuff/,c.id);
    }
  }
  const find=id=>catalog.find(c=>c.id===id);
  assert.equal(formatError(find('babidi-100-hercules-close-save'),'z'),'');
  assert.equal(formatError(find('shadow-dragon-191-giru-sensei'),'gt'),'');
  assert.match(formatError(find('shadow-dragon-191-giru-sensei'),'expanded'),/only eligible/);
  assert.match(formatError(find('super-17-op34-super-android-17-s-ki-intensity'),'gt'),/Expanded/);
  assert.match(formatError({id:'invented',game:'Dragon Ball Z'},'expanded'),/Unrecognized/);
});

test('each deck zone respects the host format even with missing or forged metadata',()=>{
  for(const format of ['gt','z','expanded']){
    const legal=parseDeck(format==='gt'?gtPracticeDeck():playtestDeck());
    const wrong=format==='gt'?playtestDeck():gtPracticeDeck();
    for(const zone of ['personalities','mastery','sensei','backer','cards','senseiDeck']){
      const forged={id:format==='expanded'?'tuff-enuff-tf1-black-smackdown':wrong.cards[0].id,game:'Dragon Ball Z',set:'Saiyan Saga'};
      const d={...legal,[zone]:Array.isArray(legal[zone])?[forged]:forged};
      assert.throws(()=>validateFormat(d,format),/eligible|Tuff Enuff/,format+' '+zone);
    }
    const g=newGame(format);addPlayer(g,'a','Host');
    const bad=format==='gt'?gtPracticeDeck():playtestDeck();
    bad.cards[0]={id:'capsule-corp-power-pack-2-ccpp11-tuff-enuff-crush'};
    assert.throws(()=>act(g,0,{type:'load',deck:bad}),/Tuff Enuff/);
    assert.equal(g.players[0].loaded,false);
  }
});

test('Expanded regional list uses 80 Life Deck cards, five starting cards and six separate Sensei cards',()=>{
  const deck=parseDeck(regionalDeck());
  assert.equal(deck.cards.length,80);
  assert.equal(deck.senseiDeck.length,6);
  assert.doesNotThrow(()=>validateFormat(deck,'expanded'));
  for(const f of ['z','gt'])assert.throws(()=>validateFormat(deck,f),/eligible/);
  const extra=playtestDeck().cards[0];
  assert.throws(()=>validateFormat({...deck,cards:deck.cards.concat(extra)},'expanded'),/50–85/);
  assert.throws(()=>validateFormat({...deck,tokui:'Namekian',cards:deck.cards.concat(extra)},'expanded'),/cannot declare/);
  const piccolo = {...deck,tokui:'Namekian',personalities:[161,162,163].map(n=>({id:'saiyan-'+n+'-piccolo'}))};
  assert.doesNotThrow(()=>validateFormat({...piccolo,cards:deck.cards.concat(extra)},'expanded'));
  assert.throws(()=>validateFormat({...piccolo,cards:deck.cards.concat(Array(6).fill(extra))},'expanded'),/50–90/);
  for(const format of ['z','gt','expanded']){
    const d=parseDeck(format==='gt'?gtPracticeDeck():playtestDeck());
    const smallest=50-d.personalities.length-Number(!!d.mastery)-Number(!!d.sensei);
    assert.doesNotThrow(()=>validateFormat({...d,cards:d.cards.slice(0,smallest)},format));
    assert.throws(()=>validateFormat({...d,cards:d.cards.slice(0,smallest-1)},format),/50–85/);
    assert.throws(()=>validateFormat({...d,cards:d.cards.concat(d.cards[0])},format),/limited to 3/);
  }
  const goku=parseDeck(playtestDeck());
  const four=Array(4).fill({id:'majin-buu-p2-gokus-power-strike'});
  assert.doesNotThrow(()=>validateFormat({...goku,cards:goku.cards.concat(four)},'expanded'));
  assert.throws(()=>validateFormat({...goku,cards:goku.cards.concat(four),senseiDeck:[four[0]]},'expanded'),/limited to 4/);
});

test('printed copy limits distinguish card references and exact MP exceptions',()=>{
  const d=parseDeck(playtestDeck());
  function copies(id, mp, qty=2){
    const personalities=mp?[{id:mp},...d.personalities.slice(1)]:d.personalities;
    validateFormat({...d,personalities,cards:d.cards.concat(Array(qty).fill({id}))},'expanded');
  }
  assert.doesNotThrow(()=>copies('gt-league-l4-1-giru-s-surprise',null,3));
  const garlic='trunks-031-garlic-jr-s-kyokaika-technique';
  assert.throws(()=>copies(garlic),/limited to 1/);
  assert.doesNotThrow(()=>copies(garlic,'trunks-176-garlic-jr'));
  const absorption='super-17-147-super-android-17s-absorption';
  assert.throws(()=>copies(absorption,'android-115-android-17'),/limited to 1/);
  assert.doesNotThrow(()=>copies(absorption,'super-17-095-super-android-17'));
  const jr='cell-games-094-cell-jr-1';
  assert.throws(()=>copies(jr),/only be an Ally/);
  assert.doesNotThrow(()=>copies(jr,'cell-188-cell-stage-one',3));
  assert.throws(()=>copies(jr,'cell-188-cell-stage-one',4),/limited to 3/);
  assert.doesNotThrow(()=>copies('saiyan-243-saibaimen',null,3));
  assert.throws(()=>copies('saiyan-243-saibaimen',null,4),/limited to 3/);
  assert.throws(()=>copies('trunks-154-krillin'),/limited to 1/);
});

test('starting slots, Sensei-only cards and alternate Dragon Balls respect deck limits',()=>{
  const d=parseDeck(playtestDeck());
  const add=(...ids)=>validateFormat({...d,cards:d.cards.concat(ids.map(id=>({id})))},'expanded');
  assert.throws(()=>add(d.mastery.id),/starting slot/);
  assert.throws(()=>add('world-games-p4-huh'),/must start in the Sensei Deck/);
  assert.throws(()=>add('cell-039-dende-dragon-ball-1'),/same set/);
  const alt=n=>catalog.find(c=>c.name==='Alternate Namek Dragon Ball '+n).id;
  assert.doesNotThrow(()=>add(alt(2)));
  assert.throws(()=>add(alt(1)),/limited to 1/);
});

test('three Saibaimen at one level can share the field',()=>{
  const g=match('z'),s=g.turn,p=g.players[s];
  g.phase='Planning';
  p.zones.hand=Array.from({length:4},(_,i)=>({id:'saiyan-243-saibaimen',uid:String(i)}));
  for(let i=0;i<3;i++)act(g,s,{type:'play',uid:String(i)});
  assert.equal(p.zones.allies.length,3);
  assert.throws(()=>act(g,s,{type:'play',uid:'3'}),/Three copies/);
});
