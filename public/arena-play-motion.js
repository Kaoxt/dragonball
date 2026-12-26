import {isLandscapeCard} from './cards/card-view.js';
let initialized = false, lastVersion = -1, currentGame, active = null;
const queue = [];
const $ = id => document.getElementById(id);
const areas = {mp:'Main Personality', mastery:'Mastery', discard:'Discard pile', removed:'Banished pile', noncombat:'Setups', drills:'Drills', allies:'Allies', dragonballs:'Dragon Balls', location:'Battleground / Location', combat:'Combat cards'};
const cardNode = (owner, zone, uid) => document.querySelector(`[data-card="${CSS.escape(`${owner}:${zone}:${uid}`)}"]`);
const visible = r => r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function cardsAt(play) {
  const p = currentGame?.players[play.owner];
  if (play.to === 'mp') return p?.personalities.slice(p.level-1, p.level);
  if (play.to === 'mastery') return p?.mastery ? [p.mastery] : [];
  return p?.zones[play.to];
}
function currentPublicZone(play) {
  return Object.keys(areas).find(to=>cardsAt({...play,to})?.some(c=>c.uid===play.uid&&!c.faceDown));
}
// A power snapshots the public source at activation. It can finish resolving
// after the Personality levels up or the Drill leaves play.
const stillPublic = motion => !!motion.power ||
  (motion.play.version !== currentGame?.undonePlayVersion && !!currentPublicZone(motion.play));
const destinationFor = play => {
  const to=currentPublicZone(play)||play.to;
  return cardNode(play.owner,to,play.uid)||document.querySelector(`[data-owner="${play.owner}"][data-zone="${to}"] .pile-cover`);
};

// The server commits once. This small client-only queue presents confirmed public plays
// to both seats without timers, extra messages or animation work on the server.
export function capturePlayMotion(game, seat, imageFor = card => card.image) {
  currentGame = game;
  const play = game.lastPlay;
  if (!initialized) { initialized = true; lastVersion = game.version ?? play?.version ?? -1; return null; }
  if (document.hidden || game.status !== 'playing') { clearVisuals(); lastVersion = game.version; return null; }
  if (active && !stillPublic(active.motion)) finish(active);
  if (!play || play.version <= lastVersion) return null;
  lastVersion = play.version;
  const zone = currentPublicZone(play);
  const card = zone && cardsAt({...play, to:zone})?.find(c => c.uid === play.uid);
  if (!areas[play.to] || !card?.name || card.faceDown) return null;
  const from = cardNode(play.owner,play.from,play.uid);
  const origin = from?.getBoundingClientRect();
  return {origin:visible(origin) ? {left:origin.left,top:origin.top,width:origin.width,height:origin.height} : null, play:{...play}, name:card.name, image:imageFor(card), landscape:isLandscapeCard(card), player:game.players[play.owner].name, mine:play.owner === seat};
}

function syncDestinations() {
  document.querySelectorAll('.arena-play-pending').forEach(node => node.classList.remove('arena-play-pending'));
  for (const motion of [...(active ? [active.motion] : []), ...queue]) {
    if (motion.power) continue;
    const {play} = motion, card = cardNode(play.owner, play.to, play.uid);
    // A pile can already have another card on top while this reveal is queued.
    if (card || cardsAt(play)?.at(-1)?.uid === play.uid) destinationFor(play)?.classList.add('arena-play-pending');
  }
}
function finish(state, completed = true) {
  if (active !== state) return;
  active = null;
  clearTimeout(state.timer); clearTimeout(state.fallback);
  state.animation?.cancel(); state.ghost?.remove();
  state.backAnimation?.cancel();
  state.sounds?.forEach(sound => sound?.cancel());
  const back = $('arena-play-reveal-back');
  if (back) back.hidden = true;
  const image = $('arena-play-reveal-image');
  image.onload = image.onerror = null;
  $('arena-play-reveal').hidePopover?.();
  $('arena-play-reveal').hidden = true;
  syncDestinations();
  if (completed) state.motion.onFinish?.();
  showNext();
}
function clearVisuals() {
  queue.length = 0;
  if (active) finish(active, false);
  syncDestinations();
}
export function resetPlayMotion() {
  clearVisuals(); initialized = false; lastVersion = -1; currentGame = null;
}

