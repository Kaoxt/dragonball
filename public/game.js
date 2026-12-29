import {randomInt, shuffleLifeDeck} from './arena-shuffle.js?v=20261228-regional-deck';
import {formats,gtRules,validateFormat} from './arena-formats.js?v=20261228-regional-deck';
import {availableCards, cardCostReason, combatDefense} from './arena-availability.js?v=20261228-regional-deck';
import {passiveDefense, consumePassiveDefense} from './arena-passive-defense.js?v=20261228-regional-deck';
import {alignmentOptions, deckAlignment, prepareStartingPersonality, firstPlayerRule, publicFirstPlayer} from './arena-setup-rules.js?v=20261208-coin-flip';
import {arenaAvatar} from './arena-identity.js';
import {validPortraitId} from './arena-portraits.js?v=20261228-avatars';
import {cardRules,compileCard} from './card-rules.js?v=20261228-regional-deck';
import {nextBlockAttack,attackPhasePlacement,canPlaceInAttackPhase,useAttackPhasePlacement,cardPowerPlan,activateCardPower,validateCardUse,validateCardPlacement,markCardUse,queueCardEffects,queueWestKaiDefense,sphereChoice,dragonBallPlayed,cardPhaseTriggers,cardEndTurnPowers, cardHandLimit,queuePassiveTriggers,revealedHand,afterDefenderDraw,checkAttachments} from './card-effects.js?v=20261228-regional-deck';
import {replaceField, personalityPur, activateTablePower, powerPlan, choose, cardOptions, takePowerChoice, resolvePowerChoice, publicPowerChoice, drainPowers, activeMastery, activeSensei, discardDestination, discardDrillsOnLevelChange, protectedDrills, beginGamePowers, phasePowerTriggers, endTurnPowers, prepareAttackPowers, afterAttackPowers, afterDefensePowers, recordBanishedDamage, controlledPersonality, tableAttackRestrictions, advanceAttackPhase, afterRejuvenation, advanceWithDiscard, canAdvanceWithDiscard, validateTablePlay, moveEffectOptions, afterManualMovement, enqueuePower, moveForPower, note} from './table-powers.js?v=20261228-regional-deck';
import { attackPower, cardPlayPlan, combatCardName, combatCardsIn } from './card-play.js?v=20261228-regional-deck';
import { mainPowerRating, attackDamage, damageLabel, damageTraits, canUseEndurance, enduranceValue, retainsEnduranceCard, isDragonBall, sameDragonBall } from './attack-damage.js?v=20261228-regional-deck';
import {gtBackers} from './cards/gt-backers.js';
import { assertDeckEligible, assertPersonalityCharacters, requiresFusion } from './decks/eligibility.js?v=20261228-regional-deck';
import { powerChart } from './personality-power.js';
import { catalog } from './cards/catalog.js';
import {personalityMetadata, personalityCharacter, currentPersonalityStack} from './cards/personality-identity.js';
const catalogById = new Map(catalog.map(c => [c.id, c]));
export const ZONES = ['deck', 'hand', 'combat', 'noncombat', 'drills', 'allies', 'dragonballs', 'location', 'discard', 'removed', 'senseiDeck'];
export const PHASES = ['Draw', 'Planning', 'Power Up', 'Declare', 'Combat', 'Discard', 'Rejuvenation'];
const PUBLIC = ZONES.filter(z => !['deck', 'hand', 'senseiDeck'].includes(z));
export function check(ok, message) { if (!ok) throw new Error(message); }
export {randomInt, shuffleCards as shuffle} from './arena-shuffle.js?v=20261228-regional-deck';
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const integer = (v, fallback, max = 20) => Number.isInteger(v) && v >= 0 && v <= max ? v : fallback;
function url(v) { if (!v) return ''; if (typeof v === 'string' && /^\/assets\/cards\/(?:downloads\/)?[a-zA-Z0-9-]+\.(?:jpg|webp)(?:\?v=[a-zA-Z0-9-]+)?$/.test(v)) return v.replace(/\.jpg(?=\?|$)/, '.webp'); try { const u = new URL(v); return u.protocol === 'https:' ? u.href.slice(0, 1000) : ''; } catch { return ''; } }
export function cardImage(v, backers = gtBackers) {
  if (backers.isHiTech(v) && v.backerId) {
    try { return backers.imageURL(v,v.backerId,v.backerTokui || ''); } catch { return ''; }
  }
  const image = url(v?.image), current = catalogById.get(clean(v?.id, 160));
  const path = image.split('?')[0];
  const ownImage = current && [ `/assets/cards/${current.id}.webp`, `/assets/cards/downloads/${current.id}.webp` ].includes(path);
  // Refresh matching catalog artwork without rewriting custom images or saved decks.
  return current && (!v?.image || ownImage) ? current.image : image;
}
function card(v) { check(v && typeof v === 'object', 'Invalid card.'); const id = clean(v.id, 160); check(id, 'Every card needs an ID.'); const pur=personalityMetadata({...v,id}).pur; return { uid: crypto.randomUUID(), id, name: clean(v.name && v.name !== id ? v.name : catalogById.get(id)?.name || id), image: cardImage(v), rested: false, faceDown: false, stages: 0, pur: pur === 'X' ? 'X' : integer(pur, integer(v.pur, 1)), maxStages: powerChart(v)?.length-1 || integer(v.maxStages, 10), ...(powerChart(v)?{powerLevels:[...powerChart(v)]}:{}) }; }
function expand(items, max = 90) { check(Array.isArray(items) && items.length <= max, 'Invalid card list.'); const result = []; for (const item of items) { const qty = Number(item.qty ?? 1); check(Number.isInteger(qty) && qty > 0 && qty <= max && result.length + qty <= max, 'Invalid quantity or too many cards.'); for (let i = 0; i < qty; i++) result.push(card(item)); } return result; }
export function parseDeck(input, {backers = gtBackers} = {}) {
  check(input && Array.isArray(input.personalities), 'Supply 3–5 Main Personality cards in level order.');
  check(input.personalities.length >= 3 && input.personalities.length <= (backers.supportsSixthLevel(input)?6:5), 'Use consecutive Main Personality levels: at least three, up to five (six for GT).');
  const advancement = input.advancement ?? 'anger';
  check(['anger','discard'].includes(advancement), 'Choose anger or discard advancement.');
  assertDeckEligible(input);
  assertPersonalityCharacters(input);
  const backing = backers.validateDeck(input,{required:true});
  const ordered=currentPersonalityStack(input.personalities);
  check(ordered.every(value=>!!value)&&ordered.every((value,index)=>{const level=personalityMetadata(value).level??value.level;return level==null||level===index+1;}), 'Use consecutive Main Personality levels starting at level 1.');
  const personalities = ordered.map(value => {
    const entry = card(value);
    if (backers.isHiTech(value)) {
      const resolved = backers.resolve(value,backing,input.tokui);
      Object.assign(entry,{pur:resolved.pur,powerLevels:resolved.powerLevels,maxStages:resolved.stages.length-1,
        rules:resolved.power.rules,gtPower:resolved.power,backerId:backing.id,backerTokui:input.tokui || '',
        image:backers.imageURL(value,backing,input.tokui)});
    } else if (!entry.powerLevels) {
      // Compact saved decks omit charts. Some promos carry their printed
      // stages only in the catalog, so restore them before match setup.
      const chart = powerChart(catalogById.get(entry.id));
      if (chart) Object.assign(entry, {powerLevels:[...chart], maxStages:chart.length-1});
    }
    return entry;
  }), cards = expand(input.cards), mastery = input.mastery ? card(input.mastery) : null, sensei = input.sensei ? card(input.sensei) : null, senseiDeck = expand(input.senseiDeck || []);
  check(mastery?.id!=='baby-239-saiyan-supreme-mastery'||!personalities.some(c=>c.id==='kid-buu-122-vegeta-settled-down'),'Saiyan Supreme Mastery cannot use Kid Buu #122 Vegeta as level 2.');
  check(cards.length > 0, 'The Life Deck cannot be empty.'); check(!senseiDeck.length || sensei, 'A Sensei Deck requires a Sensei card.');
  const capacity=catalogById.get(sensei?.id)?.senseiDeckSize;
  check(!Number.isInteger(capacity)||senseiDeck.length<=capacity,'This Sensei permits at most '+capacity+' Sensei Deck cards.');
  const tokui = clean(input.tokui, 20), total = personalities.length + cards.length + (mastery ? 1 : 0) + (sensei ? 1 : 0), max = tokui.toLowerCase() === 'namekian' ? 90 : 85;
  const warnings = [];
  if (total < 50 || total > max) warnings.push(`Deck size ${total}: Score generally uses 50–${max} including starting cards; verify your format.`);
  const counts = Object.create(null); for (const c of cards) counts[c.id] = (counts[c.id] || 0) + 1;
  for (const [id,n] of Object.entries(counts)) if (n > 3) warnings.push(`${id}: ${n} copies; check Named-card and card-text exceptions.`);
  const avatarId = validPortraitId(personalities[0], input.avatarId);
  return { advancement, avatarId, alignment:deckAlignment({personalities},input.alignment), personalities, cards, mastery, sensei, senseiDeck, tokui, warnings, backer:backing?{id:backing.id,name:backing.name,image:backing.image}:null };
}
// Keep the submitted list separate from the live zones. Only MP levels have
// a meaningful order, and no card tracking IDs belong in the reference list.
function decklistCard(card) {
  if (!card) return null;
  const printed = catalogById.get(card.id);
  const entry = {id:card.id, qty:1};
  if (card.name !== printed?.name && card.name !== card.id) entry.name = card.name;
  if (card.image && !card.backerId && card.image !== printed?.image) entry.image = card.image;
  return entry;
}
function decklistPile(cards) {
  const entries = new Map();
  for (const card of cards) {
    const entry = entries.get(card.id);
    if (entry) entry.qty++;
    else entries.set(card.id, decklistCard(card));
  }
  return [...entries.values()].sort((a,b) => a.id.localeCompare(b.id));
}
function originalDecklist(deck) {
  return {
    personalities:deck.personalities.map(decklistCard), mastery:decklistCard(deck.mastery),
    sensei:decklistCard(deck.sensei), backer:decklistCard(deck.backer), tokui:deck.tokui,
    cards:decklistPile(deck.cards), senseiDeck:decklistPile(deck.senseiDeck)
  };
}
function powerUpStep(g, seat, say) {
  const p = g.players[seat], mp = p.personalities[p.level - 1];
  // Persist the mandatory step so either phase path, reconnect or replay cannot
  // apply the same turn's power-up twice. Explicit manual corrections remain.
  if (g.phase === 'Power Up') {
    check(g.turn === seat, 'Only the active player powers up during the Power-Up Step.');
    if (g.powerUpTurn === g.turnNumber) return;
    g.powerUpTurn = g.turnNumber;
  }
  p.power = null;
  const beforeMP = p.stages;
  const pur = personalityPur(g, seat, mp);
  p.stages = Math.min(mp.maxStages, Math.max(0, p.stages + (pur ?? 0) + (p.tokui ? 1 : 0)));
  const printed = catalogById.get(mp.id);
  const gohanBonus = printed?.set === 'World Games Saga' && Number(printed.number) === 167 &&
    !mp.faceDown && mp.blankTurn !== g.turnNumber &&
    p.zones.allies.some(c => !c.faceDown && personalityCharacter(c) === 'videl') ? 1 : 0;
  const gains = [], allies = [];
  for (const ally of p.zones.allies) {
    const before = ally.stages, rating = g.format === 'z' ? 1 : personalityPur(g, seat, ally);
    if (rating == null) {
      gains.push(combatCardName(ally) + ': unresolved PUR; adjust manually');
      continue;
    }
    ally.stages = Math.min(ally.maxStages, Math.max(0, before + rating + gohanBonus));
    allies.push({uid:ally.uid, gain:ally.stages-before});
    gains.push(combatCardName(ally) + ': +' + (ally.stages - before) + ' stages (' + ally.stages + '/' + ally.maxStages + ')');
  }
  if (g.phase==='Power Up') g.lastTableEffect = {type:'powerUp', version:g.version+1, owner:seat, mpUid:mp.uid, gain:p.stages-beforeMP, allies};
  say('powered up: ' + mpStatus(g, seat) + '.' +
    (gains.length ? ' Allies: ' + gains.join('; ') + '.' : '') +
    (gohanBonus ? ' Gohan, the Protector: +1 extra stage per Ally.' : '') +
    (pur == null ? (mp.pur === 'X' ? ' Both MPs have printed PUR X. Adjust the MP stages manually.' : ' Main Personality PUR is unresolved; adjust manually.') : ''));
}
function combatSkipReason(g) {
  if (g.fieldPlayedTurn === g.turnNumber) return 'A Battleground or Location was played this turn.';
  if (g.players[g.turn]?.cardEffects?.longJourneyTurns > 0) return 'Long Journey prevents entering Combat this turn.';
  return '';
}
function declareCombat(g, combat) {
  const reason=combatSkipReason(g), forced=g.forcedDeclarationTurn===g.turnNumber;
  check(!forced || combat,'You’re Invited requires a Combat declaration.');
  check(!combat || !reason || forced,reason);
  g.combatDeclared=combat;
  g.phase=combat && !reason?'Combat':'Discard';
  if(combat && reason)log(g,'Combat was declared for You’re Invited, then skipped. '+reason);
}
function normalRejuvenation(g) {
  if (g.rejuvenated || g.combatDeclared) return;
  g.rejuvenated = true;
  if (!g.players[g.turn].zones.discard.length) return;
  recoverTopDiscard(g,g.turn);
  if (gtRules(g.format) && g.status === 'playing') recoverTopDiscard(g,1-g.turn);
}
function recoverTopDiscard(g,owner) {
  const p = g.players[owner], c = p.zones.discard.at(-1);
  if (!c) return;
  const job = {owner, source:{name:'Rejuvenation', zone:'discard'}};
  moveForPower(g, job, owner, 'discard', 'deck', c, {bottom:true});
  afterRejuvenation(g, owner, c);
  note(g, job, 'Rejuvenated the top discard to the bottom of the Life Deck.');
}
function nextTurn(g) {
  g.turn = 1-g.turn; g.turnNumber++; g.phase = 'Draw';
  g.combatDeclared = false; g.rejuvenated = false;
  delete g.autoTurn;
  log(g, `Turn ${g.turnNumber} · ${g.players[g.turn].name} · Draw Step.`);
  cardPhaseTriggers(g, 'Rejuvenation'); drainPowers(g);
}
function continueTurn(g) {
  // A saved continuation makes target choices, reconnects and Undo atomic.
  while (g.autoTurn && !g.pendingPower && g.status === 'playing') {
    const flow = g.autoTurn;
    if (flow.step === 'discard') {
      flow.step = 'rejuvenation';
      for (const owner of [g.turn,1-g.turn]) {
        const p=g.players[owner], count=Math.max(0,p.zones.hand.length-cardHandLimit(g,owner));
        if (count) enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner,source:{name:'Discard Step',zone:'hand'},ops:[{op:'move',target:'self',from:'hand',to:'discard',choose:true,amount:count}],context:{}});
      }
      drainPowers(g);
    } else if (flow.step === 'rejuvenation') {
      flow.step = 'recover';
      const previous=g.phase; g.phase='Rejuvenation';
      phasePowerTriggers(g,previous); cardPhaseTriggers(g,previous); drainPowers(g);
    } else if (flow.step === 'recover') {
      flow.step = 'optional';
      if (g.format && !g.combatDeclared && !g.rejuvenated && g.players[g.turn].zones.discard.length) {
        choose(g,{key:'shared-rejuvenation',owner:g.turn,source:{name:'Rejuvenation',zone:'rule'}},'recover',
          'Return your top discard to the bottom of your Life Deck?' + (gtRules(g.format) ? ' Your opponent must do the same if able.' : ''),
          [{value:'yes',label:'Rejuvenate'},{value:'no',label:'Skip'}]);
      } else {
        normalRejuvenation(g);
        drainPowers(g);
      }
    } else if (flow.step === 'optional') {
      flow.step = 'end';
      for (const owner of [g.turn,1-g.turn]) for (const zone of ['mastery','sensei']) {
        const p=g.players[owner];
        for(const action of powerPlan(g,owner,zone)?.actions || []) if(action.when==='rejuvenation'&&!action.reason)
          enqueuePower(g,{key:action.key,owner,source:{...p[zone],zone},limit:action.limit,confirm:true,optional:true,prompt:'Use '+p[zone].name+' during Rejuvenation?'});
      }
      drainPowers(g);
    } else if (flow.step === 'end') {
      flow.step = 'next'; endTurnPowers(g); cardEndTurnPowers(g); drainPowers(g);
    } else nextTurn(g);
  }
}
export function newGame(format) {
  if (format !== undefined) check(typeof format==='string' && Object.hasOwn(formats,format),'Choose a valid Arena format.');
  return { ...(format ? {format} : {}), matchId: crypto.randomUUID(), ruleset: 'score-dbz-v1', players: [], status: 'waiting', turn: 0, turnNumber: 1, phase: 'Draw', combatDeclared: false, log: [], chat: [], updated: Date.now(), version: 0 }; }
