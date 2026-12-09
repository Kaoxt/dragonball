import {DEFAULT_AVATAR} from './arena-identity.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const powerIcon = '<svg class="power-icon" viewBox="0 0 32 36" aria-hidden="true"><path d="m3 13 10-7 1 5L27 1l-2 12 5-2-4 18-13 6L2 29Z" fill="#183543" stroke="#8ee8fa" stroke-width="1.5"/><path d="m7 16 7-5 1 5 9-8-2 13 4-2-3 8-10 5-7-5Z" fill="#60d9ee"/><path d="m16 15-6 9h5l-1 6 8-12h-6l3-6Z" fill="#e9fcff"/></svg>';
// Character colors stay consistent between forms/sets. The portrait itself uses
// the current card's art, so a Super Saiyan, GT or fusion never inherits a base
// form avatar. No extra portrait downloads or generated card variants are needed.
const colors = [
 [/baby vegeta|\bbaby\b/,'#e8e8e2','#9292b6'],
 [/majin vegeta/,'#cf6cff','#5b2392'],
 [/goku|den-goku|hercule-goku/,'#f15438','#982635'],
 [/vegeta/,'#68a7ff','#2657ba'],
 [/piccolo|nail|dende/,'#75d17e','#247c52'],
 [/gohan/,'#be79ed','#6b328e'],
 [/gotenks|goten/,'#f5bb55','#c56723'],
 [/trunks/,'#a79bff','#5750ad'],
 [/vegito/,'#5cceeb','#225ea3'],
 [/krillin|yamcha|tien|chiaotzu/,'#f4ae5b','#b24d2b'],
 [/frieza|king cold|cooler/,'#c19bf1','#7247a8'],
 [/cell|saibaimen/,'#9ed653','#47762c'],
 [/buu|bibidi|babidi/,'#f099cb','#963d79'],
 [/broly/,'#b4df63','#4f8d28'],
 [/android 17/,'#6dc9ba','#297b79'],
 [/android 18/,'#6bb5ef','#2b679e'],
 [/android/,'#d8b75d','#8b6431'],
 [/pan|videl|bulla|bulma/,'#e9809d','#9b3b64'],
 [/uub|majuub/,'#72ddd1','#2a857d'],
 [/pikkon|rilldo/,'#8bdc9d','#357256'],
 [/ginyu|guldo|jeice/,'#b587da','#663f88'],
 [/raditz|nappa|turles/,'#e0a255','#9a442b']
];
const fallbackColors = [['#81bce9','#34628f'],['#d19de6','#824d98'],['#dfb66c','#98713b'],['#86cdb2','#3c856b']];
export function characterPalette(card) {
 const name=String(card?.name||'').toLowerCase();
 const match=colors.find(([pattern])=>pattern.test(name));
 if(match)return match.slice(1);
 const identity=name.split(',')[0].replace(/\b(the|on|with)\b.*$/,'').trim();
 let hash=0;for(const c of identity)hash=(hash*31+c.charCodeAt(0))>>>0;
 return fallbackColors[hash%fallbackColors.length];
}
export function characterHTML(player, imageFor = card => card?.image, {stageId=''} = {}) {
 const card = player?.personalities?.[player.level-1];
 const src = card && imageFor(card), stages=Math.max(0,Number(player?.stages)||0);
 const [color,dark]=characterPalette(card);
 // V3 art starts below the title at 11% of card height. Keep the crop left
 // of the printed scouter and above the Hero/Villain bar; images scale uniformly.
 const width=Number(card?.width)||1060,height=Number(card?.height)||1484;
 const crop=width*.62, cropX=width*.055, cropY=height*.112;
 const properties={'character-color':color,'character-dark':dark,'portrait-width':`${width/crop*100}%`,'portrait-left':`${-cropX/crop*100}%`,'portrait-top':`${-cropY/crop*100}%`,'stage-fill':`${Math.min(100,stages/10*100)}%`};
 const attributes=Object.entries(properties).map(([name,value])=>`data-${name}="${esc(value)}"`).join(' ');
 const stage = stageId ? `<span class="character-stage" id="${esc(stageId)}" title="${stages} stages above zero" aria-hidden="true"><strong>${stages}</strong><i></i></span>` : '';
 const label = `${card?.name || 'Main Personality'}${stageId ? `, ${stages} stages above zero` : ''}`;
 return `<span class="character-avatar ${src ? '' : 'character-fallback'}" ${attributes} role="img" aria-label="${esc(label)}"><span class="character-art"><img class="player-avatar" src="${esc(src || DEFAULT_AVATAR)}" alt="" referrerpolicy="no-referrer" draggable="false"></span>${stage}</span>`;
}

// Production disallows parsed inline style attributes. Apply the bounded
// presentation values through CSSOM without weakening the site's CSP.
export function styleCharacterPortraits(root) {
 for(const portrait of root.querySelectorAll('.character-avatar')){
  for(const name of ['character-color','character-dark','portrait-width','portrait-left','portrait-top','stage-fill']){
   const value=portrait.getAttribute(`data-${name}`)||'';
   if((name.startsWith('character-')?/^#[a-f\d]{6}$/i:/^-?\d+(?:\.\d+)?%$/).test(value))portrait.style.setProperty(`--${name}`,value);
  }
 }
}
