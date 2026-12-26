export function decisionSeat(game) {
  if (game?.status !== 'playing') return null;
  if (game.pendingPower) return game.pendingPower.chooser;
  if (game.pendingAttack) return 1 - game.pendingAttack.owner;
  return game.phase === 'Combat' ? game.combatActor ?? game.turn : game.turn;
}

// The existing room reducer owns the draw and rejects stale versions. Clients
// only request the mandatory step once its preceding choices have finished.
export function automaticDrawAction(game, seat, practice = false) {
  if (game?.status !== 'playing' || game.phase !== 'Draw' || game.pendingPower ||
      game.pendingAttack || game.turnResolving || (!practice && game.turn !== seat)) return null;
  return {owner: game.turn, action: {type: 'turnAction', expectedVersion: game.version}};
}

export function automaticPowerUpAction(game, seat, practice = false) {
  if (game?.status !== 'playing' || game.phase !== 'Power Up' || game.pendingPower ||
      game.pendingAttack || game.turnResolving || game.canAdvanceWithDiscard ||
      (!practice && game.turn !== seat)) return null;
  return {owner:game.turn, action:{type:'turnAction',expectedVersion:game.version}};
}

export function setupTurnConfirmation(send, current) {
  const dialog = document.getElementById('arena-turn-confirm');
  let pending;
  const close = () => { pending = null; if (dialog.open) dialog.close(); };
  dialog.querySelector('[data-cancel-turn]').addEventListener('click', close);
  dialog.addEventListener('close', () => { pending = null; });
  dialog.querySelector('[data-confirm-turn]').addEventListener('click', () => {
    const next = pending, {game, seat} = current();
    close();
    if (next && game?.matchId === next.matchId && game.version === next.version && seat === next.seat)
      send(next.action);
  });
  return {
    close,
    sync(game, seat) {
      if (pending && (game?.status !== 'playing' || game.matchId !== pending.matchId ||
          game.version !== pending.version || seat !== pending.seat)) close();
    },
    ask(game, seat, action) {
      pending = {matchId: game.matchId, version: game.version, seat, action};
      const skip = game.phase === 'Declare' && action.combat === false;
      document.getElementById('end-turn-title').textContent = skip ? 'Pass without entering Combat?' : 'End your turn?';
      document.getElementById('end-turn-detail').textContent = skip
        ? 'You can still enter Combat. Passing will finish this turn.'
        : 'Finish this turn and let your opponent take their turn?';
      document.getElementById('end-turn-followup').textContent =
        'Arena will handle required discards and recovery, pausing for any choices, then draw for the next player.';
      dialog.showModal();
      dialog.querySelector('[data-cancel-turn]').focus();
    }
  };
}

const triggerLabels = {
  entry: 'Entry Effect', afterDefenderDraw: 'Defender Draw', onPlay: 'On Play',
  onAttack: 'On Attack', afterHit: 'After Hit', afterDamaged: 'After Damage',
  afterBlock: 'After Block', turnStart: 'Turn Start', endTurn: 'Turn End',
  endCombat: 'Combat End', rejuvenation: 'Rejuvenation Effect'
};

// Only announce committed transitions, never an existing state on reconnect.
export function setupTurnNotices(playSound) {
  const phaseNotice = document.getElementById('arena-phase-notice');
  const phaseTitle = phaseNotice.querySelector('strong');
  const notice = document.getElementById('arena-combat-notice');
  const title = notice.querySelector('.combat-notice-title');
  const detail = notice.querySelector('.combat-notice-detail');
  const waiting = [];
  const queue = [];
  let previous, viewer, timer, sound, pendingPhase, phaseTimer;

  function clearPhase() {
    clearTimeout(phaseTimer);
    pendingPhase = null;
    phaseNotice.hidden = true;
  }

  function clear(discard = false) {
    if (discard) clearPhase();
    clearTimeout(timer);
    sound?.cancel();
    sound = null;
    notice.hidden = true;
    queue.length = 0;
    const callbacks = waiting.splice(0);
    if (!discard) for (const run of callbacks) run();
  }

  function show(kind, label, caption, owner) {
    clearPhase();
    notice.dataset.kind = kind;
    notice.dataset.side = owner === viewer ? 'self' : 'opponent';
    title.textContent = label.replace(/ (?=\S+$)/, '\n');
    detail.textContent = caption;
    notice.hidden = false;
    sound = playSound(kind === 'entry' ? 'combatEntry' : 'attackNotice');
    timer = setTimeout(() => {
      if (queue.length) show(...queue.shift());
      else clear();
    }, kind === 'attack' ? 950 : kind === 'trigger' ? 2100 : 1350);
  }

  function announce(...args) {
    if (notice.hidden) show(...args);
    else queue.push(args);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(true); });
  return {
    get showing() { return !notice.hidden; },
    reset() { previous = null; clear(true); },
    after(run) { if (notice.hidden) run(); else waiting.push(run); },
    // Use the existing pause before Power Up resolves and keep the controls live.
    presentPhase() {
      if (!pendingPhase || document.hidden) return;
      phaseNotice.dataset.phase = pendingPhase;
      phaseTitle.textContent = pendingPhase === 'Planning' ? 'Planning\nPhase' : 'Power\nUp';
      pendingPhase = null;
      phaseNotice.hidden = false;
      phaseTimer = setTimeout(clearPhase, 900);
    },
    sync(game, seat) {
      const before = previous;
      const sameTable = before && before.matchId === game.matchId && viewer === seat;
      previous = game;
      viewer = seat;
      if (!sameTable || document.hidden || game.status !== 'playing') {
        clear(true);
        return;
      }
      if (game.version <= before.version) return;
      if (before.turnNumber !== game.turnNumber || (before.phase === 'Combat' && game.phase !== 'Combat') ||
          (before.lastTriggers && !game.lastTriggers)) clear(true);
      if (game.phase !== before.phase || game.turnNumber !== before.turnNumber) {
        clearPhase();
        if (game.phase === 'Planning' || game.phase === 'Power Up') pendingPhase = game.phase;
      }
      if (game.combatDeclared && !before.combatDeclared && before.phase === 'Declare' && before.turn === game.turn) {
        announce('entry', 'Entering Combat', game.players[game.turn].name, game.turn);
      }
      // Each confirmed use updates the public card once, even for multi-step powers.
      for (const [owner, player] of game.players.entries()) {
        for (const zone of ['mastery', 'sensei']) {
          const card = player[zone];
          if (!(card?.lastPowerVersion > before.version)) continue;
          const label = zone === 'mastery' ? 'Mastery Used' : 'Sensei Used';
          announce(zone, label, player.name + ' · ' + (card.name || card.id), owner);
        }
      }
      if (game.lastTriggers?.version > before.version) {
        for (const {owner, trigger, sourceName, detail} of game.lastTriggers.notices) {
          const caption = game.players[owner].name + ' · ' + sourceName;
          announce('trigger', triggerLabels[trigger] || 'Card Effect', detail ? caption + '\n' + detail : caption, owner);
        }
      }
      if (game.phase !== 'Combat') return;
      const play = game.lastPlay;
      const attack = game.pendingAttack;
      if (attack && play?.cue?.kind === 'attack' && play.uid === attack.uid && play.version > before.version) {
        if (attack.from === 'rule') announce('attack', attack.name, game.players[attack.owner].name, attack.owner);
        else announce('attack', attack.label || 'Attack Played', attack.name, attack.owner);
      } else if (before.pendingAttack && !attack && game.undonePlayVersion === before.lastPlay?.version &&
                 game.undonePlayVersion != null) {
        clear(true);
      }
    }
  };
}
