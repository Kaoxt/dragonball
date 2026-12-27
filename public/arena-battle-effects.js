import {isLandscapeCard} from './cards/card-view.js';
import {damageLabel} from './attack-damage.js?v=20261227-arena-formats';

const byId = id => document.getElementById(id);
const back = '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1';
const names = {discard:'Discarded', removed:'Banished'};
const pending = [];
let current, viewer, lastVersion, timer, active;

function anchor(owner, zone, uid) {
  const card = uid && document.querySelector('[data-card="' + CSS.escape(owner + ':' + zone + ':' + uid) + '"]');
  if (card) return card;
  if (zone === 'hand') return byId('arena-hand-count-' + owner);
  const field = document.querySelector('[data-owner="' + owner + '"][data-zone="' + zone + '"]');
  return field?.querySelector('.pile-cover, .card') || field;
}
function inPile(move) {
  return current?.players[move.owner]?.zones[move.to]?.find(card => card.uid === move.uid);
}
function clear() {
  clearTimeout(timer);
  pending.length = 0;
  active = null;
  const layer = byId('arena-battle-layer');
  layer.replaceChildren();
  layer.hidePopover?.();
  layer.hidden = true;
  byId('arena-battle-status').textContent = '';
}
export function resetBattleEffects() {
  clear(); current = null; lastVersion = -1;
}

// Capture source positions before render replaces the hand and both player fields.
export function captureBattleEffects(game, seat) {
  if (current?.matchId !== game.matchId || viewer !== seat || game.version < lastVersion) {
    clear(); viewer = seat; current = game; lastVersion = game.version; return null;
  }
  current = game;
  const previous = lastVersion;
  lastVersion = game.version;
  if (document.hidden || !['playing','finished'].includes(game.status)) { clear(); return null; }
  if (game.version <= previous) return null;
  // Undo removes all published effects and can return the same card to a hidden zone.
  if (game.undonePlayVersion !== undefined && !game.lastPileMoves && !game.lastDamage && !game.lastPlay && !game.lastTableEffect) clear();
  if (active) {
    for (const item of active.cards) if (!inPile(item.move)) item.node.remove();
    if (active.damage && !game.lastDamage) active.damage.remove();
  }
  const damage = game.lastDamage?.version > previous ? game.lastDamage : null;
  const event = game.lastTableEffect, play = game.lastPlay;
  const moves = game.lastPileMoves?.version > previous ? game.lastPileMoves.moves : [];
  const flights = moves.filter(move => {
    if (play?.version === game.lastPileMoves.version && play.uid === move.uid && play.to === move.to) return false;
    if (event?.type !== 'mastery' || event.version !== game.lastPileMoves.version ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    if (event.banished?.uid === move.uid && move.to === 'removed') return false;
    return !event.moves?.slice(0, 8).some(other => other.uid === move.uid && other.to === move.to);
  }).map(move => ({...move, origin:anchor(move.fromOwner ?? move.owner, move.from, move.uid)?.getBoundingClientRect()}));
  return damage || flights.length ? {damage, flights} : null;
}

function point(rect, owner, width) {
  const view = window.visualViewport;
  const w = view?.width || innerWidth, h = view?.height || innerHeight;
  const left = view?.offsetLeft || 0, top = view?.offsetTop || 0;
  const x = rect ? rect.left + rect.width / 2 : left + w / 2;
  const y = rect ? rect.top + rect.height / 2 : top + (owner === viewer ? h : 0);
  return {x:Math.max(left + width/2, Math.min(left + w - width/2, x)),
    y:Math.max(top + width*.75, Math.min(top + h - width*.75, y))};
}
const position = (p, scale = 1, angle = 0) =>
  'translate3d(' + p.x + 'px,' + p.y + 'px,0) translate(-50%,-50%) rotate(' + angle + 'deg) scale(' + scale + ')';

function pileFlight(layer, move, card, imageFor, delay, count) {
  const endRect = anchor(move.owner, move.to)?.getBoundingClientRect();
  const width = Math.max(40, Math.min(80, endRect?.width || 52));
  const start = point(move.origin, move.fromOwner ?? move.owner, width);
  const end = point(endRect, move.owner, width);
  const mid = point({left:(start.x + end.x)/2, top:(start.y + end.y)/2 - width*.8, width:0, height:0}, move.owner, width*1.7);
  const node = document.createElement('div'), turn = document.createElement('div');
  const front = document.createElement('img'), reverse = document.createElement('img'), label = document.createElement('span');
  node.className = 'arena-pile-flight'; node.dataset.to = move.to; node.style.width = width + 'px';
  front.alt = reverse.alt = ''; front.referrerPolicy = 'no-referrer';
  front.onerror = () => { front.onerror = null; front.src = back; };
  front.src = card.faceDown ? back : imageFor(card) || back;
  if (isLandscapeCard(front.src)) front.classList.add('arena-landscape-thumb');
  reverse.src = back; reverse.className = 'pile-flight-back';
  const hiddenOrigin = ['deck','senseiDeck'].includes(move.from) || (move.from === 'hand' && (move.fromOwner ?? move.owner) !== viewer);
  turn.className = 'pile-flight-turn'; turn.append(front, reverse);
  label.textContent = names[move.to] + (count > 1 ? ' ×' + count : '');
  node.append(turn, label); layer.append(node);
  if (hiddenOrigin) turn.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(0)'}],
    {delay:delay + 120, duration:270, fill:'backwards', easing:'ease-out'});
  node.animate([{opacity:0, transform:position(start,.86)}, {opacity:1, transform:position(start), offset:.09},
    {opacity:1, transform:position(mid,1.56,-4), offset:.48}, {opacity:1, transform:position(mid,1.56,-4), offset:.62},
    {opacity:1, transform:position(end), offset:.94}, {opacity:0, transform:position(end)}],
    {delay, duration:880, easing:'ease-in-out', fill:'both'});
  return node;
}

