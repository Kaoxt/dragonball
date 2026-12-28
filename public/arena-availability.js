import {catalog} from './cards/catalog.js';
import {cardPlayPlan, attackPower, defensePower, combatZones, combatCardsIn} from './card-play.js?v=20261228-regional-deck';
import {compileCard} from './card-rules.js?v=20261228-regional-deck';
import {nextBlockAttack, attackPhasePlacement, canPlaceInAttackPhase, validateCardUse, validateCardPlacement, setupUseCost, cardPowerPlan, allyControlPlan} from './card-effects.js?v=20261228-regional-deck';
import {powerPlan, validateTablePlay, tableAttackRestrictions, controlledPersonality, attackStageCost, blackFocusedDefense} from './table-powers.js?v=20261228-regional-deck';
import {damageTraits, sameDragonBall} from './attack-damage.js?v=20261228-regional-deck';
const byId = new Map(catalog.map(c => [c.id,c]));
const attempt = check => { try { return check() !== false; } catch { return false; } };

// Share the same eligibility check between the response picker and the room.
export function combatDefense(game, seat, card, zone) {
  const attack = game.pendingAttack;
  const defense = defensePower(card,zone,attack,{ignoreFocused:blackFocusedDefense(game,seat,card,zone)});
  if (defense?.outcome === 'reduced' && compileCard(card).defenseReduction && damageTraits(game,attack).unreducible) return null;
  return defense;
}

// Validate costs before offering an Event reaction. A declined Sphere must
// always be able to resume the Event without a second declaration.
export function cardCostReason(game,seat,card,zone,attack) {
  const player = game.players[seat], stagesNeeded='Not enough power stages to pay this cost.';
  const controller = zone === 'allies' ? card : controlledPersonality(game,seat);
  const isMP = controller === player.personalities[player.level-1];
  const surcharge = setupUseCost(game,seat,card,zone);
  const stages = (isMP ? player.stages : controller?.stages || 0) - surcharge;
  if (stages < 0) return stagesNeeded;
  const mpStages = isMP ? stages : player.stages;
  if (attack && stages < attackStageCost(game,seat,card,controller,attack.type === 'energy',true)) return stagesNeeded;
  for (const op of compileCard(card).immediate) {
    if (op.optional) continue;
    if (op.op === 'stages' && op.cost && op.target === 'mp' && mpStages < -op.amount) return stagesNeeded;
    if (op.op === 'stages' && op.cost && op.target === 'performer' && stages < -op.amount) return stagesNeeded;
    if (op.op === 'move' && op.cost && op.from === 'hand' && player.zones.hand.length - (zone === 'hand' ? 1 : 0) < op.amount) return 'Not enough cards in hand to pay this cost.';
    if (op.op === 'fixedLifeCost' && player.zones.deck.length <= op.amount) return 'Not enough Life Deck cards to pay this cost.';
  }
  return '';
}

// This view never runs effects, consumes resources, changes Ally control, or
// exposes an opponent's private cards. Only the viewing seat receives the list.
export function availableCards(game, seat) {
  if (game.status !== 'playing' || game.pendingPower || game.autoTurn || game.players[seat].finalPhysicalUsed) return [];
  const player = game.players[seat], available = new Set();
  const add = (zone,card) => available.add(`${zone}:${card.uid}`);
  const actor = (game.combatActor ?? game.turn) === seat;
  for (const zone of ['mastery','sensei']) {
    if (powerPlan(game,seat,zone)?.actions.some(a => !a.reason)) add(zone,player[zone]);
  }
  const attack = game.pendingAttack;
  if (attack) {
    if (attack.owner === seat || attack.resolution) return [...available];
    for (const zone of combatZones) for (const card of combatCardsIn(player,zone)) {
      const defense = combatDefense(game,seat,card,zone);
      if (defense && defense.outcome !== 'manual' && !cardCostReason(game,seat,card,zone) &&
          attempt(() => validateCardUse(game,seat,card,zone,{defense:true,preview:true}))) add(zone,card);
    }
    return [...available];
  }
  for (const card of player.zones.hand) {
    const plan = cardPlayPlan(card);
    if (!plan) continue;
    const permanent = ['allies','noncombat','drills','dragonballs','location'].includes(plan.to);
    if (permanent) {
      const planning = game.turn === seat && ['Planning','Non-Combat'].includes(game.phase);
      if (!planning && !canPlaceInAttackPhase(game,seat,attackPhasePlacement(game,seat,card))) continue;
      if (plan.to === 'dragonballs' && game.players.some(p => p.zones.dragonballs.some(c => sameDragonBall(c,card)))) continue;
      if (attempt(() => { validateTablePlay(game,seat,card,plan.to); validateCardPlacement(game,seat,card); })) add('hand',card);
    }
  }
  if (game.turn === seat && ['Planning','Non-Combat'].includes(game.phase)) {
    for (const card of player.zones.noncombat) {
      if (cardPowerPlan(game,seat,card,'noncombat')?.actions.some(a => !a.reason && a.key === 'card') &&
          attempt(() => validateCardUse(game,seat,card,'noncombat',{preview:true}))) add('noncombat',card);
    }
  }
  if (game.phase !== 'Combat' || !actor) return [...available];
  for (const zone of [...combatZones,'dragonballs']) for (const card of zone === 'dragonballs' ? player.zones.dragonballs : combatCardsIn(player,zone)) {
    if (card.faceDown) continue;
    const attack = attackPower(card,zone), plan = cardPowerPlan(game,seat,card,zone);
    if (plan?.actions.some(a => !a.reason && a.key === 'control')) add(zone,card);
    const action = !!attack || plan?.actions.some(a => !a.reason && a.key !== 'control') ||
      zone === 'hand' && ['Physical Combat','Energy Combat','Event','Combat'].includes(byId.get(card.id)?.type) &&
      compileCard(card).immediate.some(op => !['require','stop','prevent'].includes(op.op));
    if (!action || cardCostReason(game,seat,card,zone,attack)) continue;
    if (!attempt(() => validateCardUse(game,seat,card,zone,{preview:true,attackType:attack?.type || ''}))) continue;
    // Ally control is prospective here; do not perform its side effect to check it.
    if (zone === 'allies' && allyControlPlan(game,seat,card)) continue;
    if (zone !== 'allies' && !attempt(() => tableAttackRestrictions(game,seat,card))) continue;
    add(zone,card);
  }
  const next=nextBlockAttack(game,seat);
  if (next?.mandatory) return [...available].filter(key=>key==='combat:'+next.uid);
  return [...available];
}
