import {gtBackers} from '../cards/gt-backers.js';
import {selectBacker} from './store.js';

// Offer existing copies first. A Sensei Deck entry can be the Backer in a
// deck list. Life Deck copies are ordinary cards unless explicitly moved.
export function backerOptions(deck) {
  const moves = [], standalone = [];
  for (const card of gtBackers.choices(deck)) {
    const same = entry => entry.id === card.id;
    const selected = deck.backer?.id === card.id;
    if (!selected && deck.senseiDeck.some(same)) {
      moves.push({value:card.id, card, source:'senseiDeck', label:'Move ' + card.name + ' from Sensei Deck'});
    } else {
      standalone.push({value:card.id, card, label:card.name + ' · ' + card.set + ' #' + card.number});
    }
    if (!selected && deck.cards.some(same)) {
      moves.push({value:'cards:' + card.id, card, source:'cards', label:'Move ' + card.name + ' from Life Deck'});
    }
  }
  return [...moves, ...standalone];
}

// An ordinary copy can become the MP Backer. Validate the entire stack before
// moving one copy, leaving other copies (including the other pile) playable.
export function moveToBacker(deck, card, zone) {
  const entry = ['senseiDeck','cards'].includes(zone) && deck[zone].find(c => c.id === card.id);
  if (!entry) throw new Error('Choose a card in the Life or Sensei Deck.');
  selectBacker(deck, entry);
  if (entry.qty > 1) entry.qty--;
  else deck[zone].splice(deck[zone].indexOf(entry), 1);
}