function chatHistory(g) {
  // Older saved rooms kept messages only in the battle log.
  return g.chat ?? g.log.filter(entry => g.players.some(p => entry.text.startsWith(p.name + ' : '))).slice(-50);
}
export function log(g, text, chatSeat) {
  const entry = {text, at:Date.now()};
  if (chatSeat !== undefined) {
    entry.chatSeat = chatSeat;
    g.chat = [...chatHistory(g), entry].slice(-50);
  }
  g.log.push(entry);
  g.log = g.log.slice(-80);
}
export function addPlayer(g, token, name, avatarUrl) { check(g.players.length < 2 && g.status === 'waiting', 'This room is full.'); g.players.push({ token, avatarUrl: arenaAvatar(avatarUrl), name: clean(name, 24) || `Player ${g.players.length + 1}`, zones: Object.fromEntries(ZONES.map(z => [z, []])), personalities: [], level: 1, anger: 0, stages: 5, mastery: null, sensei: null, tokui: '', loaded: false, ready: false, warnings: [] }); log(g, `${g.players.at(-1).name} joined the table.`); return g.players.length - 1; }
function mpStatus(g,seat) {
 const p=g.players[seat], power=mainPowerRating(g,seat);
 return `MP level ${p.level}, ${p.stages} stage${p.stages===1?'':'s'} above 0, power ${power==null?'not set':power.toLocaleString('en-US')}`;
}
function validPosition(q) { return q && Number.isFinite(q.x) && Number.isFinite(q.y) && q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1; }
function draw(p, n) { check(p.zones.deck.length >= n, 'Not enough Life Deck cards. Resolve survival victory or card effects manually.'); p.zones.hand.push(...p.zones.deck.splice(0, n)); }
function moveCard(p, a, say, verb = null, g = null) {
  if(a.position !== undefined) check(PUBLIC.includes(a.to) && validPosition(a.position), 'Invalid table position.'); check(ZONES.includes(a.from) && ZONES.includes(a.to) && a.from !== a.to, 'Choose a different area.'); const source = p.zones[a.from], index = a.from === 'deck' ? (p.searching && a.uid ? source.findIndex(c => c.uid === a.uid) : 0) : source.findIndex(c => c.uid === a.uid); check(index >= 0 && index < source.length, 'Card no longer in that area.');
  if(g && ['discard','removed'].includes(a.to)) {
    const seat=g.players.indexOf(p), c=source[index];
    check(a.from!=='drills'||!protectedDrills(g,seat,c,a.to),'Your Drills are protected from discard or banishment.');
    if(a.to==='discard')a={...a,to:discardDestination(g,seat,c),bottom:true};
  }
  if(g && a.to === 'location') replaceField(g,g.players.indexOf(p),source[index]);
  const [c] = source.splice(index, 1);
  if (g && c.borrowedFrom!=null && ['hand','deck','senseiDeck','discard','removed'].includes(a.to)) {
    p=g.players[c.borrowedFrom];
    delete c.borrowedFrom;
  }
  if(a.from === 'drills') delete c.namedCard;
  if(a.from === 'dragonballs') { delete c.ballBlanked; delete c.ballPowerActive; }
  const named = PUBLIC.includes(a.to) || (PUBLIC.includes(a.from) && !c.faceDown); c.rested = false; c.faceDown = false; delete c.position; if(a.position) c.position={x:a.position.x,y:a.position.y}; if (['deck','hand','senseiDeck'].includes(a.to)) c.uid = crypto.randomUUID(); if (a.to === 'deck' && !a.bottom) p.zones.deck.unshift(c); else p.zones[a.to].push(c); const areas = {deck:'Life Deck',hand:'hand',combat:'combat',noncombat:'Setups',drills:'Drills',allies:'Allies',dragonballs:'Dragon Balls',location:'Battleground / Location',discard:'discard pile',removed:'banished pile',senseiDeck:'Sensei Deck'}; const played = verb || a.from === 'hand' && PUBLIC.includes(a.to) && !['discard','removed'].includes(a.to); say?.(played ? `${verb || 'played'} ${c.name} from ${areas[a.from]} to ${areas[a.to]}.` : `moved ${named ? c.name : 'a card'} from ${areas[a.from]} to ${areas[a.to]}${a.to === 'deck' ? a.bottom ? ' (bottom)' : ' (top)' : ''}.`);
}
function masteryPower(g,seat) { return powerPlan(g,seat,'mastery'); }

