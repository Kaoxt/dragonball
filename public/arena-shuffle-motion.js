const cardBack = '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1';
const duration = 900;
let initialized = false, lastVersion = -1;
const active = new Map();

function removeCards(state) {
  state.animations?.forEach(animation => animation.cancel());
  state.cards?.forEach(card => card.remove());
  state.pile?.classList.remove('is-shuffling');
}
function finish(owner) {
  const state = active.get(owner);
  if (!state) return;
  clearTimeout(state.timer); removeCards(state); active.delete(owner);
}
function clearVisuals() { [...active.keys()].forEach(finish); }
export function resetDeckShuffle() {
  clearVisuals(); initialized = false; lastVersion = -1;
}

// Only a confirmed shuffle event starts this effect. It never changes cards or
// derives a shuffle from a play/reveal, a deck count change, or a chat message.
export function animateDeckShuffle(game) {
  const event = game.lastShuffle;
  if (!initialized) { initialized = true; lastVersion = game.version ?? -1; return; }
  const fresh = event && event.version > lastVersion;
  lastVersion = Math.max(lastVersion, game.version ?? -1);
  if (document.hidden || !['setup','playing'].includes(game.status) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    clearVisuals(); return;
  }
  for (const [owner,state] of active) {
    if (event?.version !== state.version || !event.owners.includes(owner)) finish(owner);
  }
  if (fresh) {
    for (const owner of event.owners) {
      if (![0,1].includes(owner) || (game.players[owner]?.zones.deck.count ?? 0) < 2) continue;
      finish(owner);
      const state = {version:event.version, started:performance.now()};
      active.set(owner,state);
      state.timer = setTimeout(() => finish(owner),duration);
    }
  }
  for (const [owner,state] of active) {
    const pile = document.querySelector(`[data-owner="${owner}"][data-zone="deck"] .pile > .card.back`);
    if (!pile || performance.now()-state.started >= duration) { finish(owner); continue; }
    if (pile === state.pile) continue;
    // A chat/state render replaces the board. Resume at the elapsed time instead
    // of restarting the shuffle or leaving detached animated cards behind.
    removeCards(state); state.pile = pile; state.cards = []; state.animations = [];
    pile.classList.add('is-shuffling');
    for (let layer = 0; layer < 3; layer++) {
      const card = document.createElement('img');
      card.className = 'arena-shuffle-card'; card.src = cardBack;
      card.alt = ''; card.draggable = false; card.setAttribute('aria-hidden','true');
      pile.append(card); state.cards.push(card);
      const direction = layer === 1 ? -1 : 1, spread = (layer+1)*16*direction;
      const animation = card.animate([
        {transform:'translate(0,0) rotate(0deg)',offset:0},
        {transform:`translate(${spread}%, -8%) rotate(${direction*9}deg)`,offset:.22},
        {transform:'translate(0,0) rotate(0deg)',offset:.46},
        {transform:`translate(${-spread}%, -4%) rotate(${-direction*7}deg)`,offset:.7},
        {transform:'translate(0,0) rotate(0deg)',offset:1}
      ],{duration,easing:'ease-in-out'});
      animation.currentTime = performance.now()-state.started;
      state.animations.push(animation);
    }
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearVisuals(); });
