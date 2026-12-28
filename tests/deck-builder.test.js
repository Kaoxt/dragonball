import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../public/cards/catalog.js';
import {cardViewImage,isLandscapeCard,thumbnailLayout} from '../public/cards/card-view.js';
import {cardTypeLabel} from '../public/cards/card-types.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import * as gatefolds from '../public/cards/gatefolds.js';
import {renderGatefoldDetail, renderPersonalityRules} from '../public/cards/gatefold-detail.js';
import {decodeDeck,encodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import * as eligibility from '../public/decks/eligibility.js';
import * as personalityIdentity from '../public/cards/personality-identity.js';
import * as store from '../public/decks/store.js';
import * as backerOptions from '../public/decks/backer-options.js';
import * as gallery from '../public/decks/gallery.js';

const source=readFileSync(new URL('../public/decks/decks.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace("await initialize().catch(()=>showAccess('Unable to load your account decks. Please try again.'));",'await initialize();');
const html=readFileSync(new URL('../public/decks/index.html',import.meta.url),'utf8');

// Exercise the real builder event handlers with account data and a small DOM adapter.
async function builder(deck=store.createDeck()){
 class Element {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.options=[];this.dataset={};this.value='';}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  add(option){this.options.push(option);}
  setAttribute(name,value){this[name]=value;}
  addEventListener(){}
  click(){return this.onclick?.();}
  focus(){this.focused=true;}
  scrollIntoView(){this.scrolled=true;}
  showModal(){this.open=true;}
  close(){this.open=false;}
 }
 const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,new Element()]));
 for(const key of ['set','style','type'])elements[key].options=[{value:''}];
 const advancement=html.match(/id="deck-advancement">([\s\S]*?)<\/select>/)[1];
 elements['deck-advancement'].options=[...advancement.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(([,value,textContent])=>({value,textContent}));
 elements.destination.value='auto';
 elements.filters.reset=()=>{for(const key of ['query','set','style','type'])elements[key].value='';};
 const layout=new Element(),note=new Element();layout.dataset.view='deck';
 const all=()=>Object.values(elements).flatMap(function walk(el){return [el,...(el.children||[]).flatMap(walk)];});
 const document={getElementById:id=>elements[id],createElement:tag=>new Element(tag),addEventListener(){},
  querySelector:selector=>selector==='.builder-layout'?layout:note,
  querySelectorAll:selector=>selector.startsWith('.')?all().filter(el=>el.className?.split(' ').includes(selector.slice(1))):[]};
 const data={active:deck.id,decks:[deck]};
 const context=vm.createContext({...gatefolds,renderGatefoldDetail,renderPersonalityRules,...store,...backerOptions,...eligibility,...personalityIdentity,...gallery,catalog,cardViewImage,isLandscapeCard,thumbnailLayout,cardTypeLabel,gtBackers,document,navigator:{},history:{pushState(){}},
  window:{addEventListener(){},scrollTo(){}},localStorage:{getItem(){return null;}},
  location:{pathname:'/decks/',search:''},URLSearchParams,structuredClone,
  Option:class{constructor(text,value){this.text=text;this.value=value;}},
  fetch:async()=>({ok:true,status:200,json:async()=>({userId:'test-user',version:1,data})}),
  setTimeout(){},clearTimeout(){},parseDeck:()=>({warnings:[]}),setupDeckImages(){}});
 await vm.runInContext(`(async()=>{${source}})()`,context);
 assert.equal(elements['deck-workspace'].hidden,false);
 const select=(id,value)=>{elements[id].value=value;elements[id].onchange();};
 const cards=()=>elements['card-grid'].children.map(article=>catalog.find(card=>card.id===article.children[3].children[1].dataset.id));
 return {elements,layout,deck,select,cards};
}

