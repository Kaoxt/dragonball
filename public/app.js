import {setupPublicTables} from './arena-lobby.js?v=20261228-avatars';
import {renderGatefoldDetail} from './cards/gatefold-detail.js';
import {characterHTML, styleCharacterPortraits, powerIcon} from './arena-character.js?v=20261228-avatars';
import {setupMatchResults} from './arena-results.js?v=20261228-avatars';
import {needsSenseiChoice, setupSenseiChoice} from './arena-sensei-setup.js?v=20261226-wide-cards';
import {printedAlignment} from './arena-setup-rules.js?v=20261208-coin-flip';
import {setupMatchup} from './arena-matchup.js?v=20261228-avatars';
import {scouterHTML} from './arena-scouter.js?v=20261226-arena-effects';
import {setupTablePowerChoices} from './arena-powers.js?v=20261228-regional-deck';
import {cardViewImage, isLandscapeCard} from './cards/card-view.js';
import { powerChart, personalityPower } from './personality-power.js';
import {readDecks, exportDeck, count as countCards} from './decks/store.js?v=20261228-avatars';
import {formats, gtRules, validateFormat} from './arena-formats.js?v=20261228-regional-deck';
import { practiceDeck, playtestDeck, gtPracticeDeck } from './practice-deck.js?v=20261227-arena-formats';
import { attackPower, cardPlayPlan, defensePower, handAttackRestriction, isHandDefense } from './card-play.js?v=20261228-regional-deck';
import { setupCombatResponse, setupHandAttack } from './arena-combat.js?v=20261228-regional-deck';
import { catalog } from './cards/catalog.js';
import { captureBattleEffects, animateBattleEffects, resetBattleEffects } from './arena-battle-effects.js?v=20261228-regional-deck';
import { capturePlayMotion, animatePlayMotion, resetPlayMotion, revealPower } from './arena-play-motion.js?v=20261226-power-reveal';
import { newGame, addPlayer, act, view, parseDeck, cardImage as gameCardImage } from './game.js?v=20261228-avatars';
import { saveArenaSession, readArenaSession, clearArenaSession, sessionToRestore } from './arena-session.js?v=20261228-avatars';
import { animateDeckShuffle, resetDeckShuffle } from './arena-shuffle-motion.js?v=20261228-regional-deck';
import { setupBattleLog } from './arena-battle-log.js?v=20261228-public-chat';
import { setupArenaReports } from './arena-reports.js?v=20261228-reports';
import { setupArenaFullscreen } from './arena-fullscreen.js?v=20261214-mat-controls';
import { automaticDrawAction, automaticPowerUpAction, decisionSeat, setupTurnNotices, setupTurnConfirmation } from './arena-turn-flow.js?v=20261228-regional-deck';
import { setupArenaAudio } from './arena-audio.js?v=20261220-notices';
import { afterTableDraws, captureTableEffect, resetTableEffects } from './arena-table-effects.js?v=20261226-defender-draw';
import { setupArenaHand } from './arena-hand.js?v=20261226-wide-cards';
const $ = id => document.getElementById(id);
const cardImage = card => cardViewImage(gameCardImage(card));
const battleLog = setupBattleLog(catalog, cardImage);
const matchup = setupMatchup(cardImage);
const results = setupMatchResults(cardImage);
let arenaProfile = null;
const arenaFullscreen = setupArenaFullscreen(layoutPlayedCards);
let lastBoardWidth = innerWidth, lastBoardLandscape = innerWidth > innerHeight, boardResizeFrame = 0;
const arenaAudio = setupArenaAudio($('arena-sound'));
const arenaHand = setupArenaHand($('hand'));
const playmat = document.querySelector('.shared-playmat');
if (playmat) new ResizeObserver(([entry]) => {
  const height = entry.borderBoxSize?.[0]?.blockSize || entry.target.offsetHeight;
  // Keep the far edge at a consistent inset as the table grows during play.
  if (height) playmat.style.setProperty('--mat-perspective', `${Math.max(1500, height * 2.5)}px`);
}).observe(playmat);
// Reserve the local badge's actual footprint, including when the name wraps.
const selfPanelSize = new ResizeObserver(([entry]) => {
  const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight;
  const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.target.offsetWidth;
  playmat.style.setProperty('--self-panel-height', `${height}px`);
  playmat.style.setProperty('--self-panel-width', `${width}px`);
});
const renderCombat = setupCombatResponse(send, () => $('switch-seat').click(), cardImage);
const powerChoices = setupTablePowerChoices(send, () => $('switch-seat').click(), cardImage);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let room = '', seat = 0, game, practiceGame, socket, selected, openPile, connected = false, reconnectTimer, intentional = false;
const reports = setupArenaReports(() => ({game, seat, mode:practiceGame ? 'practice' : 'multiplayer'}));
let lobbyDeck = null, pendingLobbyLoad = null, editingLobbyDeck = false;
let computerTimer, computerPausedAt = null;
const computerMatch = () => practiceGame?.computerSeat === 1;
const computerPlaying = () => computerMatch() && seat === 0;
function practiceStatus() {
  status(computerMatch() ? (seat === 0 ? 'Playtest · vs. Computer' : 'Playtest · controlling Computer') : 'Solo practice · both seats');
}
let automaticStepKey = '', automaticStepFailed = '';
let visiblePileCount = '', pileCountTimer;
function hidePileCount() {
  clearTimeout(pileCountTimer);
  if (!visiblePileCount) return;
  const badge = $('board').querySelector(`[data-pile-count="${visiblePileCount}"]`);
  if (badge) badge.hidden = true;
  visiblePileCount = '';
}
function showPileCount(button) {
  hidePileCount();
  if (button.parentElement.dataset.zone === 'deck') return;
  visiblePileCount = button.dataset.showCount;
  button.parentElement.querySelector('[data-pile-count]').hidden = false;
  pileCountTimer = setTimeout(hidePileCount, 2000);
}
const turnNotices = setupTurnNotices(arenaAudio.play, (power, done) =>
  revealPower(power, cardImage, arenaAudio.play, done));
