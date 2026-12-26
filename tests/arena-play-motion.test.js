import {isLandscapeCard} from '../public/cards/card-view.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {newGame, addPlayer, act, view, cardImage} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
const source=fs.readFileSync(new URL('../public/arena-play-motion.js',import.meta.url),'utf8').replace("import {isLandscapeCard} from './cards/card-view.js';", '').replaceAll('export function','function');
function harness({reduced=false,hidden=false,offscreen=false,missing=false,loaded=true}={}) {
  const animations=[],ghosts=[],timers=new Map(),events={},classes=new Set();
  let now=0, nextTimer=0, scrolls=0;
  const rect={left:20,top:40,right:90,bottom:138,width:70,height:98};
  const node=()=>({hidden:false,style:{},classList:{values:new Set(),add(c){this.values.add(c);},remove(c){this.values.delete(c);}},
    attributes:new Map(),
    setAttribute(name,value){this.attributes.set(name,String(value));},
    removeAttribute(name){this.attributes.delete(name);},
    toggleAttribute(name,force=!this.attributes.has(name)){
      if(force)this.setAttribute(name,'');else this.removeAttribute(name);
      return force;
    },
    append(){},showPopover(){this.open=true;},hidePopover(){this.open=false;},
    remove(){this.removed=true;},getBoundingClientRect:()=>({left:60,top:150,right:330,bottom:528,width:270,height:378}),
    animate(frames,options){const a={frames,options,cancel(){this.oncancel?.();}};animations.push(a);return a;}});
  const ids=['arena-play-reveal','arena-play-reveal-panel','arena-play-reveal-image','arena-play-reveal-player','arena-play-reveal-name','arena-play-reveal-destination'];
  const elements=Object.fromEntries(ids.map(id=>[id,node()]));elements['arena-play-reveal'].hidden=true;
  const image=elements['arena-play-reveal-image'];Object.assign(image,{complete:loaded,naturalWidth:loaded?1060:0,cloneNode(){const g=node();ghosts.push(g);return g;}});
  const destination={...node(),getBoundingClientRect:()=>offscreen?{...rect,top:-200,bottom:-102}:rect,
    scrollIntoView(){scrolls++;offscreen=false;}};
  const document={hidden,addEventListener:(name,fn)=>{events[name]=fn;},getElementById:id=>elements[id],querySelector:()=>missing?null:destination,querySelectorAll:()=>[destination]};
  const context=vm.createContext({document,isLandscapeCard,CSS:{escape:s=>s},matchMedia:()=>({matches:reduced}),innerHeight:900,innerWidth:390,
    setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>timers.delete(id)});
  vm.runInContext(source,context);
  const present=(game,seat=0)=>context.animatePlayMotion(context.capturePlayMotion(game,seat,cardImage));
  function advance(ms){const end=now+ms;for(;;){const entry=[...timers].sort((a,b)=>a[1].at-b[1].at).find(([,t])=>t.at<=end);if(!entry)break;now=entry[1].at;timers.delete(entry[0]);entry[1].fn();}now=end;}
  return {context,document,elements,destination,animations,ghosts,events,timers,present,advance,scrolls:()=>scrolls};
}
function table(ids=['frieza-013-empowerment']) {
  const g=newGame();addPlayer(g,'a','Alice');addPlayer(g,'b','Bob');
  const d=practiceDeck();d.cards=ids.map(id=>catalog.find(c=>c.id===id));
  act(g,0,{type:'load',deck:d});act(g,1,{type:'load',deck:practiceDeck(true)});act(g,0,{type:'start'});
  act(g,0,{type:'ready'});act(g,1,{type:'ready'});
  // Retain one life card so these animation fixtures do not end in survival.
  g.players[0].zones.deck.push(...Array.from({length:10},()=>({...g.players[0].zones.deck[0],uid:crypto.randomUUID()})));
  for(const id of ids) act(g,0,{type:'draw'});
  return g;
}
const reveal=h=>h.elements['arena-play-reveal'];
const text=(h,part)=>h.elements['arena-play-reveal-'+part].textContent;

