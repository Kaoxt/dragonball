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
  state.sound?.cancel();
}
function clearVisuals() { [...active.keys()].forEach(finish); }
export function resetDeckShuffle() {
  clearVisuals(); initialized = false; lastVersion = -1;
}

// Only a confirmed shuffle event starts this effect. It never changes cards or
// derives a shuffle from a play/reveal, a deck count change, or a chat message.
export function animateDeckShuffle(game, sound, openingShuffle = null) {
  const event = openingShuffle || game.lastShuffle;
  if (!initialized) {
    initialized = true;
    // A restored game can contain an old event. Only a freshly started
    // local table has an explicit opening event on its first render.
    if (!openingShuffle) { lastVersion = game.version ?? -1; return; }
  }
  const fresh = event && event.version > lastVersion;
  lastVersion = Math.max(lastVersion, game.version ?? -1);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced && fresh && !document.hidden && ['setup','playing'].includes(game.status) &&
      event.owners.some(owner => [0,1].includes(owner) && (game.players[owner]?.zones.deck.count ?? 0) > 1)) sound?.('shuffle');
  if (document.hidden || !['setup','playing'].includes(game.status) || reduced) {
    clearVisuals(); return;
  }
  for (const [owner,state] of active) {
    if (event?.version !== state.version || !event.owners.includes(owner)) finish(owner);
  }
  if (fresh) {
    for (const owner of event.owners) {
      if (![0,1].includes(owner) || (game.players[owner]?.zones.deck.count ?? 0) < 2) continue;
      finish(owner);
      const state = {version:event.version, started:performance.now(), sound:sound?.('shuffle')};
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
      if (!card.animate) { finish(owner); break; }
      card.className = 'arena-shuffle-card'; card.src = cardBack;
      card.alt = ''; card.draggable = false; card.setAttribute('aria-hidden','true');
      pile.append(card); state.cards.push(card);
      // Three packets lift, cut vertically past each other, and square up.
      // Keep the entire motion on transforms so mobile browsers can composite it.
      const direction = layer === 1 ? -1 : 1, spread = (layer+1)*8*direction;
      // Lift above the dock before cutting, leaving room for the lower packet
      // even on the short phone playmat.
      const cut = layer === 1 ? 6 : -78 - layer*3;
      const animation = card.animate([
        {transform:'translate3d(0,0,0) rotate(0deg) scale(1)',offset:0},
        {transform:'translate3d(0,-32%,0) rotate(-2deg) scale(1.06)',offset:.12},
        {transform:`translate3d(${spread}%,${cut}%,0) rotate(${direction*3}deg) scale(1.06)`,offset:.28},
        {transform:'translate3d(0,-32%,0) rotate(-1deg) scale(1.06)',offset:.42},
        {transform:`translate3d(${-spread}%,${-cut-72}%,0) rotate(${-direction*3}deg) scale(1.06)`,offset:.58},
        {transform:'translate3d(0,-28%,0) rotate(1deg) scale(1.04)',offset:.74},
        {transform:'translate3d(0,2%,0) rotate(0deg) scale(.99)',offset:.9},
        {transform:'translate3d(0,0,0) rotate(0deg) scale(1)',offset:1}
      ],{duration,easing:'cubic-bezier(.42,0,.24,1)'});
      animation.currentTime = performance.now()-state.started;
      state.animations.push(animation);
    }
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearVisuals(); });
