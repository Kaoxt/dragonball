import {randomInt} from './arena-shuffle.js?v=20261228-regional-deck';
import {runEventEffect, returnTrainedCards} from './arena-event-effects.js?v=20261228-regional-deck';
import {gtRules} from './arena-formats.js?v=20261228-regional-deck';
import { arenaCatalog as catalog, cardData, cardRules, cardName, compileCard, defenseShieldRule, playerCondition, isMajinPersonality } from './card-rules.js?v=20261228-regional-deck';
import { attackPower, cardPlayPlan, handAttackRestriction } from './card-play.js?v=20261228-regional-deck';
import { endsCombat } from './decks/eligibility.js?v=20261228-regional-deck';
import { personalityMetadata, personalityCharacter } from './cards/personality-identity.js';
import {dragonBallEffects, dragonBallKey} from './dragon-ball-effects.js';
import { activeMastery, activeSensei, opposingDiscardCount, concealedMaskedAttack, choose, pick, cardOptions, event, note, once, drawCards, shuffle, gainStages, levelUp, changeAnger, moveForPower, enqueuePower, queueEntryMastery, drainPowers, controlledPersonality, validDrills, protectedDrills, nonDamageProtection, discardDrillsOnLevelChange, validateTablePlay, advanceAttackPhase } from './table-powers.js?v=20261228-regional-deck';
const require=(ok,message)=>{if(!ok)throw new Error(message);};
const mp=p=>p.personalities[p.level-1];
const gohanSwordplay = 'majin-buu-065-gohan-s-swordplay-drill';
const trunksSwordplay = 'movie7-m24-trunks-swordplay-drill';
const swordOfTrunks = 'movie-9-bojack-unbound-011-the-sword-of-trunks';
const treeOfMight = 'cosmic-anthology-ca20-tree-of-might';
const flightTraining='majin-buu-064-flight-training';
const guardianDrill = 'android-125-trunks-guardian-drill';
const guardDrill = 'cell-games-111-caught-off-guard-drill';
const noReallyDrill = 'trunks-saga-previews-03-no-really-drill';
const liftingDrill = 'saiyan-126-orange-lifting-drill';
const blackWaterDrill = 'trunks-030-black-water-confusion-drill';
const guardEligible = c => !['Main Personality','Personality','Dragon Ball','Sensei','Mastery'].includes(cardData(c).type);
export function isNamedByGuard(g,c) {
  if(!c||!guardEligible(c))return false;
  const title=cardName(c);
  let blocked=false;
  for(const player of g.players)for(const drill of player.zones.drills){
    if(drill.id!==guardDrill||!drill.namedCard||drill.faceDown||drill.blankTurn===g.turnNumber)continue;
    // Naming this Drill suppresses every other copy's restriction until it leaves play.
    if(drill.namedCard===cardName(drill))return title===drill.namedCard;
    if(drill.namedCard===title)blocked=true;
  }
  return blocked;
}
const guardReason = c => 'Caught Off Guard Drill prevents playing or using '+cardName(c)+'.';
const faceUp = (g,c) => !c.faceDown && c.blankTurn!==g.turnNumber && !isNamedByGuard(g,c);
const activeDrills = (g,seat,id) => g.players[seat].zones.drills.filter(c=>c.id===id&&faceUp(g,c));
const swordTitle = c => /\bSword\b/i.test(cardName(c));
function swordAttack(g,attack,c){
  return swordTitle(c) || (attack.from==='hand' && cardData(c).style==='Red' &&
    g.players[attack.owner].cardEffects?.redSword===(g.combatId??g.turnNumber));
}
export function hasSwordOfTrunks(g,attack,card){
  return swordAttack(g,attack,card)&&g.players[attack.owner].zones.noncombat.some(c=>c.id===swordOfTrunks&&faceUp(g,c));
}
const state=p=>p.cardEffects||(p.cardEffects={uses:{},modifiers:[]});
const period=(g,limit)=>limit==='game'?0:limit==='turn'?g.turnNumber:g.combatId??g.turnNumber;
export function crescentProtected(g,seat) {
  return (g.players[seat].cardEffects?.crescentUntil||0)>g.turnNumber;
}
// Expanded CRD, Breakthrough Drill and Gohan's Kick. Also applies to Dragon
// Balls. An already-created floating stop isn't another use of its source.
function combatRestriction(g,seat,c) {
  const ends=endsCombat(c);
  if(ends){
    if(cardName(mp(g.players[seat]))==='Supreme West Kai')return 'Supreme West Kai cannot use cards that end Combat.';
    if(g.players.some((_,i)=>activeDrills(g,i,'trunks-042-breakthrough-drill').length))
      return 'Breakthrough Drill prevents playing or using cards that end Combat.';
  }
  if(g.phase==='Combat' && g.gohansKick===period(g,'combat') &&
      (ends || c.id!=='cell-games-008-gohans-kick' && /(?:^|[.:,)] |\bmay )stops? all (?:physical|energy) attacks\b/i.test(cardRules(c))))
    return 'Gohan’s Kick prevents playing or using this card for the rest of Combat.';
  return '';
}
export const personalityPowersDisabled=(g,seat)=>g.phase==='Combat'&&g.players[seat]?.cardEffects?.personalityDisabled===period(g,'combat');
const disabledPersonalityReason='Personality powers are disabled for the rest of Combat.';
const source=(c,zone)=>({...c,zone});
const location=(g,seat,uid)=>Object.keys(g.players[seat].zones).find(z=>g.players[seat].zones[z].some(c=>c.uid===uid));
const find=(g,seat,zone,uid)=>zone==='mp'?g.players[seat].personalities.find(c=>c.uid===uid):g.players[seat].zones[zone]?.find(c=>c.uid===uid);
const seats=(owner,target)=>target==='either'?[owner,1-owner]:[target==='opponent'?1-owner:owner];
export function ballPowers(g,seat) {
  const p=g.players[seat];
  if(!p)return [];
  return p.zones.dragonballs.filter(c=>!c.faceDown&&c.ballPowerActive!==false).flatMap(c=>[{card:c,id:c.id},...(p.cardEffects?.copiedBalls||[]).filter(x=>x.sourceUid===c.uid).map(x=>({card:c,id:x.cardId}))]);
}
export const ballEffectCount=(g,seat,key)=>ballPowers(g,seat).filter(x=>dragonBallEffects[x.id]?.continuous===key).length;
export const ballEffect=(g,seat,key)=>ballEffectCount(g,seat,key)>0;
export function attackPhasePlacement(g,seat,card) {
  if (g.phase !== 'Combat') return null;
  if (card.id === 'shadow-dragon-188-cracked-dragon-ball-7') return 'printed';
  if (!['Setup','Drill','Non-Combat','Non-Combat Drill'].includes(cardData(card).type)) return null;
  const ball=ballEffect(g,seat,'attackPhaseNonCombat'),effects=g.players[seat].cardEffects;
  if(ball&&effects?.nonCombatPlacementTurn!==g.turnNumber)return 'cracked-ball-6';
  const guardians=activeDrills(g,seat,guardianDrill);
  if(!guardians.length)return ball?'cracked-ball-6':null;
  const available=guardians.find(drill=>effects?.uses?.[drill.uid]?.period!==period(g,'combat'));
  return {guardian:available?.uid};
}
export function canPlaceInAttackPhase(g,seat,permission) {
  return !!permission && !g.pendingAttack && (g.combatActor ?? g.turn) === seat &&
    (permission === 'printed' || (permission === 'cracked-ball-6'
      ? g.players[seat].cardEffects?.nonCombatPlacementTurn !== g.turnNumber
      : !!permission.guardian && condition(g,seat,'hero')!==false));
}
export function useAttackPhasePlacement(g,seat,permission) {
  if (permission === 'cracked-ball-6') state(g.players[seat]).nonCombatPlacementTurn = g.turnNumber;
  if (permission.guardian) {
    const drill=find(g,seat,'drills',permission.guardian);
    markCardUse(g,seat,drill,'drills');
    note(g,{owner:seat,source:source(drill,'drills')},'Placed a Setup or Drill in place of an attack.');
  }
  g.combatStarted = true;
  g.combatPasses = 0;
  enqueuePower(g,{kind:'cardEffect', key:'card-effect', owner:seat, source:{name:'Attack Phase'}, ops:[], context:{}, consume:true});
}
export function setupUseCost(g,seat,c,zone) {
  return zone==='noncombat'&&cardData(c).type==='Setup'?2*ballEffectCount(g,1-seat,'opponentSetupCost2'):0;
}
function setupCostReason(g,seat,cost) {
  if(!cost)return '';
  const p=g.players[seat],actor=controlledPersonality(g,seat);
  return (actor===mp(p)?p.stages:actor.stages)<cost?'This Setup costs '+cost+' additional power stages to use.':'';
}
function paySetupCost(g,job,cost) {
  if(!cost)return;
  const seat=job.owner,actor=controlledPersonality(g,seat);
  gainStages(g,job,seat,-cost,{ally:actor===mp(g.players[seat])?null:actor});
}
const namekCount=g=>g.players.flatMap(p=>p.zones.dragonballs).filter(c=>/namek dragon ball/i.test(cardName(c))).length;
function manualChoice(g,job,key,text) {
  const r=choose(g,job,key,'Resolve this printed effect on the table: '+text,[{value:'resolved',label:'Effect resolved — continue'}]);
  if(r===null){g.pendingPower.manual=true;return false;}return true;
}
function condition(g,seat,text) {
  const p=g.players[seat],q=g.players[1-seat], t=text.toLowerCase();let m;
  const checkPlayers=playerCondition(t);
  if(checkPlayers)return checkPlayers(p,q,controlledPersonality(g,seat));
  if((m=t.match(/^your (?:main personality|mp) is (piccolo or nail|piccolo|nail|goku|gohan|vegeta|cell|majin buu)$/)))return m[1].split(' or ').some(n=>personalityCharacter(mp(p)).startsWith(n));
  if(t==='named:majin')return isMajinPersonality(controlledPersonality(g,seat));
  if(t.startsWith('named:'))return t.slice(6).split(' and ').some(n=>personalityCharacter(controlledPersonality(g,seat)).startsWith(n));
  if(t==='saiyanheritage')return /^(?:goku|gohan|vegeta|nappa|raditz|trunks|future gohan|goten|kid trunks|majin vegeta|broly|paragus|cell|turles|bardock|baby gohan|baby goten|baby vegeta|bulla|pan|mighty mask|gogeta|vegito|gotenks|den-goku|hercule-goku|cell jr)(?:[ .,-]|$)/.test(personalityCharacter(controlledPersonality(g,seat)));
  if(t==='namekianheritage')return /^(?:piccolo|nail|cell|lord slug|dende|guru|cell jr)(?:[ .,-]|$)/.test(personalityCharacter(controlledPersonality(g,seat)));
  if(t==='hero'||t==='villain'){const alignment=p.alignment||cardData(mp(p)).alignment;return alignment?alignment.toLowerCase()===t:null;}
  if(t==='your discard pile has more cards than theirs')return p.zones.discard.length>q.zones.discard.length;
  if(t==='used by vegeta or majin vegeta')return ['vegeta','majin vegeta'].includes(personalityCharacter(controlledPersonality(g,seat)));
  if(t==='trunks or kid trunks uses this')return ['trunks','kid trunks'].includes(personalityCharacter(controlledPersonality(g,seat)));
  if((m=t.match(/^you then have at least (\d+) cards in hand$/)))return p.zones.hand.length>=Number(m[1]);
  if((m=t.match(/^you control (\d+) or fewer dragon balls$/)))return p.zones.dragonballs.length<=Number(m[1]);
  if((m=t.match(/^your opponent has (\d+) or (fewer|more) cards in (?:their|his|her) (hand|life deck)$/)))return m[2]==='fewer'?q.zones[m[3]==='hand'?'hand':'deck'].length<=Number(m[1]):q.zones[m[3]==='hand'?'hand':'deck'].length>=Number(m[1]);
  if((m=t.match(/^you (?:have|control) at least (\d+) (dragon balls|(?:black|blue|red|orange|saiyan|namekian) setups)(?: in play)?$/))){const cards=m[2]==='dragon balls'?p.zones.dragonballs:p.zones.noncombat.filter(c=>cardData(c).style?.toLowerCase()===m[2].split(' ')[0]);return cards.length>=Number(m[1]);}
  if(t==='your opponent has an ally in play')return q.zones.allies.length>0;
  if(t==='you have an ally in play')return p.zones.allies.length>0;
  if(t==='you have no cards in your hand')return p.zones.hand.length===0;
  if(t==='your opponent has no cards in their hand')return q.zones.hand.length===0;
  if((m=t.match(/^(.+) is (?:anywhere )?in play$/))){const wanted=m[1].replace(/^"|"$/g,'');return g.players.some(x=>[...x.zones.drills,...x.zones.noncombat,...x.zones.dragonballs,...x.zones.allies].some(c=>!c.faceDown&&cardName(c).toLowerCase()===wanted));}
  if((m=t.match(/^your (?:main personality|mp) is (?:a )?(hero|villain)$/)))return condition(g,seat,m[1]);
  return null;
}
function titleIncludes(c,phrase) {
  const title=cardName(c).replace(/[’‘]/g,"'").toLowerCase();
  return new RegExp('\\b'+phrase.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+'\\b').test(title);
}
function discardsOpposingHand(c) {
  const program=compileCard(c);
  const discards=op=>op.op==='move'&&op.target==='opponent'&&op.from==='hand'&&op.to==='discard'||
    ['ops','yes','no'].some(key=>Array.isArray(op[key])&&op[key].some(discards));
  if(['immediate','hit','entry','afterHit','afterBlock','afterDamaged','onAttack','onPlay','turnStart','endTurn','endCombat']
    .some(phase=>program[phase].some(discards)))return true;
  // Some older printings direct the attacker to discard a random card rather
  // than the opponent. Do not match cards merely reacting to a hand discard.
  return /(?:^|[.,:]\s*)(?:you may )?(?:(?:randomly )?discard (?:a|one|\d+) (?:random )?cards? from (?:your opponent's|the defender's) hand|(?:your opponent|they) (?:must )?discards? (?:down to \d+ cards in hand|(?:(?:a|one|\d+) )?(?:random )?cards? from their hand))/i.test(program.rules);
}
function matches(c,filter) {
  const d=cardData(c), f=filter.toLowerCase().replace(/ style/g,'').replace(/ cards?$/,'').replace(/^(?:a|an|one) /,'');
  const title=f.match(/^(non-personality card|card|ally) with (["'])(.+?)\2(?: or "([^"]+)")? in its title$/);
  if(title){
    if(title[1]!=='card'&&/Personality/.test(d.type)!==(title[1]==='ally'))return false;
    return titleIncludes(c,title[3])||!!title[4]&&titleIncludes(c,title[4]);
  }
  if(f==='card with "sword" in its title other than trunks\' sword slice')return swordTitle(c)&&d.id!=='tapkar-redemption-tr3-trunks-sword-slice';
  if(f.endsWith(' named'))return !/Personality|Mastery|Sensei|Dragon Ball/.test(d.type)&&f.slice(0,-6).split(' or ').some(name=>titleIncludes(c,name));
  if(f==='physical combat or energy combat')return ['Physical Combat','Energy Combat'].includes(d.type);
  if(f==='events')return d.type==='Event';
  if(/^event, physical combat,? or energy combat$/.test(f))return ['Event','Physical Combat','Energy Combat'].includes(d.type);
  if(f==='starburst')return !!d.starburst;
  if(f==='ultra rare')return d.rarity==='Ultra Rare';
  if(f==='victorious drill')return d.id==='scoring-zone-sz5-victorious-drill';
  if(f==='supreme kai ally')return /Personality/.test(d.type)&&personalityCharacter(c)==='supreme kai';
  if(f==='majin')return /Personality/.test(d.type)&&isMajinPersonality(c);
  if(f==='card with shift in its text box')return /\bShift\b/i.test(cardRules(c));
  if(f==='card that augments')return /\bAugment\b/i.test(cardRules(c));
  if(f==="card that discards a card from your opponent's hand")return discardsOpposingHand(c);
  if(f==='saiyan drill that adds damage to your attacks')return d.type==='Drill'&&d.style==='Saiyan'&&
    /\battacks\b[^.]*\b(?:deal|do) \+\d+ (?:stages?|life cards?)\b/i.test(cardRules(c));
  if(f==='drill that raises your pur or lets you gain stages')return d.type==='Drill'&&
    /\bPUR (?:is|gains) \+\d+|\b(?:MP|Main Personality) (?:gains|has) \+\d+ PUR\b|\bgains? (?:\d+|X) (?:power )?stages?\b/i.test(cardRules(c));
  if(f==='red attack other than red blowback')return d.style==='Red'&&cardName(c)!=='Red Blowback'&&!!attackPower(c,'hand');
  if(filter==='card with an energy attack below 6 life cards'){
    const power=attackPower(c,/Personality/.test(d.type)?'allies':d.type==='Setup'?'noncombat':'hand');
    const amount=power?.damage.match(/^(\d+) life cards?$/i);
    return power?.type==='energy'&&!!amount&&Number(amount[1])<6;
  }
  if(f==='non-dragon ball')return d.type!=='Dragon Ball';
  if(f==='freestyle drill')return d.type==='Drill'&&d.style==='Freestyle';
  if(f==='location'||f==='battleground'||f==='battleground or location')return f.split(' or ').includes(d.type?.toLowerCase());
  if(/^"?(heroes|villains|saiyan heritage) only"?$/.test(f))return compileCard(c).immediate.some(op=>op.op==='require'&&
    op.condition===({heroes:'hero',villains:'villain',saiyan:'saiyanHeritage'})[f.replace(/"/g,'').split(' ')[0]]);
  if(/^(?:card|any card)$/.test(f))return d.type!=='Dragon Ball';
  if(/^(?:setup|drill|ally|allies|setups|drills)(?: (?:or|and) (?:setup|drill|ally|allies|setups|drills))*$/.test(f))return /setup/.test(f)&&d.type==='Setup'||/drill/.test(f)&&d.type==='Drill'||/all(?:y|ies)/.test(f)&&/Personality/.test(d.type);
  if((/^(black|blue|orange|red|namekian|saiyan)(?: (?:physical combat|energy combat|drills?|setup|styled))?$/.test(f))) {const [s,...rest]=f.split(' ');return d.style?.toLowerCase()===s&&(!rest.length||rest[0]==='styled'||d.type?.toLowerCase()===rest.join(' ').replace(/drills$/,'drill'));}
  if(/^level \d+ ally$/.test(f))return /Personality/.test(d.type)&&personalityMetadata(c).level===Number(f.match(/\d+/)[0]);
  if(f==='dragon ball')return d.type==='Dragon Ball';
  if(/^(?:namek|dende|earth) dragon ball$/.test(f))return d.type==='Dragon Ball'&&dragonBallKey(cardName(c)).startsWith(f+' ');
  if(['physical combat','energy combat','event','combat','setup','drill'].includes(f))return d.type?.toLowerCase()===f;
  return null;
}
export function allyControlPlan(g,seat,c) {
  const p=g.players[seat];
  if(!p.zones.allies.some(a=>a.uid===c.uid))return 'Choose an Ally in play.';
  if(g.phase!=='Combat'||g.pendingAttack||(g.combatActor??g.turn)!==seat)return 'An Ally takes control at the beginning of your Attack Phase.';
  if(g.combatSequence!==undefined&&p.cardEffects?.actedSequence===g.combatSequence)return 'Choose an Ally before using a card this Attack Phase.';
  if(controlledPersonality(g,seat).uid===c.uid)return '';
  const limit=ballEffect(g,seat,'ally4')?4:1;
  if(p.stages>limit&&!/regardless of your (?:Main Personality|MP)'s current stage/i.test(cardRules(c)))return 'Your MP must be in its bottom '+(limit+1)+' stages for this Ally to take control.';
  return '';
}
export function takeAllyControl(g,seat,c) {
  require(!allyControlPlan(g,seat,c),allyControlPlan(g,seat,c));
  const p=g.players[seat];p.tablePowers||={};p.tablePowers.allyControl={combat:g.combatId??g.turnNumber,uid:c.uid};
  note(g,{owner:seat,source:source(c,'allies')},'Takes control of Combat.');
}
export function validateCardPlacement(g,seat,c){
  if(cardData(c).type==='Dragon Ball')
    require(!g.players.some((_,i)=>activeDrills(g,i,blackWaterDrill).length),'Black Water Confusion Drill prevents playing Dragon Balls.');
  require(!isNamedByGuard(g,c),guardReason(c));
  const restriction=combatRestriction(g,seat,c);
  if(restriction)throw new Error(restriction);
  const program=compileCard(c);
  if(program.unique)require(!g.players[seat].zones[cardPlayPlan(c).to].some(x=>x.id===c.id&&x.uid!==c.uid),'Only one copy of '+cardName(c)+' may be in play.');
  if(program.attachesTo&&program.attachesTo!=='mp')require(g.players[seat].zones.drills.some(d=>d.id===program.attachesTo&&!d.faceDown),'Play '+cardName({id:program.attachesTo})+' first.');
  for(const op of program.immediate.filter(x=>x.op==='require'))require(condition(g,seat,op.condition)!==false,'This card requires: '+op.text);
}
function useLimit(g,seat,program,use) {
  if(!program.remain)return program.uses;
  return use?.limit??(program.remainCondition&&!condition(g,seat,program.remainCondition)?1:1+program.remain);
}
export function nextBlockAttack(g,seat) {
  const p=g.players[seat], next=p?.cardEffects?.blockAttack;
  if (!next || g.phase!=='Combat' || g.pendingAttack || g.combatActor!==seat || next.sequence!==g.combatSequence) return null;
  return p.zones.combat.some(c=>c.uid===next.uid) ? next : null;
}
function drillUseReason(g,seat,c,program,freeAttack=false) {
  if(c.id===liftingDrill && g.turn!==seat)return 'Use Orange Lifting Drill during your own turn.';
  if(freeAttack)return '';
  const job={owner:seat,source:c};
  for(const op of program.immediate) {
    if (op.optional) continue;
    const lifeCost=op.op==='fixedLifeCost'||op.op==='lifeCost';
    if(lifeCost && g.players[seat].zones.drills.some(d=>d.id==='frieza-072-black-energy-stamina-drill'&&faceUp(g,d)))continue;
    if(!lifeCost && !(op.op==='move' && op.cost && op.target!=='opponent')) continue;
    const protection=nonDamageProtection(g,seat,lifeCost?'deck':op.from,lifeCost?'discard':op.to,job);
    if(protection)return protection+' prevents paying this cost.';
  }
  return '';
}
export function validateCardUse(g,seat,c,zone,{defense=false,attackType='',preview=false,freeAttack=false}={}) {
  require(!isNamedByGuard(g,c),guardReason(c));
  const blocked=combatRestriction(g,seat,c);
  if(blocked)throw new Error(blocked);
  if (zone === 'mastery') require(activeMastery(g,seat), 'This Mastery is currently disabled by a card effect.');
  if (zone==='mp'||zone==='allies') require(!personalityPowersDisabled(g,seat),disabledPersonalityReason);
  const p=g.players[seat], program=compileCard(c);
  const next=nextBlockAttack(g,seat);
  if (!defense && next?.mandatory) require(next.uid===c.uid,'Use Orange Resistance or pass this Attack Phase.');
  if (zone==='combat' && program.followUp) {
    require(!defense && next?.uid===c.uid,'Block first and use the attack during your next Attack Phase.');
    if(next.mandatory)require(controlledPersonality(g,seat)===mp(p),'Your Main Personality must use Orange Resistance.');
  }
  if (!defense && zone === 'hand') {
    const restriction = handAttackRestriction(g,c);
    if (restriction) throw new Error(restriction);
  }
  const costReason=drillUseReason(g,seat,c,program,freeAttack)||setupCostReason(g,seat,setupUseCost(g,seat,c,zone));
  if(costReason)throw new Error(costReason);
  // Super Saiyan Effect bars physical attack cards, including repeat uses.
  // A physical block, a Personality's power or a rule attack is not such a card.
  if (!defense && attackType==='physical' && ['hand','combat'].includes(zone))
    require(p.cardEffects?.noPhysicalCards!==period(g,'combat'),'Super Saiyan Effect prevents physical attack cards for the rest of Combat.');
  if(!defense&&attackType&&g.combatSequence!==undefined&&p.cardEffects?.forbiddenSequence===g.combatSequence)require(p.cardEffects.forbiddenAttack!==attackType,'This card effect prevents '+attackType+' attacks during this Attack Phase.');
  for(const op of program.immediate.filter(x=>x.op==='require'))require(condition(g,seat,op.condition)!==false,'This card requires: '+op.text);
  if(['mp','allies','drills'].includes(zone)||zone==='combat'&&program.remain) {
    require(c.blankTurn !== g.turnNumber, 'This power is disabled for the rest of the turn.');
    const u=p.cardEffects?.uses?.[c.uid],limit=useLimit(g,seat,program,u);
    require(!u||u.period!==period(g,program.limit)||u.count<limit,'This power has already been used '+(limit===1?'once':limit+' times')+' this '+program.limit+'.');
    if(zone==='mp')require(c.uid===mp(p).uid&&controlledPersonality(g,seat).uid===c.uid,'Use the Personality currently controlling Combat.');
    if(zone==='allies') {
      if(controlledPersonality(g,seat).uid!==c.uid) {
        require(!defense,'Only the Ally controlling Combat can use this defensive power.');
        require(!allyControlPlan(g,seat,c),allyControlPlan(g,seat,c));
        if(!preview)takeAllyControl(g,seat,c);
      }
    }
  }
  if(!defense&&program.planningOnly)require(canUsePlanningPower(g,seat,zone),'Use during your Planning Step.');
  else if(!defense)require(g.phase==='Combat'&&(g.combatActor??g.turn)===seat&&!g.pendingAttack,'Use this power in your Attack Phase.');
  require(!c.faceDown,'Turn this card face up before using its power.');
}
export function markCardUse(g,seat,c,zone) {
  const p=g.players[seat],program=compileCard(c),s=state(p),n=period(g,program.limit),old=s.uses[c.uid];
  paySetupCost(g,{owner:seat,source:source(c,zone)},setupUseCost(g,seat,c,zone));
  s.uses[c.uid]={period:n,count:old?.period===n?old.count+1:1};
  // A change of performer or board later in Combat cannot revoke an extra use.
  if(program.remainCondition)s.uses[c.uid].limit=useLimit(g,seat,program,old?.period===n?old:null);
  s.actedSequence=g.combatSequence;c.lastPowerVersion=g.version+1;
}
function canUsePlanningPower(g,seat,zone) {
  return zone==='noncombat'&&g.turn===seat&&['Planning','Non-Combat'].includes(g.phase);
}
export function cardPowerPlan(g,seat,c,zone) {
  if(!c||c.faceDown||!['mp','allies','noncombat','drills','dragonballs','combat'].includes(zone))return null;
  const program=compileCard(c),actions=[];
  const active=program.immediate.some(op=>op.op!=='require')&&zone!=='dragonballs';
  let reason='';
  if(g.status!=='playing')reason='Available after setup.';
  else if(g.pendingPower||g.pendingAttack)reason='Finish the current attack or card effect first.';
  else if(isNamedByGuard(g,c))reason=guardReason(c);
  else if(program.planningOnly)reason=canUsePlanningPower(g,seat,zone)?'':'Use during your Planning Step.';
  else if(g.phase!=='Combat'||(g.combatActor??g.turn)!==seat)reason='Use during your Attack Phase.';
  else if((zone==='mp'||zone==='allies')&&personalityPowersDisabled(g,seat))reason=disabledPersonalityReason;
  const u=g.players[seat].cardEffects?.uses?.[c.uid];
  if(!reason)reason=combatRestriction(g,seat,c);
  if(zone==='combat'){
    if(program.followUp && nextBlockAttack(g,seat)?.uid===c.uid)return {actions:[],repeats:1,followUp:true,attackReason:reason};
    if(!program.remain||u?.period!==period(g,program.limit)||!attackPower(c,zone))return null;
    const repeats=useLimit(g,seat,program,u)-u.count;
    return repeats>0?{actions:[],repeats,attackReason:reason}:null;
  }
  if(!reason&&['mp','allies','drills'].includes(zone)&&u?.period===period(g,program.limit)&&u.count>=program.uses)reason='Already used this '+program.limit+'.';
  if(!reason)reason=drillUseReason(g,seat,c,program)||setupCostReason(g,seat,setupUseCost(g,seat,c,zone));
  if(!reason&&program.immediate.some(op=>op.cost&&op.from==='table'&&targetsForMove(g,{owner:seat,source:c},op).length<op.amount))
    reason='No eligible Setup or Drill to pay the cost.';
  if(!reason&&program.immediate.some(op=>op.cost&&op.from==='hand'&&g.players[seat].zones.hand.length<op.amount))
    reason='Not enough cards in hand to pay this cost.';
  if(!reason&&c.id===guardianDrill&&!g.players[seat].zones.hand.some(card=>['noncombat','drills'].includes(searchPlayZone(g,seat,card))))
    reason='No eligible Setup or Drill in hand.';
  if(!reason&&zone==='allies')reason=allyControlPlan(g,seat,c);
  if(active&&!/^(?:Physical|Energy) attack/i.test(program.rules)&&!/(?:^|\. )(?:Focused |Unstoppable )?(?:Physical|Energy) attack/i.test(program.rules))actions.push({key:'card',label:zone==='allies'?'Use Ally power':zone==='noncombat'?'Use Setup':'Use card power',reason,previousUse:c.lastPowerVersion||0});
  if(zone==='allies'&&controlledPersonality(g,seat).uid!==c.uid)actions.push({key:'control',label:'Take control of Combat',reason:allyControlPlan(g,seat,c),previousUse:c.lastPowerVersion||0});
  if(zone==='dragonballs'&&g.players[seat].cardEffects?.floating?.[c.uid]?.endCombat)actions.push({key:'endBallCombat',label:'End Combat and power up',reason,previousUse:c.lastPowerVersion||0});
  const exceptions=program.audited?[]:[...new Set([...program.warnings,...program.constants.filter(x=>!supportedConstant(x.text)).map(x=>x.text)])];const unsupported=exceptions.length;
  return {actions,exceptions,attackReason:reason,note:unsupported?'Supported effects resolve automatically. Printed exceptions are shown for table resolution.':zone==='dragonballs'?'Powers resolve when played or captured. Continuous powers apply while controlled.':'Effects and target choices resolve automatically.'};
}
export function activateCardPower(g,seat,a) {
  const c=find(g,seat,a.from,a.uid);require(c,'Choose a card you control.');
  require(a.previousUse===(c.lastPowerVersion||0),'This activation has already been processed.');
  if(a.key==='control'){takeAllyControl(g,seat,c);return;}
  if(a.key==='endBallCombat') {
    const action=cardPowerPlan(g,seat,c,a.from)?.actions.find(x=>x.key===a.key);require(action&&!action.reason,action?.reason||'This power is not available.');
    g.lastPlay={version:g.version+1,owner:seat,uid:c.uid,from:a.from,to:a.from};
    delete state(g.players[seat]).floating[c.uid].endCombat;
    enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:seat,source:source(c,a.from),ops:[{op:'endCombat'},{op:'stages',target:'mp',full:true}],context:{}});drainPowers(g);return;
  }
  const plan=cardPowerPlan(g,seat,c,a.from),action=plan?.actions.find(x=>x.key==='card');require(action&&!action.reason,action?.reason||'This card has no available activated power.');
  g.lastPlay={version:g.version+1,owner:seat,uid:c.uid,from:a.from,to:a.from};
  validateCardUse(g,seat,c,a.from);note(g,{owner:seat,source:source(c,a.from)},'Used power.');markCardUse(g,seat,c,a.from);
  queueCardEffects(g,seat,c,a.from,'immediate',{cleanup:a.from==='noncombat',consume:g.phase==='Combat'});drainPowers(g);
}
export function queueCardEffects(g,owner,c,zone,phase='immediate',context={}) {
  const program=compileCard(c);
  // Choosing the defensive mode of a personality never starts its alternative attack.
  const effects=context.defense && program.defenseReduction ? [] : program[phase] || [];
  const ops=structuredClone(effects.filter(op=>!op.entryRole||
    (/attacker|active player/.test(op.entryRole)?owner===g.turn:owner!==g.turn)||
    op.defendingMP&&personalityCharacter(mp(g.players[owner]))===op.defendingMP).filter(op=>!op.ownTurn||owner===g.turn)
    .filter(op=>!context.freeAttack || !op.cost&&op.op!=='fixedLifeCost'));
  if(context.attack&&program.empower.length){const costs=ops.filter(x=>['fixedLifeCost','lifeCost'].includes(x.op));for(const op of costs)ops.splice(ops.indexOf(op),1);ops.unshift(...costs,{op:'empower',choices:program.empower});}
  if(context.attack){
    const effects=g.players[owner].cardEffects;
    const nextRed=effects?.nextRedHit && cardData(c).style==='Red';
    if(nextRed)delete effects.nextRedHit;
    const earlyAnger=effects?.earlyAnger===period(g,'combat');
    const swordplay=swordAttack(g,g.pendingAttack,c)&&activeDrills(g,owner,gohanSwordplay).length>0;
    if(program.hit.length&&(nextRed||earlyAnger||swordplay))
      ops.push({op:'hitTiming',nextRed,earlyAnger,swordplay});
    if(!context.revealed)queueWestKaiDefense(g,owner,c,zone,ops);
    else if(g.pendingAttack?.pureDefense)ops.splice(0,ops.length,...ops.filter(declarationCost));
  }
  if(context.optional&&!ops.length)return;
  if(context.optional)ops.unshift(...structuredClone(program.immediate.filter(x=>x.op==='require')));
  if(context.cleanup)ops.push({op:'cleanup'});
  if(context.optional){const chosen=ops.splice(0);ops.push({op:'optional',setupUse:zone==='noncombat',text:'Use '+cardName(c)+' now?',ops:chosen});}
  // Only public, triggered powers get a notice. A card in the Life Deck can
  // offer a private pre-game choice before either player has seen it.
  const trigger=phase==='immediate'||phase==='beforeGame'?undefined:phase;
  if(ops.length||context.consume)enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner,source:source(c,zone),trigger,ops,pc:0,context,consume:!!context.consume});
  if(phase==='immediate'&&(context.attack||context.consume||context.cleanup))queueNamedUse(g,owner,c);
}

// Expanded CRD, Special Personality Rules. This is mandatory whenever
// Supreme West Kai is the MP, independently of her printed entry power.
// Pay costs before the call and resolve secondary effects after it.
const declarationCost = op => op.cost || ['require','fixedLifeCost','lifeCost','empower'].includes(op.op);
export function queueWestKaiDefense(g,attacker,c,zone,ops=[]) {
  const owner=1-attacker, kai=mp(g.players[owner]);
  if(cardName(kai)!=='Supreme West Kai')return;
  const costs=ops.filter(declarationCost);
  if(costs.length){
    ops.splice(0,ops.length,...ops.filter(op=>!declarationCost(op)));
    enqueuePower(g,{kind:'cardEffect',owner:attacker,source:source(c,zone),ops:costs});
  }
  enqueuePower(g,{kind:'cardEffect',owner,source:source(kai,'mp'),ops:[{op:'westKai'}],
    context:{attackVersion:g.pendingAttack.version}});
}

const energySphere = 'trunks-084-trunks-energy-sphere';
export function sphereChoice(g, owner, card, declaration) {
  const seat = 1-owner, player = g.players[seat];
  if (player.finalPhysicalUsed) return false;
  // Countering an Event cannot spend the original Event's last payment.
  if (declaration.owner===seat) {
    const event=player.zones.hand.find(c=>c.uid===declaration.uid);
    if (compileCard(event).immediate.some(op=>op.cost && op.from==='hand' && player.zones.hand.length-2<op.amount))
      return false;
  }
  const counters=[];
  for (const id of [energySphere,'shadow-dragon-205-orange-breakout']) {
    if(id!==energySphere&&!player.tokui)continue;
    const reaction=player.zones.hand.find(c=>c.id===id);
    if(!reaction)continue;
    try { validateCardUse(g,seat,reaction,'hand',{defense:true,preview:true}); }
    catch { continue; }
    counters.push(reaction);
  }
  if(!counters.length)return false;
  const counterName=counters.map(c=>c.id===energySphere?'Trunks’ Energy Sphere':cardName(c)).join(' or ');
  const masked=compileCard(card).masked;
  const declared=masked?'a Masked Event':cardName(card);
  choose(g,{key:'energy-sphere',owner,source:masked?{name:'Masked Event',zone:'hand'}:{...card,zone:'hand'},
      declaration,sphereUid:counters[0].uid,breakoutUid:counters[1]?.uid},
    'negate','Use '+counterName+' to negate '+declared+' before it resolves?',[
      ...counters.map((c,i)=>({value:i?'breakout':'yes',label:c.id===energySphere?'Use Sphere':'Use Orange Breakout'})),
      {value:'no',label:'Let it resolve'}
    ],{seat});
  return true;
}

function westKaiDefense(g,job) {
  const seat=job.owner,p=g.players[seat],attack=g.pendingAttack;
  require(attack?.version===job.context.attackVersion && attack.owner===1-seat,'This attack changed.');
  const pure=!p.finalPhysicalUsed&&p.zones.hand.find(c=>c.id==='movie-8-broly-the-legendary-super-saiyan-024-pure-defense');
  if(pure&&!isNamedByGuard(g,pure)&&!job.done.pure){
    const use=choose(g,job,'pure','Play Pure Defense before your opponent calls Even or Odd?',[
      {value:'yes',label:'Play Pure Defense'},{value:'no',label:'Skip'}]);
    if(use===null)return false;
    if(use[0]==='yes'&&!job.done.pureReaction){
      job.done.pureReaction=true;
      if(sphereChoice(g,seat,pure,{owner:seat,uid:pure.uid,resume:job,negated:false}))return false;
    }
    once(job,'pure',()=>{
      if(use[0]==='yes'){
        moveForPower(g,job,seat,'hand','discard',pure,{ruleMove:true});
        attack.pureDefense=true;
        note(g,job,'Played Pure Defense. Secondary effects become HIT effects.');
        drawCards(g,job,seat,1);
      }
    });
  }
  const options=[{value:'even',label:'Even'},{value:'odd',label:'Odd'}];
  const call=choose(g,job,'westKaiParity','Call Even or Odd for the number on the top card of your opponent’s Life Deck.',options,{seat:attack.owner});
  if(call===null)return false;
  once(job,'banish',()=>{
    const card=p.zones.deck[0];
    job.context.number=cardData(card).number;
    moveForPower(g,job,seat,'deck','removed',card,{ruleMove:true});
    note(g,job,`${g.players[attack.owner].name} called ${call[0]}. Banished ${cardName(card)}${job.context.number!=null?' (#'+job.context.number+')':''}.`);
  });
  const digit=String(job.context.number).match(/\d$/);
  // A custom card may not have a catalog number. Only ask after it is public.
  const result=digit ? [Number(digit[0])%2?'odd':'even'] :
    choose(g,job,'number','Is the banished card’s number even or odd?',options,{ruling:true});
  if(result===null)return false;
  const blocked=call[0]!==result[0]&&!attack.unstoppable;
  note(g,job,`The number is ${result[0]}. ${blocked?'The attack is stopped.':attack.unstoppable?'The attack is unstoppable.':'The call is correct.'}`);
  g.powerDefense={owner:seat,attackVersion:attack.version,label:cardName(job.source),westKai:true,outcome:blocked?'blocked':'effect'};
  return true;
}

function queueNamedUse(g,owner,card){
  if(personalityPowersDisabled(g,owner))return;
  const actor=controlledPersonality(g,owner);
  const filter=faceUp(g,actor)&&compileCard(actor).onNamedUse;
  if(!filter||card.uid===actor.uid||!matches(card,filter))return;
  enqueuePower(g,{kind:'cardEffect',owner,source:source(actor,'mp'),trigger:'onPlay',ops:[
    {op:'move',from:'discard',target:'self',to:'deck',filter,choose:true,amount:1,shuffle:true}
  ]});
}

export function afterDefenderDraw(g,seat){
  if(g.phase!=='Combat'||seat===g.turn||g.combatStarted)return;
  const p=g.players[seat];
  const actor=controlledPersonality(g,seat);
  const c=[actor,...p.zones.allies.filter(a=>a.helpTurn===g.turnNumber)].find(c=>faceUp(g,c)&&compileCard(c).afterDefenderDraw);
  if(!c||c.helpDraw===g.turnNumber)return;
  c.helpDraw=g.turnNumber;
  queueCardEffects(g,seat,c,c.uid===mp(p).uid?'mp':'allies','afterDefenderDraw');
  drainPowers(g);
}

export function checkAttachments(g){
  blankDragonBalls(g);
  for(const [seat,p] of g.players.entries())for(const c of [...p.zones.noncombat]){
    if(c.id!==flightTraining)continue;
    if(!c.attachedTo)c.attachedTo=p.zones.drills.find(d=>d.id===compileCard(c).attachesTo&&!d.faceDown)?.uid;
    if(!p.zones.drills.some(d=>d.uid===c.attachedTo))
      moveForPower(g,{owner:seat,source:source(c,'noncombat')},seat,'noncombat','discard',c);
  }
}
export function finishCardUse(g,job) {
  const zone=location(g,job.owner,job.source.uid),c=zone&&find(g,job.owner,zone,job.source.uid),plan=cardPlayPlan(c);
  if(!c||!['combat','noncombat'].includes(zone)||!plan)return;
  const program=compileCard(c);if(!plan.resolve&&!program.afterUse)return;if(plan.to==='combat'&&!program.remain&&!program.afterUse&&!job.context.forceCleanup)return;
  if(program.followUp && job.context.defense && g.cardResponse?.defense.outcome==='blocked'){
    const p=g.players[job.owner], other=g.players[1-job.owner], mandatory=program.followUp==='mandatory';
    if(mandatory || p.tokui && other.tokui?.toLowerCase()==='black'){
      state(p).blockAttack={uid:c.uid,sequence:(g.combatSequence||0)+1,mandatory};
      note(g,job,mandatory?'Next Attack Phase, use Orange Resistance with your Main Personality or pass.':
        'Orange Close Call can attack during your next Attack Phase.');
      return;
    }
  }
  const use=g.players[job.owner].cardEffects?.uses?.[c.uid];
  if(!job.context.forceCleanup&&program.remain&&(use?.count||0)<useLimit(g,job.owner,program,use)&&(!job.context.empowered||cardRules(c).indexOf('Remain')<job.context.empowerOffset))return;
  let to=plan.afterUse;
  if(job.context.empowered&&/Banish after use/i.test(cardRules(c).slice(job.context.empowerOffset||0)))to='discard';
  let destination=program.afterUse&&!(job.context.blocked&&program.afterUse.scope==='hit')&&(!job.context.empowered||program.afterUse.index<(job.context.empowerIndex??Infinity))?program.afterUse:null;
  if(destination?.condition&&!condition(g,job.owner,destination.condition)){
    to=destination.otherwise||to;
    destination=null;
  }
  if(destination)to=destination.to;
  const bottomForPinpoint = job.context.pinpoint && zone === 'combat' && to !== 'removed' &&
    ['Physical Combat','Energy Combat','Event'].includes(cardData(c).type);
  if (bottomForPinpoint) to = 'deck';
  // Entering a private zone changes the UID and gives borrowed cards back.
  const uid=c.uid,owner=c.borrowedFrom??job.owner;
  if(!moveForPower(g,job,job.owner,zone,to,c,{bottom:bottomForPinpoint || !!destination?.bottom}))return;
  if(destination?.shuffle && !bottomForPinpoint)shuffle(g,owner);
  if(g.lastPlay?.uid===uid&&g.lastPlay.version===g.version+1)g.lastPlay.to=to;
}
function targetsForMove(g,job,op) {
  return seats(job.owner,op.target).flatMap(seat=>{
    const p=g.players[seat],zones=op.from==='table'?['noncombat','drills','allies']:[op.from];
    // Resolve protection for the whole set first. Discarding Orange Focusing
    // Drill in the same effect must not expose the other Drills mid-resolution.
    return zones.flatMap(zone=>nonDamageProtection(g,seat,zone,op.to,job)?[]:
      p.zones[zone].filter(c=>(zone!=='drills'||!protectedDrills(g,seat,c,op.to)) &&
        (c.uid!==job.source.uid||!['discard','removed'].includes(zone))&&(!op.filter||matches(c,op.filter)))
        .map(c=>({seat,zone,c})));
  });
}
function performMove(g,job,op,key) {
  if (op.target === 'opponent' && !op.cost && (op.to === 'discard' || op.to === 'removed') &&
      (op.from === 'discard' || (op.from === 'deck' && op.edge === 'top'))) {
    op = {...op, amount:opposingDiscardCount(g,1-job.owner,op.amount)};
  }
  let candidates=targetsForMove(g,job,op),selected;if(op.amount===0)return true;
  if(op.bottomChoices)candidates=candidates.slice(0,op.bottomChoices);
  if(op.cost)require(candidates.length>=op.amount,'Not enough cards to pay this cost.');
  if(op.random){const pool=[...candidates];selected=[];while(pool.length&&selected.length<op.amount)selected.push(pool.splice(randomInt(pool.length),1)[0]);}
  else if(op.choose) {
    const opts=candidates.map(x=>({...cardOptions([x.c])[0],value:x.seat+':'+x.zone+':'+x.c.uid}));
    const prompt=op.prompt||(op.shuffle&&op.optional&&op.from==='discard'&&op.to==='deck'&&op.target==='self'&&!op.filter
      ? `Choose up to ${op.amount} ${op.amount===1?'card':'cards'} to shuffle from your discard pile into your Life Deck.`
      : (op.cost?'Pay the cost: ':'Choose cards: ')+(op.text||`${op.from} → ${op.to}`)+(op.ordered?' — select in order, top card first':''));
    const r=choose(g,job,key,prompt,opts,{min:op.optional?0:Math.min(op.amount,candidates.length),max:op.amount,seat:op.chooser==='opponent'?1-job.owner:job.owner,shuffle:op.shuffle,ordered:op.ordered});
    if(r===null)return false;selected=r.map(v=>candidates.find(x=>x.seat+':'+x.zone+':'+x.c.uid===v)).filter(Boolean);
  } else if(op.edge) {
    const from=candidates[0]?.zone;const top=from==='deck'?op.edge==='top':op.edge==='bottom';selected=top?candidates.slice(0,op.amount):candidates.slice(-op.amount).reverse();
  } else selected=candidates.slice(0,op.amount);
  if(op.ordered&&selected.length>1) {
    // The first selected card must end up on top; insertion itself is reversed.
    selected=[...selected].reverse();
  }
  if(op.cost&&op.from==='hand'&&selected.length===1)job.paidCardType=cardData(selected[0].c).type;
  for(const x of selected)moveForPower(g,job,x.seat,x.zone,op.to,x.c,{bottom:!!op.bottom});
  if(op.shuffle&&selected.length){
    for(const seat of new Set(selected.map(x=>x.seat)))shuffle(g,seat);
  }
  else if(op.shuffle&&!op.optional&&op.target==='self')shuffle(g,job.owner);
  return true;
}
export function searchPlayZone(g,owner,c,op={}) {
  const to=cardPlayPlan(c)?.to;
  if(!['noncombat','drills','allies','dragonballs','location'].includes(to))return null;
  if(to==='dragonballs'&&g.players.some(p=>p.zones.dragonballs.some(b=>dragonBallKey(cardName(b))===dragonBallKey(cardName(c)))))return null;
  try {
    validateTablePlay(g,owner,c,to,op);
    validateCardPlacement(g,owner,c);
    return to;
  } catch {return null;}
}

function searchCards(g,job,op,key) {
  if(op.from==='deckOrDiscard'){
    const source=choose(g,job,key+'Source','Where do you want to search for '+op.filter+'?',[
      {value:'deck',label:'Life Deck'},{value:'discard',label:'Discard pile'}
    ]);
    if(source===null)return false;
    op={...op,from:source[0]};
  }
  const zone=g.players[job.owner].zones[op.from];
  const pool=op.top ? zone.slice(0,op.top) : zone;
  // The placement validator checks both sides for duplicate fields and balls.
  const filter=op.to==='play'?op.filter.replace(/ (?:that is )?not (?:currently )?in play$/i,'').replace(/^different /i,''):op.filter;
  function matchesSearch(c){
    if(op.named && cardName(c)!==op.named)return false;
    if(op.chosenTitles?.includes(cardName(c)))return false;
    if(filter==='card of the same type, including Dragon Balls,')return cardData(c).type===job.paidCardType;
    if(filter==="Dragon Ball whose number matches Piccolo's current personality level")
      return matches(c,'Dragon Ball')&&cardName(c).endsWith(' '+g.players[job.owner].level);
    if(filter==='"Android" card other than this card title')
      return titleIncludes(c,'Android')&&cardName(c)!==cardName(job.source);
    return matches(c,filter);
  }
  if(pool.some(c=>matchesSearch(c)===null))
    return manualChoice(g,job,key,'Search '+op.from+' for '+op.filter+' and place in '+op.to+'. Shuffle after searching your Life Deck.');
  const candidates=pool.filter(c=>matchesSearch(c)&&(!['play','reserve'].includes(op.to)||searchPlayZone(g,job.owner,c,op)));
  // Placing one Ally or Drill can invalidate other copies or styles. Search
  // the same pile again for the next choice, shuffling only at the end.
  const sequential=op.to==='play'&&!op.top&&op.amount>1;
  const amount=sequential?1:op.amount;
  const from=op.from==='deck'?'Life Deck':op.from==='discard'?'discard pile':op.from;
  const label=op.amount===1?op.filter.replace(/Allies$/,'Ally').replace(/Drills$/,'Drill').replace(/,$/,''):op.filter;
  const prompt=op.top ? 'Choose a '+op.filter+' from the top '+op.top+' cards of your Life Deck.'
    : 'Choose '+(op.optional?'up to ':'')+op.amount+' '+label+' from your '+from+(sequential?', one at a time.':'.');
  const selected=pick(g,job,key,prompt,candidates,{min:op.optional?0:Math.min(amount,candidates.length),max:amount});
  if(selected===null)return false;
  if(op.top&&!selected.length)note(g,job,'No eligible card in the top '+pool.length+' cards.'+(op.order?'':' Shuffled the Life Deck.'));
  else if(!candidates.length)note(g,job,'No eligible cards in your '+from+'.');
  for(const c of selected) {
    let to=op.to;
    if(to==='reserve'){
      zone.splice(zone.indexOf(c),1);
      (state(g.players[job.owner]).reservedDrills||=[]).push({card:c,source:job.source});
      note(g,job,'Set aside '+cardName(c)+' until the end of Combat.');
      continue;
    }
    // Keep the chosen card in the private search until its destination is settled.
    if(op.playInstead && matches(c,op.playInstead) && searchPlayZone(g,job.owner,c)) {
      const choice=choose(g,job,key+'Destination','Where should '+cardName(c)+' go?',[
        {value:'play',label:'Put into play'}, {value:'hand',label:'Add to hand'}
      ]);
      if(choice===null)return false;
      to=choice[0];
    }
    const play=to==='play';
    if(play)to=cardPlayPlan(c).to;
    validateTablePlay(g,job.owner,c,to,op);
    if((op.from==='deck'||op.reveal)&&to==='hand')event(g,job).revealed=cardOptions([c])[0].card;
    note(g,job,'Found '+cardName(c)+'.');
    moveForPower(g,job,job.owner,op.from,to,c);
    if(play) {
      if(to==='allies')c.stages=op.full?(c.maxStages||10):Math.min(op.stages??3,c.maxStages||10);
      if(op.supremeKai&&to==='allies'){
        c.stages=c.maxStages||10;
        c.helpTurn=g.turnNumber;
        queueCardEffects(g,job.owner,c,'allies','entry',{optional:true});
      }
      if(op.control&&to==='allies'){
        const player=g.players[job.owner];
        c.stages=c.maxStages||10;
        player.tablePowers||={};
        player.tablePowers.allyControl={uid:c.uid,combat:period(g,'combat'),forced:true};
        queueCardEffects(g,job.owner,c,'allies','entry',{optional:true});
      }
      if(to==='dragonballs')dragonBallPlayed(g,job.owner,c);
      if(['noncombat','drills','allies'].includes(to))queuePassiveTriggers(g,job.owner,'onPlay',{playedCard:c});
      if(to==='noncombat'&&/When you (?:place|play) this card in play/i.test(cardRules(c)))
        queueCardEffects(g,job.owner,c,to,'immediate',{cleanup:true});
    }
  }
  if(sequential&&selected.length){
    const next={...op,amount:op.amount-1};
    if(/^different /i.test(op.filter))next.chosenTitles=[...(op.chosenTitles||[]),cardName(selected[0])];
    job.ops.splice(job.pc+1,0,next);
  }
  else if(op.order)job.ops.splice(job.pc+1,0,{op:'orderDeck',amount:pool.length-selected.length,bottom:op.order==='bottom'});
  else if(op.from==='deck')shuffle(g,job.owner);
  return true;
}

function orderDeck(g,job,op,key,seat){
  const deck=g.players[seat].zones.deck,cards=deck.slice(0,op.allyCount?g.players[seat].zones.allies.length:op.amount);
  if(!cards.length)return true;
  if(op.chooseEnd){
    const end=choose(g,job,key+'End','Where should these cards go? '+cards.map(cardName).join(', '),[
      {value:'top',label:'On top'},{value:'bottom',label:'On the bottom'}]);
    if(end===null)return false;
    op.bottom=end[0]==='bottom';
  }
  const destination=op.bottom?'bottom':'top';
  const ordered=pick(g,job,key,'Select cards in order for the '+destination+' of '+(seat===job.owner?'your':'your opponent’s')+
    ' Life Deck, top card first.',cards,{min:cards.length,max:cards.length,ordered:true});
  if(ordered===null)return false;
  deck.splice(0,cards.length);
  if(op.bottom)deck.push(...ordered);else deck.unshift(...ordered);
  note(g,job,'Ordered '+ordered.length+' cards on the '+destination+' of the Life Deck.');
  return true;
}

// Recheck each placement against the board left by the preceding choice.
function revealPermanents(g,job,op,key) {
  const cards=g.players[job.owner].zones.deck.slice(0,op.amount);
  once(job,'revealed',()=>note(g,job,'Revealed '+cards.map(cardName).join(', ')+'.'));
  const eligible=cards.filter(c=>['noncombat','drills'].includes(searchPlayZone(g,job.owner,c)));
  const selected=pick(g,job,key,'Choose a revealed Setup or Drill to play, or continue to shuffle the rest.',eligible,{min:0,max:1});
  if(selected===null)return false;
  if(!selected.length)shuffle(g,job.owner);
  else {
    const c=selected[0];
    moveForPower(g,job,job.owner,'deck',cardPlayPlan(c).to,c);
    queuePassiveTriggers(g,job.owner,'onPlay',{playedCard:c});
    job.ops.splice(job.pc+1,0,{...op,amount:cards.length-1});
  }
  return true;
}

function chooseAllyInsteadOfDraw(g,job,op,key){
  const owner=job.owner,z=g.players[owner].zones;
  delete g.defenderDraw;
  once(job,'replacedDraw',()=>note(g,job,'Replaced the defender draw with an Ally search.'));
  const options=['deck','discard'].flatMap(zone=>z[zone].filter(c=>/Personality/.test(cardData(c).type)&&
    searchPlayZone(g,owner,c,{extraLevel:1})==='allies').map(c=>({
      ...cardOptions([c])[0],label:cardName(c)+(zone==='deck'?' · Life Deck':' · Discard pile'),value:zone+':'+c.uid
    })));
  const choice=choose(g,job,key,'Choose an Ally to play at its highest stage ('+op.amount+' left), or continue to finish.',options,{min:0,max:1});
  if(choice===null)return false;
  if(choice.length){
    const [zone,uid]=choice[0].split(':'),c=find(g,owner,zone,uid);
    moveForPower(g,job,owner,zone,'allies',c);
    c.stages=c.maxStages||10;
    queuePassiveTriggers(g,owner,'onPlay',{playedCard:c});
    if(op.amount>1){
      job.ops.splice(job.pc+1,0,{...op,amount:op.amount-1});
      return true;
    }
  }
  shuffle(g,owner);
  return true;
}

function nameAndSearch(g,job,key,setAside){
  const owner=setAside?job.owner:1-job.owner;
  const eligible=catalog.filter(c=>setAside?['Drill','Setup'].includes(c.type):c.style&&c.style!=='Freestyle');
  const names=[...new Set(eligible.map(c=>c.name))].sort().map(label=>({label,value:label}));
  const named=choose(g,job,key,setAside?'Name a Setup or Drill to set aside.':'Name a Styled card.',names);
  if(named===null)return false;
  once(job,key+'Named',()=>note(g,job,'Named '+named[0]+'.'));
  const deck=g.players[owner].zones.deck;
  const found=pick(g,job,key+'Copy','Search for '+named[0]+'.',deck.filter(c=>cardName(c)===named[0]),{seat:owner});
  if(found===null)return false;
  for(const c of found){
    if(setAside){
      deck.splice(deck.indexOf(c),1);
      (state(g.players[owner]).setAside||=[]).push({card:c,source:job.source});
      note(g,job,'Set aside '+cardName(c)+' until the end of the turn.');
    }else moveForPower(g,job,owner,'deck','discard',c);
  }
  shuffle(g,owner);
  return true;
}

// Orange Reflex replaces the pending attack. There is only one attack and
// one defense, including the Even/Odd call against Supreme West Kai.
function replaceEnergyAttack(g,job,key){
  const owner=job.owner,p=g.players[owner],attack=g.pendingAttack;
  if(attack?.uid!==job.source.uid)return true;
  const declaring={...g,pendingAttack:null};
  const cards=p.zones.deck.filter(card=>{
    if(cardData(card).type!=='Energy Combat'||attackPower(card,'hand')?.type!=='energy')return false;
    try {
      validateCardUse(declaring,owner,card,'hand',{attackType:'energy',preview:true,freeAttack:true});
      return true;
    } catch {return false;}
  });
  const chosen=pick(g,job,key,'Choose an energy attack on an Energy Combat card to use at no cost.',cards);
  if(chosen===null)return false;
  const [c]=chosen;
  if(c){
    finishCardUse(g,job);
    moveForPower(g,job,owner,'deck','combat',c);
    markCardUse(g,owner,c,'combat');
    const power=attackPower(c,'combat');
    Object.assign(attack,power,{uid:c.uid,cardId:c.id,name:cardName(c),zone:'combat',from:'deck',
      paidStages:(attack.paidStages||0)+4,focused:power.focused||attack.focused});
    if(attack.focused)attack.label='Focused energy attack';
    g.lastPlay={owner,uid:c.uid,from:'deck',to:'combat',version:g.version+1,
      cue:{kind:'attack',label:attack.label,detail:power.damage}};
    g.effectSource={owner,uid:c.uid,id:c.id,name:cardName(c),version:g.version+1};
    note(g,job,'Using '+cardName(c)+' in place of Orange Reflex.');
    queueCardEffects(g,owner,c,'combat','immediate',{attack:true,revealed:true,freeAttack:true});
  }
  shuffle(g,owner);
  return true;
}
function angerHit(op){
  if(op.op==='if'||op.op==='optional')return op.ops.length>0&&op.ops.every(angerHit);
  if(op.op==='angerSet')return op.target==='opponent'&&op.amount===0;
  if(op.op==='angerCount')return op.amount>0;
  return ['anger','angerChoice'].includes(op.op)&&
    (op.target==='opponent'?(op.sign??op.amount)<0:(op.sign??op.amount)>0);
}
function hitEffects(c,attack) {
  return structuredClone(compileCard(c).hit.filter(op=>
    (attack.empowerIndex===undefined||op.index<attack.empowerIndex)&&!(attack.earlyAnger&&angerHit(op))));
}
function timeHitEffects(g,job,op){
  const attack=g.pendingAttack;
  require(attack?.uid===job.source.uid,'This attack changed.');
  const hit=hitEffects(job.source,attack);
  if(!hit.length)return true;
  const anger=op.earlyAnger?hit.filter(angerHit):[];
  let source=op.nextRed?'Red Tooth Removal':'';
  if(!source&&op.swordplay&&anger.length<hit.length){
    const timing=choose(g,job,'swordplay','Gohan’s Swordplay Drill — use this HIT effect before defense as a secondary effect?',[
      {value:'yes',label:'Use before defense'},{value:'no',label:'Wait for a hit'}
    ]);
    if(timing===null)return false;
    if(timing[0]==='yes')source='Gohan’s Swordplay Drill';
  }
  if(source){
    attack.hitAsSecondary=true;
    job.ops.splice(job.pc+1,0,...hit);
    note(g,job,'Used the HIT effect before defense with '+source+'.');
  }else if(anger.length){
    attack.earlyAnger=true;
    job.ops.splice(job.pc+1,0,...anger);
    note(g,job,'Applied the anger effect before defense with Red Torso Chop.');
  }
  return true;
}

export function runCardEffectJob(g,job) {
  const p=g.players[job.owner];job.pc||=0;
  if(!job.pc&&job.context.attack&&g.powerDefense?.westKai){
    const attack=g.pendingAttack;
    if(attack.pureDefense)return true;
    if(attack.empowered)job.ops=job.ops.filter(op=>op.index===undefined||op.index<attack.empowerIndex);
  }
  // Another entry power can discard or blank this Setup before its turn.
  if(!job.pc&&job.context.optional&&job.source.zone==='noncombat'){
    const c=find(g,job.owner,'noncombat',job.source.uid);
    if(!c||!faceUp(g,c))return true;
  }
  while(job.pc<job.ops.length) {
    const op=job.ops[job.pc],key='op'+job.pc,seat=['opponent','opponentPerformer'].includes(op.target)?1-job.owner:job.owner;
    if(['opponentLevel','forcePasses','borrowHand','senseiAttack','shiftUltraRare','augmentZ','trainAbility','discardSenseiCards','recoverPermanent'].includes(op.op)){
      if(!runEventEffect(g,job,op,key))return false;
    } else if(op.op==='westKai'){if(!westKaiDefense(g,job))return false;}
    else if(op.op==='manual'){if(!manualChoice(g,job,key,op.text))return false;note(g,job,'Resolved printed exception on the table.');}
    else if(op.op==='optional') {
      // A declined cost must not be the only legal answer. Check the live
      // board here because an earlier effect can spend the last eligible card.
      const payment=op.ops.find(effect=>effect.op!=='require');
      if(op.ops.some(x=>x.op==='reflex') && g.pendingAttack?.uid!==job.source.uid){job.pc++;continue;}
      if(payment?.op==='stages' && payment.cost){
        const actor=payment.target==='performer'?controlledPersonality(g,job.owner):mp(p);
        if((actor===mp(p)?p.stages:actor.stages)<-payment.amount){job.pc++;continue;}
      }
      if(op.minimumDiscard&&p.zones.discard.length<op.minimumDiscard||
          payment?.op==='move'&&payment.cost&&targetsForMove(g,job,payment).length<payment.amount||
          op.requiresPermanent&&!targetsForMove(g,job,op.ops[0]).length){job.pc++;continue;}
      const cost=op.setupUse?setupUseCost(g,job.owner,job.source,job.source.zone):0;
      if(!setupCostReason(g,job.owner,cost)){
        const use=op.ops.some(effect=>effect.op==='manual'||effect.condition&&condition(g,job.owner,effect.condition)===null)
          ? {value:'yes',label:'Use effect (manual resolution)',needsRuling:true}
          : {value:'yes',label:'Use effect'};
        const r=choose(g,job,key,op.text,[use,{value:'no',label:'Skip'}]);if(r===null)return false;
        if(r[0]==='yes'){
          paySetupCost(g,job,cost);
          job.ops.splice(job.pc+1,0,...op.ops);
        }
      }
    } else if(op.op==='conditional'){let yes=condition(g,job.owner,op.condition);if(yes===null){const r=choose(g,job,key,'Does this condition apply? '+op.condition,[{value:'yes',label:'Yes — apply effect'},{value:'no',label:'No'}],{ruling:true});if(r===null)return false;yes=r[0]==='yes';}job.ops.splice(job.pc+1,0,...structuredClone(yes?op.yes:op.no));
    } else if(op.op==='if'||op.op==='require') {
      let yes=condition(g,job.owner,op.condition);
      if(yes===null){const r=choose(g,job,key,'Does this condition apply? '+op.condition,[{value:'yes',label:'Yes — apply effect'},{value:'no',label:'No'}],{ruling:true});if(r===null)return false;yes=r[0]==='yes';}
      if(op.op==='require')require(yes,'This card requires: '+op.text);
      else if(yes)job.ops.splice(job.pc+1,0,...op.ops);
    } else if(op.op==='angerChoice'){const r=choose(g,job,key,'Choose the anger change from this card.',Array.from({length:op.amount+1},(_,i)=>({value:String(i),label:String(i)})));if(r===null)return false;changeAnger(g,job,seat,Number(r[0])*op.sign);}
    else if(op.op==='angerTarget'){const r=choose(g,job,key,'Choose whose anger this card raises.',g.players.map((x,i)=>({value:String(i),label:x.name})));if(r===null)return false;changeAnger(g,job,Number(r[0]),op.amount);}
    else if(op.op==='angerDirection'){const r=choose(g,job,key,'Choose the effect.',[{value:'raise',label:'Raise opponent’s anger'},{value:'lower',label:'Lower opponent’s anger'}]);if(r===null)return false;changeAnger(g,job,seat,op.amount*(r[0]==='lower'?-1:1));}
    else if(op.op==='angerCount'){const owner=op.countTarget==='opponent'?1-job.owner:job.owner;const cards=g.players[owner].zones[op.zone].filter(c=>!op.name||cardName(c).toLowerCase()===op.name.toLowerCase());changeAnger(g,job,job.owner,op.amount*cards.length);}
    else if(op.op==='anger')changeAnger(g,job,seat,op.amount);
    else if(op.op==='angerSet')changeAnger(g,job,seat,op.amount-g.players[seat].anger);
    else if(op.op==='draw')drawCards(g,job,seat,op.until?Math.max(0,op.until-g.players[seat].zones.hand.length):op.amount,!!op.bottom);
    else if(op.op==='stageChoice'){const r=choose(g,job,key,'How many stages?',Array.from({length:op.amount+1},(_,i)=>({value:String(i),label:String(i)})));if(r===null)return false;gainStages(g,job,job.owner,Number(r[0]));}
    else if(op.op==='stages') {
      let target=['performer','opponentPerformer'].includes(op.target)?controlledPersonality(g,seat):mp(g.players[seat]);
      if(op.cost)require((target===mp(g.players[seat])?g.players[seat].stages:target.stages)>=-op.amount,'Not enough power stages to pay this cost.');
      if(['ownPersonality','opponentPersonality','anyPersonality'].includes(op.target)) {
        const owners=op.target==='anyPersonality'?[job.owner,1-job.owner]:[op.target==='opponentPersonality'?1-job.owner:job.owner];
        const candidates=owners.flatMap(owner=>{
          const player=g.players[owner];
          const allies=player.zones.allies.filter(card=>!card.faceDown);
          return [mp(player),...allies].map(card=>({owner,card}));
        });
        const options=candidates.map(({owner,card})=>{
          const [option]=cardOptions([card]);
          if(owners.length>1)option.label=g.players[owner].name+' — '+option.label;
          return option;
        });
        const selection=choose(g,job,key,'Choose a Personality.',options);
        if(selection===null)return false;
        const chosen=candidates.find(({card})=>card.uid===selection[0]);
        if(chosen)gainStages(g,job,chosen.owner,op.amount||0,{full:op.full,ally:chosen.card===mp(g.players[chosen.owner])?null:chosen.card});
      } else gainStages(g,job,seat,op.amount||0,{full:op.full,ally:target===mp(g.players[seat])?null:target});
    } else if(op.op==='move') {if(!performMove(g,job,op,key))return false;}
    else if(op.op==='search') {if(!searchCards(g,job,op,key))return false;}
    else if(op.op==='namePermanent') {
      // Name before searching. The list is public catalog information, so it
      // cannot disclose which titles or copies remain in the Life Deck.
      const titles=new Set(catalog.filter(c=>c.type==='Setup'||c.type==='Drill').map(c=>c.name));
      const r=choose(g,job,key,'Name a Setup or Drill to search for.',[...titles].sort().map(label=>({value:label,label})));
      if(r===null)return false;
      note(g,job,'Named '+r[0]+'.');
      job.ops.splice(job.pc+1,0,{op:'search',from:'deck',amount:1,to:'play',filter:'Setup or Drill',named:r[0]});
    } else if(op.op==='wishRecovery'){
      const powers=p.zones.dragonballs.map(ball=>({op:'optional',minimumDiscard:1,
        text:'Shuffle 3 discards into your Life Deck for '+cardName(ball)+'?',
        ops:[{op:'move',target:'self',from:'discard',to:'deck',amount:3,choose:true,shuffle:true}]}));
      job.ops.splice(job.pc+1,0,...powers);
    } else if(op.op==='placeInvitation'){
      const card=find(g,job.owner,'senseiDeck',job.source.uid);
      if(card && searchPlayZone(g,job.owner,card)==='noncombat'){
        moveForPower(g,job,job.owner,'senseiDeck','noncombat',card);
        queuePassiveTriggers(g,job.owner,'onPlay',{playedCard:card});
        note(g,job,'Put You’re Invited into play.');
      }
    } else if(op.op==='forceDeclaration'){
      g.forcedDeclarationTurn=g.turnNumber;
      note(g,job,'The opponent must declare Combat this turn. Effects that skip Combat still apply.');
    } else if(op.op==='longJourney') {
      state(p).longJourneyTurns=2;
      note(g,job,'Skip Combat this turn and on your next turn.');
    }
    else if(op.op==='orderDeck') {if(!orderDeck(g,job,op,key,seat))return false;}
    else if(op.op==='revealPermanents') {if(!revealPermanents(g,job,op,key))return false;}
    else if(op.op==='replaceDrawWithAllies') {if(!chooseAllyInsteadOfDraw(g,job,op,key))return false;}
    else if(op.op==='inspectDeck'){
      const cards=g.players[seat].zones.deck.slice(0,op.amount);
      if(cards.length&&choose(g,job,key,'Top cards in order. Continue to leave them in place.',cardOptions(cards),{min:0,max:0})===null)return false;
      if(job.trigger&&cards.length)note(g,job,'Checked the top '+cards.length+' cards of the Life Deck.');
    }else if(op.op==='revealDraw'){
      const [card]=drawCards(g,job,seat,1);
      if(card){
        event(g,job).revealed=cardOptions([card])[0].card;
        note(g,job,'Revealed '+cardName(card)+'.');
        if(matches(card,op.filter))job.ops.splice(job.pc+1,0,...op.ops);
      }
    }else if(op.op==='nameGuard'){
      const drill=find(g,job.owner,'drills',job.source.uid);
      if(drill&&faceUp(g,drill)){
        const names=[...new Set(catalog.filter(guardEligible).map(c=>c.name))].sort().map(label=>({label,value:label}));
        const choice=choose(g,job,key,'Name a card. Neither player can play or use it while this Drill is in play.',names);
        if(choice===null)return false;
        drill.namedCard=choice[0];
        note(g,job,'Named '+drill.namedCard+'. Neither player can play or use it.');
      }
    }else if(op.op==='keepOneBanishRest'){
      const cards=p.zones.deck.slice(0,op.amount);
      const protectedPile=nonDamageProtection(g,job.owner,'deck','removed',job);
      const selected=pick(g,job,key,'Choose 1 of the top 3 cards for your hand. '+(protectedPile?'The rest are protected.':'Banish the rest.'),cards);
      if(selected===null)return false;
      for(const card of cards)if(!protectedPile||card===selected[0])moveForPower(g,job,job.owner,'deck',card===selected[0]?'hand':'removed',card);
      if(selected.length)note(g,job,'Put 1 card into hand'+(protectedPile?'. '+protectedPile+' kept the rest in the Life Deck.':' and banished '+(cards.length-1)+'.'));
    }else if(op.op==='discardForName'){
      const choice=pick(g,job,key,'Discard a card. A Gohan Named card lets you name a Styled card.',p.zones.hand);
      if(choice===null)return false;
      if(choice[0]){
        moveForPower(g,job,job.owner,'hand','discard',choice[0]);
        if(matches(choice[0],'Gohan Named card'))job.ops.splice(job.pc+1,0,{op:'nameStyled'});
      }
    }else if(op.op==='nameStyled'||op.op==='setAside'){
      if(!nameAndSearch(g,job,key,op.op==='setAside'))return false;
    }else if(op.op==='returnAlly'){
      const ally=find(g,job.owner,'allies',job.source.uid);
      if(ally){
        moveForPower(g,job,job.owner,'allies','deck',ally);
        shuffle(g,job.owner);
      }
    }else if(op.op==='redrawHand'){
      const hand=[...p.zones.hand];
      for(const c of hand)moveForPower(g,job,job.owner,'hand','deck',c);
      shuffle(g,job.owner);
      drawCards(g,job,job.owner,hand.length);
    }
    else if(op.op==='hitTiming'||op.op==='swordplay') {
      if(!timeHitEffects(g,job,op.op==='swordplay'?{swordplay:true}:op))return false;
    } else if(op.op==='powerStrike'){
      const attack=g.pendingAttack;
      if(attack?.uid===job.source.uid && p.level>=2) {
        attack.focused=true;
        attack.label='Focused physical attack';
        attack.damage='AT +4 stages +4 life cards';
        note(g,job,'Level 2 or higher. Focused and +4 life cards.');
      }
    } else if(op.op==='crescentProtection'){
      state(p).crescentUntil=g.turnNumber+(g.turn===job.owner?2:1);
      note(g,job,'Non-damage effects cannot discard or banish cards from your hand, discard pile or Life Deck until your next turn.');
    } else if(op.op==='gohanKick'){
      g.gohansKick=period(g,'combat');
      note(g,job,'Neither player may end Combat or stop all physical or energy attacks with a card this Combat.');
    } else if(op.op==='reflex'){
      if(!replaceEnergyAttack(g,job,key))return false;
    } else if(op.op==='focusAttack'){
      const attack=g.pendingAttack;
      if(attack?.uid===job.source.uid&&!attack.focused){
        const drills=op.discardDrill?p.zones.drills.filter(c=>!protectedDrills(g,seat,c)):[];
        const choice=op.discardDrill
          ?pick(g,job,key,'Discard a Drill to make this attack focused, or skip.',drills,{min:0})
          :choose(g,job,key,'Make this attack focused without discarding a Drill?',[{value:'yes',label:'Focus attack'},{value:'no',label:'Skip'}]);
        if(choice===null)return false;
        if(op.discardDrill?choice.length:choice[0]==='yes'){
          if(op.discardDrill)moveForPower(g,job,seat,'drills','discard',choice[0]);
          attack.focused=true;
          attack.label='Focused '+attack.type+' attack';
          note(g,job,'The attack is focused.');
        }
      }
    } else if(op.op==='disablePersonalityPowers'){
      state(g.players[seat]).personalityDisabled=period(g,'combat');
      note(g,job,g.players[seat].name+' cannot use Personality powers or constant powers this Combat.');
    } else if(op.op==='unpreventable'){
      // Snapshot before defense. Pure Defense can defer the secondary effects
      // to HIT, when damage has already been applied.
      if(g.pendingAttack?.uid===job.source.uid){
        g.pendingAttack.unpreventable=true;
        note(g,job,'Damage from this attack cannot be prevented.');
      }
    } else if(op.op==='enduranceDelay'||op.op==='enduranceLimit') {
      if(g.pendingAttack?.uid===job.source.uid) {
        g.pendingAttack[op.op]=op.amount;
        note(g,job,op.op==='enduranceDelay'?'No Endurance on the first two life cards of damage.':'Endurance can be used at most twice against this attack.');
      }
    } else if(op.op==='android17Bonus') {
      state(p).android17Bonus=period(g,'combat');
      note(g,job,'Android 17 Named attacks deal +2 life cards this Combat.');
    } else if(op.op==='enduranceGrant') {
      if(op.tokui&&!p.tokui){job.pc++;continue;}
      const effects=state(p),combat=period(g,'combat');
      if(effects.endurance?.combat!==combat)effects.endurance={combat,grant:0,physical:0,boost:0};
      const rule=effects.endurance;
      rule.grant=Math.max(rule.grant,op.grant||0);
      rule.physical=Math.max(rule.physical,op.physical||0);
      rule.boost+=op.boost||0;
      note(g,job,op.boost?'Cards with Endurance gain +'+op.boost+' Endurance this Combat.':
        'Cards without Endurance gain Endurance '+(op.physical||op.grant)+(op.physical?' against physical attacks':'')+' this Combat.');
    } else if(op.op==='enduranceRule') {
      if(op.tokui&&!p.tokui){job.pc++;continue;}
      const applies=!op.needsNamekBall||g.players.some(x=>x.zones.dragonballs.some(c=>/^Namek Dragon Ball [56]$/.test(cardName(c))));
      if(applies){
        state(g.players[seat])[op.rule]=period(g,'combat');
        note(g,job,({
          retainEndurance:'Use Endurance without banishing the revealed cards this Combat.',
          retainSaiyanEndurance:'Use Saiyan Style Endurance without banishing those cards this Combat.',
          noEndurance:'Opponent cannot use Endurance this Combat.',
          noRedEndurance:'Opponent cannot use Endurance against Red attacks this Combat.',
          preventRemaining:'The next Endurance use this Combat prevents all remaining damage.'
        })[op.rule]);
      }
    } else if(op.op==='combatRule') {
      state(p)[op.rule]=period(g,'combat');
      note(g,job,op.rule==='earlyAnger'?'Anger HIT effects resolve before defense this Combat.':'Red attacks from hand gain Sword this Combat.');
    } else if(op.op==='payForEarlyHit'){
      if(p.zones.senseiDeck.length>=op.amount){
        const cost=pick(g,job,key,'Banish 5 Sensei Deck cards for the next Red attack’s HIT effects.',p.zones.senseiDeck,{min:op.amount,max:op.amount});
        if(cost===null)return false;
        for(const c of cost)moveForPower(g,job,job.owner,'senseiDeck','removed',c);
        state(p).nextRedHit=true;
        note(g,job,'The next Red attack uses its HIT effects before defense.');
      }else{
        note(g,job,'Fewer than 5 Sensei Deck cards. The next attack is unchanged.');
      }
    } else if(op.op==='branch') {
      if(job.trigger==='entry'&&cardName(job.source)==='Supreme West Kai'&&!p.zones.discard.length)return true;
      const r=choose(g,job,key,op.text,op.options.map((x,i)=>({value:String(i),label:x.label})));if(r===null)return false;
      job.ops.splice(job.pc+1,0,...structuredClone(op.options[Number(r[0])].ops));
    } else if(op.op==='setStages') {
      const player=g.players[seat],targets=op.all?[mp(player),...player.zones.allies]:[mp(player)];
      for(const c of targets)gainStages(g,job,seat,op.amount-(c===mp(player)?player.stages:c.stages),{ally:c===mp(player)?null:c});
    } else if(op.op==='levelUp') {
      if(g.players[seat].level<g.players[seat].personalities.length)levelUp(g,job,seat,{keepDrills:op.keepDrills});
    } else if(op.op==='levelDown') {
      if(op.atZero && (mp(g.players[seat]).uid!==job.source.uid || g.players[seat].stages!==0)){job.pc++;continue;}
      const player=g.players[seat],before=player.level;player.level=Math.max(1,player.level-1);
      if(before!==player.level){player.stages=Math.min(5,mp(player).maxStages||10);player.power=null;if(player.tablePowers)delete player.tablePowers.allyControl;discardDrillsOnLevelChange(g,job,seat);event(g,job).counters.push({owner:seat,counter:'level',before,after:player.level});}
    } else if(op.op==='edgeCount') {
      const max=Math.min(op.amount,p.zones.discard.length),r=choose(g,job,key,'How many cards from the '+op.edge+' of your discard pile?',Array.from({length:max+1},(_,i)=>({value:String(i),label:String(i)})));if(r===null)return false;
      job.ops.splice(job.pc+1,0,{op:'move',target:'self',from:'discard',to:op.to,edge:op.edge,amount:Number(r[0])});
    } else if(op.op==='skipNextCombat'||op.op==='endCombatAvailable') {
      const s=state(p);s.floating||={};s.floating[job.source.uid]||={};s.floating[job.source.uid][op.op==='skipNextCombat'?'skipCombat':'endCombat']=true;
    } else if(op.op==='endCombatIfPlayed') {
      if(g.phase==='Combat'&&!job.context.captured)job.ops.splice(job.pc+1,0,{op:'endCombat'});
    } else if(op.op==='returnBall') {
      const cards=g.players.flatMap((p,seat)=>p.zones.dragonballs.map(c=>({seat,c}))),r=choose(g,job,key,'Shuffle a Dragon Ball into its original owner’s Life Deck?',cards.map(x=>({...cardOptions([x.c])[0],value:x.seat+':'+x.c.uid})),{min:0,max:1});if(r===null)return false;
      if(r.length){const x=cards.find(x=>x.seat+':'+x.c.uid===r[0]),owner=x.c.originalOwner??x.seat;g.players[x.seat].zones.dragonballs=g.players[x.seat].zones.dragonballs.filter(c=>c.uid!==x.c.uid);event(g,job).moves.push({owner:x.seat,toOwner:owner,from:'dragonballs',to:'deck',id:x.c.id,name:cardName(x.c)});delete x.c.ballBlanked;delete x.c.ballPowerActive;x.c.uid=crypto.randomUUID();g.players[owner].zones.deck.push(x.c);shuffle(g,owner);}
    } else if(op.op==='supportLimit'||op.op==='supportMatch') {
      const owners=op.op==='supportMatch'?[1-job.owner]:[job.owner,1-job.owner];
      for(const owner of owners)for(const zone of op.op==='supportMatch'?['noncombat','drills']:['table']) {
        const player=g.players[owner],cards=zone==='table'?[...player.zones.noncombat,...player.zones.drills]:player.zones[zone],limit=op.op==='supportMatch'?p.zones[zone].length:op.amount,excess=Math.max(0,cards.length-limit);
        if(!excess)continue;
        const legal=cards.filter(c=>cardData(c).type!=='Drill'||!protectedDrills(g,owner,c));
        const count=Math.min(excess,legal.length);
        const r=pick(g,job,key+owner+zone,'Choose '+count+' Setup/Drill cards to discard.',legal,{min:count,max:count,seat:owner});if(r===null)return false;
        for(const c of r)moveForPower(g,job,owner,location(g,owner,c.uid),'discard',c);
      }
    } else if(op.op==='blankLocation') {
      const cards=g.players.flatMap((p,seat)=>p.zones.location.map(c=>({seat,c}))),r=choose(g,job,key,'Blank a Battleground or Location for this turn?',cards.map(x=>({...cardOptions([x.c])[0],value:x.seat+':'+x.c.uid})),{min:0,max:1});if(r===null)return false;
      if(r.length){const x=cards.find(x=>x.seat+':'+x.c.uid===r[0]);x.c.blankTurn=g.turnNumber;note(g,job,cardName(x.c)+' has a blank power box until the end of this turn.');}
    } else if(op.op==='reorderNamek') {
      const cards=p.zones.deck.slice(0,namekCount(g)),r=pick(g,job,key,'Choose these Life Deck cards in order, top card first.',cards,{min:cards.length,max:cards.length});if(r===null)return false;
      p.zones.deck.splice(0,cards.length,...r);note(g,job,'Reordered '+r.length+' cards on top of the Life Deck.');
    } else if(op.op==='banishSubtype') {
      const types=['Physical Combat','Energy Combat','Event','Setup','Drill','Main Personality','Mastery','Sensei','Dragon Ball','Location','Battleground'],r=choose(g,job,key,'Choose a card subtype to banish from your opponent’s discard pile.',types.map(t=>({value:t,label:t})));if(r===null)return false;
      for(const c of [...g.players[1-job.owner].zones.discard])if(cardData(c).type===r[0])moveForPower(g,job,1-job.owner,'discard','removed',c);
    } else if(op.op==='copyBall') {
      const seen=job.context.copiedIds||[job.source.id],cards=g.players.flatMap(p=>p.zones.dragonballs).filter(c=>c.uid!==job.source.uid&&!seen.includes(c.id)),r=pick(g,job,key,'Choose another Dragon Ball’s power.',cards);if(r===null)return false;
      if(r[0]){const id=r[0].id,program=compileCard(r[0]);job.context.copiedIds=[...seen,id];job.ops.splice(job.pc+1,0,...structuredClone(program.immediate));const s=state(p);s.copiedBalls||=[];s.copiedBalls.push({sourceUid:job.source.uid,cardId:id});note(g,job,'Uses '+cardName(r[0])+"'s power.");}
    } else if(op.op==='capture') {
      const r=pick(g,job,key,'Choose a Dragon Ball to capture.',g.players[1-job.owner].zones.dragonballs);if(r===null)return false;
      if(r[0])captureDragonBall(g,job.owner,r[0],job);
    } else if(op.op==='shuffle')shuffle(g,job.owner);
    else if(op.op==='berserk')state(p).berserkCombat=g.combatId??g.turnNumber;
    else if(op.op==='forbidPhysicalCards'){
      state(g.players[seat]).noPhysicalCards=period(g,'combat');
      note(g,job,g.players[seat].name+' cannot perform physical attack cards for the rest of Combat.');
    }
    else if(op.op==='assault'){
      state(p).assaultCombat=period(g,'combat');
      note(g,job,'For the rest of Combat, you may discard a Drill in your Attack Phase to perform a physical attack for AT +3 stages.');
    }
    else if(op.op==='floatingStop'){
      const stops=state(p).floatingStops||=[];
      stops.push({combat:g.combatId??g.turnNumber,attackType:op.attackType,name:cardName(job.source),uid:job.source.uid});
    }
    else if(op.op==='disableShields')state(g.players[1-job.owner]).shieldsDisabled=g.combatId??g.turnNumber;
    else if(op.op==='forbidAttack'){state(g.players[seat]).nextForbiddenAttack=op.attackType;}
    else if(op.op==='skipAttack'){g.players[seat].tablePowers||={};g.players[seat].tablePowers.skipNextAttack=true;}
    else if(op.op==='endCombat'){g.endCombatAfterAttack=true; if(!g.pendingAttack){g.phase='Discard';delete g.combatActor;delete g.endCombatAfterAttack;}}
    else if(op.op==='combatReduction') {
      (state(p).reductions ||= []).push({...op,name:cardName(job.source),combat:period(g,'combat')});
    }
    else if(op.op==='modifier')state(p).modifiers.push({...op,sourceName:cardName(job.source),turn:g.turnNumber,combat:g.combatId??g.turnNumber,afterAttack:g.pendingAttack?.effectId||g.pendingAttack?.version||0});
    else if(op.op==='activateBall'){const c=find(g,job.owner,'dragonballs',job.source.uid);if(c)c.ballPowerActive=true;}
    else if(op.op==='lookHand') {const r=choose(g,job,key,'Your opponent’s hand (only you can see these cards).',[{value:'done',label:'Continue'},...g.players[1-job.owner].zones.hand.map(c=>({...cardOptions([c])[0],value:c.uid}))],{min:0,max:0});if(r===null)return false;
      if(job.trigger)note(g,job,'Looked at the opponent’s hand.');
    }
    else if(op.op==='fixedLifeCost') {
      const stamina=g.pendingAttack?.type==='energy'&&p.zones.drills.some(c=>c.id==='frieza-072-black-energy-stamina-drill'&&faceUp(g,c));
      if(!stamina){require(p.zones.deck.length>op.amount,'Not enough Life Deck cards to pay this cost.');for(let i=0;i<op.amount;i++)moveForPower(g,job,job.owner,'deck','discard',p.zones.deck[0]);}
    }
    else if(op.op==='lifeCost') {
      require(g.pendingAttack?.uid===job.source.uid,'Choose this cost when declaring the attack.');
      const stamina=job.context.freeAttack||p.zones.drills.some(c=>c.id==='frieza-072-black-energy-stamina-drill'&&faceUp(g,c));
      const r=choose(g,job,key,'Choose the life-card cost X.',Array.from({length:op.max-op.min+1},(_,i)=>op.min+i).filter(n=>stamina||p.zones.deck.length>n).map(n=>({value:String(n),label:String(n)+(job.context.freeAttack?' damage (no cost)':stamina?' damage (cost: 1 stage)':' life cards')})));if(r===null)return false;
      require(r.length,'Not enough Life Deck cards to pay this cost.');g.pendingAttack.x=Number(r[0]);
      for(let i=0;i<(stamina?0:Number(r[0]));i++)moveForPower(g,job,job.owner,'deck','discard',p.zones.deck[0]);
    }
    else if(op.op==='empower') {
      const attack=g.pendingAttack;require(attack&&attack.uid===job.source.uid,'This attack changed.');
      const r=choose(g,job,key,'Use Empower for this attack?',[{value:'none',label:'Keep all printed effects'},...op.choices.map((x,i)=>({value:String(i),label:`Empower ${x.amount} — +${x.amount} life damage; omit later text`}))]);if(r===null)return false;
      if(r[0]!=='none') {
        const choice=op.choices[Number(r[0])];attack.empower=choice.amount;attack.empowerIndex=choice.index;
        job.context.empowered=true;job.context.empowerIndex=choice.index;job.context.empowerOffset=cardRules(job.source).search(new RegExp('Empower:? '+choice.amount));
        attack.empowered=true;attack.empowerOffset=job.context.empowerOffset;
        job.ops=job.ops.filter((x,i)=>i<=job.pc||x.index===undefined||x.index<choice.index);
        note(g,job,'Used Empower '+choice.amount+'.');
      }
    } else if(op.op==='discardDamagedAlly'){
      const ally=find(g,1-job.owner,'allies',op.uid);
      if(ally)moveForPower(g,job,1-job.owner,'allies','discard',ally);
    } else if(op.op==='cleanup')finishCardUse(g,job);
    else throw new Error('Unknown card effect.');
    job.pc++;
  }
  return true;
}

// Actual damage uses the separate Life Deck resolver. A multi-card effect
// triggers each active Black Bracing Drill once, even across several moves.
export function recordEffectMove(g, job, owner, from, to, card) {
  if(from==='hand' && to==='discard' && job.owner===1-owner && card.id==='super-17-025-hercules-crescent-punch' && !isNamedByGuard(g,card))
    enqueuePower(g,{kind:'cardEffect',owner,source:source(card,'discard'),trigger:'discard',ops:[{op:'draw',amount:2}]});
  if (g.phase !== 'Combat' || from !== 'deck' || !['discard','removed'].includes(to) || job.owner !== 1-owner) return;
  const combat = period(g,'combat');
  for (const drill of activeDrills(g,job.owner,'lost-episodes-004-black-bracing-drill')) {
    const reductions = state(g.players[job.owner]).reductions ||= [];
    const trigger = [drill.uid,job.source.uid,job.source.version ?? g.version+1].join(':');
    if (!reductions.some(r=>r.combat===combat && r.trigger===trigger))
      reductions.push({name:cardName(drill),life:4,combat,trigger});
  }
}

export function afterCardAttack(g,attack,blocked) {
  // A next-attack effect is consumed by the actual attack, never a preview.
  const defender=g.players[1-attack.owner].cardEffects;
  if (defender?.reductions) defender.reductions=defender.reductions.filter(r=>!r.next);
  const seat=attack.owner,c=find(g,seat,attack.zone,attack.uid)||{id:attack.cardId,uid:attack.uid};
  if(!blocked){queuePassiveTriggers(g,seat,'afterHit',attack);if((attack.resolution?.stages||0)+(attack.resolution?.dealt||0)>0)queuePassiveTriggers(g,1-seat,'afterDamaged',attack);}
  else queuePassiveTriggers(g,1-seat,'afterBlock',attack);
  const ops=blocked||attack.hitAsSecondary?[]:hitEffects(c,attack);
  if(!blocked&&attack.pureDefense)ops.unshift(...structuredClone(compileCard(c).immediate.filter(op=>
    !declarationCost(op)&&(!attack.empowered||op.index<attack.empowerIndex))));
  if (ops.length && concealedMaskedAttack(g,attack)) {
    const hit = ops.splice(0);
    ops.push({op:'optional', text:'Use this Masked attack’s HIT effect?', ops:[...hit, {
      op:'conditional', condition:'your opponent has 1 or more cards in their hand', no:[], yes:[
        {op:'move', target:'opponent', from:'hand', to:'discard', random:true, amount:1},
        {op:'draw', target:'opponent', amount:1}
      ]
    }]});
  }
  if(!blocked&&attack.resolution?.stages>0&&compileCard(c).discardDamagedAlly)
    ops.push({op:'discardDamagedAlly',uid:attack.resolution.targetUid});
  ops.push({op:'cleanup'});
  enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:seat,source:source(c,attack.from),ops,context:{blocked,pinpoint:!!(attack.focused && attack.orangePinpoint),empowered:attack.empowered,empowerIndex:attack.empowerIndex,empowerOffset:attack.empowerOffset}});
  const player=g.players[seat];if(player.cardEffects)player.cardEffects.modifiers=player.cardEffects.modifiers.filter(x=>!x.next||x.attackType&&x.attackType!==attack.type||x.afterAttack===(attack.effectId||attack.version));
  if(g.endCombatAfterAttack){g.phase='Discard';delete g.combatActor;delete g.endCombatAfterAttack;}
}
function clearBallPowers(g,c) {
  for(const p of g.players)if(p.cardEffects){
    p.cardEffects.modifiers=(p.cardEffects.modifiers||[]).filter(x=>x.sourceUid!==c.uid);
    p.cardEffects.copiedBalls=(p.cardEffects.copiedBalls||[]).filter(x=>x.sourceUid!==c.uid);
    if(p.cardEffects.floating)delete p.cardEffects.floating[c.uid];
  }
}
// No, Really Drill? marks the Dragon Ball, so removing the Drill or
// capturing the Ball cannot restore its text until it actually leaves play.
function blankDragonBalls(g) {
  if(!g.players.some((_,i)=>activeDrills(g,i,noReallyDrill).length))return;
  for(const p of g.players)for(const c of p.zones.dragonballs) {
    if(c.ballBlanked)continue;
    clearBallPowers(g,c);
    c.ballBlanked=true;
    c.ballPowerActive=false;
  }
}
export function dragonBallPlayed(g,seat,c,{capture=false}={}) {
  // Capturing cancels floating powers; continuous text follows its new controller.
  clearBallPowers(g,c);
  blankDragonBalls(g);
  if(c.ballBlanked){
    note(g,{owner:seat,source:source(c,'dragonballs')},'No, Really Drill? blanked this Dragon Ball until it leaves play.');
    checkDragonBallVictory(g,seat,capture);
    return;
  }
  c.ballPowerActive=!capture;
  if(capture&&combatRestriction(g,seat,c)){
    checkDragonBallVictory(g,seat,capture);
    return;
  }
  const program=compileCard(c),ops=capture?[{op:'optional',text:'Use all of '+cardName(c)+"'s Dragon Ball powers?",ops:[{op:'activateBall'},...structuredClone(program.immediate)]}]:structuredClone(program.immediate);
  enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:seat,source:source(c,'dragonballs'),ops,context:{captured:capture}});
  checkDragonBallVictory(g,seat,capture);
}
export function captureDragonBall(g,seat,c,job) {
  const other=g.players[1-seat],index=other.zones.dragonballs.findIndex(x=>x.uid===c.uid);require(index>=0,'This Dragon Ball has moved.');
  other.zones.dragonballs.splice(index,1);g.players[seat].zones.dragonballs.push(c);
  event(g,job).moves.push({owner:1-seat,toOwner:seat,from:'dragonballs',to:'dragonballs',id:c.id,name:cardName(c),uid:c.uid});
  note(g,job,'Captured '+cardName(c)+'.');dragonBallPlayed(g,seat,c,{capture:true});
}
export function checkDragonBallVictory(g,seat,captured=false) {
  const p=g.players[seat],groups=new Map();
  for(const c of p.zones.dragonballs){const m=dragonBallKey(cardName(c)).match(/^(.+? dragon ball)\s*(\d)/i);if(m){const key=m[1].toLowerCase();if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(m[2]);}}
  const complete=[...groups.values()].some(s=>s.size===7);
  if(!complete){delete p.dragonBallVictoryPending;return;}
  if(captured){p.dragonBallVictoryPending=true;return;}
  g.status='finished';g.winner=seat;g.powerQueue=[];delete g.pendingPower;note(g,{owner:seat,source:{id:'Dragon Balls',name:'Dragon Balls',zone:'dragonballs'}},'Wins by Dragon Ball Victory.');
}
export function cardPhaseTriggers(g,previous) {
  const phase=g.phase;
  if(phase==='Power Up' && previous!=='Power Up'){
    const owner=1-g.turn, opponent=g.players[owner];
    for(const setup of opponent.zones.noncombat) {
      if(opponent.zones.hand.length && faceUp(g,setup) && compileCard(setup).opposingPowerUp)
        queueCardEffects(g,owner,setup,'noncombat','opposingPowerUp',{optional:true,cleanup:true});
    }
  }
  if(phase==='Draw'&&previous!=='Draw'&&g.players[g.turn].dragonBallVictoryPending)checkDragonBallVictory(g,g.turn);
  const which=phase==='Combat'&&previous!=='Combat'?'entry':phase==='Draw'&&previous!=='Draw'?'turnStart':phase==='Rejuvenation'&&previous!=='Rejuvenation'?'rejuvenation':previous==='Combat'&&phase!=='Combat'?'endCombat':null;
  if(!which)return;
  if (which === 'turnStart' && activeSensei(g,g.turn) === 'shadow-dragon-194-kabito-kai-sensei') {
    const player = g.players[g.turn];
    if (player.zones.discard.length) enqueuePower(g,{kind:'cardEffect', key:'card-effect', owner:g.turn,
      source:source(player.sensei,'sensei'), trigger:which, context:{}, ops:[{op:'optional',
        text:'Put your bottom discard on the bottom of your Life Deck?',
        ops:[{op:'move',target:'self',from:'discard',to:'deck',edge:'bottom',bottom:true,amount:1}]}]});
  }
  if(which==='endCombat')for(const owner of [0,1])for(const c of [...g.players[owner].zones.combat])if(compileCard(c).remain)finishCardUse(g,{owner,source:source(c,'combat'),context:{forceCleanup:true}});
  if(which==='endCombat')for(const p of g.players){
    delete p.finalPhysicalUsed;
    if(p.cardEffects){
      delete p.cardEffects.berserkCombat;
      delete p.cardEffects.floatingStops;
      delete p.cardEffects.shieldsDisabled;
      delete p.cardEffects.personalityDisabled;
      delete p.cardEffects.shieldUses;
      delete p.cardEffects.reductions;
      delete p.cardEffects.redSword;
      delete p.cardEffects.earlyAnger;
      delete p.cardEffects.forcedPasses;
    }
  }
  if(which==='entry'){const defender=g.players[1-g.turn];for(const c of defender.zones.dragonballs){const f=defender.cardEffects?.floating?.[c.uid];if(f?.skipCombat){delete f.skipCombat;g.phase='Discard';delete g.combatActor;g.powerQueue=[];delete g.pendingPower;note(g,{owner:1-g.turn,source:source(c,'dragonballs')},'Skipped the declared Combat.');return;}}}
  for(const seat of [g.turn,1-g.turn]) {
    const p=g.players[seat];
    if(which==='endCombat' && p.cardEffects?.reservedDrills) {
      for(const {card,source} of p.cardEffects.reservedDrills){
        const zone=searchPlayZone(g,seat,card)||'discard';
        p.zones[zone].push(card);
        note(g,{owner:seat,source},cardName(card)+(zone==='drills'?' entered play.':' could not enter play and was discarded.'));
        if(zone==='drills')queuePassiveTriggers(g,seat,'onPlay',{playedCard:card});
      }
      delete p.cardEffects.reservedDrills;
    }
    // Queue all of the attacker's entering powers before any of the defender's.
    if(which==='entry'){
      returnTrainedCards(g,seat);
      queueEntryMastery(g,seat);
    }
    if(which==='endCombat')for(const c of p.zones.allies){
      if(c.helpTurn!==g.turnNumber)continue;
      delete c.helpTurn;
      enqueuePower(g,{kind:'cardEffect',owner:seat,source:source(c,'allies'),trigger:which,ops:[
        {op:'optional',text:'Shuffle Supreme Kai back into the Life Deck?',ops:[{op:'returnAlly'}]}
      ]});
    }
    if(which==='entry')for(const player of g.players)for(const c of player.zones.location) {
      if(faceUp(g,c)&&(seat===g.turn||compileCard(c).entryPlayers!=='attacker'))
        queueCardEffects(g,seat,c,'location','entry');
    }
    for(const [zone,cards] of [['mp',[mp(p)]],['noncombat',p.zones.noncombat],['drills',p.zones.drills],['dragonballs',p.zones.dragonballs]])for(const c of cards.filter(c=>c&&!c.faceDown)) {
      if(!faceUp(g,c)||zone==='dragonballs'&&c.ballPowerActive===false)continue;
      const program=compileCard(c);if(which==='turnStart'&&program.ownTurn&&seat!==g.turn)continue;
      if(program[which].length){
        if(c.id===flightTraining){
          if(p.zones.drills.some(d=>d.uid===c.attachedTo&&faceUp(g,d)))queueCardEffects(g,seat,c,zone,which);
        }else if(zone==='noncombat')queueCardEffects(g,seat,c,zone,which,{optional:true,cleanup:true});
        else queueCardEffects(g,seat,c,zone,which);
      }
      if(zone==='dragonballs')for(const copied of ballPowers(g,seat).filter(x=>x.card.uid===c.uid&&x.id!==c.id)){const prog=dragonBallEffects[copied.id];if(prog?.[which]?.length&&(!prog.ownTurn||seat===g.turn))enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:seat,source:source(c,zone),trigger:which,ops:structuredClone(prog[which]),context:{}});}
    }
  }
}
export function supportedConstant(text) {
  if ([
    'Your Drills other than Orange Focusing Drill cannot be discarded or banished unless you advance or lose a Personality level',
    'Dragon Balls in play or entering play while this Drill is in play have blank text boxes until they leave play or the game ends',
    'This effect continues if this Drill leaves play',
    "Your opponent's non-damage card effects cannot discard or banish cards from your Life Deck",
    'Your personality powers do not discard cards from your Life Deck',
    'Physical attacks against you deal a maximum of 3 stages of damage',
    'Damage from your attacks cannot be prevented by Endurance',
    'When your MP advances or loses a level, discard no Drills other than this Drill and Orange Focusing Drill',
    'Prevent 2 life cards of damage from each attack performed against you',
    'No player may play Dragon Balls',
    'This is not a Black Style card'
  ].includes(text)) return true;
  if(text==='While this Drill is in play, no player may play or use cards that end Combat')return true;
  if (['Your Setup and Drill cards in your Life Deck without Endurance have ENDURANCE 1 while this Drill is in play',
       'Cards in your Life Deck with Endurance have their Endurance increased by +1',
       'Cards with Endurance in your Life Deck gain +1 Endurance',
       'Cards in your Life Deck with Endurance gain +1 Endurance'].includes(text)) return true;
  if (text === "If Trunks is your MP, prevent 2 life cards of damage from your opponent's attacks" ||
      text === "When you discard or banish any number of cards from your opponent's Life Deck with a non-damage effect, prevent 4 life cards of damage from your opponent's attacks for the rest of Combat") return true;
  if(['All attacks deal +2 stages','Your Allies gain +2 PUR'].includes(text))return true;
  if (['Your attacks with "Sword" in the title deal +2 stages of damage',
       'You may use HIT effects on cards with "Sword" in the title as secondary effects',
       'Your attacks with "Sword" in the title do +2 life cards',
       'If you have Trunks in play, his PUR is +1'].includes(text)) return true;
  if (defenseShieldRule.test(text)) return true;
  return /^(?:(?:All (?:of )?)?Your (?:successful )?(?:physical |energy )?attacks (?:deal|do) \+\d+ (?:stages?|life cards?) of damage|(?:Your PUR|Your Main Personality's PUR) is \+\d+|Your opponents play with their hands revealed|Reduce damage from an? (?:physical|energy) attack against you (?:to|by) \d+ (?:life cards?|stages?)|Reduce (?:life card|stage) damage from all (?:physical|energy) attacks against you by \d+(?:, to a minimum of 0)?)$/i.test(text);
}
export function cardDamageModifiers(g,attack,card={id:attack.cardId}) {
  const p=g.players[attack.owner],mods=p.cardEffects?.modifiers||[];
  const active=mods.filter(x=>(x.duration==='turn'?x.turn===g.turnNumber:x.combat===(g.combatId??g.turnNumber))&&(!x.attackType||x.attackType===attack.type)&&(!x.next||x.afterAttack!==(attack.effectId||attack.version)));
  const out={stages:0,life:attack.empower||0,notes:attack.empower?['Empower +'+attack.empower+' life cards']:[]};
  const bonus=card?.id&&compileCard(card).conditionalLife;
  if(bonus&&condition(g,attack.owner,bonus.condition)){
    out.life+=bonus.amount;
    out.notes.push(cardName(card)+': +'+bonus.amount+' life cards');
  }
  if(g.players.some(x=>x.zones.location.some(c=>c.id===treeOfMight&&faceUp(g,c)))){
    out.stages+=2;out.notes.push('Tree of Might: +2 stages');
  }
  if(p.cardEffects?.android17Bonus===period(g,'combat') && matches(card,'Android 17 Named card')) {
    out.life+=2;out.notes.push('Android 17: +2 life cards');
  }
  if(swordAttack(g,attack,card)) {
    for(const [id,unit,label] of [[gohanSwordplay,'stages','stages'],[trunksSwordplay,'life','life cards']]) {
      const bonus=2*activeDrills(g,attack.owner,id).length;
      if(bonus){out[unit]+=bonus;out.notes.push(cardName({id})+': +'+bonus+' '+label);}
    }
    if(hasSwordOfTrunks(g,attack,card)){out.life+=3;out.notes.push('The Sword of Trunks: +3 life cards');}
  }
  if(attack.type==='physical'&&ballEffect(g,attack.owner,'physical3')){out.stages+=3;out.notes.push('Alternate Dende Dragon Ball 2: +3 stages');}
  const crackedStages=4*ballEffectCount(g,attack.owner,'attackStages4');
  if(crackedStages){out.stages+=crackedStages;out.notes.push('Cracked Dragon Ball 1: +'+crackedStages+' stages');}
  for(const x of active){out[x.unit]+=x.amount;out.notes.push(x.sourceName+': +'+x.amount+' '+x.unit);}
  return out;
}
export function cardPurBonus(g,seat,personality=mp(g.players[seat])) {
  const p=g.players[seat];let value=0;
  if(personalityCharacter(personality)==='trunks')value+=activeDrills(g,seat,trunksSwordplay).length;
  if(p.zones.allies.some(c=>c.uid===personality.uid))value+=2*activeDrills(g,seat,'shadow-dragon-138-orange-waiting-drill').length;
  for(const c of [...p.zones.drills,...p.zones.dragonballs].filter(c=>faceUp(g,c)&&c.ballPowerActive!==false))for(const x of compileCard(c).constants){const m=x.text.match(/^(?:Your PUR|Your Main Personality's PUR) is \+(\d+)$/i);if(m&&(!/Main Personality/i.test(x.text)||personality.uid===mp(p).uid))value+=Number(m[1]);}
  if (personality.uid === mp(p).uid && activeMastery(g,seat) === 'shadow-dragon-177-blue-amplified-mastery') value += 3;
  const opponent = g.players[1-seat];
  if (activeSensei(g,1-seat) === 'shadow-dragon-200-omega-shenron-sensei' &&
      String(opponent.alignment || cardData(mp(opponent)).alignment).toLowerCase() === 'villain') value -= 2;
  if(personality.uid===mp(p).uid)value+=4*ballEffectCount(g,seat,'mpPur4');
  if(personality.uid===mp(p).uid&&ballEffect(g,seat,'pur3'))value+=3;
  if(personality.uid===mp(p).uid&&ballEffect(g,seat,'namekPur'))value+=namekCount(g);
  return value;
}
export function revealedHand(g,seat) {return (g.players[1-seat]?.zones.drills||[]).some(c=>faceUp(g,c)&&/Your opponents play with their hands revealed/i.test(cardRules(c)));}

export function queuePassiveTriggers(g,seat,phase,attack) {
  if(phase==='onPlay'){
    if(attack.playedCard.id===noReallyDrill)blankDragonBalls(g);
    queueNamedUse(g,seat,attack.playedCard);
  }
  const p=g.players[seat],cards=[{c:controlledPersonality(g,seat),zone:'mp'},...p.zones.drills.map(c=>({c,zone:'drills'}))];
  for(const {c,zone} of cards.filter(x=>x.c&&faceUp(g,x.c))) {
    if(combatRestriction(g,seat,c))continue;
    if(zone==='mp'&&personalityPowersDisabled(g,seat))continue;
    const ops=(compileCard(c)[phase]||[]).filter(x=>!x.selfOnly||c.uid===attack.playedCard?.uid).filter(x=>!x.triggerAttackType||x.triggerAttackType===attack.type).filter(x=>!x.playFilter||matches(attack.playedCard,x.playFilter));
    if(!ops.length)continue;
    const limit=ops[0].triggerLimit,key=c.uid+':'+phase,s=state(p);s.triggers||={};
    if(limit&&s.triggers[key]===period(g,limit))continue;
    if(limit)s.triggers[key]=period(g,limit);
    enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:seat,source:source(c,zone),trigger:phase,ops:structuredClone(ops),context:{attack}});
  }
}

export function cardEndTurnPowers(g) {
  if(g.cardEndTurn===g.turnNumber)return;
  g.cardEndTurn=g.turnNumber;
  // Long Journey counts the turn it was used, then the owner's following turn.
  const effects=g.players[g.turn].cardEffects;
  if(effects?.longJourneyTurns&&--effects.longJourneyTurns===0)delete effects.longJourneyTurns;
  for (const {card,id} of ballPowers(g,g.turn)) {
    if (dragonBallEffects[id]?.continuous !== 'rejuvenationDiscard') continue;
    enqueuePower(g,{kind:'cardEffect', key:'card-effect', owner:g.turn, source:source(card,'dragonballs'), trigger:'endTurn', context:{},
      ops:[{op:'conditional', condition:'your opponent has 2 or more cards in their hand', no:[], yes:[
        {op:'move',target:'opponent',chooser:'opponent',from:'hand',to:'discard',choose:true,amount:1}
      ]}]});
  }
  for(const owner of [g.turn,1-g.turn]) {
    const p=g.players[owner];
    for(const {card,source} of p.cardEffects?.setAside||[]){
      const zone=searchPlayZone(g,owner,card);
      p.zones[zone||'discard'].push(card);
      note(g,{owner,source},cardName(card)+(zone?' entered play.':' could not enter play and was discarded.'));
      if(zone)queuePassiveTriggers(g,owner,'onPlay',{playedCard:card});
    }
    if(p.cardEffects)delete p.cardEffects.setAside;
    for(const {c,zone} of [{c:mp(p),zone:'mp'},...p.zones.noncombat.map(c=>({c,zone:'noncombat'})),...p.zones.drills.map(c=>({c,zone:'drills'})),...p.zones.dragonballs.map(c=>({c,zone:'dragonballs'}))])if(c&&faceUp(g,c)&&c.ballPowerActive!==false){const ops=compileCard(c).endTurn;if(zone==='noncombat'&&ops.length)queueCardEffects(g,owner,c,zone,'endTurn',{optional:true,cleanup:true});else queueCardEffects(g,owner,c,zone,'endTurn');}
  }
}

// Printed increases apply to the format's hand limit while the source is active.
export function cardHandLimit(g, seat) {
  const p=g.players[seat]; let limit=gtRules(g.format)?2:1;
  for(const c of [mp(p),...p.zones.drills,...p.zones.noncombat,...p.zones.dragonballs]) {
    if(!c||!faceUp(g,c)||c.ballPowerActive===false)continue;
    for(const sentence of cardRules(c).split(/\.\s*/)) {
      const m=sentence.match(/^(?:CONSTANT: )?You may (?:keep|have) (an?|\d+) additional cards?(?: in your hand)? (?:at the end of|during) (?:any |the |your )?(?:Discard|Rejuvenation) Steps?$/i);
      if(m)limit+=/^a/i.test(m[1])?1:Number(m[1]);
    }
  }
  return limit;
}
