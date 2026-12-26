import {isLandscapeCard} from './cards/card-view.js';
import { animateMasteryEffect, syncMasteryEffect, resetMasteryEffects } from './arena-mastery-effects.js?v=20261226-wide-cards';

// Present only confirmed actions. A fresh connection or a practice seat change
// starts at the current version and never replays a previous private draw.
const back = '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1';
const byId = id => document.getElementById(id);
const ownHandCard = (owner, uid) => document.querySelector(`#hand [data-card="${CSS.escape(owner + ':hand:' + uid)}"]`);
const arrivalDuration = 255, flipDuration = 240, landingDuration = 280;
const normalHold = 800, artworkWait = 4000;
const draws = new Set();
const afterDraws = [];
export function afterTableDraws(run) {
  if (draws.size) afterDraws.push(run);
  else run();
}
let lastVersion = -1, viewingSeat = -1, centerJob, noticeTimer;
let viewportFrame = 0;

function visibleViewport() {
  const view = globalThis.visualViewport;
  return {left:view?.offsetLeft || 0, top:view?.offsetTop || 0, width:view?.width || innerWidth, height:view?.height || innerHeight};
}

function resizeDraw() {
  if (!centerJob?.recenter || viewportFrame) return;
  viewportFrame = requestAnimationFrame(() => {
    viewportFrame = 0;
    centerJob?.recenter?.();
  });
}
globalThis.addEventListener?.('resize', resizeDraw);
globalThis.visualViewport?.addEventListener('resize', resizeDraw);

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
  art.classList.toggle('arena-landscape-thumb', isLandscapeCard(image));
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
function removeDrawCard(state, job) {
  job.done = true;
  clearTimeout(job.revealTimer); clearTimeout(job.landTimer); clearTimeout(job.finishTimer);
  job.ghost?.remove(); job.sound?.cancel();
  if (job.uid) ownHandCard(state.owner, job.uid)?.classList.remove('arena-draw-pending');
  if (centerJob === job) centerJob = null;
}
function clearDraw(state) {
  for (const job of state.jobs) if (!job.done) removeDrawCard(state, job);
  draws.delete(state);
  if (!draws.size) {
    const layer = byId('arena-draw-layer');
    layer.hidePopover?.();
    layer.hidden = true;
    for (const run of afterDraws.splice(0)) queueMicrotask(run);
  }
}
function clearEffects() {
  for (const state of draws) clearDraw(state);
  resetMasteryEffects();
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
  removeDrawCard(state, job);
  if (state.jobs.every(card => card.done)) clearDraw(state);
  startNextDraw();
}

