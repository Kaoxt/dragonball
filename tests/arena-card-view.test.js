import {isLandscapeCard,needsLandscapeRotation} from '../public/cards/card-view.js';
import {renderGatefoldDetail} from '../public/cards/gatefold-detail.js';
import {scouterHTML, scouterPosition} from '../public/arena-scouter.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newGame, addPlayer, act, view, cardImage} from '../public/game.js';
import {attackPower, cardPlayPlan, defensePower, handAttackRestriction, isHandDefense} from '../public/card-play.js';
import {practiceDeck} from '../public/practice-deck.js';
import {needsSenseiChoice} from '../public/arena-sensei-setup.js';

const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const pileRendering = source.slice(source.indexOf('function cardHTML('), source.indexOf('const playZones='));
// Exercise the production selection, click and drag handlers with real game rules.
const handlers = source.slice(source.indexOf('function getSelected()'), source.indexOf("$('room-form').onsubmit"));
const closeHandler = source.slice(source.indexOf("$('card-zoom').addEventListener('close'"), source.lastIndexOf('restoreTable();'));
const labels = {deck:'Life Deck',hand:'Hand',combat:'Combat cards',noncombat:'Setups',drills:'Drills',allies:'Allies',dragonballs:'Dragon Balls',location:'Battleground / Location',discard:'Discard',removed:'Banished',senseiDeck:'Sensei Deck',mp:'Main Personality',mastery:'Mastery',sensei:'Sensei'};
function arena() {
  const game = newGame();
  addPlayer(game, 'a', 'You'); addPlayer(game, 'b', 'Opponent');
  act(game, 0, {type:'load',deck:practiceDeck()}); act(game, 1, {type:'load',deck:practiceDeck(true)});
  act(game, 0, {type:'start'}); act(game, 0, {type:'ready'}); act(game, 1, {type:'ready'});
  act(game, 0, {type:'draw',count:3});
  const events = {}, timers = [];
  const node = () => ({open:false, hidden:false, value:'', innerHTML:'', dataset:{}, style:{},
    handlers:{}, replaceChildren(...children){this.children=children;}, append(...children){(this.children||=[]).push(...children);}, getAttribute(name) {return this[name] ?? null;},
    addEventListener(type, fn) {this.handlers[type] = fn;},
    showModal() {this.open = true;}, close() {this.open = false; this.handlers.close?.();},
    getBoundingClientRect:()=>({left:100,top:100,right:300,bottom:300,width:200,height:200}),
    classList:{toggle(name,value){this[name]=value;},add(){},remove(){}}, setAttribute(){}, removeAttribute(){}, remove(){}, cloneNode:() => node()});
  const ids = ['hand','card-zoom','card-zoom-image','card-zoom-art','card-zoom-placeholder','mp-previous','mp-next','arena-gatefold','inspect','pile-dialog','pile-title','pile-cards','pile-help','destination','arena-play-target','play-target-damage','power-response'];
  const elements = Object.fromEntries(ids.map(id => [id, node()]));
  elements['arena-play-target'].hidden=true;
  elements['pile-dialog'].querySelector = () => elements['pile-help'];
  const document = {createElement:node,addEventListener:(type, handler) => {events[type] = handler;},querySelectorAll:() => [],body:{append(){}},elementFromPoint:() => null};
  const context = vm.createContext({isLandscapeCard,renderGatefoldDetail,selected:null, openPile:null, seat:0, game:view(game,0), labels, scouterHTML, cardImage, cardPlayPlan, attackPower, defensePower, handAttackRestriction, needsSenseiChoice,
    isHandDefense, ResizeObserver: class {observe() {}}, powerChoices:{discardId:()=>null},
    $:id => elements[id], esc:value => String(value ?? '').replaceAll('<','&lt;'), document,
    innerWidth:900, innerHeight:900, setTimeout:fn => timers.push(fn), requestAnimationFrame(){}, window:{scrollBy(){},addEventListener:(type,handler)=>{events['window:'+type]=handler;}},
    send(action) {act(game, context.seat, action);context.game = view(game,context.seat);vm.runInContext('renderInspector()',context);}
  });
  vm.runInContext(pileRendering + '\n' + handlers + '\n' + closeHandler, context);
  const click = (selector, dataset = {}) => {
    const target = {...node(), dataset, closest:query => query === selector ? target : null};
    events.click({target, preventDefault(){}});
  };
  return {game, context, elements, events, timers, node, click,
    refresh() {context.game = view(game,context.seat);vm.runInContext('renderInspector()',context);},
    tap(zone, card, owner = 0) {click('[data-card]', {card:`${owner}:${zone}:${card.uid}`});}
  };
}