const turnConfirmation = setupTurnConfirmation(send, () => ({game, seat}));
const handAttackPicker = setupHandAttack(send, () => ({game, seat}), cardImage);
const senseiSetup = setupSenseiChoice(send, () => ({game, seat}), cardImage);
let resumeAttempt = 0, resumeRoomId = '', storageWarningShown = false;
const lobbyFormat = () => $('arena-format').value;
const demo = (format=lobbyFormat()) => format === 'gt' ? gtPracticeDeck() : practiceDeck();
function toast(message) { $('toast').textContent = message; $('toast').hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 5500); }
function status(text) { $('connection').textContent = text; }
function rememberTable() {
  const saved = saveArenaSession(practiceGame ? { kind: 'practice', game: practiceGame, seat } : { kind: 'room', room });
  if (!saved && practiceGame && !storageWarningShown) {
    storageWarningShown = true;
    toast('Browser storage is unavailable. Keep this tab open to retain this practice game.');
  }
}
function disconnect() {
  reports.reset();
  $('concede-dialog').close();
  clearTimeout(computerTimer); computerPausedAt = null;
  hidePileCount();
  automaticStepKey = automaticStepFailed = ''; turnConfirmation.close(); senseiSetup.close(); handAttackPicker.close();
  results.close(); matchup.close(true); turnNotices.reset(); resetPlayMotion(); resetBattleEffects(); resetDeckShuffle(); resetTableEffects(); arenaAudio.stopAll();
  clearTimeout(reconnectTimer);
  if (socket) { socket.onclose = socket.onmessage = socket.onerror = null; socket.close(); socket = null; }
  connected = false;
}
function returnToLobby() {
  arenaFullscreen.close();
  $('chat').value = '';
  battleLog.close(); renderCombat(null, seat, false);powerChoices.render(null,seat,false);
  resumeAttempt++; intentional = true; disconnect(); clearArenaSession();
  room = ''; game = practiceGame = null; selected = openPile = null; pendingLobbyLoad = null;
  syncTableChat();
  history.replaceState(null, '', location.pathname + location.search);
  $('arena-resume').hidden = $('table').hidden = true; $('lobby').hidden = false;
  $('search-panel').hidden = true;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  document.body.classList.remove('at-table'); status('Online card game');
  refreshLobbyDecks();
}
async function resumeTable(id) {
  const attempt = ++resumeAttempt;
  resumeRoomId = id;
  $('lobby').hidden = true; $('arena-resume').hidden = false; $('resume-retry').hidden = true;
  $('resume-message').textContent = 'Reconnecting to your table…'; status('Reconnecting…');
  $('room-code').value = id;
  $('join-form').querySelector('button').textContent = 'Join / Resume This Table';
  try {
    const res = await (window.DragonNetwork?.fetch || fetch)(`/api/room/${id}/resume`, {
      method: 'POST', credentials: 'same-origin'
    });
    if (attempt !== resumeAttempt) return;
    if (res.status === 401 || res.status === 404) {
      if (readArenaSession()?.room === id) clearArenaSession();
      $('arena-resume').hidden = true; $('lobby').hidden = false; status('Online card game');
      if (res.status === 404) toast('This table has expired. You can create a new table.');
      return;
    }
    if (!res.ok) throw new Error('Unable to reconnect.');
    const data = await res.json();
    if (attempt !== resumeAttempt) return;
    if (data.id !== id || ![0, 1].includes(data.seat)) throw new Error('Invalid table response.');
    disconnect(); room = id; seat = data.seat; practiceGame = null; intentional = false;
    history.replaceState(null, '', `#${room}`); rememberTable(); connect();
  } catch {
    if (attempt !== resumeAttempt) return;
    $('resume-message').textContent = 'Unable to reconnect right now. Your saved table has been kept. Try again when your connection returns.';
    $('resume-retry').hidden = false; status('Connection interrupted');
  }
}
async function restoreTable() {
  await window.DragonSession?.ready;
  const saved = sessionToRestore(location.hash, readArenaSession());
  if (saved?.kind === 'room') { resumeTable(saved.room); return; }
  if (saved?.kind === 'practice') {
    try {
      practiceGame = saved.game; seat = saved.seat; game = view(practiceGame, seat);
      intentional = true; practiceStatus(); render();
    } catch { returnToLobby(); toast('The saved practice game could not be restored.'); }
  }
}
// The computer plays the saved main deck as built, without optional pregame swaps.
// A human controlling either seat still gets the normal Sensei dialog.
function canAutoReady(table, index) {
  return table.players[index].alignment && ((computerPlaying() && index === 1) || !needsSenseiChoice(table,index));
}
function send(action, owner = seat) {
  if (practiceGame) {
    try {
      const next = structuredClone(practiceGame);
      act(next, owner, action);
      const other = 1 - owner;
      if (action.type === 'ready' && next.status === 'setup' && !next.players[other].ready &&
          canAutoReady(next,other)) act(next,other,{type:'ready'});
      practiceGame = next; game = view(next, seat); render(); return true;
    } catch (e) { reports.recordError(e.message); toast(e.message); return false; }
  } else if (socket?.readyState === WebSocket.OPEN && connected) socket.send(JSON.stringify(action));
  else { toast('Not connected. Wait for reconnection before making a move.'); return false; }
  return true;
}
function requestAutomaticStep(snapshot) {
  const practice = !!practiceGame && !computerMatch();
  const next = automaticDrawAction(snapshot,seat,practice) || automaticPowerUpAction(snapshot,seat,practice);
  if (!next) return;
  const run = () => {
    if (game !== snapshot || (!practiceGame && !connected)) return;
    const key = `${game.matchId}:${game.turnNumber}:${game.version}`;
    if (automaticStepKey === key) return;
    automaticStepKey = key;
    if (!send(next.action, next.owner)) { automaticStepFailed = key; render(); }
  };
  if (snapshot.phase === 'Power Up') setTimeout(run, 950);
  else queueMicrotask(run);
}
function requestComputerMove(snapshot) {
  clearTimeout(computerTimer);
  if (document.hidden || !computerPlaying() || game !== snapshot || decisionSeat(snapshot) !== 1 || computerPausedAt === practiceGame) return;
  const source = practiceGame;
  // Load during the notice and card animation, but keep the usual response delay.
  const ready = import('./arena-computer.js?v=20261228-regional-deck').catch(() => null);
  computerTimer = setTimeout(async () => {
    if (game !== snapshot || !computerPlaying() || document.hidden) return;
    if (!snapshot.pendingAttack?.endurance && snapshot.phase === 'Combat' && (turnNotices.showing ||
        !$('arena-draw-layer').hidden || !$('arena-play-reveal').hidden || !$('arena-battle-layer').hidden)) {
      requestComputerMove(snapshot);
      return;
    }
    const computer = await ready;
    if (!computer) {
      if (computerPlaying() && game === snapshot) {
        reports.recordError('Computer could not load.');
        computerPausedAt = source; render(); toast('Computer could not load. Resume it from the seat controls.');
      }
      return;
    }
    if (document.hidden || !computerPlaying() || practiceGame !== source || game !== snapshot) return;
    const perspective = view(source, 1);
    const next = structuredClone(source);
    for (const action of computer.computerActions(perspective, 1)) {
      try { act(next, 1, action); } catch { continue; }
      practiceGame = next; game = view(next, seat); render(); return;
    }
    // A manual ruling cannot be acknowledged as though its effect happened.
    computerPausedAt = source;
    render();
  }, 650);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(computerTimer); return; }
  const snapshot = game;
  if (snapshot?.status !== 'playing') return;
  // Hiding the table cancels pending reveals, including their draw and power-up callbacks.
  matchup.after(() => {
    if (document.hidden || game !== snapshot) return;
    if (computerPlaying()) requestComputerMove(snapshot);
    requestAutomaticStep(snapshot);
  });
});
let joining = false;
async function join(create, listing = null, joinButton = null) {
  await window.DragonSession?.ready;
  let chosen;
  if (joining || $('lobby').hidden) return;
  const format=listing?.format || lobbyFormat(), sample=$('lobby-deck').value==='@practice';
  try {
    chosen = listing && sample ? demo(format) : selectedLobbyDeck();
    if(!chosen)throw Error('Choose your deck in the lobby first.');
    if(create || listing)validateFormat(parseDeck(chosen),format);
  } catch (e) { return toast(e.message); }
  const name = $('name').value.trim() || 'Player'; localStorage.setItem('score-name', name);
  let id = listing?.id || $('room-code').value.trim();
  if (!create) { try { id = new URL(id).hash.slice(1); } catch { id = id.replace(/^#/, ''); } if (!/^[a-f0-9]{32}$/.test(id)) return toast('Paste a valid room link or 32-character code.'); }
  const button = create ? $('create') : joinButton || $('join-form').querySelector('button');
  button.disabled = joining = true;
  const visibility = create ? $('table-visibility').value : undefined;
  try {
    const res = await (window.DragonNetwork?.fetch || fetch)(create ? '/api/rooms' : `/api/room/${id}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, format:create?format:undefined, visibility }) });
    const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Unable to join.');
    resumeAttempt++; disconnect(); room = data.id; seat = data.seat; location.hash = room; practiceGame = null; intentional = false;
    if (!create && data.format) {
      $('arena-format').value=data.format;
      refreshFormat();
      if (sample) chosen=demo(data.format);
    }
    pendingLobbyLoad = chosen ? {room, deck:chosen, sent:false} : null;
    rememberTable(); connect();
  } catch (e) { toast(e.message); if (listing) refreshTables(); } finally { button.disabled = joining = false; }
}
function connect() {
  clearTimeout(reconnectTimer); status('Connecting…'); connected = false;
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/room/${room}/socket`);
  socket.onmessage = event => {
    if (event.data === 'pong') return;
    const data = JSON.parse(event.data);
    if (data.type === 'error') {
      if (pendingLobbyLoad?.sent) { pendingLobbyLoad = null; if(game)render(); }
      if (['Draw','Power Up'].includes(game?.phase) && automaticStepKey) { automaticStepFailed = automaticStepKey; render(); }
      reports.recordError(data.error);
      return toast(data.error);
    }
    if (data.type === 'state') {
      connected = true; seat = data.seat; game = data.game; status('● Connected'); render();
      if (pendingLobbyLoad?.room === room) {
        if (game.players[seat].loaded || game.status !== 'waiting') pendingLobbyLoad = null;
        else if (!pendingLobbyLoad.sent) {
          pendingLobbyLoad.sent = true;
          if (!send({type:'load',deck:pendingLobbyLoad.deck})) pendingLobbyLoad.sent = false;
        }
      }
    }
  };
  socket.onclose = event => {
    if (event.target === socket) { turnNotices.reset(); resetTableEffects(); }
    handAttackPicker.close();
    connected = false;
    if (pendingLobbyLoad?.room === room) pendingLobbyLoad.sent = false;
    automaticStepKey = automaticStepFailed = '';
    if (intentional) return;
    if (event.code === 4001 || event.code === 4000) {
      reports.recordError(event.reason);
      status('Disconnected'); toast(event.reason);
      if (event.code === 4000) clearArenaSession();
      if (!game) { $('arena-resume').hidden = true; $('lobby').hidden = false; }
      return;
    }
    if (!game) $('resume-message').textContent = 'Connection interrupted. Retrying your saved table…';
    status('Reconnecting…'); reconnectTimer = setTimeout(connect, 3000);
  };
  socket.onerror = () => status('Connection interrupted');
}
setInterval(() => {
  if (socket?.readyState !== WebSocket.OPEN) return;
  socket.send('ping');
  if (seat === 0 && game?.publicTable && game.players.length === 1) socket.send('listing');
}, 30000);
async function practice() {
  await window.DragonSession?.ready;
  // Validate before leaving the lobby; a bad saved deck must not create a broken table.
  const next = newGame(lobbyFormat());
  let openingShuffle;
  const opponent = selectedComputerDeck();
  if (!opponent) { $('computer-deck').focus(); return; }
  try {
    const deck = $('lobby-deck').value === '@practice' ? (next.format==='gt'?gtPracticeDeck():playtestDeck()) : selectedLobbyDeck();
    if (!deck) throw Error('Choose your deck in the lobby first.');
    next.computerSeat = 1;
    addPlayer(next, 'practice-a', arenaProfile?.displayName || arenaProfile?.username || $('name').value || 'You', arenaProfile?.avatarUrl);
    addPlayer(next, 'practice-b', 'Computer');
    act(next, 0, {type:'load',deck});
    act(next, 1, {type:'load',deck:opponent});
    act(next, 0, {type:'start'});
    // Alignment can advance the game version before the first practice render.
    openingShuffle = next.lastShuffle;
    const computer = next.players[1];
    if (!computer.alignment) {
      act(next, 1, {type:'alignment', alignment:printedAlignment(computer.personalities[0]) || 'villain'});
    }
  } catch (e) { return toast(e.message); }
  resumeAttempt++; intentional = true; disconnect(); room = ''; location.hash = ''; seat = 0; pendingLobbyLoad = null;
  practiceGame = next; game = view(practiceGame, seat); selected = null; practiceStatus(); render(openingShuffle);
}
const labels = { deck: 'Life Deck', hand: 'Hand', combat: 'Combat cards', noncombat: 'Setups', drills: 'Drills', allies: 'Allies', dragonballs: 'Dragon Balls', location: 'Battleground / Location', discard: 'Discard', removed: 'Banished', senseiDeck: 'Sensei Deck', mp: 'Main Personality', mastery: 'Mastery', sensei: 'Sensei' };
function startPracticeMatch() {
  if (!practiceGame || practiceGame.status !== 'setup') return;
  const next = structuredClone(practiceGame);
  for (let i = 0; i < next.players.length; i++) {
    if (!next.players[i].ready) act(next, i, { type: 'ready' });
  }

  practiceGame = next; game = view(practiceGame, seat); selected = null; render();
}
const disabledMark = '<span class="power-disabled" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3"><circle cx="16" cy="16" r="13"/><path d="M7 25 25 7"/></svg></span>';
function cardHTML(c, owner, zone, onMat = false) {
  c = {...c, image: cardImage(c)};
  const mine = owner === seat, key = `${owner}:${zone}:${c.uid}`, hidden = c.faceDown && !mine;
  const disabled = zone === 'mastery' && game.players[owner].masteryDisabled;
  const available = !disabled && mine && game?.players[owner]?.availableCards?.includes(`${zone}:${c.uid}`) &&
    (zone !== 'hand' || !handAttackRestriction(game, c));
  const landscape = hidden ? onMat && zone === 'location' : isLandscapeCard(c);
  const defense = available && mine && zone === 'hand' && !game.pendingPower && !game.players[seat].finalPhysicalUsed && game.pendingAttack?.owner !== seat ? defensePower(c, zone, game.pendingAttack) : null;
  const response = defense?.outcome === 'blocked' ? 'Block' : defense?.outcome === 'reduced' ? 'Reduce' : '';
  const repeat = available && zone === 'combat' && game.players[owner].cardPowers?.[c.uid]?.repeats && game.attackPreviews?.[c.uid];
  const badge = response || (repeat ? 'Again' : '');
  const canAttack = available && zone === 'hand' && (game.combatActor ?? game.turn) === seat && game.attackPreviews?.[c.uid];
  const canPlace = available && zone === 'hand' && game.turn === seat && ['Planning','Non-Combat'].includes(game.phase);
  const hint = disabled ? ' · ' + disabled : response ? ' · Can ' + response.toLowerCase() + ' this attack' : repeat ? ' · Can attack again' : canAttack ? ' · Can attack' : canPlace ? ' · Can put into play' : '';
  const orientation = landscape ? ' data-orientation="landscape"' : '';
  const scouter = !hidden && (zone === 'mp' && game?.players[owner]?.personalities[game.players[owner].level-1]?.uid === c.uid || zone === 'allies' && onMat) ? scouterHTML(c, zone === 'mp' ? game.players[owner].stages : c.stages) : '';
  const position = onMat && Number.isFinite(Number(c.position?.x)) && Number.isFinite(Number(c.position?.y)) ? ` data-x="${esc(c.position.x)}" data-y="${esc(c.position.y)}"` : '';
  return `<button class="card ${available ? 'is-available' : ''} ${response ? 'can-defend' : canAttack ? 'can-attack' : canPlace ? 'can-place' : ''} ${c.rested ? 'rested' : ''} ${selected === key ? 'selected' : ''} ${hidden ? 'back' : ''} ${c.image && !hidden ? 'has-image' : ''}" data-card="${esc(key)}"${orientation}${position} ${mine && !['mp','mastery','sensei'].includes(zone) ? 'data-movable="true"' : ''} ${canAttack ? 'aria-keyshortcuts="Shift+Enter" aria-description="Press Shift+Enter to play this attack."' : ''} title="${esc(hidden ? 'Face-down card' : c.name + (disabled ? hint : ''))}" aria-label="${esc(hidden ? 'Face-down card' : c.name + hint)}">${disabled ? disabledMark : ''}${badge ? `<span class="hand-defense-label">${badge}</span>` : ''}${hidden ? '' : `${c.image ? `<img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" referrerpolicy="no-referrer">` : ''}<strong>${esc(c.name)}</strong><small>${esc(c.id)}${c.faceDown ? ' · Face down' : ''}${c.rested ? ' · Used' : ''}${zone === 'allies' ? `<br>Stages: ${c.stages}` : ''}</small>${scouter}${zone === 'allies' && onMat ? `<span class="ally-stage-counter" aria-label="${c.stages} stages above zero">${powerIcon}<b>${c.stages}</b></span>` : ''}${c.image&&(c.faceDown||c.rested)?`<span class="card-state">${c.faceDown?'Face down':''}${c.rested?' · Used':''}</span>`:''}`}</button>`;
}
function zoneHTML(p, owner, zone) {
  const data = p.zones[zone], hidden = !Array.isArray(data), count = hidden ? data.count : data.length;
  if (zone === 'senseiDeck') {
    const top = p.sensei || (!hidden ? data.at(-1) : null), image = top && cardImage(top);
    const inspectSensei = p.sensei && !(owner === seat && needsSenseiChoice(game, seat));
    const cover = top ? image ? `<img${isLandscapeCard(image) ? ' class="arena-landscape-thumb"' : ''} src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span>${esc(top.name)}</span>` : count ? '<img src="/assets/dragon-ball-online-card-back.webp?v=burnt-red-1" alt="">' : '<span>Empty</span>';
    return `<div class="zone compact-pile sensei-pile" data-zone="senseiDeck" data-owner="${owner}"><button class="pile-open ${p.sensei && owner === seat && p.availableCards?.includes(`sensei:${p.sensei.uid}`) ? 'is-available' : ''}" ${inspectSensei ? `data-inspect-sensei="${owner}"` : `data-pile="${owner}:senseiDeck"`} aria-haspopup="dialog" aria-label="View ${owner === seat ? 'your' : 'opponent’s'} ${inspectSensei ? 'Sensei' : 'Sensei Deck, ' + count + ' deck cards'}${p.senseiDisabled ? ' · ' + esc(p.senseiDisabled) : ''}"><span class="pile-cover ${(p.sensei && count || count > 1) ? 'stacked' : ''} ${!top && !count ? 'empty-cover' : ''}">${cover}${p.senseiDisabled ? disabledMark : ''}</span></button></div>`;
  }
  const key = `${owner}:${zone}`, isDeck = zone === 'deck', canInspect = !isDeck && !hidden && count > 0;
  const name = `${owner === seat ? 'Your' : 'Opponent’s'} ${labels[zone]}${isDeck ? '' : ' pile'}`;
  let cover;
  if (isDeck) {
    const depth = count > 1 ? Math.min(7, Math.ceil(count / 8)) : 0;
    cover = `<span class="card ${count ? 'back life-deck-stack deck-depth-' + depth : 'life-deck-empty'}" aria-hidden="true"></span>`;
  } else {
    const top = !hidden && data.at(-1), concealed = top?.faceDown && owner !== seat;
    const image = concealed ? '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1' : top && cardImage(top);
    cover = `<span class="pile-cover ${count > 1 ? 'stacked' : ''} ${count ? '' : 'empty-cover'}">${image ? `<img${isLandscapeCard(image) ? ' class="arena-landscape-thumb"' : ''} src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span>${esc(top?.name || 'Empty')}</span>`}</span>`;
  }
  const help = isDeck ? '' : canInspect ? ' Show count. Activate again to view cards.' : ' Show count.';
  return `<div class="zone ${isDeck ? '' : 'compact-pile'}" data-zone="${zone}" data-owner="${owner}">
    <button type="button" class="pile-open${isDeck ? ' pile' : ''}" data-show-count="${key}" ${canInspect ? `data-pile="${key}" aria-haspopup="dialog"` : ''} aria-label="${name}, ${count} ${count === 1 ? 'card' : 'cards'}.${help}">${cover}</button>
    <span class="zone-label pile-count-badge" data-pile-count="${key}" aria-hidden="true" ${isDeck || visiblePileCount === key ? '' : 'hidden'}><svg viewBox="0 0 18 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="1.5" width="14" height="19" rx="2"/><path d="M5 5h8v7H5z"/></svg>${count}</span>
  </div>`;
}
function renderPile() {
  if (!openPile) return;
  const { owner, zone } = openPile, player=game.players[owner], cards = zone==='mp'?player?.personalities.map(c=>({...c,image:cardImage(c)})):player?.zones[zone];
  if (zone === 'senseiDeck' && player) {
    const visible = owner === seat && Array.isArray(cards), count = Array.isArray(cards) ? cards.length : cards?.count || 0;
    const inspectCard = (c, z) => cardHTML(c, owner, z).replace('data-movable="true"', '');
    $('pile-title').textContent = `${owner === seat ? 'Your' : player.name + '’s'} Sensei Deck · ${count}`;
    const help = $('pile-dialog').querySelector('p.fine');
    if (help) help.textContent = visible ? 'Your Sensei is shown first, followed by your entire Sensei Deck. Select a card to inspect it.' : `Only the Sensei is public. ${count} Sensei Deck card${count === 1 ? ' is' : 's are'} hidden.`;
    $('pile-cards').innerHTML = (player.sensei ? `<div class="sensei-stack-card"><strong>Sensei</strong>${inspectCard(player.sensei, 'sensei')}</div>` : '') + (visible && count ? [...cards].reverse().map(c => inspectCard(c, 'senseiDeck')).join('') : `<p class="empty">${count ? 'Sensei Deck cards are private.' : 'No cards in this Sensei Deck.'}</p>`);
    return;
  }
  if (!Array.isArray(cards)) { $('pile-dialog').close(); openPile = null; return; }
  $('pile-title').textContent = `${owner === seat ? 'Your' : game.players[owner].name + '’s'} ${labels[zone]} · ${cards.length}`;
  const help=$('pile-dialog').querySelector('p.fine'); if(help)help.textContent=zone==='mp'?'All Main Personality levels in this stack. Select a card to enlarge it.':'Top card first. Select a card to inspect it or move your card.';
  if(zone==='mp') { $('pile-cards').innerHTML=cards.map((c,i)=>`<div class="mp-stack-card ${i+1===player.level?'active-level':''}"><strong>Level ${i+1}${i+1===player.level?' · Current':''}</strong><button class="card has-image" data-mp-preview="${owner}:${i}" aria-label="View ${esc(c.name)}, level ${i+1}">${c.image?`<img src="${esc(c.image)}" alt="${esc(c.name)}">`:esc(c.name)}</button></div>`).join('');return; }
  $('pile-cards').innerHTML = [...cards].reverse().map(c => cardHTML(c, owner, zone).replace('data-movable="true"', '')).join('') || '<p class="empty">This pile is empty.</p>';
}
const playZones=['allies','dragonballs','location','noncombat','drills','combat'];

function tableHTML(player, owner) {
  const fixed = zone => zone === 'mp' ? player.personalities[player.level - 1] : player[zone];
  const startingSlot = zone => {
    const card = fixed(zone);
    const label = zone === 'mp' ? `MP · L${player.level}` : labels[zone];
    const content = card ? cardHTML(card, owner, zone) : '<span class="empty pile-cover">No card</span>';
    return `<div class="zone starting-slot" data-zone="${zone}" data-owner="${owner}" role="group" aria-label="${label}">${content}</div>`;
  };
  const played = playZones.map(zone => {
    const cards = player.zones[zone].map(card => cardHTML(card, owner, zone, true)).join('');
    return `<div class="free-zone" data-zone="${zone}" data-owner="${owner}" role="group" aria-label="${labels[zone]}">${cards}</div>`;
  }).join('');
  return `<div class="arena-mat"><div class="free-table" data-table="${owner}" data-owner="${owner}" data-zone="combat">${played}</div><div class="arena-dock">${['removed','discard','deck'].map(zone => zoneHTML(player, owner, zone)).join('')}${['mp','mastery'].map(startingSlot).join('')}${zoneHTML(player, owner, 'senseiDeck')}</div></div>`;
}

function layoutPlayedCards() {
  const rowGap = 12, padding = 6;
  const anchors = {allies: 0, dragonballs: 0.25, location: 0.5, noncombat: 0.75, drills: 1};
  for (const table of document.querySelectorAll('.free-table')) {
    const width = table.clientWidth;
    if (!width) continue;
    // Use the dock's layout width before the card's perspective transform.
    const dock = table.parentElement.querySelector('.arena-dock');
    const dockCard = dock.querySelector('[data-zone="mastery"] :is(.card,.pile-cover)');
    const short = Math.min(parseFloat(getComputedStyle(dockCard).width), width / 1.4);
    const gap = parseFloat(getComputedStyle(dock).columnGap) || 12;
    const near = table.closest('.player-field:not(.opponent)');
    const long = short * 1.4;
    table.dataset.cardWidth = short;
    table.dataset.cardHeight = long;

    // Keep a rotation buffer when the dock has room for it. Narrow screens
    // use the dock edges and repack turned cards by their visible footprint.
    const dockInset = Math.max(0, (width - dock.offsetWidth) / 2);
    const inset = Math.min((long - short) / 2 + 1, dockInset);
    const available = width - 2 * inset;
    const rows = [], groups = new Map();
    for (const card of table.querySelectorAll('[data-card]')) {
      const from = card.dataset.card.split(':')[1];
      const zone = ['mp', 'mastery', 'sensei'].includes(from) ? 'combat' : from;
      const landscape = card.dataset.orientation === 'landscape';
      const w = landscape ? long : short, h = landscape ? short : long;
      const turned = card.classList?.contains('rested');
      const visibleW = turned ? h : w, visibleH = turned ? w : h;
      let row = rows.at(-1);
      if (!row || row.used + gap + visibleW > available) {
        row = {slots: [], used: 0, height: 0};
        rows.push(row);
      }
      const start = row.used + (row.slots.length ? gap : 0);
      const slot = {card, zone, w, h, visibleW, start};
      row.slots.push(slot);
      row.used = start + visibleW;
      row.height = Math.max(row.height, visibleH);
      const key = zone + ':' + w + ':' + visibleW;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(slot);
    }

    let top = padding;
    for (const row of rows) {
      const spare = available - row.used;
      // Line up the ends of a sparse row with the dock. Crowded rows
      // and manual drags can still use the full width of the play area.
      const gutter = Math.min(spare / 2, dockInset - inset);
      let anchor = 0;
      for (const slot of row.slots) {
        const start = inset + slot.start;
        // Empty groups claim only spare horizontal space, never another row.
        anchor = anchors[slot.zone] ?? anchor;
        slot.left = start + gutter + (spare - 2 * gutter) * anchor;
        slot.maxLeft = start + spare;
        slot.centerY = top + row.height / 2;
      }
      top += row.height + rowGap;
    }
    const height = rows.length ? top - rowGap + padding : 0;
    table.style.height = `${height}px`;
    for (const slots of groups.values()) assignDraggedCards(slots, width, height);

    for (const row of rows) {
      let nextLeft = inset;
      for (const slot of row.slots) {
        const {card, w, h, visibleW} = slot;
        const preferred = card.dataset.x == null ? slot.left
          : Number(card.dataset.x) * (width - w) + (w - visibleW) / 2;
        const left = Math.max(nextLeft, Math.min(preferred, slot.maxLeft));
        card.style.width = `${w}px`;
        card.style.height = `${h}px`;
        card.style.left = `${left + (visibleW - w) / 2}px`;
        // The field can have extra height on portrait screens. Anchor
        // each side at its own dock, keeping that space by the center line.
        const y = slot.centerY - h / 2;
        card.style.top = near ? `calc(100% - ${height - y}px)` : `${y}px`;
        nextLeft = left + visibleW + gap;
      }
    }
  }
}

// Keep saved drags within their card group, including after a viewport change.
// Equal footprints can exchange slots without growing a row or covering a neighbor.
function assignDraggedCards(slots, width, height) {
  const cards = slots.map(slot => slot.card);
  const dragged = cards.filter(card => card.dataset.x != null);
  if (!dragged.length) return;
  const available = new Set(slots);
  const {w, h} = slots[0];
  for (const card of dragged) {
    const x = Number(card.dataset.x) * (width - w) + w / 2;
    const y = Number(card.dataset.y) * (height - h) + h / 2;
    let closest, distance = Infinity;
    for (const slot of available) {
      const d = Math.hypot(x - slot.left - slot.visibleW / 2, y - slot.centerY);
      if (d < distance) { closest = slot; distance = d; }
    }
    closest.card = card;
    available.delete(closest);
  }
  const automatic = cards.filter(card => card.dataset.x == null);
  let index = 0;
  for (const slot of available) slot.card = automatic[index++];
}
window.addEventListener('resize', () => {
 const wide = innerWidth > innerHeight;
 if (innerWidth === lastBoardWidth && wide === lastBoardLandscape) return;
 lastBoardWidth = innerWidth;
 lastBoardLandscape = wide;
 if (game && !boardResizeFrame) boardResizeFrame = requestAnimationFrame(() => {
  boardResizeFrame = 0;
  if (game) layoutPlayedCards();
 });
});
function counterHTML(p, owner, name, title) { return `<div class="counter" id="arena-${name}-${owner}" title="${title}"><span>${name === 'stages' ? 'Stages' : title}</span><strong>${p[name]}</strong></div>`; }
function renderSetupBar(p) {
  const bar = $('setup-bar');
  bar.replaceChildren();
  bar.hidden = !['waiting','setup'].includes(game.status);
  if (bar.hidden) return;
  if (Object.hasOwn(formats,game.format)) {
    const format = document.createElement('span');
    format.className = 'setup-format';
    format.textContent = formats[game.format].name;
    bar.append(format);
  }
  function command(label, action, parent=bar) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'arena-command';
    button.textContent = label;
    if (action) button.dataset.action = action;
    parent.append(button);
    return button;
  }
  function notice(text) {
    const span = document.createElement('span');
    span.setAttribute('role','status');
    span.textContent = text;
    bar.append(span);
  }
  function choice(label, id, options) {
    const field = document.createElement('label');
    const select = document.createElement('select');
    select.id = id;
    select.append(...options);
    field.append(label,select);
    bar.append(field);
  }
  if (game.status==='waiting') {
    if (!p.loaded && pendingLobbyLoad) notice('Loading selected deck…');
    else if (!p.loaded) {
      const recover = command('Choose Deck in Lobby');
      recover.id = 'recover-lobby-deck';
      recover.onclick = () => { const code=room; returnToLobby(); $('room-code').value=code; };
    } else if (game.players.length<2) command('Back to Lobby').dataset.returnLobby = '';
    if (seat===0) {
      const start = command(game.publicTable?'Start Game':'Start','start');
      start.disabled = game.players.length<2 || !game.players.every(x=>x.loaded);
    }
    return;
  }
  if (game.firstPlayer?.method==='rps') {
    const flip = document.createElement('div');
    flip.className = 'first-player-choice';
    command('Flip Coin','flipFirst',flip);
    bar.append(flip);
    return;
  }
  if (!p.ready && p.alignmentOptions?.length>1) {
    const placeholder = new Option('Choose…','',false,!p.alignment);
    placeholder.disabled = true;
    const options = p.alignmentOptions.map(value=>new Option(value[0].toUpperCase()+value.slice(1),value,false,p.alignment===value));
    choice('Alignment','alignment-choice',[placeholder,...options]);
  }
  if (!p.ready && gtRules(game.format)) {
    choice('Advance','advancement-choice',[
      new Option('Anger','anger',false,p.advancement==='anger'),
      new Option('GT discards','discard',false,p.advancement==='discard')
    ]);
  }
  const canStartPractice = practiceGame && game.players.every((player,i) => player.ready || canAutoReady(game,i));
  if (canStartPractice) command('Start').id = 'start-practice-match';
  else if (p.ready) notice('Waiting for opponent');
  else command(needsSenseiChoice(game,seat)?'Choose Sensei Cards':'Start','ready').disabled = !p.alignment;
}
function mpReadout(p,owner) {
 const known=!!powerChart(p.personalities[p.level-1]);
 return `<div class="mp-readout"><div class="power-readout" id="arena-stages-${owner}">${powerIcon}<strong role="img" aria-label="${esc(p.stages)} ${p.stages===1?'stage':'stages'} above 0" title="Stages above 0">${esc(p.stages)}</strong>${!known&&owner===seat&&['setup','playing'].includes(game.status)?'<button data-edit-power aria-label="Set power for an uncharted card">Edit power</button>':''}</div></div>`;
}
function badgeStats(p, owner) {
  return `<span class="badge-stats"><span class="hand-size" id="arena-hand-count-${owner}" aria-label="Hand: ${Array.isArray(p.zones.hand)?p.zones.hand.length:p.zones.hand.count}" title="Hand"><img class="hand-count-icon" src="/assets/dragon-ball-online-card-back.webp?v=burnt-red-1" alt="" aria-hidden="true"><b>${Array.isArray(p.zones.hand)?p.zones.hand.length:p.zones.hand.count}</b></span><span class="anger-readout" id="arena-anger-${owner}" title="Anger: ${p.anger}" aria-label="Anger ${p.anger}"><svg class="anger-aura" viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1 8 11 4 7 5 17 1 15 4 23 12 27 20 23 23 15 19 17 20 7 16 11Z" fill="#e83e4d"/><path d="m12 10-3 9-2-2 1 7 4 2 4-2 1-7-2 2Z" fill="#ffd1bd"/></svg><strong>${p.anger}</strong></span></span>`;
}
// The far edge shows card backs based only on the publicly visible hand count.
function opponentHandBacks(hand) {
  const count = Math.min(7, Array.isArray(hand) ? hand.length : hand.count);
  if (!count) return '';
  const middle = (count - 1) / 2;
  const backs = Array.from({length:count}, (_, index) => {
    const distance = index - middle;
    const step = Math.sign(distance) * Math.round(3 * Math.abs(distance) / Math.max(1, middle));
    return `<i data-step="${step}"></i>`;
  });
  return `<div class="opponent-hand-backs" aria-hidden="true">${backs.join('')}</div>`;
}

function fieldHTML(p, owner, turnOwner) {
  if (!p) return `<section class="player-field opponent"><p>${game.publicTable
    ? 'Public table · Waiting for a player to join from the lobby.'
    : 'Waiting for your opponent. Copy the invite to bring them to the table.'}</p></section>`;
  const rating = p.power ?? personalityPower(p);
  const powerLabel = rating == null ? '—' : rating.toLocaleString('en-US');
  return `<section class="player-field ${owner !== seat ? 'opponent' : ''}" aria-label="${owner === seat ? 'Your' : 'Opponent’s'} side"><div class="player-meta">${owner !== seat ? opponentHandBacks(p.zones.hand) : ''}<div class="player-identity" title="${esc(p.name)} · ${owner === seat ? 'You' : 'Opponent'}"><span class="player-badge"${owner === turnOwner ? ' aria-current="true"' : ''}>${characterHTML(p,cardImage,{powerLabel})}<span class="badge-details"><span class="character-caption"><strong class="player-name">${esc(p.name)}</strong>${mpReadout(p,owner)}</span>${badgeStats(p,owner)}</span></span></div></div>${tableHTML(p,owner)}</section>`;
}

// Move the live log and controls only on transitions. Incoming messages must
// never replace the chat input or interrupt typing on a phone.
let lastChatControls = null;
function syncTableChat() {
  const chat = $('table-chat');
  const waiting = game?.publicTable && game.status==='waiting';
  if (waiting && chat.hidden) {
    battleLog.close();
    chat.querySelector('.arena-log-tools').append($('copy-invite'));
    chat.append($('arena-log-pane'), $('setup-bar'));
    chat.hidden = false;
    $('table-chat-title').focus();
  } else if (!waiting && !chat.hidden) {
    $('battle-log-content').querySelector('.arena-log-tools').append($('copy-invite'));
    $('battle-log-content').append($('arena-log-pane'));
    $('turn-bar').before($('setup-bar'));
    chat.hidden = true;
    lastChatControls = null;
  }
  if (waiting) {
    const [host,guest] = game.players;
    const message = !guest ? 'Waiting for a player to join…'
      : !host.loaded || !guest.loaded ? 'Waiting for both decks to load…'
      : seat===0 ? `${guest.name} joined. Start when you’re both ready.` : `${host.name} will start the game.`;
    if ($('table-chat-status').textContent !== message) $('table-chat-status').textContent = message;
    const loading = !game.players[seat].loaded && !!pendingLobbyLoad;
    const controls = JSON.stringify([seat, host.loaded, guest?.loaded, loading]);
    if (controls !== lastChatControls) {
      renderSetupBar(game.players[seat]);
      lastChatControls = controls;
    }
    battleLog.render(game,seat);
  }
  return waiting;
}
function render(openingShuffle = null) {
  cancelCardDrag();
  turnConfirmation.sync(game, seat); senseiSetup.sync(); handAttackPicker.sync();
  const battle = captureBattleEffects(game, seat);
  const motion = capturePlayMotion(game, seat, cardImage);
  rememberTable(); $('arena-resume').hidden = true;
  $('lobby').hidden = true; $('table').hidden = false;
  document.body.classList.add('at-table'); $('copy-invite').hidden = !!practiceGame;
  if (syncTableChat()) return;
  const p=game.players[seat], opponent=game.players[1-seat], playing=game.status==='playing';
  const bothSeats = !!practiceGame && !computerMatch();
  $('switch-seat').hidden = !bothSeats;
  const paused = computerPlaying() && computerPausedAt === practiceGame && decisionSeat(game) === 1;
  renderCombat(game, seat, bothSeats || computerMatch() && seat === 1, paused);
  powerChoices.render(game,seat,bothSeats || paused || computerMatch() && seat === 1);
  const preparing=['waiting','setup'].includes(game.status);
  renderSetupBar(p);

  const turnOwner = playing ? (game.phase === 'Combat' ? game.combatActor ?? game.turn : game.turn) : null;
  const active = turnOwner === seat;
  const blocked = !active || game.pendingAttack || game.pendingPower || game.turnResolving;
  const turnName = playing ? game.players[turnOwner].name : '';
  const turnHeading = game.status==='finished' ? `${esc(game.players[game.winner].name)} wins` : turnName==='You' ? 'Your turn' : playing ? `${esc(turnName)}’s turn` : '';
  const action = (label,type='turnAction',extra='') => `<button class="arena-command" data-action="${type}" ${extra} ${blocked?'disabled':''}>${label}</button>`;
  let actions = '';
  if (playing) {
    if (game.pendingPower?.drawOrder) actions = '<span class="turn-auto-status">Arrange cards</span>';
    else if (game.phase === 'Declare' && game.forceDeclaration)
      actions = action(game.combatSkipReason?'Declare & Skip Combat':'Declare Combat','turnAction','data-combat="true"');
    else if (game.phase === 'Declare' && game.combatSkipReason) {
      actions = action('Skip Combat','turnAction','data-combat="false"');
    }
    else if (game.phase === 'Declare') actions = action('Enter Combat','turnAction','data-combat="true"') + action('Pass','turnAction','data-combat="false"');
    else if (game.phase === 'Combat') {
      actions = action('Pass','passAttack');
      const option = game.handAttackOption;
      if (game.assaultAttackOption && !blocked) actions += action('Orange Vegeta’s Assault','assaultAttack');
      if (option && !blocked) actions += action(esc(option.label), option.final ? 'finalPhysicalAttack' : 'berserkAttack', 'aria-haspopup="dialog" aria-controls="hand-attack-picker"');
    }
    else if (game.phase === 'Draw' && automaticStepFailed !== `${game.matchId}:${game.turnNumber}:${game.version}`) actions = '<span class="turn-auto-status" role="status">Drawing cards…</span>';
    else if (game.phase==='Power Up' && !game.canAdvanceWithDiscard && automaticStepFailed !== `${game.matchId}:${game.turnNumber}:${game.version}`) actions = '<span class="turn-auto-status" role="status">Powering up…</span>';
    else actions = action(({Draw:'Draw',Planning:'Continue','Power Up':'Continue',Discard:'End Turn',Rejuvenation:'End Turn'})[game.phase] || 'Continue');
    if(game.phase==='Power Up'&&game.canAdvanceWithDiscard) actions += action('Advance','ascend');
  }
  if (computerPlaying() && decisionSeat(game) === 1) {
    actions = computerPausedAt === practiceGame
      ? '<span role="status">Computer needs a table ruling.</span><button class="arena-command" data-computer-seat>Resolve for Computer</button>'
      : '<span role="status">Computer is thinking…</span>';
  } else if (computerMatch() && seat === 1 && playing) {
    actions += '<button class="arena-command" data-computer-seat>Resume Computer</button>';
  }
  if(game.status === 'finished') actions = '<button type="button" class="arena-command" data-show-results>Match Results</button><button type="button" class="arena-command" data-return-lobby>Lobby</button>';
  const phaseName=game.phase==='Combat' ? (game.pendingPower?.drawOrder?'Prepare':game.pendingAttack?'Defense':'Attack')
    : gtRules(game.format) && game.phase==='Declare' ? 'Power Up'
    : gtRules(game.format) && game.phase==='Discard' ? 'Rejuvenation' : game.phase;
  $('turn-bar').hidden=preparing;
  $('turn-bar').innerHTML = preparing?'':`<div class="turn-status"><h2>${turnHeading}</h2>${playing?`<p><span class="phase-turn">Turn ${esc(game.turnNumber)}</span> <strong class="phase-name">${esc(phaseName)}</strong></p>`:''}</div><div class="toolbar turn-commands">${actions}</div>`;
  const board = $('board');
  board.querySelectorAll(':scope > .player-field').forEach(field=>field.remove());
  board.insertAdjacentHTML('afterbegin',fieldHTML(opponent,1-seat,turnOwner));
  board.insertAdjacentHTML('beforeend',fieldHTML(p,seat,turnOwner));
  selfPanelSize.disconnect();
  selfPanelSize.observe(board.querySelector('.player-field:not(.opponent) .player-badge'));
  styleCharacterPortraits($('board'));
  layoutPlayedCards();
  matchup.render(game, seat);
  const revealed = turnNotices.sync(game, seat);
  $('concede').disabled = !playing || (computerMatch() && seat === 1);
  if ($('concede').disabled) $('concede-dialog').close();
  playmat.style.setProperty('--hand-count', p.zones.hand.length);
  arenaHand.render(p.zones.hand, seat, cardHTML);
  const tableEffect = captureTableEffect(game, seat, arenaAudio.play, cardImage, revealed);
  powerChoices.markHand();
  layoutDiscardTarget();
  $('search-panel').hidden=!p.searchCards;$('search-cards').innerHTML=p.searchCards?p.searchCards.map(c=>cardHTML(c,seat,'deck')).join(''):'';
  battleLog.render(game, seat); renderInspector(); renderPile(); results.render(game,seat);
  const snapshot = game, viewingSeat = seat;
  // Endurance is a continuation of the hit. A delayed draw or reveal must
  // never strand the computer between the reveal and its decision.
  const endurance = !!snapshot.pendingAttack?.endurance;
  if (endurance) requestComputerMove(snapshot);
  matchup.after(() => turnNotices.after(() => {
    const sameTable = () => game?.matchId === snapshot.matchId && seat === viewingSeat;
    if (!sameTable()) return tableEffect?.cancel?.();
    animateDeckShuffle(snapshot, arenaAudio.play, openingShuffle);
    tableEffect?.present();
    const present = () => {
      if (!sameTable()) return;
      if (snapshot.phase === 'Combat' && game.status === 'playing' &&
          (game.turnNumber !== snapshot.turnNumber || game.phase !== 'Combat')) return;
      // The defender already sees hand attacks beside their response options.
      // Show table attacks to both seats, and never replay an activated power.
      const handResponse = motion?.play.from === 'hand' && motion.play.cue?.kind === 'attack' && !motion.mine;
      animatePlayMotion(handResponse || revealed?.has(motion?.play.uid) ? null : motion, arenaAudio.play);
      animateBattleEffects(battle, snapshot, cardImage);
      if (game === snapshot) {
        turnNotices.presentPhase();
        if (!endurance) requestComputerMove(snapshot);
        requestAutomaticStep(snapshot);
      }
    };
    // Let the last card land before a phase title or the computer's next move.
    if (['Combat', 'Planning', 'Power Up'].includes(snapshot.phase)) afterTableDraws(present);
    else present();
  }, tableEffect?.cancel));
}
function getSelected() {
  if (!selected) return null;
  const [owner, zone, uid] = selected.split(':'), p = game?.players[+owner];
  const c = zone === 'mp' ? p?.personalities.find(card => card.uid === uid)
    : ['mastery', 'sensei'].includes(zone) ? p?.[zone]
    : zone === 'deck' ? p?.searchCards?.find(card => card.uid === uid)
    : Array.isArray(p?.zones[zone]) ? p.zones[zone].find(card => card.uid === uid) : null;
  return c ? {owner: +owner, zone, c: {...c, image: cardImage(c)}} : null;
}
function highlightSelectedCard() {
  document.querySelectorAll('[data-card]').forEach(card => card.classList.toggle('selected', card.dataset.card === selected));
}
function openArenaCard(key) {
  selected = key;
  openPile = null;
  if ($('pile-dialog').open) $('pile-dialog').close();
  renderInspector();
  highlightSelectedCard();
  if (getSelected() && !$('card-zoom').open) $('card-zoom').showModal();
}
// Shift+Enter is the keyboard alternative to dragging. Enter alone inspects.
$('hand').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !event.shiftKey || !event.target.matches('[data-card]')) return;
  event.preventDefault();
  if (event.repeat || dragging) return;
  if (powerChoices.discardId()) return powerChoices.selectDiscard(event.target.dataset.card);
  if (!event.target.matches('.can-attack')) return;
  const [owner, zone, uid] = event.target.dataset.card.split(':');
  const card = game.players[seat].zones.hand.find(c => c.uid === uid);
  if (+owner !== seat || zone !== 'hand' || !card || !game.attackPreviews?.[uid]) return;
  const choice = combatAction(card, zone);
  if (choice?.action.type === 'attack' && !choice.reason) send(choice.action);
});