test('both seats see the public card centered before its flight, once per confirmed play',()=>{
  const g=table(), h=harness(), opponent=harness();h.present(view(g,0));opponent.present(view(g,1),1);
  const c=g.players[0].zones.hand[0];act(g,0,{type:'play',uid:c.uid});
  h.present(view(g,0));opponent.present(view(g,1),1);
  for(const client of [h,opponent]){
    assert.equal(reveal(client).hidden,false);assert.equal(reveal(client).open,true);
    assert.equal(text(client,'name'),c.name);assert.equal(text(client,'destination'),'Next: Setups');
    assert.equal(client.elements['arena-play-reveal-image'].src,cardImage(c));
    assert.equal(client.destination.classList.values.has('arena-play-pending'),true);
    client.advance(2199);assert.equal(client.ghosts.length,0,'the full card stays up for a reading pause');
    client.advance(1);assert.equal(client.ghosts.length,1);assert.equal(client.animations.at(-1).options.duration,380);
    assert.deepEqual(Object.keys(client.animations.at(-1).frames[0]),['transform','opacity']);
    client.animations.at(-1).onfinish();assert.equal(reveal(client).hidden,true);assert.equal(client.ghosts[0].removed,true);
    assert.equal(client.destination.classList.values.has('arena-play-pending'),false);assert.equal(client.timers.size,0);
  }
  assert.equal(text(h,'player'),'You played');assert.equal(text(opponent,'player'),'Alice played');
  h.present(view(g,0));assert.equal(reveal(h).hidden,true,'repeated state never replays the event');
});

test('banishment and every persistent area are announced, including Setup use',()=>{
  for(const [id,label] of [['saiyan-043-senzu-bean','Banished'],['frieza-013-empowerment','Next: Setups'],['frieza-065-red-energy-defense-drill','Next: Drills'],['trunks-025-namek-dragon-ball-1','Next: Dragon Balls'],['android-008-gravity-chamber','Next: Battleground / Location'],['trunks-154-krillin','Next: Allies']]){
    const g=table([id]),h=harness();h.present(view(g,1),1);
    const uid=g.players[0].zones.hand[0].uid;act(g,0,{type:'play',uid});h.present(view(g,1),1);
    assert.equal(text(h,'destination'),label);
    assert.equal(reveal(h).attributes.has('data-pile'),label==='Banished');
    assert.equal(reveal(h).attributes.has('data-landscape'),id==='android-008-gravity-chamber');
    if(label==='Next: Setups'){
      h.advance(2750);g.phase='Combat';act(g,0,{type:'resolve',from:'noncombat',uid});h.present(view(g,1),1);
      assert.equal(text(h,'player'),'Alice used');assert.equal(text(h,'destination'),'Banished');
    }
  }
});

test('rapid consecutive plays are shown in order without interrupting the first reveal',()=>{
  const g=table(['frieza-013-empowerment','frieza-065-red-energy-defense-drill']),h=harness();h.present(view(g,0));
  const [a,b]=g.players[0].zones.hand;
  act(g,0,{type:'play',uid:a.uid});h.present(view(g,0));
  act(g,0,{type:'play',uid:b.uid});h.present(view(g,0));
  assert.equal(text(h,'name'),a.name);h.advance(2750);assert.equal(text(h,'name'),b.name);
  h.advance(2750);assert.equal(reveal(h).hidden,true);assert.equal(h.timers.size,0);
});

test('power reveals wait behind a play and never hide, move or scroll the public source',()=>{
  const g=table(),h=harness({reduced:true,offscreen:true});
  h.present(view(g,0));
  const card=g.players[0].zones.hand[0];
  act(g,0,{type:'play',uid:card.uid});
  h.present(view(g,0));
  const source=g.players[0].mastery;
  let completed=0;
  const power={kind:'mastery',player:'Alice',name:source.name,source,label:'Mastery Used',detail:'Drew 1 card.'};
  const enqueue=()=>h.context.revealPower(power,cardImage,null,()=>completed++);
  const cancel=enqueue();
  cancel();
  enqueue();
  assert.equal(text(h,'name'),card.name);
  h.advance(2200);
  assert.equal(text(h,'name'),source.name);
  assert.equal(text(h,'player'),'Alice · Mastery Used');
  assert.equal(text(h,'destination'),'Drew 1 card.');
  assert.equal(h.elements['arena-play-reveal-image'].src,cardImage(source));
  assert.equal(h.destination.classList.values.has('arena-play-pending'),false);
  h.advance(2099);
  assert.equal(completed,0);
  h.advance(1);
  assert.equal(completed,1);
  assert.equal(reveal(h).hidden,true);
  assert.equal(h.scrolls(),0);
  assert.equal(h.ghosts.length,0);
  const stop=enqueue();
  stop();
  h.advance(3000);
  assert.equal(completed,1);
  assert.equal(reveal(h).hidden,true);
});