test('starting destinations select their visible card type and add to the matching slot',async()=>{
 for(const [destination,type] of [['personalities','Main Personality'],['mastery','Mastery'],['sensei','Sensei']]){
  const b=await builder();b.select('destination',destination);
  assert.equal(b.elements.type.value,type);
  assert.ok(b.cards().length>0);
  assert.ok(b.cards().every(card=>card.type===type));
  const first=b.cards()[0];b.elements['card-grid'].children[0].children[3].children[1].click();
  assert.equal(destination==='personalities'?b.deck.personalities[first.level-1].id:b.deck[destination].id,first.id);
  assert.equal(b.deck.cards.length,0);
 }
 assert.match(html,/<option value="mastery">Mastery<\/option>/);
 assert.match(html,/<option value="sensei">Sensei<\/option>/);
});

function preview(builder,id){
 const card=catalog.find(c=>c.id===id);
 builder.elements.query.value=card.name;
 builder.elements.query.oninput();
 const index=builder.cards().findIndex(c=>c.id===id);
 assert.ok(index>=0,id);
 builder.elements['card-grid'].children[index].children[0].click();
 return builder.elements['preview-add-sensei'];
}

test('preview moves a limited Life Deck copy only on request and reports printed capacity',async()=>{
 const b=await builder(),get=id=>store.snapshot(catalog.find(c=>c.id===id));
 const slash=get('shadow-dragon-240-maniacal-blinding-slash');
 b.deck.cards=[{...slash,qty:1}];
 b.deck.sensei=get('world-games-140-north-kai-sensei');
 b.deck.senseiDeck=[{...get('saiyan-001-orange-standing-fist-punch'),qty:13}];
 const action=preview(b,slash.id);
 assert.equal(action.textContent,'Move to Sensei Deck');
 assert.equal(action.disabled,false);
 assert.equal(b.elements['preview-add'].disabled,true);
 assert.equal(b.deck.cards.length,1);
 assert.equal(store.count(b.deck.senseiDeck),13);
 action.click();
 assert.equal(b.deck.cards.length,0);
 assert.equal(store.count(b.deck.senseiDeck),14);
 assert.equal(b.deck.senseiDeck[1].id,slash.id);
 assert.equal(action.disabled,true);
 assert.match(b.elements['preview-status'].textContent,/Moved .* to Sensei Deck.*allows 13 Sensei Deck cards/);
});

test('preview can add a second copy to a legacy Sensei Deck entry without qty',async()=>{
 const deck=store.createDeck(),id='saiyan-001-orange-standing-fist-punch';
 deck.senseiDeck=[store.snapshot(catalog.find(c=>c.id===id))];
 const b=await builder(deck);
 preview(b,id).click();
 assert.equal(deck.senseiDeck[0].qty,2);
 assert.equal(deck.cards.length,0);
});

test('preview respects starting slots, automatic routing and Tokui-Waza copy exceptions',async()=>{
 const b=await builder();
 for(const id of ['trunks-144-red-style-mastery','world-games-140-north-kai-sensei','shadow-dragon-273-goku-child-warrior']){
  assert.equal(preview(b,id).hidden,true,id);
 }
 const fusion=preview(b,'shadow-dragon-192-gogeta-super-saiyan-4');
 assert.equal(fusion.hidden,false);
 assert.equal(b.elements['preview-add'].hidden,true);
 assert.equal(fusion.textContent,'Add to Sensei Deck');
 b.deck.tokui='Orange';
 const slash='shadow-dragon-240-maniacal-blinding-slash',action=preview(b,slash);
 b.elements['preview-add'].click();
 assert.equal(b.deck.cards[0].id,slash);
 assert.equal(action.disabled,false);
 assert.equal(action.textContent,'Add to Sensei Deck');
 action.click();
 assert.equal(b.deck.cards[0].id,slash);
 assert.equal(b.deck.senseiDeck[0].id,slash);
});

