import {catalog} from './catalog.js';
import {currentPersonality} from './personality-identity.js';

const faces = catalog.filter(card => Array.isArray(card.originalGatefoldPair));
const byNumber = new Map(faces.map(card => [card.set + '/' + card.number, card]));
const pairs = new Map();
for (const face of faces) {
  const pair = face.originalGatefoldPair.map(number => byNumber.get(face.set + '/' + number));
  if (pair.every(Boolean)) pairs.set(face.id, pair);
}

export function gatefoldPair(card) {
  return pairs.get(String(card?.id ?? '').trim());
}

export function gatefoldLabel(pair) {
  return pair[0].name + ' Hi-Tech #' + pair.map(face => face.number).join('/#');
}

export function gatefoldStackError(stack = []) {
  const selected = (stack || []).filter(Boolean);
  const pair = selected.map(gatefoldPair).find(Boolean);
  if (pair) {
    const matched = pair.every(face => selected.filter(card => String(card.id).trim() === face.id).length === 1);
    const conflicting = selected.some(card => {
      const current = currentPersonality({id:String(card.id).trim()}) || card;
      return [1,2].includes(Number(current.level)) && !pair.some(face => face.id === current.id);
    });
    if (!matched || conflicting) return gatefoldLabel(pair) + ' must use both matching levels, one copy of each.';
  }
  return '';
}

// The other constant powers have no label in the OCG catalog text. Their
// printed power type is recorded here independently of timing words like "may".
const constantFaces = new Set(['159','165','175','187','188','193']);
export function gatefoldPowers(face) {
  const text = face.rules.replace(/^POWER:\s*/i, '');
  const powers = text.split(/\s+(?=CONSTANT:|Second power:)/i).map(part => {
    const constant = constantFaces.has(face.number) || /^CONSTANT:/i.test(part);
    const rule = part.replace(/^(?:CONSTANT|Second power):\s*/i, '');
    const type = constant ? 'constant' : /^Stops\b/i.test(rule) ? 'block' :
      /^(?:Focused )?(?:physical|energy) attack\b/i.test(rule) ? 'attack' : 'power';
    return {type, rule};
  });
  return [...powers.filter(power => power.type === 'constant'), ...powers.filter(power => power.type !== 'constant')];
}