// Inspecting a card, scrolling the hand or opening the defense picker never submits it.
function combatAction(card, zone) {
  if (game.status !== 'playing' || game.pendingPower || game.players[seat].finalPhysicalUsed) return null;
  const attack = game.pendingAttack;
  if (attack) {
    const defense = attack.owner !== seat && defensePower(card, zone, attack,{ignoreFocused:game.players[seat].blackFocused&&catalog.find(c=>c.id===card.id)?.style==='Black'&&zone!=='drills'});
    if (!defense || !game.players[seat].availableCards.includes(`${zone}:${card.uid}`)) return null;
    const label = defense.outcome === 'blocked' ? 'Block with this card' : defense.outcome === 'effect' ? 'Use for secondary effects' : 'Use defensive power';
    return {label, action:{type:'respond', choice:'card', attackVersion:attack.version, from:zone, uid:card.uid}};
  }
  if(game.phase!=='Combat'||zone==='hand'&&handAttackRestriction(game,card))return null;
  if (game.format && !game.players[seat].availableCards.includes(`${zone}:${card.uid}`)) return null;
  const power = attackPower(card, zone);
  if (!power) return null;
  const plan = game.players[seat].cardPowers?.[card.uid], preview = game.attackPreviews?.[card.uid];
  const label = plan?.followUp ? 'Attack with ' + card.name : plan?.repeats ? 'Use ' + card.name + ' again' : 'Use ' + power.label.toLowerCase();
  const reason = plan?.attackReason || (plan?.repeats && !preview ? 'This attack is unavailable.' : '');
  return {label, preview, reason, action:{type:'attack', from:zone, uid:card.uid, previousUse:card.lastCombatUse || 0}};
}
function renderTableCardActions(owner, zone, card) {
  const player = game.players[owner];
  const name = zone === 'mastery' ? 'Mastery' : 'Sensei';
  const plan = zone === 'mastery' ? player.masteryPower : player.senseiPower;
  const disabled = player[zone + 'Disabled'];
  const available = !disabled && owner === seat && player.availableCards?.includes(`${zone}:${card.uid}`);
  // Entering-Combat powers already have their own automatic resolution prompt.
  const actions = available ? (plan?.actions || []).filter(power => !power.reason && power.when !== 'entry') : [];
  const attack = available && game.attackPreviews?.[card.uid] && combatAction(card, zone);
  const buttons = actions.map(power => {
    const label = actions.length > 1 || attack ? `Use ${name} Power · ${power.label}` : `Use ${name} Power`;
    return `<button type="button" class="primary" data-card-action="usePower" data-power-key="${esc(power.key)}" data-previous-use="${card.lastPowerVersion || 0}" title="${esc(power.label)}">${esc(label)}</button>`;
  });
  if (attack && !attack.reason) buttons.push(`<p class="attack-damage-preview">${esc(attack.preview)}</p><button type="button" class="primary" data-card-action="combatPower">Use ${name} Power</button>`);
  if (disabled) buttons.push(`<p class="power-disabled-detail">${esc(disabled)}</p>`);
  if (zone === 'sensei') buttons.push('<button type="button" class="primary" id="view-sensei-deck">View Sensei Deck</button>');
  $('inspect').hidden = !buttons.length;
  $('inspect').innerHTML = buttons.length ? `<div class="inspect-actions">${buttons.join('')}</div>` : '';
}
function renderInspector() {
  const s = getSelected(), dialog = $('card-zoom');
  if (!s) {
    selected = null; $('inspect').innerHTML = '';
    if (dialog.open) dialog.close();
    return;
  }
  const {owner, zone, c} = s, mine = owner === seat, hidden = c.faceDown && !mine;
  const tableCard = zone === 'mastery' || zone === 'sensei';
  const stack = game.players[owner].personalities;
  const level = zone === 'mp' && !hidden ? stack.findIndex(card => card.uid === c.uid) + 1 : 0;
  const isCurrent = zone !== 'mp' || level === game.players[owner].level;
  // Reuse the level picker's preview targets. Browsing never changes the live MP.
  for (const [button, index] of [[$('mp-previous'), level - 2], [$('mp-next'), level]]) {
    button.hidden = !level || stack.length < 2;
    button.disabled = !stack[index];
    button.dataset.mpPreview = owner + ':' + index;
  }
  const combat = !tableCard && mine && isCurrent ? combatAction(c, zone) : null;
  const inHand = zone === 'hand' && mine;
  const responding = combat?.action.type === 'respond';
  const handAttack = inHand && !responding && attackPower(c, zone);
  const handPreview = inHand && (handAttack || responding || powerChoices.discardId() || isHandDefense(c));
  dialog.classList.toggle('table-card-preview', !!handPreview || tableCard || zone === 'mp' || zone === 'allies');
  dialog.ariaLabel = hidden ? 'Face-down card' : c.name;
  const fixed = zone === 'mp' || tableCard;
  const scouter = $('card-zoom-scouter');
  if(scouter)scouter.innerHTML=!hidden&&isCurrent&&(zone==='mp'||zone==='allies')?scouterHTML(c,zone==='mp'?game.players[owner].stages:c.stages):'';
  const image = $('card-zoom-image');
  // Follow the card's tilt while keeping the right-hand pointer outside its
  // clipped artwork face. The physical card and foil keep their own clipping.
  if(scouter)image.closest?.('.card-object')?.append(scouter);
  const source = hidden ? '/assets/dragon-ball-online-card-back.webp?v=burnt-red-1' : c.image;
  $('card-zoom-art').hidden = !source;
  $('card-zoom-placeholder').hidden = !!source;
  if (source && image.getAttribute('src') !== source) { image.hidden = false; image.src = source; }
  image.alt = hidden ? 'Face-down card' : c.name;
  renderGatefoldDetail($('arena-gatefold'),zone==='mp' && !hidden ? c : null,document);
  if (tableCard) {
    renderTableCardActions(owner, zone, c);
    return;
  }
  if (handAttack) {
    // Legal attacks have a board-adjusted forecast. Outside that window,
    // distinguish the printed amount from a prediction of actual damage.
    const damage = combat?.preview || (handAttack.damage ? 'Printed damage · ' + handAttack.damage : 'Damage depends on card effects');
    $('inspect').hidden = false;
    $('inspect').innerHTML = `<p class="attack-damage-preview" role="status">${esc(damage)}</p>`;
    return;
  }
  if (handPreview) {
    // Keep the legal response on a dual-purpose card, without offering a
    // generic play or manual move when the player is just reading a block.
    $('inspect').hidden = !responding && !!source;
    $('inspect').innerHTML = responding
      ? `<div class="inspect-actions"><button type="button" class="primary arena-play-card" data-card-action="combatPower">${esc(combat.label)}</button></div>`
      : source ? '' : `<p class="attack-damage-preview">${esc(c.name)}</p>`;
    return;
  }
  const locked = game.players[owner].finalPhysicalUsed;
  const plan = mine && !locked && game.status === 'playing' ? cardPlayPlan(c) : null;
  const handRestriction = zone === 'hand' ? handAttackRestriction(game,c) : '';
  const repeat = zone === 'combat' && game.players[owner].cardPowers?.[c.uid]?.repeats;
  const legalPlay = !game.format || zone !== 'hand' || game.players[owner].availableCards.includes('hand:'+c.uid) ||
    !attackPower(c,zone) && ['combat','removed','discard'].includes(plan?.to);
  const quick = legalPlay && !repeat && !handRestriction && !game.pendingAttack && plan && (zone === 'hand' || plan.resolve && ['noncombat','combat'].includes(zone));
  const target = zone === 'hand' ? plan?.to : plan?.afterUse;
  const mastery = mine && !locked && isCurrent && !combat && !repeat ? game.players[owner].cardPowers?.[c.uid] : null;
  if (level) dialog.ariaLabel = c.name + ', Level ' + level + ' of ' + stack.length;
  const showDetails = !source || (zone !== 'mp' && zone !== 'allies');
  const details = showDetails ? `<span class="eyebrow">${esc(labels[zone])}${level ? ` · Level ${level}` : ''}</span><h2 id="inspect-name">${esc(hidden ? 'Face-down card' : c.name)}</h2><p class="inspect-meta">${esc(hidden ? 'Hidden card' : c.id)}${c.rested && !hidden ? ' · Used' : ''}${mine && c.faceDown ? ' · Face down' : ''}</p>` : '';
  $('inspect').hidden = false;
  $('inspect').innerHTML = `${details}
    ${!hidden && zone === 'drills' && c.namedCard ? `<p class="inspect-meta">Named card · ${esc(c.namedCard)}</p>` : ''}
    ${zone === 'location' ? '<p class="inspect-meta">Shared Battleground / Location</p>' : ''}
    ${combat ? `<div class="inspect-actions">${combat.preview ? `<p class="attack-damage-preview">${esc(combat.preview)}</p>` : ''}<button type="button" class="primary wide arena-play-card" data-card-action="combatPower" ${combat.reason?'disabled':''}>${esc(combat.label)}</button>${combat.reason?`<p class="fine">${esc(combat.reason)}</p>`:''}</div>` : ''}
    ${mastery ? `<div class="inspect-actions">${mastery.actions.map(power=>`<button type="button" class="primary wide" data-card-action="usePower" data-power-key="${esc(power.key)}" data-previous-use="${c.lastPowerVersion||0}" ${power.reason?`disabled title="${esc(power.reason)}"`:''}>${esc(power.label)}</button>${power.reason?`<p class="fine">${esc(power.reason)}</p>`:''}`).join('')}<p id="mastery-power-note" class="fine">${esc(mastery.reason||mastery.note)}</p>${mastery.exceptions?.length?`<details class="fine"><summary>Printed effects to resolve on the table</summary>${mastery.exceptions.map(text=>`<p>${esc(text)}</p>`).join('')}</details>`:''}</div>` : ''}
    ${zone === 'mp' ? '<div class="inspect-actions"><button type="button" class="primary" id="view-mp-levels">View All Levels</button></div>' : ''}
    ${mine && zone === 'senseiDeck' && game.status === 'setup' ? '<p class="fine">Close this view to choose your Sensei swap cards below the table.</p>' : ''}
    ${mine && handRestriction ? `<p class="inspect-meta">${esc(handRestriction)}</p>` : ''}
    ${mine && game.status === 'playing' && !fixed ? `<div class="inspect-actions">${quick && !mastery?.actions?.some(a=>a.key==='card') && (!combat || zone === 'combat') ? `<button type="button" class="primary wide arena-play-card" data-card-action="${zone === 'hand' ? 'play' : 'resolve'}">${zone === 'hand' ? plan.label : zone === 'noncombat' ? 'Use Setup' : 'Finish Card'} <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></button><p class="arena-play-destination">Moves to ${esc(labels[target])}</p>${plan.note ? `<p class="fine">${esc(plan.note)}</p>` : ''}` : ''}<label for="destination">Move to</label><select id="destination">${Object.entries(labels).filter(([z]) => z !== zone && !['mp','mastery','sensei'].includes(z)).map(([z,l]) => `<option value="${z}">${l}${z === 'deck' ? ' (top)' : ''}</option>`).join('')}${zone !== 'deck' ? '<option value="deck-bottom">Life Deck (bottom)</option>' : ''}</select><label for="move-effect-source">Card causing this move<select id="move-effect-source"><option value="">Manual adjustment</option>${(game.moveEffectSources||[]).map(x=>`<option value="${esc(x.uid)}">${esc(game.players[x.owner].name)} · ${esc(x.name)}</option>`).join('')}</select></label><button type="button" class="primary wide" id="move-selected">Move Card <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></button>
      ${!['hand','deck','senseiDeck'].includes(zone) ? `<div class="toolbar"><button type="button" data-card-action="rest">${c.rested ? 'Mark Unused' : 'Mark Used'}</button><button type="button" data-card-action="flip">Flip</button></div>${zone === 'allies' ? '<div class="toolbar"><button type="button" data-card-action="stages" data-delta="-1">−1 stage</button><button type="button" data-card-action="stages" data-delta="1">+1 stage</button></div>' : ''}${zone === 'dragonballs' ? '<button type="button" class="wide" data-card-action="giveDragonBall">Transfer to Opponent</button>' : ''}` : ''}</div>` : ''}`;
}

