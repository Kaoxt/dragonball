import {portraitCharacter, portraitUrl, portraitChoices} from './arena-portraits.js?v=20261228-avatars';
import {DEFAULT_AVATAR} from './arena-identity.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const powerIcon = '<svg class="power-icon" viewBox="0 0 32 36" aria-hidden="true"><path d="m3 13 10-7 1 5L27 1l-2 12 5-2-4 18-13 6L2 29Z" fill="#183543" stroke="#8ee8fa" stroke-width="1.5"/><path d="m7 16 7-5 1 5 9-8-2 13 4-2-3 8-10 5-7-5Z" fill="#60d9ee"/><path d="m16 15-6 9h5l-1 6 8-12h-6l3-6Z" fill="#e9fcff"/></svg>';
// Choose the splash by character so titles and levels share the same color.
const colors = [
 [/gotenks/,'#ffda12','#e39b04'],
 [/gogeta|vegito/,'#168cff','#1445ab'],
 [/baby vegeta|\bbaby\b/,'#e8e8e2','#9292b6'],
 [/goku|den-goku|hercule-goku/,'#e91d27','#8a1326'],
 [/vegeta/,'#2685ff','#2657ba'],
 [/piccolo|nail|dende/,'#49d64a','#247c52'],
 [/gohan/,'#b63af4','#6b328e'],
 [/goten/,'#f5bb55','#c56723'],
 [/trunks/,'#a79bff','#5750ad'],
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
const fallbackColors = [['#2fa8ff','#1766c3'],['#ba48ff','#7220ac'],['#ffbb26','#ca6a09'],['#37de94','#11945d']];
export function characterPalette(name) {
 const match=colors.find(([pattern])=>pattern.test(name));
 if(match)return match.slice(1);
 let hash=0;for(const c of name)hash=(hash*31+c.charCodeAt(0))>>>0;
 return fallbackColors[hash%fallbackColors.length];
}
export function characterHTML(player, imageFor = card => card?.image, {powerLabel=null, hd=false} = {}) {
 const card = player?.personalities?.[player.level-1];
 // The deck's avatar stays fixed as the active MP levels up. Only an
 // unrecognized custom personality needs a crop from the actual card.
 const identity = player?.personalities?.[0] || card;
 const character = portraitCharacter(identity);
 const thumbnail = portraitUrl(character, player?.avatarId);
 const portrait = hd ? portraitUrl(character, player?.avatarId, {hd:true}) || thumbnail : thumbnail;
 const src = portrait || (card && imageFor(card));
 const preview = thumbnail && portrait !== thumbnail ? ` data-thumbnail="${esc(thumbnail)}" fetchpriority="high"` : '';
 const stages=Math.max(0,Number(player?.stages)||0);
 const maxStages=Math.max(1,Number(card?.maxStages)||10);
 const [color,dark]=characterPalette(character);
 // V3 art starts below the title at 11% of card height. Keep the crop left
 // of the printed scouter and above the Hero/Villain bar; images scale uniformly.
 const width=Number(card?.width)||1060,height=Number(card?.height)||1484;
 const crop=width*.62, cropX=width*.055, cropY=height*.112;
 const properties={'character-color':color,'character-dark':dark,'stage-fill':`${Math.min(100,stages/maxStages*100)}%`};
 if (!portrait && src) {
  properties['portrait-width']=`${width/crop*100}%`;
  properties['portrait-left']=`${-cropX/crop*100}%`;
  properties['portrait-top']=`${-cropY/crop*100}%`;
 }
 const attributes=Object.entries(properties).map(([name,value])=>`data-${name}="${esc(value)}"`).join(' ');
 const readout = powerLabel == null ? '' : `<span class="character-power" aria-hidden="true"><strong>${esc(powerLabel)}</strong><i></i></span>`;
 const form = player?.avatarId && portraitChoices(identity).find(choice => choice.id === player.avatarId);
 const name = card?.name || 'Main Personality';
 const label = [name, form && form.label !== name ? form.label : '', powerLabel == null ? '' : 'Power level ' + powerLabel].filter(Boolean).join(', ');
 return `<span class="character-avatar ${portrait ? 'character-cutout' : src ? 'character-card-crop' : 'character-fallback'}" ${attributes} role="img" aria-label="${esc(label)}"><span class="character-art"><img class="player-avatar" src="${esc(src || DEFAULT_AVATAR)}"${preview} alt="" referrerpolicy="no-referrer" draggable="false"></span>${readout}</span>`;
}

// Production disallows parsed inline style attributes. Apply the bounded
// presentation values through CSSOM without weakening the site's CSP.
export function styleCharacterPortraits(root) {
 for(const portrait of root.querySelectorAll('.character-avatar')){
  const image = portrait.querySelector('img');
  if (!portrait.classList.contains('character-fallback')) {
   const useDefault = () => {
    image.onerror = null;
    portrait.classList.remove('character-cutout','character-card-crop');
    portrait.classList.add('character-fallback');
    image.hidden = false;
    image.src = DEFAULT_AVATAR;
   };
   image.onerror = image.dataset.thumbnail ? () => {
    image.onerror = useDefault;
    image.src = image.dataset.thumbnail;
   } : useDefault;
   if (image.complete && !image.naturalWidth) image.onerror();
  }
  for(const name of ['character-color','character-dark','portrait-width','portrait-left','portrait-top','stage-fill']){
   const value=portrait.getAttribute(`data-${name}`)||'';
   if((name.startsWith('character-')?/^#[a-f\d]{6}$/i:/^-?\d+(?:\.\d+)?%$/).test(value))portrait.style.setProperty(`--${name}`,value);
  }
 }
}