// A declaration and a reply are each one authoritative game action. Hidden
// choices are never added to room state or the attacker's view.
function useCombatCard(g, seat, card, from, cue) {
  const plan = cardPlayPlan(card);
  // Also restore the printed name for older ID-only deck imports.
  card.name = combatCardName(card);
  const to = from === 'hand' ? 'combat' : from;
  if (from !== to) moveCard(g.players[seat], {from, to, uid:card.uid}, null, null, g);
  else card.lastCombatUse = g.version + 1;
  g.lastPlay = {version:g.version+1, owner:seat, uid:card.uid, from, to, cue};
  g.effectSource={uid:card.uid,id:card.id,name:card.name,owner:seat,version:g.version+1};
  return to;
}

// Trunks' Energy Sphere interrupts an Event before *any* costs/effects, including
// those of Event attacks and blocks. Do not serialize a client action for replay.
function interruptEvent(g, owner, card, from, mode) {
  if (from !== 'hand' || catalogById.get(card.id)?.type !== 'Event' || card.id === 'majin-buu-134-losing-battle') return false;
  const attack = mode === 'attack' && attackPower(card,from);
  const costReason=cardCostReason(g,owner,card,from,attack);
  check(!costReason,costReason);
  if (!sphereChoice(g,owner,card,{owner,uid:card.uid,mode,negated:false})) return false;
  log(g,g.players[owner].name+' declared '+(compileCard(card).masked?'a Masked Event':combatCardName(card))+'.');
  return true;
}

function answerSphere(g,seat,action) {
  const {answers,declaration,sphereUid,breakoutUid,source} = takePowerChoice(g,seat,action);
  if (answers.negate[0] !== 'no') {
    const uid=answers.negate[0]==='yes'?sphereUid:breakoutUid;
    const reaction=g.players[seat].zones.hand.find(c=>c.uid===uid);
    check(reaction,'That response is no longer in hand.');
    validateCardUse(g,seat,reaction,'hand',{defense:true});
    markCardUse(g,seat,reaction,'hand');
    useCombatCard(g,seat,reaction,'hand');
    log(g,g.players[seat].name+' used '+combatCardName(reaction)+' against '+combatCardName(source)+'.');
    // The response is itself an Event. Delay its destination and recovery
    // until we know whether the opponent has negated it.
    (declaration.replies||=[]).push({seat,uid});
    declaration.negated = !declaration.negated;
    if (sphereChoice(g,seat,reaction,declaration)) return;
  }
  const replies=declaration.replies||[];
  let counter='Trunks’ Energy Sphere';
  for(let i=replies.length-1;i>=0;i--) {
    const {seat:player,uid}=replies[i], c=g.players[player].zones.combat.find(c=>c.uid===uid);
    check(c,'The Event response moved.');
    const resolves=(replies.length-1-i)%2===0;
    const recover=resolves && c.id==='shadow-dragon-205-orange-breakout';
    const to=recover?'removed':'discard';
    moveCard(g.players[player],{from:'combat',to,uid},null,null,g);
    if(g.lastPlay?.uid===uid)g.lastPlay.to=to;
    if(!i)counter=combatCardName(c);
    if(recover)enqueuePower(g,{kind:'cardEffect',owner:player,source:{...c,zone:'combat'},
      ops:[{op:'recoverPermanent'}],trigger:'onPlay'});
  }
  const {owner,uid,mode,negated,resume} = declaration;
  const player = g.players[owner], card = player.zones.hand.find(c=>c.uid===uid);
  check(card,'The announced Event is no longer in hand.');
  const say = text => log(g, player.name+' '+text);
  if (negated) {
    moveCard(player,{from:'hand',to:'discard',uid},null,null,g);
    say('had '+combatCardName(card)+' negated by '+counter+'.');
    if (resume) {
      resume.done.pure=true;
      drainPowers(g,resume);
    } else if (mode === 'defense') {
      const attack=g.pendingAttack;
      applyAttackDamage(g,owner,attack,{outcome:'effect',negated:true},'took the hit from '+attack.name+'.',say);
    } else {
      g.combatStarted=true;
      g.combatPasses=0;
      advanceAttackPhase(g,owner);
    }
    return;
  }
  if (resume) drainPowers(g,resume);
  else if (mode === 'defense') answerAttack(g,owner,{choice:'card',from:'hand',uid,attackVersion:g.pendingAttack.version},say,true);
  else if (mode === 'attack') declareAttack(g,owner,{},'hand',card,attackPower(card,'hand'),say,true);
  else playCombatEffect(g,owner,card,say,true);
}

function playCombatEffect(g,seat,card,say,resuming=false) {
  validateCardUse(g,seat,card,'hand');
  validateTablePlay(g,seat,card,'combat');
  validateCardPlacement(g,seat,card);
  tableAttackRestrictions(g,seat,card);
  if (!resuming && interruptEvent(g,seat,card,'hand','effect')) return;
  markCardUse(g,seat,card,'hand');
  useCombatCard(g,seat,card,'hand');
  say('played '+card.name+' from hand to combat.');
  g.combatStarted=true;
  g.combatPasses=0;
  queueCardEffects(g,seat,card,'hand','immediate',{cleanup:true,consume:true});
}

// An effect grants one immediate play, including its normal costs, response
// window and secondary effects. The instruction is created by the reducer.
function playFromEffect(g) {
  const {owner,controller,from,uid}=g.effectPlay;
  delete g.effectPlay;
  const pool=g.players[controller].zones[from], index=pool.findIndex(c=>c.uid===uid);
  check(index>=0,'The selected card is no longer available.');
  const [card]=pool.splice(index,1);
  if(owner!==controller)card.borrowedFrom=controller;
  const p=g.players[owner], say=text=>log(g,p.name+' '+text);
  p.zones.hand.push(card);
  const attack=attackPower(card,'hand');
  if (attack) return declareAttack(g,owner,{},'hand',card,attack,say);
  const zone=cardPlayPlan(card).to;
  if (!['drills','noncombat','dragonballs','location'].includes(zone))
    return playCombatEffect(g,owner,card,say);
  validateCardPlacement(g,owner,card);
  validateTablePlay(g,owner,card,zone);
  moveCard(p,{from:'hand',to:zone,uid},say,'played',g);
  g.lastPlay={version:g.version+1,owner,uid,from:'hand',to:zone};
  if (zone==='dragonballs') dragonBallPlayed(g,owner,card);
  if (zone==='drills'||zone==='noncombat') queuePassiveTriggers(g,owner,'onPlay',{playedCard:card});
  if (zone==='noncombat') {
    const power=attackPower(card,zone);
    if(power)return declareAttack(g,owner,{previousUse:card.lastCombatUse||0},zone,card,power,say);
    return activateCardPower(g,owner,{from:zone,uid,key:'card',previousUse:card.lastPowerVersion||0});
  }
  advanceAttackPhase(g,owner);
}

function declareAttack(g, seat, action, from, card, power, say, skipReaction=false) {
  if (from !== 'hand') check((action.previousUse ?? 0) === (card.lastCombatUse || 0), 'This use of the card was already processed.');
  validateCardUse(g,seat,card,from,{attackType:power.type});
  tableAttackRestrictions(g,seat,card);
  if (!skipReaction && interruptEvent(g,seat,card,from,'attack')) return;
  markCardUse(g,seat,card,from);
  const zone = useCombatCard(g, seat, card, from, {kind:'attack', label:power.label, detail:power.damage});
  g.pendingAttack = {effectId:crypto.randomUUID(),version:g.version+1, owner:seat, uid:card.uid, cardId:card.id, zone, from, name:card.name, ...power};
  if (compileCard(card).masked && from==='hand') {
    // Masked attacks reveal their identity and resolve their secondary
    // effects only after the defender commits to a response.
    g.pendingAttack.masked=true;
    g.combatStarted=true;
    g.combatPasses=0;
    say('declared a Masked '+power.type+' attack.');
    queueWestKaiDefense(g,seat,card,from);
    drainPowers(g);
    return;
  }
  say(`used ${card.name} for a ${power.label.toLowerCase()}. ${g.players[1-seat].name} may respond.`);
  prepareAttackPowers(g,seat,g.pendingAttack,card);
  queueCardEffects(g,seat,card,from,'immediate',{attack:true});queuePassiveTriggers(g,seat,'onAttack',g.pendingAttack);drainPowers(g);
}

// The hand card is only a cost. The attack has its own identity, no style,
// printed powers or stage cost, and uses the personality controlling Combat.
function handAttack(g, seat) {
  const p = g.players[seat];
  if (!p || g.status !== 'playing' || g.phase !== 'Combat' || g.autoTurn || g.defenderDraw !== undefined ||
      g.pendingAttack || g.pendingPower || (g.combatActor ?? g.turn) !== seat || p.finalPhysicalUsed || !p.zones.hand.length) return null;
  const final = p.cardEffects?.berserkCombat !== (g.combatId ?? g.turnNumber);
  const cardId = final ? 'final-physical-attack' : 'berserk-physical-attack';
  const name = final ? 'Final Physical Attack' : 'Physical Attack';
  return {owner:seat, from:'rule', zone:'rule', cardId, name, uid:cardId, type:'physical', label:'Physical attack',
    damage:'AT stages', focused:false, unstoppable:false, restricted:false, final};
}

function handAttackOption(g, seat) {
  const attack = handAttack(g, seat);
  if (!attack) return null;
  try {
    validateCardUse(g,seat,{id:attack.cardId},'rule',{attackType:'physical',preview:true});
  } catch { return null; }
  const stop = passiveDefense(g,attack,damageTraits(g,attack))?.stops;
  const damage = attackDamage(g,attack,stop ? {outcome:'blocked'} : null);
  const preview = stop ? 'Stopped by an existing effect' : damage.reason ? 'Damage · AT stages' : 'If unblocked · ' + damageLabel(damage);
  return {label:attack.name, final:attack.final, preview, stages:damage.stages ?? null, life:damage.life ?? null};
}

