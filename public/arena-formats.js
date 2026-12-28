import {catalog} from './cards/catalog.js';
import {dragonBallKey} from './dragon-ball-effects.js';
import {isPersonality} from './cards/card-types.js';
import {cardRules, namedForPersonality} from './card-rules.js?v=20261228-regional-deck';
import {personalityCharacter, personalityMetadata} from './cards/personality-identity.js';
import {requiresFusion} from './decks/eligibility.js?v=20261228-regional-deck';

const byId = new Map(catalog.map(card => [card.id, card]));
export const formats = {
  expanded: {name:'Expanded', detail:'Z and GT cards. Reorder the top 6, draw 3 and keep 2.'},
  z: {name:'Z Focused', detail:'Z cards only. Draw 3 and keep 1 at the end of the turn.'},
  gt: {name:'GT Focused', detail:'GT cards only. Reorder the top 6, draw 3 and keep 2.'}
};
export const gtRules = format => format === 'expanded' || format === 'gt';

// Classify the published printing. A saved deck cannot override its set, rules or game.
// The Tuff Enuff series and restricted promos from other sets are both excluded.
export function formatError(card, format) {
  const printed = byId.get(card.id);
  if (!printed) return 'Unrecognized card in ' + formats[format].name + ': ' + (card.name || card.id);
  const rules = cardRules(printed), restriction = printed.formatRestriction || '';
  if (printed.set === 'Tuff Enuff' || /Tuff Enuff/i.test(restriction) || /\bTuff Enuff(?:, and Goku)? only\b/i.test(rules))
    return printed.name + ' is a Tuff Enuff card and cannot be used in Arena.';
  if (format !== 'expanded' && ((printed.game === 'Dragon Ball GT') !== (format === 'gt') ||
      /\bExpanded(?: format)? only\b/i.test(rules + ' ' + restriction)))
    return printed.name + ' is not eligible for ' + formats[format].name + '. Choose a matching deck or play Expanded.';
  if (format === 'expanded' && /\bFocused format only\b/i.test(rules + ' ' + restriction))
    return printed.name + ' is only eligible for ' + (printed.game === 'Dragon Ball GT' ? 'GT' : 'Z') + ' Focused.';
  return '';
}

function copyLimit(card, mp) {
  if (card.type === 'Dragon Ball') return 1;
  if (isPersonality(card)) {
    const ally = personalityCharacter(card);
    if (ally.startsWith('cell jr.') && personalityCharacter(mp) !== 'cell')
      throw new Error('Cell Jr. can only be an Ally when Cell is your Main Personality.');
    return ally === 'saibaimen' || ally.startsWith('cell jr.') ? 3 : 1;
  }
  const printed = cardRules(card).match(/(?:^|[.!?]\s*)\(?limit (\d+) per deck\b(?: unless ([^.]+))?/i);
  const standard = namedForPersonality(mp, card) ? 4 : 3;
  if (!printed) return standard;
  if (printed[2]) {
    // Style exceptions are checked against the combined piles by assertDeckEligible.
    if (/Tokui/i.test(printed[2])) return standard;
    const character = personalityCharacter(mp).replace(/\.$/, '');
    const exception = printed[2].toLowerCase().replace(/^your (?:main personality|mp) is | is your mp$/g, '');
    if (character && exception === character) return standard;
  }
  return Number(printed[1]);
}

export function validateFormat(deck, format) {
  if (format == null) return; // Saved rooms predating the format selector.
  if (!Object.hasOwn(formats, format)) throw new Error('Choose Z Focused, Expanded or GT Focused.');
  const piles = [...deck.cards, ...(deck.senseiDeck || [])];
  for (const card of [...deck.personalities, deck.mastery, deck.sensei, deck.backer, ...piles]) {
    if (!card) continue;
    const reason = formatError(card, format);
    if (reason) throw new Error(reason);
  }
  if (deck.personalities.some(c => !isPersonality(byId.get(c.id)))) throw new Error('The starting stack requires Personality cards.');
  for (const [slot,type] of [['mastery','Mastery'],['sensei','Sensei']]) {
    if (deck[slot] && byId.get(deck[slot].id).type !== type) throw new Error('The ' + type + ' slot requires a ' + type + ' card.');
  }
  for (const card of deck.cards) {
    const printed = byId.get(card.id);
    if (printed.senseiDeckOnly || /\bSensei Deck only\b/i.test(cardRules(printed)))
      throw new Error(printed.name + ' must start in the Sensei Deck.');
  }
  const count = deck.cards.length + deck.personalities.length + Number(!!deck.mastery) + Number(!!deck.sensei);
  const mp = deck.personalities[0];
  const namekian = deck.tokui?.toLowerCase() === 'namekian';
  if (namekian && !/^(piccolo|nail|cell|lord slug|dende|guru|cell jr\. [12]|pikkon)$/.test(personalityCharacter(mp)))
    throw new Error('Your Main Personality cannot declare a Namekian Tokui-Waza.');
  const max = namekian ? 90 : 85;
  if (count < 50 || count > max)
    throw new Error(formats[format].name + ' requires 50–' + max + ' cards including starting cards. This deck has ' + count + '. The Sensei Deck is separate.');
  const limit = gtRules(format) ? 2 : deck.personalities.length - 2;
  const counts = new Map();
  let ballSet;
  for (const card of piles) {
    const printed = byId.get(card.id);
    if (isPersonality(printed) && !requiresFusion(card) && personalityMetadata(printed).level > limit)
      throw new Error(printed.name + ' exceeds the level ' + limit + ' Ally limit for this ' + formats[format].name + ' deck.');
    if (['Mastery','Sensei'].includes(printed.type)) throw new Error(printed.name + ' belongs in its starting slot.');
    let key = isPersonality(printed) ? printed.id : printed.name;
    if (printed.type === 'Dragon Ball') {
      key = dragonBallKey(key);
      const set = key.replace(/ \d+$/, '');
      if (ballSet && ballSet !== set) throw new Error('All Dragon Balls must belong to the same set.');
      ballSet = set;
    }
    const copies = counts.get(key) || {count:0, limit:Infinity};
    copies.count++;
    copies.limit = Math.min(copies.limit, copyLimit(printed,mp));
    counts.set(key,copies);
    if (copies.count > copies.limit)
      throw new Error(printed.name + ' is limited to ' + copies.limit + ' across the Life Deck and Sensei Deck combined.');
  }
}
