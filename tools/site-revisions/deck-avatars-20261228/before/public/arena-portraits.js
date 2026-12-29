import {personalityCharacter} from './cards/personality-identity.js';

// Presentation aliases only. The deck builder retains its own stacking rules.
const sharedPortraits = new Map([
 ['kid trunks', 'trunks'],
 ['majin vegeta', 'vegeta'],
 ['super android 17', 'android 17'],
 ['cell jr. 1', 'cell jr.'],
 ['cell jr. 2', 'cell jr.']
]);
const available = new Set(`
android-13 android-14 android-15 android-16 android-17 android-18 android-19 android-20 arqua
baby baby-gohan baby-goten baby-vegeta bardock bee bido bojack bon-para-para broly bujin bubbles bulla bulma captain-ginyu
cardinal-mutchy-mutchy caterpy cell cell-jr chapuchai chi-chi chiaotzu cooler den-goku dende dodoria dolltaki don-para-para dr-myuu dr-willow
eis-shenron elder-kai emperor-pilaf frieza froug future-gohan garlic-jr general-rilldo ginyu-force giru gogeta gohan goku goten gotenks
grand-kai guldo haze-shenron hercule hercule-goku icarus jeice jewel kabito-kai king-cold king-kai kogu
korin krillin ledgic lord-slug luud mai majin-babidi majin-bibidi majin-buu majin-buus-kamikaze-ghost majin-dabura
majin-pui-pui majin-spopovich majin-yakon maraikoh maron master-roshi meta-cooler mighty-mask mr-popo mutant-robot mutchy nail nappa naturon-shenron nouva-shenron
oceanus-shenron olibu omega-shenron oolong pan paragus piccolo pikkon raditz rage-shenron saibaimen shu shusugoro sigma-force son-para-para spice sugoro
supreme-kai supreme-west-kai tapkar tien torbie trunks turles turtle uub valese vegeta vegito videl vinegar yajirobe
yamcha zangya zarbon zoonama
`.trim().split(/\s+/));

export function portraitCharacter(card) {
 const character = personalityCharacter(card);
 return sharedPortraits.get(character) || character;
}

export function portraitUrl(character) {
 const slug = character.replace(/[.']/g,'').replace(/ /g,'-');
 return available.has(slug) ? `/arena/portraits/${slug}.webp` : null;
}