function declareHandAttack(g, seat, action, say) {
  check(action.expectedVersion === g.version, 'The table changed. Choose a card again.');
  const attack = handAttack(g,seat), p = g.players[seat];
  check(attack && attack.final === (action.type === 'finalPhysicalAttack'), 'That attack is unavailable during this Attack Phase.');
  const card = p.zones.hand.find(c => c.uid === action.uid);
  check(card, 'Choose a card in your hand to discard.');
  const source = {id:attack.cardId, uid:crypto.randomUUID(), name:attack.name};
  validateCardUse(g,seat,source,'rule',{attackType:'physical'});
  tableAttackRestrictions(g,seat,source);
  moveCard(p,{from:'hand',uid:card.uid,to:'discard'},null,null,g);
  if (attack.final) p.finalPhysicalUsed = true;
  say('discarded a card for ' + (attack.final ? 'a Final Physical Attack. They must pass and cannot actively defend for the rest of Combat.' : 'a physical attack using Goku’s Berserk.'));
  startRuleAttack(g,seat,source,attack);
}

function startRuleAttack(g,seat,source,attack) {
  g.combatActor ??= seat;
  delete g.effectSource;
  g.pendingAttack = {...attack, uid:source.uid, version:g.version+1, effectId:crypto.randomUUID()};
  g.lastPlay = {version:g.version+1, owner:seat, uid:source.uid, from:'rule', to:'rule',
    cue:{kind:'attack',label:attack.name,detail:attack.damage}};
  prepareAttackPowers(g,seat,g.pendingAttack,source);
  queueWestKaiDefense(g,seat,source,'rule');
  queuePassiveTriggers(g,seat,'onAttack',g.pendingAttack);
  drainPowers(g);
}

// Orange Vegeta's Assault leaves a floating permission, not a reusable copy
// of the original card. Paying a Drill gives a fresh, defendable attack.
const assault = catalogById.get('kid-buu-065-orange-vegeta-s-assault');
function assaultDrills(g,seat) {
  const p=g.players[seat];
  if (!p || p.cardEffects?.assaultCombat !== (g.combatId ?? g.turnNumber) ||
      g.status!=='playing' || g.phase!=='Combat' || (g.combatActor ?? g.turn)!==seat ||
      p.finalPhysicalUsed || g.pendingPower || g.pendingAttack || g.autoTurn ||
      g.defenderDraw!==undefined || protectedDrills(g,seat)) return [];
  try { validateCardUse(g,seat,{id:'assault-attack'},'rule',{attackType:'physical',preview:true}); }
  catch { return []; }
  return p.zones.drills.filter(c => catalogById.get(c.id)?.type==='Drill'&&!protectedDrills(g,seat,c));
}

function chooseAssault(g,seat,action) {
  check(action.expectedVersion===g.version,'The table changed. Choose an attack again.');
  const cards=assaultDrills(g,seat);
  check(cards.length,'Orange Vegeta’s Assault needs an eligible Drill during your Attack Phase.');
  choose(g,{key:'assault',owner:seat,source:{id:assault.id,name:assault.name,zone:'rule'}},'drill',
    'Discard one of your Drills to perform a physical attack for AT +3 stages, or select none to cancel.',
    cardOptions(cards),{min:0});
}

function finishAssault(g,seat,action,say) {
  const {answers}=takePowerChoice(g,seat,action);
  if (!answers.drill.length) return;
  const drill=assaultDrills(g,seat).find(c=>c.uid===answers.drill[0]);
  check(drill,'That Drill is no longer available.');
  const source={id:'assault-attack',uid:crypto.randomUUID(),name:assault.name};
  validateCardUse(g,seat,source,'rule',{attackType:'physical'});
  tableAttackRestrictions(g,seat,source);
  moveCard(g.players[seat],{from:'drills',to:'discard',uid:drill.uid},null,null,g);
  say('discarded '+combatCardName(drill)+' for a physical attack using '+source.name+' (AT +3 stages).');
  startRuleAttack(g,seat,source,{owner:seat,from:'rule',zone:'rule',cardId:source.id,
    name:source.name,type:'physical',label:'Physical attack',damage:'AT +3 stages',focused:false,unstoppable:false,restricted:false});
}

function passAttack(g, seat) {
  check(g.phase==='Combat' && !g.pendingAttack && (g.combatActor??g.turn)===seat, 'Pass during your Attack Phase.');
  g.combatPasses = (g.combatPasses || 0) + 1;
  const p = g.players[seat];
  const forced=p.cardEffects?.forcedPasses;
  if(forced) p.cardEffects.forcedPasses--;
  log(g, p.name + (forced ? ' automatically passed because of Dazed.' : p.finalPhysicalUsed ? ' automatically passed after their Final Physical Attack.' : ' passed their Attack Phase.'));
  if (g.combatPasses >= 2) {
    g.phase = 'Discard';
    delete g.combatActor;
  } else advanceAttackPhase(g,seat);
}

function finishDamage(g, seat, attack, say) {
  const r = attack.resolution;
  const detail = `${damageLabel({stages:r.stages,life:r.dealt})} applied${r.prevented ? ` · Endurance prevented ${r.prevented}` : ''}`;
  g.lastDamage = {version:g.version+1,owner:seat,targetUid:r.targetUid,blocked:r.blocked,name:attack.name,stages:r.stages,life:r.dealt,prevented:r.prevented,notes:r.notes};
  say(`${r.response} ${detail}.${r.notes.length ? ' ' + r.notes.join('; ') + '.' : ''}`);
  if (g.status === 'finished') log(g, `${g.players[attack.owner].name} wins by survival.`);
  delete g.pendingAttack;
  afterAttackPowers(g,attack,!!r.blocked);
}
function continueDamage(g, seat, attack, say) {
  const p=g.players[seat], r=attack.resolution;
  while (r.remaining > 0) {
    const card=p.zones.deck[0];
    if (!card || p.zones.deck.every(isDragonBall)) { g.status='finished';g.winner=attack.owner;break; }
    if (isDragonBall(card)) {
      p.zones.deck.shift();
      const duplicate=g.players.some(player=>player.zones.dragonballs.some(ball=>sameDragonBall(ball,card)));
      if (duplicate) p.zones.removed.push(card);
      else { card.uid=crypto.randomUUID();p.zones.deck.push(card); }
      say(`revealed ${combatCardName(card)} during damage; ${duplicate?'banished the duplicate':'returned it to the bottom of the Life Deck'}. It does not count as damage.`);
      continue;
    }
    // Reveal one card at a time. Only this public card is exposed while the
    // owner decides whether to banish it for Endurance; later cards stay hidden.
    const allowed=!r.noEndurance && r.dealt>=(attack.enduranceDelay||0) &&
      (r.enduranceUses||0)<(attack.enduranceLimit??Infinity);
    const endurance=allowed ? enduranceValue(card,p,g,seat) : 0;
    const tien=allowed && card.id==='fusion-024-tien-s-surprise-technique' &&
      personalityCharacter(p.personalities[p.level-1])==='tien' && canUseEndurance(p,g,seat);
    const destination=r.banish?'removed':discardDestination(g,seat,card);
    p.zones.deck.shift();p.zones[destination].push(card);r.remaining--;r.dealt++;
    if(r.banish)recordBanishedDamage(g,attack,1);
    if ((endurance || tien) && r.remaining > 0) {
      const preventAll=p.cardEffects?.preventRemaining===(g.combatId??g.turnNumber);
      attack.endurance={uid:card.uid,id:card.id,name:combatCardName(card),value:endurance,zone:destination,
        retain:destination!=='removed'&&retainsEnduranceCard(g,seat,attack,card),
        ...(tien?{tien:true}:{}),...(preventAll?{preventAll:true}:{})};
      attack.version=g.version+1;
      return;
    }
  }
  if (r.dealt > 0 && !p.zones.deck.length) {g.status='finished';g.winner=attack.owner;}
  finishDamage(g,seat,attack,say);
}
function answerAttack(g, seat, action, say, resuming=false) {
  const attack = g.pendingAttack;
  check(attack && seat === 1-attack.owner, 'Only the defending player can answer the current attack.');
  check(action.attackVersion === attack.version, 'This attack is no longer awaiting that response.');
  if (attack.resolution) {
    check(attack.endurance && ['endurance','skipEndurance'].includes(action.choice), 'Choose whether to use the revealed Endurance.');
    const e=attack.endurance, source=g.players[seat].zones[e.zone || 'discard'], index=source.findIndex(c=>c.uid===e.uid);
    check(index>=0,'The revealed Endurance card is no longer in your discard pile.');
    if (action.choice==='endurance') {
      const player=g.players[seat];
      if (e.tien) {
        if(e.zone!=='removed')moveCard(player,{from:e.zone,to:'hand',uid:e.uid},null,null,g);
        const opponent=g.players[attack.owner],job={owner:seat,source:{...e,zone:'hand'}};
        let count=0;
        while(count<2 && opponent.zones.deck.length && moveForPower(g,job,attack.owner,'deck','discard',opponent.zones.deck[0]))count++;
        say('used Tien’s Surprise Technique to discard '+count+' opposing Life Deck cards.');
      } else if (e.zone !== 'removed' && !e.retain) {
        const [card]=source.splice(index,1);player.zones.removed.push(card);
      }
      attack.resolution.enduranceUses=(attack.resolution.enduranceUses||0)+1;
      const saved=e.preventAll ? attack.resolution.remaining : Math.min(e.value,attack.resolution.remaining);
      if(e.preventAll)delete player.cardEffects.preventRemaining;
      attack.resolution.remaining-=saved;attack.resolution.prevented+=saved;
      say(`used ${e.name}'s Endurance to prevent ${saved} life card${saved===1?'':'s'} of damage.`);
    }
    delete attack.endurance;
    continueDamage(g,seat,attack,say);
    return;
  }
  let defense, card, response;
  const locked = g.players[seat].finalPhysicalUsed;
  if (locked && !g.powerDefense?.westKai) check(action.choice === 'take' || action.choice === 'manual', 'You cannot actively defend after a Final Physical Attack.');
  if (action.choice === 'manual') {
    if (locked) {
      const plan = passiveDefense(g,attack,damageTraits(g,attack));
      check(!plan?.stops && attackDamage(g,attack).reason, 'You cannot actively defend after a Final Physical Attack.');
      if (plan) say(consumePassiveDefense(g,attack,plan));
    }
    say(`chose to resolve the defense and damage against ${attack.name} on the table.`);
    g.lastTableEffect={type:'attackResponse',version:g.version+1,owner:seat,choice:'manual',name:attack.name};
    delete g.pendingAttack;
    if (attack.from==='rule' || locked) advanceAttackPhase(g,attack.owner);
    return;
  }
  if(action.choice==='power') { defense=g.powerDefense; check(defense?.owner===seat && defense.attackVersion===attack.version,'This defensive power has already resolved.'); response=(defense.outcome==='blocked'?'blocked ':'used '+defense.label+' against ')+attack.name+'.'; delete g.powerDefense; }
  else if (action.choice === 'take') response=`took the hit from ${attack.name}.`;
  else {
    check(action.choice === 'card', 'Choose a defense or take the hit.');
    card = combatCardsIn(g.players[seat], action.from).find(c => c.uid === action.uid);
    defense = combatDefense(g,seat,card,action.from);
    if (attack.masked) {
      const offered=combatDefense({...g,pendingAttack:maskedView(attack)},seat,card,action.from);
      check(offered,'That card cannot respond to a Masked attack.');
      if (!defense) defense={outcome:'effect',label:'Focused attack'};
    }
    check(defense, 'That card cannot respond to this attack.');
    check(defense.outcome !== 'manual', 'Resolve this defense’s printed conditions on the table.');
    response=defense.outcome==='blocked' ? `blocked ${attack.name} with ${combatCardName(card)}.`
      : defense.outcome==='effect' ? `used ${combatCardName(card)} for its secondary effects. ${attack.name} still hits.`
      : `reduced ${attack.name} with ${combatCardName(card)}.`;
  }
  if (card) {
    validateCardUse(g,seat,card,action.from,{defense:true});
    if (!resuming && interruptEvent(g,seat,card,action.from,'defense')) return;
    markCardUse(g,seat,card,action.from);
    const stopped=defense.outcome==='blocked';
    useCombatCard(g,seat,card,action.from,{kind:stopped?'block':'defense',label:defense.label,detail:stopped?`Stopped ${attack.name}`:`Against ${attack.name}`});
  } else if(action.choice!=='power') g.lastTableEffect={type:'attackResponse',version:g.version+1,owner:seat,choice:action.choice,name:attack.name};
  if (card) {
    g.cardResponse={seat,defense,response,uid:card.uid,from:action.from};
    queueCardEffects(g,seat,card,action.from,'immediate',{cleanup:true,defense:true});
    drainPowers(g);
    if (g.pendingPower) return;
    delete g.cardResponse;
    afterDefensePowers(g,seat,card,defense.outcome==='blocked');
  }
  applyAttackDamage(g,seat,attack,defense,response,say);
}
function applyAttackDamage(g,seat,attack,defense,response,say,shieldUid){
  if(attack.masked) {
    delete attack.masked;
    const owner=attack.owner,card=g.players[owner].zones.combat.find(c=>c.uid===attack.uid);
    check(card,'The Masked attack is no longer in play.');
    log(g,g.players[owner].name+' revealed '+card.name+'.');
    g.lastPlay={version:g.version+1,owner,uid:card.uid,from:'combat',to:'combat',cue:{kind:'attack',label:attack.label,detail:attack.damage}};
    prepareAttackPowers(g,owner,attack,card);
    queueCardEffects(g,owner,card,attack.from,'immediate',{attack:true,revealed:true});
    queuePassiveTriggers(g,owner,'onAttack',attack);
    drainPowers(g);
    if (g.pendingPower) {
      g.maskedResolution={seat,defense,response};
      return;
    }
  }
  const plan = defense?.outcome !== 'blocked' && passiveDefense(g,attack,damageTraits(g,attack));
  if (plan) {
    if (plan.stops && plan.options.length > 1 && !shieldUid) {
      const job = {key:'defense-shield',owner:seat,source:{name:'Defense Shield',zone:'rule'},context:{defense,response}};
      choose(g,job,'shield','Choose which Defense Shield stops the attack.',
        plan.options.map(o => ({value:o.uid,label:o.name})));
      return;
    }
    const message = consumePassiveDefense(g,attack,plan,shieldUid);
    if (plan.stops) {
      defense = {outcome:'blocked'};
      response = message;
    } else response += ' ' + message;
  }
  const damage=attackDamage(g,attack,defense);
  if(damage.reason&&(defense?.westKai||defense?.negated)){
    const job={key:'manual-hit-damage',owner:seat,source:{name:attack.name,zone:attack.from}};
    choose(g,job,'damage','The attack hits. Resolve its damage on the table. '+damage.reason,[{value:'done',label:'Damage resolved'}]);
    g.pendingPower.manual=true;
    return;
  }
  check(!damage.reason,damage.reason||'Damage could not be calculated.');
  if (damage.stages) {const target=controlledPersonality(g,seat);if(target===g.players[seat].personalities[g.players[seat].level-1]){g.players[seat].stages-=damage.stages;g.players[seat].power=null;}else target.stages-=damage.stages;}
  attack.resolution={targetUid:controlledPersonality(g,seat)?.uid,blocked:!!damage.blocked,stages:damage.stages,remaining:damage.life,dealt:0,prevented:0,notes:damage.notes,response,...damageTraits(g,attack)};
  continueDamage(g,seat,attack,say);
}

