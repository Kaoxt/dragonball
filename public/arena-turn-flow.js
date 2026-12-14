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
