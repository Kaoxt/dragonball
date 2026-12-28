import { combatCardName, combatCardsIn, combatZones, defensePower } from './card-play.js?v=20261228-regional-deck';

import { damageLabel } from './attack-damage.js?v=20261228-regional-deck';

const $ = id => document.getElementById(id);
const zones = {hand:'Hand', mp:'Main Personality', mastery:'Mastery', noncombat:'Setup', drills:'Drill', allies:'Ally', combat:'In play'};

// Discarding is the cost, never a play of the selected card. Keep the choice
// private until confirmation and cancel it if the table changes underneath it.
export function setupHandAttack(send, current, imageFor) {
  const dialog = $('hand-attack-picker'), options = $('hand-attack-options'), confirm = $('hand-attack-confirm');
  let pending;
  function close() {
    pending = null;
    dialog.close();
    options.replaceChildren();
    confirm.disabled = true;
    confirm.removeAttribute('aria-description');
  }
  function valid() {
    const {game, seat} = current();
    return pending && game?.matchId === pending.matchId && seat === pending.seat &&
      game.version === pending.version && game.handAttackOption?.final === pending.final;
  }
  $('hand-attack-cancel').onclick = $('hand-attack-close').onclick = close;
  dialog.addEventListener('cancel', close);
  options.onclick = event => {
    const choice = event.target.closest('[data-discard-uid]');
    if (!choice || !valid()) return;
    pending.uid = choice.dataset.discardUid;
    for (const card of options.children) card.setAttribute('aria-pressed', String(card === choice));
    confirm.setAttribute('aria-description', 'Discard ' + choice.textContent);
    confirm.disabled = false;
  };
  confirm.onclick = () => {
    if (!valid() || !pending.uid) return close();
    const {uid, final, version} = pending;
    close();
    send({type:final ? 'finalPhysicalAttack' : 'berserkAttack', uid, expectedVersion:version});
  };
  return {
    close,
    sync() { if (pending && !valid()) close(); },
    open() {
      const {game, seat} = current(), attack = game?.handAttackOption;
      if (!attack || dialog.open) return;
      pending = {matchId:game.matchId, seat, version:game.version, final:attack.final};
      $('hand-attack-title').textContent = attack.label;
      $('hand-attack-preview').textContent = attack.preview;
      $('hand-attack-warning').textContent = attack.final
        ? 'Even if blocked, you’ll pass automatically and can’t defend for the rest of Combat. Endurance and existing effects still apply.'
        : 'Goku’s Berserk lets you keep attacking and defending after this attack.';
      options.replaceChildren(...game.players[seat].zones.hand.map(card => {
        const choice = document.createElement('button'), name = document.createElement('span');
        choice.type = 'button';
        choice.dataset.discardUid = card.uid;
        choice.setAttribute('aria-pressed', 'false');
        const source = imageFor(card);
        if (source) {
          const image = document.createElement('img');
          image.onerror = () => image.remove();
          image.alt = ''; image.referrerPolicy = 'no-referrer'; image.src = source; image.draggable = false;
          choice.append(image);
        }
        name.textContent = combatCardName(card);
        choice.append(name);
        return choice;
      }));
      dialog.showModal();
      options.firstElementChild?.focus();
    }
  };
}