// Only one card reveals at the center. A slow first face keeps a three-card draw in order.
function startNextDraw() {
  if (centerJob || document.hidden) return;
  for (const state of draws) {
    if (!state.ready) return;
    const job = state.jobs.find(card => !card.started && !card.done);
    if (!job) continue;
    job.started = true; centerJob = job;
    flyCard(state, job);
    return;
  }
}
function leaveCenter(job) {
  if (centerJob !== job) return;
  centerJob = null;
  startNextDraw();
}
function drawArtwork(card) {
  const src = card?.querySelector('img')?.getAttribute('src');
  if (!src) return null;
  const image = new Image();
  image.alt = ''; image.referrerPolicy = 'no-referrer';
  if (card.dataset.orientation === 'landscape') image.className = 'landscape';
  return new Promise(resolve => {
    image.onload = async () => {
      try { await image.decode?.(); resolve(image); }
      catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

// Project offscreen deck/hand positions onto the nearest visible edge. The
// board stays where the player scrolled, including when watching the other seat.
function endpoint(rect, w, towardHand, mine, view) {
  const limit = (value, size, margin) => Math.min(size - margin, Math.max(margin, value));
  return {
    x: view.left + limit(rect ? rect.left + rect.width / 2 - view.left : view.width / 2, view.width, w / 2 + 2),
    y: view.top + limit(rect ? rect.top + rect.height / 2 - view.top : towardHand === mine ? view.height : 0,
      view.height, w * .7 + 2),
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
    job.landTimer = setTimeout(() => leaveCenter(job), 125);
    job.finishTimer = setTimeout(() => finishCard(state, job), 300);
    return;
  }
  const deck = document.querySelector(`[data-owner="${state.owner}"][data-zone="deck"] .pile > .card.back`);
  const deckRect = deck?.getBoundingClientRect();
  const handCard = job.uid && ownHandCard(state.owner, job.uid);
  if (state.mine && !handCard) { finishCard(state, job); return; }
  const angle = handCard?.dataset.orientation === 'landscape' ? 90 : 0;
  const ghost = document.createElement('div'), turn = document.createElement('div');
  ghost.className = 'arena-draw-card'; turn.className = 'arena-draw-turn';
  const reverse = document.createElement('img');
  reverse.className = 'arena-draw-back'; reverse.alt = ''; reverse.src = back;
  turn.append(reverse); ghost.append(turn);
  job.ghost = ghost;
  byId('arena-draw-layer').append(ghost);
  let width, center, centered;
  job.recenter = () => {
    const view = visibleViewport();
    width = Math.min(state.mine ? 300 : 176, view.width * .60, view.height * .46);
    center = {x:view.left + view.width / 2, y:view.top + view.height * (state.mine ? .48 : .40), width};
    centered = transform(center, width, angle);
    ghost.style.width = width + 'px';
    ghost.style.transform = centered;
  };
  job.recenter();
  const started = performance.now(), start = endpoint(deckRect, deckRect?.width || 56, false, state.mine, visibleViewport());
  ghost.animate([
    {transform:transform(start, width, -5)},
    {transform:transform({...center, width:width * 1.025}, width, angle + 2), offset:.82},
    {transform:centered}
  ], {duration:arrivalDuration, easing:'cubic-bezier(.18,.7,.28,1)'});
  // Re-measure the destination when the card leaves the center in case the table scrolled.
  function land() {
    if (centerJob !== job) return;
    const target = state.mine ? ownHandCard(state.owner, job.uid) : byId('arena-hand-count-' + state.owner);
    const rect = target?.getBoundingClientRect();
    const shortEdge = angle ? rect?.height : rect?.width;
    const end = endpoint(rect, state.mine ? shortEdge || 56 : 21, true, state.mine, visibleViewport());
    // A large hand can scroll past this card. Land at the visible edge of its fan.
    if (state.mine && rect) {
      const fan = byId('hand').getBoundingClientRect();
      const half = end.width * (angle ? .7 : .5);
      end.x = Math.max(fan.left + half, Math.min(fan.right - half, end.x));
    }
    const landing = transform(end, width, state.mine ? angle : -4);
    ghost.style.transform = landing;
    ghost.animate([
      {transform:centered, opacity:1},
      {transform:landing, opacity:state.mine ? 1 : .25}
    ], {duration:landingDuration, easing:'cubic-bezier(.4,0,.35,1)', fill:'forwards'});
    job.finishTimer = setTimeout(() => finishCard(state, job), landingDuration);
    leaveCenter(job);
  }
  // A missing face can never hold up the hand. All faces in one draw load concurrently.
  job.landTimer = setTimeout(land, job.art ? Math.max(normalHold, state.artDeadline - started) : normalHold);
  if (!job.art) return;
  job.revealTimer = setTimeout(async () => {
    const image = await job.art;
    if (centerJob !== job || !turn.isConnected) return;
    let displayTime = 0;
    if (image) {
      const face = document.createElement('span');
      face.className = 'arena-draw-face'; face.append(image); turn.append(face);
      turn.style.transform = 'rotateY(180deg)';
      turn.animate([
        {transform:'rotateY(0deg) scale(1)'},
        {transform:'rotateY(155deg) scale(1.065)', offset:.72},
        {transform:'rotateY(180deg) scale(1)'}
      ], {duration:flipDuration, easing:'ease-out'});
      displayTime = flipDuration + 350;
    }
    clearTimeout(job.landTimer);
    job.landTimer = setTimeout(land, Math.max(displayTime, normalHold - (performance.now() - started)));
  }, arrivalDuration);
}

// The hand is already rendered, but entry effects may hold presentation for
// several seconds. Reserve the exact incoming cards before the first paint.
export function captureTableEffect(game, seat, sound, cardImage, revealed) {
  const event = game.lastTableEffect;
  if (viewingSeat !== seat || lastVersion < 0 || game.version < lastVersion) {
    resetTableEffects(); viewingSeat = seat; lastVersion = game.version; return;
  }
  const fresh = event && event.version > lastVersion;
  lastVersion = Math.max(lastVersion, game.version);
  if (document.hidden || game.status !== 'playing' || !event) { clearEffects(); return; }
  // A discard-down choice needs the actual hand immediately, even mid-deal.
  if (game.pendingPower?.sourceName === 'Discard Step' && game.pendingPower.chooser === seat) {
    for (const draw of draws) clearDraw(draw);
    if (event.type === 'draw') return;
  }
  syncHand();
  syncMasteryEffect(game);
  if (!fresh) return;
  const owner = event.owner, player = game.players[owner], mine = seat === owner;
  if (!player) return;
  const actor = mine ? 'You' : player.name;
  if (event.type !== 'draw') {
    return {present: () => presentEffect(event, owner, player, actor, sound, cardImage, revealed)};
  }
  if (![1, 2, 3].includes(event.count)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  const jobs = mine ? player.zones.hand.slice(-event.count).map(card => ({
    uid:card.uid, art:reduced ? null : drawArtwork(ownHandCard(owner, card.uid))
  }))
    : Array.from({length:event.count}, () => ({}));
  if (!jobs.length) return;
  const state = {owner, mine, jobs, reduced, sound, ready:false};
  draws.add(state);
  syncHand();
  return {
    cancel() { if (draws.has(state)) clearDraw(state); },
    present() {
      if (!draws.has(state) || state.ready) return;
      state.ready = true;
      state.artDeadline = performance.now() + artworkWait;
      if (!mine || reduced) showNotice('', `${actor} drew ${event.count === 1 ? 'a card' : event.count + ' cards'}.`, '', '');
      if (!reduced) {
        const layer = byId('arena-draw-layer');
        layer.hidden = false; layer.showPopover?.();
      }
      startNextDraw();
    }
  };
}

function presentEffect(event, owner, player, actor, sound, cardImage, revealed) {
  if (event.type === 'powerUp') {
    const allies = event.allies || [];
    showNotice(player.name, 'Power Up', [`MP +${event.gain} stages`, ...allies.map(ally =>
      `${player.zones.allies.find(c=>c.uid===ally.uid)?.name || 'Ally'} +${ally.gain}`)].join(' · '), '');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const [zone,uid] of [['mp',event.mpUid],...allies.map(ally=>['allies',ally.uid])]) {
        const card = document.querySelector(`[data-card="${CSS.escape(owner+':'+zone+':'+uid)}"]`);
        card?.animate?.([{filter:'brightness(1)'},{filter:'brightness(1.45) drop-shadow(0 0 6px #69bfff)',offset:.45},{filter:'brightness(1)'}],{duration:850});
      }
    }
    return;
  }
  if (event.type === 'attackResponse') {
    const tookHit = event.choice === 'take';
    showNotice(actor + (tookHit ? ' took the hit' : ' chose manual defense'), event.name,
      tookHit ? 'Damage resolves automatically. Resolve printed HIT effects.' : 'Resolve the defense on the table.', '');
    return;
  }
  if (event.type === 'mastery') {
    const source=event.sourceType==='sensei'?player.sensei:player.mastery;
    const art=event.sourceImage?{image:event.sourceImage}:source;
    const presented = event.triggered || revealed?.has(event.sourceUid);
    if (!presented) showNotice(actor + ' used', event.sourceName||source?.name||'Card power', event.detail, art&&cardImage(art));
    animateMasteryEffect(event, player, cardImage);
    const card = document.querySelector(`[data-card="${CSS.escape(owner + ':' + (event.sourceType||'mastery') + ':' + (event.sourceUid||source?.uid))}"]`);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      card?.animate?.([{filter:'brightness(1)'},{filter:'brightness(1.45)',offset:.4},{filter:'brightness(1)'}],
        {duration:680, easing:'ease-out'});
    }
    if (!presented) sound?.('reveal');
    return;
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearEffects(); });


