import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../public/cards/catalog.js';
import {cardViewImage,isLandscapeCard,thumbnailLayout} from '../public/cards/card-view.js';
import {cardTypeLabel,isPersonality} from '../public/cards/card-types.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import * as gatefolds from '../public/cards/gatefolds.js';
import {renderGatefoldDetail, renderPersonalityRules} from '../public/cards/gatefold-detail.js';
import {decodeDeck,encodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import {characterHTML} from '../public/arena-character.js';
import {prepareStartingPersonality} from '../public/arena-setup-rules.js';
import {powerChart} from '../public/personality-power.js';
import * as eligibility from '../public/decks/eligibility.js';
import * as personalityIdentity from '../public/cards/personality-identity.js';
import * as store from '../public/decks/store.js';
import * as backerOptions from '../public/decks/backer-options.js';
import * as gallery from '../public/decks/gallery.js';
import {deckFormatLabel} from '../public/decks/format.js';
import {deckAvatars} from '../public/decks/avatars.js';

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
 const context=vm.createContext({...gatefolds,renderGatefoldDetail,renderPersonalityRules,...store,...backerOptions,...eligibility,...personalityIdentity,...gallery,deckFormatLabel,deckAvatars,portrait:avatar=>Object.assign(new Element('img'),{src:avatar.portrait}),catalog,cardViewImage,isLandscapeCard,thumbnailLayout,cardTypeLabel,gtBackers,document,navigator:{},history:{pushState(){}},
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

test('avatar choices use the first canonical MP and ignore legacy covers, URLs and other characters',()=>{
 const card=id=>store.snapshot(catalog.find(c=>c.id===id));
 const deck=store.createDeck();
 deck.mastery=card('trunks-144-red-style-mastery');
 deck.coverCardId=deck.mastery.id;
 deck.cards=[{...card('saiyan-158-goku'),qty:1}];
 assert.equal(deckAvatars(deck).selected,null);
 deck.personalities[2]={...card('saiyan-160-goku'),name:'Vegeta',image:'https://untrusted.test/image'};
 deck.avatarId='https://untrusted.test/image';
 const {choices,selected}=deckAvatars(deck);
 assert.equal(selected.character,'goku');
 assert.equal(selected.id,'goku');
 assert.ok(choices.every(c=>c.portrait.startsWith('/arena/portraits/')));
 assert.equal(new Set(choices.map(c=>c.id)).size,choices.length);
 for(const id of ['goku-ssj-z','goku-ssj-gt','goku-ssj3-z','goku-ssj4-gt']){
  deck.avatarId=id;
  assert.equal(deckAvatars(deck).selected.id,id);
 }
 deck.personalities[0]={...card('saiyan-158-goku'),id:'unknown'};
 assert.equal(deckAvatars(deck).selected,null);
 deck.personalities[0]=card('saiyan-184-vegeta-lvl-1-ht');
 assert.equal(deckAvatars(deck).selected.character,'vegeta');
 deck.personalities.fill(null);
 assert.equal(deckAvatars(deck).selected,null);
});

test('builder persists an avatar with its deck and clears it when the last MP is removed',async()=>{
 const deck=store.createDeck();
 deck.personalities[0]=store.snapshot(catalog.find(c=>c.id==='saiyan-158-goku'));
 const {elements}=await builder(deck);
 elements['choose-cover'].click();
 const choices=elements['cover-options'].children;
 assert.equal(choices.filter(c=>c['aria-pressed']==='true').length,1);
 choices[1].click();
 assert.equal(deck.avatarId,deckAvatars(deck).choices[1].id);
 assert.equal(elements['cover-dialog'].open,false);
 elements.personalities.children[0].children[1].children[1].children[0].click();
 assert.equal(Object.hasOwn(deck,'avatarId'),false);
 elements['choose-cover'].click();
 assert.equal(elements['cover-empty'].hidden,false);
 assert.equal(elements['cover-options'].children.length,0);
});

test('deck format uses printed IDs in every zone, including older decks without a format',()=>{
 const deck=store.createDeck();
 const z={id:'saiyan-158-goku',game:'Dragon Ball GT'};
 const gt={id:'baby-015-black-combat-defense',game:'Dragon Ball Z'};
 assert.equal(deckFormatLabel(deck),'');
 deck.cards=[gt];
 assert.equal(deckFormatLabel(deck),'Focused GT');
 deck.cards=[z];
 assert.equal(deckFormatLabel({...deck,format:'Focused GT'}),'Focused Z');
 assert.equal(deckFormatLabel({...deck,advancement:'discard'}),'Expanded');
 for(const slot of ['mastery','sensei','backer','personalities','senseiDeck']){
  const value=['personalities','senseiDeck'].includes(slot)?[gt]:gt;
  assert.equal(deckFormatLabel({...deck,[slot]:value}),'Expanded',slot);
 }
 deck.cards=[{id:'super-17-op32-terrible-torture-tour'}];
 assert.equal(deckFormatLabel(deck),'Expanded');
 deck.cards=[{id:'baby-172-sugoro-shapeshifter'}];
 assert.equal(deckFormatLabel(deck),'Focused GT');
 deck.cards.push(z);
 assert.equal(deckFormatLabel(deck),'','Focused-only card in a mixed list');
 for(const id of ['unknown','tuff-enuff-tf1-black-smackdown']){
  assert.equal(deckFormatLabel({...deck,cards:[z,{id}]}),'');
 }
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

test('every complete Main Personality stack has alternate avatars that survive QR sharing and appear in Arena HD', async () => {
 const characters = Object.groupBy(catalog.filter(isPersonality), personalityIdentity.personalityCharacter);
 const attack = catalog.find(c => c.type === 'Physical Combat' && !c.banned);
 let complete = 0;
 for (const [name, cards] of Object.entries(characters)) {
  // Prefer regular printings so a GT Hi-Tech backer is not required for a QR round trip.
  const stack = [1, 2, 3].map(level => cards.find(c => Number(c.level) === level && !c.gtHiTech)
    ?? cards.find(c => Number(c.level) === level));
  if (!stack.every(Boolean)) continue;
  complete++;
  const deck = store.createDeck();
  deck.personalities.splice(0, 3, ...stack.map(store.snapshot));
  store.addCard(deck, attack);
  const {choices} = deckAvatars(deck);
  assert.ok(choices.length >= 2, 'Missing alternate avatar for ' + name);
  assert.equal(new Set(choices.map(c => c.label)).size, choices.length, name);
  for (const {id, portrait} of choices) {
   deck.avatarId = id;
   const restored = await decodeDeck(await encodeDeck(deck), catalog);
   assert.equal(restored.avatarId, id, name);
   const {selected} = deckAvatars(restored);
   assert.equal(selected.portrait, portrait, name);
   assert.equal(selected.hdPortrait, '/arena/portraits/hd/' + id + '.webp', name);
   const arena = parseDeck(store.exportDeck(restored));
   assert.equal(arena.avatarId, id, name);
   prepareStartingPersonality(arena);
   assert.deepEqual(powerChart(arena.personalities[0]), powerChart(stack[0]), name);
   const markup = characterHTML({...arena, level:3}, () => assert.fail('Unexpected card crop for ' + name), {hd:true});
   assert.ok(markup.includes(`src="${selected.hdPortrait}"`), name);
  }
 }
 assert.ok(complete >= 93, 'Expected coverage of at least 93 full Main Personality stacks');
});

test('every catalog personality and selectable form has a transparent thumbnail and versus portrait', async () => {
 const {portraitChoices, portraitCharacter, portraitUrl, validPortraitId} = await import('../public/arena-portraits.js');
 const checked = new Set(), owners = new Map(), fingerprints = new Map();
 for (const card of catalog.filter(isPersonality)) {
  const name = portraitCharacter(card);
  const choices = portraitChoices(card);
  assert.ok(choices.length, card.id);
  assert.equal(portraitUrl(name), choices[0].url);
  assert.equal(portraitUrl(name, '../other'), choices[0].url);
  assert.equal(new Set(choices.map(c => c.id)).size, choices.length);
  for (const {id, label, url} of choices) {
   assert.ok(label.trim());
   assert.equal(validPortraitId(card, id), id);
   assert.equal(portraitUrl(name, id), url);
   if (checked.has(id)) continue;
   checked.add(id);
   for (const [path, size] of [[url, 240], [portraitUrl(name, id, {hd:true}), 512]]) {
    assert.match(path, /^\/arena\/portraits\/(hd\/)?[a-z0-9-]+\.webp$/);
    assert.ok(!owners.has(path), path);
    owners.set(path, id);
    const bytes = readFileSync(new URL('../public'+path, import.meta.url));
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert.ok(!fingerprints.has(digest), path + ' duplicates ' + fingerprints.get(digest));
    fingerprints.set(digest, path);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', path);
    assert.ok(bytes[20] & 0x10, 'Alpha channel required for ' + path);
    assert.equal(bytes.readUIntLE(24, 3)+1, size, path);
    assert.equal(bytes.readUIntLE(27, 3)+1, size, path);
   }
  }
 }
});
