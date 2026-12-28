import {personalityPur, activeMastery, controlledPersonality, tableDamageModifiers, tablePrevention, masteryBanishesDamage} from './table-powers.js?v=20261228-regional-deck';
import {cardRules,compileCard} from './card-rules.js?v=20261228-regional-deck';
import {dragonBallKey} from './dragon-ball-effects.js';
import {isNamedByGuard,cardDamageModifiers,ballEffect,ballEffectCount,hasSwordOfTrunks,personalityPowersDisabled} from './card-effects.js?v=20261228-regional-deck';
import { catalog } from './cards/catalog.js';
import { saiyanPlayRules } from './cards/saiyan-play-rules.js';
import { personalityPower, powerChart } from './personality-power.js';
import { personalityCharacter } from './cards/personality-identity.js';

const byId = new Map(catalog.map(card => [card.id, card]));
const current = card => byId.get(card?.id);
export const printedRules = card => cardRules(card);
const clamp = n => Math.max(0, n);
const amount = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
export const damageLabel = damage => [damage.stages && amount(damage.stages, 'stage'), damage.life && amount(damage.life, 'life card')].filter(Boolean).join(' + ') || '0 damage';
const mp = p => p.personalities[p.level - 1];
const publicCards = p => [mp(p), p.mastery, p.sensei, ...['allies','noncombat','drills','dragonballs','location'].flatMap(zone => p.zones[zone] || [])].filter(c => c && !c.faceDown);
const inPlay = g => g.players.flatMap(publicCards);

