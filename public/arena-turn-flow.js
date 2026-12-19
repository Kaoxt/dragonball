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

// A declaration is a transition, so opening a table already in Combat stays quiet.
export function setupCombatDeclaration() {
  const dialog = document.getElementById('arena-combat-declaration');
  const title = document.getElementById('combat-declaration-name');
  const waiting = [];
  let previous, viewer, timer;
  function close(discard = false) {
    clearTimeout(timer);
    if (dialog.open) dialog.close();
    const callbacks = waiting.splice(0);
    if (!discard) for (const run of callbacks) run();
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(true); });
  return {
    reset() { previous = null; close(true); },
    after(run) { if (dialog.open) waiting.push(run); else run(); },
    sync(game, seat) {
      const before = previous;
      const sameTable = before && before.matchId === game.matchId && viewer === seat;
      previous = game; viewer = seat;
      if (!sameTable || document.hidden || game.status !== 'playing' || game.phase !== 'Combat' ||
          !game.combatDeclared || before.turnNumber !== game.turnNumber) { close(true); return; }
      if (before.phase !== 'Declare' || before.combatDeclared || before.turn !== game.turn ||
          game.version <= before.version) return;
      const name = game.players[game.turn].name;
      title.textContent = name + (name === 'You' ? ' are entering combat' : ' is entering combat');
      dialog.dataset.side = game.turn === seat ? 'self' : 'opponent';
      dialog.showModal();
      timer = setTimeout(close, 2700);
    }
  };
}
