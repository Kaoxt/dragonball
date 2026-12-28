import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';

const source = readFileSync(new URL('../public/arena-shuffle-motion.js',import.meta.url),'utf8').replaceAll('export function','function');
function table({setup=false}={}) {
  const g = newGame(); addPlayer(g,'a','Alice'); addPlayer(g,'b','Bob');
  for (const seat of [0,1]) {
    const deck = practiceDeck(Boolean(seat));
    deck.cards = [{id:'frieza-013-empowerment',qty:5}];
    deck.senseiDeck = [{id:'saiyan-006-red-lunge-punch'}];
    act(g,seat,{type:'load',deck});
  }
  act(g,0,{type:'start'});
  if (!setup) { act(g,0,{type:'ready'}); act(g,1,{type:'ready'}); }
  return g;
}
function harness({reduced=false}={}) {
  let now=0, nextTimer=0;
  const timers=new Map(), events={}, cards=[], animations=[];
  const pile=()=>({cards:[],classList:{values:new Set(),add(c){this.values.add(c);},remove(c){this.values.delete(c);}},append(card){this.cards.push(card);}});
  const piles=[pile(),pile()];
  const document={hidden:false,addEventListener:(name,fn)=>{events[name]=fn;},
    querySelector:selector=>piles[Number(selector.match(/data-owner="([01])"/)[1])],
    createElement(tag){assert.equal(tag,'img');const card={attrs:{},setAttribute(k,v){this.attrs[k]=v;},remove(){this.removed=true;},
      animate(frames,options){const animation={frames,options,cancel(){this.cancelled=true;}};animations.push(animation);return animation;}};cards.push(card);return card;}};
  const context=vm.createContext({document,performance:{now:()=>now},matchMedia:()=>({matches:reduced}),
    setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>timers.delete(id)});
  vm.runInContext(source,context);
  function advance(ms){now+=ms;for(const [id,timer] of [...timers])if(timer.at<=now){timers.delete(id);timer.fn();}}
  return {context,document,piles,cards,animations,timers,events,advance,
    render:(g,seat=0)=>context.animateDeckShuffle(view(g,seat)),
    replaceBoard(){piles[0]=pile();piles[1]=pile();},
    visible:()=>cards.filter(c=>!c.removed)};
}

test('only real shuffle actions publish the same minimal event to both seats',()=>{
  const g=table();assert.equal(view(g,0).lastShuffle,null);
  const before=g.players[0].zones.deck.map(c=>c.id).sort();
  act(g,0,{type:'search'});act(g,0,{type:'shuffle'});
  const event={version:g.version,owners:[0]};
  for(const seat of [0,1]) {
    const state=view(g,seat);assert.deepEqual(state.lastShuffle,event);
    assert.deepEqual(state.players[0].zones.deck,{count:5});assert.equal(state.players[0].searchCards,null);
  }
  assert.deepEqual(g.players[0].zones.deck.map(c=>c.id).sort(),before);
  act(g,0,{type:'chat',text:'Ready'});assert.deepEqual(view(g,1).lastShuffle,event);
  act(g,0,{type:'draw'});assert.equal(view(g,1).lastShuffle,null);
  const deckBeforePlay=structuredClone(g.players[0].zones.deck);
  act(g,0,{type:'play',uid:g.players[0].zones.hand[0].uid});
  assert.ok(view(g,1).lastPlay);assert.equal(view(g,1).lastShuffle,null);
  assert.deepEqual(g.players[0].zones.deck,deckBeforePlay,'playing a card never shuffles the deck');
});

test('setup and Sensei shuffles are announced only when their existing action shuffles',()=>{
  const g=table({setup:true});
  assert.deepEqual(view(g,1).lastShuffle,{version:g.version,owners:[0,1]});
  act(g,0,{type:'senseiSwap',uids:[g.players[0].zones.senseiDeck[0].uid]});
  assert.deepEqual(view(g,1).lastShuffle,{version:g.version,owners:[0]});
  act(g,0,{type:'undo'});assert.equal(view(g,1).lastShuffle,null);
});