test('one tap immediately opens enlarged hand, Sensei, Mastery and current MP cards', () => {
  const a = arena(), p = a.game.players[0];
  for (const [zone, card] of [['hand',p.zones.hand[0]],['sensei',p.sensei],['mastery',p.mastery],['mp',p.personalities[0]]]) {
    a.tap(zone,card);
    assert.equal(a.elements['card-zoom'].open,true);
    assert.equal(a.elements['pile-dialog'].open,false);
    assert.equal(a.elements['card-zoom-image'].alt,card.name);
    assert.ok(a.elements['card-zoom-image'].src);
    assert.doesNotMatch(a.elements.inspect.innerHTML,/Enlarge card|preview-image/);
    assert.equal(a.timers.length,0,'no double-tap waiting period');
    a.elements['card-zoom'].close(); assert.equal(a.context.selected,null);
  }
});

test('Setups keep manual actions and moving a card closes its old selection', () => {
  const a = arena(), card = a.game.players[0].zones.hand[0];
  card.id = 'frieza-013-empowerment';
  a.refresh();
  a.tap('hand',card); assert.match(a.elements.inspect.innerHTML,/id="move-selected"/);
  a.elements.destination.value = 'combat'; a.click('#move-selected');
  assert.ok(a.game.players[0].zones.combat.some(c => c.uid === card.uid));
  assert.equal(a.elements['card-zoom'].open,false); assert.equal(a.context.selected,null);
  a.tap('combat',card); a.click('[data-card-action]',{cardAction:'rest'});
  assert.equal(a.game.players[0].zones.combat[0].rested,true);
  assert.equal(a.elements['card-zoom'].open,true); assert.match(a.elements.inspect.innerHTML,/Mark Unused/);
  a.click('[data-card-action]',{cardAction:'flip'});
  assert.equal(a.game.players[0].zones.combat[0].faceDown,true);
  assert.equal(a.elements['card-zoom-image'].alt,card.name,'owner retains access to own card');
});

test('blocks open like attacks and only offer a response against an eligible attack', () => {
  const a = arena(), [p, q] = a.game.players;
  const block = p.zones.hand[0];
  block.id = 'frieza-p9-red-blocking-hand';
  a.refresh(); a.tap('hand', block);
  assert.equal(a.elements['card-zoom'].classList['table-card-preview'], true);
  assert.equal(a.elements.inspect.hidden, true);
  assert.equal(a.elements.inspect.innerHTML, '');
  a.game.phase = 'Combat';
  a.game.turn = a.game.combatActor = 1;
  const attack = {id:'saiyan-006-red-lunge-punch',uid:'attack',name:'Red Lunge Punch'};
  q.zones.hand = [attack];
  act(a.game,1,{type:'attack',from:'hand',uid:attack.uid});
  a.refresh();
  assert.equal(a.elements['card-zoom'].classList['table-card-preview'], true);
  assert.equal(a.elements.inspect.hidden, false);
  assert.match(a.elements.inspect.innerHTML,/Block with this card/);
  assert.doesNotMatch(a.elements.inspect.innerHTML,/Move Card|Play card|inspect-meta|inspect-name/);
  assert.ok(a.game.pendingAttack,'viewing the card does not submit a defense');
});

test('a Setup in the discard step is read-only even if it normally has Play and Move actions', () => {
  const a = arena(), card = a.game.players[0].zones.hand[0];
  card.id = 'frieza-013-empowerment';
  a.context.powerChoices.discardId = () => 'discard';
  a.refresh(); a.tap('hand',card);
  assert.equal(a.elements['card-zoom'].classList['table-card-preview'], true);
  assert.equal(a.elements.inspect.hidden, true);
  assert.equal(a.elements.inspect.innerHTML,'');
});

