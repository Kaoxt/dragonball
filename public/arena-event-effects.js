// Effects that choose a play from another zone are resolved by the standard
// declaration path after the source's cleanup. A pending command never comes
// from a client, and a saved power choice contains only stable card IDs.
import {cardData, cardName, cardRules, compileCard} from './card-rules.js?v=20261228-regional-deck';
import {attackPower, cardPlayPlan} from './card-play.js?v=20261228-regional-deck';
import {cardCostReason} from './arena-availability.js?v=20261228-regional-deck';
import {searchPlayZone, validateCardUse, validateCardPlacement, queuePassiveTriggers,
  queueCardEffects, cardPowerPlan} from './card-effects.js?v=20261228-regional-deck';
import {cardOptions, choose, pick, event, note, levelUp, discardDrillsOnLevelChange,
  moveForPower, tableAttackRestrictions, nonDamageProtection} from './table-powers.js?v=20261228-regional-deck';

function playable(g, owner, card, borrow) {
  const data=cardData(card);
  if (borrow && /Personality/.test(data.type)) return false;
  const zone=cardPlayPlan(card)?.to;
  if (!zone) return false;
  const attack=attackPower(card,'hand');
  if (!attack && !borrow) return false;
  if (!attack && ['noncombat','drills','location','dragonballs'].includes(zone)) {
    if (!searchPlayZone(g,owner,card)) return false;
    if (zone==='noncombat') {
      const plan=cardPowerPlan(g,owner,card,zone);
      return plan.actions.some(a=>a.key==='card'&&!a.reason) || !!attackPower(card,zone);
    }
    return true;
  }
  if (!attack && !compileCard(card).immediate.some(op=>op.op!=='require')) return false;
  try {
    validateCardUse(g,owner,card,'hand',{attackType:attack?.type||'',preview:true});
    validateCardPlacement(g,owner,card);
    tableAttackRestrictions(g,owner,card);
  } catch { return false; }
  // The newly acquired card itself cannot be discarded as a payment.
  return !cardCostReason(g,owner,card,'combat',attack);
}

function choosePlay(g,job,key,borrow) {
  const owner=job.owner, from=borrow?'hand':'senseiDeck', controller=borrow?1-owner:owner;
  const cards=g.players[controller].zones[from];
  const options=cardOptions(cards).map((option,i)=>({...option,disabled:!playable(g,owner,cards[i],borrow)}))
    .filter(option=>borrow||!option.disabled);
  const count=options.some(o=>!o.disabled)?1:0;
  const chosen=choose(g,job,key,borrow
    ? count?'Play and use a legal non-Personality card from your opponent’s hand.':'No legal card to use from your opponent’s hand.'
    :'Choose an attack from your Sensei Deck to play now.', options,{min:count,max:count});
  if (!chosen) return false;
  if (chosen.length) {
    // The chosen attack or Event consumes this Attack Phase, not both cards.
    job.consume=false;
    g.effectPlay={owner,controller,from,uid:chosen[0]};
  }
  return true;
}

function putInPlay(g,job,c) {
  const owner=job.owner, zone=searchPlayZone(g,owner,c);
  if (!zone || !moveForPower(g,job,owner,'discard',zone,c)) return;
  if (zone==='allies') c.stages=Math.min(3,c.maxStages||10);
  note(g,job,'Played '+cardName(c)+' from the discard pile.');
  queuePassiveTriggers(g,owner,'onPlay',{playedCard:c});
  if (zone==='noncombat' && /When you (?:place|play) this card in play/i.test(cardRules(c)))
    queueCardEffects(g,owner,c,zone,'immediate',{cleanup:true});
}

function changeOpponentLevel(g,job,key) {
  const seat=1-job.owner, opponent=g.players[seat], before=opponent.level;
  const levels=opponent.personalities.map((c,i)=>({value:String(i+1),label:'Level '+(i+1)+' · '+cardName(c)}))
    .filter(option=>Number(option.value)!==before);
  const selected=choose(g,job,key,'Choose your opponent’s new Main Personality level or leave it unchanged.',
    [...levels,{value:'stay',label:'Leave unchanged'}]);
  if (!selected) return false;
  const target=Number(selected[0]);
  if (target>before) levelUp(g,job,seat,{target});
  if (target<before) {
    opponent.level=target;
    opponent.stages=Math.min(5,opponent.personalities[target-1].maxStages??10);
    opponent.power=null;
    if(opponent.tablePowers)delete opponent.tablePowers.allyControl;
    event(g,job).counters.push({owner:seat,counter:'level',before,after:target});
    discardDrillsOnLevelChange(g,job,seat);
  }
  if(before!==opponent.level)note(g,job,opponent.name+' moved to level '+target+'.');
  return true;
}

