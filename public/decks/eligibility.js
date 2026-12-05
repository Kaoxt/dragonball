import {catalog} from '../cards/catalog.js';
import {isPersonality} from '../cards/card-types.js';
import {samePersonalityCharacter, personalityStackError} from '../cards/personality-identity.js';

const byId = new Map(catalog.map(card => [card.id, card]));
const allyZones = ['cards', 'senseiDeck'];
export const HI_TECH_ALLY_ERROR = 'Hi-Tech Personality cards cannot be used as Allies. Add them to the Main Personality stack instead.';

export function isHiTechPersonality(card) {
  // Saved snapshots and arena exports may omit rarity or contain stale type data.
  const current = byId.get(card?.id) || card;
  return isPersonality(current) && (!!current.gtHiTech || /hi(?:gh)?[\s-]?tech/i.test(current.rarity || '') || /(?:^|-)ht(?:-|$)/i.test(current.id || ''));
}
export const blocksHiTechAlly = (card, destination) => allyZones.includes(destination) && isHiTechPersonality(card);
export function hiTechAllies(deck) {
  return allyZones.flatMap(zone => (Array.isArray(deck?.[zone]) ? deck[zone] : []).filter(isHiTechPersonality).map(card => ({card, zone})));
}
export function assertNoHiTechAllies(deck) {
  if (hiTechAllies(deck).length) throw new Error(HI_TECH_ALLY_ERROR);
}
export function assertNoHiTechAllyAdditions(deck, previous) {
  const quantities = value => {
    const counts = new Map();
    for (const {card, zone} of hiTechAllies(value)) {
      const key = `${zone}:${card.id}`;
      counts.set(key, (counts.get(key) || 0) + (card.qty || 1));
    }
    return counts;
  };
  // Keep old decks editable so owners can remove invalid Allies without data loss.
  const before = quantities(previous);
  for (const [key, quantity] of quantities(deck)) {
    if (quantity > (before.get(key) || 0)) throw new Error(HI_TECH_ALLY_ERROR);
  }
}

export function banReason(card) {
  const current = byId.get(String(card?.id ?? '').trim());
  return current?.banned ? current.banReason || (current.name + ' is banned from decks.') : '';
}

function tokuiRestriction(card, zone, tokui) {
  const current = byId.get(String(card?.id ?? '').trim());
  const rule = current?.deckRestrictions;
  if (!rule?.zones.includes(zone)) return '';
  const declared = String(tokui || '').trim().toLowerCase();
  const style = rule.disallowedTokuiWaza.find(value => value.toLowerCase() === declared);
  return style ? `${current.name} cannot be in the ${zone === 'senseiDeck' ? 'Sensei Deck' : 'Life Deck'} with a declared ${style} Tokui-Waza.` : '';
}

export function assertTokuiRestrictions(deck, tokui = deck.tokui) {
  for (const zone of allyZones) {
    for (const card of deck[zone] || []) {
      const reason = tokuiRestriction(card, zone, tokui);
      if (reason) throw new Error(reason);
    }
  }
}

export function deckAdditionError(card, destination, tokui) {
  const banned=banReason(card);
  if(banned)return banned;
  if(destination==='personalities'&&!isPersonality(card))return 'Only Personality cards can go in the starting stack.';
  if(destination==='mastery'&&card?.type!=='Mastery')return 'Only Mastery cards can go in the Mastery slot.';
  if(destination==='sensei'&&card?.type!=='Sensei')return 'Only Sensei cards can go in the Sensei slot.';
  return (blocksHiTechAlly(card, destination) ? HI_TECH_ALLY_ERROR : '') ||
    tokuiRestriction(card, destination === 'auto' ? 'cards' : destination, tokui);
}

export function assertNoBannedCards(deck) {
  const cards = [...(deck.personalities || []), deck.mastery, deck.sensei, ...(deck.cards || []), ...(deck.senseiDeck || [])];
  for (const card of cards) {
    const reason = banReason(card);
    if (reason) throw new Error(reason);
  }
}

export function assertDeckEligible(deck) {
  assertNoBannedCards(deck);
  assertNoHiTechAllies(deck);
  assertTokuiRestrictions(deck);
}

export function assertPersonalityCharacters(deck) {
  const error=personalityStackError(deck.personalities);if(error)throw new Error(error);
  if(allyZones.some(zone=>(deck[zone]||[]).some(card=>(deck.personalities||[]).some(mp=>samePersonalityCharacter(mp,card)))))throw new Error('Your Main Personality cannot also be an Ally in the Life or Sensei Deck.');
}

