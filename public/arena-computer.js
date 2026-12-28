import {attackPower, cardPlayPlan, combatCardsIn, defensePower} from './card-play.js?v=20261228-table-fixes';
import {decisionSeat} from './arena-turn-flow.js?v=20261228-table-fixes';
import {compileCard} from './card-rules.js?v=20261228-table-fixes';

const permanentZones = new Set(['allies', 'noncombat', 'drills', 'dragonballs', 'location']);

const isBlock = card => ['physical', 'energy'].some(type => defensePower(card, 'hand', {type})?.outcome === 'blocked');

function keepValue(card) {
  if (!card) return 0;
  if (cardPlayPlan(card)?.to === 'dragonballs') return 8;
  if (isBlock(card)) return 6;
  return attackPower(card, 'hand') ? 5 : 2;
}

function powerChoice(power, player, seat) {
  if (power.manual || power.ruling) return [];
  const discard = power.sourceName === 'Discard Step' || /discard .*from your hand|banish .*from your discard/i.test(power.prompt);
  const score = option => {
    if (option.card) return (discard ? -1 : 1) * keepValue(option.card);
    if (option.value === 'yes') return 3;
    if (option.label === player.name && option.value === String(seat)) return 2;
    return 0;
  };
  const eligible = power.options.filter(o => !o.disabled).sort((a, b) => score(b) - score(a));
  const count = power.min || (discard ? 0 : Math.min(1, power.max));
  const labels = new Set(), values = [];
  for (const option of eligible) {
    if (values.length === count) break;
    if (power.distinctNames && labels.has(option.label)) continue;
    labels.add(option.label);
    values.push(option.value);
  }
  return values.length === count ? [{type:'powerChoice', id:power.id, values}] : [];
}

function tablePowers(player, timing) {
  const actions = [];
  for (const from of ['mastery', 'sensei']) {
    const plan = player[from + 'Power'];
    for (const power of plan?.actions || []) {
      if (power.when === timing && !power.reason) actions.push({type:'usePower', from, key:power.key,
        uid:player[from].uid, previousUse:power.previousUse, costUid:plan.costUid});
    }
  }
  return actions;
}

function damageValue(text = '') {
  const life = Number(text.match(/(\d+) life card/i)?.[1] || 0);
  const stages = Number(text.match(/(\d+) stage/i)?.[1] || 0);
  return life * 2 + stages;
}

function discardAttack(game, seat) {
  const option = game.handAttackOption;
  if (!option || !(option.stages > 0 || option.life > 0)) return;
  const hand = game.players[seat].zones.hand, opponent = game.players[1-seat];
  const lethal = option.life >= opponent.zones.deck.count;
  // An ordinary pass can be followed by more attacks. Give up defenses only
  // for a potential win, an empty opposing hand or a committed opponent.
  if (option.final && !lethal && !opponent.finalPhysicalUsed &&
      (opponent.zones.hand.count ?? opponent.zones.hand.length) > 0) return;
  const cost = [...hand].sort((a,b) => keepValue(a) - keepValue(b))[0];
  if (!cost || !lethal && (cardPlayPlan(cost)?.to === 'dragonballs' ||
      isBlock(cost) && !opponent.finalPhysicalUsed)) return;
  return {score:lethal ? 9 : 1, action:{type:option.final ? 'finalPhysicalAttack' : 'berserkAttack',
    uid:cost.uid, expectedVersion:game.version}};
}

