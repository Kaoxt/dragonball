import { cardRules, compileCard } from './card-rules.js?v=20261228-regional-deck';
import { isHiTechPersonality } from './decks/eligibility.js?v=20261228-regional-deck';
import { catalog } from './cards/catalog.js';
import { saiyanPlayRules } from './cards/saiyan-play-rules.js?v=20261205-combat-response';

const byId = new Map(catalog.map(card => [card.id, card]));
const persistent = {Setup:'noncombat', 'Non-Combat':'noncombat', Drill:'drills', 'Non-Combat Drill':'drills',
  'Dragon Ball':'dragonballs', Location:'location', Battleground:'location', 'Main Personality':'allies', Personality:'allies'};

// Routing is separate from the authoritative attack damage resolver.
// Use current catalog data, including for older saved decks, rather than trusting an imported type.
export function cardPlayPlan(card) {
  const current = byId.get(card?.id);
  if (!current || current.banned || current.status === 'Banned' || isHiTechPersonality(current)) return null;
  const rules = cardRules(card);
  const afterUse = /(?:^|[.!?]\s*)Banish after use\.(?:\s|$)/i.test(rules) ? 'removed' : 'discard';
  // Do not throw away repeat-use attacks, attachments, or cards with a conditional destination.
  const remains=/\bRemain:? \d+/i.test(rules);
  const stays = /(?:this (?:card|attack)|this|it) (?:stays|remains) in play|keep in play|(?:^|[.!?]\s*)Remains in play|\battach (?:this|to)\b/i.test(rules);
  const conditional = /banish after use/i.test(rules) && afterUse !== 'removed';
  const returns = /(?:shuffle|return|place|put) this(?: card)?\b[^.!?]*\b(?:hand|life deck)\b|(?:shuffle|return|place|put) it\b[^.!?]*\b(?:hand|life deck)\b[^.!?]*after use\b|\b(?:shuffled|returned|placed) (?:into|in|to|on|at)\b[^.!?]*\b(?:hand|life deck)\b[^.!?]*after use\b/i.test(rules);
  if (persistent[current.type]) return {to:persistent[current.type], afterUse, resolve:!stays && !conditional && !returns, label:'Put into play'};
  if (!['Physical Combat','Energy Combat','Event','Combat'].includes(current.type)) return null;
  return {resolve:!conditional && !returns, to:stays || remains || conditional || returns ? 'combat' : afterUse, afterUse, label:'Play card',
    ...(stays || conditional || returns ? {note:'This card has a repeat use, attachment, or destination condition. Keep it in play until resolved; use Move to for exceptions.'} : {})};
}

