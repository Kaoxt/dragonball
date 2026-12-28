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
      document.getElementById('end-turn-title').textContent = skip && !game.combatSkipReason ? 'Pass without entering Combat?' : 'End your turn?';
      document.getElementById('end-turn-detail').textContent = skip
        ? game.combatSkipReason || 'You can still enter Combat. Passing will finish this turn.'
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
const powerLabels = {
  mastery:'Mastery Used', sensei:'Sensei Used', mp:'Personality Power',
  allies:'Ally Power', drills:'Drill Power', dragonballs:'Dragon Ball Power', noncombat:'Setup Used'
};

// Only announce committed transitions, never an existing state on reconnect.
export function setupTurnNotices(playSound, revealPower) {
  const phaseNotice = document.getElementById('arena-phase-notice');
  const phaseTitle = phaseNotice.querySelector('strong');
  const notice = document.getElementById('arena-combat-notice');
  const title = notice.querySelector('.combat-notice-title');
  const detail = notice.querySelector('.combat-notice-detail');
  const waiting = [];
  const queue = [];
  let previous, viewer, timer, sound, pendingPhase, phaseTimer, cancelPower;
  const showing = () => !!cancelPower || !notice.hidden;

  function clearPhase() {
    clearTimeout(phaseTimer);
    pendingPhase = null;
    phaseNotice.hidden = true;
  }

  function clear(discard = false) {
    if (discard) clearPhase();
    cancelPower?.();
    cancelPower = null;
    clearTimeout(timer);
    sound?.cancel();
    sound = null;
    notice.hidden = true;
    queue.length = 0;
    const callbacks = waiting.splice(0);
    for (const {run, cancel} of callbacks) {
      if (discard) cancel?.();
      else run();
    }
  }

  function next() {
    cancelPower = null;
    notice.hidden = true;
    if (queue.length) show(...queue.shift());
    else clear();
  }

  function show(kind, label, caption, owner, power) {
    clearPhase();
    if (power?.source) {
      cancelPower = revealPower({kind, label, ...power}, next);
      return;
    }
    notice.dataset.kind = kind;
    notice.dataset.side = owner === viewer ? 'self' : 'opponent';
    title.textContent = label.replace(/ (?=\S+$)/, '\n');
    detail.textContent = caption;
    notice.hidden = false;
    sound = playSound(kind === 'entry' ? 'combatEntry' : 'attackNotice');
    timer = setTimeout(next, kind === 'attack' ? 950 : kind === 'trigger' ? 2100 : 1350);
  }

  function announce(...args) {
    if (!showing()) show(...args);
    else queue.push(args);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(true); });
  return {
    get showing() { return showing(); },
    reset() { previous = null; clear(true); },
    after(run, cancel) { if (showing()) waiting.push({run, cancel}); else run(); },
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
          (before.lastTriggers && !game.lastTriggers) || (before.lastTableEffect && !game.lastTableEffect)) clear(true);
      if (game.phase !== before.phase || game.turnNumber !== before.turnNumber) {
        clearPhase();
        if (game.phase === 'Planning' || game.phase === 'Power Up') pendingPhase = game.phase;
      }
      if (game.combatDeclared && !before.combatDeclared && before.phase === 'Declare' && before.turn === game.turn) {
        announce('entry', 'Entering Combat', game.players[game.turn].name, game.turn);
      }
      const play = game.lastPlay, effect = game.lastTableEffect;
      const revealed = new Set();
      function power(owner, zone, card) {
        if (!card || card.faceDown) return;
        const player = game.players[owner].name, name = card.name || card.id;
        const detail = effect?.version > before.version && effect.sourceUid === card.uid
          ? effect.detail.replace(/^Used power\.\s*/, '') : '';
        announce(zone, powerLabels[zone], player + ' · ' + name, owner, {player, source:card, name, detail});
        revealed.add(card.uid);
      }
      // Each confirmed use updates the public card once, even for multi-step powers.
      for (const [owner, player] of game.players.entries()) {
        for (const zone of ['mastery', 'sensei']) {
          const card = player[zone];
          if (!(card?.lastPowerVersion > before.version)) continue;
          power(owner, zone, card);
        }
      }
      // An activated table card can move as a cost or change level. Resolve
      // its face from the public table just before the action, never a hand.
      if (play?.version > before.version && !play.cue && powerLabels[play.from]) {
        const player = before.players[play.owner];
        const cards = play.from === 'mp' ? player.personalities : player.zones[play.from];
        power(play.owner, play.from, cards?.find(c => c.uid === play.uid));
      }
      if (game.lastTriggers?.version > before.version) {
        for (const {owner, trigger, sourceName, source, detail} of game.lastTriggers.notices) {
          const player = game.players[owner].name, caption = player + ' · ' + sourceName;
          announce('trigger', triggerLabels[trigger] || 'Card Effect', detail ? caption + '\n' + detail : caption,
            owner, {player, source, name:sourceName, detail});
        }
      }
      if (game.phase !== 'Combat') return revealed;
      const attack = game.pendingAttack;
      if (attack && play?.cue?.kind === 'attack' && play.uid === attack.uid && play.version > before.version) {
        if (attack.from === 'rule') announce('attack', attack.name, game.players[attack.owner].name, attack.owner);
        else announce('attack', attack.label || 'Attack Played', attack.name, attack.owner);
      } else if (before.pendingAttack && !attack && game.undonePlayVersion === before.lastPlay?.version &&
                 game.undonePlayVersion != null) {
        clear(true);
      }
      return revealed;
    }
  };
}