test('hand attacks distinguish printed damage from a live forecast and never offer manual moves', () => {
  const a = arena(), card = a.game.players[0].zones.hand[0];
  card.id = 'frieza-005-red-energy-disk';
  a.refresh(); a.tap('hand', card);
  assert.equal(a.elements['card-zoom'].classList['table-card-preview'], true);
  assert.match(a.elements.inspect.innerHTML, /Printed damage · 6 life cards/);
  a.game.phase = 'Combat';
  a.game.turn = a.game.combatActor = 0;
  a.refresh();
  assert.match(a.elements.inspect.innerHTML, /If unblocked · 7 life cards/);
  assert.doesNotMatch(a.elements.inspect.innerHTML, /button|select|inspect-meta|inspect-name/);
  assert.ok(!a.game.pendingAttack);
});

test('automatic Mastery and passive Sensei previews offer only relevant controls', () => {
  const a = arena(), p = a.game.players[0];
  p.mastery.id = 'trunks-147-namekian-style-mastery';
  a.game.phase = 'Combat';
  a.game.combatActor = 0;
  a.game.combatStarted = false;
  a.refresh();
  a.tap('mastery', p.mastery);
  assert.equal(a.elements.inspect.hidden, true, 'Combat entry uses the automatic prompt');
  for (const owner of [0, 1]) {
    a.tap('sensei', a.game.players[owner].sensei, owner);
    assert.equal(a.elements.inspect.hidden, false);
    assert.match(a.elements.inspect.innerHTML, /View Sensei Deck/);
    assert.doesNotMatch(a.elements.inspect.innerHTML, /data-card-action|inspect-name|mastery-power-note/);
  }
});

test('opponent face-down cards show only a back and never expose private details or controls', () => {
  const a = arena(), card = a.game.players[0].zones.hand[0];
  act(a.game,0,{type:'move',from:'hand',uid:card.uid,to:'combat'});
  act(a.game,0,{type:'flip',from:'combat',uid:card.uid});
  a.context.seat = 1; a.refresh(); a.tap('combat',card,0);
  assert.equal(a.elements['card-zoom'].open,true);
  assert.match(a.elements['card-zoom-image'].src,/card-back/);
  assert.equal(a.elements['card-zoom-image'].alt,'Face-down card');
  assert.ok(!a.elements.inspect.innerHTML.includes(card.name));
  assert.ok(!a.elements.inspect.innerHTML.includes(card.id));
  assert.doesNotMatch(a.elements.inspect.innerHTML,/id="destination"|data-card-action|move-selected/);
});

test('all MP levels remain reachable and selecting another level previews the correct artwork', () => {
  const a = arena(), p = a.game.players[0];
  a.tap('mp',p.personalities[0]); a.click('#view-mp-levels');
  assert.equal(a.elements['card-zoom'].open,false); assert.equal(a.elements['pile-dialog'].open,true);
  a.click('[data-mp-preview]',{mpPreview:'0:2'});
  assert.equal(a.elements['pile-dialog'].open,false); assert.equal(a.elements['card-zoom'].open,true);
  assert.equal(a.elements['card-zoom-image'].src,cardImage(p.personalities[2]));
  assert.match(a.elements['card-zoom'].ariaLabel,/Level 3/);
  assert.doesNotMatch(a.elements.inspect.innerHTML,/inspect-name|inspect-meta/);
  assert.match(a.elements.inspect.innerHTML,/View All Levels/);
  assert.equal(p.level,1,'inspecting another level never changes gameplay');
});

test('an open preview closes when its card becomes unavailable and missing artwork stays readable', () => {
  const a = arena(), p = a.game.players[0], card = p.zones.hand[0];
  card.id = 'custom'; card.name = 'Custom card'; card.image = '';
  a.refresh(); a.tap('hand',card);
  assert.equal(a.elements['card-zoom-placeholder'].hidden,false);
  assert.equal(a.elements['card-zoom-art'].hidden,true);
  assert.match(a.elements.inspect.innerHTML,/Custom card/);
  a.context.selected = '0:hand:missing'; a.refresh();
  assert.equal(a.elements['card-zoom'].open,false); assert.equal(a.context.selected,null);
});

