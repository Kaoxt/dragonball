import {catalog} from './cards/catalog.js';
import {isPersonality} from './cards/card-types.js';
import {personalityMetadata} from './cards/personality-identity.js';
import {requiresFusion} from './decks/eligibility.js?v=20261228-table-fixes';

const byId = new Map(catalog.map(card => [card.id, card]));
export const formats = {
  expanded: {name:'Expanded', detail:'Z and GT cards. Reorder the top 6, draw 3 and keep 2.'},
  z: {name:'Z Focused', detail:'Z cards only. Draw 3 and keep 1 at the end of the turn.'},
  gt: {name:'GT Focused', detail:'GT cards only. Reorder the top 6, draw 3 and keep 2.'}
};
export const gtRules = format => format === 'expanded' || format === 'gt';

// Use the published printing, never the game label supplied in a deck file.
// Early Z records predate the catalog's explicit game field.
export function validateFormat(deck, format) {
  if (format == null) return; // A table saved before the format selector.
  if (!Object.hasOwn(formats, format)) throw new Error('Choose Z Focused, Expanded or GT Focused.');
  const allies = [...deck.cards, ...deck.senseiDeck];
  if (format !== 'expanded') {
    for (const card of [...deck.personalities, deck.mastery, deck.sensei, deck.backer, ...allies]) {
      if (!card) continue;
      const printed = byId.get(card.id);
      if (!printed || (printed.game === 'Dragon Ball GT') !== (format === 'gt')) {
        throw new Error(`${card.name} is not eligible for ${formats[format].name}. Choose a matching deck or play Expanded.`);
      }
    }
  }
  const limit = gtRules(format) ? 2 : deck.personalities.length - 2;
  for (const card of allies) {
    if (isPersonality(byId.get(card.id)) && !requiresFusion(card) && personalityMetadata(card).level > limit)
      throw new Error(`${card.name} exceeds the level ${limit} Ally limit for this ${formats[format].name} deck.`);
  }
}
