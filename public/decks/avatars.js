import {currentPersonality} from '../cards/personality-identity.js';
import {characterPalette} from '../arena-character.js?v=20261228-avatars';
import {portraitCharacter, portraitChoices, portraitUrl} from '../arena-portraits.js?v=20261228-avatars';

// Main ink and shadow for the paint behind a deck's Main Personality.
const tokuiPalettes = new Map([
  ['black', ['#777d85', '#15181e']],
  ['blue', ['#3b9cde', '#164da4']],
  ['freestyle', ['#ffffff', '#929cac']],
  ['namekian', ['#21aaa5', '#07615f']],
  ['orange', ['#f29216', '#b74909']],
  ['red', ['#e91d27', '#8a1326']],
  ['saiyan', ['#30b477', '#11633b']]
]);

export function deckPalette(tokui, character) {
  return tokuiPalettes.get(String(tokui || '').trim().toLowerCase()) ?? characterPalette(character);
}

export function deckAvatars(deck) {
  // Resolve only a catalog ID from the starting stack. Saved images, names,
  // legacy cover IDs, Allies and Masteries never supply an avatar.
  const card = currentPersonality({id: deck.personalities.find(Boolean)?.id});
  if (!card) return {choices: [], selected: null};
  const character = portraitCharacter(card);
  const colors = deckPalette(deck.tokui, character);
  const choices = portraitChoices(card).map(({id, label, url}) => ({id, label, portrait: url, character, colors}));
  const selected = choices.find(avatar => avatar.id === deck.avatarId) || choices[0] || null;
  // Only the chosen avatar needs a large source for high-density gallery tiles.
  return {choices, selected: selected && {...selected, hdPortrait: portraitUrl(character, selected.id, {hd: true})}};
}