test('dragging still suppresses the following click instead of opening a preview', () => {
  const a = arena(), card = a.game.players[0].zones.hand[0];
  const target = {...a.node(),dataset:{card:`0:hand:${card.uid}`}};
  target.closest = selector => selector === '[data-movable]' ? target : null;
  a.events.pointerdown({target,button:0,pointerId:1,clientX:50,clientY:50});
  a.events.pointermove({pointerId:1,clientX:50,clientY:450,preventDefault(){}});
  a.events.pointerup({pointerId:1,clientX:50,clientY:450});
  a.tap('hand',card); assert.equal(a.elements['card-zoom'].open,false);
  a.timers.forEach(fn => fn()); a.tap('hand',card); assert.equal(a.elements['card-zoom'].open,true);
});

test('Sensei Deck opens its Sensei first and every owned deck card with working previews', () => {
  const a = arena(), p = a.game.players[0];
  p.zones.senseiDeck = [{uid:'side-a',id:'side-a',name:'First side card'}, {uid:'side-b',id:'side-b',name:'Second side card'}];
  a.refresh(); a.click('[data-pile]', {pile:'0:senseiDeck'});
  assert.equal(a.elements['pile-dialog'].open,true);
  assert.equal(a.elements['pile-title'].textContent,'Your Sensei Deck · 2');
  const html = a.elements['pile-cards'].innerHTML;
  assert.ok(html.indexOf(`0:sensei:${p.sensei.uid}`) < html.indexOf('0:senseiDeck:side-b'));
  assert.match(html,/First side card/); assert.match(html,/Second side card/);
  assert.doesNotMatch(html,/data-movable/);
  a.tap('sensei',p.sensei);
  assert.equal(a.elements['card-zoom'].open,true); assert.equal(a.elements['pile-dialog'].open,false);
  assert.equal(a.elements['card-zoom-image'].alt,p.sensei.name);
  a.elements['card-zoom'].close();
  a.click('[data-pile]', {pile:'0:senseiDeck'}); a.tap('senseiDeck',p.zones.senseiDeck[0]);
  assert.match(a.elements.inspect.innerHTML,/First side card/);
  a.elements.destination.value = 'hand'; a.click('#move-selected');
  assert.equal(p.zones.senseiDeck.length,1);
  assert.ok(p.zones.hand.some(c=>c.name==='First side card'));
});

test('opponent Sensei Deck reveals its public Sensei and count without private cards', () => {
  const a = arena(), p = a.game.players[1];
  p.zones.senseiDeck = [{uid:'private-side',id:'secret-id',name:'Secret Sensei card',image:'https://example.com/private.webp'}];
  a.refresh(); a.click('[data-pile]', {pile:'1:senseiDeck'});
  assert.equal(a.elements['pile-dialog'].open,true);
  assert.match(a.elements['pile-title'].textContent,/Sensei Deck · 1/);
  assert.match(a.elements['pile-help'].textContent,/1 Sensei Deck card is hidden/);
  assert.ok(a.elements['pile-cards'].innerHTML.includes(p.sensei.name));
  assert.doesNotMatch(a.elements['pile-cards'].innerHTML,/Secret Sensei card|secret-id|private-side|private.webp/);
  const dock = vm.runInContext('zoneHTML(game.players[1],1,"senseiDeck")',a.context);
  assert.match(dock,/data-inspect-sensei="1"/);
  assert.doesNotMatch(dock,/Secret Sensei card|secret-id|private-side|private.webp/);
});

test('empty Sensei Deck still opens its Sensei and works when no Sensei is loaded', () => {
  const a = arena(), p = a.game.players[0];
  a.click('[data-pile]', {pile:'0:senseiDeck'});
  assert.ok(a.elements['pile-cards'].innerHTML.includes(p.sensei.name));
  assert.match(a.elements['pile-cards'].innerHTML,/No cards in this Sensei Deck/);
  p.sensei = null; a.refresh(); a.click('[data-pile]', {pile:'0:senseiDeck'});
  assert.match(a.elements['pile-cards'].innerHTML,/No cards in this Sensei Deck/);
  assert.doesNotMatch(a.elements['pile-cards'].innerHTML,/data-card=/);
});