export function returnTrainedCards(g,seat) {
  const p=g.players[seat];
  if (!p.trained?.length) return;
  const cards=p.trained.splice(0);
  for(const c of cards) { c.uid=crypto.randomUUID();p.zones.hand.push(c); }
  note(g,{owner:seat,source:{...p.mastery,zone:'mastery'}},'Returned '+cards.length+' trained card(s) to hand.');
}

export function runEventEffect(g,job,op,key) {
  const owner=job.owner, p=g.players[owner], q=g.players[1-owner];
  switch (op.op) {
    case 'opponentLevel': return changeOpponentLevel(g,job,key);
    case 'forcePasses': {
      if ([...q.zones.discard,...q.zones.removed].some(c=>cardName(c)==='Breakfall')) {
        note(g,job,'Breakfall prevents Dazed.');
      } else {
        const effects=q.cardEffects||={uses:{},modifiers:[]};
        effects.forcedPasses=op.amount;
        note(g,job,q.name+' must pass their next '+op.amount+' Attack Phases this Combat.');
      }
      break;
    }
    case 'borrowHand': return choosePlay(g,job,key,true);
    case 'senseiAttack': return choosePlay(g,job,key,false);
    case 'recoverPermanent': {
      // The top of the discard pile is the last card. Skip duplicates and
      // incompatible Drills, illegal Allies, and cards under a naming effect.
      const c=p.zones.discard.findLast(c=>['noncombat','drills','allies'].includes(searchPlayZone(g,owner,c)));
      if (c) putInPlay(g,job,c);
      else note(g,job,'No playable Setup, Drill or Ally in your discard pile.');
      break;
    }
    case 'shiftUltraRare': {
      if (!p.zones.hand.length || nonDamageProtection(g,owner,'hand','discard',job)) break;
      const chosen=pick(g,job,key,'Shift an Ultra Rare card. Discard one card from your hand.',p.zones.hand);
      if(!chosen)return false;
      if (chosen.length && moveForPower(g,job,owner,'hand','discard',chosen[0]))
        job.ops.splice(job.pc+1,0,{op:'search',amount:1,from:'deck',to:'hand',filter:'Ultra Rare card'});
      break;
    }
    case 'augmentZ': {
      const eligible=p.zones.noncombat.filter(c=>cardData(c).game!=='Dragon Ball GT' &&
        p.zones.discard.some(d=>cardName(d)===cardName(c)&&searchPlayZone(g,owner,d)==='noncombat'));
      if(!eligible.length)break;
      const [c]=eligible;
      const selected=eligible.length===1?[c]:pick(g,job,key,'Augment a DBZ Setup in play.',eligible);
      if(!selected)return false;
      for (const copy of [...p.zones.discard]) {
        if (cardName(copy)===cardName(selected[0]) && searchPlayZone(g,owner,copy)==='noncombat')putInPlay(g,job,copy);
      }
      break;
    }
    case 'trainAbility': {
      if(!p.mastery)break;
      const cards=p.zones.discard.filter(c=>/(?:^|[.!?]\s+)Ability\./i.test(cardRules(c)));
      if(!cards.length)break;
      const selected=pick(g,job,key,'Train an Ability under your Mastery until you next enter Combat.',cards);
      if(!selected)return false;
      const [c]=selected;
      p.zones.discard.splice(p.zones.discard.indexOf(c),1);
      (p.trained||=[]).push(c);
      note(g,job,'Trained '+cardName(c)+' under the Mastery.');
      break;
    }
    case 'discardSenseiCards': {
      const candidates=[1-owner,owner].flatMap(seat=>g.players[seat].zones.senseiDeck.map(c=>({seat,c})));
      const options=candidates.map(({seat,c})=>({...cardOptions([c])[0],label:g.players[seat].name+' · '+cardName(c)}));
      const selected=choose(g,job,key,'Choose any cards from the Sensei Decks to discard.',options,{min:0,max:options.length});
      if (!selected)return false;
      for (const {seat,c} of candidates)if(selected.includes(c.uid))moveForPower(g,job,seat,'senseiDeck','discard',c);
      break;
    }
    default: throw new Error('Unknown Event effect.');
  }
  return true;
}
