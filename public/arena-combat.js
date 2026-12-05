import { combatCardName, combatCardsIn, combatZones, defensePower } from './card-play.js?v=20261205-combat-response';

const $ = id => document.getElementById(id);
const zones = {hand:'Hand', mp:'Main Personality', mastery:'Mastery', noncombat:'Setup', drills:'Drill', allies:'Ally', combat:'In play'};
export function setupCombatResponse(send, switchSeat, imageFor) {
  const tray = $('combat-response'), picker = $('defense-picker'), list = $('defense-options');
  let current, defending, player, lastOptions;
  function respond(choice, card) {
    if (current && defending) send({type:'respond', attackVersion:current.version, choice, ...card});
  }
  function renderOptions() {
    if (!current || !defending) return;
    const options = combatZones.flatMap(from => combatCardsIn(player, from).flatMap(card => {
      const defense = defensePower(card, from, current);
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
      button.onclick = () => send({type:'respond', attackVersion, choice:'card', from, uid:card.uid});
      return button;
    });
    list.replaceChildren(...buttons);
    $('defense-empty').hidden = options.length > 0;
  }
  $('choose-defense').onclick = () => { if (current && defending) { renderOptions(); picker.showModal(); } };
  $('take-hit').onclick = () => respond('take');
  $('defense-manual').onclick = () => respond('manual');
  $('defense-close').onclick = () => picker.close();
  $('combat-switch-seat').onclick = switchSeat;

  return (game, seat, practice) => {
    const attack = game?.pendingAttack;
    const newChoice = current?.version !== attack?.version || defending !== (attack?.owner === 1-seat);
    if (newChoice || !attack) {
      if (picker.open) picker.close();
      lastOptions = null; list.replaceChildren();
    }
    current = attack; defending = attack?.owner === 1-seat;
    tray.hidden = !attack;
    if (!attack) return;
    player = game.players[seat];
    const playerName = game.players[1-seat].name;
    const heading = defending ? playerName + ' attacked' : 'Waiting for ' + playerName;
    const description = attack.label + (attack.damage ? ' · ' + attack.damage : '');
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