export function setupCombatResponse(send, switchSeat, imageFor) {
  const tray = $('combat-response'), picker = $('defense-picker'), list = $('defense-options');
  const art = $('combat-response-art');
  art.addEventListener('error', () => { art.hidden = true; });
  let current, defending, player, lastOptions;
  function respond(choice, card) {
    if (current && defending) send({type:'respond', attackVersion:current.version, choice, ...card});
  }
  function renderOptions() {
    if (!current || !defending || current.resolution || player.finalPhysicalUsed) return;
    const options = combatZones.flatMap(from => combatCardsIn(player, from).flatMap(card => {
      const defense = defensePower(card, from, current,{ignoreFocused:player.blackFocused&&/^Black /.test(combatCardName(card))&&from!=='drills'});
      if (!defense || (defense.outcome !== 'manual' && !player.availableCards.includes(`${from}:${card.uid}`))) return [];
      return [{card, from, defense}];
    }));
    const key = JSON.stringify([current.version, options.map(o => [o.from, o.card.uid])]);
    if (key === lastOptions) return;
    lastOptions = key;
    const buttons = options.map(({card, from, defense}) => {
      const button = document.createElement('button'), title = document.createElement('strong');
      const text = document.createElement('span'), note = document.createElement('small');
      const area = document.createElement('span'), image = document.createElement('img');
      button.type = 'button'; button.className = 'defense-option';
      const name = combatCardName(card);
      const verb = defense.outcome === 'blocked' ? 'Block with' : 'Use';
      button.setAttribute('aria-label', verb + ' ' + name + ' from ' + zones[from]);
      title.textContent = name;
      area.className = 'defense-option-area'; area.textContent = zones[from] + ' · ' +
        (defense.outcome === 'effect' ? 'Secondary effects only' : defense.outcome === 'manual' ? 'Resolve printed effect' : defense.label);
      note.textContent = defense.rules;
      text.append(area, title, note);
      image.alt = ''; image.referrerPolicy = 'no-referrer';
      const src = imageFor(card); if (src) image.src = src; else image.hidden = true;
      button.append(image, text);
      const attackVersion = current.version;
      button.disabled = defense.outcome === 'manual';
      button.onclick = () => send({type:'respond', attackVersion, choice:'card', from, uid:card.uid});
      return button;
    });
    for (const from of ['mastery', 'sensei']) {
      const card = player[from];
      for (const power of player[from + 'Power']?.actions || []) {
        if (power.when !== 'defense' || power.reason) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'defense-option';
        button.textContent = card.name + ' · ' + power.label;
        button.onclick = () => {
          picker.close();
          send({type:'usePower', from, uid:card.uid, key:power.key, previousUse:power.previousUse});
        };
        buttons.push(button);
      }
    }
    list.replaceChildren(...buttons);
    $('defense-empty').hidden = buttons.length > 0;
  }
  $('choose-defense').onclick = () => { if (current && defending && !player.finalPhysicalUsed && !current.resolution) { renderOptions(); picker.showModal(); } };
  $('take-hit').onclick = () => respond(!current?.passiveStop && current?.damageEstimate?.reason ? 'manual' : 'take');
  $('use-endurance').onclick = () => respond('endurance');
  $('skip-endurance').onclick = () => respond('skipEndurance');
  $('defense-manual').onclick = () => respond('manual');
  $('defense-close').onclick = () => picker.close();
  $('combat-switch-seat').onclick = switchSeat;

  return (game, seat, practice, paused = false) => {
    const attack = game?.pendingPower?null:game?.pendingAttack;
    const newChoice = current?.version !== attack?.version || defending !== (attack?.owner === 1-seat);
    if (newChoice || !attack) {
      if (picker.open) picker.close();
      lastOptions = null; list.replaceChildren();
    }
    current = attack; defending = attack?.owner === 1-seat;
    tray.hidden = !attack;
    tray.toggleAttribute('data-endurance', !!attack?.endurance);
    tray.toggleAttribute('data-defending', !!attack && defending);
    if (!attack) {
      art.removeAttribute('src');
      art.hidden = true;
      return;
    }
    if (newChoice && defending) {
      const attacker = game.players[attack.owner];
      const source = attack.zone === 'rule'
        ? attacker.zones.allies.find(c => c.uid === attack.performerUid) || attacker.personalities[attacker.level-1]
        : combatCardsIn(attacker, attack.zone).find(c => c.uid === attack.uid);
      const image = attack.masked && defending ? '' : imageFor(attack.endurance || source || {id:attack.cardId});
      art.hidden = !image;
      if (image) art.src = image;
      else art.removeAttribute('src');
    } else if (!defending) {
      art.hidden = true;
    }
    player = game.players[seat];
    const playerName = game.players[1-seat].name;
    const reveal = attack.endurance;
    const banish = reveal && reveal.zone !== 'removed' && !reveal.retain && !reveal.tien;
    const prevent = reveal?.preventAll ? attack.resolution.remaining : Math.min(reveal?.value||0,attack.resolution?.remaining||0);
    const heading = defending ? reveal ? 'Your Endurance choice' : playerName + ' attacked'
      : paused ? 'Computer needs a decision' : 'Waiting for ' + playerName;
    const estimate = attack.damageEstimate;
    const label = attack.from === 'rule' ? 'If unblocked' : attack.label;
    const description = attack.resolution
      ? `${attack.endurance?.name} · Endurance ${attack.endurance?.value} · ${attack.resolution.remaining} life cards remaining`
      : attack.passiveStop ? 'Stopped by an existing effect'
      : label + (estimate && !estimate.reason ? ' · ' + damageLabel(estimate) : attack.damage ? ' · ' + attack.damage : '');
    $('combat-response-detail').textContent = description;
    const detail = estimate?.reason || (estimate?.notes?.length ? 'Automatic: ' + estimate.notes.join(' · ') : '');
    $('combat-response-note').textContent = !defending
      ? reveal ? playerName + ' decides whether to use Endurance.' : playerName + ' may respond to the attack.'
      : reveal?.tien ? (reveal.zone==='removed'?'This card is banished.':'Return this card to your hand.') + ' Your opponent discards the top two Life Deck cards if you use Endurance.'
      : reveal ? (banish ? 'Banish the revealed card to prevent damage, or keep it in your discard pile.'
        : reveal.zone === 'removed' ? 'This card is already banished. You can still use its Endurance.' : 'You can use Endurance without banishing this card.')
      : player.finalPhysicalUsed && defending ? 'You can’t defend after a Final Physical Attack. Endurance and existing effects still apply. ' + detail
      : detail || (attack.passiveStop ? 'Continue to resolve the effect.' : 'Choose a block or take the hit. Damage resolves automatically.');
    $('choose-defense').hidden = !!attack.resolution || !!player.finalPhysicalUsed;
    $('take-hit').hidden = !!attack.resolution;
    $('take-hit').textContent = attack.passiveStop ? 'Continue' : estimate?.reason ? 'Resolve on the Table' : 'Take the Hit';
    $('use-endurance').hidden = !attack.resolution;
    $('skip-endurance').hidden = !attack.resolution;
    $('skip-endurance').textContent = attack.endurance?.zone === 'removed' || attack.endurance?.retain ? 'Continue Damage' : 'Keep in Discard';
    $('use-endurance').textContent = banish ? `Banish · Prevent ${prevent}`
      : reveal?.tien ? 'Use Endurance' : `Use Endurance · Prevent ${prevent}`;
    $('combat-response-status').textContent = heading;
    $('combat-response-name').textContent = attack.name;
    $('combat-defender-actions').hidden = !defending;
    $('combat-switch-seat').hidden = !(practice || paused) || defending;
    $('combat-switch-seat').textContent = paused ? 'Resolve for Computer' : 'Switch to Defender';
    $('defense-against').textContent = attack.name + ' · ' + description;
    if (picker.open) renderOptions();
  };
}


