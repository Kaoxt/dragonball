import { catalog } from './cards/catalog.js';
const byId = new Map(catalog.map(card => [card.id, card]));
const lookup = id => {
  const card = byId.get(id);
  if (!card) throw new Error(`Practice card is missing from the catalog: ${id}`);
  return {id:card.id, name:card.name, image:card.image, ...(card.pur !== undefined ? {pur:card.pur} : {})};
};
// Catalog artwork and printed data; repeated Life Deck cards make every board area easy to try.
const lifeCards = [
  'saiyan-006-red-lunge-punch', 'saiyan-007-red-reverse-punch',
  'frieza-004-red-energy-suspension', 'frieza-005-red-energy-disk', 'frieza-006-red-energy-disk-blasting',
  'frieza-p9-red-blocking-hand', 'frieza-014-gokus-righteous-force', 'frieza-085-straining-outburst-move',
  'frieza-013-empowerment', 'frieza-019-powerful-followers',
  'frieza-065-red-energy-defense-drill', 'frieza-069-red-phasing-drill', 'frieza-073-red-implosion-drill',
  'cell-091-tien-s-tri-beam', 'trunks-137-nail-combat-drill',
];
const singleCards = ['trunks-025-namek-dragon-ball-1', 'android-008-gravity-chamber',
  'android-007-blasted-land', 'trunks-154-krillin', 'frieza-030-time-is-a-warriors-tool'];
const heroMP = ['saiyan-158-goku','saiyan-159-goku','saiyan-160-goku','saiyan-0P1-goku-silver-variant'];
const villainMP = ['saiyan-173-vegeta','saiyan-174-vegeta','saiyan-175-vegeta','saiyan-0P3-vegeta-silver-variant'];
const mastery = 'trunks-144-red-style-mastery';
const senseis = ['majin-buu-153-master-roshi-sensei','world-games-140-north-kai-sensei'];
export const sampleCards = [...new Set([...lifeCards,...singleCards,...heroMP,...villainMP,mastery,...senseis])].map(lookup);

export function practiceDeck(opponent = false) {
  return {
    alignment:opponent?'villain':'hero',
    personalities:(opponent ? villainMP : heroMP).map((id,index)=>({...lookup(id),level:index+1,pur:opponent?[2,4,4,4][index]:index+1})),
    mastery:lookup(mastery), sensei:lookup(senseis[opponent ? 1 : 0]),
    cards:[...lifeCards.map(id=>({...lookup(id),qty:3})), ...singleCards.map(lookup)],
  };
}

// Both sides of the default computer match use fully automated card effects.
const playtestCards = [
  'saiyan-006-red-lunge-punch', 'saiyan-007-red-reverse-punch', 'saiyan-057-red-round-kick',
  'trunks-011-red-implosion-lunge', 'frieza-085-straining-outburst-move',
  'frieza-004-red-energy-suspension', 'frieza-005-red-energy-disk', 'frieza-006-red-energy-disk-blasting',
  'android-031-red-energy-charge', 'frieza-061-vegetas-powering-up',
  'saiyan-054-red-knee-strike', 'saiyan-056-red-side-kick', 'frieza-p9-red-blocking-hand',
  'saiyan-100-vegetas-suprise-defense', 'cell-057-red-jump', 'frieza-065-red-energy-defense-drill'
];
export function playtestDeck(opponent = false) {
  const stack = opponent ? [villainMP[0], villainMP[1], 'trunks-175-vegeta-in-training', 'frieza-089-vegeta-on-namek'] : heroMP;
  return {
    alignment: opponent ? 'villain' : 'hero', tokui: 'Red', advancement: 'anger',
    personalities: stack.map((id, i) => ({...lookup(id), level: i + 1})),
    mastery: lookup(mastery), sensei: lookup(senseis[opponent ? 1 : 0]),
    cards: [...playtestCards.map(id => ({...lookup(id), qty: 3})),
      lookup('trunks-025-namek-dragon-ball-1'), lookup('saiyan-128-red-knee-pick-drill')]
  };
}

// Both GT practice stacks and every Life Deck card are GT printings.
const gtPracticeCards = [
  'baby-009-orange-close-guard','baby-013-black-agile-reaction','baby-020-black-laser-beams',
  'baby-029-blue-distorted-knee','baby-030-blue-double-barrel','baby-043-flying-blades',
  'baby-057-orange-revealing-attack','baby-061-orange-stomach-slam','baby-067-red-blindside',
  'baby-070-red-earth-shatter','baby-077-red-strength-squeeze','baby-078-red-surprise-launch',
  'baby-081-saiyan-braced-resistance','baby-089-saiyan-sole-stop','baby-090-saiyan-space-nova',
  'baby-091-saiyan-stomp','lost-episodes-141-saiyan-catch'
];
export function gtPracticeDeck(opponent = false) {
  const stack = opponent ? ['baby-254-baby','baby-255-baby','baby-256-baby']
    : ['baby-272-trunks','baby-273-trunks-the-scientific','baby-274-trunks-super-saiyan'];
  return {
    name:opponent ? 'Baby · GT Practice Deck' : 'Trunks · GT Practice Deck',
    alignment:opponent ? 'villain' : 'hero', advancement:'discard',
    personalities:stack.map(lookup),
    cards:gtPracticeCards.map(id => ({...lookup(id), qty:3}))
  };
}