test('compact play rows resize without collisions, clipped cards or altered game positions', () => {
  const layout = source.slice(source.indexOf('function layoutPlayedCards()'), source.indexOf("window.addEventListener('resize'"));
  for (const [width, cardWidth] of [[240,35],[304,47],[720,88]]) {
    for (const count of [0,1,3,12,25]) {
      const cards = Array.from({length:count},(_,i)=>({dataset:{card:`0:combat:card-${i}`},style:{}}));
      const gameCards = cards.map((_,i)=>({uid:`card-${i}`,position:{x:0.5,y:0.5}}));
      const original = structuredClone(gameCards);
      const dock = {offsetWidth:width-40,columnGap:'12px',querySelector:()=>({width:cardWidth+'px'})};
      const table = {clientWidth:width,style:{},dataset:{},querySelectorAll:()=>cards,parentElement:{querySelector:()=>dock},closest:()=>null};
      const context = vm.createContext({getComputedStyle:el=>el,document:{querySelectorAll:()=>[table]},game:{players:[{zones:{combat:gameCards}}]}});
      vm.runInContext(layout+'\nlayoutPlayedCards();',context);
      const positions = new Set();
      for (const card of cards) {
        const x=parseFloat(card.style.left),y=parseFloat(card.style.top),w=parseFloat(card.style.width),h=parseFloat(card.style.height);
        assert.equal(w,cardWidth,'played card follows the starting card size');
        assert.ok(x>=0 && x+w<=width && y>=0 && y+h<=parseFloat(table.style.height),'card remains inside its mat');
        assert.ok(x+(w-h)/2>=0 && x+(w+h)/2<=width,'sideways card remains inside its column');
        positions.add(`${x}:${y}`);
      }
      assert.equal(positions.size,count,'every card has its own position');
      assert.deepEqual(gameCards,original,'layout never rewrites saved game positions');
      if(count<=1)assert.ok(parseFloat(table.style.height)<=cardWidth*1.4+12,'one compact open row above the dock');
      if(count===25)assert.ok(parseFloat(table.style.height)>114,'additional cards remain visible');
    }
  }
});


test('Play and Use actions are reachable from the card preview and route without a destination selection', () => {
  const a = arena(), p = a.game.players[0];
  const card = p.zones.deck.find(c=>c.id === 'frieza-013-empowerment') || p.zones.hand.find(c=>c.id === 'frieza-013-empowerment');
  p.zones.deck = p.zones.deck.filter(c=>c.uid!==card.uid);
  if (!p.zones.hand.includes(card)) p.zones.hand.push(card);
  a.refresh(); a.tap('hand',card);
  assert.match(a.elements.inspect.innerHTML,/data-card-action="play"/);
  assert.match(a.elements.inspect.innerHTML,/Moves to Setups/);
  a.click('[data-card-action]',{cardAction:'play'});
  assert.ok(p.zones.noncombat.some(c=>c.uid===card.uid));
  assert.equal(a.elements['card-zoom'].open,false);
  a.game.phase='Combat';a.refresh();a.tap('noncombat',card); assert.match(a.elements.inspect.innerHTML,/Use Setup/);
  a.click('[data-card-action]',{cardAction:'usePower',powerKey:'card',previousUse:'0'});
  assert.ok(p.zones.removed.some(c=>c.uid===card.uid));
});

