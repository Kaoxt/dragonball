import {namedForPersonality, cardRules, compileCard} from './card-rules.js?v=20261228-regional-deck';
import {dragonBallKey} from './dragon-ball-effects.js';
import {requiresFusion} from './decks/eligibility.js';
import {isNamedByGuard, validateCardPlacement, crescentProtected, queuePassiveTriggers, runCardEffectJob, afterCardAttack, recordEffectMove, captureDragonBall, cardPurBonus, ballEffect, queueCardEffects} from './card-effects.js?v=20261228-regional-deck';
import {
  catalog
} from './cards/catalog.js';
import {
  personalityCharacter,
  personalityMetadata,
  samePersonalityCharacter
} from './cards/personality-identity.js';
import {
  powerChart
} from './personality-power.js';
import {
  tablePowerRegistry
} from './table-power-registry.js';
const byId = new Map(catalog.map(c => [c.id, c]));
const data = c => byId.get(c?.id) || c || {};
const name = c => data(c).name || c?.name || 'Card';
const style = c => data(c).style;
const isType = (c, t) => data(c).type === t;
const require = (ok, message) => {
  if (!ok) throw new Error(message);
};
const mp = p => p.personalities[p.level - 1];
const maximum = c => c?.maxStages ?? ((powerChart(c)?.length - 1) || 10);
const state = p => p.tablePowers || (p.tablePowers = {});
const readState = p => p.tablePowers || {};
export const activeMastery = (g, seat) => g.players[seat]?.masteryDisabledTurn === g.turnNumber || g.players[1-seat]?.tokui && ballEffect(g,1-seat,'disableMastery') ? '' : g
  .players[seat]?.mastery?.id || '';
const cosmicBlue = 'cosmic-anthology-ca34-blue-style-mastery';
const has = (g, seat, id) => activeMastery(g, seat) === id;
export const activeSensei = (g, seat) => ballEffect(g,1-seat,'disableSensei')?'':g.players[seat]?.sensei?.id || '';
// Only for opposing card effects, before choosing cards. Damage and costs resolve separately.
export function opposingDiscardCount(g, target, amount) {
  return amount > 1 && activeSensei(g, target) === 'lost-episodes-127-king-kai-sensei'
    ? Math.max(1, amount - 2) : amount;
}
const used = (p, key) => p.tablePowers?.uses?.[key];
const currentActor = g => g.combatActor ?? g.turn;
const source = (g, seat, zone = 'mastery') => ({
  owner: seat,
  zone,
  ...g.players[seat][zone]
});
const privateZones = new Set(['deck', 'hand', 'senseiDeck']);
const focusingDrill = 'saiyan-234-orange-focusing-drill';
const trainingDrill = 'shadow-dragon-210-orange-training-drill';
const hasDrill = (g, seat, id) => g.players[seat].zones.drills.some(c =>
  c.id === id && !c.faceDown && c.blankTurn !== g.turnNumber && !isNamedByGuard(g, c));
export function protectedDrills(g, seat, card, to = 'discard', levelChange = false) {
  if (to === 'discard' && has(g, seat, 'majin-buu-131-freestyle-mastery')) return true;
  return (to === 'discard' || to === 'removed') && !levelChange && !!card &&
    card.id !== focusingDrill && hasDrill(g, seat, focusingDrill);
}
export function discardDrillsOnLevelChange(g, job, seat) {
  // Check Training before moving any cards, so the order on the table is immaterial.
  const training = hasDrill(g, seat, trainingDrill);
  for (const card of [...g.players[seat].zones.drills]) {
    if (training && card.id !== trainingDrill && card.id !== focusingDrill) continue;
    moveForPower(g, job, seat, 'drills', 'discard', card, {levelChange:true});
  }
}
export function nonDamageProtection(g, seat, from, to, job) {
  if (!['discard','removed'].includes(to) || !['hand','deck','discard'].includes(from)) return '';
  // Discarding down, discard advancement and parity are game rules.
  if (!job.source.id || job.key==='gt-advance') return '';
  if (crescentProtected(g, seat)) return "Hercule's Crescent Punch";
  if (from === 'deck' && hasDrill(g, seat, 'kid-buu-071-recoome-s-vogue-drill') &&
      (seat !== job.owner || to === 'discard' && /Personality/.test(data(job.source).type)))
    return "Recoome's Vogue Drill";
  return '';
}
export function discardDestination(g, seat, c) {
  // Non-damage discards count even if a Dragon Ball goes straight to the
  // bottom of the deck. An alternate printing of a ball in play also counts.
  if (isType(c, 'Dragon Ball')) {
    const key = dragonBallKey(name(c));
    const duplicate = g.players.some(p=>p.zones.dragonballs.some(b=>b.uid!==c.uid && dragonBallKey(name(b))===key));
    return duplicate ? 'removed' : 'deck';
  }
  return has(g, seat, 'majin-buu-139-namekian-style-mastery') && style(c) !== 'Namekian' ? 'removed' : 'discard';
}
export const cannotWinByAnger = (g, seat) => g.players[seat].advancement==='discard' || ['majin-buu-146-saiyan-style-mastery',
  'baby-239-saiyan-supreme-mastery'
].includes(activeMastery(g, seat)) || activeSensei(g, seat) === 'kid-buu-102-goku-sensei' || !!readState(g
  .players[seat]).noMppv;

export function event(g, job) {
  if (g.lastTableEffect?.version !== g.version + 1 || g.lastTableEffect?.type !== 'mastery') g
    .lastTableEffect = {
      type: 'mastery',
      version: g.version + 1,
      owner: job.owner,
      sourceUid: job.source.uid,
      sourceType: job.source.zone,
      sourceName: name(job.source),
      sourceImage: job.source.image,
      moves: [],
      counters: [],
      detail: ''
    };
  return g.lastTableEffect;
}

export function note(g, job, text) {
  const e = event(g, job);
  e.detail += (e.detail ? ' ' : '') + text;
  g.log.push({
    text: g.players[job.owner].name + ' · ' + name(job.source) + ': ' + text,
    at: Date.now()
  });
  g.log = g.log.slice(-80);
}

export function once(job, key, fn) {
  job.done ||= {};
  if (!job.done[key]) {
    fn();
    job.done[key] = true;
  }
}