// Read the printed action, since a Physical Combat or Energy Combat card can
// attack, defend, or do neither. Putting a permanent into play is a separate action.
export function combatCardName(card) {
  return (!card.name || card.name === card.id) ? byId.get(card.id)?.name || card.id : card.name;
}
export const combatZones = ['hand','mp','mastery','allies','noncombat','drills','combat'];
export function combatCardsIn(player, zone) {
  if (zone === 'mp') return player.personalities.slice(player.level-1, player.level);
  if (zone === 'mastery') return player.mastery ? [player.mastery] : [];
  return combatZones.includes(zone) && Array.isArray(player.zones[zone]) ? player.zones[zone] : [];
}
function combatText(card, zone) {
  const current = byId.get(card?.id);
  if (!current || card.faceDown || current.banned || current.status === 'Banned' || !combatZones.includes(zone)) return '';
  if (zone === 'hand' && !['Physical Combat','Energy Combat','Combat','Event'].includes(current.type)) return '';
  return cardRules(card);
}
export function attackPower(card, zone) {
  let rules = combatText(card, zone);
  // CA7 prints a quoted HIT before a separately identified attack.
  if (rules && card.id === 'cosmic-anthology-ca7-zarbon') {
    rules = byId.get(card.id).powers.find(power => power.type === 'Attack').text;
  }
  // A reference to a later attack, HIT effect or damage modifier isn't an attack declaration.
  const match = rules.match(/(?:^|[.!?:)]\s*)(?:(focused|unstoppable) )?(physical|energy) attack\b/i)
    || rules.match(/\b(?:you may |may also |to )perform an? (?:(focused|unstoppable) )?(physical|energy) attack\b(?=[^.]*\.\s*DAMAGE:)/i);
  if (!match) return null;
  const type = match[2].toLowerCase();
  const attackText = rules.split(/\bHIT:/i, 1)[0];
  const focused = /^focused$/i.test(match[1] || '') || /(?:^|[.!?]\s*)Focused\.(?:\s|$)/i.test(attackText);
  const unstoppable = /^unstoppable$/i.test(match[1] || '') || /(?:^|[.!?]\s*)This attack (?:is unstoppable|cannot be stopped(?: or prevented)?)(?=[.!?]|$)/i.test(rules);
  const label = [focused ? 'Focused' : unstoppable ? 'Unstoppable' : '', type, 'attack'].filter(Boolean).join(' ');
  return {type, focused, unstoppable, label:label[0].toUpperCase()+label.slice(1),
    damage:rules.match(/\bDAMAGE:\s*(.*?)(?:\.(?=\s+[A-Z]|$)|$)/)?.[1]?.trim() || '',
    // Card-specific exceptions have to be checked at the table.
    restricted:card.id!=='majin-buu-p2-gokus-power-strike' && !unstoppable && /\b(?:cannot|can't|may not) (?:stop|be stopped|use [^.!?]*to stop)|\bif\b[^.!?]*\b(?:focused|unstoppable)\b/i.test(rules)};
}

// A block with secondary effects is still a defense. Some cards print a separate
// attack, and two defer that attack until after the card has actually blocked.
export function handAttackRestriction(game, card) {
  if (card?.id === 'shadow-dragon-205-orange-breakout') return 'Use Orange Breakout when your opponent plays an Event if you declared a Tokui-Waza.';
  if (card?.id === 'trunks-084-trunks-energy-sphere') return 'Use Trunks’ Energy Sphere when your opponent plays an Event.';
  if (game.phase !== 'Combat' || game.pendingAttack || !card) return '';
  if (['trunks-070-orange-resistance', 'world-games-081-orange-close-call'].includes(card.id))
    return 'Block first to unlock the follow-up attack.';
  if (attackPower(card, 'hand')) {
    if (card.id === 'frieza-106-goku-s-super-saiyan-blast' &&
        !game.players.some(p => p.zones.drills.some(d => !d.faceDown &&
          ['saiyan-231-gokus-mixing-drill','baby-208-goku-s-mixing-drill'].includes(d.id))))
      return "Goku’s Mixing Drill must be in play for this attack.";
    return '';
  }
  return isHandDefense(card) ? 'Play this block when defending an attack.' : '';
}

// The inspector also needs to recognize a block outside the Combat phase.
export function isHandDefense(card) {
  const rules = combatText(card, 'hand');
  if (!rules) return false;
  const hasDefense = ['physical','energy'].some(type =>
    defensePower(card, 'hand', {type}) || defensePower(card, 'hand', {type, focused:true}));
  // Includes restricted blocks whose printed target is narrower than the
  // automated response resolver supports, e.g. a focused Majin attack.
  const defenseTiming = /\b(?:use (?:this (?:card )?)?as (?:a |your )?defen[cs]e|use when you stop (?:a|an) (?:energy|physical) attack)\b/i.test(rules);
  const printedBlock = /(?:^|[.!?:)]\s*|\bto )(?:(?:also|or) )?stops? (?:a|an|any|one|all|that|the) (?:[\w’'-]+ ){0,7}attacks?\b/i.test(rules);
  return hasDefense || defenseTiming || printedBlock;
}

export function defensePower(card, zone, attack, {ignoreFocused=false} = {}) {
  if(zone==='mastery')return null;
  const rules = combatText(card, zone);
  if (!rules || !attack || attack.resolution) return null;
  if (zone === 'mp' || zone === 'allies') {
    const power = compileCard(card).defenseReduction;
    if (power) {
      const {attackType, ...reduction} = power;
      if (attack.type !== attackType) return null;
      return {outcome:'reduced', label:'Defensive power', rules, reduction};
    }
  }
  if (zone !== 'hand' && !/\bstops? (?:a |an |any |one |all )|\b(?:POWER:|as (?:a )?defen[cs]e|once per Combat|you may (?:prevent|reduce))\b/i.test(rules)) return null;
  // Read the immediate defense clause. "HIT: stop the next attack" is a later effect.
  const stop = rules.match(/(?:^|[.!?)]\s*|\bPOWER:\s*|\bas (?:a )?defen[cs]e[:,]\s*|\bto )(?:(?:or|also) )?stops? (?:a |an |any |one |all )((?:(?:non-focused|focused|physical|energy|or|and|attack or an?) )*)attacks?\b/i);
  if (card.id === 'cell-games-051-caught-in-the-act' && attack.from === 'allies') {
    const outcome = attack.focused || attack.unstoppable ? 'effect' : attack.restricted ? 'manual' : 'blocked';
    return {outcome, label:'Ally defense', rules};
  }
  const prevent = rules.match(/(?:^|[.!?)]\s*|\bPOWER:\s*|\bas (?:a )?defen[cs]e to\s*)(?:prevent|reduce) ([^.!?]*?\b(?:from|of) (?:a |an |any )?(?:(?:physical|energy|or|and) )*attack\b[^.!?]*)/i);
  if (!stop && !prevent) return null;
  const clause = stop ? stop[1].toLowerCase() : prevent[1].toLowerCase();
  const physical = clause.includes('physical'), energy = clause.includes('energy');
  if ((physical || energy) && !(attack.type === 'physical' ? physical : energy)) return null;
  const focusedOnly = /\bfocused\b/.test(clause) && !clause.includes('non-focused');
  if ((focusedOnly && !attack.focused) || (clause.includes('non-focused') && attack.focused)) return null;
  const generic = physical === energy;
  const ignoresFocused = ignoreFocused || focusedOnly || /(?:can|may) (?:also )?stop (?:a )?focused attack|even if (?:it is )?focused/i.test(rules);
  const ignoresUnstoppable = /even if (?:it|the attack) cannot be stopped|(?:can|may) stop unstoppable/i.test(rules);
  // Requirements before the stop (costs, heritage or a previous hit) need a
  // player ruling. A later optional effect does not make an ordinary block conditional.
  const prerequisite = stop ? rules.slice(0, stop.index + stop[0].length).replace(/(?:Sensei Deck only|Limit [^.]+)\./gi,'') : '';
  if (attack.focused && attack.orangePinpoint && stop && /\bstops? all (?:physical|energy) attacks\b/i.test(rules)) {
    return {outcome:'effect', label:'Defensive power', rules};
  }
  const conditional = /\b(?:only|to use|to stop|instead)\b/i.test(prerequisite) ||
    (attack.unstoppable && /if [^.!?]*can stop unstoppable/i.test(rules));
  if(/\b(?:instead|or)\b[\s\S]*?(?:pay|lose|discard|banish)/i.test(prerequisite))return {outcome:'manual',label:'Choose the printed defensive mode',rules,conditional:true};
  let outcome = 'blocked';
  if ((attack.focused && generic && !ignoresFocused) || (attack.unstoppable && !ignoresUnstoppable)) outcome = 'effect';
  else if (!stop || attack.restricted) outcome = 'manual';
  let reduction, reductions;
  if (!stop && outcome !== 'effect' && !attack.restricted && !/\b(?:if|instead)\b/i.test(prevent?.[0]||'')) {
    const value = rules.match(/\b(?:by|to) (\d+) (stages?|life cards?)\b/i);
    const preventValue = rules.match(/\bprevent (\d+) (stages?|life cards?) (?:of )?damage/i);
    const match = value || preventValue;
    if (match) {
      reduction = {mode:value && /\bto /i.test(value[0])?'to':'by',value:Number(match[1]),unit:match[2].toLowerCase().startsWith('stage')?'stages':'life'};
      outcome = 'reduced';
    }
    const mixed=rules.match(/\bPrevent (\d+) stages? and (\d+) life cards? of damage from an? attack\b/i);
    if(mixed){reductions=[{mode:'by',unit:'stages',value:Number(mixed[1])},{mode:'by',unit:'life',value:Number(mixed[2])}];outcome='reduced';}
  }
  const label = outcome === 'blocked' ? (attack.type === 'physical' ? 'Physical block' : 'Energy block') : 'Defensive power';
  return {outcome, label, rules, conditional, ...(reduction ? {reduction} : {}),...(reductions?{reductions}:{})};
}


