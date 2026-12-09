import {DEFAULT_AVATAR} from './arena-identity.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const powerIcon = '<svg class="power-icon" viewBox="0 0 32 36" aria-hidden="true"><path d="m3 13 10-7 1 5L27 1l-2 12 5-2-4 18-13 6L2 29Z" fill="#183543" stroke="#8ee8fa" stroke-width="1.5"/><path d="m7 16 7-5 1 5 9-8-2 13 4-2-3 8-10 5-7-5Z" fill="#60d9ee"/><path d="m16 15-6 9h5l-1 6 8-12h-6l3-6Z" fill="#e9fcff"/></svg>';
export function characterHTML(player, imageFor = card => card?.image) {
  const card = player?.personalities?.[player.level-1];
  const src = card && imageFor(card);
  return `<span class="character-avatar ${src ? '' : 'character-fallback'}" role="img" aria-label="${esc(card?.name || 'Main Personality')}"><span class="character-art"><img class="player-avatar" src="${esc(src || DEFAULT_AVATAR)}" alt="" referrerpolicy="no-referrer" draggable="false"></span><b class="character-stage" aria-hidden="true">${esc(player?.stages ?? 0)}</b></span>`;
}
