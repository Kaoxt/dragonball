import {gtBackers} from '../cards/gt-backers.js';
import {isPersonality} from '../cards/card-types.js';
import {deckAdditionError} from './eligibility.js';

export const STORAGE_KEY = 'score-builder-v1';
export function createDeck() {
  const now = new Date().toISOString();
  return {id: crypto.randomUUID(), name: 'Untitled deck', visibility: 'private', coverCardId: null, createdAt: now, updatedAt: now, tokui: '', personalities: [null,null,null,null,null], mastery: null, sensei: null, backer: null, cards: [], senseiDeck: []};
}
export function readDecks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return {active: null, decks: []};
  const data = JSON.parse(raw);
  if (!Array.isArray(data.decks) || data.decks.some(d => !d || typeof d.id !== 'string' || typeof d.name !== 'string' || !Array.isArray(d.personalities) || !Array.isArray(d.cards) || !Array.isArray(d.senseiDeck))) throw new Error('Saved decks could not be read.');
  return data;
}
export function snapshot(card) {
  return {id: card.id, name: card.name, image: card.image, type: card.type, number: card.number, set: card.set, ...(card.level ? {level:Number(card.level)} : {}), ...(card.pur !== undefined ? {pur:card.pur === 'X' ? 'X' : Number(card.pur)} : {})};
}
export function count(cards) { return cards.reduce((n,c) => n + (c.qty || 1), 0); }
export function exportDeck(deck) {
  const clean = c => ({id:c.id, name:c.name, image:c.image, ...(c.pur !== undefined ? {pur:c.pur} : {}), ...(c.qty ? {qty:c.qty} : {})});
  return {name:deck.name, tokui:deck.tokui, ...(deck.backer ? {backer:clean(deck.backer)} : {}), personalities:deck.personalities.filter(Boolean).map(clean), mastery:deck.mastery ? clean(deck.mastery) : null, sensei:deck.sensei ? clean(deck.sensei) : null, cards:deck.cards.map(clean), senseiDeck:deck.senseiDeck.map(clean)};
}
export const deckLimit = deck => deck.tokui.toLowerCase() === 'namekian' ? 90 : 85;
export const deckSize = deck => count(deck.cards) + deck.personalities.filter(Boolean).length + Number(!!deck.mastery) + Number(!!deck.sensei);
export function removalTarget(deck,card,destination='auto'){
 const zones=destination==='auto'?['personalities','mastery','sensei','cards','senseiDeck']:[destination];
 for(const zone of zones){
  if(zone==='personalities'){const index=deck.personalities.findLastIndex(c=>c?.id===card.id);if(index>=0)return {zone,card:deck.personalities[index],index};}
  else if(zone==='mastery'||zone==='sensei'){if(deck[zone]?.id===card.id)return {zone,card:deck[zone]};}
  else if(zone==='cards'||zone==='senseiDeck'){const found=deck[zone].find(c=>c.id===card.id);if(found)return {zone,card:found};}
 }
 return null;
}
export function selectBacker(deck, card, backers = gtBackers) {
  const canonical = card ? backers.current(card) : null;
  if (card && !canonical) throw new Error('Choose a Backer from the current collection.');
  const next = {...deck,backer:canonical};
  backers.validateDeck(next);
  deck.backer = canonical ? snapshot(canonical) : null;
}
export function addCard(deck, card, destination = 'auto') {
  if (destination === 'auto') destination = isPersonality(card) ? 'personalities' : card.type === 'Mastery' ? 'mastery' : card.type === 'Sensei' ? 'sensei' : 'cards';
  const error = deckAdditionError(card, destination, deck.tokui);
  if (error) throw new Error(error);
  const c = snapshot(card);
  const character=name=>String(name||'').trim().toLowerCase();
  if(destination==='personalities'){
    if(!isPersonality(c))throw new Error('Only Personality cards can go in the starting stack.');
    if(deck.personalities.some(p=>p?.id===c.id))throw new Error('That Main Personality card is already in your starting stack.');
    if(deck.personalities.some(p=>p&&character(p.name)!==character(c.name)))throw new Error('Use one character for all Main Personality levels. Remove the other character first.');
    if([...deck.cards,...deck.senseiDeck].some(p=>isPersonality(p)&&character(p.name)===character(c.name)))throw new Error('Your Main Personality cannot also be an Ally. Remove its cards from the Life or Sensei Deck first.');
  }else if(isPersonality(c)&&deck.personalities.some(p=>p&&character(p.name)===character(c.name))){
    throw new Error('Your Main Personality cannot also be added to the Life or Sensei Deck.');
  }
  const addsStarting=destination==='personalities'?!deck.personalities[c.level?c.level-1:deck.personalities.findIndex(x=>!x)]:['mastery','sensei'].includes(destination)&&!deck[destination];
  if((destination==='cards'||addsStarting)&&deckSize(deck)>=deckLimit(deck))throw new Error(`Deck limit is ${deckLimit(deck)} cards including Main Personality levels, Mastery and Sensei. Remove a card first.`);
  if (destination === 'personalities') {
    const index = c.level ? c.level - 1 : deck.personalities.findIndex(x=>!x);
    if (index < 0 || index > (gtBackers.isHiTech(card) || gtBackers.needsBacker(deck) ? 5 : 4)) throw new Error('No compatible personality slot is available. Remove a level first.');
    if (deck.personalities[index]) throw new Error(`Level ${index+1} is filled. Remove it before adding a different personality.`);
    deck.personalities[index] = c;
  } else if (destination === 'mastery' || destination === 'sensei') {
    if (deck[destination] && deck[destination].id !== c.id) throw new Error(`Remove the current ${destination} before adding another.`);
    deck[destination] = c;
  } else {
    if (!['cards','senseiDeck'].includes(destination)) throw new Error('Choose a deck area.');
    if (count(deck[destination]) >= 90) throw new Error('The Sensei Deck has reached the tabletop limit of 90 cards. Check your Sensei’s printed capacity.');
    const entry = deck[destination].find(x=>x.id === c.id);
    if (entry) entry.qty++; else deck[destination].push({...c,qty:1});
  }
}
