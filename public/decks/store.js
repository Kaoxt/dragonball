import {gatefoldPair, gatefoldLabel} from '../cards/gatefolds.js';
import {gtBackers} from '../cards/gt-backers.js';
import {isPersonality} from '../cards/card-types.js';
import {personalityMetadata, currentPersonalityStack, samePersonalityCharacter, personalityStackError} from '../cards/personality-identity.js';
import {deckAdditionError, startsInSenseiDeck} from './eligibility.js';
import {validPortraitId} from '../arena-portraits.js?v=20261228-avatars';

export const STORAGE_KEY = 'score-builder-v1';
export function createDeck() {
  return {id: crypto.randomUUID(), name: 'Untitled deck', visibility: 'private', advancement: 'anger', tokui: '', personalities: [null,null,null,null,null], mastery: null, sensei: null, backer: null, cards: [], senseiDeck: []};
}
export function readDecks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return {active: null, decks: []};
  const data = JSON.parse(raw);
  if (!Array.isArray(data.decks) || data.decks.some(d => !d || typeof d.id !== 'string' || typeof d.name !== 'string' || !Array.isArray(d.personalities) || !Array.isArray(d.cards) || !Array.isArray(d.senseiDeck))) throw new Error('Saved decks could not be read.');
  data.decks.forEach(refreshPersonalityMetadata);
  return data;
}
export function refreshPersonalityMetadata(deck) {
  deck.personalities = currentPersonalityStack(deck.personalities);
  for (const zone of ['cards','senseiDeck']) deck[zone] = deck[zone].map(card => ({...card, ...personalityMetadata(card)}));
  return deck;
}
export function snapshot(card) {
  return {id: card.id, name: card.name, image: card.image, type: card.type, number: card.number, set: card.set, ...(card.level ? {level:Number(card.level)} : {}), ...(card.pur != null ? {pur:card.pur === 'X' ? 'X' : Number(card.pur)} : {}), ...personalityMetadata(card)};
}
export function count(cards) { return cards.reduce((n,c) => n + (c.qty || 1), 0); }
export function exportDeck(deck) {
  const clean = c => {const current = {...c, ...personalityMetadata(c)};return {id:c.id, name:c.name, image:c.image, ...(current.pur !== undefined ? {pur:current.pur} : {}), ...(c.qty ? {qty:c.qty} : {})};};
  const personalities = currentPersonalityStack(deck.personalities).filter(Boolean);
  const avatarId = validPortraitId(personalities[0], deck.avatarId);
  return {name:deck.name, tokui:deck.tokui, advancement:deck.advancement ?? 'anger', ...(avatarId ? {avatarId} : {}), ...(deck.backer ? {backer:clean(deck.backer)} : {}), personalities:personalities.map(clean), mastery:deck.mastery ? clean(deck.mastery) : null, sensei:deck.sensei ? clean(deck.sensei) : null, cards:deck.cards.map(clean), senseiDeck:deck.senseiDeck.map(clean)};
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
export function removePersonality(deck, index) {
  const pair = gatefoldPair(deck.personalities[index]);
  if (!pair) { deck.personalities[index] = null; return; }
  deck.personalities = deck.personalities.map(card => pair.some(face => face.id === card?.id) ? null : card);
}

export function addCard(deck, card, destination = 'auto') {
  if (destination === 'auto' && startsInSenseiDeck(card)) destination = 'senseiDeck';
  if (destination === 'auto') destination = isPersonality(card) ? 'personalities' : card.type === 'Mastery' ? 'mastery' : card.type === 'Sensei' ? 'sensei' : 'cards';
  const error = deckAdditionError(card, destination, deck.tokui, deck);
  if (error) throw new Error(error);
  const c = snapshot(card);
  const pair = destination === 'personalities' && gatefoldPair(c);
  if(destination==='personalities'){
    if(!isPersonality(c))throw new Error('Only Personality cards can go in the starting stack.');
    if(!pair && deck.personalities.some(p=>p?.id===c.id))throw new Error('That Main Personality card is already in your starting stack.');
    const stackError=personalityStackError([...deck.personalities,c]);if(stackError)throw new Error(stackError);
    if([...deck.cards,...deck.senseiDeck].some(p=>samePersonalityCharacter(p,c)))throw new Error('Your Main Personality cannot also be an Ally. Remove its cards from the Life or Sensei Deck first.');
  }else if(isPersonality(c)&&deck.personalities.some(p=>samePersonalityCharacter(p,c))){
    throw new Error('Your Main Personality cannot also be added to the Life or Sensei Deck.');
  }
  if (pair) {
    const missing = pair.filter(face => deck.personalities[face.level - 1]?.id !== face.id);
    if (!missing.length) throw new Error(gatefoldLabel(pair) + ' is already in your starting stack.');
    for (const face of missing) {
      if (deck.personalities[face.level - 1] || deck.personalities.some(p => p?.id === face.id)) {
        throw new Error(gatefoldLabel(pair) + ' needs levels 1 and 2 together. Remove the conflicting level first.');
      }
    }
    if (deckSize(deck) + missing.length > deckLimit(deck)) throw new Error('Both Hi-Tech levels must fit within the ' + deckLimit(deck) + '-card deck limit.');
    for (const face of missing) deck.personalities[face.level - 1] = snapshot(face);
    return;
  }
  const addsStarting=destination==='personalities'?!deck.personalities[c.level?c.level-1:deck.personalities.findIndex(x=>!x)]:['mastery','sensei'].includes(destination)&&!deck[destination];
  if((destination==='cards'||addsStarting)&&deckSize(deck)>=deckLimit(deck))throw new Error(`Deck limit is ${deckLimit(deck)} cards including Main Personality levels, Mastery and Sensei. Remove a card first.`);
  if (destination === 'personalities') {
    const index = c.level ? c.level - 1 : deck.personalities.findIndex(x=>!x);
    if (index < 0 || index > (gtBackers.supportsSixthLevel(deck, card) ? 5 : 4)) throw new Error('No compatible personality slot is available. Remove a level first.');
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