function beginMatch(g) {
  g.turn=g.firstPlayer.winner;g.status='playing';
  if(g.format)log(g,formats[g.format].name+' rules.');
  const reason=g.firstPlayer.method==='double-power'?'Double Power: weaker MP at maximum stages; stronger MP two stages above zero.':g.firstPlayer.method==='hero'?'Hero goes first.':g.firstPlayer.method==='coin'?`Coin flip: Heads for ${g.players[0].name}, Tails for ${g.players[1].name}. ${g.firstPlayer.face==='heads'?'Heads':'Tails'} wins.`:'First-player choice resolved.';
  log(g,`${reason} ${g.players[g.turn].name} takes the first turn. ${gtRules(g.format)?'Reorder the top six, then draw three.':'Draw three cards in the Draw Step.'}`);
  beginGamePowers(g);
}

function flipFirstPlayer(g) {
  // This runs in the authoritative room reducer (or the solo practice reducer).
  // Clients cannot supply a face, winner or seed, and Ready cannot be repeated.
  const winner=randomInt(2), {ratings,stages}=g.firstPlayer;
  g.firstPlayer={method:'coin',winner,ratings,stages,face:winner===0?'heads':'tails',flipId:crypto.randomUUID()};
  beginMatch(g);
}

// Only the chooser sees these Life Deck cards. A choice is bound to the
// exact top cards and is reissued with a fresh ID after Undo.
function orderDraw(g, owner, defender) {
  const cards=g.players[owner].zones.deck.slice(0,6);
  if (!cards.length) return;
  const job={key:'draw-order',owner,defender,source:{name:defender?'Defender Draw':'Draw Step',zone:'deck'}};
  choose(g,job,'order','Arrange the top cards of your Life Deck. Draw the first '+Math.min(3,cards.length)+'.',
    cardOptions(cards),{min:cards.length,max:cards.length,ordered:true});
}
function dealStep(g, owner, defender, count=3) {
  const player=g.players[owner];
  count=Math.min(count,player.zones.deck.length);
  if (count) {
    draw(player,count);
    g.lastTableEffect={type:'draw',version:g.version+1,owner,count};
    log(g,player.name+' drew '+count+' card'+(count===1?'':'s')+(defender?' as the defender.':'.'));
  }
  if (defender) afterDefenderDraw(g,owner);
  else {
    g.drawStepTurn=g.turnNumber;
    g.drawStepCount=3;
    g.phase='Planning';
    phasePowerTriggers(g,'Draw');
  }
}
function finishOrder(g, seat, action) {
  const {answers,defender}=takePowerChoice(g,seat,action);
  const deck=g.players[seat].zones.deck;
  const top=new Map(deck.slice(0,6).map(card=>[card.uid,card]));
  check(answers.order.length===top.size && answers.order.every(uid=>top.has(uid)), 'The top of your Life Deck changed.');
  deck.splice(0,top.size,...answers.order.map(uid=>top.get(uid)));
  dealStep(g,seat,defender);
}