test('dropping a hand card inside the play square uses its card type', () => {
  const a = arena(), p = a.game.players[0];
  const card = p.zones.deck.find(c=>c.id==='android-008-gravity-chamber') || p.zones.hand.find(c=>c.id==='android-008-gravity-chamber');
  p.zones.deck=p.zones.deck.filter(c=>c.uid!==card.uid);
  if(!p.zones.hand.includes(card))p.zones.hand.push(card);
  a.refresh();a.context.playZones=['combat','noncombat','drills','allies','dragonballs','location'];
  const table={dataset:{owner:'0',zone:'combat',cardWidth:'70',cardHeight:'98'},getBoundingClientRect:()=>({left:0,top:0,width:300,height:150})};
  a.context.document.elementFromPoint=()=>({closest:selector=>['[data-table]','[data-zone]'].includes(selector)?table:null});
  const target={...a.node(),dataset:{card:`0:hand:${card.uid}`}};
  target.closest=selector=>selector==='[data-movable]'?target:null;
  a.events.pointerdown({target,button:0,pointerId:1,clientX:20,clientY:200});
  a.events.pointermove({pointerId:1,clientX:200,clientY:200,preventDefault(){}});
  a.events.pointerup({pointerId:1,clientX:200,clientY:200});
  assert.ok(p.zones.location.some(c=>c.uid===card.uid));
  assert.equal(p.zones.combat.length,0);
});


function dragHand(a, pointerId=1) {
  const card=a.game.players[0].zones.hand[0];
  const target={...a.node(),dataset:{card:`0:hand:${card.uid}`}};
  target.closest=selector=>selector==='[data-movable]'?target:null;
  a.events.pointerdown({target,button:0,pointerId,clientX:50,clientY:450});
  return card;
}

test('the play square appears only after a drag, highlights inside, and cancels outside', () => {
  const a=arena(),card=dragHand(a),square=a.elements['arena-play-target'];
  a.events.pointermove({pointerId:1,clientX:52,clientY:450,preventDefault(){}});
  assert.equal(square.hidden,true,'a tap never opens the square');
  a.events.pointermove({pointerId:1,clientX:50,clientY:420,preventDefault(){}});
  assert.equal(square.hidden,false);assert.equal(square.classList['is-ready'],false);
  a.events.pointermove({pointerId:1,clientX:200,clientY:200,preventDefault(){}});
  assert.equal(square.classList['is-ready'],true);
  a.events.pointerup({pointerId:2,clientX:200,clientY:200});
  assert.equal(square.hidden,false,'a second finger does not release the card');
  a.events.pointerup({pointerId:1,clientX:50,clientY:420});
  assert.equal(square.hidden,true);assert.ok(a.game.players[0].zones.hand.some(c=>c.uid===card.uid));
  assert.equal(a.game.lastPlay,undefined);
});

test('Escape, touch cancellation, resize, and focus loss remove the play square without playing', () => {
  for(const cancel of [a=>a.events.keydown({key:'Escape',preventDefault(){}}),a=>a.events.pointercancel({pointerId:1}),a=>a.events['window:resize'](),a=>a.events['window:blur']()]){
    const a=arena(),card=dragHand(a);
    a.events.pointermove({pointerId:1,clientX:200,clientY:200,preventDefault(){}});
    cancel(a);a.events.pointerup({pointerId:1,clientX:200,clientY:200});
    assert.equal(a.elements['arena-play-target'].hidden,true);
    assert.ok(a.game.players[0].zones.hand.some(c=>c.uid===card.uid));
    assert.equal(a.game.lastPlay,undefined);
  }
});

test('opponent cards and setup do not show an automatic play square', () => {
  const a=arena();a.context.game.status='setup';dragHand(a);
  a.events.pointermove({pointerId:1,clientX:200,clientY:200,preventDefault(){}});
  assert.equal(a.elements['arena-play-target'].hidden,true);
  a.events.pointercancel({pointerId:1});
  a.context.game.status='playing';
  const target={...a.node(),dataset:{card:'1:hand:opponent-card'}};
  target.closest=selector=>selector==='[data-movable]'?target:null;
  a.events.pointerdown({target,button:0,pointerId:1,clientX:50,clientY:450});
  a.events.pointermove({pointerId:1,clientX:200,clientY:200,preventDefault(){}});
  assert.equal(a.elements['arena-play-target'].hidden,true);
});