test('empty starting slots reveal the Cards view with keyboard focus on the matching filter',async()=>{
 for(const [id,index,destination,type] of [['personalities',2,'personalities','Main Personality'],['starting-extras',0,'mastery','Mastery'],['starting-extras',1,'sensei','Sensei']]){
  const b=await builder(),button=b.elements[id].children[index].children[1];
  assert.equal(button.tagName,'button');button.click();
  assert.equal(b.elements.destination.value,destination);
  assert.equal(b.elements.type.value,type);
  assert.equal(b.layout.dataset.view,'cards');
  assert.equal(b.elements['cards-tab']['aria-pressed'],'true');
  assert.equal(b.elements['deck-tab']['aria-pressed'],'false');
  assert.equal(b.elements.type.focused,true);
  assert.equal(b.elements['browse-panel'].scrolled,true);
 }
});

test('destination changes preserve other filters and release only the automatically selected type',async()=>{
 const b=await builder();
 b.elements.query.value='Goku';b.select('set','Saiyan Saga');b.select('style','Freestyle');
 b.select('destination','personalities');
 assert.equal(b.elements.query.value,'Goku');assert.equal(b.elements.set.value,'Saiyan Saga');assert.equal(b.elements.style.value,'Freestyle');
 b.select('destination','cards');assert.equal(b.elements.type.value,'');
 b.select('destination','mastery');b.select('destination','sensei');assert.equal(b.elements.type.value,'Sensei');
 b.select('destination','senseiDeck');assert.equal(b.elements.type.value,'');
 b.select('destination','mastery');b.select('type','Physical Combat');b.select('destination','auto');
 assert.equal(b.elements.type.value,'Physical Combat');
});

test('manual filters cannot put an incompatible card into a starting slot',async()=>{
 const card=catalog.find(c=>c.type==='Physical Combat'&&!c.banned);
 for(const destination of ['personalities','mastery','sensei']){
  const b=await builder();b.select('destination',destination);b.select('type','Physical Combat');
  assert.ok(b.elements['card-grid'].children.every(article=>article.children[3].children[1].disabled));
  assert.throws(()=>store.addCard(b.deck,card,destination),/Only .+ cards can go/);
  assert.equal(b.deck.mastery,null);assert.equal(b.deck.sensei,null);assert.ok(b.deck.personalities.every(c=>c===null));
 }
});

test('banned cards retain their ban reason in every destination',()=>{
 const card=catalog.find(c=>c.name==='Black Weakness Drill');
 assert.ok(card?.banned);
 for(const destination of ['auto','cards','senseiDeck','personalities','mastery','sensei']){
  assert.equal(eligibility.deckAdditionError(card,destination,''),eligibility.banReason(card));
  assert.throws(()=>store.addCard(store.createDeck(),card,destination),/Black Weakness Drill.*Banned/i);
 }
});

test('covers use current starting artwork and fall back when a selected card is removed',()=>{
 const byId=new Map(catalog.map(c=>[c.id,c]));
 const mp=catalog.find(c=>c.type==='Main Personality'),mastery=catalog.find(c=>c.type==='Mastery');
 const ally=catalog.find(c=>c.type==='Main Personality'&&c.id!==mp.id);
 const deck=store.createDeck();deck.personalities[0]={...store.snapshot(mp),image:'https://untrusted.test/image'};
 deck.mastery=store.snapshot(mastery);deck.cards=[{...store.snapshot(ally),qty:1}];
 assert.deepEqual(gallery.coverChoices(deck,byId).map(c=>c.id),[mp.id,mastery.id]);
 assert.equal(gallery.deckCover(deck,byId).image,mp.image);
 deck.coverCardId=mastery.id;assert.equal(gallery.deckCover(deck,byId).id,mastery.id);
 deck.mastery=null;assert.equal(gallery.deckCover(deck,byId).id,mp.id);
 deck.personalities.fill(null);assert.equal(gallery.deckCover(deck,byId),null);
});

