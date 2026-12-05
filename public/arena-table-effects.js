// Present only confirmed actions. A fresh connection or a practice seat change
// starts at the current version and never replays a previous private draw.
const back = '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1';
const byId = id => document.getElementById(id);
const ownHandCard = (owner, uid) => document.querySelector(`#hand [data-card="${CSS.escape(owner + ':hand:' + uid)}"]`);
const duration = 1080, stagger = 800;
const draws = new Set();
let lastVersion = -1, viewingSeat = -1, nextDrawAt = 0, noticeTimer;

function hideNotice() {
  clearTimeout(noticeTimer);
  const notice = byId('arena-effect-notice');
  notice.hidePopover?.();
  notice.hidden = true;
}
function showNotice(player, title, detail, image) {
  const notice = byId('arena-effect-notice'), art = byId('arena-effect-art');
  byId('arena-effect-player').textContent = player;
  byId('arena-effect-title').textContent = title;
  byId('arena-effect-detail').textContent = detail || '';
  art.hidden = !image;
  if (image) art.src = image; else art.removeAttribute('src');
  clearTimeout(noticeTimer);
  notice.hidden = false;
  notice.showPopover?.();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    notice.animate?.([{opacity:0, translate:'0 -8px'}, {opacity:1, translate:'0 0'}], {duration:180, easing:'ease-out'});
  }
  noticeTimer = setTimeout(hideNotice, detail ? 3100 : 2100);
}
function clearDraw(state) {
  for (const job of state.jobs) {
    clearTimeout(job.startTimer); clearTimeout(job.landTimer); clearTimeout(job.finishTimer);
    job.ghost?.remove();
    job.sound?.cancel();
    if (job.uid) ownHandCard(state.owner, job.uid)?.classList.remove('arena-draw-pending');
  }
  draws.delete(state);
  if (!draws.size) {
    const layer = byId('arena-draw-layer');
    layer.hidePopover?.();
    layer.hidden = true; nextDrawAt = 0;
  }
}
function clearEffects() {
  for (const state of draws) clearDraw(state);
  hideNotice();
}
export function resetTableEffects() {
  clearEffects(); lastVersion = -1; viewingSeat = -1;
}
function syncHand() {
  for (const state of draws) {
    if (!state.mine || state.reduced) continue;
    for (const job of state.jobs) {
      if (job.done) continue;
      const card = ownHandCard(state.owner, job.uid);
      if (card) card.classList.add('arena-draw-pending');
      else finishCard(state, job);
    }
  }
}
function finishCard(state, job) {
  if (!draws.has(state) || job.done) return;
  job.done = true;
  clearTimeout(job.startTimer); clearTimeout(job.landTimer); clearTimeout(job.finishTimer);
  job.ghost?.remove();
  if (job.uid) ownHandCard(state.owner, job.uid)?.classList.remove('arena-draw-pending');
  if (state.jobs.every(card => card.done)) clearDraw(state);
}

