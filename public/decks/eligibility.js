import {gatefoldStackError} from '../cards/gatefolds.js';
import {cardRules} from '../card-rules.js';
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

const tokuiCopyExceptions = new Map([
  ['shadow-dragon-237-brutal-knock-back', 'Blue'],
  ['shadow-dragon-239-majin-destruction', 'Red'],
  ['shadow-dragon-240-maniacal-blinding-slash', 'Orange'],
  ['shadow-dragon-241-moment-of-distress', 'Saiyan'],
  ['shadow-dragon-243-paparrapa', 'Black']
]);

// Black Scout Maneuver shares its printed limit with the Androids printing.
const blackLimits = new Map(catalog.filter(c => c.deckLimitUnlessBlackTokuiWaza)
  .map(c => [c.name, c.deckLimitUnlessBlackTokuiWaza]));
const currentCard = card => byId.get(String(card?.id ?? '').trim());
function tokuiCopyLimit(deck, tokui, addition) {
  const copies = new Map();
  const adding = currentCard(addition)?.name;
  const counts = new Map();
  for (const zone of allyZones) {
    for (const card of deck[zone] || []) {
      const name = currentCard(card)?.name;
      if (blackLimits.has(name) && (!addition || name === adding)) {
        const count = (copies.get(name) ?? (addition ? 1 : 0)) + Number(card.qty ?? 1);
        if (count > blackLimits.get(name) && String(tokui || '').trim().toLowerCase() !== 'black') {
          return name + ' is limited to ' + blackLimits.get(name) + ' per deck unless you declare a Black Tokui-Waza.';
        }
        copies.set(name, count);
      }
      if (tokuiCopyExceptions.has(card.id)) counts.set(card.id, (counts.get(card.id) || 0) + Number(card.qty ?? 1));
    }
  }
  if (addition) counts.set(addition.id, (counts.get(addition.id) || 0) + 1);
  for (const [id, count] of counts) {
    if (addition && id !== addition.id) continue;
    const style = tokuiCopyExceptions.get(id);
    if (count > 1 && style && style.toLowerCase() !== String(tokui || '').trim().toLowerCase()) {
      return byId.get(id).name + ' is limited to one per deck unless you declare a ' + style + ' Tokui-Waza.';
    }
  }
  return '';
}

export function assertTokuiRestrictions(deck, tokui = deck.tokui) {
  const limit = tokuiCopyLimit(deck, tokui);
  if (limit) throw new Error(limit);
  for (const zone of allyZones) {
    for (const card of deck[zone] || []) {
      const reason = tokuiRestriction(card, zone, tokui);
      if (reason) throw new Error(reason);
    }
  }
}

// A reprint and the original share the printed limit across both deck zones.
const printedLimits = new Map(catalog.filter(card => Number.isInteger(card.limitPerDeck))
  .map(card => [card.name, card.limitPerDeck]));
printedLimits.set('Saiyan Discovery', 1);
printedLimits.set('Caught Off Guard Drill', 2);
export const requiresFusion = card => card?.id === 'shadow-dragon-192-gogeta-super-saiyan-4';
export function startsInSenseiDeck(card) {
  const current = currentCard(card);
  // Preserve existing saved decks for earlier releases.
  return requiresFusion(card) || (current?.senseiDeckOnly === true &&
    (current.set === 'Cosmic Anthology' || current.id === 'shadow-dragon-t4-old-school-beatdown' ||
     current.id === 'collectors-tin-1-majin-buu-s-loogie' ||
     current.id === 'grand-kai-invitational-gki1-you-re-invited' ||
     current.id === 'miscellaneous-z-promos-cb1-power-of-cookies'));
}
function placementError(card, destination) {
  const current = currentCard(card);
  if (startsInSenseiDeck(card) && !['auto','senseiDeck'].includes(destination)) return current.name + ' must start in the Sensei Deck.';
  if (current?.canBeAlly === false && allyZones.includes(destination)) return current.name + ' cannot be an Ally.';
  return '';
}

// Expanded CRD, Supreme West Kai. Exclude references that only prevent ending Combat.
const isWestKai = card => currentCard(card)?.name === 'Supreme West Kai';
export const endsCombat = card => /(?:^|[.:,)] |\b(?:may |may also |to ))end Combat\b/i.test(cardRules(currentCard(card)));
function westKaiError(deck, addition, destination) {
  const stack = deck.personalities || [];
  const addingMP = destination === 'personalities' || (destination === 'auto' && isPersonality(currentCard(addition)));
  if (!stack.some(isWestKai) && !(addingMP && isWestKai(addition))) return '';
  const conflict = [addition, ...(deck.cards || []), ...(deck.senseiDeck || []), deck.mastery, deck.sensei].find(c => c && endsCombat(c));
  return conflict ? currentCard(conflict).name + ' can end Combat and cannot be in a Supreme West Kai deck.' : '';
}

function printedLimitError(deck, addition) {
  const adding = byId.get(addition?.id)?.name;
  if (addition && !printedLimits.has(adding)) return '';
  const counts = new Map();
  for (const zone of allyZones) {
    for (const card of deck[zone] || []) {
      const name = byId.get(card?.id)?.name;
      if (!printedLimits.has(name) || (addition && adding !== name)) continue;
      const count = (counts.get(name) ?? (addition ? 1 : 0)) + Number(card.qty ?? 1);
      const limit = printedLimits.get(name);
      if (count > limit) return name + ' is limited to ' + (limit === 1 ? 'one' : limit) + ' per deck.';
      counts.set(name, count);
    }
  }
  return '';
}

export function deckAdditionError(card, destination, tokui, deck) {
  const placement = placementError(card, destination) || (deck && westKaiError(deck, card, destination));
  if (placement) return placement;
  if (deck && (tokuiCopyExceptions.has(card?.id) || blackLimits.has(currentCard(card)?.name)) && ['auto','cards','senseiDeck'].includes(destination)) {
    const limit = tokuiCopyLimit(deck, tokui, card);
    if (limit) return limit;
  }
  if (deck && ['auto','cards','senseiDeck'].includes(destination)) {
    const limit = printedLimitError(deck, card);
    if (limit) return limit;
  }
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
  const gatefoldError = gatefoldStackError(deck.personalities);
  if (gatefoldError) throw new Error(gatefoldError);
  for (const zone of ['personalities', ...allyZones]) {
    for (const card of deck[zone] || []) {
      const error = placementError(card, zone);
      if (error) throw new Error(error);
    }
  }
  const conflict = westKaiError(deck);
  if (conflict) throw new Error(conflict);
  const limit = printedLimitError(deck);
  if (limit) throw new Error(limit);
  assertNoBannedCards(deck);
  assertNoHiTechAllies(deck);
  assertTokuiRestrictions(deck);
}

export function assertPersonalityCharacters(deck) {
  const error=personalityStackError(deck.personalities);if(error)throw new Error(error);
  if(allyZones.some(zone=>(deck[zone]||[]).some(card=>(deck.personalities||[]).some(mp=>samePersonalityCharacter(mp,card)))))throw new Error('Your Main Personality cannot also be an Ally in the Life or Sensei Deck.');
}