function applyAction(g, seat, a) {
  const previousPhase=g.phase, previousLevels=g.players.map(p=>p.level);
  check(a && typeof a === 'object' && !Array.isArray(a), 'Invalid action.'); const p = g.players[seat]; check(p, 'Not a player.'); const say = text => log(g, `${p.name} ${text}`);
  if (a.type === 'chat') { const text = clean(a.text, 300); check(text, 'Enter a message.'); log(g, `${p.name} : ${text}`, seat); }
  else if (a.type === 'load') {
    check(g.status === 'waiting', 'Decks lock when setup begins.');
    const d = parseDeck(a.deck);
    validateFormat(d,g.format);
    g.decklists ??= {};
    g.decklists[seat] = originalDecklist(d);
    Object.assign(p, { avatarId:d.avatarId, personalities: d.personalities, mastery: d.mastery, sensei: d.sensei, backer: d.backer, tokui: d.tokui, advancement: d.advancement, warnings: d.warnings, alignment:d.alignment, loaded: true });
    p.zones.deck = d.cards;
    for(const c of p.zones.deck)if(catalogById.get(c.id)?.type==='Dragon Ball')c.originalOwner=seat;
    p.zones.senseiDeck = d.senseiDeck;
    say(`loaded ${d.cards.length} Life Deck cards and ${d.personalities.length} MP levels.`);
  }
  else if (a.type === 'start') {
    check(seat===0 && g.status==='waiting' && g.players.length===2 && g.players.every(x=>x.loaded),'Both players must load a deck; the host starts setup.');
    for(const x of g.players)prepareStartingPersonality(x);
    g.status='setup';
    for (const seat of [0,1]) shuffleLifeDeck(g,seat);
    log(g,'Both Life Decks were shuffled. Confirm alignment and Sensei swaps. Arena determines the first player when both players are ready.');
  }
  else if(a.type==='alignment') {
    check(g.status==='setup'&&!p.ready,'Alignment locks when you finish setup.');
    check(alignmentOptions(p).includes(a.alignment),'Choose an allowed Hero or Villain alignment.');
    p.alignment=a.alignment;
  }
  else if(a.type==='flipFirst'||a.type==='firstChoice') {
    const rule=g.firstPlayer;
    // Resume a table that was already waiting for the old tiebreaker at deployment.
    check(g.status==='setup'&&g.players.every(x=>x.ready)&&rule?.method==='rps'&&rule.winner===null,'The first-player coin has already been resolved or is not available.');
    if(a.type==='firstChoice') {
      check(a.round===rule.round&&!rule.choices[seat],'This round has already been submitted.');
      check(['rock','paper','scissors'].includes(a.choice),'Invalid first-player choice.');
    }
    flipFirstPlayer(g);
  }
  else if (a.type === 'ready') {
    check(g.status==='setup'&&!p.ready,'Already ready.');
    p.alignment=deckAlignment(p,p.alignment);
    check(alignmentOptions(p).includes(p.alignment),'Declare your Main Personality as a Hero or Villain first.');
    if(g.format==='z')p.advancement='anger';
    p.ready=true;say('finished setup as a '+p.alignment+'.');
    if(g.players.every(x=>x.ready)) {
      for(const x of g.players)prepareStartingPersonality(x);
      g.firstPlayer=firstPlayerRule(g.players);
      g.players.forEach((x,i)=>{x.stages=g.firstPlayer.stages[i];});
      if(g.firstPlayer.method==='coin')flipFirstPlayer(g);
      else beginMatch(g);
    }
  }
  else {
    check(g.status === 'playing' || g.status === 'setup', 'Start setup first.');
    if(g.autoTurn)check(['powerChoice','concede','position','chat'].includes(a.type)||g.pendingPower?.manual&&['move','power','stages','draw','search','shuffle','giveDragonBall','rest','flip'].includes(a.type),'Finish the current turn choices first.');
    check(g.status!=='setup'||!p.ready||a.type==='position','Setup locks when you are ready.');
    const setupActions = ['counter', 'power', 'senseiSwap', 'position', 'advancement']; check(g.status === 'playing' || setupActions.includes(a.type), 'This action is available after setup.');
    if(g.pendingPower)check(['powerChoice','concede','position'].includes(a.type)||g.pendingPower.manual&&['move','counter','power','stages','draw','search','shuffle','giveDragonBall','rest','flip'].includes(a.type) || a.type==='draw' && g.pendingPower.job.confirm && g.pendingPower.seat===seat && g.pendingPower.job.key!=='saiyan-cell','Finish the current card effect choice first.');
    if (g.pendingAttack) {
      if (g.pendingAttack.resolution) check(['respond','concede','position'].includes(a.type), 'Finish the current damage and Endurance choice first.');
      check(!['play','resolve','attack','phase','damage'].includes(a.type), 'Waiting for the defender to answer the attack.');
      if (seat === g.pendingAttack.owner && a.uid === g.pendingAttack.uid)
        check(!['move','flip'].includes(a.type), 'Keep the attacking card visible until the defender answers.');
    }
    if (g.phase === 'Combat') {
      const followUp=nextBlockAttack(g,seat);
      if (followUp?.mandatory && !g.pendingPower && ['play','resolve','attack','usePower','useMastery','assaultAttack','finalPhysicalAttack','berserkAttack','phase'].includes(a.type))
        check(a.type==='attack'&&a.from==='combat'&&a.uid===followUp.uid,'Use Orange Resistance or pass this Attack Phase.');
      if (p.finalPhysicalUsed) check(!['attack','play','resolve','usePower','useMastery','passAttack'].includes(a.type),
        'You must pass and cannot actively defend after a Final Physical Attack.');
      if (a.type === 'phase') check(!g.players.some(player => player.finalPhysicalUsed),'Finish Combat with consecutive passes.');
    }
    switch (a.type) {
      case 'power': check(Number.isSafeInteger(a.value) && a.value >= 0 && a.value <= 999999999, 'Enter a whole power rating from 0 to 999,999,999.'); p.power = a.value; say(`set power to ${a.value.toLocaleString()} (manual).`); break;
      case 'position': { check(!['mp','mastery','sensei'].includes(a.from), 'Main Personality, Mastery and Sensei stay in their starting areas.'); check(PUBLIC.includes(a.from), 'Choose a card on the table.'); const c = p.zones[a.from].find(c=>c.uid===a.uid); check(c && c.uid === a.uid, 'Card not found.'); check(validPosition(a.position), 'Invalid table position.'); c.position = {x:a.position.x,y:a.position.y}; break; }
      case 'useMastery': activateTablePower(g,seat,{...a,from:'mastery'}); break;
      case 'usePower': if(['mastery','sensei'].includes(a.from))activateTablePower(g,seat,a);else activateCardPower(g,seat,a); break;
      case 'powerChoice': {
        if (g.pendingPower?.job.key === 'draw-order') finishOrder(g,seat,a);
        else if (g.pendingPower?.job.key === 'energy-sphere') answerSphere(g,seat,a);
        else if (g.pendingPower?.job.key === 'assault') finishAssault(g,seat,a,say);
        else if (g.pendingPower?.job.key === 'shared-rejuvenation') {
          const {answers}=takePowerChoice(g,seat,a);
          if(answers.recover[0]==='yes')normalRejuvenation(g);
          else say('skipped Rejuvenation.');
        } else if (['manual-hit-damage','west-kai-damage'].includes(g.pendingPower?.job.key)) {
          takePowerChoice(g,seat,a);
          const attack=g.pendingAttack;
          delete g.pendingAttack;
          say('resolved damage from '+attack.name+' on the table.');
          afterAttackPowers(g,attack,false);
        } else if (g.pendingPower?.job.key === 'defense-shield') {
          const {context,answers} = takePowerChoice(g,seat,a);
          applyAttackDamage(g,seat,g.pendingAttack,context.defense,context.response,say,answers.shield[0]);
        } else resolvePowerChoice(g,seat,a);
        break;
      }
      case 'advancement': check(g.format!=='z'&&g.status==='setup'&&!p.ready&&['anger','discard'].includes(a.value),'Choose your advancement mechanic before finishing setup.');p.advancement=a.value;say('will advance using '+(a.value==='anger'?'anger':'10 discarded cards')+'.');break;
      case 'ascend': advanceWithDiscard(g,seat);break;
      case 'passAttack': passAttack(g,seat); break;
      case 'assaultAttack': chooseAssault(g,seat,a); break;
      case 'finalPhysicalAttack': case 'berserkAttack': declareHandAttack(g,seat,a,say); break;
      case 'draw': {
        check(!g.format || g.pendingPower?.manual || (g.defenderDraw===undefined && g.phase!=='Draw' && !(g.phase==='Combat' && seat!==g.turn && a.count===3)),
          'Arena handles the Draw Step and defender draw automatically.');
        const count = a.count === 3 ? 3 : 1;
        draw(p, count);
        if(seat===g.turn&&g.phase==='Draw'){g.drawStepCount=Math.min(3,(g.drawStepTurn===g.turnNumber?g.drawStepCount||0:0)+count);g.drawStepTurn=g.turnNumber;}
        // Both seats receive exactly this public event. Only the owner's view has hand cards.
        g.lastTableEffect = {type:'draw', version:g.version + 1, owner:seat, count};
        if(count===3)afterDefenderDraw(g,seat);
        say(`drew ${count} card${count === 1 ? '' : 's'}.`);
        break;
      }
      case 'damage': {
        const card=p.zones.deck[0];
        check(card,'Life Deck empty: resolve survival victory.');
        const to=discardDestination(g,seat,card);
        moveCard(p,{from:'deck',to:'discard'},null,null,g);
        if(isDragonBall(card))say('revealed a Dragon Ball and '+(to==='deck'?'returned it to the bottom of the Life Deck.':'banished the duplicate.')+' It does not count as damage.');
        else say('flipped one Life Deck card into the '+(to==='removed'?'banished':'discard')+' pile. Resolve Endurance before continuing.');
        break;
      }
      case 'rejuvenate': check(g.turn===seat&&g.phase==='Rejuvenation'&&!g.combatDeclared&&!g.rejuvenated,'Rejuvenation is already resolved or unavailable.'); normalRejuvenation(g); break;
      case 'shuffle': shuffleLifeDeck(g,seat); say('shuffled their Life Deck.'); break;
      case 'search': p.searching = true; say('is searching their Life Deck; shuffle when finished.'); break;
      case 'senseiSwap': { check(g.status === 'setup' && !p.ready && !p.senseiSwapped, 'Sensei swaps happen before you finish setup.'); const ids = a.uids; check(Array.isArray(ids) && ids.length > 0 && ids.length <= p.zones.deck.length && new Set(ids).size === ids.length, 'Select distinct Sensei cards to swap.'); const cards = ids.map(id => p.zones.senseiDeck.find(c => c.uid === id)); check(cards.every(Boolean), 'Sensei card not found.'); check(!cards.some(requiresFusion), 'Gogeta, Super Saiyan 4 cannot be swapped out at the beginning of the game.'); let outgoing; if(activeSensei(g,seat)==='kid-buu-125-piccolo-sensei'){check(Array.isArray(a.deckUids)&&a.deckUids.length===cards.length&&new Set(a.deckUids).size===cards.length,'Choose an equal number of Life Deck cards for Piccolo Sensei.');outgoing=a.deckUids.map(uid=>p.zones.deck.find(c=>c.uid===uid));check(outgoing.every(Boolean),'Choose Life Deck cards currently in your deck.');p.zones.deck=p.zones.deck.filter(c=>!a.deckUids.includes(c.uid));}else outgoing=p.zones.deck.splice(0,cards.length);p.zones.senseiDeck = p.zones.senseiDeck.filter(c => !ids.includes(c.uid)); p.zones.senseiDeck.push(...outgoing); p.zones.deck.push(...cards); shuffleLifeDeck(g,seat); p.senseiSwapped = true; say(`revealed Sensei choices: ${cards.map(c => c.name).join(', ')}; swapped ${cards.length} ${activeSensei(g,seat)==='kid-buu-125-piccolo-sensei'?'chosen':'top'} Life Deck cards and shuffled.`); break; }
      case 'counter': { check(['stages','level'].includes(a.counter) && [-1,1].includes(a.delta), 'Invalid counter.'); const max = a.counter === 'level' ? p.personalities.length : a.counter === 'anger' ? (activeMastery(g,1-seat)==='trunks-149-blue-style-mastery'?6:5) : p.personalities[p.level - 1].maxStages; const min = a.counter === 'level' ? 1 : 0; p[a.counter] = Math.max(min, Math.min(max, p[a.counter] + a.delta)); if (['level','stages'].includes(a.counter)) p.power = null; if (a.counter === 'level') p.stages = Math.min(p.stages, p.personalities[p.level - 1].maxStages); say(['level','stages'].includes(a.counter)?`set ${mpStatus(g,seat)} (manual).`:`set ${a.counter} to ${p[a.counter]} (manual).`); break; }
      case 'powerUp': powerUpStep(g,seat,say); break;
      case 'respond': answerAttack(g, seat, a, say); break;
      case 'attack': {
        const card = combatCardsIn(p, a.from).find(c => c.uid === a.uid);
        const power = attackPower(card, a.from);
        check(power, 'Choose an attack printed on your card.');
        declareAttack(g, seat, a, a.from, card, power, say);
        break;
      }
      case 'play': case 'resolve': {
        const from = a.type === 'play' ? 'hand' : a.from;
        check(a.type === 'play' || ['combat','noncombat'].includes(from), 'Choose a played card or Setup.');
        const c = p.zones[from]?.find(card => card.uid === a.uid), plan = cardPlayPlan(c);
        check(c && plan && (a.type === 'play' || plan.resolve), 'Use manual movement for this card.');
        const permission = a.type === 'play' && attackPhasePlacement(g,seat,c);
        if (permission) check(canPlaceInAttackPhase(g,seat,permission),'Use this permission in your Attack Phase within its printed limit.');
        const power = !permission && g.phase === 'Combat' && (from === 'hand' || from === 'noncombat') && attackPower(c, from);
        if (power) { declareAttack(g, seat, a, from, c, power, say); break; }
        if(a.type==='resolve'&&from==='noncombat'){activateCardPower(g,seat,{...a,key:'card',previousUse:c.lastPowerVersion||0});break;}
        const isEffect=a.type==='play'&&['Physical Combat','Energy Combat','Event','Combat'].includes(catalogById.get(c.id)?.type);
        if(isEffect){playCombatEffect(g,seat,c,say);break;}
        const to = a.type === 'play' ? plan.to : plan.afterUse;
        if (g.format && !permission && a.type === 'play' && ['noncombat','drills','allies','location','dragonballs'].includes(to))
          check(g.turn === seat && ['Planning','Non-Combat'].includes(g.phase),'Play this card during your Planning Step.');
        validateTablePlay(g,seat,c,to);validateCardPlacement(g,seat,c);
        if(to==='dragonballs')check(!g.players.some(player=>player.zones.dragonballs.some(ball=>sameDragonBall(ball,c))),'That Dragon Ball is already in play.');
        moveCard(p, {from, to, uid:c.uid}, say, a.type === 'play' ? 'played' : 'used',g);
        if(to==='allies')c.stages=Math.min(3,c.maxStages);
        if(to==='dragonballs')dragonBallPlayed(g,seat,c);
        if(['allies','noncombat','drills'].includes(to))queuePassiveTriggers(g,seat,'onPlay',{playedCard:c});
        if(to==='noncombat'&&/When you (?:place|play) this card in play/i.test(cardRules(c)))queueCardEffects(g,seat,c,to,'immediate',{cleanup:true});
        if (permission && g.status === 'playing') useAttackPhasePlacement(g,seat,permission);
        g.lastPlay = {version:g.version+1, owner:seat, uid:c.uid, from, to};
        g.effectSource={uid:c.uid,id:c.id,name:c.name,owner:seat,version:g.version+1};
        break;
      }
      case 'move': {const c=p.zones[a.from]?.find(c=>c.uid===a.uid)||p.zones[a.from]?.[0],before=p.zones[a.from]?.length;moveCard(p,a,say,null,g);if(c)afterManualMovement(g,seat,a,before,c);break;}
      case 'giveDragonBall': { const index = p.zones.dragonballs.findIndex(c => c.uid === a.uid); check(index >= 0, 'Choose a Dragon Ball you control.'); const [c] = p.zones.dragonballs.splice(index, 1); c.faceDown = false; g.players[1-seat].zones.dragonballs.push(c); say(`transferred ${c.name} to ${g.players[1-seat].name}.`);dragonBallPlayed(g,1-seat,c,{capture:true}); break; }
      case 'rest': case 'flip': case 'stages': { check(PUBLIC.includes(a.from), 'Select a card in play.'); const c = p.zones[a.from].find(c => c.uid === a.uid); check(c, 'Card not found.'); if (a.type === 'rest') c.rested = !c.rested; if (a.type === 'flip') c.faceDown = !c.faceDown; if (a.type === 'stages') { check([-1,1].includes(a.delta), 'Invalid stage change.'); c.stages = Math.max(0, Math.min(c.maxStages, c.stages + a.delta)); } say(`adjusted ${a.type} in ${a.from === 'removed' ? 'banished pile' : a.from}.`); break; }
      case 'turnAction': {
        check(g.turn===seat && a.expectedVersion===g.version,'The turn changed. Choose the current action.');
        check(!g.pendingAttack && !g.pendingPower,'Finish the current card effect first.');
        const previous=g.phase;
        if(g.phase==='Draw') {
          if (gtRules(g.format)) orderDraw(g,seat,false);
          else dealStep(g,seat,false,3-(g.drawStepTurn===g.turnNumber?g.drawStepCount||0:0));
          break;
        }
        else if(['Planning','Non-Combat'].includes(g.phase))g.phase='Power Up';
        else if(g.phase==='Power Up'){powerUpStep(g,seat,say);g.phase='Declare';}
        else if(g.phase==='Declare') {
          check(typeof a.combat==='boolean','Choose Enter Combat or Pass.');
          declareCombat(g,a.combat);
          if(g.phase==='Discard')g.autoTurn={step:'discard'};
        }
        else if(g.phase==='Discard')g.autoTurn={step:'discard'};
        else if(g.phase==='Rejuvenation')g.autoTurn={step:'recover'};
        else throw new Error('Use Attack or Pass during Combat.');
        if(g.phase!==previous)phasePowerTriggers(g,previous);
        break;
      }
      case 'phase': { check(!g.format,'Use the current turn action.'); check(g.turn === seat, 'Only the active player advances steps.'); if(g.phase==='Rejuvenation'){endTurnPowers(g);cardEndTurnPowers(g);drainPowers(g);if(g.pendingPower){g.resumePhase={seat};break;}}const previousPhase=g.phase;delete g.effectSource; if (g.phase === 'Power Up') { powerUpStep(g,seat,say); g.phase='Declare'; } else if (g.phase === 'Declare') { check(typeof a.combat === 'boolean', 'Choose declare or skip Combat.'); declareCombat(g,a.combat); } else if (g.phase === 'Rejuvenation') { g.turn = 1-g.turn; g.turnNumber++; g.phase = 'Draw'; g.combatDeclared = false; g.rejuvenated = false; } else g.phase = PHASES[PHASES.indexOf(g.phase === 'Non-Combat' ? 'Planning' : g.phase)+1]; log(g, `Turn ${g.turnNumber} · ${g.players[g.turn].name} · ${g.phase} Step.`); phasePowerTriggers(g,previousPhase); break; }
      case 'concede': for(const key of ['pendingAttack','pendingPower','cardResponse','powerDefense','maskedResolution','resumePhase','autoTurn'])delete g[key];g.powerQueue=[]; g.status = 'finished'; g.winner = 1-seat; say('conceded the game.'); break;
      default: throw new Error('Unknown action.');
    }
  }
  drainPowers(g);
  while(g.effectPlay&&!g.pendingPower) {
    playFromEffect(g);
    drainPowers(g);
  }
  if(g.cardResponse&&!g.pendingPower){const d=g.cardResponse;delete g.cardResponse;const card=Object.values(g.players[d.seat].zones).flat().find(c=>c.uid===d.uid);if(card)afterDefensePowers(g,d.seat,card,d.defense.outcome==='blocked');applyAttackDamage(g,d.seat,g.pendingAttack,d.defense,d.response,text=>log(g,g.players[d.seat].name+' '+text));}
  if(g.powerDefense&&!g.pendingPower){const d=g.powerDefense;answerAttack(g,d.owner,{choice:'power',attackVersion:d.attackVersion},text=>log(g,g.players[d.owner].name+' '+text));}
  if(g.maskedResolution&&!g.pendingPower) {
    const {seat,defense,response}=g.maskedResolution;
    delete g.maskedResolution;
    applyAttackDamage(g,seat,g.pendingAttack,defense,response,text=>log(g,g.players[seat].name+' '+text));
  }
  if(g.resumePhase&&!g.pendingPower){delete g.resumePhase;g.turn=1-g.turn;g.turnNumber++;g.phase='Draw';g.combatDeclared=false;g.rejuvenated=false;log(g,`Turn ${g.turnNumber} · ${g.players[g.turn].name} · Draw Step.`);}
  // Resolve all defense, Endurance and triggered choices before passing. Both
  // seats can commit in the same Combat, in which case two passes end it.
  while (g.status==='playing' && g.phase==='Combat' && !g.pendingAttack && !g.pendingPower &&
         (g.players[g.combatActor??g.turn].finalPhysicalUsed || g.players[g.combatActor??g.turn].cardEffects?.forcedPasses))
    passAttack(g,g.combatActor??g.turn);
  // Schedule before entry triggers so a replacement effect can cancel the draw.
  // Old saved private tables still have their original manual draw controls.
  if ((g.format || g.computerSeat===1) && previousPhase!=='Combat' && g.phase==='Combat') g.defenderDraw=1-g.turn;
  if(g.phase!==previousPhase){cardPhaseTriggers(g,previousPhase);drainPowers(g);}
  if (g.phase!=='Combat' || g.status!=='playing') delete g.defenderDraw;
  if (g.defenderDraw!==undefined && !g.pendingPower) {
    const owner=g.defenderDraw;
    delete g.defenderDraw;
    if(gtRules(g.format)) orderDraw(g,owner,true);
    else dealStep(g,owner,true);
  }
  // Passing, skipping the Attack Phase or choosing another action forfeits
  // a block's follow-up. A used card already followed normal attack cleanup.
  for (const player of g.players) {
    const next=player.cardEffects?.blockAttack;
    if (!next || g.phase==='Combat' && g.combatSequence<=next.sequence) continue;
    delete player.cardEffects.blockAttack;
    if (player.zones.combat.some(c=>c.uid===next.uid))
      moveCard(player,{from:'combat',to:'discard',uid:next.uid},null,null,g);
  }
  continueTurn(g);
  // Returning to a previously used personality level refreshes its defense.
  for (const [i,player] of g.players.entries()) {
    if (previousLevels[i] === player.level) continue;
    const current = player.personalities[player.level-1];
    if(a.type==='counter'&&a.counter==='level')discardDrillsOnLevelChange(g,{owner:i,source:{...current,zone:'mp'}},i);
    if (current && compileCard(current).defenseReduction) delete player.cardEffects?.uses?.[current.uid];
  }
  checkAttachments(g);
  if(g.status==='playing'){const empty=g.players.findIndex(player=>!player.zones.deck.length);if(empty>=0){g.status='finished';g.winner=1-empty;delete g.pendingAttack;delete g.pendingPower;g.powerQueue=[];log(g,g.players[1-empty].name+' wins by survival.');}}
  g.version++; g.updated = Date.now();
}
// Only describe cards that actually reached a public pile in the committed action.
function pileArrivals(before, after) {
  const moves = [];
  if (before.status !== 'playing') return moves;
  const origins = new Map();
  for (const [owner, player] of before.players.entries()) {
    for (const from of ZONES) {
      for (const card of player.zones[from] || []) origins.set(card.uid, {owner, from});
    }
  }
  for (const [owner, player] of after.players.entries()) {
    for (const to of ['discard', 'removed']) {
      for (const {uid} of player.zones[to] || []) {
        const origin = origins.get(uid);
        if (!origin || (origin.owner === owner && origin.from === to)) continue;
        moves.push({owner, uid, from:origin.from, to, ...(origin.owner === owner ? {} : {fromOwner:origin.owner})});
      }
    }
  }
  return moves;
}
// One action of history, kept server-side and never included in a player view.
const undoable = new Set(['turnAction','usePower','powerChoice','ascend','passAttack','assaultAttack','finalPhysicalAttack','berserkAttack','advancement','attack','respond','useMastery','play','resolve','counter','power','powerUp','move','position','rest','flip','stages','damage','draw','rejuvenate','shuffle','senseiSwap','phase','giveDragonBall']);
export function act(g, seat, a) {
 check(g.players[seat], 'Not a player.');
 // Deck submissions and message history persist independently of board undo.
 const {undo, log:history, chat, decklists, ...state}=g;
 if (a?.type === 'undo') {
  check(g.undo?.seat === seat && (['setup','playing'].includes(g.status) || g.status === 'finished' && !!g.undo), 'There is no action you can undo. Another game action may have been made.');
  const name=g.players[seat].name, version=g.version, previous=undo.state, action=undo.action;
  const undonePlayVersion = g.lastPlay?.version;
  Object.keys(g).forEach(key=>delete g[key]);
  Object.assign(g,previous,{log:history,chat,decklists,version:version+1,updated:Date.now()});
  if (undonePlayVersion) g.undonePlayVersion = undonePlayVersion;
  if (action === 'respond' && g.pendingAttack) g.pendingAttack.version = g.version;
  if (g.pendingPower) g.pendingPower.id=crypto.randomUUID();
  delete g.undo; delete g.lastPileMoves; delete g.lastPlay; delete g.lastShuffle; delete g.lastTableEffect; delete g.lastTriggers; delete g.lastDamage;
  log(g, `${name} undid their last action (${action}). ${mpStatus(g,seat)}.`);
  return;
 }
 const previous=undoable.has(a?.type)?structuredClone(state):null;
 const rollback=structuredClone(g);
 try{applyAction(g,seat,a);}catch(error){if(JSON.stringify(g)===JSON.stringify(rollback))throw error;Object.keys(g).forEach(key=>delete g[key]);Object.assign(g,rollback);throw error;}
 if(a.type!=='chat') {
  const moves = previous ? pileArrivals(previous, g) : [];
  if (moves.length) g.lastPileMoves = {version:g.version, moves};
  else delete g.lastPileMoves;
  if(g.lastPlay?.version !== g.version) delete g.lastPlay;
  if(g.lastShuffle?.version!==g.version)delete g.lastShuffle;
  delete g.undo;
  // A parity call reveals the card. Repeating the call would guarantee a hit.
  if(previous && !(a.type==='powerChoice' && previous.pendingPower?.key==='westKaiParity'))
    g.undo={seat,state:previous,action:a.type};
 }
}
// Forecast the declaration on a disposable board. A preview must never inspect
// an unrevealed card, including the top card that an immediate effect might draw.
const unknownCard = Object.freeze({
  faceDown: true,
  get id() { throw new Error('Unrevealed card'); },
  get name() { throw new Error('Unrevealed card'); }
});
function forecastBoard(g, seat) {
  const copy = structuredClone({...g, undo:undefined, log:[]});
  for (const [i, p] of copy.players.entries()) {
    p.zones.deck.fill(unknownCard);
    if (i === seat) continue;
    p.zones.senseiDeck.fill(unknownCard);
    if (!revealedHand(g,i)) p.zones.hand.fill(unknownCard);
    for (const zone of PUBLIC) p.zones[zone] = p.zones[zone].map(c => c.faceDown ? unknownCard : c);
  }
  return copy;
}