function flyToDestination(state) {
  if (active !== state) return;
  if (document.hidden || reduced()) {
    if (!document.hidden && stillPublic(state.motion)) state.motion.sound?.('land');
    finish(state); return;
  }
  const image = $('arena-play-reveal-image'), start = image.getBoundingClientRect();
  const back = $('arena-play-reveal-back');
  if (back) back.hidden = true;
  // Cleanup can move the attacking or blocking card while its name is on screen.
  // The confirmed pile flight presents that move from the combat area.
  const play = state.motion.play;
  if (play.cue && currentPublicZone(play) !== play.to) { finish(state); return; }
  const destination = destinationFor(play);
  if (!destination || !image.naturalWidth || !image.animate) { finish(state); return; }
  // Keep the reveal centered even when the player is scrolled down to their hand.
  // Only after the reading pause, bring the receiving pile/area into view.
  if (!visible(destination.getBoundingClientRect())) {
    if (state.motion.play.cue) { finish(state); return; }
    destination.scrollIntoView({block:'center',behavior:'instant'});
  }
  const end = destination.getBoundingClientRect();
  if (!visible(end)) { finish(state); return; }
  // Animate the footprint independently of the rotation on a restored face.
  const face = image.cloneNode(false);
  face.removeAttribute('id'); face.alt = '';
  const ghost = state.motion.landscape ? document.createElement('div') : face;
  if (ghost !== face) ghost.append(face);
  ghost.className = 'arena-play-ghost'; ghost.setAttribute('aria-hidden','true');
  Object.assign(ghost.style,{left:`${start.left}px`,top:`${start.top}px`,width:`${start.width}px`,height:`${start.height}px`});
  $('arena-play-reveal').append(ghost); state.ghost = ghost;
  $('arena-play-reveal').classList.add('is-flying');
  state.sounds.push(state.motion.sound?.('travel'));
  const x = end.left-start.left, y = end.top-start.top, sx = end.width/start.width, sy = end.height/start.height;
  const animation = ghost.animate([
    {transform:'translate(0,0) scale(1)',opacity:1},
    {transform:`translate(${x*.55}px,${y*.55-18}px) scale(${1+(sx-1)*.55},${1+(sy-1)*.55})`,opacity:1,offset:.48},
    {transform:`translate(${x}px,${y-2}px) scale(${sx*1.04},${sy*1.04})`,opacity:1,offset:.86},
    {transform:`translate(${x}px,${y}px) scale(${sx},${sy})`,opacity:1}
  ],{duration:380,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
  state.animation = animation;
  const land = () => {
    if (active !== state) return;
    if (!document.hidden && stillPublic(state.motion)) state.motion.sound?.('land');
    finish(state);
  };
  animation.onfinish = land;
  animation.oncancel = () => finish(state);
  state.fallback = setTimeout(land, 550);
}
function showNext() {
  if (active || document.hidden) return;
  let motion;
  while ((motion = queue.shift()) && !stillPublic(motion)) { /* Skip undone or privately moved cards. */ }
  if (!motion) { syncDestinations(); return; }
  const state = active = {motion, sounds:[]};
  const overlay = $('arena-play-reveal'), panel = $('arena-play-reveal-panel'), image = $('arena-play-reveal-image');
  const cue = motion.play.cue, who = motion.mine ? 'You' : motion.player;
  overlay.toggleAttribute('data-landscape', motion.landscape);
  overlay.toggleAttribute('data-pile', !cue && ['discard','removed'].includes(motion.play.to));
  if (cue) overlay.setAttribute('data-combat', cue.kind);
  else overlay.removeAttribute('data-combat');
  if (motion.power) overlay.setAttribute('data-power', motion.power);
  else overlay.removeAttribute('data-power');
  $('arena-play-reveal-player').textContent = cue ? `${who} · ${cue.label}` : `${who} ${motion.play.from === 'hand' ? 'played' : 'used'}`;
  $('arena-play-reveal-name').textContent = motion.name;
  $('arena-play-reveal-destination').textContent = cue
    ? (cue.kind === 'attack' && cue.detail ? 'Damage · ' : '') + cue.detail
    : motion.play.to === 'discard' ? 'Discarded' : motion.play.to === 'removed' ? 'Banished' : `Next: ${areas[motion.play.to]}`;
  image.hidden = !motion.image;
  const hold = () => {
    if (active !== state || state.holding) return;
    state.holding = true; clearTimeout(state.timer);
    state.sounds.push(motion.sound?.('reveal'));
    if (!reduced() && panel.animate) {
      const rect = panel.getBoundingClientRect(), origin = motion.origin;
      const dx = origin ? origin.left + origin.width/2 - rect.left - rect.width/2 : 0;
      const dy = origin ? origin.top + origin.height/2 - rect.top - rect.height/2 : (motion.mine ? 90 : -90);
      const scale = origin ? Math.min(.8, Math.max(.2, origin.height/rect.height)) : .72;
      state.animation = panel.animate([
        {transform:`translate(${dx}px,${dy}px) scale(${scale})`,opacity:.3},
        {transform:'translate(0,-6px) scale(1.025)',opacity:1,offset:.78},
        {transform:'translate(0,0) scale(1)',opacity:1}
      ],{duration:380,easing:'cubic-bezier(.18,.7,.22,1)'});
      overlay.classList.add('is-revealing');
    }
    // An activated card stays on the table. Only a played card flies to a zone.
    state.timer = motion.power ? setTimeout(() => finish(state), 2100)
      : setTimeout(() => flyToDestination(state), cue ? 1650 : 2200);
  };
  image.onload = hold;
  image.onerror = () => { image.hidden = true; hold(); };
  if (motion.image) image.src = motion.image;
  else image.removeAttribute('src');
  overlay.hidden = false;
  overlay.classList.remove('is-flying','is-revealing');
  overlay.showPopover?.();
  if (!motion.image || image.complete) hold();
  else state.timer = setTimeout(hold, 1500);
  syncDestinations();
}
export function animatePlayMotion(motion, sound) {
  if (motion) queue.push({...motion, sound});
  syncDestinations(); showNext();
}

// Share the attack reveal and its reading queue with the turn notices. Do
// not advance the notice queue until this card has actually been shown.
export function revealPower({kind, label, player, source, name, detail}, imageFor, sound, onFinish) {
  const motion = {power:kind, name, player, image:imageFor(source), landscape:isLandscapeCard(source),
    play:{cue:{kind:'power', label, detail}}, sound, onFinish};
  queue.push(motion);
  showNext();
  return () => {
    if (active?.motion === motion) finish(active, false);
    else {
      const index = queue.indexOf(motion);
      if (index >= 0) queue.splice(index, 1);
    }
  };
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearVisuals(); });