function present(batch, imageFor) {
  const layer = byId('arena-battle-layer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  const damage = batch.damage && current.lastDamage ? batch.damage : null;
  const groups = new Map();
  for (const move of batch.flights) {
    if (!inPile(move)) continue;
    const key = [move.owner,move.to,move.fromOwner ?? move.owner,move.from].join(':');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(move);
  }
  if (!damage && !groups.size) return 0;
  layer.hidden = false; layer.showPopover?.();
  const state = active = {cards:[], damage:null}, summary = [];
  if (damage) {
    const hit = !!(damage.life || damage.stages);
    const badge = document.createElement('strong');
    badge.className = 'arena-impact' + (hit ? ' is-hit' : '');
    badge.textContent = damage.blocked ? 'Blocked' : damageLabel(damage);
    const zone = current.players[damage.owner].zones.allies.some(c => c.uid === damage.targetUid) ? 'allies' : 'mp';
    const target = anchor(damage.owner, zone, damage.targetUid);
    const p = point(target?.getBoundingClientRect(), damage.owner, Math.min(160, innerWidth*.4));
    badge.style.left = p.x + 'px'; badge.style.top = p.y + 'px';
    layer.append(badge); state.damage = badge;
    summary.push(current.players[damage.owner].name + ' · ' + badge.textContent);
  }
  let duration = damage ? 1000 : 0;
  for (const moves of groups.values()) {
    const first = moves[0], label = names[first.to] + ' ×' + moves.length;
    summary.push(current.players[first.owner].name + ' · ' + label);
    if (reduced) {
      const badge = document.createElement('span'), rect = anchor(first.owner, first.to)?.getBoundingClientRect();
      const p = point(rect, first.owner, 78);
      badge.className = 'arena-pile-notice'; badge.textContent = label;
      badge.style.left = p.x + 'px'; badge.style.top = p.y + 'px';
      layer.append(badge); state.cards.push({node:badge,move:first}); duration = 1200;
      continue;
    }
    // Stagger small batches. Represent a large discard in one short, counted stack.
    const shown = moves.slice(0, 5);
    shown.forEach((move, index) => {
      const delay = (damage ? 350 : 0) + index * 115;
      const node = pileFlight(layer, move, inPile(move), imageFor, delay, index === shown.length - 1 ? moves.length - index : 1);
      state.cards.push({node, move}); duration = Math.max(duration, delay + 880);
    });
  }
  byId('arena-battle-status').textContent = summary.join('. ');
  return duration;
}
function runNext() {
  if (active || !pending.length || document.hidden) return;
  // Let the attack-name cut-in clear before marking the defender on the playmat.
  if (!byId('arena-play-reveal').hidden) { clearTimeout(timer); timer = setTimeout(runNext, 75); return; }
  const {batch, imageFor} = pending.shift();
  const duration = present(batch, imageFor);
  timer = setTimeout(() => {
    const layer = byId('arena-battle-layer');
    layer.replaceChildren(); layer.hidePopover?.(); layer.hidden = true;
    active = null; runNext();
  }, duration);
}
export function animateBattleEffects(batch, game, imageFor) {
  if (!batch || game.matchId !== current?.matchId || document.hidden) return;
  pending.push({batch, imageFor}); runNext();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