function attackPreviews(g, seat, available) {
  const previews = {};
  if (g.phase !== 'Combat' || g.pendingAttack || g.pendingPower) return previews;
  for (const key of available) {
    const [from, uid] = key.split(':');
    const card = combatCardsIn(g.players[seat], from).find(c => c.uid === uid);
    const power = attackPower(card, from);
    if (!power) continue;
    let label = 'Damage depends on card effects';
    try {
      const copy = forecastBoard(g, seat);
      const source = combatCardsIn(copy.players[seat], from).find(c => c.uid === uid);
      declareAttack(copy, seat, {previousUse:source.lastCombatUse || 0}, from, source, power, () => {}, true);
      // Show the current damage bonus without searching or choosing targets in the preview.
      if (copy.pendingPower?.key === 'swordplay')
        resolvePowerChoice(copy,seat,{id:copy.pendingPower.id,values:['no']});
      if (copy.pendingAttack && !copy.pendingPower && copy.status === 'playing') {
        const damage = attackDamage(copy, copy.pendingAttack);
        label = damage.reason ? 'Damage · ' + (power.damage || 'Resolve on the table') : 'If unblocked · ' + damageLabel(damage);
      }
    } catch {
      // A private reveal, cost, or unresolved choice can require the actual play.
    }
    previews[uid] = label;
  }
  return previews;
}

