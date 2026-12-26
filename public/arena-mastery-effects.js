import {isLandscapeCard} from './cards/card-view.js';
// Animate public movement metadata. Unrevealed draws always use the card back.
const byId = id => document.getElementById(id);
const back = '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1';
const pile = (owner, zone) => document.querySelector('[data-owner="' + owner + '"][data-zone="' + zone +
  '"] .pile-cover');
let active;

function anchor(owner, zone) {
  if (zone === 'hand') return byId('arena-hand-count-' + owner);
  return pile(owner, zone) || document.querySelector('[data-owner="' + owner + '"][data-zone="' + zone +
    '"]') || byId('arena-anger-' + owner);
}

function point(rect) {
  return {
    x: Math.max(32, Math.min(innerWidth - 32, rect.left + rect.width / 2)),
    y: Math.max(48, Math.min(innerHeight - 48, rect.top + rect.height / 2))
  };
}
const position = (p, scale = 1) => 'translate3d(' + p.x + 'px,' + p.y + 'px,0) translate(-50%,-50%) scale(' +
  scale + ')';

function restoreTargets(state) {
  for (const node of state.hidden) node.classList.remove('arena-mastery-arriving');
  for (const node of state.counters) node.classList.remove('arena-anger-raised');
  state.hidden.clear();
  state.counters.clear();
}
export function resetMasteryEffects() {
  if (active) {
    for (const timer of active.timers) clearTimeout(timer);
    for (const a of active.animations) a.cancel();
    restoreTargets(active);
    active = null;
  }
  const layer = byId('arena-mastery-layer');
  if (layer) {
    layer.replaceChildren();
    layer.hidePopover?.();
    layer.hidden = true;
  }
}
export function syncMasteryEffect(game) {
  if (!active) return;
  const e = active.event;
  if (game.lastTableEffect?.version !== e.version || game.lastTableEffect?.type !== 'mastery') {
    resetMasteryEffects();
    return;
  }
  restoreTargets(active);
  if (active.motion)
    for (const change of active.changes) {
      const el = byId('arena-' + change.counter + '-' + change.owner);
      if (el) {
        el.classList.add('arena-anger-raised');
        active.counters.add(el);
      }
    }
}
export function animateMasteryEffect(event, player, cardImage) {
  resetMasteryEffects();
  const layer = byId('arena-mastery-layer');
  if (!layer) return;
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
  const changes = event.counters?.length ? event.counters : event.anger ? [{
    owner: event.owner,
    counter: 'anger',
    ...event.anger
  }] : [];
  const moves = event.moves?.length ? event.moves : event.banished ? [{
    owner: event.owner,
    from: 'discard',
    to: 'removed',
    ...event.banished
  }] : [];
  if (!changes.length && !moves.length && !event.revealed) return;
  const state = active = {
    event,
    motion,
    changes,
    timers: [],
    animations: [],
    hidden: new Set(),
    counters: new Set()
  };
  const later = (fn, ms) => state.timers.push(setTimeout(() => {
    if (active === state) fn();
  }, ms));
  const animate = (node, frames, options) => state.animations.push(node.animate(frames, options));
  layer.hidden = false;
  layer.showPopover?.();
  changes.forEach((change, index) => {
    const counter = byId('arena-' + change.counter + '-' + change.owner) || byId('arena-anger-' + change
      .owner);
    if (!counter || change.after === change.before) return;
    const badge = document.createElement('div'),
      label = document.createElement('strong'),
      value = document.createElement('span');
    badge.className = 'arena-anger-gain arena-power-counter';
    const delta = change.after - change.before;
    label.textContent = (delta > 0 ? '+' : '') + delta + ' ' + ({
      anger: 'Anger',
      stages: 'Stages',
      level: 'Level'
    } [change.counter] || change.counter);
    value.textContent = change.before + ' → ' + change.after;
    badge.append(label, value);
    layer.append(badge);
    const target = point(counter.getBoundingClientRect());
    target.y = Math.max(96, Math.min(innerHeight - 48, target.y - 44 - index * 52));
    badge.style.transform = position(target);
    if (motion) animate(badge, [{
      opacity: 0,
      transform: position({
        ...target,
        y: target.y + 12
      }, .9)
    }, {
      opacity: 1,
      transform: position(target),
      offset: .18
    }, {
      opacity: 1,
      transform: position(target),
      offset: .78
    }, {
      opacity: 0,
      transform: position({
        ...target,
        y: target.y - 12
      })
    }], {
      duration: 1550,
      delay: 200,
      fill: 'both',
      easing: 'ease-out'
    });
  });
  if (motion) moves.slice(0, 8).forEach((move, index) => {
    const from = anchor(move.owner, move.from),
      to = anchor(move.toOwner ?? move.owner, move.to);
    if (!from || !to) return;
    const start = point(from.getBoundingClientRect()),
      end = point(to.getBoundingClientRect()),
      middle = {
        x: (start.x + end.x) / 2,
        y: Math.max(48, Math.min(start.y, end.y) - 42)
      };
    const ghost = document.createElement('div'),
      img = document.createElement('img'),
      label = document.createElement('span');
    ghost.className = 'arena-banish-card';
    ghost.style.width = Math.max(36, Math.min(82, from.getBoundingClientRect().width)) + 'px';
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.src = move.hidden ? back : cardImage?.({
      id: move.id
    }) || back;
    if (isLandscapeCard(img.src)) img.classList.add('arena-landscape-thumb');
    label.textContent = move.to === 'removed' ? 'Banished' : move.to === 'hand' ? 'Drawn' : move.to ===
      'discard' ? 'Discarded' : move.to === 'deck' ? 'Rejuvenated' : 'In play';
    ghost.append(img, label);
    layer.append(ghost);
    animate(ghost, [{
      opacity: 1,
      transform: position(start)
    }, {
      opacity: 1,
      transform: position(middle, 1.16),
      offset: .5
    }, {
      opacity: 1,
      transform: position(end),
      offset: .9
    }, {
      opacity: 0,
      transform: position(end, .92)
    }], {
      duration: 850,
      delay: index * 65,
      fill: 'both',
      easing: 'cubic-bezier(.22,.61,.36,1)'
    });
    later(() => ghost.remove(), 850 + index * 65);
  });
  if (event.revealed) {
    const reveal = document.createElement('div'),
      img = document.createElement('img'),
      label = document.createElement('span');
    reveal.className = 'arena-banish-card';
    reveal.style.width = '100px';
    reveal.style.transform = position({
      x: innerWidth / 2,
      y: innerHeight / 2
    });
    img.src = cardImage?.(event.revealed) || event.revealed.image;
    if (isLandscapeCard(event.revealed)) img.classList.add('arena-landscape-thumb');
    img.alt = event.revealed.name;
    label.textContent = 'Revealed';
    reveal.append(img, label);
    layer.append(reveal);
  }
  syncMasteryEffect({
    lastTableEffect: event
  });
  later(resetMasteryEffects, motion ? 1950 : 1600);
}
