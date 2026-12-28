// Shared forum deck 23, 2003 Expanded Regional Winner List. Keep printed IDs and counts.
import {catalog} from '../public/cards/catalog.js';
const printings = [
  // Starting cards
  ['cosmic-anthology-ca1-supreme-west-kai', 1],
  ['cosmic-anthology-ca2-supreme-west-kai', 1],
  ['cosmic-anthology-ca3-supreme-west-kai', 1],
  ['majin-buu-142-orange-style-mastery', 1],
  ['kid-buu-125-piccolo-sensei', 1],
  // Life Deck
  ['android-093-winter-countryside', 3],
  ['cell-073-dende-dragon-ball-3', 1],
  ['cell-075-dende-dragon-ball-5', 1],
  ['cell-122-dende-dragon-ball-7', 1],
  ['frieza-087-krillin-s-concentration', 1],
  ['z-judge-j1-fatherly-advice', 1],
  ['trunks-091-expectant-trunks', 1],
  ['irwin-toys-ir21-long-journey', 1],
  ['trunks-125-dont-you-just-hate-that', 1],
  ['trunks-119-heros-lucky-break', 1],
  ['super-17-154-trunks-reconstruction', 1],
  ['irwin-toys-ir20-releasing-the-sword', 1],
  ['shadow-dragon-gki2-your-wish-has-been-granted', 1],
  ['kid-buu-049-energy-lob', 1],
  ['shadow-dragon-239-majin-destruction', 1],
  ['android-070-orange-stare-down', 3],
  ['super-17-op34-super-android-17-s-ki-intensity', 1],
  ['majin-buu-p2-gokus-power-strike', 3],
  ['fusion-006-dimension-scream', 2],
  ['lost-episodes-125-gust-of-wind', 1],
  ['shadow-dragon-205-orange-breakout', 3],
  ['fusion-098-dazed', 1],
  ['trunks-p02-confrontation', 3],
  ['cell-games-116-gokus-dragon-ball-quest', 1],
  ['androids-saga-previews-04-super-saiyan-effect', 1],
  ['super-17-152-mark-of-the-dragon', 1],
  ['trunks-084-trunks-energy-sphere', 3],
  ['saiyan-234-orange-focusing-drill', 3],
  ['cell-games-111-caught-off-guard-drill', 2],
  ['trunks-saga-previews-03-no-really-drill', 1],
  ['kid-buu-025-red-kaio-ken-drill', 1],
  ['scoring-zone-sz5-victorious-drill', 1],
  ['saiyan-221-vegetas-quickness-drill', 1],
  ['kid-buu-071-recoome-s-vogue-drill', 1],
  ['scoring-zone-sz3-champion-drill', 1],
  ['saiyan-151-orange-joint-restraint-drill', 2],
  ['frieza-067-orange-destruction-drill', 1],
  ['cell-147-orange-haulting-drill', 1],
  ['cell-100-speaking-with-the-king-drill', 2],
  ['android-125-trunks-guardian-drill', 2],
  ['trunks-042-breakthrough-drill', 1],
  ['babidi-048-chi-chis-cheering-drill', 1],
  ['movie-8-broly-the-legendary-super-saiyan-022-heroic-drill', 1],
  ['saiyan-126-orange-lifting-drill', 1],
  ['shadow-dragon-210-orange-training-drill', 2],
  ['majin-buu-086-orange-hiding-drill', 1],
  ['trunks-030-black-water-confusion-drill', 1],
  ['kid-buu-065-orange-vegeta-s-assault', 3],
  ['super-17-025-hercules-crescent-punch', 3],
  ['lost-episodes-072-orange-uppercut', 1],
  ['cell-games-008-gohans-kick', 3],
  ['android-106-orange-searching-maneuver', 3],
  // Sensei Deck
  ['grand-kai-invitational-gki1-you-re-invited', 1],
  ['fusion-113-orange-reflex', 1],
  ['world-games-p4-huh', 1],
  ['cell-158-cell-s-presence', 1],
  ['shadow-dragon-t4-old-school-beatdown', 1],
  ['kid-buu-p6-hercule-s-amazing-techniques', 1],
];
const cards = printings.map(([id,qty])=>{
  const card=catalog.find(c=>c.id===id);
  if(!card)throw Error('Missing regional deck printing '+id);
  return {...card,qty};
});
export const regionalDeck = () => ({
  name:'2003 Expanded Regional Winner List', tokui:'Orange', alignment:'hero',
  personalities:cards.slice(0,3), mastery:cards[3], sensei:cards[4],
  cards:cards.slice(5,57), senseiDeck:cards.slice(57)
});
export const printing = index=>({...cards[index],uid:crypto.randomUUID(),stages:0,faceDown:false});