document.addEventListener('click', e => {
  if(suppressClick && e.detail!==0){suppressClick=false;e.preventDefault();return;}
  if (e.target.closest('[data-computer-seat]')) { $('switch-seat').click(); return; }
  const sensei = e.target.closest('[data-inspect-sensei]');
  if(sensei){const owner=Number(sensei.dataset.inspectSensei);openArenaCard(`${owner}:sensei:${game.players[owner].sensei.uid}`);return;}
  if(e.target.closest('[data-return-lobby]')){returnToLobby();return;}
  if(e.target.closest('[data-show-results]')){results.open(game,seat);return;}
  if(e.target.closest('#view-sensei-deck')){const owner=getSelected()?.owner;if(owner!==undefined){$('card-zoom').close();openPile={owner,zone:'senseiDeck'};renderPile();$('pile-dialog').showModal();}return;}
  if(e.target.closest('#start-practice-match')) { startPracticeMatch(); return; }
  if(e.target.closest('[data-edit-power]')) { const value=prompt('Current power from the printed card at your current stage:',game.players[seat].power??''); if(value!==null&&value.trim()!=='')send({type:'power',value:Number(value.replaceAll(',',''))}); return; }
  const countedPile = e.target.closest('[data-show-count]');
  if (countedPile) {
    if (!countedPile.dataset.pile || visiblePileCount !== countedPile.dataset.showCount) {
      showPileCount(countedPile);
      return;
    }
    hidePileCount();
  }
  const pile = e.target.closest('[data-pile]');
  if (pile) { const [owner, zone] = pile.dataset.pile.split(':'); if(+owner===seat&&zone==='senseiDeck'&&needsSenseiChoice(game,seat)){senseiSetup.open();return;} openPile = { owner: Number(owner), zone }; renderPile(); $('pile-dialog').showModal(); return; }
  const preview = e.target.closest('[data-mp-preview]');
  if (preview) {
    const [owner, index] = preview.dataset.mpPreview.split(':').map(Number), c = game.players[owner]?.personalities[index];
    if (c) openArenaCard(`${owner}:mp:${c.uid}`);
    return;
  }
  const card = e.target.closest('[data-card]');
  if (card) {
    openArenaCard(card.dataset.card);
    return;
  }
  if (e.target.closest('#view-mp-levels')) {
    const s = getSelected();
    if (s?.zone === 'mp') {
      $('card-zoom').close();
      openPile = {owner: s.owner, zone: 'mp'}; renderPile(); $('pile-dialog').showModal();
    }
    return;
  }
  const action = e.target.closest('[data-action]');
  if (action && !action.disabled) {
    if (action.dataset.action === 'finalPhysicalAttack' || action.dataset.action === 'berserkAttack') {
      handAttackPicker.open();
      return;
    }
    const next = action.dataset.action === 'draw3' ? {type:'draw', count:3} : {type:action.dataset.action,
      ...(['turnAction','assaultAttack'].includes(action.dataset.action) ? {expectedVersion:game.version} : {}),
      ...(action.dataset.combat !== undefined ? {combat:action.dataset.combat === 'true'} : {})};
    if (next.type === 'turnAction' && (['Discard','Rejuvenation'].includes(game.phase) || game.phase === 'Declare' && next.combat === false)) {
      turnConfirmation.ask(game, seat, next); return;
    }
    if(next.type==='ready'&&needsSenseiChoice(game,seat)){senseiSetup.open();return;}
    send(next);
  }
  const counter = e.target.closest('[data-counter]'); if (counter) send({ type: 'counter', counter: counter.dataset.counter, delta: Number(counter.dataset.delta) });
  const ca = e.target.closest('[data-card-action]');
  if (ca) {
    const s = getSelected();
    if (!s) return;
    if (ca.dataset.cardAction === 'combatPower') {
      const choice = s.owner === seat && combatAction(s.c, s.zone);
      if (choice) { $('card-zoom').close(); send(choice.action); }
    } else if (ca.dataset.cardAction === 'usePower') {
      if (ca.disabled || s.owner !== seat) return;
      $('card-zoom').close();
      send({type:'usePower',from:s.zone,key:ca.dataset.powerKey,uid:s.c.uid,previousUse:Number(ca.dataset.previousUse),costUid:game.players[seat].masteryPower?.costUid});
    } else send({type:ca.dataset.cardAction, from:s.zone, uid:s.c.uid, delta:Number(ca.dataset.delta)});
  }
  if (e.target.closest('#move-selected')) { const s = getSelected(), dest = $('destination').value; if (s) send({ type: 'move', from: s.zone, uid: s.c.uid, to: dest === 'deck-bottom' ? 'deck' : dest, bottom: dest === 'deck-bottom',effectSourceUid:$('move-effect-source')?.value||undefined }); }
});
let dragging=null, suppressClick=false;

