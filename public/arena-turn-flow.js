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

// Present committed room transitions before their associated draw or card reveal.
export function setupCombatNotices(playSound) {
  const notice = document.getElementById('arena-combat-notice');
  const title = notice.querySelector('.combat-notice-title');
  const detail = notice.querySelector('.combat-notice-detail');
  const waiting = [];
  let previous, viewer, timer, queuedAttack, sound;

  function clear(discard = false) {
    clearTimeout(timer);
    sound?.cancel();
    sound = null;
    notice.hidden = true;
    queuedAttack = null;
    const callbacks = waiting.splice(0);
    if (!discard) for (const run of callbacks) run();
  }

  function show(kind, label, caption, owner) {
    notice.dataset.kind = kind;
    notice.dataset.side = owner === viewer ? 'self' : 'opponent';
    title.textContent = label.replace(/ (?=\S+$)/, '\n');
    detail.textContent = caption;
    notice.hidden = false;
    sound = playSound(kind === 'entry' ? 'combatEntry' : 'attackNotice');
    timer = setTimeout(() => {
      if (queuedAttack) {
        const attack = queuedAttack;
        queuedAttack = null;
        showAttack(attack);
      } else clear();
    }, kind === 'entry' ? 1350 : 950);
  }

  function showAttack(attack) {
    if (attack.from === 'rule') show('attack', attack.name, previous.players[attack.owner].name, attack.owner);
    else show('attack', attack.label || 'Attack Played', attack.name, attack.owner);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(true); });
  return {
    get showing() { return !notice.hidden; },
    reset() { previous = null; clear(true); },
    after(run) { if (notice.hidden) run(); else waiting.push(run); },
    sync(game, seat) {
      const before = previous;
      const sameTable = before && before.matchId === game.matchId && viewer === seat;
      previous = game;
      viewer = seat;
      if (!sameTable || document.hidden || game.status !== 'playing' || game.phase !== 'Combat' ||
          before.turnNumber !== game.turnNumber) {
        clear(true);
        return;
      }
      if (game.version <= before.version) return;
      if (game.combatDeclared && !before.combatDeclared && before.phase === 'Declare' && before.turn === game.turn) {
        show('entry', 'Entering Combat', game.players[game.turn].name, game.turn);
        return;
      }
      const play = game.lastPlay;
      const attack = game.pendingAttack;
      if (attack && play?.cue?.kind === 'attack' && play.uid === attack.uid && play.version > before.version) {
        if (notice.hidden) showAttack(attack);
        else queuedAttack = attack;
      } else if (before.pendingAttack && !attack && game.undonePlayVersion === before.lastPlay?.version &&
                 game.undonePlayVersion != null) {
        clear(true);
      }
    }
  };
}