test('scouter tracks the printed row, including repeated values and longer GT charts', () => {
  for (const [id,max] of [['saiyan-179-goku-lvl-1-ht',10],['super-17-080-maron',16]]) {
    const c={id},low=scouterPosition(c,0),high=scouterPosition(c,max);
    assert.equal(low.value,0);assert.ok(low.top>high.top);assert.ok(high.top>9&&low.top<60);
    assert.match(scouterHTML(c,max),new RegExp('Scouter: '+max+' stages'));
    assert.equal(scouterPosition(c,max+1),null);
  }
  assert.notEqual(scouterPosition({id:'super-17-080-maron'},1).top,scouterPosition({id:'super-17-080-maron'},2).top);
  assert.equal(scouterHTML({id:'unknown-import'},5),'');
});


test('Arena presents wide faces upright on the table, in hand and in visible piles', () => {
  const a = arena();
  for (const id of ['android-008-gravity-chamber', 'cell-pr2-cells-arena', 'fusion-061-majin-buus-stomach']) {
    a.context.c = {uid:'wide',id,name:'Wide card'};
    for (const [zone,onMat] of [['location',true],['hand',false],['discard',false],['senseiDeck',false],['deck',false]]) {
      const markup = vm.runInContext(`cardHTML(c,0,'${zone}',${onMat})`,a.context);
      assert.match(markup,/data-orientation="landscape"/);
      assert.doesNotMatch(markup,/sideways/);
    }
    a.context.c.faceDown = true;
    const hidden = vm.runInContext("cardHTML(c,1,'discard')",a.context);
    assert.doesNotMatch(hidden,/data-orientation|<img|Wide card/);
  }
  a.context.c = {uid:'regular',id:'frieza-013-empowerment',name:'Regular card'};
  assert.doesNotMatch(vm.runInContext("cardHTML(c,0,'hand')",a.context),/data-orientation/);
  assert.doesNotMatch(vm.runInContext("cardHTML(c,0,'location',true)",a.context),/data-orientation/,
    'a portrait manually dropped into a location area stays upright');
});

test('only the two sideways Movie 7 Score drills rotate in Arena',()=>{
  const a=arena();
  for(const id of ['movie7-m11-goku-s-defensive-drill','movie7-m24-trunks-swordplay-drill']){
    a.context.c={uid:'drill',id,name:'Movie 7 Drill'};
    for(const restored of [false,true]){
      const image='/assets/cards/'+(restored?'restored/':'')+id+'.webp?v=test';
      a.context.cardImage=()=>image;
      for(const [zone,onMat] of [['drills',true],['hand',false],['discard',false]]){
        const html=vm.runInContext(`cardHTML(c,0,'${zone}',${onMat})`,a.context);
        assert.equal(html.includes('data-orientation="landscape"'),restored);
      }
      assert.equal(needsLandscapeRotation(image),restored);
      assert.equal(needsLandscapeRotation(image.replace(id,'downloads/'+id)),restored);
      assert.equal(needsLandscapeRotation('https://example.org'+image),false);
    }
  }
  assert.equal(needsLandscapeRotation('/assets/cards/restored/movie7-m12-blue-android-15-s-energy-ball.webp'),false);
});

test('Score scouters follow the displayed print, including Hi-Tech and irregularly spaced rows', () => {
  // Independent measurements in 1060 × 1484 display artwork coordinates.
  for (const [id, max, centers] of [
    ['saiyan-158-goku', 10, [190,690,1190]],
    ['saiyan-179-goku-lvl-1-ht', 10, [172,687,1203]],
    ['frieza-037-jeice', 10, [190,691,1193]],
    ['frieza-125-super-saiyan-goku', 10, [184,682,1180]],
    ['trunks-191-frieza-the-master', 10, [180,680,1180]],
    ['android-114-android-16', 10, [187,686,1195]],
    ['cell-161-goku-the-hero', 10, [176,684,1208]],
    ['cell-162-goku-the-saiyan', 11, [172,662,1246]],
    ['cell-090-android-19', 12, [174,712,1249]],
    ['cell-192-gohan-super-saiyan', 11, [164,652,1236]],
    ['babidi-047-majin-vegeta', 10, [176,695,1213]],
    ['babidi-122-majin-vegeta', 11, [176,649,1215]],
    ['movie7-m16-super-saiyan-goku', 10, [182,698,1214]]
  ]) {
    const card = {id, image:'/assets/cards/restored/' + id + '.webp'};
    for (const [i,stage] of [max, Math.ceil(max / 2), 0].entries()) {
      const row = scouterPosition(card,stage);
      assert.ok(Math.abs(row.top * 14.84 - centers[i]) < 3, id + ' stage ' + stage);
      assert.equal(row.value,scouterPosition({id},stage).value);
    }
  }
  const id = 'saiyan-158-goku';
  const restored = scouterPosition({id, image:'/assets/cards/restored/downloads/' + id + '.webp?v=test'}, 10);
  assert.ok(Math.abs(restored.left * 10.6 - 785) < 3);
  assert.ok(Math.abs((restored.left+restored.width) * 10.6 - 1002) < 3);
  assert.ok(restored.height * 14.84 > 75 && restored.height * 14.84 < 89);
  assert.deepEqual(scouterPosition({image:'/assets/cards/classic/' + id + '.webp'}, 10), restored);
});