function dragTransform(x, y, scale = 1) {
 return 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) scale(' + scale + ')';
}

function scheduleDrag(d) {
 if (d.frame) return;
 d.frame = requestAnimationFrame(time => {
  d.frame = 0;
  if (dragging !== d) return;
  d.ghost.style.transform = dragTransform(d.x, d.y);
  if (d.play) return;
  // Only keep scheduling frames while an edge can actually scroll the table.
  const edge = d.y < 65 ? -1 : d.y > innerHeight - 65 ? 1 : 0;
  const page = document.scrollingElement;
  if (edge && page && (edge < 0 ? page.scrollTop > 0 : page.scrollTop + page.clientHeight < page.scrollHeight - 1)) {
   const elapsed = Math.min(32, time - (d.scrollTime || time - 16));
   window.scrollBy(0, edge * elapsed * .55);
   d.scrollTime = time;
   scheduleDrag(d);
  } else d.scrollTime = 0;
 });
}

function cancelCardDrag({returnToHand = false} = {}) {
 const d = dragging;
 if (d?.holdTimer) clearTimeout(d.holdTimer);
 if (d?.frame) cancelAnimationFrame(d.frame);
 if (dragging?.browsing || dragging?.ghost) suppressClick=true;
 if (d?.hand) arenaHand.clearPreview();
 dragging?.dropTable?.classList.remove('manual-drop');
 if (dragging?.browsing) dragging.hand.classList.remove('is-panning');
 if (returnToHand && d?.hand && d.ghost?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const card = d.card.getBoundingClientRect(), ghost = d.ghost;
  const animation = ghost.animate([
   {transform:dragTransform(d.x, d.y),opacity:.95},
   {transform:dragTransform(card.left + card.width / 2, card.top + card.height / 2, card.width / ghost.offsetWidth),opacity:0}
  ], {duration:210,easing:'ease-out',fill:'forwards'});
  animation.finished.catch(()=>{}).finally(()=>{ghost.remove();if(dragging?.card!==d.card)d.card.classList.remove('is-dragging-from-hand');});
 } else { d?.ghost?.remove(); d?.card?.classList.remove('is-dragging-from-hand'); }
 dragging=null;
 $('power-response').classList.remove('is-ready');
 $('arena-play-target').hidden=true;
 $('arena-play-target').classList.toggle('is-ready',false);
}
function positionHandTarget(target, makeRoom, mat = null) {
 const hand = $('hand');
 const topEdge = window.visualViewport?.offsetTop || 0;
 const leftEdge = window.visualViewport?.offsetLeft || 0;
 const viewportHeight = window.visualViewport?.height || innerHeight;
 const viewportWidth = window.visualViewport?.width || innerWidth;
 let handRect = hand.getBoundingClientRect();
 // A hand scrolled to the top needs room above it for a deliberate drop.
 if (makeRoom && handRect.top < topEdge + 150) {
  window.scrollBy(0, handRect.top - topEdge - Math.min(viewportHeight * .64, viewportHeight - 100));
  handRect = hand.getBoundingClientRect();
 }
 // Keep play and discard targets centered on the full row even beside a player badge.
 const row = hand.parentElement?.getBoundingClientRect() || handRect;
 const width = Math.min(620, viewportWidth - 32, row.width);
 const bottom = Math.min(handRect.top - 18, topEdge + viewportHeight * .8);
 const height = Math.min(340, Math.max(72, bottom - topEdge - 14));
 const left = Math.max(leftEdge + 16, Math.min(leftEdge + viewportWidth - width - 16, row.left + (row.width - width) / 2));
 const bounds = mat?.getBoundingClientRect();
 target.style.left = (left - (bounds?.left || 0)) + 'px';
 target.style.top = (Math.max(topEdge + 12, bottom - height) - (bounds?.top || 0)) + 'px';
 target.style.width = width + 'px'; target.style.height = height + 'px';
}
function layoutDiscardTarget() {
 if (!powerChoices.discardId()) return;
 const panel = $('power-response');
 positionHandTarget(panel, false, panel.parentElement);
}
function showPlayTarget(d, makeRoom = true) {
 const target = $(d.discardId ? 'power-response' : 'arena-play-target');
 if (!d.discardId) $('play-target-damage').textContent = d.combat?.preview || '';
 positionHandTarget(target, makeRoom, d.discardId ? target.parentElement : null);
 target.hidden = false;
 d.targetRect = target.getBoundingClientRect();
}
function insidePlayTarget(d,x,y) {
 const r=d.discardId ? $('power-response').getBoundingClientRect() : d.targetRect;
 return !!r && x>=r.left && x<=r.right && y>=r.top && y<=r.bottom;
}
document.addEventListener('dragstart',e=>{if(e.target.closest('[data-card]'))e.preventDefault();});
document.addEventListener('contextmenu', e => {
 if (e.target.closest('#hand [data-card]') && (dragging?.touchHand || suppressClick)) e.preventDefault();
});
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary===false || dragging)return;
 // A new physical press is independent of any delayed click from the last swipe.
 suppressClick=false;
 const c=e.target.closest('[data-movable]');if(!c||e.button!==0)return;
 const hand=c.closest('#hand'), canMove=['playing','setup'].includes(game?.status);
 const touchHand=hand && (e.pointerType==='touch'||e.pointerType==='pen');
 if(touchHand)arenaHand.previewAt(e.clientX);
 if(!hand&&!canMove)return;
 const [owner,from,uid]=c.dataset.card.split(':');if(+owner!==seat||['mp','mastery','sensei'].includes(from))return;
 const handCard=from==='hand' && game.players[seat].zones.hand.find(card=>card.uid===uid);
 const discardId = handCard && powerChoices.discardId();
 const plan = handCard && cardPlayPlan(handCard);
 const needsPermission = handCard && game.format && (attackPower(handCard,from) ||
   ['noncombat','drills','allies','location','dragonballs'].includes(plan?.to));
 const blockedHandPlay = handCard && !discardId && (game.players[seat].finalPhysicalUsed ||
   handAttackRestriction(game,handCard) || needsPermission && !game.players[seat].availableCards.includes('hand:'+uid));
 const play=!blockedHandPlay && handCard && game.status==='playing' ? discardId || plan : null;
 const combat=handCard && combatAction(handCard, from);

 const d={key:c.dataset.card,startX:e.clientX,startY:e.clientY,card:c,pointer:e.pointerId,play,combat,discardId,
  viewportWidth:innerWidth,landscape:innerWidth>innerHeight,
  hand,canMove:canMove && !blockedHandPlay && !(hand && game.pendingPower && !discardId),touchHand,scrub:touchHand && hand.hasAttribute('data-hand-fits'),startScroll:hand?.scrollLeft};
 dragging = d;
 if (hand && handCard) {
  d.holdTimer = setTimeout(() => {
   if (dragging !== d || !c.isConnected) return;
   // Consume the gesture before opening the modal so release cannot play or discard.
   suppressClick = true;
   cancelCardDrag();
   openArenaCard(d.key);
  }, 300);
 }
});
document.addEventListener('pointermove',e=>{
 const d=dragging;if(!d||e.pointerId!==d.pointer)return;
 const dx=e.clientX-d.startX,dy=e.clientY-d.startY;
 if(!d.ghost&&!d.browsing&&Math.hypot(dx,dy)<7)return;
 if (d.holdTimer) {
  clearTimeout(d.holdTimer);
  d.holdTimer = null;
  suppressClick = true;
 }
 if(d.hand&&!d.ghost&&(d.browsing||Math.abs(dx)>=(d.touchHand ? 1 : 1.2)*Math.abs(dy))){
  d.browsing=true;
  if(d.scrub){
   arenaHand.previewAt(e.clientX);e.preventDefault();
  }else if(e.pointerType==='mouse'){
   d.hand.classList.add('is-panning');d.hand.setPointerCapture(e.pointerId);
   d.hand.scrollLeft=d.startScroll-dx;e.preventDefault();
  }
  // A wider touch hand scrolls natively, including momentum after release.
  return;
 }
 if(!d.canMove || (d.touchHand && !d.ghost && Math.abs(dy)<1.35*Math.abs(dx)))return;
 if(d.hand && game.pendingAttack && !d.combat) return;
 if(!d.ghost){
  if(d.hand)arenaHand.clearPreview();
  d.ghost=d.card.cloneNode(true);d.ghost.classList.add('drag-ghost');d.ghost.removeAttribute('data-card');
  // Replace the hand fan's inline transform before the floating copy is visible.
  d.ghost.style.transform=dragTransform(e.clientX,e.clientY);
  d.ghost.setAttribute('aria-hidden','true'); d.ghost.tabIndex=-1;
  document.body.append(d.ghost);
  if(d.hand)d.card.classList.add('is-dragging-from-hand');
  if(d.play){
   showPlayTarget(d);
  }else{
   d.dropTable=$('board')?.querySelector('.player-field:not(.opponent) .free-table');
   d.dropTable?.classList.add('manual-drop');
  }
 }
 d.x=e.clientX;d.y=e.clientY;e.preventDefault();scheduleDrag(d);
 if (d.play) {
  const ready = insidePlayTarget(d, d.x, d.y);
  if (ready !== d.ready) {
   $(d.discardId ? 'power-response' : 'arena-play-target').classList.toggle('is-ready', ready);
   d.ready = ready;
  }
 }
},{passive:false});
document.addEventListener('pointerup',e=>{
 const d=dragging;if(!d||e.pointerId!==d.pointer)return;
 // Hit-test before collapsing the temporary space for a manual drop.
 const target=d.ghost && !d.play ? document.elementFromPoint(e.clientX,e.clientY) : null;
 const table=target?.closest('[data-table]'), z=target?.closest('[data-zone]');
 const rect=table?.getBoundingClientRect();
 const plays = d.play && insidePlayTarget(d,e.clientX,e.clientY);
 cancelCardDrag({returnToHand:!!d.play && !plays});
 if(!d.ghost || d.browsing)return;
 const [owner,from,uid]=d.key.split(':');if(+owner!==seat)return;
 if(d.discardId){
  if(plays && powerChoices.discardId()===d.discardId)powerChoices.selectDiscard(d.key,true);
  return;
 }
 if(d.play){if(plays)send(d.combat?.action || {type:'play',uid});return;}
 if(!z||+z.dataset.owner!==seat)return;
 const fixed=['mp','mastery','sensei'].includes(from);
 if (table) {
   const width = d.card.offsetWidth || Number(table.dataset.cardWidth);
   const height = d.card.offsetHeight || Number(table.dataset.cardHeight);
   const position = {
     x: Math.max(0, Math.min(1, (e.clientX - rect.left - width / 2) / Math.max(1, rect.width - width))),
     y: Math.max(0, Math.min(1, (e.clientY - rect.top - height / 2) / Math.max(1, rect.height - height)))
   };
   if (fixed || playZones.includes(from)) {
     send({type:'position', from, uid, position});
   } else {
     const player = game.players[seat];
     const source = from === 'deck' ? player.searchCards : player.zones[from];
     const planned = cardPlayPlan(source?.find(card => card.uid === uid))?.to;
     const to = playZones.includes(planned) ? planned : 'combat';
     send({type:'move', from, uid, to, ...(to === 'combat' ? {position} : {})});
   }
 }else if(fixed){if(z.dataset.zone===from)send({type:'position',from,uid,position:null});}
 else if(!['mp','mastery','sensei'].includes(z.dataset.zone)&&z.dataset.zone!==from)send({type:'move',from,uid,to:z.dataset.zone});
});
document.addEventListener('pointercancel',e=>{if(e.pointerId===dragging?.pointer)cancelCardDrag({returnToHand:true});});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dragging){cancelCardDrag({returnToHand:true});e.preventDefault();}});
window.addEventListener('blur',cancelCardDrag);
// Safari can resize its toolbar or keyboard mid-drag without rotating the table.
function resizeCardDrag() {
 const d = dragging;
 if (!d) return;
 if (!window.visualViewport || innerWidth !== d.viewportWidth || (innerWidth > innerHeight) !== d.landscape) cancelCardDrag();
 else if (d.ghost && d.play) showPlayTarget(d, false);
}
new ResizeObserver(layoutDiscardTarget).observe($('hand'));
window.addEventListener('scroll', layoutDiscardTarget, {passive:true});
window.addEventListener('resize',layoutDiscardTarget);
window.addEventListener('resize',resizeCardDrag);
window.visualViewport?.addEventListener('resize',resizeCardDrag);
$('room-form').onsubmit = e => { e.preventDefault(); join(true); };
$('join-form').onsubmit = e => { e.preventDefault(); join(false); };
const refreshTables = setupPublicTables(join);
$('practice').onclick = practice;
$('switch-seat').onclick = () => { if (!practiceGame) return; clearTimeout(computerTimer); computerPausedAt = null; hidePileCount(); battleLog.close(); seat = 1 - seat; selected = null; game = view(practiceGame, seat); practiceStatus(); render(); };
$('concede').onclick = () => {
  const dialog = $('concede-dialog');
  const match = game.matchId, owner = seat;
  $('confirm-concede').onclick = () => {
    if (!dialog.open) return;
    dialog.close();
    if (game?.matchId === match && seat === owner && game.status === 'playing') send({type:'concede'});
  };
  dialog.showModal();
};
$('cancel-concede').onclick = () => $('concede-dialog').close();
$('resume-retry').onclick = () => resumeTable(resumeRoomId);
$('resume-lobby').onclick = returnToLobby;
$('copy-invite').onclick = async () => { try { await navigator.clipboard.writeText(`${location.origin}/arena/#${room}`); toast('Invite copied. Share it with your opponent.'); } catch { toast(`Room code: ${room}`); } };
let availableBuilderDecks=[];
let lobbyDecks = [], lobbyDeckRequest = 0;
let chosenDeckId = '';
function newestFirst(decks) {
  const stamp = deck => Date.parse(deck.updatedAt || deck.createdAt || '') || 0;
  return [...decks].sort((a,b)=>stamp(b)-stamp(a));
}
async function savedArenaDecks() {
  try {
    const response=await (window.DragonNetwork?.fetch || fetch)('/api/decks',{credentials:'same-origin',cache:'no-store'});
    if(response.status===401)return newestFirst(readDecks().decks);
    const result=await response.json();
    if(!response.ok || !Array.isArray(result.data?.decks))throw Error(result.error || 'Unable to read decks.');
    return newestFirst(result.data.decks);
  } catch (error) {
    // Offline guest decks are still available even if the remote endpoint is unavailable.
    try { const local=readDecks().decks;if(local.length)return newestFirst(local); } catch {}
    throw error;
  }
}
function validatedDeck(deck) {
  parseDeck(deck);
  return deck;
}
function selectedLobbyDeck() {
  const key=$('lobby-deck').value;
  if(!key)return null;
  if(key==='@practice')return validatedDeck({name:'Practice Deck',...demo()});
  if(key==='@imported') {
    if(!lobbyDeck)throw Error('Import your deck again before starting.');
    return validatedDeck(lobbyDeck);
  }
  return savedLobbyDeck(key);
}
function savedLobbyDeck(key) {
  const deck=lobbyDecks.find(d=>d.id===key);
  if(!deck)throw Error('Choose a saved deck again.');
  const last=deck.personalities.findLastIndex(Boolean);
  if(last<2||deck.personalities.slice(0,last+1).some(c=>!c))throw Error('Complete consecutive Main Personality levels in the deck builder first.');
  return validatedDeck(exportDeck(deck));
}
function selectedComputerDeck() {
  const select=$('computer-deck'), hint=$('computer-deck-status');
  try {
    const useDefault=select.value==='@practice';
    const deck=useDefault ? (lobbyFormat()==='gt'?gtPracticeDeck(true):playtestDeck(true)) : savedLobbyDeck(select.value);
    validateFormat(parseDeck(deck),lobbyFormat());
    select.removeAttribute('aria-invalid');
    if (useDefault) {
      hint.textContent=lobbyDecks.length ? 'Choose a deck from My Decks to play against.' : 'Save a deck in Deck Builder to play against it here.';
    } else {
      const size=countCards(deck.cards);
      hint.textContent=[deck.personalities[0].name, deck.tokui, size+' Life Deck '+(size===1?'card':'cards')].filter(Boolean).join(' · ');
    }
    return deck;
  } catch (error) {
    select.setAttribute('aria-invalid','true');
    hint.textContent=error.message;
    return null;
  }
}
function refreshComputerDecks(previous) {
  const select=$('computer-deck');
  select.replaceChildren();
  if (lobbyDecks.length) {
    const group=document.createElement('optgroup');
    group.label='My Decks';
    for(const deck of lobbyDecks) group.append(new Option(deck.name || 'Untitled deck',deck.id));
    select.append(group);
  }
  select.add(new Option(lobbyFormat()==='gt'?'Baby · GT Practice Deck':'Vegeta · Practice Deck','@practice'));
  select.value=lobbyDecks.some(deck=>deck.id===previous)?previous:'@practice';
  selectedComputerDeck();
}
function refreshFormat() {
  const format=lobbyFormat();
  $('format-description').textContent=formats[format].detail+' Tuff Enuff cards are excluded.';
  const sample=$('lobby-deck').querySelector('option[value="@practice"]');
  if(sample)sample.textContent=format==='gt'?'Trunks · GT Practice Deck':'Practice Deck';
  refreshComputerDecks($('computer-deck').value);
  if ($('lobby-deck').value!=='@practice') validateLobbySelection();
}
$('arena-format').onchange=refreshFormat;
refreshFormat();
$('computer-deck').onchange=selectedComputerDeck;
function renderLobbyDecks() {
  const select=$('lobby-deck');
  select.replaceChildren(...lobbyDecks.map(deck=>new Option(deck.name||'Untitled deck',deck.id)));
  if(lobbyDeck)select.add(new Option(lobbyDeck.name||'Imported deck','@imported'));
  select.add(new Option(lobbyFormat()==='gt'?'Trunks · GT Practice Deck':'Practice Deck','@practice'));
  select.add(new Option('Import Deck…','@import'));
  // Never replace an explicit choice when focus returns from another tab.
  if(!chosenDeckId && lobbyDecks.length) {
    const latest=lobbyDecks[0].id;
    try {
      validateFormat(parseDeck(savedLobbyDeck(latest)),lobbyFormat());
      chosenDeckId=latest;
    } catch { /* Leave unfinished or incompatible decks available for manual selection. */ }
  }
  select.value=chosenDeckId || '@practice';
  if(!select.value)select.value=chosenDeckId='@practice';
  validateLobbySelection();
}
async function refreshLobbyDecks() {
  const request=++lobbyDeckRequest;
  try {
    const decks=await savedArenaDecks();
    if(request!==lobbyDeckRequest)return;
    lobbyDecks=decks;
    refreshComputerDecks($('computer-deck').value);
    renderLobbyDecks();
  } catch {
    if(request===lobbyDeckRequest)$('lobby-deck-status').textContent='Saved decks could not be read. You can still import a deck or practice.';
  }
}
function validateLobbySelection() {
  try {
    const deck=selectedLobbyDeck();
    if(deck) validateFormat(parseDeck(deck),lobbyFormat());
    $('lobby-deck').removeAttribute('aria-invalid');
    $('lobby-deck-status').textContent='';
  } catch(e) { $('lobby-deck').setAttribute('aria-invalid','true'); $('lobby-deck-status').textContent=e.message; }
}
$('lobby-deck').onchange=()=>{
  const select=$('lobby-deck');
  if(select.value==='@import'){
    select.value=chosenDeckId || '@practice';
    return openDeckEditor(true);
  }
  chosenDeckId=select.value;
  validateLobbySelection();
};
async function openDeckEditor(forLobby=false) {
  editingLobbyDeck=forLobby;
  $('deck-dialog-title').textContent=forLobby?'Choose your deck':'Load your deck';
  $('submit-deck').textContent=forLobby?'Use This Deck':'Load Deck';
  $('deck-error').textContent='';
  $('builder-saved-decks').replaceChildren(new Option('Choose a deck…',''));
  availableBuilderDecks=[];$('builder-saved-decks').disabled=true;$('deck-dialog').showModal();
  try {
    availableBuilderDecks=await savedArenaDecks();
    for(const d of availableBuilderDecks)$('builder-saved-decks').add(new Option(d.name||'Untitled deck',d.id));
  } catch { $('deck-error').textContent='Saved decks could not be read. You can still import a deck file.'; }
  $('builder-saved-decks').disabled=false;
}
window.addEventListener('focus',()=>{if(!game)refreshLobbyDecks();});
$('builder-saved-decks').onchange = () => {
  try { const d=availableBuilderDecks.find(d=>d.id===$('builder-saved-decks').value); if(!d)return;
    const last=d.personalities.findLastIndex(Boolean);
    if(last<2||d.personalities.slice(0,last+1).some(c=>!c))throw new Error('Complete consecutive Main Personality levels in the deck builder first.');
    $('deck-text').value=JSON.stringify(exportDeck(d),null,2);$('tokui').value=d.tokui||'';$('deck-error').textContent='';
  } catch(e) { $('deck-error').textContent=e.message; }
};
$('close-deck').onclick = () => $('deck-dialog').close();
$('close-pile').onclick = () => $('pile-dialog').close();
$('pile-dialog').addEventListener('close', () => { openPile = null; });
$('save-deck').onclick = () => { localStorage.setItem('score-deck', JSON.stringify({ leader: $('mp-ids').value, mastery:$('mastery-id').value, sensei:$('sensei-id').value, tokui:$('tokui').value, text: $('deck-text').value })); toast('Deck draft saved in this browser.'); };
$('demo-deck').onclick = () => { const deck = demo(); $('deck-text').value = JSON.stringify(deck, null, 2); $('mp-ids').value = deck.personalities.map(c=>c.id).join(', '); $('mastery-id').value = deck.mastery?.id || ''; $('sensei-id').value = deck.sensei?.id || ''; $('tokui').value = deck.tokui || ''; };
function deckInput() {
  const text = $('deck-text').value.trim(); if (text.startsWith('{')) return JSON.parse(text);
  const cards = text.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#')).map(line => {
    const m = /^\s*(\d+)\s*x?\s+([\w-]+)(?:\s+(.+))?\s*$/i.exec(line);
    if (!m) throw new Error(`Use "3 SAIYAN-001 Card name" on each line. Could not read: ${line.slice(0, 50)}`);
    return { qty: Number(m[1]), id: m[2], name: m[3] || m[2] };
  }); return { personalities: $('mp-ids').value.split(',').map(id=>({id:id.trim()})), mastery: $('mastery-id').value.trim()?{id:$('mastery-id').value.trim()}:null, sensei: $('sensei-id').value.trim()?{id:$('sensei-id').value.trim()}:null, tokui:$('tokui').value, cards };
}
$('deck-form').onsubmit = e => {
  e.preventDefault(); try {
    const deck = deckInput();
    // Validate locally too so errors stay next to the editor.
    validatedDeck(deck);
    if(editingLobbyDeck) {
      lobbyDeck=deck;
      chosenDeckId='@imported';
      renderLobbyDecks();
    } else if(!send({type:'load',deck}))return;
    $('deck-dialog').close();
  } catch (e) { $('deck-error').textContent = e.message; }
};
$('deck-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 48000) return toast('Deck file must be under 48 KB.'); $('deck-text').value = await f.text(); };
$('chat-form').onsubmit = e => { e.preventDefault(); const text = $('chat').value.trim(); if (text && send({ type: 'chat', text })) $('chat').value = ''; };
try { $('name').value = localStorage.getItem('score-name') || ''; const draft = JSON.parse(localStorage.getItem('score-deck') || 'null'); if (draft) { $('mp-ids').value = draft.leader; $('deck-text').value = draft.text; $('mastery-id').value=draft.mastery||''; $('sensei-id').value=draft.sensei||''; $('tokui').value=draft.tokui||''; } } catch { /* invalid saved draft */ }
// Failed image URLs leave the readable card name and ID available.
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { e.target.hidden = true; e.target.parentElement.classList.remove('has-image'); } }, true);