// The Score table used by /rulebook/: attacker rows, defender columns; I/A caps at 8.
export function attackTable(attacker, defender) {
  if (attacker === 'Z' || defender === 'Z') return 2;
  if (![attacker, defender].every(n => Number.isFinite(n) && n >= 0)) return null;
  const band = n => [0, 1, 350000, 1300000, 2400000, 3550000, 4750000, 6000000, 7300000].filter(min => n >= min).length - 1;
  return Math.min(8, Math.max(0, band(attacker) - band(defender) + 1));
}
export function mainPowerRating(g, seat) {
  const p = g.players[seat];
  const base = personalityPower(p) ?? current(mp(p))?.powerStages?.slice().reverse()[p.stages] ?? null;
  if (typeof base !== 'number') return base;
  return Math.max(0, base - 2000000 * ballEffectCount(g, 1-seat, 'opponentPowerMinus2000000'));
}
function rating(g, seat, card) {
  const p = g.players[seat];
  if (card === mp(p)) return mainPowerRating(g,seat);
  return powerChart(card)?.[card.stages] ?? current(card)?.powerStages?.slice().reverse()[card.stages] ?? null;
}
function attacker(g, attack) {
  const p = g.players[attack.owner];
  return attack.from === 'allies' ? p.zones.allies.find(c => c.uid === attack.uid) : controlledPersonality(g,attack.owner);
}
function attackCard(g, attack) {
  const p=g.players[attack.owner];
  const source=[...p.personalities,p.mastery,...Object.values(p.zones).flat()].find(c=>c?.uid===attack.uid);
  return source || {id:attack.cardId};
}
function printedX(g, attack, card, at) {
  const p = g.players[attack.owner], q = g.players[1-attack.owner], rules = printedRules(card);
  if (attack.x !== undefined) return attack.x;
  if (/X (?:is|=) (?:the )?total anger of all players/i.test(rules)) return p.anger + q.anger;
  if (/X (?:is|=) (?:the )?number of Allies you have in play/i.test(rules)) return p.zones.allies.length;
  if (/X (?:is|=) (?:the )?number of Common cards in your discard pile/i.test(rules)) return Math.min(10,p.zones.discard.filter(c => c.uid !== attack.uid).filter(c => current(c)?.rarity === 'Common').length);
  if (/X (?:is|=) (?:the )?number of Namek Dragon Balls in play/i.test(rules)) return inPlay(g).filter(c => /^Namek Dragon Ball/.test(current(c)?.name)).length;
  if (/X (?:is|=) the AT value/i.test(rules)) return at;
  if (/X (?:is|=) (?:your Main Personality's|Krillin's current) PUR/i.test(rules)) return personalityPur(g,attack.owner,attacker(g,attack));
  if (/X = attacker's PUR \+ Level/i.test(rules)) return personalityPur(g,attack.owner,attacker(g,attack))==null?null:personalityPur(g,attack.owner,attacker(g,attack))+p.level;
  if (/X = the sum of all your Allies' PURs/i.test(rules)) return p.zones.allies.reduce((n,c) => n + (personalityPur(g,attack.owner,c)??NaN),0);
  if (/X = Majin only cards in your discard pile/i.test(rules)) return p.zones.discard.filter(c => c.uid !== attack.uid).filter(c => /Majin only/.test(printedRules(c))).length;
  if (/X = Straining Move cards in your discard pile/i.test(rules)) return p.zones.discard.filter(c => c.uid !== attack.uid).filter(c => /Straining .*Move/.test(current(c)?.name)).length;
  if (/X is the PUR of the Personality performing this attack/i.test(rules)) return personalityPur(g,attack.owner,attacker(g,attack));
  return null;
}
function sumExpression(expression, at, x) {
  let s = expression.trim().replace(/times the|×/gi,'*').replace(/^\+\s*/,'').replace(/\bPAT\b/g,'AT');
  if (/AT/.test(s)) { if (at == null) return null; s = s.replace(/AT/g,String(at)); }
  if (/X/.test(s)) { if (!Number.isFinite(x)) return null; s = s.replace(/X/g,String(x)); }
  if (!/^\d+(?:\s*[+*\-]\s*\d+)*$/.test(s)) return null;
  return clamp(s.replace(/\s/g,'').replace(/-/g,'+-').split('+').reduce((n,term) => n + term.split('*').reduce((a,b)=>a*Number(b),1),0));
}
function condition(g, attack, text) {
  const p=g.players[attack.owner], q=g.players[1-attack.owner];
  const names=inPlay(g).map(c=>current(c)?.name || c.name);
  const performer=current(attacker(g,attack))?.name || attacker(g,attack)?.name || '';
  const target=current(mp(q));
  let m;
  if (/^you declared (?:a )?Tokui[- ]Waza$/i.test(text))return !!p.tokui;
  if (/^your opponent declared a Saiyan Tokui Waza$/i.test(text))return q.tokui==='Saiyan';
  if (/^your opponent's MP is a Hero$/i.test(text))return target?.alignment ? target.alignment==='Hero' : null;
  if (/^(?:a )?Villain(?: Main Personality)?$/i.test(text))return target?.alignment ? target.alignment==='Villain' : null;
  if (/^a Majin$/i.test(text))return /^Majin /.test(target?.name || '');
  if (/^your opponent has 10 or fewer cards in their Life Deck$/i.test(text))return q.zones.deck.length<=10;
  if (/^a Fused Personality$/i.test(text))return /Gotenks|Vegito|Gogeta/.test(performer);
  if ((m=text.match(/^(?:performed|used) by (.+)$/i)))return m[1].split(' or ').some(name=>performer.includes(name));
  if ((m=text.match(/^(.+?) (?:is (?:anywhere )?|are )in play$/i)))return m[1].split(' and ').every(name=>names.some(n=>n?.includes(name)));
  if ((m=text.match(/^(.+?) in play$/i)))return names.some(n=>n?.includes(m[1]));
  if (/^(?:Goku|Pikkon)$/.test(text))return target?.name.includes(text);
  return null;
}
function countFor(g, attack, subject) {
  const p=g.players[attack.owner], q=g.players[1-attack.owner];
  const ownDiscard=p.zones.discard.filter(c=>c.uid!==attack.uid);
  const isPersonality=c=>/Personality/.test(current(c)?.type||'');
  const supports=cards=>cards.filter(c=>/^(?:Setup|Drill|Non-Combat(?: Drill)?)$/.test(current(c)?.type||''));
  const all=inPlay(g), name=c=>current(c)?.name||c.name;
  const simple={
    'Ally you control':p.zones.allies.length,'Ally you have in play':p.zones.allies.length,
    'card in your hand':p.zones.hand.length,'card in your Banished pile':p.zones.removed.length,
    "card in your opponent's Banished pile":q.zones.removed.length,
    'anger level you have above 0':p.anger,'anger level you are above 0':p.anger,
    'stage the attacking Personality is above 0':attack.from==='allies'?attacker(g,attack)?.stages:p.stages,
    'stage the attacker is above 0':attack.from==='allies'?attacker(g,attack)?.stages:p.stages,
    'Setup you have in play':p.zones.noncombat.length,
    'Setup or Drill you have in play':p.zones.noncombat.length+p.zones.drills.length,
    'Setup and Drill you have in play':p.zones.noncombat.length+p.zones.drills.length,
    'Setup and Drill your opponent has in play':q.zones.noncombat.length+q.zones.drills.length,
    'Setup or Drill your opponent has in play':q.zones.noncombat.length+q.zones.drills.length,
    'Setup or Drill in your discard pile':supports(ownDiscard).length,
    'Setup or Drill in play and in your discard pile':supports(all).length+supports(ownDiscard).length,
    'Dragon Ball your opponent controls':q.zones.dragonballs.length,
    'Dragon Ball you control':p.zones.dragonballs.length,
    'Personality in play':all.filter(isPersonality).length,
    'Majin in play':all.filter(c=>isPersonality(c)&&/^Majin /.test(name(c))).length,
    'Cell Jr. in play':all.filter(c=>isPersonality(c)&&/^Cell Jr/.test(name(c))).length,
    'Cell Jr. you control':publicCards(p).filter(c=>isPersonality(c)&&/^Cell Jr/.test(name(c))).length,
    'Cell Jr. you have in play':publicCards(p).filter(c=>isPersonality(c)&&/^Cell Jr/.test(name(c))).length,
    'Android Personality card in play':all.filter(c=>isPersonality(c)&&/Android/.test(name(c))).length,
    'Personality in play with Android in its title':all.filter(c=>isPersonality(c)&&/Android/.test(name(c))).length,
    'Ally in either player\'s banished pile':g.players.flatMap(p=>p.zones.removed).filter(isPersonality).length,
    'Uncommon card in your discard pile':ownDiscard.filter(c=>current(c)?.rarity==='Uncommon').length,
    'Styled card in your discard pile':ownDiscard.filter(c=>current(c)?.style&&current(c).style!=='Freestyle').length,
    'Blue Style card in your discard pile':ownDiscard.filter(c=>current(c)?.style==='Blue').length,
    'Vegeta Named card in your discard pile':ownDiscard.filter(c=>/Vegeta/.test(name(c))&&!isPersonality(c)).length,
    "card in your discard pile with 'Tien' in its title":ownDiscard.filter(c=>/Tien/.test(name(c))).length,
    'card in your discard pile with "Heroic" in the title':ownDiscard.filter(c=>/Heroic/.test(name(c))).length,
    '"Villains only" card in your discard pile':ownDiscard.filter(c=>/Villains only/i.test(printedRules(c))).length,
    'card with "Flight" in its title in your discard pile':ownDiscard.filter(c=>/Flight/.test(name(c))).length,
    'Ally in play with the Bojack Unbound emblem':all.filter(c=>isPersonality(c)&&/Bojack Unbound/.test(current(c)?.set)).length
  };
  return simple[subject] ?? null;
}
function resolveDamageText(g,attack,printed) {
  let text=printed, m;
  // Alternatives selected by public board conditions, never by a substring guess.
  if((m=text.match(/^(.+?)(?:, or |; )(.+?) (?:instead )?if (.+)$/i))) {
    const yes=condition(g,attack,m[3]);if(yes==null)return null;
    let alternative=m[2];if(/^\d+$/.test(alternative))alternative+=' '+(m[1].match(/life cards?|stages?/)?.[0]||'');
    if (/ per card$/.test(alternative)) alternative=alternative.replace(/per card$/, 'per '+(m[1].match(/per (.+)$/)?.[1]||''));
    text=yes?alternative:m[1];
  } else if((m=text.match(/^(.+?)(?:, or |; )(.+?) (?:instead )?against (.+)$/i))) {
    const yes=condition(g,attack,m[3]);if(yes==null)return null;text=yes?m[2]:m[1];
  } else if((m=text.match(/^(.+?), or (.+?) with (.+)$/i))) {
    const yes=condition(g,attack,m[3]);if(yes==null)return null;text=yes?m[2]:m[1];
  } else if((m=text.match(/^(.+?); against (.+?), (.+?) instead$/i))) {
    const yes=condition(g,attack,m[2]);if(yes==null)return null;text=yes?m[3]:m[1];
  }
  if((m=text.match(/^(.+?), (\+.+?) if used by (.+)$/i))) {
    const yes=condition(g,attack,m[3]);if(yes==null)return null;text=m[1]+(yes?' '+m[2]:'');
  }
  if((m=text.match(/^(\d+) life cards minus 1 per card in your opponent's discard pile, to a minimum of 0$/i)))return `${Math.max(0,Number(m[1])-g.players[1-attack.owner].zones.discard.length)} life cards`;
  // A per-card term can follow a fixed term. Its count is evaluated from the
  // authoritative board, excluding the unresolved attack from its discard pile.
  if((m=text.match(/^(.*?)(\d+)(?: (stages?|life cards?))? (?:for each|per) (.+?)(?:, to a maximum of (\d+)(?: life cards?)?)?$/i))) {
    let count=countFor(g,attack,m[4]);if(count==null)return null;
    let n=Number(m[2])*count;if(m[5])n=Math.min(n,Number(m[5]));
    const unit=m[3]||m[1].match(/life cards?|stages?/)?.[0];if(!unit)return null;
    text=m[1]+n+' '+unit;
  }
  return text.replace(/,\s*(?=\+)/g,' ').trim();
}
function baseDamage(g, attack, card) {
  const p = g.players[attack.owner], q = g.players[1-attack.owner];
  let at = attackTable(rating(g,attack.owner,attacker(g,attack)),rating(g,1-attack.owner,controlledPersonality(g,1-attack.owner)));
  if (at != null && attack.type === 'physical') {
    if (attacker(g,attack)?.id === 'majin-buu-193-majin-vegeta' && !personalityPowersDisabled(g,attack.owner)) at += 2;
    if (mp(q)?.id === 'majin-buu-193-majin-vegeta' && !personalityPowersDisabled(g,1-attack.owner)) at = clamp(at - 2);
  }
  const x = printedX(g,attack,card,at);
  let text = attack.damage || (attack.type === 'energy' ? '4 life cards' : 'AT stages');
  text = resolveDamageText(g,attack,text);
  if (text == null) return {reason:'This attack needs its printed choice or condition resolved on the table.'};
  const damage = {stages:0,life:0};
  // Consume the entire expression. Never silently drop a conditional/variable tail.
  let remaining = text.trim();
  while (remaining) {
    const m = remaining.match(/^([\dXAT+*×\-\s]+|\d+ times the AT)\s+(stages?|life cards?)\b/i);
    if (!m) return {reason:'This attack has a damage choice or condition that needs to be resolved on the table.'};
    const n = sumExpression(m[1],at,x);
    if (n == null) return {reason:'This attack needs a power rating or a damage choice before it can be calculated.'};
    damage[m[2].startsWith('stage')?'stages':'life'] += n;
    remaining = remaining.slice(m[0].length).replace(/^\s*(?:and|\+)\s*/,'').trim();
  }
  return damage;
}
const typeMatches = (text, attack) => !/physical|energy/i.test(text) || new RegExp(attack.type,'i').test(text);
const passiveZones = ['mp','mastery','sensei','drills','dragonballs'];
function passiveCards(p,g=null,seat=null) {
  const zones=g&&personalityPowersDisabled(g,seat)?passiveZones.filter(z=>z!=='mp'):passiveZones;
  return zones.flatMap(zone => (zone==='mp'?[g?controlledPersonality(g,seat):mp(p)]:zone==='mastery'?[p.mastery]:zone==='sensei'?[p.sensei]:p.zones[zone]).filter(c=>c&&!c.faceDown&&(zone!=='mastery'||!g||activeMastery(g,seat))&&(zone!=='dragonballs'||c.ballPowerActive!==false)&&(!g||c.blankTurn!==g.turnNumber&&!isNamedByGuard(g,c))).map(card=>({card,zone})));
}
export function automaticReduction(card, zone) {
  if (!card || !passiveZones.includes(zone)) return false;
  const program = compileCard(card);
  if (program.defenseReduction || program.immediate.some(op=>op.op==='combatReduction') ||
      program.hit.some(op=>op.op==='combatReduction') || card.id==='lost-episodes-004-black-bracing-drill') return false;
  const rules=printedRules(card);
  return /attacks? (?:against|performed against)|damage from.*attacks? against|[Pp]revent [^.]*?damage from (?:all |each )?(?:your opponent's (?:physical |energy )?attacks|attacks against you|attack your opponent performs)|[Yy]our opponent's attacks (?:deal|do) -/.test(rules)
    && !/once per Combat|you may (?:prevent|reduce)|as a defense/i.test(rules);
}
function addModifiers(g, attack, damage, notes, card) {
  const p=g.players[attack.owner];
  if (/damage cannot be modified/i.test(printedRules(card))) return;
  const extra=cardDamageModifiers(g,attack,card);damage.stages+=extra.stages;damage.life+=extra.life;notes.push(...extra.notes);
  const mastery=tableDamageModifiers(g,attack);damage.stages+=mastery.stages;damage.life+=mastery.life;if(mastery.stages||mastery.life)notes.push(mastery.name+': +'+damageLabel(mastery));
  for (const {card,zone} of passiveCards(p,g,attack.owner)) {
    // Exact, complete constant clauses only. Activated powers and HIT effects do
    // not become permanent modifiers merely because their text mentions damage.
    if(zone==='mastery')continue;
    const rules = compileCard(card).constants.map(x=>x.text).join('. ');
    for (const match of rules.matchAll(/(?:^|\.\s+|CONSTANT:\s*)(?:All (?:of )?)?[Yy]our (successful )?(physical |energy )?attacks (?:deal|do) \+(\d+) (stages?|life cards?) of damage(?=[.,]|$)/g)) {
      if (!typeMatches(match[2]||'',attack)) continue;
      const after=rules.slice(match.index+match[0].length);
      if (/^, (?:or|to|for|per)/.test(after)) continue;
      const key=match[4].startsWith('stage')?'stages':'life', value=Number(match[3]);
      damage[key]+=value;notes.push(`${current(card)?.name}: +${amount(value,key==='life'?'life card':'stage')}`);
    }
  }
}
export function damageTraits(g, attack) {
  const p=g.players[attack.owner], card=attackCard(g,attack), rules=printedRules(card);
  const constants=passiveCards(p,g,attack.owner).filter(({card})=>!/^Physical attack|^Energy attack/.test(printedRules(card))).map(({card})=>printedRules(card)).join(' ');
  const unpreventable=!!attack.unpreventable || /(?:^|\.\s+)(?:This attack cannot be stopped or prevented|(?:This )?[Dd]amage(?: from this attack)? cannot be (?:reduced or )?prevented)(?=[.;]|$)/.test(rules)
    || /CONSTANT: Damage from your attacks cannot be redirected, reduced or prevented/.test(constants);
  const unreducible=unpreventable || /CONSTANT: Damage from your attacks cannot be redirected(?:,| or) reduced/.test(constants);
  const defender=g.players[1-attack.owner],combat=g.combatId??g.turnNumber;
  const noEndurance=unpreventable || /Your opponent cannot use Endurance|Damage from your attacks cannot be prevented by Endurance/i.test(constants)
    || /(?:Your opponent|The defending player) (?:cannot|may not) use Endurance(?: against this attack)?[.]|Damage(?: from this attack)? cannot be prevented (?:by|with) Endurance/i.test(rules)
    || defender.cardEffects?.noEndurance===combat
    || defender.cardEffects?.noRedEndurance===combat && current(card)?.style==='Red';
  const banish=masteryBanishesDamage(g,attack)||hasSwordOfTrunks(g,attack,card)||/Life cards of damage from your attacks are banished|Your attacks' life damage is Banished/i.test(constants) ||
    card.id==='cosmic-anthology-ca23-piccolos-power-blast';
  return {unpreventable,unreducible,noEndurance,banish};
}
function reductionPlan(g, attack, defense) {
  const p=g.players[1-attack.owner], reductions=[];
  if (damageTraits(g,attack).unreducible) return reductions;
  const fixedDamage = /damage cannot be modified/i.test(printedRules(attackCard(g,attack)));
  for (const effect of p.cardEffects?.reductions || []) {
    if (effect.combat !== (g.combatId ?? g.turnNumber)) continue;
    if (effect.modifier ? fixedDamage : attack.focused) continue;
    for (const unit of ['stages','life']) {
      if (effect[unit]) reductions.push({mode:'by',unit,value:effect[unit],name:effect.name,modifier:effect.modifier});
    }
  }
  for (const {card,zone} of passiveCards(p,g,1-attack.owner)) {
    // Registered prevention below also handles powers copied from other Dragon Balls.
    if (zone === 'mastery' || card.id === 'shadow-dragon-186-cracked-dragon-ball-5') continue;
    if (!automaticReduction(card,zone)) continue;
    if (card.id==='shadow-dragon-090-super-saiyan-trunks-attack-drill' && personalityCharacter(mp(p))!=='trunks') continue;
    const text=printedRules(card);
    if (!typeMatches(text,attack)) continue;
    if (/During your opponent's turn/i.test(text) && g.turn!==attack.owner) continue;
    if (card.id === 'fusion-025-underdog-drill' && (powerChart(mp(p))?.at(-1) ?? Infinity)>=500000) continue;
    if (card.id==='cell-147-orange-haulting-drill') {
      // Cap only the stage component of physical damage before overflow.
      reductions.push({mode:'stageCap',value:3,name:current(card).name});
      continue;
    }
    const simple=text.match(/(?:^|\.\s+|CONSTANT:\s*)Reduce (life card|stage) damage from all (physical|energy) attacks against you by (\d+)(?:, to a minimum of 0)?(?=\.|$)/i);
    if(simple){if(simple[2].toLowerCase()===attack.type)reductions.push({mode:'by',value:Number(simple[3]),unit:simple[1].toLowerCase()==='life card'?'life':'stages',name:current(card)?.name});continue;}
    const cap=text.match(/(?:reduced|Reduce damage[^.]*?) to (\d+) (life cards?|stages?)/i);
    const subtract=text.match(/(?:reduced by |Reduce damage[^.]*? by |(?:deal|do) -)(\d+) (life cards?|stages?)/i);
    const prevent=text.match(/[Pp]revent (\d+ (?:life cards?|stages?)(?: and \d+ (?:life cards?|stages?))?) (?:of )?damage/);
    const modifier=!!subtract && /(?:deal|do) -/.test(subtract[0]);
    if (!modifier && attack.focused && !/physical|energy/i.test(text)) continue;
    if (/[Pp]revent[^.]*first (?:physical |energy )?attack|stage or \d+ life card/i.test(text)) return {reason:`${current(card)?.name} needs its printed prevention choice or attack limit resolved on the table.`};
    if (modifier && fixedDamage) continue;
    let terms=cap||subtract ? [{value:Number((cap||subtract)[1]),unit:(cap||subtract)[2]}]
      : prevent ? [...prevent[1].matchAll(/(\d+) (life cards?|stages?)/g)].map(m=>({value:Number(m[1]),unit:m[2]})) : [];
    if (card.id==='kid-buu-040-blue-deviation-drill' && g.players[attack.owner].tokui==='Saiyan') terms=terms.map(t=>({...t,value:4}));
    if (/for each Dragon Ball you control/i.test(text)) terms=terms.map(t=>({...t,value:t.value*p.zones.dragonballs.length}));
    for(const term of terms)reductions.push({mode:cap?'to':'by',modifier,value:term.value,unit:term.unit.startsWith('life')?'life':'stages',name:current(card)?.name});
  }
  const cracked = ballEffectCount(g,1-attack.owner,'crackedPrevention');
  if (cracked && !attack.focused) reductions.push({mode:'by', unit:'stages', value:2*cracked, name:'Cracked Dragon Ball 5'});
  reductions.push(...tablePrevention(g,attack));
  if(defense?.outcome==='reduced')reductions.push(...(defense.reductions||[defense.reduction]).map(r=>({...r,name:defense.label})));
  return reductions;
}
export function attackDamage(g, attack, defense) {
  if (defense?.outcome==='blocked') return {stages:0,life:0,notes:[],blocked:true};
  const card=attackCard(g,attack);
  const damage=baseDamage(g,attack,card);
  if(damage.reason)return damage;
  const notes=[];
  addModifiers(g,attack,damage,notes,card);
  const reductions=reductionPlan(g,{...attack,cardId:card.id},defense);
  if (reductions.reason) return reductions;
  for(const r of reductions.filter(r=>r.modifier)) {
    const saved=Math.min(damage[r.unit],r.value);damage[r.unit]-=saved;
    if(saved)notes.push(`${r.name}: -${amount(saved,r.unit==='life'?'life card':'stage')}`);
  }
  for(const r of reductions.filter(r=>r.mode==='stageCap')) {
    if(damage.stages>r.value){
      damage.stages=r.value;
      notes.push(r.name+': physical damage capped at '+r.value+' stages');
    }
  }
  for(const r of reductions.filter(r=>r.mode==='to')) {
    const before=damage.life+damage.stages;
    damage[r.unit]=Math.min(before,r.value);damage[r.unit==='life'?'stages':'life']=0;
    if(before>damage[r.unit])notes.push(`${r.name}: reduced to ${damageLabel(damage)}`);
  }
  function prevent(unit) {
    for(const r of reductions.filter(r=>r.mode==='by'&&!r.modifier&&r.unit===unit)) {
      const saved=Math.min(damage[unit],r.value);damage[unit]-=saved;
      if(saved)notes.push(`${r.name}: prevented ${amount(saved,unit==='life'?'life card':'stage')}`);
    }
  }
  prevent('stages');
  const p=g.players[1-attack.owner],target=controlledPersonality(g,1-attack.owner),stages=target===mp(p)?p.stages:target.stages,overflow=clamp(damage.stages-stages);
  damage.stages=Math.min(stages,damage.stages);damage.life+=overflow;
  prevent('life');
  return {...damage,notes};
}

// A printed zero has a value for modifiers, unlike a card without an
// Endurance box. Mentions of Endurance granted to other cards don't count.
function printedEndurance(card, player, game, seat) {
  const rules=printedRules(card), raw=current(card)?.endurance ?? card?.endurance;
  const keyword=rules.match(/(?:^|[.\n)]\s*)Endurance\s*:?\s*([\d,]+|X)\b/i)?.[1];
  const value=raw==null || raw==='' ? keyword : raw;
  if (card.id==='cosmic-anthology-ca23-piccolos-power-blast' && personalityCharacter(mp(player))==='piccolo') return 3;
  if (value==null) return null;
  if (String(value).toUpperCase()!=='X') return Number(String(value).replaceAll(',',''));
  if (/X (?:=|is) (?:the number of )?Dragon Balls you control/i.test(rules)) return player.zones.dragonballs.length;
  if (/X (?:=|is) your (?:current )?anger/i.test(rules)) return player.anger;
  if (card.id==='movie-8-broly-the-legendary-super-saiyan-011-saiyan-broly-smash')
    return personalityCharacter(mp(player))==='broly' ? 6 : 3;
  const pur=game?personalityPur(game,seat,mp(player)):Number(mp(player).pur);
  if (/X (?:=|is) your (?:Main Personality|MP)[’']s PUR\s*-\s*1/i.test(rules)) return clamp(pur-1);
  if (/X equals your MP[’']s current PUR/i.test(rules)) return clamp(pur);
  return 0;
}
export function canUseEndurance(player, game, seat) {
  if (!player.tokui || !player.mastery) return false;
  return !!(game && personalityPowersDisabled(game,seat)) || !/You cannot use Endurance/i.test(printedRules(mp(player)));
}
export function enduranceValue(card, player, game=null, seat=null) {
  if (!canUseEndurance(player,game,seat)) return 0;
  const printed=printedEndurance(card,player,game,seat);
  let value=printed??0;
  if (game) {
    const data=current(card), combat=game.combatId??game.turnNumber;
    const effect=player.cardEffects?.endurance;
    const active=effect?.combat===combat;
    if (printed===null) {
      if (active) {
        value=effect.grant||0;
        if (effect.physical && game.pendingAttack?.type==='physical') value=Math.max(value,effect.physical);
      }
      if (ballEffect(game,seat,'endurance1capture7') && data?.style && data.style!=='Freestyle') value=Math.max(value,1);
    }
    if (value===0 && ballEffect(game,seat,'crackedPrevention')) value=1;
    let boost=active ? effect.boost||0 : 0;
    for (const {card:source} of passiveCards(player,game,seat)) {
      if (['fusion-018-red-striking-drill','shadow-dragon-024-blue-perfect-body-drill','shadow-dragon-038-haze-shenron',
        'shadow-dragon-121-haze-shenron-polluted','shadow-dragon-122-haze-shenron-the-desecrator'].includes(source.id)) boost++;
      if (printed!==null) continue;
      if (source.id==='cell-games-112-vegetas-anger-drill' && ['Setup','Drill'].includes(data?.type)) value=Math.max(value,1);
      if (source.id==='world-games-ps1-cell-the-puppet' && data?.type==='Physical Combat') value=Math.max(value,2);
      if (!/Personality|Mastery|Sensei|Dragon Ball/.test(data?.type||'')) {
        if (source.id==='babidi-098-gohan-energized' && /\bGohan\b/i.test(data?.name)) value=Math.max(value,3);
        if (source.id==='capsule-corp-power-pack-2-cp30-krillin' && /\bKrillin\b/i.test(data?.name)) value=Math.max(value,2);
      }
    }
    if (printed!==null || value>0) value+=boost;
  }
  return Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
}
// Independent attack banishment still applies even under a retention power.
export function retainsEnduranceCard(g,seat,attack,revealed) {
  const player=g.players[seat],card=mp(player),data=current(card),combat=g.combatId??g.turnNumber;
  if (player.cardEffects?.retainEndurance===combat ||
      player.cardEffects?.retainSaiyanEndurance===combat && current(revealed)?.style==='Saiyan') return true;
  return attack.type==='energy' && !personalityPowersDisabled(g,seat) && !card?.faceDown && card?.blankTurn!==g.turnNumber &&
    data?.set==='Super 17 Saga' && Number(data.number)===95;
}
export const isDragonBall = card => current(card)?.type === 'Dragon Ball';
export const sameDragonBall = (a,b) => isDragonBall(a) && isDragonBall(b) && dragonBallKey(current(a)?.name||'')===dragonBallKey(current(b)?.name||'');