test('both clients animate only card backs on the shuffled deck and clean up after the short effect',()=>{
  const g=table(),clients=[harness(),harness()];clients.forEach((h,i)=>h.render(g,i));
  act(g,1,{type:'shuffle'});clients.forEach((h,i)=>h.render(g,i));
  for(const h of clients) {
    assert.equal(h.visible().length,3);assert.equal(h.piles[0].cards.length,0);assert.equal(h.piles[1].cards.length,3);
    for(const card of h.visible()){assert.match(card.src,/dragon-ball-online-card-back/);assert.equal(card.alt,'');assert.equal(card.attrs['aria-hidden'],'true');}
    for(const a of h.animations){assert.equal(a.options.duration,900);assert.ok(a.frames.every(f=>Object.keys(f).every(key=>['transform','offset'].includes(key))));}
    h.render(g);assert.equal(h.cards.length,3,'duplicate state never starts another animation');
    h.advance(900);assert.equal(h.visible().length,0);assert.equal(h.timers.size,0);assert.equal(h.piles[1].classList.values.has('is-shuffling'),false);
  }
});

test('playing, drawing and moving cards never starts a shuffle animation',()=>{
  const g=table(),h=harness();h.render(g);
  act(g,0,{type:'draw'});h.render(g);
  const uid=g.players[0].zones.hand[0].uid;act(g,0,{type:'play',uid});h.render(g);
  act(g,0,{type:'move',from:'noncombat',to:'hand',uid});h.render(g);
  assert.equal(h.cards.length,0);assert.equal(h.timers.size,0);
});

test('chat rerenders continue the current shuffle without restarting or leaking animated cards',()=>{
  const g=table(),h=harness();h.render(g);act(g,0,{type:'shuffle'});h.render(g);
  h.advance(350);h.replaceBoard();act(g,1,{type:'chat',text:'Nice'});h.render(g);
  assert.equal(h.visible().length,3);assert.equal(h.cards.length,6);
  assert.ok(h.animations.slice(0,3).every(a=>a.cancelled));
  assert.ok(h.animations.slice(3).every(a=>a.currentTime===350));
  h.advance(550);assert.equal(h.visible().length,0);assert.equal(h.timers.size,0);
});

test('repeat shuffles replace the prior effect and Undo cancels it without replaying old events',()=>{
  const g=table(),h=harness();h.render(g);act(g,0,{type:'shuffle'});h.render(g);
  h.advance(150);act(g,0,{type:'shuffle'});h.render(g);assert.equal(h.visible().length,3);
  assert.ok(h.animations.slice(0,3).every(a=>a.cancelled));
  act(g,0,{type:'undo'});h.render(g);assert.equal(h.visible().length,0);assert.equal(h.timers.size,0);
  h.advance(2000);h.render(g);assert.equal(h.cards.length,6);
});

test('restored sessions, hidden tabs, reduced motion and fewer than two cards do not animate',()=>{
  const g=table();act(g,0,{type:'shuffle'});const restored=harness();restored.render(g);assert.equal(restored.cards.length,0);
  const h=harness(),reduced=harness({reduced:true});h.render(g);reduced.render(g);
  act(g,0,{type:'shuffle'});h.render(g);reduced.render(g);assert.equal(reduced.cards.length,0);
  h.document.hidden=true;h.events.visibilitychange();assert.equal(h.visible().length,0);
  act(g,0,{type:'shuffle'});h.render(g);assert.equal(h.visible().length,0);
  h.document.hidden=false;h.render(g);assert.equal(h.visible().length,0);
  h.context.resetDeckShuffle();h.render(g);assert.equal(h.visible().length,0);
  g.players[0].zones.deck.length=1;act(g,0,{type:'shuffle'});h.render(g);assert.equal(h.visible().length,0);
});


test('a new practice game shows its actual opening shuffle once even after an alignment change',()=>{
  const g=table({setup:true}), h=harness(), opening=g.lastShuffle;
  act(g,1,{type:'alignment',alignment:'villain'});
  assert.equal(g.lastShuffle,undefined);
  h.context.animateDeckShuffle(view(g,0),null,opening);
  assert.deepEqual(h.piles.map(pile=>pile.cards.length),[3,3]);
  h.advance(900);
  h.render(g);
  assert.equal(h.visible().length,0);
  const restored=harness();
  restored.render(table({setup:true}));
  assert.equal(restored.visible().length,0);
});