// Project offscreen deck/hand positions onto the nearest visible edge. The
// board stays where the player scrolled, including when watching the other seat.
function endpoint(rect, w, towardHand, mine) {
  const limit = (value, size, margin) => Math.min(size - margin, Math.max(margin, value));
  return {
    x: limit(rect ? rect.left + rect.width / 2 : innerWidth / 2, innerWidth, w / 2 + 2),
    y: limit(rect ? rect.top + rect.height / 2 : towardHand === mine ? innerHeight : 0,
      innerHeight, w * .7 + 2),
    width:w
  };
}
function transform(point, width, angle = 0) {
  return `translate3d(${point.x}px,${point.y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${point.width / width})`;
}
function flyCard(state, job) {
  if (!draws.has(state) || job.done || document.hidden) return;
  job.sound = state.sound?.('draw');
  if (state.reduced) {
    job.finishTimer = setTimeout(() => finishCard(state, job), 300);
    return;
  }
  const deck = document.querySelector(`[data-owner="${state.owner}"][data-zone="deck"] .pile > .card.back`);
  const deckRect = deck?.getBoundingClientRect();
  const handCard = job.uid && ownHandCard(state.owner, job.uid);
  if (state.mine && !handCard) { finishCard(state, job); return; }
  const sideways = handCard?.dataset?.orientation === 'sideways';
  const width = Math.min(state.mine ? 300 : 176, innerWidth * .60, innerHeight * .46);
  const center = {x:innerWidth / 2, y:innerHeight * (state.mine ? .48 : .40), width};
  const start = endpoint(deckRect, deckRect?.width || 56, false, state.mine);
  const ghost = document.createElement('div'), turn = document.createElement('div');
  ghost.className = 'arena-draw-card'; turn.className = 'arena-draw-turn';
  ghost.style.width = width + 'px';
  const reverse = document.createElement('img');
  reverse.className = 'arena-draw-back'; reverse.alt = ''; reverse.src = back;
  turn.append(reverse);
  if (state.mine) {
    const face = document.createElement('span');
    face.className = 'arena-draw-face';
    face.textContent = handCard.getAttribute('aria-label');
    const src = handCard.querySelector('img')?.getAttribute('src');
    if (src) {
      const image = document.createElement('img');
      image.alt = ''; image.src = src; image.referrerPolicy = 'no-referrer';
      if (sideways) image.className = 'sideways';
      face.append(image);
    }
    turn.append(face);
  }
  ghost.append(turn); job.ghost = ghost;
  byId('arena-draw-layer').append(ghost);
  const angle = sideways ? -90 : 0;
  ghost.style.transform = transform(center, width, angle);
  ghost.animate([
    {transform:transform(start, width, -5)},
    {transform:transform({...center, width:width * 1.025}, width, angle + 2), offset:.82},
    {transform:transform(center, width, angle)}
  ], {duration:255, easing:'cubic-bezier(.18,.7,.28,1)'});
  if (state.mine) {
    turn.style.transform = 'rotateY(180deg)';
    turn.animate([{transform:'rotateY(0deg)'}, {transform:'rotateY(180deg)'}],
      {duration:240, easing:'ease-out'});
  }
  // Re-measure the actual destination after the reading pause in case of a scroll or render.
  job.landTimer = setTimeout(() => {
    if (!draws.has(state) || job.done) return;
    const target = state.mine ? ownHandCard(state.owner, job.uid) : byId('arena-hand-count-' + state.owner);
    const rect = target?.getBoundingClientRect();
    const end = endpoint(rect, state.mine ? rect?.width || 56 : 21, true, state.mine);
    const landing = transform(end, width, state.mine ? 0 : -4);
    ghost.style.transform = landing;
    ghost.animate([
      {transform:transform(center, width, angle), opacity:1},
      {transform:landing, opacity:state.mine ? 1 : .25}
    ], {duration:280, easing:'cubic-bezier(.4,0,.35,1)', fill:'forwards'});
    job.finishTimer = setTimeout(() => finishCard(state, job), 280);
  }, duration - 280);
}

export function animateTableEffect(game, seat, sound) {
  const event = game.lastTableEffect;
  if (viewingSeat !== seat || lastVersion < 0 || game.version < lastVersion) {
    resetTableEffects(); viewingSeat = seat; lastVersion = game.version; return;
  }
  const fresh = event && event.version > lastVersion;
  lastVersion = Math.max(lastVersion, game.version);
  if (document.hidden || game.status !== 'playing' || !event) { clearEffects(); return; }
  syncHand();
  if (!fresh) return;
  const owner = event.owner, player = game.players[owner], mine = seat === owner;
  if (!player) return;
  const actor = mine ? 'You' : player.name;
  if (event.type === 'mastery' && player.mastery) {
    showNotice(actor + ' used', player.mastery.name, event.detail, player.mastery.image);
    const card = document.querySelector(`[data-card="${CSS.escape(owner + ':mastery:' + player.mastery.uid)}"]`);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      card?.animate?.([{filter:'brightness(1)'},{filter:'brightness(1.45)',offset:.4},{filter:'brightness(1)'}],
        {duration:680, easing:'ease-out'});
    }
    sound?.('reveal');
    return;
  }
  if (event.type !== 'draw' || ![1, 3].includes(event.count)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  const jobs = mine ? player.zones.hand.slice(-event.count).map(card => ({uid:card.uid}))
    : Array.from({length:event.count}, () => ({}));
  const state = {owner, mine, jobs, reduced, sound};
  draws.add(state);
  if (!mine || reduced) showNotice('', `${actor} drew ${event.count === 1 ? 'a card' : event.count + ' cards'}.`, '', '');
  if (!reduced) {
    const layer = byId('arena-draw-layer');
    layer.hidden = false; layer.showPopover?.(); syncHand();
  }
  const spacing = reduced ? 125 : stagger;
  const start = Math.max(performance.now(), nextDrawAt);
  nextDrawAt = start + jobs.length * spacing;
  jobs.forEach((job, i) => {
    const delay = start + i * spacing - performance.now();
    if (delay <= 0) flyCard(state, job);
    else job.startTimer = setTimeout(() => flyCard(state, job), delay);
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearEffects(); });