function maskedView({version,owner,uid,zone,from,type}) {
  return {version,owner,uid,zone,from,type,masked:true,name:'Masked attack',label:type==='physical'?'Physical attack':'Energy attack'};
}
export function view(g, seat) {
  // Redact before calculating available blocks and previews. The server
  // still checks the committed defense against the actual Focused attack.
  const hidden=g.pendingAttack?.masked && g.pendingAttack.owner!==seat;
  if (hidden) {
    const pending=maskedView(g.pendingAttack);
    const players=g.players.map((p,i)=>i===seat?p:{...p,zones:{...p.zones,
      combat:p.zones.combat.map(c=>c.uid===pending.uid?{uid:c.uid,faceDown:true}:c)}});
    const lastPlay=g.lastPlay?.uid===pending.uid?{...g.lastPlay,cue:{kind:'attack',label:pending.label}}:g.lastPlay;
    g={...g,players,pendingAttack:pending,lastPlay,effectSource:null};
  }
  const available = g.players[seat] ? availableCards(g,seat) : [];
  const pending = g.pendingAttack;
  const passiveStop = !!(!hidden && pending && !pending.resolution && passiveDefense(g,pending,damageTraits(g,pending))?.stops);
  const damageEstimate = !hidden && pending && !pending.resolution ? attackDamage(g,pending,passiveStop ? {outcome:'blocked'} : null) : null;
  let lastPlay = g.lastPlay || null;
  if (lastPlay?.cue?.kind === 'attack' && pending?.uid === lastPlay.uid && damageEstimate) {
    const detail = g.pendingPower ? 'After card effects' : damageEstimate.reason ? (pending.damage || 'Resolve on the table') : damageLabel(damageEstimate);
    lastPlay = {...lastPlay, cue:{...lastPlay.cue, detail}};
  }
  return { format:g.format, publicTable:!!g.publicRoomId, chat:chatHistory(g), combatSkipReason:combatSkipReason(g), forceDeclaration:g.forcedDeclarationTurn===g.turnNumber, lastTriggers:g.lastTriggers || null,
    handAttackOption:handAttackOption(g,seat), assaultAttackOption:assaultDrills(g,seat).length>0, canAdvanceWithDiscard:canAdvanceWithDiscard(g,g.turn), attackPreviews:attackPreviews(g,seat,available), matchId:g.matchId, firstPlayer:publicFirstPlayer(g,seat), turnResolving:!!g.autoTurn, pendingPower:publicPowerChoice(g,seat),combatActor:g.combatActor,moveEffectSources:moveEffectOptions(g), lastDamage:g.lastDamage || null, pendingAttack:g.pendingAttack ? {...g.pendingAttack, passiveStop, damageEstimate} : null, undonePlayVersion:g.undonePlayVersion, lastTableEffect:g.lastTableEffect || null, lastPlay, lastPileMoves:g.lastPileMoves || null, lastShuffle:g.lastShuffle || null, canUndo: g.undo?.seat===seat && (['setup','playing'].includes(g.status) || g.status==='finished' && !!g.undo), ruleset: g.ruleset, status: g.status, turn: g.turn, turnNumber: g.turnNumber, phase: g.phase === 'Non-Combat' ? 'Planning' : g.phase, combatDeclared: g.combatDeclared, winner: g.winner, log: g.log, version: g.version, players: g.players.map((p,i) => ({ name:p.name, finalPhysicalUsed:!!p.finalPhysicalUsed, alignment:p.alignment||deckAlignment(p,null), alignmentOptions:alignmentOptions(p), avatarUrl:arenaAvatar(p.avatarUrl), avatarId:p.avatarId || null, availableCards:i===seat?available:[], personalities:p.personalities, level:p.level, anger:p.anger, stages:p.stages, power:mainPowerRating(g,i), mastery:p.mastery,
    ...(i === seat && g.decklists?.[i] ? {decklist:g.decklists[i]} : {}),
    masteryDisabled: g.status === 'playing' && p.mastery && !activeMastery(g,i)
      ? (p.masteryDisabledTurn === g.turnNumber ? 'Mastery disabled for the rest of this turn.' : 'Mastery disabled by a Dragon Ball.') : '',
    senseiDisabled: g.status === 'playing' && p.sensei && !activeSensei(g,i) ? 'Sensei disabled by a Dragon Ball.' : '',
    masteryPower:i===seat&&!p.finalPhysicalUsed?masteryPower(g,i):null, senseiPower:i===seat&&!p.finalPhysicalUsed?powerPlan(g,i,'sensei'):null, cardPowers:i===seat&&!p.finalPhysicalUsed?Object.fromEntries([['mp',p.personalities.slice(p.level-1,p.level)],...['allies','noncombat','drills','dragonballs','combat'].map(z=>[z,p.zones[z]])].flatMap(([z,cards])=>cards.map(c=>[c.uid,cardPowerPlan(g,i,c,z)]))):{},sensei:p.sensei, advancement:p.advancement||'anger', blackFocused:activeMastery(g,i)==='majin-buu-126-black-style-mastery', controlledAlly:controlledPersonality(g,i)?.uid===p.personalities[p.level-1]?.uid?null:controlledPersonality(g,i)?.uid, piccoloSwapCards:i===seat&&g.status==='setup'&&activeSensei(g,i)==='kid-buu-125-piccolo-sensei'?[...p.zones.deck].sort((a,b)=>a.id.localeCompare(b.id)):null, backer:p.backer || null, tokui:p.tokui, loaded:p.loaded, ready:p.ready, senseiSwapped:!!p.senseiSwapped, warnings: i===seat?p.warnings:[], searchCards: i===seat&&p.searching?[...p.zones.deck].sort((a,b)=>a.id.localeCompare(b.id)):null, zones:Object.fromEntries(ZONES.map(z=>[z,z==='deck'||((z==='senseiDeck'||z==='hand'&&!revealedHand(g,i))&&i!==seat)?{count:p.zones[z].length}:p.zones[z].map(c=>c.faceDown&&i!==seat?{uid:c.uid,faceDown:true,rested:c.rested,...(c.position?{position:c.position}:{})}:c)])) })) }; }