document.addEventListener('change', e => {
  if(e.target.id==='alignment-choice')send({type:'alignment',alignment:e.target.value});
  if(e.target.id==='advancement-choice')send({type:'advancement',value:e.target.value});
});

$('close-card-zoom').onclick=()=>$('card-zoom').close();
$('card-zoom').addEventListener('keydown', event => {
  // The focused card handles its own arrow keys for tilt.
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const button = event.key === 'ArrowLeft' ? $('mp-previous') : event.key === 'ArrowRight' ? $('mp-next') : null;
  if (!button || button.hidden) return;
  event.preventDefault();
  button.click();
});

$('card-zoom').addEventListener('close', () => {
  if ($('card-zoom').open) return;
  selected = null; $('inspect').innerHTML = ''; highlightSelectedCard();
});
// The artwork can change after Arena restores the board and open preview.
window.addEventListener('dragon:card-view-change', () => { if (game) render(); });
restoreTable();

// Use the same account snapshot as the card art, including on a fast practice
// start. Fetch saved decks in parallel while navigation checks the session.
function syncArenaProfile(){
  arenaProfile=window.DragonSession?.profile || null;
  if(arenaProfile&&!game)$('name').value=arenaProfile.displayName || arenaProfile.username;
}
syncArenaProfile();
window.addEventListener('dragon:session-member',syncArenaProfile);
refreshLobbyDecks();
window.addEventListener('dragon:auth-signed-in',refreshLobbyDecks);
window.addEventListener('dragon:auth-signed-out',()=>{
  arenaProfile=null;lobbyDecks=[];lobbyDeck=null;chosenDeckId='';
  refreshComputerDecks('@practice');renderLobbyDecks();refreshLobbyDecks();
});