export function shuffle(g, seat) {
  const cards = g.players[seat].zones.deck;
  for (let i = cards.length - 1; i > 0; i--) {
    const limit = 4294967296 - 4294967296 % (i + 1);
    let x;
    do {
      x = crypto.getRandomValues(new Uint32Array(1))[0];
    } while (x >= limit);
    const j = x % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  for (const c of cards) c.uid = crypto.randomUUID();
  g.lastShuffle = {
    version: g.version + 1,
    owners: [seat]
  };
}
export function moveForPower(g, job, owner, from, to, c, {
  bottom = false,
  skipReplacement = false,
  levelChange = false,
  ruleMove = false
} = {}) {
  const p = g.players[owner],
    at = p.zones[from].findIndex(x => x.uid === c.uid);
  require(at >= 0, 'The selected card moved. Choose again.');
  if (to === 'location' && from !== to) replaceField(g,owner,c,job);
  const protection = !ruleMove && nonDamageProtection(g, owner, from, to, job);
  if (protection) {
    note(g, job, protection + ' prevents this card effect.');
    return false;
  }
  if (from === 'drills' && protectedDrills(g, owner, c, to, levelChange)) {
    note(g, job, name(c) + ' is protected from ' + (to === 'discard' ? 'discard.' : 'banishment.'));
    return false;
  }
  if(to==='removed'&&job.owner!==owner&&['allies','noncombat'].includes(from)&&ballEffect(g,owner,'protectBanish'))to='discard';
  const discardingBall = to === 'discard' && isType(c, 'Dragon Ball') && !skipReplacement;
  if (to === 'discard' && !skipReplacement) to = discardDestination(g, owner, c);
  if (discardingBall) bottom = true;
  const oldUid = c.uid,
    shown = !privateZones.has(to) || !privateZones.has(from);
  p.zones[from].splice(at, 1);
  c.faceDown = false;
  c.rested = false;
  delete c.position;
  if (from === 'drills' && to !== 'drills') delete c.namedCard;
  if (from === 'dragonballs' && to !== 'dragonballs') {
    delete c.ballBlanked;
    delete c.ballPowerActive;
  }
  if (privateZones.has(to)) c.uid = crypto.randomUUID();
  // Cards played from the other player's hand revert to their original
  // owner when leaving play (Expanded CRD, Ownership).
  const returning=c.borrowedFrom!=null && (privateZones.has(to)||to==='removed'||to==='discard');
  const destination=returning?c.borrowedFrom:owner;
  if(returning)delete c.borrowedFrom;
  const pile=g.players[destination].zones[to];
  if (to === 'deck' && !bottom) pile.unshift(c);
  else pile.push(c);
  recordEffectMove(g, job, owner, from, discardingBall ? 'discard' : to, c);
  event(g, job).moves.push({
    owner,
    from,
    to,
    ...(destination!==owner?{toOwner:destination}:{}),
    ...(shown ? {
      id: c.id,
      name: name(c),
      ...(privateZones.has(to) ? {} : {
        uid: oldUid
      })
    } : {
      hidden: true
    })
  });
  return true;
}

export function drawCards(g, job, seat, n, bottom = false) {
  const p = g.players[seat],
    drawn = [];
  for (let i = 0; i < n && p.zones.deck.length; i++) {
    const c = bottom ? p.zones.deck.at(-1) : p.zones.deck[0];
    moveForPower(g, job, seat, 'deck', 'hand', c);
    drawn.push(c);
  }
  note(g, job, 'Drew ' + drawn.length + ' card' + (drawn.length === 1 ? '' : 's') + (bottom ?
    ' from the bottom.' : '.'));
  return drawn;
}
export function gainStages(g, job, seat, n, {
  full = false,
  ally = null
} = {}) {
  const p = g.players[seat],
    c = ally || mp(p),
    before = ally ? c.stages : p.stages,
    after = Math.max(0, Math.min(maximum(c), full ? maximum(c) : before + n));
  if (ally) c.stages = after;
  else {
    p.stages = after;
    p.power = null;
  }
  if (after !== before) event(g, job).counters.push({
    owner: seat,
    counter: 'stages',
    before,
    after,
    ...(ally ? {
      uid: ally.uid
    } : {})
  });
  return after - before;
}

export function levelUp(g, job, seat, {
  anger = false,
  gt = false,
  keepDrills = false,
  target = null
} = {}) {
  const p = g.players[seat],
    before = p.level;
  if (gt || (!anger && job.owner===seat && data(job.source).game==='Dragon Ball GT')) state(p).noMppv = true;
  p.level = Math.min(p.personalities.length, target ?? (p.level + 1));
  p.stages = maximum(mp(p));
  p.power = null;
  delete state(p).allyControl;
  if (p.level !== before) {
    event(g, job).counters.push({
      owner: seat,
      counter: 'level',
      before,
      after: p.level
    });
    if (!keepDrills) discardDrillsOnLevelChange(g, job, seat);
  }
  if (anger) {
    p.anger = 0;
    if (p.level > before && !cannotWinByAnger(g, seat) && p.level === Math.max(...g.players.map(x => x
        .personalities.length))) {
      g.status = 'finished';
      g.winner = seat;
      note(g, job, 'Wins by Most Powerful Personality Victory.');
    }
  }
}
export function changeAnger(g, job, seat, amount) {
  const p = g.players[seat],
    before = p.anger;
  if (amount < 0 && job.owner !== seat && activeSensei(g, seat) === 'kid-buu-102-goku-sensei') {
    note(g, job, 'Goku Sensei protects ' + p.name + '’s anger.');
    return;
  }
  if (amount > 0 && job.owner === seat && p.advancement === 'discard') return;
  // Winter Countryside caps each source separately, including repeat uses
  // of the same card. A second copy has its own allowance (Expanded CRD).
  if (amount > 0 && g.players.some(player=>player.zones.location.some(c=>
      c.id==='android-093-winter-countryside' && !c.faceDown && c.blankTurn!==g.turnNumber))) {
    const effects=state(p);
    if(effects.winter?.turn!==g.turnNumber)effects.winter={turn:g.turnNumber,sources:[]};
    const key=job.source.uid || job.owner+':'+(job.source.id || job.source.name);
    if(effects.winter.sources.includes(key)){
      note(g,job,'Winter Countryside already allowed this card to raise '+p.name+'’s anger this turn.');
      return;
    }
    effects.winter.sources.push(key);
    if(amount>1)note(g,job,'Winter Countryside capped the anger gain at 1.');
    amount=1;
  }
  const threshold = ['trunks-149-blue-style-mastery', cosmicBlue].includes(activeMastery(g, 1 - seat)) ? 6 : 5,
    raised = Math.max(0, Math.min(threshold, before + amount));
  p.anger = raised;
  const e = event(g, job);
  e.counters.push({
    owner: seat,
    counter: 'anger',
    before,
    after: raised
  });
  if (seat === job.owner) e.anger = {
    before,
    after: raised,
    gain: amount
  };
  if (raised >= threshold) {
    levelUp(g, job, seat, {
      anger: true
    });
    if (e.anger && seat === job.owner) e.anger.after = p.anger;
    note(g, job, 'Anger reached ' + threshold + '; MP level ' + p.level + ', anger 0.');
  }
}

function matchingNamed(p, c) {
  return namedForPersonality(mp(p), c);
}

export function cardOptions(cards, prefix = '') {
  return cards.map(c => ({
    value: prefix + c.uid,
    label: name(c),
    card: {
      id: c.id,
      name: name(c),
      image: c.image
    }
  }));
}

export function choose(g, job, key, prompt, options, {
  min = 1,
  max = 1,
  seat = job.owner,
  distinctNames = false,
  ordered = false,
  shuffle = false,
  ruling = false
} = {}) {
  job.answers ||= {};
  if (Object.hasOwn(job.answers, key)) return job.answers[key];
  if (!options.length) {
    if (min) note(g, job, 'No eligible cards.');
    job.answers[key] = [];
    return [];
  }
  g.pendingPower = {
    id: crypto.randomUUID(),
    job,
    key,
    prompt,
    options,
    min: Math.min(min, options.length),
    max: Math.min(max, options.length),
    seat,
    distinctNames,
    ordered,
    ...(shuffle ? {shuffle:true} : {}),
    ruling
  };
  return null;
}

function yesNo(g, job, key, prompt) {
  const r = choose(g, job, key, prompt, [{
    value: 'yes',
    label: 'Use effect'
  }, {
    value: 'no',
    label: 'Skip'
  }]);
  return r === null ? null : r[0] === 'yes';
}

export function pick(g, job, key, prompt, cards, opts = {}) {
  const r = choose(g, job, key, prompt, cardOptions(cards), opts);
  return r === null ? null : r.map(uid => cards.find(c => c.uid === uid)).filter(Boolean);
}

function markUse(g, job) {
  once(job, 'marked', () => {
    const p = g.players[job.owner],
      uses = state(p).uses || (state(p).uses = {});
    uses[job.key] = {
      turn: g.turnNumber,
      combat: g.combatId ?? g.turnNumber,
      count: (uses[job.key]?.count || 0) + 1
    };
    const c = p[job.source.zone];
    if (c) {
      c.lastPowerVersion = g.version + 1;
      if (job.limit === 'combat') c.usedCombatTurn = g.turnNumber;
    }
    note(g, job, 'Used power.');
  });
}

function returnAfterUse(g, job) {
  if (job.consume) {
    g.combatPasses = 0;
    advanceAttackPhase(g, job.owner);
  }
}

export function validDrills(g, seat, cards) {
  const board = g.players[seat].zones.drills;
  return cards.filter(c => {
    if (!isType(c, 'Drill') || isNamedByGuard(g, c)) return false;
    if (!style(c) || style(c) === 'Freestyle') return true;
    if (!compileCard(c).ignoreDrillStyle && board.some(x => style(x) && style(x) !== 'Freestyle' &&
      style(x) !== style(c) && !compileCard(x).ignoreDrillStyle)) return false;
    const limit = has(g, seat, 'baby-221-orange-technique-mastery') && style(c) === 'Orange' ? 2 : 1;
    return board.filter(x => name(x) === name(c)).length < limit;
  });
}

function capture(g, job, key = 'capture', optional = false) {
  const cards = g.players[1 - job.owner].zones.dragonballs,
    selected = pick(g, job, key, 'Choose a Dragon Ball to capture.', cards, {
      min: optional ? 0 : 1,
      max: 1
    });
  if (selected === null) return false;
  once(job, key, () => {
    for (const c of selected) {
      captureDragonBall(g,job.owner,c,job);
    }
  });
  return true;
}
const crescentCosts = new Set(['blue-cell','black-cell','black-buu','blue-summoning','blue-buu',
  'freestyle-buu','freestyle-world','red-trunks','red-cell','saiyan-cell']);
export function powerPlan(g, seat, zone = 'mastery') {
  const p = g.players[seat],
    c = p?.[zone],
    entry = tablePowerRegistry[c?.id];
  if (!c || !entry) return null;
  const actions = entry.actions.map(a => {
    let reason = '';
    // Preserve the once-per-Combat marker in rooms saved before the shared resolver.
    const u = used(p, a.key) || (a.key === 'red-trunks' && c.usedCombatTurn === g.turnNumber ? {combat:g.combatId??g.turnNumber}:null);
    if (g.status !== 'playing') reason = 'Available after setup.';
    else if (zone === 'mastery' && !activeMastery(g, seat)) reason =
      'This Mastery is currently disabled by a card effect.';
    else if(zone==='sensei'&&!activeSensei(g,seat))reason='Alternate Namek Dragon Ball 6 disables this Sensei while controlled.';
    else if (g.pendingPower) reason = 'Finish the current power choice first.';
    else if (a.limit === 'combat' && u?.combat === (g.combatId ?? g.turnNumber)) reason =
      'Already used this Combat.';
    else if (a.limit === 'turn' && u?.turn === g.turnNumber) reason = 'Already used this turn.';
    else if (a.limit === 'game' && u?.count >= 1 || a.limit === 'game2' && u?.count >= 2) reason =
      'Already used ' + (a.limit === 'game2' ? 'twice' : 'once') + ' this game.';
    else if (a.when === 'attack' && (g.phase !== 'Combat' || g.pendingAttack || currentActor(g) !== seat))
      reason = 'Use this power during Combat in your Attack Phase.';
    else if (a.when === 'defense' && (!g.pendingAttack || g.pendingAttack.owner === seat || g
        .pendingAttack.resolution)) reason = 'Use this power when defending against an attack.';
    else if (a.key === 'grand-kai' && g.pendingAttack.focused) reason =
      'Focused attacks bypass this prevention.';
    else if (a.when === 'entry' && (g.phase !== 'Combat' || g.combatStarted)) reason =
      'Use this power when entering Combat, before attacks begin.';
    else if (a.when === 'planning' && (!['Planning', 'Non-Combat'].includes(g.phase) || g.turn !== seat))
      reason = 'Use during your Planning Step.';
    else if (a.when === 'anyPlanning' && !['Planning', 'Non-Combat'].includes(g.phase)) reason =
      'Use during either player’s Planning Step.';
    else if (a.when === 'rejuvenation' && g.phase !== 'Rejuvenation') reason = 'Use during Rejuvenation.';
    else if (a.when === 'combat' && (g.phase !== 'Combat' || g.pendingAttack || currentActor(g) !== seat))
      reason = 'Use during Combat outside an opponent’s Attack Phase.';
    if (!reason && crescentCosts.has(a.key) && crescentProtected(g, seat))
      reason = "Hercule's Crescent Punch prevents paying this cost.";
    if (!reason && a.key === 'black-smoke-dragon' && !g.players[1-seat].zones.discard.length)
      reason = 'Your opponent’s discard pile is empty.';
    if (!reason && a.key === 'eternal-dragon' && String(p.alignment || data(mp(p)).alignment).toLowerCase() !== 'hero')
      reason = 'Your MP must be a Hero.';
    if (!reason && a.key === 'giru-sensei' && !p.zones.hand.some(card => isType(card,'Dragon Ball')))
      reason = 'You need a Dragon Ball in hand.';
    if (!reason && a.key === 'orange-rejuvenate' && !p.zones.discard.some(c=>isType(c,'Drill')))
      reason = 'No discarded Drill to rejuvenate.';
    if (!reason && a.key === 'red-trunks' && !p.zones.discard.length) reason =
      'Your discard pile is empty.';
    if (!reason && ['blue-cell', 'black-cell'].includes(a.key) && !p.zones.hand.length) reason =
      'Your hand is empty.';
    if (!reason && a.key === 'black-buu' && !p.zones.hand.some(c => style(c) === 'Black')) reason =
      'A Black Style card in hand is required.';
    if (!reason && a.key === 'blue-summoning' && p.zones.hand.filter(c => style(c) === 'Blue').length < 2)
      reason = 'Two Blue Style cards in hand are required.';
    if (!reason && a.key === 'blue-buu' && !p.zones.discard.some(c => style(c) === 'Blue')) reason =
      'A Blue Style discard is required.';
    if (!reason && a.key === 'orange-buu' && !p.zones.drills.some(c => style(c) === 'Orange' &&
        !protectedDrills(g, seat, c))) reason = 'An Orange Drill you can discard is required.';
    if (!reason && a.key === 'blue-destruction' && !p.zones.noncombat.some(c => style(c) === 'Blue'))
      reason = 'A Blue Setup in play is required.';
    if (!reason && a.key === 'orange-aura' && !p.zones.allies.length) reason =
    'You need an Ally in play.';
    return {
      ...a,
      reason,
      previousUse: c.lastPowerVersion || 0
    };
  });
  const red = c.id === 'trunks-144-red-style-mastery',
    top = p.zones.discard.at(-1),
    gain = top && style(top) === 'Red' ? 2 : 1;
  return {
    actions,
    note: entry.note || (entry.actions.length ? 'Choose a power. Its effects and choices resolve automatically.' : c.id ===
      'majin-buu-138-elder-kai-sensei' ?
      'This Sensei has no printed power. Its Sensei Deck capacity still applies.' :
      'This card’s constant and triggered effects apply automatically.'),
    ...(red ? {
      ...actions[0],
      costUid: top?.uid,
      gain,
      note: top ? 'Banish ' + name(top) + ' to gain ' + gain +
        ' anger. Once per Combat, in place of an attack.' : 'Your discard pile is empty.'
    } : {})
  };
}
export function activateTablePower(g, seat, a) {
  const zone = a.from || 'mastery',
    p = g.players[seat],
    c = p[zone];
  require(['mastery', 'sensei'].includes(zone) && c?.uid === a.uid, 'Choose your own Mastery or Sensei.');
  require(a.previousUse === (c.lastPowerVersion || 0), 'This power activation has already been processed.');
  const plan = powerPlan(g, seat, zone),
    power = plan?.actions.find(x => x.key === (a.key || plan.actions[0]?.key));
  require(power && !power.reason, power?.reason || 'This card has no activated power.');
  if (power.key === 'red-trunks') require(a.costUid === p.zones.discard.at(-1)?.uid,
    'The top discard changed. Check the Mastery again.');
  enqueuePower(g, {
    key: power.key,
    owner: seat,
    source: source(g, seat, zone),
    limit: power.limit,
    ...(power.ops ? {ops:structuredClone(power.ops)} : {}),
    consume: power.when === 'attack',
    context: {
      attackVersion: g.pendingAttack?.version
    }
  });
  drainPowers(g);
}
export function enqueuePower(g, job) {
  (g.powerQueue || (g.powerQueue = [])).push({
    ...job,
    answers: {},
    done: {},
    context: job.context || {}
  });
}
export function takePowerChoice(g, seat, a) {
  const q = g.pendingPower;
  require(q && q.id === a.id && q.seat === seat, 'This power choice is no longer yours to resolve.');
  require(Array.isArray(a.values) && new Set(a.values).size === a.values.length && a.values.length >= q.min &&
    a.values.length <= q.max, 'Choose the required number of different cards.');
  require(a.values.every(v => q.options.some(o => o.value === v && !o.disabled)), 'Choose only eligible cards.');
  if (q.distinctNames) require(new Set(a.values.map(v => q.options.find(o => o.value === v).label)).size === a
    .values.length, 'Choose cards with different titles.');
  q.job.answers[q.key] = a.values;
  delete g.pendingPower;
  return q.job;
}
export function resolvePowerChoice(g, seat, a) {
  drainPowers(g, takePowerChoice(g, seat, a));
}
export function publicPowerChoice(g, seat) {
  const q = g.pendingPower;
  if (!q) return null;
  return {
    id: q.id,
    owner: q.job.owner,
    chooser: q.seat,
    sourceName: q.seat!==seat && q.job.source.zone==='deck' ? 'Life Deck' :
      q.seat!==seat && q.job.source.zone==='senseiDeck' ? 'Sensei Deck' : name(q.job.source),
    sourceType: q.job.source.zone,
    manual:!!q.manual,
    ...(q.ruling ? {ruling:true} : {}),
    canDraw: !!q.job.confirm && q.job.key !== 'saiyan-cell' && q.seat === seat,
    ...(q.seat === seat ? {
      prompt: q.prompt,
      min: q.min,
      max: q.max,
      options: q.options,
      distinctNames: q.distinctNames,
      ...(q.shuffle ? {shuffle:true} : {}),
      ...(q.job.key==='draw-order'?{drawOrder:true}:{}),
      ...(q.ordered?{ordered:true}:{})
    } : {
      prompt: 'Waiting for ' + g.players[q.seat].name + (q.job.key==='draw-order' ? ' to arrange their draw.' : ' to resolve this power.')
    })
  };
}
export function drainPowers(g, resume = null) {
  if (g.pendingPower) return;
  let job = resume || g.powerQueue?.shift();
  while (job) {
    if (!runPower(g, job)) return;
    returnAfterUse(g, job);
    if (g.status === 'finished') {
      g.powerQueue = [];
      return;
    }
    job = g.powerQueue?.shift();
  }
}

// Describe zone changes without naming hidden cards or private choices.
function describeMoves(g, job, moves) {
  const zones = {deck:'Life Deck', hand:'Hand', discard:'Discard', removed:'Banished',
    noncombat:'Setups', senseiDeck:'Sensei Deck', dragonballs:'Dragon Balls'};
  const counts = new Map();
  for (const {owner, from, to} of moves) {
    const route = (owner === job.owner ? '' : g.players[owner].name + ' · ') +
      (zones[from] || from) + ' → ' + (zones[to] || to);
    counts.set(route, (counts.get(route) || 0) + 1);
  }
  return Array.from(counts, ([route, n]) => route + ' (' + n + ')').join(' · ');
}

// A card may leave play before the notice appears. Keep just the public
// fields cardImage needs to reconstruct its artwork.
function triggerSource({id, image, backerId, backerTokui}) {
  if (backerId) return {id, backerId, backerTokui};
  return image && image !== byId.get(id)?.image ? {id, image} : {id};
}

// The animation event batches a whole action. Keep each triggered card's
// public result separate, even when the defender's draw replaces that event.
function runTriggeredEffect(g, job) {
  const version = g.version + 1;
  const before = g.lastTableEffect?.version === version && g.lastTableEffect.type === 'mastery'
    ? g.lastTableEffect : null;
  const moves = before?.moves.length || 0, counters = before?.counters.length || 0;
  const previousDetail = before?.detail || '';
  const complete = runCardEffectJob(g, job);
  const effect = g.lastTableEffect;
  if (effect?.version !== version || effect.type !== 'mastery' ||
      job.source.faceDown || privateZones.has(job.source.zone)) return complete;
  const detail = effect.detail.slice(previousDetail.length).trim();
  const changes = effect.counters.slice(counters).filter(c => c.before !== c.after);
  const moved = effect.moves.slice(moves);
  // Offering or skipping a power does not activate it. A resumed job may
  // have already announced its first result before pausing for a choice.
  if (!detail && !changes.length && !moved.length) return complete;
  once(job, 'notified', () => {
    if (g.lastTriggers?.version !== version) g.lastTriggers = {version, notices: []};
    const results = changes.map(({owner, counter, before, after}) =>
      (owner === job.owner ? '' : g.players[owner].name + ' ') +
      (after > before ? '+' : '') + (after - before) + ' ' + counter);
    if (detail) results.push(detail);
    else if (moved.length) results.push(describeMoves(g, job, moved));
    g.lastTriggers.notices.push({owner: job.owner, trigger: job.trigger,
      sourceName: name(job.source), source: triggerSource(job.source), detail: results.join(' · ')});
  });
  // Keep the combined animations, but suppress duplicate power notices
  // even when this job resumes in a new action after a choice.
  if (before) effect.detail = previousDetail;
  else effect.triggered = true;
  return complete;
}

function runPower(g, job) {
  if(job.kind==='cardEffect')return job.trigger ? runTriggeredEffect(g, job) : runCardEffectJob(g,job);
  const seat = job.owner,
    p = g.players[seat],
    other = 1 - seat,
    q = g.players[other],
    ctx = job.context;
  if (job.confirm && !job.done.confirm) {
    const options = [{
        value: 'yes',
        label: 'Use power'
      }, ...(job.optional ? [{
        value: 'no',
        label: 'Skip this time'
      }] : [])],
      r = choose(g, job, 'confirm', job.prompt || 'When entering Combat: ' + name(job.source) +
        '. Resolve this power before attacks begin.', options);
    if (r === null) return false;
    job.done.confirm = true;
    if (r[0] === 'no') return true;
  }
  if (job.ops) {
    if (!runCardEffectJob(g,job)) return false;
    markUse(g,job);
    return true;
  }
  const hasKey = key => job.key === key;
  switch (job.key) {
    case 'red-trunks': {
      const c = p.zones.discard.at(-1);
      require(c, 'Your discard pile is empty.');
      markUse(g, job);
      const gain = style(c) === 'Red' ? 2 : 1;
      moveForPower(g, job, seat, 'discard', 'removed', c);
      event(g, job).banished = {
        uid: c.uid,
        id: c.id,
        name: name(c)
      };
      changeAnger(g, job, seat, gain);
      note(g, job, 'Banished ' + name(c) + ' for ' + gain + ' anger.');
      break;
    }
    case 'namekian-trunks': {
      const c = p.zones.discard[0];
      markUse(g, job);
      if (c) {
        const styled = style(c) === 'Namekian';
        moveForPower(g, job, seat, 'discard', 'hand', c);
        if (styled) gainStages(g, job, seat, 0, {
          full: true
        });
        note(g, job, 'Drew the bottom discard' + (styled ? ' and raised the MP to full power.' : '.'));
      }
      break;
    }
    case 'saiyan-trunks':
    case 'namekian-world':
    case 'saiyan-world': {
      once(job, 'draw', () => {
        markUse(g, job);
        const c = drawCards(g, job, seat, 1, hasKey('namekian-world'))[0];
        ctx.card = c ? {
          uid: c.uid,
          id: c.id
        } : null;
        if (hasKey('saiyan-world')) state(p).firstAttackPrevention = {
          combat: g.combatId ?? g.turnNumber,
          stages: 4,
          life: 0
        };
      });
      const c = ctx.card && p.zones.hand.find(c => c.uid === ctx.card.uid);
      if (c && style(c) === (hasKey('namekian-world') ? 'Namekian' : 'Saiyan')) {
        const reveal = yesNo(g, job, 'reveal', 'Reveal ' + name(c) + ' for the additional effect?');
        if (reveal === null) return false;
        if (reveal) {
          note(g, job, 'Revealed ' + name(c) + '.');
          event(g, job).revealed = {
            id: c.id,
            name: name(c),
            image: c.image
          };
          if (hasKey('saiyan-trunks')) gainStages(g, job, other, -4);
          else if (hasKey('namekian-world')) drawCards(g, job, seat, 1, true);
          else state(p).firstAttackPrevention.life = 4;
        }
      }
      break;
    }
    case 'saiyan-cell': {
      markUse(g, job);
      const c = p.zones.deck[0];
      if (c) {
        const styled = style(c) === 'Saiyan';
        moveForPower(g, job, seat, 'deck', 'discard', c);
        drawCards(g, job, seat, styled ? 2 : 1);
      }
      break;
    }
    case 'red-cell': {
      markUse(g, job);
      const c = p.zones.discard.at(-1);
      if (c) {
        state(p).physicalBonus = {
          combat: g.combatId ?? g.turnNumber,
          value: style(c) === 'Red' ? 3 : 1
        };
        moveForPower(g, job, seat, 'discard', 'removed', c);
        note(g, job, 'Physical attacks gain +' + state(p).physicalBonus.value + ' stages this Combat.');
      }
      break;
    }
    case 'namekian-cell': {
      markUse(g, job);
      const c = p.zones.discard.at(-1);
      if (c) {
        const styled = style(c) === 'Namekian';
        moveForPower(g, job, seat, 'discard', 'deck', c);
        shuffle(g, seat);
        if (styled) drawCards(g, job, seat, 1);
      }
      break;
    }
    case 'grand-kai': {
      const attack = g.pendingAttack;
      require(attack && attack.owner === other && attack.version === ctx.attackVersion && !attack.resolution,
        'This attack has already been answered.');
      markUse(g, job);
      g.powerDefense = {
        owner: seat,
        attackVersion: attack.version,
        outcome: 'reduced',
        label: name(job.source),
        reduction: {mode: 'by', unit: 'stages', value: 2}
      };
      break;
    }
    case 'blue-cell':
    case 'blue-summoning':
    case 'blue-buu': {
      const attack = g.pendingAttack;
      require(attack && attack.owner === other && attack.version === ctx.attackVersion && !attack.resolution,
        'This attack has already been answered.');
      const banish = hasKey('blue-buu'),
        zone = banish ? 'discard' : 'hand',
        cards = p.zones[zone].filter(c => hasKey('blue-cell') || style(c) === 'Blue'),
        count = hasKey('blue-summoning') ? 2 : 1;
      const chosen = pick(g, job, 'cost', banish ?
        'Choose Blue discards to banish. Each prevents 2 life cards.' : 'Choose ' + count + ' card' + (
          count === 1 ? '' : 's') + ' to discard.', cards, {
          min: count,
          max: banish ? cards.length : count
        });
      if (chosen === null) return false;
      require(chosen.length >= count, 'The required cards are no longer available.');
      markUse(g, job);
      const blue = chosen.some(c => style(c) === 'Blue');
      for (const c of chosen) moveForPower(g, job, seat, zone, banish ? 'removed' : 'discard', c);
      if (hasKey('blue-cell') && blue) changeAnger(g, job, other, -2);
      const effective = !attack.focused && !attack.unstoppable && !attack.restricted;
      g.powerDefense = {
        owner: seat,
        attackVersion: attack.version,
        outcome: banish ? (attack.focused ? 'effect' : 'reduced') : effective ? 'blocked' : 'effect',
        label: name(job.source),
        ...(banish ? {
          reduction: {
            mode: 'by',
            unit: 'life',
            value: 2 * chosen.length
          }
        } : {})
      };
      break;
    }
    case 'black-cell': {
      const c = pick(g, job, 'cost', 'Choose a card to discard.', p.zones.hand);
      if (c === null) return false;
      
  once(job, 'cost', () => {
        require(c[0], 'The cost is no longer in your hand.');
        markUse(g, job);
        ctx.black = style(c[0]) === 'Black';
        moveForPower(g, job, seat, 'hand', 'discard', c[0]);
      });
      if (q.zones.hand.length) {
        if (ctx.black) {
          const limit = 4294967296 - 4294967296 % q.zones.hand.length;
          let n;
          do {
            n = crypto.getRandomValues(new Uint32Array(1))[0];
          } while (n >= limit);
          moveForPower(g, job, other, 'hand', 'discard', q.zones.hand[n % q.zones.hand.length]);
        } else {
          const selected = pick(g, job, 'opponent', 'Choose a card to discard for Black Style Mastery.', q
            .zones.hand, {
              seat: other
            });
          if (selected === null) return false;
          for (const c of selected) moveForPower(g, job, other, 'hand', 'discard', c);
        }
      }
      break;
    }
    case 'east-kai':
      markUse(g, job);
      gainStages(g, job, seat, 0, {
        full: true
      });
      note(g, job, 'Raised the Main Personality to full power.');
      break;
    case 'north-kai':
      markUse(g, job);
      q.masteryDisabledTurn = g.turnNumber;
      note(g, job, q.name + ' cannot use their Mastery for the rest of this turn.');
      break;
    case 'supreme-kai': {
      const styled = p.zones.discard.filter(c => style(c) && style(c) !== 'Freestyle');
      const chosen = pick(g, job, 'styled', 'Choose up to 5 styled cards to shuffle into your Life Deck.',
        styled, {min: 0, max: 5});
      if (chosen === null) return false;
      markUse(g, job);
      for (const c of chosen) moveForPower(g, job, seat, 'discard', 'deck', c);
      if (chosen.length) shuffle(g, seat);
      break;
    }
    case 'south-kai': {
      const cards = p.zones.deck.filter(c => personalityMetadata(c).level === 1 && !data(c).gtHiTech && !
        /Hi-Tech/.test(data(c).rarity || '') && personalityCharacter(c) !== personalityCharacter(mp(p)) && !
        p.zones.allies.some(a => personalityCharacter(a) === personalityCharacter(c)));
      const chosen = pick(g, job, 'ally', 'Search for a Level 1 Ally.', cards, {
        min: 0,
        max: 1
      });
      if (chosen === null) return false;
      markUse(g, job);
      for (const c of chosen) {
        moveForPower(g, job, seat, 'deck', 'allies', c);
        c.stages = Math.min(3, maximum(c));
      }
      shuffle(g, seat);
      break;
    }
    case 'west-kai': {
      const cards = q.zones.drills.filter(c => !protectedDrills(g, other, c)),
        chosen = pick(g, job, 'drills', 'Choose up to two opposing Drills to discard.', cards, {
          min: 0,
          max: 2
        });
      if (chosen === null) return false;
      markUse(g, job);
      for (const c of chosen) moveForPower(g, job, other, 'drills', 'discard', c);
      break;
    }
    case 'black-buu': {
      const c = pick(g, job, 'cost', 'Choose a Black card to discard.', p.zones.hand.filter(c => style(c) ===
        'Black'));
      if (c === null) return false;
      const target = choose(g, job, 'target', 'Choose the Main Personality that gains 6 stages.', g.players
        .map((p, i) => ({
          value: String(i),
          label: p.name + ' · ' + name(mp(p))
        })));
      if (target === null) return false;
      require(c[0], 'The Black card is no longer available.');
      markUse(g, job);
      moveForPower(g, job, seat, 'hand', 'discard', c[0]);
      changeAnger(g, job, seat, 1);
      gainStages(g, job, Number(target[0]), 6);
      break;
    }
    case 'orange-buu': {
      const c = pick(g, job, 'cost', 'Choose your Orange Drill to discard.',
        p.zones.drills.filter(c => style(c) === 'Orange' && !protectedDrills(g, seat, c)));
      if (c === null) return false;
      
  once(job, 'cost', () => {
        require(c[0], 'An Orange Drill is required.');
        markUse(g, job);
        moveForPower(g, job, seat, 'drills', 'discard', c[0]);
      });
      const eligible = validDrills(g, seat, p.zones.deck).filter(drill => {
        try { validateCardPlacement(g, seat, drill); return true; }
        catch { return false; }
      });
      const found = pick(g, job, 'search', 'Search for two Drills with different names.', eligible, {
        min: 0,
        max: 2,
        distinctNames: true
      });
      if (found === null) return false;
      for (const c of found) {
        require(validDrills(g, seat, [c]).length, 'Choose Drills from the same Style, or Freestyle Drills.');
        validateCardPlacement(g, seat, c);
        moveForPower(g, job, seat, 'deck', 'drills', c);
        queuePassiveTriggers(g, seat, 'onPlay', {playedCard:c});
      }
      shuffle(g, seat);
      break;
    }
    case 'orange-rejuvenate': {
      markUse(g, job);
      const c = [...p.zones.discard].reverse().find(c => isType(c, 'Drill'));
      if (c) moveForPower(g, job, seat, 'discard', 'deck', c, {
        bottom: true
      });
      break;
    }
    case 'freestyle-buu': {
      const c = pick(g, job, 'cost', 'Choose a Named card matching your MP to discard.', p.zones.hand.filter(
        c => matchingNamed(p, c)), {
        min: 0,
        max: 1
      });
      if (c === null) return false;
      if (!job.done.cost && !c.length) return true;
      
  once(job, 'cost', () => {
        markUse(g, job);
        moveForPower(g, job, seat, 'hand', 'discard', c[0]);
      });
      const found = pick(g, job, 'search', 'Search for a Named card matching your MP.', p.zones.deck.filter(
        c => matchingNamed(p, c)), {
        min: 0,
        max: 1
      });
      if (found === null) return false;
      for (const c of found) {
        event(g, job).revealed = {
          id: c.id,
          name: name(c),
          image: c.image
        };
        note(g, job, 'Revealed ' + name(c) + ' from the search.');
        moveForPower(g, job, seat, 'deck', 'hand', c);
      }
      shuffle(g, seat);
      note(g, job, 'Searched the Life Deck for a matching Named card and shuffled.');
      break;
    }
    case 'freestyle-world': {
      
  once(job, 'cost', () => {
        markUse(g, job);
        const c = p.zones.discard.at(-1);
        ctx.named = c && matchingNamed(p, c);
        if (c) moveForPower(g, job, seat, 'discard', 'removed', c);
      });
      if (ctx.named) {
        const names = [...new Set(catalog.filter(c => c.type !== 'Dragon Ball').map(c => c.name))].sort().map(
            n => ({
              value: n,
              label: n
            })),
          selected = choose(g, job, 'name', 'Name a non-Dragon Ball card.', names);
        if (selected === null) return false;
        once(job, 'named', () => note(g, job, 'Named ' + selected[0] + '.'));
        const copies = q.zones.deck.filter(c => name(c) === selected[0]),
          found = pick(g, job, 'copy', 'Search your Life Deck for ' + selected[0] + ' to discard.', copies, {
            seat: other
          });
        if (found === null) return false;
        for (const c of found) moveForPower(g, job, other, 'deck', 'discard', c);
        shuffle(g, other);
      }
      break;
    }
    case 'blue-destruction': {
      const c = pick(g, job, 'cost', 'Choose a Blue Setup to discard.', p.zones.noncombat.filter(c => style(
        c) === 'Blue'));
      if (c === null) return false;
      const targets = [...q.zones.noncombat, ...q.zones.drills.filter(c => !protectedDrills(g, other, c))],
        target = pick(g, job, 'target', 'Choose an opposing Setup or Drill.', targets);
      if (target === null) return false;
      require(c[0] && target[0], 'Choose both a Blue Setup and an opposing card.');
      markUse(g, job);
      moveForPower(g, job, seat, 'noncombat', 'discard', c[0]);
      moveForPower(g, job, other, q.zones.drills.includes(target[0]) ? 'drills' : 'noncombat', 'discard',
        target[0]);
      break;
    }
    case 'orange-aura': {
      const chosen = pick(g, job, 'ally', 'Choose an Ally to control Combat until your next Attack Phase.', p
        .zones.allies);
      if (chosen === null) return false;
      require(chosen[0], 'Choose an Ally in play.');
      markUse(g, job);
      state(p).allyControl = {
        uid: chosen[0].uid,
        combat: g.combatId ?? g.turnNumber,
        sequence: g.combatSequence || 0
      };
      note(g, job, name(chosen[0]) + ' controls Combat until your next Attack Phase.');
      break;
    }
    case 'bulma-sensei-start': {
      const inspect = yesNo(g, job, 'inspect', 'Look through your opponent’s Life Deck after Sensei swaps?');
      if (inspect === null) return false;
      if (!inspect) break;
      const deck = q.zones.deck;
      const options = cardOptions(deck).map((option, i) =>
        isType(deck[i], 'Dragon Ball') || data(deck[i]).starburst ? {...option, disabled:true} : option);
      const selected = choose(g, job, 'cards',
        'Discard up to four cards with different titles. Dragon Balls and Starburst cards cannot be chosen.',
        options, {min:0, max:4, distinctNames:true});
      if (selected === null) return false;
      for (const uid of selected) moveForPower(g, job, other, 'deck', 'discard', deck.find(c => c.uid === uid));
      shuffle(g, other);
      break;
    }
    case 'red-mentor-start': {
      const eligible = p.zones.senseiDeck.filter(card => style(card) === 'Red');
      const selected = pick(g, job, 'cards', 'Discard up to five Red Style cards with different titles from your Sensei Deck.', eligible,
        {min:0, max:5, distinctNames:true});
      if (selected === null) return false;
      for (const card of selected) moveForPower(g, job, seat, 'senseiDeck', 'discard', card);
      break;
    }
    case 'orange-technique': {
      const chosen = pick(g, job, 'drill', 'Search for an Orange Drill to start the game.', p.zones.deck
        .filter(c => isType(c, 'Drill') && style(c) === 'Orange'), {
          min: 0,
          max: 1
        });
      if (chosen === null) return false;
      for (const c of chosen) moveForPower(g, job, seat, 'deck', 'drills', c);
      shuffle(g, seat);
      break;
    }
    case 'black-world-hit': {
      const targets = g.players.flatMap((player, i) => [...player.zones.drills.filter(c =>
        !protectedDrills(g, i, c)), ...(ctx.blackPhysical ? player.zones.noncombat : [])
        ].map(c => ({
          value: i + ':' + c.uid,
          label: player.name + ' · ' + name(c),
          card: {
            id: c.id,
            name: name(c),
            image: c.image
          }
        }))),
        selected = choose(g, job, 'target', 'Choose a Drill' + (ctx.blackPhysical ? ' or Setup' : '') +
          ' to discard.', targets);
      if (selected === null) return false;
      if (selected.length) {
        const [owner, uid] = selected[0].split(':'), player = g.players[Number(owner)], zone = player.zones
          .drills.some(c => c.uid === uid) ? 'drills' : 'noncombat';
        moveForPower(g, job, Number(owner), zone, 'discard', player.zones[zone].find(c => c.uid === uid));
      }
      break;
    }
    case 'black-energetic-rejuvenation': {
      const chosen = pick(g, job, 'discard', 'Choose a card to discard for Black Energetic Mastery.', q.zones
        .hand, {
          seat: other
        });
      if (chosen === null) return false;
      for (const c of chosen) moveForPower(g, job, other, 'hand', 'discard', c);
      break;
    }
    case 'capture':
      if (!capture(g, job, 'capture', !!ctx.optional)) return false;
      break;
    case 'red-rush': {
      const take = yesNo(g, job, 'recover', 'Put ' + ctx.card.name +
        ' into your hand instead of your Life Deck?');
      if (take === null) return false;
      const c = p.zones.deck.find(c => c.uid === ctx.card.uid);
      if (take && c) {
        moveForPower(g, job, seat, 'deck', 'hand', c);
        state(p).redRushEffect = ctx.effectId;
      }
      break;
    }
    case 'gt-advance': {
      let cost = 10;
      if (activeSensei(g, seat) === 'shadow-dragon-234-vegeta-sensei') {
        const reduced = p.zones.discard.length < 10 || yesNo(g, job, 'vegeta-discount', 'Use Vegeta Sensei to banish six cards instead of ten?');
        if (reduced === null) return false;
        if (reduced) cost = 6;
      }
      const chosen = pick(g, job, 'cost', 'Choose ' + cost + ' discards to advance your MP.', p.zones.discard, {min:cost, max:cost});
      if (chosen === null) return false;
      require(chosen.length === cost, 'Choose the required number of discards.');
      for (const c of chosen) moveForPower(g, job, seat, 'discard', has(g, seat,
        'baby-239-saiyan-supreme-mastery') && style(c) === 'Saiyan' ? 'deck' : 'removed', c, {
        bottom: true
      });
      state(p).ascendedTurn = g.turnNumber;
      levelUp(g, job, seat, {
        gt: true
      });
      break;
    }
    case 'attack-setup':
      return setupAttack(g, job);
    default:
      throw new Error('This power has not been audited.');
  }
  return true;
}
export function controlledPersonality(g, seat) {
  const p = g.players[seat],
    control = readState(p).allyControl;
  return control && control.combat === (g.combatId ?? g.turnNumber) && (control.forced || p.stages<=1 || has(g,seat,'baby-220-orange-aura-mastery') || ballEffect(g,seat,'ally4') && p.stages<=4) ? p.zones.allies.find(c => c.uid ===
    control.uid) || mp(p) : mp(p);
}
// Current PUR includes permanent Mastery changes; printed PUR X copies the opposing printed rating.
export function personalityPur(g,seat,c=controlledPersonality(g,seat)) {
 let value=c?.pur;
 if(value==='X'){const other=mp(g.players[1-seat]);value=other.backerId?other.pur:data(other).pur??other.pur;}
 return value!==null&&value!==undefined&&Number.isFinite(Number(value))?Number(value)+(has(g,seat,'baby-220-orange-aura-mastery')?2:0)+cardPurBonus(g,seat,c):null;
}
export function concealedMaskedAttack(g, attack) {
  if (!has(g,attack.owner,'shadow-dragon-167-black-concealed-mastery')) return false;
  const card = data({id:attack.cardId});
  return card.style === 'Freestyle' || /(?:^|[.!?]\s+)(?:Ability\.\s+)?Masked(?:[.!?]| (?:physical|energy) attack)/i.test(card.rules || '');
}
export function tableDamageModifiers(g, attack) {
  const seat = attack.owner,
    p = g.players[seat],
    id = activeMastery(g, seat),
    c = data({
      id: attack.cardId
    }),
    s = c.style,
    energy = attack.type === 'energy';
  let stages = 0,
    life = 0;
  if (id === 'trunks-145-black-style-mastery') {
    stages += s === 'Black' ? 2 : 1;
    life += s === 'Black' ? 2 : 1;
  }
  if (id === 'trunks-146-orange-style-mastery' && energy && (s === 'Orange' || attack.from !== 'allies' && controlledPersonality(g,
      seat) === mp(p) && attack.orangeChoice !== 'cost')) life++;
  if (['cell-140-orange-style-mastery', 'world-games-120-blue-style-mastery'].includes(id) && energy) life++;
  if (id === 'world-games-142-orange-style-mastery' && !energy) {
    stages += 2;
    const bonus = readState(p).orangeHits?.combat === (g.combatId ?? g.turnNumber) ? readState(p).orangeHits
      .value : 0;
    if (/stages?/.test(attack.damage)) stages += bonus;
    else life += bonus;
  }
  if (id === 'cell-131-red-style-mastery' && !energy && readState(p).physicalBonus?.combat === (g.combatId ??
      g.turnNumber)) stages += readState(p).physicalBonus.value;
  if (id === 'majin-buu-128-blue-style-mastery' && s === 'Blue' && !energy) life += 2;
  if (id === 'baby-197-blue-destruction-mastery' && s === 'Blue' && energy) life += 4;
  if (id === 'baby-229-red-rush-mastery' && s === 'Red') stages += p.zones.hand.length;
  if (id === 'baby-230-red-blazing-mastery' && s === 'Red') life += p.zones.dragonballs.length;
  if (id === 'baby-238-saiyan-blitz-mastery' && s === 'Saiyan') stages += 2;
  if (concealedMaskedAttack(g,attack)) life += 3;
  return {
    stages,
    life,
    name: p.mastery && name(p.mastery)
  };
}
export function tablePrevention(g, attack) {
  const seat = 1 - attack.owner,
    p = g.players[seat];
  if (activeMastery(g, seat) !== 'world-games-148-saiyan-style-mastery' || !attack.firstAgainst || attack
    .focused) return [];
  return [{
    mode: 'by',
    unit: 'stages',
    value: 4,
    name: name(p.mastery)
  }, {
    mode: 'by',
    unit: 'life',
    value: readState(p).firstAttackPrevention?.combat === (g.combatId ?? g.turnNumber) ? readState(p)
      .firstAttackPrevention.life : 0,
    name: name(p.mastery)
  }];
}
export function masteryBanishesDamage(g, attack) {
  return has(g, attack.owner, 'baby-187-black-science-mastery') && data({
    id: attack.cardId
  }).style === 'Black';
}
export function blackFocusedDefense(g, seat, c, zone) {
  return has(g, seat, 'majin-buu-126-black-style-mastery') && style(c) === 'Black' && zone !== 'drills' && !
    isType(c, 'Drill');
}
export function tableAttackRestrictions(g, seat, c) {
  const p = g.players[seat],
    controller = controlledPersonality(g, seat);
  if (controller !== mp(p) && /Personality/.test(data(c).type)) require(c.uid === controller.uid,
    'The Ally controlling Combat must perform the Personality power.');
  if (g.combatActor !== undefined) require(currentActor(g) === seat,
  'It is the other player’s Attack Phase.');
  if (readState(p).noPhysicalTurn === g.turnNumber && readState(p).noPhysicalSequence === (g.combatSequence ||
      0)) require(data(c).type !== 'Physical Combat',
    'Orange Style Mastery prevents Physical Combat cards during this Attack Phase.');
}

function printedCost(c) {
  const d = data(c);
  if (d.printedCost !== null && d.printedCost !== undefined && Number.isFinite(Number(d.printedCost)))
  return Math.max(0, Number(d.printedCost));
  const m = cardRules(c).match(/(?:physical|energy) attack costing (\d+) (?:power )?stages?/i);
  return m ? Number(m[1]) : 0;
}
// Shared with the read-only availability view. Orange's optional discount counts
// as an available payment route; the actual choice remains with the player.
export function attackStageCost(g, seat, c, actor, energy, orangeDiscount = false) {
  const p = g.players[seat], id = activeMastery(g, seat), base = printedCost(c);
  let cost = base;
  if (id === 'trunks-146-orange-style-mastery' && energy &&
      (data(c).style === 'Orange' || actor === mp(p) && orangeDiscount)) cost = Math.max(Math.min(base, 1), base - 1);
  if (id === 'baby-197-blue-destruction-mastery' && energy && data(c).style === 'Blue') cost = Math.max(0, base - 1);
  if (energy && p.zones.drills.some(c => !c.faceDown && c.id === 'frieza-072-black-energy-stamina-drill' && !isNamedByGuard(g,c))) cost = 1;
  return cost;
}
export function prepareAttackPowers(g, seat, attack, c) {
  g.combatStarted = true;
  g.combatPasses = 0;
  g.attacksThisCombat ||= {};
  attack.firstAgainst = g.attacksThisCombat[1 - seat] !== (g.combatId ?? g.turnNumber);
  g.attacksThisCombat[1 - seat] = g.combatId ?? g.turnNumber;
  if (has(g, seat, 'shadow-dragon-208-orange-pinpoint-mastery')) attack.orangePinpoint = true;
  attack.performerUid = controlledPersonality(g, seat)?.uid;
  enqueuePower(g, {
    key: 'attack-setup',
    owner: seat,
    source: {
      ...c,
      owner: seat,
      zone: attack.from
    },
    context: {
      attackVersion: attack.version
    }
  });
  drainPowers(g);
}

function setupAttack(g, job) {
  const seat = job.owner,
    p = g.players[seat],
    other = 1 - seat,
    attack = g.pendingAttack;
  require(attack?.version === job.context.attackVersion, 'The attack changed.');
  const id = activeMastery(g, seat),
    c = data({
      id: attack.cardId
    }),
    s = c.style,
    energy = attack.type === 'energy',
    actor = attack.from === 'allies' ? p.zones.allies.find(c => c.uid === attack.uid) : controlledPersonality(
      g, seat),
    base = printedCost(job.source);
  let cost = base;
  if (id === 'trunks-146-orange-style-mastery' && energy) {
    if (s === 'Orange') cost = Math.max(Math.min(base, 1), base - 1);
    else if (actor === mp(p)) {
      const options = [{
          value: 'damage',
          label: '+1 life card of damage'
        }, {
          value: 'cost',
          label: 'Cost 1 less stage (minimum 1)'
        }].filter(o => p.stages >= (o.value === 'cost' ? Math.max(Math.min(base, 1), base - 1) : base)),
        selected = choose(g, job, 'orange', 'Choose Orange Style Mastery’s benefit for this energy attack.',
          options);
      if (selected === null) return false;
      require(selected.length, 'Not enough power stages to pay this attack’s cost.');
      attack.orangeChoice = selected[0];
      if (attack.orangeChoice === 'cost') cost = Math.max(Math.min(base, 1), base - 1);
    }
  }
  cost = attackStageCost(g, seat, job.source, actor, energy, attack.orangeChoice === 'cost');
  once(job, 'cost', () => {
    const available = actor === mp(p) ? p.stages : actor.stages;
    require(available >= cost, 'Not enough power stages to pay this attack’s cost.');
    if (cost) {
      if (actor === mp(p)) {
        p.stages -= cost;
        p.power = null;
      } else actor.stages -= cost;
      attack.paidStages = cost;
      note(g, job, 'Paid ' + cost + ' power stage' + (cost === 1 ? '' : 's') + '.');
    }
  });
  if (p.mastery) job.source = source(g, seat);
  once(job, 'initial', () => {
    if (id === 'world-games-147-red-style-mastery' && energy) changeAnger(g, job, other, -1);
    if (id === 'majin-buu-146-saiyan-style-mastery' && s === 'Saiyan') {
      changeAnger(g, job, seat, 1);
      gainStages(g, job, seat, 3);
    }
    if (id === 'baby-238-saiyan-blitz-mastery' && s === 'Saiyan' && /Saiyan Heritage only/i.test(c
        .rules || '')) state(g.players[other]).skipNextAttack = true;
  });
  if (id === 'majin-buu-144-red-style-mastery' && s === 'Red' && p.zones.deck.length && !crescentProtected(g, seat)) {
    const focused = yesNo(g, job, 'focused',
      'Discard your top Life Deck card to make this Red attack focused?');
    if (focused === null) return false;
    if (focused) {
      moveForPower(g, job, seat, 'deck', 'discard', p.zones.deck[0]);
      attack.focused = true;
      attack.label = 'Focused ' + attack.type + ' attack';
      note(g, job, 'The attack is focused.');
    }
  }
  return true;
}
export function afterAttackPowers(g, attack, blocked) {
  afterCardAttack(g,attack,blocked);
  const seat = attack.owner,
    other = 1 - seat,
    p = g.players[seat],
    q = g.players[other],
    id = activeMastery(g, seat),
    c = data({
      id: attack.cardId
    }),
    s = c.style,
    job = {
      owner: seat,
      source: source(g, seat),
      done: {},
      context: {}
    };
  if (blocked) {
    if (id === 'world-games-147-red-style-mastery' && s === 'Red' && attack.type === 'energy') {
      const count = nonDamageProtection(g, other, 'deck', 'discard', job) ? 0 : Math.min(q.zones.deck.length, opposingDiscardCount(g, other, 2));
      for (let i = 0; i < count; i++) moveForPower(g, job, other, 'deck', 'discard', q.zones.deck[0]);
      note(g, job, 'The stopped Red energy attack discarded ' + count + ' Life Deck ' + (count === 1 ? 'card.' : 'cards.'));
    }
  } else {
    if (id === 'trunks-149-blue-style-mastery' && s === 'Blue') changeAnger(g, job, other, -1);
    if (id === cosmicBlue && s === 'Blue') enqueuePower(g, {
      ...job, kind: 'cardEffect', key: 'card-effect',
      ops: [{op: 'angerDirection', target: 'opponent', amount: 1}]
    });
    if (id === 'world-games-120-blue-style-mastery' && s === 'Blue' && attack.type === 'energy') changeAnger(
      g, job, seat, 1);
    if (id === 'world-games-142-orange-style-mastery' && s === 'Orange' && attack.type === 'physical') {
      const old = state(p).orangeHits;
      state(p).orangeHits = {
        combat: g.combatId ?? g.turnNumber,
        value: old?.combat === (g.combatId ?? g.turnNumber) ? old.value + 1 : 1
      };
    }
    if (id === 'cell-140-orange-style-mastery' && s === 'Orange' && attack.type === 'energy') {
      state(q).noPhysicalTurn = g.turnNumber;
      state(q).noPhysicalNext = true;
    }
    if (id === 'world-games-119-black-style-mastery') enqueuePower(g, {
      key: 'black-world-hit',
      owner: seat,
      source: source(g, seat),
      context: {
        blackPhysical: s === 'Black' && attack.type === 'physical'
      }
    });
    if (id === 'majin-buu-139-namekian-style-mastery' && s === 'Namekian') {
      for (const c of [...p.zones.discard.slice(0, 2)]) moveForPower(g, job, seat, 'discard', 'deck', c, {
        bottom: true
      });
      gainStages(g, job, seat, 3);
    }
    if (id === 'baby-230-red-blazing-mastery' && s === 'Red') enqueuePower(g, {
      key: 'capture',
      owner: seat,
      source: source(g, seat),
      context: {}
    });
    const threshold = has(g, other, 'baby-196-blue-summoning-mastery') || ballEffect(g,other,'endurance1capture7') ? 7 : 5;
    if ((attack.resolution?.dealt || 0) >= threshold && q.zones.dragonballs.length) enqueuePower(g, {
      key: 'capture',
      owner: seat,
      source: {
        owner: seat,
        zone: attack.from,
        ...c
      },
      context: {
        optional: true
      }
    });
  }
  advanceAttackPhase(g, seat);
  drainPowers(g);
}
export function advanceAttackPhase(g, previous) {
  if (g.combatActor === undefined) return;
  g.combatSequence = (g.combatSequence || 0) + 1;
  let next = 1 - previous;
  if (state(g.players[next]).skipNextAttack) {
    delete state(g.players[next]).skipNextAttack;
    g.log.push({
      text: g.players[next].name + ' skips their next Attack Phase (Saiyan Blitz Mastery).',
      at: Date.now()
    });
    next = previous;
    g.combatSequence++;
  }
  g.combatActor = next;
  const effects=g.players[next].cardEffects;if(effects?.nextForbiddenAttack){effects.forbiddenAttack=effects.nextForbiddenAttack;effects.forbiddenSequence=g.combatSequence;delete effects.nextForbiddenAttack;}
  if(g.players[next].stages>1)delete state(g.players[next]).allyControl;
  if (state(g.players[next]).noPhysicalNext) {
    delete state(g.players[next]).noPhysicalNext;
    state(g.players[next]).noPhysicalSequence = g.combatSequence;
  }
}
export function afterDefensePowers(g, seat, c, blocked) {
  if (blocked && has(g, seat, 'majin-buu-144-red-style-mastery') && style(c) === 'Red' && !/Banish after use/i
    .test(data(c).rules || '')) {
    const p = g.players[seat],
      zone = ['discard', 'combat'].find(z => p.zones[z].some(x => x.uid === c.uid));
    if (zone) moveForPower(g, {
      owner: seat,
      source: source(g, seat)
    }, seat, zone, 'deck', c, {
      bottom: true
    });
  }
}
export function recordBanishedDamage(g, attack, count) {
  if (!masteryBanishesDamage(g, attack) || !count) return;
  const p = g.players[attack.owner],
    old = state(p).blackBanished;
  state(p).blackBanished = {
    turn: g.turnNumber,
    count: (old?.turn === g.turnNumber ? old.count : 0) + count
  };
}
export function queueEntryMastery(g, seat) {
  const entry = tablePowerRegistry[activeMastery(g, seat)]?.actions.find(a => a.when === 'entry');
  if (entry && !(crescentCosts.has(entry.key) && crescentProtected(g, seat))) enqueuePower(g, {
    key: entry.key,
    owner: seat,
    source: source(g, seat),
    limit: entry.limit,
    confirm: true,
    optional: ['namekian-trunks', 'red-cell', 'freestyle-buu'].includes(entry.key)
  });
}
export function phasePowerTriggers(g, previous) {
  if (g.phase === 'Combat' && previous !== 'Combat') {
    g.combatId = (g.combatId || 0) + 1;
    g.combatActor = g.turn;
    g.combatSequence = 0;
    g.combatStarted = false;
    g.combatPasses = 0;
  }
  if (g.phase === 'Rejuvenation' && previous !== 'Rejuvenation' && has(g, g.turn,
      'baby-188-black-energetic-mastery')) enqueuePower(g, {
    key: 'black-energetic-rejuvenation',
    owner: g.turn,
    source: source(g, g.turn)
  });
  drainPowers(g);
}
export function beginGamePowers(g) {
  // Both players have closed their swap windows. Resolve setup before start-of-game Masteries.
  for (const [seat, player] of g.players.entries()) {
    const invitation=player.zones.senseiDeck.find(c=>c.id==='grand-kai-invitational-gki1-you-re-invited');
    if(invitation)queueCardEffects(g,seat,invitation,'senseiDeck','beforeGame');
    const victorious=player.zones.deck.find(c=>c.id==='scoring-zone-sz5-victorious-drill');
    if(victorious)queueCardEffects(g,seat,victorious,'deck','beforeGame');
    if (activeSensei(g, seat) === 'lost-episodes-151-bulma-sensei' &&
        ['bulma','chi-chi','pan','bulla','mai','android 18','videl'].includes(personalityCharacter(mp(player)))) {
      enqueuePower(g, {key:'bulma-sensei-start', owner:seat, source:source(g, seat, 'sensei')});
    }
  }
  for (let seat = 0; seat < g.players.length; seat++) {
    const p = g.players[seat];
    if (has(g, seat, 'baby-239-saiyan-supreme-mastery')) {
      // New matches prepare level 2 before checking Double Power.
      if (!g.firstPlayer) { p.level = 2; p.stages = Math.min(5, maximum(mp(p))); }
      state(p).noMppv = true;
    }
    if (has(g, seat, 'shadow-dragon-219-red-mentor-mastery')) {
      enqueuePower(g, {key:'red-mentor-start', owner:seat, source:source(g, seat)});
    }
    if (has(g, seat, 'baby-221-orange-technique-mastery')) enqueuePower(g, {
      key: 'orange-technique',
      owner: seat,
      source: source(g, seat)
    });
  }
  drainPowers(g);
}
export function endTurnPowers(g) {
  const seat = g.turn,
    p = g.players[seat],
    count = readState(p).blackBanished;
  if (has(g, seat, 'baby-187-black-science-mastery') && count?.turn === g.turnNumber && count.count >= 5 &&
    readState(p).endCaptureTurn !== g.turnNumber) {
    state(p).endCaptureTurn = g.turnNumber;
    enqueuePower(g, {
      key: 'capture',
      owner: seat,
      source: source(g, seat)
    });
    drainPowers(g);
    return !!g.pendingPower;
  }
  return false;
}
export function afterRejuvenation(g, seat, c) {
  if (has(g, seat, 'majin-buu-146-saiyan-style-mastery') && style(c) === 'Saiyan') {
    const job = {
      owner: seat,
      source: source(g, seat)
    };
    changeAnger(g, job, seat, 2);
    gainStages(g, job, seat, 4);
  }
}
function discardAdvanceCost(g,seat) {
  return activeSensei(g,seat) === 'shadow-dragon-234-vegeta-sensei' ? 6 : 10;
}
export function canAdvanceWithDiscard(g,seat) {
  const p=g.players[seat];
  return g.turn===seat && g.phase==='Power Up' && p.advancement==='discard' &&
    p.level<p.personalities.length && p.zones.discard.length>=discardAdvanceCost(g,seat) &&
    readState(p).ascendedTurn!==g.turnNumber;
}
export function advanceWithDiscard(g, seat) {
  const p = g.players[seat];
  require(g.turn === seat && g.phase === 'Power Up' && p.advancement === 'discard',
    'Use discard advancement in your Power Up Step.');
  const cost = discardAdvanceCost(g,seat);
  require(canAdvanceWithDiscard(g,seat), 'You need ' + cost + ' discards, an available MP level, and an unused advancement this turn.');
  enqueuePower(g, {
    key: 'gt-advance',
    owner: seat,
    source: {
      ...mp(p),
      owner: seat,
      zone: 'mp'
    }
  });
  drainPowers(g);
}
// One shared slot. Keep the card under its controller so replacements
// go to the correct banished pile and both players see the same object.
const fieldName = c => name(c).trim().toLowerCase().replaceAll('’',"'");
export function replaceField(g, seat, card, job = {owner:seat,source:{...card,zone:'location'}}) {
  validateTablePlay(g,seat,card,'location');
  for (const [owner,player] of g.players.entries()) {
    for (const previous of [...player.zones.location]) {
      moveForPower(g,job,owner,'location','removed',previous);
      note(g,job,'Banished ' + name(previous) + ' from the shared field.');
    }
  }
  if (seat === g.turn && ['Planning','Non-Combat'].includes(g.phase)) {
    g.fieldPlayedTurn = g.turnNumber;
    note(g,job,'Skip Combat this turn. Rejuvenation is still available.');
  }
}

export function validateTablePlay(g, seat, c, to, {extraLevel=0,supremeKai=false}={}) {
  const p = g.players[seat];
  if (to === 'location') require(!g.players.some(player =>
    player.zones.location.some(other => fieldName(other) === fieldName(c))),
    'That Battleground or Location is already in play.');
  if (to === 'dragonballs') require(!has(g, seat, 'baby-229-red-rush-mastery'),
    'Red Rush Mastery prevents playing Dragon Balls.');
  if (to === 'allies') {
    require(!requiresFusion(c), 'Only FUSION! can play Gogeta, Super Saiyan 4.');
    const level = personalityMetadata(c).level || 1;
    require(level <= p.level+extraLevel || supremeKai || has(g, seat, 'baby-220-orange-aura-mastery'),
      'This Ally is above your MP’s level.');
    if (g.format) require(!samePersonalityCharacter(c, mp(g.players[1-seat])),
      'An Ally cannot match the opponent’s Main Personality.');
    const ally = personalityCharacter(c);
    const multiple = ally === 'saibaimen' || ally.startsWith('cell jr.');
    if (ally.startsWith('cell jr.')) require(personalityCharacter(mp(p)) === 'cell', 'Cell Jr. requires Cell as your MP.');
    if (multiple) {
      const copies = g.players.flatMap(player => player.zones.allies).filter(a =>
        samePersonalityCharacter(a,c) && personalityMetadata(a).level === level);
      require(copies.length < 3, 'Three copies of this Ally are already in play.');
    } else if (g.format === 'z') {
      require(!g.players[1-seat].zones.allies.some(a =>
        samePersonalityCharacter(a,c) && personalityMetadata(a).level === level),
      'Your opponent already has this Ally at that level.');
    }
    require(ally !== personalityCharacter(mp(p)) && (multiple || !p.zones.allies.some(a =>
      personalityCharacter(a) === ally)), 'This Personality is already in play.');
  }
  if (to === 'drills') require(validDrills(g, seat, [c]).length,
    isNamedByGuard(g,c) ? 'Caught Off Guard Drill prevents playing '+name(c)+'.' :
      'You already have the allowed copies of this Drill in play, or a conflicting Style.');
}
export function moveEffectOptions(g) {
  const cards = g.players.flatMap((p, owner) => [p.mastery, p.sensei, mp(p), ...['combat', 'noncombat',
    'drills', 'allies', 'dragonballs', 'location'
  ].flatMap(z => p.zones[z])].filter(c => c && !c.faceDown).map(c => ({
    uid: c.uid,
    owner,
    id: c.id,
    name: name(c),
    version: c.lastCombatUse || c.lastPowerVersion || g.turnNumber
  })));
  if (g.effectSource) {
    const at = cards.findIndex(c => c.uid === g.effectSource.uid);
    if (at >= 0) cards[at] = g.effectSource;
    else cards.push(g.effectSource);
  }
  return cards;
}
export function afterManualMovement(g, seat, a, before, card) {
  const effect = moveEffectOptions(g).find(c => c.uid === a.effectSourceUid);
  if (!effect) return;
  const owner = effect.owner,
    job = {
      owner,
      source: {
        ...effect,
        zone: isType(effect, 'Mastery') ? 'mastery' : isType(effect, 'Sensei') ? 'sensei' : 'combat'
      }
    };
  const protection = nonDamageProtection(g, seat, a.from, a.to, job);
  require(!protection, protection + ' prevents this card effect.');
  recordEffectMove(g, job, seat, a.from, a.to, card);
  if (a.from === 'deck' && a.to === 'discard' && owner !== seat && has(g, owner,
      'baby-187-black-science-mastery') && style(effect) === 'Black' && !isType(card, 'Dragon Ball')) {
    const p = g.players[seat];
    if (p.zones.discard.includes(card)) moveForPower(g, job, seat, 'discard', 'removed', card);
    recordBanishedDamage(g, {
      owner,
      cardId: effect.id
    }, 1);
  }
  if (owner !== seat && ['hand', 'discard'].includes(a.from) && ['discard', 'removed'].includes(a.to) &&
    before === 1 && g.players[seat].zones[a.from].length === 0 && has(g, owner,
      'baby-188-black-energetic-mastery') && style(effect) === 'Black' && effect.id !==
    'baby-188-black-energetic-mastery') levelUp(g, {
    owner,
    source: source(g, owner)
  }, owner, {
    gt: true
  });
  if (owner === seat && a.to === 'deck' && style(effect) === 'Red' && style(card) === 'Red' && has(g, seat,
      'baby-229-red-rush-mastery')) {
    const effectId = effect.uid + ':' + effect.version;
    if (readState(g.players[seat]).redRushEffect !== effectId) {
      enqueuePower(g, {
        key: 'red-rush',
        owner: seat,
        source: source(g, seat),
        context: {
          effectId,
          card: {
            uid: card.uid,
            name: name(card)
          }
        }
      });
      drainPowers(g);
    }
  }
  if (owner === seat && a.to === 'deck' && g.phase === 'Rejuvenation') afterRejuvenation(g, seat, card);
}
