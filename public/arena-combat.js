import { combatCardName, combatCardsIn, combatZones, defensePower } from './card-play.js?v=20261206-card-effects';

import { damageLabel } from './attack-damage.js?v=20261210-rules';

const $ = id => document.getElementById(id);
const zones = {hand:'Hand', mp:'Main Personality', mastery:'Mastery', noncombat:'Setup', drills:'Drill', allies:'Ally', combat:'In play'};
export function setupCombatResponse(send, switchSeat, imageFor) {
  const tray = $('combat-response'), picker = $('defense-picker'), list = $('defense-options');
  const art = $('combat-response-art');
  art.addEventListener('error', () => { art.hidden = true; });
  let current, defending, player, lastOptions;
  function respond(choice, card) {
    if (current && defending) send({type:'respond', attackVersion:current.version, choice, ...card});
  }
  function renderOptions() {
    if (!current || !defending || current.resolution) return;
    const options = combatZones.flatMap(from => combatCardsIn(player, from).flatMap(card => {
      const defense = defensePower(card, from, current,{ignoreFocused:player.blackFocused&&/^Black /.test(combatCardName(card))&&from!=='drills'});
      return defense ? [{card, from, defense}] : [];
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
  $('choose-defense').onclick = () => { if (current && defending) { renderOptions(); picker.showModal(); } };
  $('take-hit').onclick = () => respond(current?.damageEstimate?.reason ? 'manual' : 'take');
  $('use-endurance').onclick = () => respond('endurance');
  $('skip-endurance').onclick = () => respond('skipEndurance');
  $('defense-manual').onclick = () => respond('manual');
  $('defense-close').onclick = () => picker.close();
  $('combat-switch-seat').onclick = switchSeat;

  return (game, seat, practice) => {
    const attack = game?.pendingPower?null:game?.pendingAttack;
    const newChoice = current?.version !== attack?.version || defending !== (attack?.owner === 1-seat);
    if (newChoice || !attack) {
      if (picker.open) picker.close();
      lastOptions = null; list.replaceChildren();
    }
    current = attack; defending = attack?.owner === 1-seat;
    tray.hidden = !attack;
    tray.toggleAttribute('data-defending', !!attack && defending);
    if (!attack) {
      art.removeAttribute('src');
      art.hidden = true;
      return;
    }
    if (newChoice && defending) {
      const source = combatCardsIn(game.players[attack.owner], attack.zone).find(c => c.uid === attack.uid);
      const image = imageFor(source || {id:attack.cardId});
      art.hidden = !image;
      if (image) art.src = image;
      else art.removeAttribute('src');
    } else if (!defending) {
      art.hidden = true;
    }
    player = game.players[seat];
    const playerName = game.players[1-seat].name;
    const heading = defending ? playerName + ' attacked' : 'Waiting for ' + playerName;
    const estimate = attack.damageEstimate;
    const description = attack.resolution
      ? `${attack.endurance?.name} · Endurance ${attack.endurance?.value} · ${attack.resolution.remaining} life cards remaining`
      : attack.label + (estimate && !estimate.reason ? ' · ' + damageLabel(estimate) : attack.damage ? ' · ' + attack.damage : '');
    $('combat-response-detail').textContent = description;
    $('combat-response-note').textContent = attack.resolution ? (attack.endurance?.zone === 'removed' ? 'This card is already banished. Choose whether to use its Endurance.' : attack.endurance?.retain ? 'Use this card’s Endurance without banishing it, or continue damage.' : 'Banish this revealed card to prevent damage, or keep it in your discard pile.')
      : estimate?.reason || (estimate?.notes?.length ? 'Automatic: ' + estimate.notes.join(' · ') : 'Choose a block or take the hit. Damage resolves automatically.');
    $('choose-defense').hidden = !!attack.resolution;
    $('take-hit').hidden = !!attack.resolution;
    $('take-hit').textContent = estimate?.reason ? 'Resolve on the Table' : 'Take the Hit';
    $('use-endurance').hidden = !attack.resolution;
    $('skip-endurance').hidden = !attack.resolution;
    $('skip-endurance').textContent = attack.endurance?.zone === 'removed' || attack.endurance?.retain ? 'Continue Damage' : 'Keep in Discard';
    $('use-endurance').textContent = `Use Endurance ${attack.endurance?.value || ''}`;
    if (newChoice) {
      $('combat-response-status').textContent = heading;
      $('combat-response-name').textContent = attack.name;
      $('combat-response-detail').textContent = description;
    }
    $('combat-defender-actions').hidden = !defending;
    $('combat-switch-seat').hidden = !practice || defending;
    $('defense-against').textContent = attack.name + ' · ' + description;
    if (picker.open) renderOptions();
  };
}