test('V3 stage markers use the actual chart size and GT Backer slots in top-to-bottom order', () => {
  for (const [id,max,first,last] of [
    ['saiyan-158-goku',10,176,822],
    ['world-games-130-gohan-the-energized',12,171,827],
    ['baby-m11-broly',10,178,819],
    ['super-17-080-maron',16,166,830]
  ]) {
    const high = scouterPosition({id},max), low = scouterPosition({id},0);
    assert.ok(Math.abs(high.top * 14.84 - first) < 2, id);
    assert.ok(Math.abs(low.top * 14.84 - last) < 2, id);
    assert.ok(high.height < (low.top - high.top) / max);
  }
  const backerId = 'baby-046-goku-s-chin-break';
  for (const id of ['baby-290-goku','shadow-dragon-272-goku']) {
    const {powerLevels,render} = gtBackers.resolve(id,backerId);
    for (const [i,slot] of render.stageSlots.entries()) {
      const stage = powerLevels.length - 1 - i;
      const row = scouterPosition({id,backerId,powerLevels},stage);
      assert.equal(row.value,powerLevels[stage]);
      assert.ok(Math.abs(row.top * 14.84 - (slot.y + slot.height / 2)) < .01);
    }
  }
});

test('crowded Drill rows fit both dock edges and repack turned, sideways and dragged cards',()=>{
  const layout=source.slice(source.indexOf('function layoutPlayedCards()'),source.indexOf("window.addEventListener('resize'"));
  for(const [width,cardWidth,gap] of [[240,32,7],[342,47.5,8.5],[728,88,18]]){
    const dock={offsetWidth:Math.min(width,6.3*cardWidth+5*gap),columnGap:gap+'px',querySelector:()=>({width:cardWidth+'px'})};
    const cards=Array.from({length:19},(_,i)=>({
      dataset:{card:'0:drills:d'+i,...(i%4===0?{orientation:'landscape'}:{}),
        ...(i%3===0?{x:i%2?'0':'1',y:'0.75'}:{})},style:{},classList:{contains:cls=>cls==='rested'&&i%5===0}
    }));
    const table={clientWidth:width,style:{},dataset:{},querySelectorAll:()=>cards,parentElement:{querySelector:()=>dock},closest:()=>null};
    const context=vm.createContext({getComputedStyle:el=>el,document:{querySelectorAll:()=>[table]}});
    vm.runInContext(layout+'\nlayoutPlayedCards();',context);
    const rects=[];
    for(const {style,classList} of cards){
      const w=parseFloat(style.width),h=parseFloat(style.height);
      assert.equal(Math.min(w,h),cardWidth);
      const turned=classList.contains('rested'),dx=(turned?h:w)/2,dy=(turned?w:h)/2;
      const x=parseFloat(style.left)+w/2,y=parseFloat(style.top)+h/2;
      assert.ok(x-dx>=-0.01&&x+dx<=width+.01&&y-dy>=-0.01&&y+dy<=parseFloat(table.style.height)+.01);
      for(const other of rects)assert.ok(Math.abs(other.x-x)>=other.dx+dx || Math.abs(other.y-y)>=other.dy+dy,'no overlap');
      rects.push({x,y,dx,dy});
    }
  }
});