test('Undo and moving a card privately cancel its reveal and restore the destination',()=>{
  for(const undo of [true,false]){
    const g=table(),h=harness();h.present(view(g,1),1);const uid=g.players[0].zones.hand[0].uid;
    act(g,0,{type:'play',uid});h.present(view(g,1),1);
    act(g,0,undo?{type:'undo'}:{type:'move',from:'noncombat',to:'hand',uid});h.present(view(g,1),1);
    assert.equal(reveal(h).hidden,true);h.advance(5000);assert.equal(h.ghosts.length,0);
    assert.equal(h.destination.classList.values.has('arena-play-pending'),false);
  }
});

test('reduced motion still shows the readable announcement, without zoom or flight',()=>{
  const g=table(),h=harness({reduced:true});h.present(view(g,0));
  act(g,0,{type:'play',uid:g.players[0].zones.hand[0].uid});h.present(view(g,0));
  assert.equal(reveal(h).hidden,false);h.advance(2200);assert.equal(reveal(h).hidden,true);
  assert.equal(h.animations.length,0);assert.equal(h.ghosts.length,0);
});

test('restoring a game, hidden tabs and leaving the table never replay old cards',()=>{
  const g=table(),h=harness();act(g,0,{type:'play',uid:g.players[0].zones.hand[0].uid});
  h.present(view(g,0));assert.equal(reveal(h).hidden,true);
  const fresh=table();h.context.resetPlayMotion();h.present(view(fresh,0));
  act(fresh,0,{type:'play',uid:fresh.players[0].zones.hand[0].uid});h.present(view(fresh,0));
  assert.equal(reveal(h).hidden,false);h.document.hidden=true;h.events.visibilitychange();
  assert.equal(reveal(h).hidden,true);h.advance(5000);assert.equal(h.ghosts.length,0);
  h.document.hidden=false;h.present(view(fresh,0));assert.equal(reveal(h).hidden,true);
  h.context.resetPlayMotion();h.present(view(fresh,0));assert.equal(reveal(h).hidden,true);
});

test('an offscreen receiving pile scrolls into view only after the center reveal',()=>{
  const g=table(),h=harness({offscreen:true});h.present(view(g,1),1);
  act(g,0,{type:'play',uid:g.players[0].zones.hand[0].uid});h.present(view(g,1),1);
  assert.equal(h.scrolls(),0);h.advance(2200);assert.equal(h.scrolls(),1);assert.equal(h.ghosts.length,1);
});

test('missing destinations and slow/broken images still show the card name and clean up',()=>{
  for(const options of [{missing:true},{loaded:false}]){
    const g=table(),h=harness(options);h.present(view(g,0));
    const card=g.players[0].zones.hand[0];act(g,0,{type:'play',uid:card.uid});h.present(view(g,0));
    assert.equal(text(h,'name'),card.name);assert.equal(reveal(h).hidden,false);
    h.advance(5000);assert.equal(reveal(h).hidden,true);assert.equal(h.timers.size,0);
  }
});

test('both seats see the attack and chosen block by name, including the calculated damage, once in order',()=>{
  const g=table(['saiyan-006-red-lunge-punch']), clients=[harness(),harness({reduced:true})];
  const card=g.players[0].zones.hand[0], block={...catalog.find(c=>c.id==='frieza-p9-red-blocking-hand'),uid:'chosen-block'};
  g.players[1].zones.hand.push(block);
  const present=()=>clients.forEach((h,seat)=>h.present(view(g,seat),seat));
  g.phase='Combat';present();act(g,0,{type:'attack',from:'hand',uid:card.uid});present();
  act(g,1,{type:'respond',choice:'card',attackVersion:g.pendingAttack.version,from:'hand',uid:block.uid});present();
  for(const [seat,h] of clients.entries()){
    assert.equal(text(h,'player'),(seat?'Alice':'You')+' · Physical attack');
    assert.equal(text(h,'name'),card.name);assert.equal(text(h,'destination'),'Damage · 1 stage + 1 life card');
    h.advance(2250);
    assert.equal(text(h,'name'),block.name);assert.equal(text(h,'player'),(seat?'You':'Bob')+' · Physical block');
    assert.equal(text(h,'destination'),'Stopped Red Lunge Punch');
    h.advance(2250);assert.equal(reveal(h).hidden,true);assert.equal(h.timers.size,0);
    if(seat)assert.equal(h.animations.length,0);
  }
});