test('all catalog Masteries resolve to a shared cover for their style',()=>{
 const styles=new Set();
 for(const card of catalog.filter(c=>c.type==='Mastery')){
  const image=gallery.masteryCoverImage(card);
  assert.equal(image,`/assets/deck-covers/${card.style.toLowerCase()}.webp`);
  if(styles.has(card.style))continue;
  const file=readFileSync(new URL('../public'+image,import.meta.url));
  assert.equal(file.toString('ascii',8,12),'WEBP');
  styles.add(card.style);
 }
 assert.equal(styles.size,7);
 assert.equal(gallery.masteryCoverImage({type:'Personality',style:'Red'}),null);
 assert.equal(gallery.masteryCoverImage({type:'Mastery',style:'Unlisted'}),null);
 assert.equal(gallery.masteryCoverImage(null),null);
});

test('gallery supports older decks without dates and sorts without mutating account order',()=>{
 const decks=[{id:'old',name:'Older deck'},{id:'b',name:'Beta',updatedAt:'2026-12-04T12:00:00Z'},{id:'a',name:'Alpha',updatedAt:'2026-12-03T12:00:00Z'}];
 assert.deepEqual(gallery.sortedDecks(decks).map(d=>d.id),['b','a','old']);
 assert.deepEqual(gallery.sortedDecks(decks,'name').map(d=>d.id),['a','b','old']);
 assert.deepEqual(decks.map(d=>d.id),['old','b','a']);
});

const buu = number => catalog.find(c => c.set === 'Majin Buu Saga' && c.number === String(number));
const gatefoldNumbers = [[159,160],[164,165],[169,170],[174,175],[187,188],[192,193],[197,198],[199,200]];

test('all eight Buu gatefolds add and remove as matching pairs from either face', async () => {
  for (const numbers of gatefoldNumbers) {
    for (const number of numbers) {
      const deck = store.createDeck();
      store.addCard(deck,buu(number));
      assert.deepEqual(deck.personalities.slice(0,2).map(c=>Number(c.number)),numbers);
      assert.equal(store.deckSize(deck),2);
      const shared = await decodeDeck(await encodeDeck(deck),catalog);
      assert.deepEqual(shared.personalities,deck.personalities);
      assert.doesNotThrow(()=>parseDeck({...store.exportDeck(deck),personalities:[...shared.personalities.slice(0,2),{id:'custom-level-three'}],cards:[{id:'test'}]}));
      store.removePersonality(deck,buu(number).level-1);
      assert.equal(store.deckSize(deck),0);
    }
  }
  for (const number of [154,155,179,183]) assert.equal(gatefolds.gatefoldPair(buu(number)),undefined);
});

test('pairing is atomic at the deck limit and preserves existing choices during repair',async()=>{
  const deck=store.createDeck();
  deck.cards=[{id:'custom',qty:84}];
  assert.throws(()=>store.addCard(deck,buu(198)),/85-card deck limit/);
  assert.ok(deck.personalities.every(c=>!c));
  deck.cards=[];
  deck.personalities[0]=store.snapshot(buu(199));
  const error=/Hi-Tech #197\/#198.*matching levels/;
  deck.personalities[1]=store.snapshot(buu(198));
  assert.throws(()=>eligibility.assertDeckEligible(deck),/matching levels/);
  await assert.rejects(decodeDeck(await encodeDeck(deck),catalog),/matching levels/);
  assert.throws(()=>parseDeck({...deck,personalities:[{id:buu(197).id},{id:buu(200).id},{id:'custom'}]}),error);
  const before=structuredClone(deck);
  assert.throws(()=>store.addCard(deck,buu(197)),/conflicting level/);
  assert.deepEqual(deck,before);
  store.removePersonality(deck,1);
  assert.equal(deck.personalities[0].number,'199');
  store.addCard(deck,buu(199));
  assert.deepEqual(deck.personalities.slice(0,2).map(c=>c.number),['199','200']);
  assert.throws(()=>store.addCard(deck,buu(200),'senseiDeck'),/Allies/);
});
