import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {personalityCharacter, personalityStackError} from '../public/cards/personality-identity.js';
import {createDeck, addCard, snapshot, exportDeck, refreshPersonalityMetadata} from '../public/decks/store.js';
import {parseDeck} from '../public/game.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
const get=(set,number)=>catalog.find(card=>card.set===set&&String(card.number)===String(number));

test('all 49 Saiyan levels and PUR values match retained printed-card records',()=>{
 const sources=['051-100','101-150','151-170','171-220','221-250-promos'].flatMap(batch=>JSON.parse(readFileSync(new URL(`../tools/card-corrections/v3-saiyan-${batch}/cards.json`,import.meta.url))));
 const personalities=catalog.filter(card=>card.set==='Saiyan Saga'&&card.type==='Main Personality');
 assert.equal(personalities.length,49);
 for(const card of personalities){
  const source=sources.find(row=>(row.site_id||row.id)===card.id);assert.ok(source,card.id);
  assert.equal(card.level,source.level,card.id);assert.equal(card.pur,source.pur,card.id);
 }
});

test('new and older Saiyan decks use printed level order and Arena PUR',()=>{
 const deck=createDeck();
 for(const number of [160,158,159])addCard(deck,get('Saiyan Saga',number));
 assert.deepEqual(deck.personalities.slice(0,3).map(c=>c.number),['158','159','160']);
 addCard(deck,get('Saiyan Saga',1));
 const legacy={...deck,personalities:[159,160,158].map(number=>({id:get('Saiyan Saga',number).id,name:'Goku',pur:1}))};
 const before=structuredClone(legacy);
 const parsed=parseDeck(legacy);
 assert.deepEqual(parsed.personalities.map(c=>c.pur),[1,2,3]);
 assert.deepEqual(parsed.personalities.map(c=>c.id),deck.personalities.filter(Boolean).map(c=>c.id));
 assert.deepEqual(legacy,before);
 assert.deepEqual(parseDeck(exportDeck(deck)).personalities.map(c=>c.pur),[1,2,3]);
 const saved={...legacy,personalities:[...legacy.personalities,null,null]};refreshPersonalityMetadata(saved);
 assert.deepEqual(saved.personalities.slice(0,3).map(c=>c.pur),[1,2,3]);
 assert.deepEqual(saved.personalities.slice(0,3).map(c=>c.level),[1,2,3]);
});

test('refresh preserves duplicate-level cards for repair and never silently discards one',()=>{
 const deck=createDeck();deck.personalities=[snapshot(get('Saiyan Saga',158)),snapshot(get('Saiyan Saga',179)),null,null,null];
 const ids=deck.personalities.filter(Boolean).map(c=>c.id);refreshPersonalityMetadata(deck);
 assert.deepEqual(deck.personalities.filter(Boolean).map(c=>c.id),ids);
 deck.personalities[2]=snapshot(get('Saiyan Saga',160));deck.cards=[snapshot(get('Saiyan Saga',1))];
 assert.throws(()=>parseDeck(exportDeck(deck)),/consecutive Main Personality levels/);
});

test('descriptive titles and older naming variants share a character without merging distinct characters',()=>{
 for(const [set,a,b] of [['Majin Buu Saga',156,157],['Babidi Saga',70,71],['Fusion Saga',100,101]]){
  const deck=createDeck();assert.doesNotThrow(()=>{addCard(deck,get(set,a));addCard(deck,get(set,b));});
  assert.equal(personalityStackError(deck.personalities),'');
 }
 for(const [name,expected] of [['Super Saiyan Goku','goku'],['Goku On Namek','goku'],['Frieza the Master','frieza'],['Captain Ginyu Changes','captain ginyu'],['Kid Buu, Majin Buu','majin buu'],['Super Android 13','android 13']])assert.equal(personalityCharacter({type:'Personality',name}),expected);
 for(const [a,b] of [['Goku','Gohan'],['Vegeta','Majin Vegeta'],['Goten','Gotenks'],['Cell Jr. 1','Cell Jr. 2'],['Majin Buu',"Majin Buu's Kamikaze Ghost"]])assert.notEqual(personalityCharacter({type:'Personality',name:a}),personalityCharacter({type:'Personality',name:b}));
});

test('same-character Allies are rejected in both directions, including stale titles and imports',async()=>{
 const mp=get('Majin Buu Saga',156),ally={...get('Majin Buu Saga',157),name:'A stale or forged title'};
 for(const zone of ['cards','senseiDeck']){
  const deck=createDeck();addCard(deck,mp);assert.throws(()=>addCard(deck,ally,zone),/Main Personality cannot also/);
  const reverse=createDeck();addCard(reverse,ally,zone);assert.throws(()=>addCard(reverse,mp),/Main Personality cannot also/);
 }
 const deck=createDeck();for(const n of [156,157,158])addCard(deck,get('Majin Buu Saga',n));addCard(deck,get('Saiyan Saga',1));deck.cards.push(snapshot(ally));
 assert.throws(()=>parseDeck(exportDeck(deck)),/Main Personality cannot also/);
 // An invalid older image code remains editable, but cannot bypass Arena validation.
 const imported=await decodeDeck(await encodeDeck(deck),catalog);
 assert.throws(()=>parseDeck(exportDeck(imported)),/Main Personality cannot also/);
});

test('Kid Trunks and Trunks remain separate except for the printed Kid Buu level-one permission',()=>{
 const kid=get('Kid Buu Saga',53),trunks=catalog.find(c=>c.name==='Super Saiyan Trunks');assert.ok(kid&&trunks);
 assert.equal(personalityStackError([kid,trunks]),'');
 assert.match(personalityStackError([get('World Games Saga',178),trunks]),/one character/);
});

test('Yakon X, zero PUR and unknown custom cards retain their supported values',()=>{
 const base=createDeck();base.cards=[snapshot(get('Saiyan Saga',1))];
 base.personalities=[70,71,105].map(n=>snapshot(get('Babidi Saga',n)));
 assert.deepEqual(parseDeck(exportDeck(base)).personalities.map(c=>c.pur),['X','X','X']);
 const custom={personalities:[1,2,3].map(n=>({id:'custom-'+n,pur:n===1?0:4})),cards:[{id:'custom-attack'}]};
 assert.deepEqual(parseDeck(custom).personalities.map(c=>c.pur),[0,4,4]);
});