// The strategy only receives the same seat-filtered view as a connected player.
// Candidates are ordered by preference. Only a successful reducer action counts as a move.
export function computerActions(game, seat) {
  if (decisionSeat(game) !== seat) return [];
  const player = game.players[seat], power = game.pendingPower, attack = game.pendingAttack;
  if (power) return powerChoice(power, player, seat);
  const options = player.availableCards.map(key => {
    const [from, uid] = key.split(':');
    const card = from === 'sensei' ? player.sensei : from === 'dragonballs'
      ? player.zones.dragonballs.find(c => c.uid === uid) : combatCardsIn(player, from).find(c => c.uid === uid);
    return {from, card};
  }).filter(option => option.card);

  if (attack) {
    const respond = (choice, extra) => ({type:'respond', attackVersion:attack.version, choice, ...extra});
    if (attack.endurance) return [respond('endurance')];
    if (player.finalPhysicalUsed || attack.passiveStop) return attack.damageEstimate?.reason ? [] : [respond('take')];
    const defenses = [];
    for (const {from, card} of options) {
      const defense = defensePower(card, from, attack, {ignoreFocused:player.blackFocused && /^Black /.test(card.name) && from !== 'drills'});
      if (!['blocked', 'reduced'].includes(defense?.outcome)) continue;
      const damage = attack.damageEstimate;
      if (defense.reduction?.mode === 'to' && damage && damage.stages + damage.life <= defense.reduction.value) continue;
      defenses.push({score:(defense.outcome === 'blocked' ? 4 : 0) + (from === 'hand' ? 0 : 1),
        action:respond('card', {from, uid:card.uid})});
    }
    return [...defenses.sort((a,b) => b.score-a.score).map(d => d.action), ...tablePowers(player,'defense'),
      ...(attack.damageEstimate?.reason ? [] : [respond('take')])];
  }
  if (game.turnResolving) return [];
  const step = {type:'turnAction', expectedVersion:game.version};
  if (game.phase === 'Planning') {
    const placements = options.filter(({from,card}) => from === 'hand' && permanentZones.has(cardPlayPlan(card)?.to));
    const setups = options.filter(({from}) => from === 'noncombat');
    return [...placements.map(({card}) => ({type:'play', uid:card.uid})),
      ...setups.map(({card}) => ({type:'resolve',from:'noncombat',uid:card.uid})), ...tablePowers(player,'planning'), step];
  }
  if (game.phase === 'Declare') {
    const mp = player.personalities[player.level - 1];
    const offense = attackPower(mp,'mp') || player.zones.hand.some(c => attackPower(c,'hand')) ||
      player.masteryPower?.costUid || player.zones.noncombat.length;
    return [{...step, combat:!!offense && !game.combatSkipReason}];
  }
  if (game.phase === 'Power Up' && player.advancement === 'discard')
    return [{type:'ascend'}, step];
  if (game.phase !== 'Combat') return [step];
  if (player.finalPhysicalUsed) return [{type:'passAttack'}];

  const plays = [];
  for (const {from, card} of options) {
    if (from === 'mastery' || from === 'sensei') continue;
    const fields = {from, uid:card.uid};
    const attack = attackPower(card, from);
    if (attack) {
      const damage = damageValue(game.attackPreviews[card.uid] || attack.damage);
      plays.push({score:10 + damage, action:{type:'attack', ...fields, previousUse:card.lastCombatUse || 0}});
    } else if (from === 'hand' && !isBlock(card) && !compileCard(card).warnings.length) {
      plays.push({score:4, action:{type:'play', ...fields}});
    } else {
      for (const power of player.cardPowers[card.uid]?.actions || []) {
        if (power.reason || power.key === 'control' || player.cardPowers[card.uid].exceptions.length) continue;
        plays.push({score:5, action:{type:'usePower', ...fields, key:power.key, previousUse:power.previousUse}});
      }
    }
  }
  for (const action of tablePowers(player,'attack')) {
    const advances = action.key === 'red-trunks' && player.anger + player.masteryPower.gain >= 5;
    plays.push({score:advances ? 40 : 6, action});
  }
  const discard = discardAttack(game,seat);
  if (game.assaultAttackOption) plays.push({score:6,action:{type:'assaultAttack',expectedVersion:game.version}});
  if (discard) plays.push(discard);
  return [...plays.sort((a,b) => b.score-a.score).map(p => p.action), {type:'passAttack'}];
}
