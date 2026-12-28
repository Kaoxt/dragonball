import {cardName, cardRules, defenseShieldRule} from './card-rules.js?v=20261228-regional-deck';
import {personalityCharacter} from './cards/personality-identity.js';
import {isNamedByGuard,setupUseCost,personalityPowersDisabled} from './card-effects.js?v=20261228-regional-deck';
import {controlledPersonality, gainStages, moveForPower} from './table-powers.js?v=20261228-regional-deck';

// Called after the defender's response and its secondary effects, before damage.
export function passiveDefense(g, attack, traits) {
  const seat = 1 - attack.owner, p = g.players[seat], effects = p.cardEffects;
  const combat = g.combatId ?? g.turnNumber;
  const bypass = attack.unstoppable || attack.cardId === 'fusion-050-devious-moves';
  const floating = !bypass && effects?.floatingStops?.find(stop =>
    stop.combat === combat && (!stop.attackType || stop.attackType === attack.type) &&
    (!attack.focused || (stop.attackType && !stop.nonFocused && !attack.orangePinpoint)));
  if (floating) return {stops:true, options:[{uid:floating.uid, name:floating.name, zone:'floating'}]};
  if (effects?.shieldsDisabled === combat) return null;

  const active = c => c && !c.faceDown && c.blankTurn !== g.turnNumber && !isNamedByGuard(g,c);
  const focusedAllowed = p.zones.drills.some(c => active(c) && c.id === 'kid-buu-021-orange-hand-clasp-drill');
  const stops = !bypass && !traits.unpreventable && (!attack.focused || focusedAllowed);
  const actor = controlledPersonality(g, seat), ally = p.zones.allies.includes(actor);
  let stages = ally ? actor.stages : p.stages;
  const options = [];
  for (const [zone, cards] of [[ally ? 'allies' : 'mp', [actor]], ['drills', p.zones.drills], ['noncombat', p.zones.noncombat]]) {
    if ((zone==='mp'||zone==='allies') && personalityPowersDisabled(g,seat)) continue;
    for (const card of cards) {
      if (!active(card)) continue;
      const match = cardRules(card).match(defenseShieldRule);
      if (!match || (match[2] && !match[2].toLowerCase().includes(attack.type))) continue;
      if (match[3]?.toLowerCase() === 'gohan' && personalityCharacter(actor) !== 'gohan') continue;
      const limit = match[1] && !p.tokui ? 2 : 1; // Movie 7 Super Saiyan Trunks
      const used = effects?.shieldUses;
      if (used?.combat === combat && used.counts[card.uid] >= limit) continue;
      const cost = setupUseCost(g, seat, card, zone);
      if (cost > stages) continue;
      if (!stops) stages -= cost; // All matching shields fire when the attack passes through.
      options.push({uid:card.uid, name:cardName(card), zone, cost});
    }
  }
  return options.length ? {stops, options} : null;
}

export function consumePassiveDefense(g, attack, plan, uid) {
  const seat = 1 - attack.owner, p = g.players[seat], combat = g.combatId ?? g.turnNumber;
  const chosen = plan.stops && (uid != null || plan.options.length > 1)
    ? plan.options.filter(option => option.uid === uid) : plan.options;
  if (!chosen.length) throw new Error('Choose an available Defense Shield.');
  if (chosen[0].zone === 'floating') return `stopped ${attack.name} with ${chosen[0].name} (floating effect).`;

  // Shield use is independent of a personality's other powers and persists across reloads.
  const effects = p.cardEffects ||= {uses:{}, modifiers:[]};
  if (effects.shieldUses?.combat !== combat) effects.shieldUses = {combat, counts:{}};
  const {counts} = effects.shieldUses;
  for (const option of chosen) {
    counts[option.uid] = (counts[option.uid] || 0) + 1;
    if (option.zone !== 'noncombat') continue;
    const card = p.zones.noncombat.find(c => c.uid === option.uid);
    const job = {owner:seat, source:{...card, zone:option.zone}};
    if (option.cost) {
      const actor = controlledPersonality(g, seat);
      gainStages(g, job, seat, -option.cost, {ally:p.zones.allies.includes(actor) ? actor : null});
    }
    const to = /Banish after use/i.test(cardRules(card)) ? 'removed' : 'discard';
    moveForPower(g, job, seat, option.zone, to, card);
  }
  const names = chosen.map(option => option.name).join(', ');
  return plan.stops ? `stopped ${attack.name} with ${names} (Defense Shield).`
    : `activated ${names}, but ${attack.name} passed through.`;
}
