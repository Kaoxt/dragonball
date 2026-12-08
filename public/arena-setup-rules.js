import {catalog} from './cards/catalog.js';
import {powerChart} from './personality-power.js';
import {personalityCharacter} from './cards/personality-identity.js';
const byId = new Map(catalog.map(card => [card.id, card]));
// Retained Saiyan production records; provenance is in docs/arena-first-player-sources.json.
const saiyanAlignment = {
  "saiyan-082-tien": "hero",
  "saiyan-083-tien": "hero",
  "saiyan-084-yamcha": "hero",
  "saiyan-085-yamcha": "hero",
  "saiyan-086-chi-chi": "hero",
  "saiyan-087-bulma": "hero",
  "saiyan-0P1-goku-silver-variant": "hero",
  "saiyan-0P2-piccolo-silver-variant": "hero",
  "saiyan-0P3-vegeta-silver-variant": "villain",
  "saiyan-0P4-raditz-silver-variant": "villain",
  "saiyan-0P5-gohan-silver-variant": "hero",
  "saiyan-0P6-krillin-silver-variant": "hero",
  "saiyan-0P7-nappa-silver-variant": "villain",
  "saiyan-104-chiaotzu": "hero",
  "saiyan-105-chiaotzu": "hero",
  "saiyan-106-yajirobe": "hero",
  "saiyan-107-yajirobe": "hero",
  "saiyan-158-goku": "hero",
  "saiyan-159-goku": "hero",
  "saiyan-160-goku": "hero",
  "saiyan-161-piccolo": "hero",
  "saiyan-162-piccolo": "hero",
  "saiyan-163-piccolo": "hero",
  "saiyan-164-gohan": "hero",
  "saiyan-165-gohan": "hero",
  "saiyan-166-gohan": "hero",
  "saiyan-167-krillin": "hero",
  "saiyan-168-krillin": "hero",
  "saiyan-169-krillin": "hero",
  "saiyan-170-raditz": "villain",
  "saiyan-171-raditz": "villain",
  "saiyan-172-raditz": "villain",
  "saiyan-173-vegeta": "villain",
  "saiyan-174-vegeta": "villain",
  "saiyan-175-vegeta": "villain",
  "saiyan-176-nappa": "villain",
  "saiyan-177-nappa": "villain",
  "saiyan-178-nappa": "villain",
  "saiyan-179-goku-lvl-1-ht": "hero",
  "saiyan-180-piccolo-lvl-1-ht": "hero",
  "saiyan-181-gohan-lvl-1-ht": "hero",
  "saiyan-182-krillin-lvl-1-ht": "hero",
  "saiyan-183-raditz-lvl-1-ht": "villain",
  "saiyan-184-vegeta-lvl-1-ht": "villain",
  "saiyan-185-nappa-lvl-1-ht": "villain",
  "saiyan-243-saibaimen": "villain",
  "saiyan-244-saibaimen": "villain",
  "saiyan-245-saibaimen": "villain",
  "saiyan-246-saibaimen": "villain"
};
export const alignmentName = value => ['hero','villain'].includes(String(value || '').toLowerCase()) ? String(value).toLowerCase() : null;
export function printedAlignment(card) {
  return alignmentName(byId.get(card?.id)?.alignment || saiyanAlignment[card?.id] || card?.alignment);
}
const rogues = new Set(['vegeta','piccolo','android 16','android 18','nova shenron','nuova shenron','majin vegeta','majin dabura']);
export function alignmentOptions(player) {
  const stack=player.personalities || [], first=stack[0], character=personalityCharacter(first);
  const fatBuu=character==='majin buu' && stack.every(c=>['Majin Buu Saga','Baby Saga'].includes(byId.get(c.id)?.set));
  if(rogues.has(character)||fatBuu||!byId.has(first?.id))return ['hero','villain'];
  const fixed=printedAlignment(first);
  return fixed ? [fixed] : ['hero','villain'];
}
export function deckAlignment(player, declared) {
  const options=alignmentOptions(player), choice=alignmentName(declared);
  if(choice && !options.includes(choice))throw new Error('This Main Personality must be a '+options[0]+'.');
  return options.length===1 ? options[0] : choice;
}
export function startingLevel(player) { return player.mastery?.id==='baby-239-saiyan-supreme-mastery' ? 2 : 1; }
export function prepareStartingPersonality(player) {
  const level=startingLevel(player), chart=powerChart(player.personalities[level-1]);
  if(!chart || chart.length<=5)throw new Error(player.name+': a printed power chart with five stages above zero is required to determine the first player.');
  Object.assign(player,{level,stages:5,anger:0,power:null});
}
export function firstPlayerRule(players) {
  const charts=players.map(p=>powerChart(p.personalities[startingLevel(p)-1]));
  const ratings=charts.map(chart=>chart?.[5]);
  if(ratings.some(value=>value==null))throw new Error('Starting power ratings are missing.');
  // The CRD excludes Double Power when either starting Scouter reads Z.
  if(ratings.every(value=>typeof value==='number') && ratings[0]!==ratings[1]) {
    const stronger=ratings[0]>ratings[1]?0:1, weaker=1-stronger;
    if(ratings[stronger]>=2*ratings[weaker])return {method:'double-power',winner:weaker,ratings,stages:charts.map((chart,i)=>i===weaker?chart.length-1:2)};
  }
  if(players[0].alignment!==players[1].alignment)return {method:'hero',winner:players[0].alignment==='hero'?0:1,ratings,stages:[5,5]};
  return {method:'coin',winner:null,ratings,stages:[5,5]};
}
export function rpsWinner(choices) {
  if(choices[0]===choices[1])return null;
  return {rock:'scissors',paper:'rock',scissors:'paper'}[choices[0]]===choices[1]?0:1;
}
export function publicFirstPlayer(g,seat) {
  const rule=g.firstPlayer;
  if(!rule)return null;
  return {method:rule.method,winner:rule.winner,ratings:rule.ratings,round:rule.round,
    ...(rule.method==='coin'?{face:rule.face,flipId:rule.flipId}:{}),
    ...(rule.method==='rps'?{choice:rule.choices[seat],opponentChosen:!!rule.choices[1-seat],...(rule.winner!==null?{choices:rule.choices}:{})}:{})};
}
