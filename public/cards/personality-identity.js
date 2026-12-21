import {catalog} from './catalog.js';
import {isPersonality} from './card-types.js';

const byId = new Map(catalog.map(card => [card.id, card]));
const key = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
// Early Score titles do not consistently separate descriptive surnames with a comma.
const aliases = new Map(Object.entries({
  'captain ginyu changes':'captain ginyu', 'captain ginyu the leader':'captain ginyu',
  'dende the unlikely hero':'dende', 'dodoria in flight':'dodoria', 'dodoria the mocking':'dodoria',
  'frieza the conqueror':'frieza', 'frieza the cyborg':'frieza', 'frieza the master':'frieza', 'frieza the monster':'frieza',
  'gohan empowered':'gohan', 'goku on namek':'goku', 'super saiyan goku':'goku',
  'super saiyan gohan':'gohan', 'super saiyan vegeta':'vegeta',
  'jeice attacks':'jeice', 'jeice with style':'jeice', 'krillin enraged':'krillin', 'krillin on namek':'krillin',
  'nail inspired':'nail', 'nail the namekian':'nail', 'nail the namekian hero':'nail',
  'nappa restored':'nappa', 'piccolo enraged':'piccolo', 'piccolo the trained':'piccolo', 'raditz restored':'raditz',
  'super saiyan trunks':'trunks', 'super android 13':'android 13', 'tien the watcher':'tien', 'vegeta on namek':'vegeta', 'vegeta the ready':'vegeta',
  'yajirobe the hero':'yajirobe', 'yamcha the single':'yamcha', 'kid buu':'majin buu', 'majuub':'uub'
}));

export function currentPersonality(card) {
  const current = byId.get(card?.id) || card;
  return isPersonality(current) ? current : null;
}

export function personalityCharacter(card) {
  const current = currentPersonality(card);
  const name = key(current?.gtHiTech?.character || current?.name).split(',')[0].trim();
  return aliases.get(name) || name;
}

export function samePersonalityCharacter(a, b) {
  const character = personalityCharacter(a);
  return !!character && character === personalityCharacter(b);
}

export function personalityStackError(personalities) {
  const stack = (personalities || []).filter(Boolean);
  const characters = new Set(stack.map(personalityCharacter).filter(Boolean));
  // Expanded CRD: Kid Buu #53 permits Kid Trunks and Trunks levels together.
  const trunksException = characters.size === 2 && characters.has('trunks') && characters.has('kid trunks') &&
    stack.some(card => card.id === 'kid-buu-053-kid-trunks-teenager');
  return characters.size > 1 && !trunksException ? 'Use one character for all Main Personality levels. Remove the other character first.' : '';
}

export function personalityMetadata(card) {
  const current = currentPersonality(card);
  return current ? {
    ...(current.level != null ? {level:Number(current.level)} : {}),
    ...(current.pur != null ? {pur:current.pur === 'X' ? 'X' : Number(current.pur)} : {})
  } : {};
}

// Recover older snapshots without dropping cards or choosing between duplicate levels.
export function currentPersonalityStack(personalities) {
  const stack = personalities.map(card => card ? {...card, ...personalityMetadata(card)} : null);
  const filled = stack.filter(Boolean), levels = filled.map(card => card.level);
  if (!filled.length || levels.some(level => !Number.isInteger(level) || level < 1 || level > 6) || new Set(levels).size !== filled.length) return stack;
  const ordered = Array(Math.max(stack.length, ...levels)).fill(null);
  for (const card of filled) ordered[card.level - 1] = card;
  return ordered;
}
