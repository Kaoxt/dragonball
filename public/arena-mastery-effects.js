// Animate only the public changes recorded by the game. Never infer a cost or
// anger gain from a log message, a private card, or a later table adjustment.
const byId = id => document.getElementById(id);
const pile = (owner, zone) => document.querySelector(`[data-owner="${owner}"][data-zone="${zone}"] .pile-cover`);
let active;

function point(rect, margin = 40) {
  const clamp = (n, max) => Math.max(margin, Math.min(max - margin, n));
  return {x:clamp(rect.left + rect.width / 2, innerWidth), y:clamp(rect.top + rect.height / 2, innerHeight)};
}
const position = (p, scale = 1) => `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%) scale(${scale})`;
function restoreTargets(state) {
  for (const node of state.hidden) node.classList.remove('arena-mastery-arriving');
  for (const node of state.counters) node.classList.remove('arena-anger-raised');
  state.hidden.clear(); state.counters.clear();
}
export function resetMasteryEffects() {
  if (active) {
    for (const timer of active.timers) clearTimeout(timer);
    for (const animation of active.animations) animation.cancel();
    restoreTargets(active);
    active = null;
  }
  const layer = byId('arena-mastery-layer');
  if (layer) { layer.replaceChildren(); layer.hidePopover?.(); layer.hidden = true; }
}
// Board nodes are replaced on every state update, including chat. Reattach the
// cue without replaying it, and stop immediately if the activation was undone.
export function syncMasteryEffect(game) {
  if (!active) return;
  const {event} = active;
  if (game.lastTableEffect?.version !== event.version || game.lastTableEffect?.type !== 'mastery') {
    resetMasteryEffects(); return;
  }
  restoreTargets(active);
  const player = game.players[event.owner];
  if (active.flying && player?.zones.removed.at(-1)?.uid === event.banished?.uid) {
    const target = pile(event.owner, 'removed');
    if (target) { target.classList.add('arena-mastery-arriving'); active.hidden.add(target); }
  }
  if (active.motion && player?.anger === event.anger?.after && event.anger.after > event.anger.before) {
    const counter = byId(`arena-anger-${event.owner}`);
    if (counter) { counter.classList.add('arena-anger-raised'); active.counters.add(counter); }
  }
}

export function animateMasteryEffect(event, player, cardImage) {
  resetMasteryEffects();
  const layer = byId('arena-mastery-layer');
  if (!layer || !event.banished || !event.anger) return;
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
  const state = active = {event, motion, flying:false, timers:[], animations:[], hidden:new Set(), counters:new Set()};
  const later = (fn, delay) => state.timers.push(setTimeout(() => { if (active === state) fn(); }, delay));
  const animate = (node, frames, options) => state.animations.push(node.animate(frames, options));
  layer.hidden = false; layer.showPopover?.();

  const counter = byId(`arena-anger-${event.owner}`), gain = event.anger.after - event.anger.before;
  if (counter && gain > 0) {
    const badge = document.createElement('div');
    badge.className = 'arena-anger-gain';
    const label = document.createElement('strong'), value = document.createElement('span');
    label.textContent = `+${gain} Anger`; value.textContent = `${event.anger.before} → ${event.anger.after}`;
    badge.append(label, value); layer.append(badge);
    const rect = counter.getBoundingClientRect(), target = point(rect, 62);
    const notice = byId('arena-effect-notice');
    const top = notice && !notice.hidden ? notice.getBoundingClientRect().bottom + 34 : 44;
    target.y = Math.min(innerHeight - 44, Math.max(top, target.y - rect.height / 2 - 30));
    badge.style.transform = position(target);
    if (motion) {
      animate(badge, [
        {opacity:0, transform:position({...target, y:target.y + 12}, .9)},
        {opacity:1, transform:position(target), offset:.18},
        {opacity:1, transform:position(target), offset:.78},
        {opacity:0, transform:position({...target, y:target.y - 12})}
      ], {duration:1550, delay:250, fill:'both', easing:'ease-out'});
    }
  }

  const source = pile(event.owner, 'discard'), destination = pile(event.owner, 'removed');
  const cost = player.zones.removed.find(card => card.uid === event.banished.uid);
  if (motion && source && destination && cost) {
    const startRect = source.getBoundingClientRect(), endRect = destination.getBoundingClientRect();
    const start = point(startRect), end = point(endRect);
    const middle = {x:(start.x + end.x) / 2, y:Math.max(48, Math.min(start.y, end.y) - 42)};
    const ghost = document.createElement('div'); ghost.className = 'arena-banish-card';
    ghost.style.width = Math.max(32, Math.min(82, startRect.width)) + 'px';
    const image = document.createElement('img'); image.alt = '';
    image.referrerPolicy = 'no-referrer'; image.src = cardImage?.(cost) || cost.image || '';
    const label = document.createElement('span'); label.textContent = 'Banished';
    ghost.append(image, label); layer.append(ghost);
    state.flying = true;
    animate(ghost, [
      {opacity:1, transform:position(start)},
      {opacity:1, transform:position(middle, 1.18), offset:.5},
      {opacity:1, transform:position(end), offset:.88},
      {opacity:0, transform:position(end, .92)}
    ], {duration:850, fill:'both', easing:'cubic-bezier(.22,.61,.36,1)'});
    later(() => {
      state.flying = false; ghost.remove();
      for (const node of state.hidden) node.classList.remove('arena-mastery-arriving');
      state.hidden.clear();
    }, 850);
  }
  syncMasteryEffect({lastTableEffect:event, players:{[event.owner]:player}});
  later(resetMasteryEffects, motion ? 1850 : 1600);
}
