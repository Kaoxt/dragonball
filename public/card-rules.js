import {dragonBallEffects} from './dragon-ball-effects.js';
import { catalog } from './cards/catalog.js';
import {personalityCharacter} from './cards/personality-identity.js';
import { saiyanPlayRules } from './cards/saiyan-play-rules.js';
import { legacyPlayRules,legacyAlignments } from './cards/legacy-play-rules.js';
// Expanded CRD, Freestyle Drills. The Trunks #42 artwork uses the blue
// template, but Breakthrough Drill has no Style in play or during searches.
export const arenaCatalog = catalog.map(c => c.id === 'trunks-042-breakthrough-drill'
  ? {...c, style:'Freestyle'} : c);
const cards = new Map(arenaCatalog.map(c => [c.id, c]));
export const cardData = c => {const data=cards.get(c?.id)||c||{};return !data.alignment&&legacyAlignments[data.id]?{...data,alignment:legacyAlignments[data.id]}:data;};
export const cardRules = c => c?.gtPower?.rules || cardData(c).rules || legacyPlayRules[c?.id] || saiyanPlayRules[c?.id] || '';
export const cardName = c => cardData(c).name || c?.name || 'Card';
const number = s => /^(?:a|an|one|the)$/i.test(s) ? 1 : Number(s);
const quantity = '(\\d+|a|an|one|the)';
const normalize = s => s.replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
export function namedForPersonality(personality, c) {
  if (/Personality|Mastery|Sensei|Dragon Ball/.test(cardData(c).type || '')) return false;
  const character = personalityCharacter(personality),
    aliases = character === 'majin buu' ? ['majin buu', 'buu'] : character === 'mighty mask' ? ['mighty mask',
      'goten', 'kid trunks'
    ] : character === 'ginyu force' ? ['captain ginyu', 'jeice', 'guldo', 'recoome', 'burter'] : [character];
  return aliases.some(n => n && new RegExp('(?:^|[^a-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '(?:[^a-z]|$)', 'i').test(cardName(c)));
}

const cache = new Map();
const manual = text => ({op:'manual', text});

// Older printings (including T-Rex Defense) omit the Defense Shield label.
export const defenseShieldRule = /(?:^|\. )(?:Defense Shield: )?(?:When defending in Combat, )?Stops? the first (2 )?unstopped (physical or energy |energy or physical |physical |energy )?attacks?(?: performed)?(?: against (Gohan|you))?(?: (?:in|during|this|each) Combat)?(?:, or only the first if you declared a Tokui Waza)?(?:\.|$)/i;

// Each rule must consume a whole clause. Unrecognized conditions remain explicit
// table choices; a substring must never silently activate part of a different power.
export function compileClause(input) {
  let text = normalize(input).replace(/[.]$/,'').trim().replace(/that opponent's/gi,"your opponent's"), m;
  if (!text) return [];
  if ((m=text.match(/^Look at the top (\d+) cards of (your|your opponent's) Life Deck and return them (?:to the top )?in any order$/i)))
    return [{op:'orderDeck',amount:Number(m[1]),target:m[2].toLowerCase()==='your'?'self':'opponent'}];
  if (/^For this Combat, any HIT effects that raise your anger or lower your opponent's anger become secondary effects$/i.test(text))
    return [{op:'combatRule',rule:'earlyAnger'}];
  if (/^Your opponent cannot use Personality(?: powers)? or constant powers for (?:this|the rest of) Combat$/i.test(text))
    return [{op:'disablePersonalityPowers',target:'opponent'}];
  if (/^this attack cannot be prevented; raise your anger 1 level$/i.test(text))
    return [{op:'unpreventable'},{op:'anger',target:'self',amount:1}];
  if (/^this Combat your Red attacks from hand gain Sword at the end of their titles while in use$/i.test(text))
    return [{op:'combatRule',rule:'redSword'}];
  if (/^Banish 5 cards from your Sensei Deck to make the HIT effects of your next Red attack secondary effects instead$/i.test(text))
    return [{op:'payForEarlyHit',amount:5}];
  if (/^advance your MP 1 level$/i.test(text))return [{op:'levelUp'}];
  if (/^put a Trunks or Kid Trunks Named card from your discard pile into your hand$/i.test(text))
    return [{op:'search',from:'discard',filter:'Trunks or Kid Trunks Named card',to:'hand',amount:1}];
  if (/^search your Life Deck for a Dragon Ball and play it$/i.test(text))
    return [{op:'search',from:'deck',filter:'Dragon Ball',to:'play',amount:1}];
  if (/^For this Combat, you cannot perform a Final Physical Attack, but you may discard a card from your hand to perform a physical attack$/i.test(text)) return [{op:'berserk'}];
  if ((m=text.match(/^Stops? all (?:(physical|energy) )?attacks(?: against you| from an opponent| your opponent performs)? for the (?:rest|remainder) of (?:this )?Combat$/i)))
    return [{op:'floatingStop',attackType:m[1]?.toLowerCase()||''}];
  if (/^Your opponent cannot use Defense Shields for the rest of Combat$/i.test(text)) return [{op:'disableShields'}];
  if (/^Banish all cards in all discard piles$/i.test(text)) return [{op:'move',target:'either',from:'discard',to:'removed',amount:Number.MAX_SAFE_INTEGER}];
  if (/^Banish your opponent's discard pile$/i.test(text)) return [{op:'move',target:'opponent',from:'discard',to:'removed',amount:Number.MAX_SAFE_INTEGER}];
  if (/^Your opponent discards all their Drills in play$/i.test(text)) return [{op:'move',target:'opponent',from:'drills',to:'discard',amount:Number.MAX_SAFE_INTEGER}];
  if (/^(?:Then )?take the (?:top or bottom|bottom or top) card of your discard pile into your hand$/i.test(text)) {
    return [{op:'branch',text,options:['top','bottom'].map(edge=>({label:'Take the '+edge+' card',ops:[
      {op:'move',target:'self',from:'discard',to:'hand',amount:1,edge}
    ]}))}];
  }
  text=text.replace(/^(Raise|Lower) (your|your opponent's|an opponent's) anger by /i,'$1 $2 anger ')
    .replace(/^(Raise|Lower) your opponent's (?:Main Personality|MP)'s anger /i,"$1 your opponent's anger ")
    .replace(/^Lower (?:their|all opponents') anger /i,"Lower your opponent's anger ")
    .replace(/^Lower opposing anger /i,"Lower your opponent's anger ")
    .replace(/^Your opponent gains (\d+) anger$/i,"Raise your opponent's anger $1 levels")
    .replace(/^(?:Your )?Opponent loses (\d+) anger$/i,"Lower your opponent's anger $1 levels");
  if((m=text.match(/^(Raise|Lower) (your|your opponent's) anger up to (\d+)(?: levels?)?$/i)))return [{op:'angerChoice',target:m[2].toLowerCase()==='your'?'self':'opponent',amount:Number(m[3]),sign:/^Lower/i.test(m[1])?-1:1}];
  if((m=text.match(/^(Raise|Lower|Set) (?:all|both|each) players?'? anger (to )?(\d+)(?: levels?)?$/i)))return ['self','opponent'].map(target=>({op:m[2]?'angerSet':'anger',target,amount:Number(m[3])*(/^Lower/i.test(m[1])&&!m[2]?-1:1)}));
  if((m=text.match(/^All players gain (\d+) anger$/i)))return ['self','opponent'].map(target=>({op:'anger',target,amount:Number(m[1])}));
  if((m=text.match(/^Raise (?:either player's|your or your opponent's) anger (\d+)(?: levels?)?$/i)) || (m=text.match(/^Raise your anger or your opponent's anger (\d+)(?: levels?)?$/i)))return [{op:'angerTarget',amount:Number(m[1])}];
  if((m=text.match(/^Raise or lower your opponent's anger (\d+)(?: levels?)?$/i)))return [{op:'angerDirection',target:'opponent',amount:Number(m[1])}];
  if((m=text.match(/^Raise your anger (\d+) levels? for each Dragon Ball (you|your opponent) controls?$/i)))return [{op:'angerCount',amount:Number(m[1]),countTarget:m[2]==='you'?'self':'opponent',zone:'dragonballs'}];
  if((m=text.match(/^Raise your anger (\d+) levels? for each (.+) in your discard pile$/i)))return [{op:'angerCount',amount:Number(m[1]),countTarget:'self',zone:'discard',name:m[2]}];
  if((m=text.match(/^(Raise|Lower) (your|an opponent's|your opponent's) anger (\d+) levels?, or (\d+) levels? instead if (.+)$/i)))return [{op:'conditional',condition:m[5],yes:compileClause(`${m[1]} ${m[2]} anger ${m[4]} levels`),no:compileClause(`${m[1]} ${m[2]} anger ${m[3]} levels`)}];
  if((m=text.match(/^Banish (\d+) (?:of )?your Allies to (.+)$/i)))return [{op:'move',target:'self',from:'table',filter:'Allies',to:'removed',choose:true,cost:true,amount:Number(m[1])},...compileClause(m[2])];
  if((m=text.match(/^Lower (?:an|your) opponent's anger (\d+) levels and their Main Personality (\d+) stages$/i)))return [{op:'anger',target:'opponent',amount:-Number(m[1])},{op:'stages',target:'opponent',amount:-Number(m[2])}];

  if (/^(?:You may )?Use this power (?:twice|\d+ times) per Combat$|^Use during your Attack Phase$|^Do not use the AT$/i.test(text)) return [];
  if (/^(?:This (?:card|attack) stays|Remains) in play to be used \d+ more times? this Combat$/i.test(text)) return [];
  if (/^(?:Shuffle|Place|Put) this(?: card)? (?:into|on the bottom of) your Life Deck after use$/i.test(text)) return [];
  if ((m=text.match(/^(?:Physical|Energy) attack costing (\d+) life cards?$/i))) return [{op:'fixedLifeCost',amount:Number(m[1])}];
  if (/^Capture a Dragon Ball(?: from your opponent)?$/i.test(text)) return [{op:'capture'}];
  if ((m=text.match(/^Choose (\d+) cards? from your discard pile and (?:put|place) them on the bottom of your Life Deck$/i))) return [{op:'move',target:'self',from:'discard',to:'deck',choose:true,bottom:true,amount:Number(m[1])}];
  if ((m=text.match(/^(?:Put|Place) the (top|bottom) card of your discard pile into your hand$/i))) return [{op:'move',target:'self',from:'discard',to:'hand',edge:m[1].toLowerCase(),amount:1}];
  if ((m=text.match(/^Shuffle the (top|bottom) card of your discard pile into your Life Deck$/i))) return [{op:'move',target:'self',from:'discard',to:'deck',edge:m[1].toLowerCase(),amount:1,shuffle:true}];
  if (/^Raise your Personality to its highest power stage$/i.test(text)) return [{op:'stages',target:'performer',full:true}];
  if (/^You must have an Ally in play to use this card$/i.test(text)) return [{op:'require',condition:'you have an ally in play',text}];
  if ((m=text.match(/^Your opponent discards (\d+) random cards? from their hand$/i))) return [{op:'move',target:'opponent',from:'hand',to:'discard',random:true,amount:Number(m[1])}];
  if (/^(?:\(?Limit [\s\S]+?\)?|Endurance:? (?:\d+|X)|Sensei Deck(?: only)?|Starburst|Banish after use|This attack (?:is focused|is unstoppable|cannot be stopped(?: or prevented)?))$/i.test(text)) return [];
  if (/^(?:Focused |Unstoppable )?(?:Physical|Energy) attack(?: costing \d+ (?:power )?stages?)?$/i.test(text) || /^DAMAGE: /i.test(text)) return [];
  if (/^(?:Or )?Stops? (?:a|an|any|one|all) (?:(?:physical|energy|or|and|focused|non-focused) )*attacks?$/i.test(text)) return [];
  if(/^(?:This )?Damage(?: from this attack)? cannot be (?:reduced or )?prevented$/i.test(text)||/^X (?:=|is) /i.test(text))return [];
  if(/^Remain:? \d+$|^Remains in play to be used \d+ more times this Combat$/i.test(text))return [];
  if(/^Stops? an? (?:physical|energy) attack, even if (?:it|the attack) cannot be stopped$/i.test(text))return [];
  if (/^Empower(?: |: )\d+$/i.test(text)) return [];
  if((m=text.match(/^Choose any cards in your discard pile and banish them$/i)))return [{op:'move',target:'self',from:'discard',to:'removed',choose:true,optional:true,amount:99}];
  if((m=text.match(/^Energy attack costing X life cards, where X is (\d+)-(\d+)$/i)))return [{op:'lifeCost',min:Number(m[1]),max:Number(m[2])}];
  if((m=text.match(/^(Saiyan|Namekian) Heritage only$/i)))return [{op:'require',condition:m[1].toLowerCase()+'Heritage',text}];
  if(/^Prevent \d+ stages? and \d+ life cards? of damage from an? attack$/i.test(text))return [];
  if((m=text.match(/^(Piccolo and Nail|Vegeta and Majin Vegeta|Krillin|Piccolo|Nail|Trunks|Goten|Bojack|Majin|Cell|Vegeta|Goku|Gohan|Uub|Majin Buu|Android \d+) only$/i)))return [{op:'require',condition:'named:'+m[1],text}];
  if ((m=text.match(/^(?:Heroes|Villains) only$/i))) return [{op:'require',condition:/Heroes/i.test(text)?'hero':'villain',text}];
  if ((m=text.match(/^You may (.+)$/i))) return [{op:'optional',text,ops:compileClause(m[1])}];
  if ((m=text.match(/^If (.+?), (.+)$/i))) return [{op:'if',condition:m[1],text,ops:compileClause(m[2])}];
  if ((m=text.match(/^(Raise|Lower) (your|your opponent's|an opponent's|each opponent's) anger (\d+)(?: levels?)?$/i))) return [{op:'anger',target:/^your$/i.test(m[2])?'self':'opponent',amount:Number(m[3])*(/^lower$/i.test(m[1])?-1:1)}];
  if ((m=text.match(/^(?:Raise|Lower|Set) (your|your opponent's|an opponent's) anger to (\d+)$/i))) return [{op:'angerSet',target:m[1]==='your'?'self':'opponent',amount:Number(m[2])}];
  if((m=text.match(/^Gain (\d+) anger$/i)))return [{op:'anger',target:'self',amount:Number(m[1])}];
  if((m=text.match(/^Gain up to (\d+) stages?$/i)))return [{op:'stageChoice',amount:Number(m[1])}];
  if ((m=text.match(/^Gain (\d+) (?:power )?stages?$/i))) return [{op:'stages',target:'performer',amount:Number(m[1])}];
  if (/^(?:Raise|Set) your (?:Main Personality|MP) to (?:its|his|her|their) highest (?:power )?stage$/i.test(text)) return [{op:'stages',target:'mp',full:true}];
  if ((m=text.match(/^(?:Raise|Lower) (your Main Personality|your MP|your opponent's (?:Main Personality|MP|Personality)|an opponent's Personality|1 of your personalities) (\d+) (?:power )?stages?(?:,? to a minimum of 0)?$/i))) return [{op:'stages',target:m[1].startsWith('1 ')?'ownPersonality':/opponent/.test(m[1])?'opponentPersonality':'mp',amount:Number(m[2])*(/^Lower/i.test(text)?-1:1)}];
  if (/^Raise (?:1|one|any one) of your personalities to (?:its|his|her|their) highest (?:power )?stage$/i.test(text)) return [{op:'stages',target:'ownPersonality',full:true}];
  if(/^Draw the bottom card of your Life Deck$/i.test(text))return [{op:'draw',amount:1,bottom:true}];
  if ((m=text.match(/^Draw the top (\d+) cards? of your Life Deck$/i))) return [{op:'draw',amount:Number(m[1])}];
  if ((m=text.match(/^Draw (a|an|one|\d+) cards?(?: from your Life Deck)?$/i))) return [{op:'draw',amount:number(m[1])}];
  if ((m=text.match(/^Draw (?:cards )?until you have (\d+) cards in your hand$/i))) return [{op:'draw',until:Number(m[1])}];
  if ((m=text.match(/^Draw the (top|bottom) (?:(\d+) )?cards? (?:of|from) your discard pile$/i))) return [{op:'move',from:'discard',to:'hand',target:'self',edge:m[1],amount:Number(m[2]||1)}];
  if ((m=text.match(new RegExp('^(?:Place|Put|Return) (?:the )?(top|bottom) (?:(\\d+) )?cards? (?:of|from) your discard pile (?:on|at|to) (?:the )?(top|bottom) of your Life Deck$','i')))) return [{op:'move',target:'self',from:'discard',to:'deck',edge:m[1],bottom:m[3]==='bottom',amount:Number(m[2]||1)}];
  if ((m=text.match(/^(?:Place|Put|Return|Shuffle) (?:up to )?(\d+|a|an|one) cards? (?:from|in) your discard pile (?:on|at|to|into) (?:the )?(top|bottom)? ?(?:of )?your (Life Deck|hand)$/i))) return [{op:'move',target:'self',from:'discard',to:/hand/i.test(m[3])?'hand':'deck',amount:number(m[1]),choose:true,optional:/up to/i.test(text),bottom:m[2]==='bottom',shuffle:/^shuffle/i.test(text),ordered:m[2]==='top'}];
  if ((m=text.match(/^Choose (?:up to )?(\d+) cards? in your discard pile and (?:place|put|shuffle) (?:it|them) (?:on|at|to|into) (?:the )?(top|bottom)? ?(?:of )?your Life Deck$/i))) return [{op:'move',target:'self',from:'discard',to:'deck',amount:Number(m[1]),choose:true,optional:/up to/i.test(text),bottom:m[2]==='bottom',shuffle:/and shuffle/i.test(text),ordered:m[2]==='top'}];
  if ((m=text.match(/^(?:Banish|Discard) (?:the )?(top|bottom) (?:(\d+) )?cards? (?:of|from) (your|your opponent's|an opponent's|their) (Life Deck|discard pile)$/i))) return [{op:'move',target:m[3]==='your'?'self':'opponent',from:/Life Deck/i.test(m[4])?'deck':'discard',to:/^Banish/i.test(text)?'removed':'discard',edge:m[1],amount:Number(m[2]||1)}];
  if ((m=text.match(/^(?:Your opponent|An opponent|They) (?:must )?(?:discard|discards|banish|banishes) (\d+|a|an|one) cards? from (?:their|his|her) hand$/i))) return [{op:'move',target:'opponent',chooser:'opponent',from:'hand',to:/banish/i.test(text)?'removed':'discard',choose:true,amount:number(m[1])}];
  if ((m=text.match(/^(Discard|Banish) (\d+|a|an|one) cards? from your hand(?: to (.+))?$/i))) {
    const cost={op:'move',target:'self',from:'hand',to:/banish/i.test(m[1])?'removed':'discard',amount:number(m[2]),choose:true,cost:!!m[3]};
    return m[3]?[cost,...compileClause(m[3])]:[cost];
  }
  text=text.replace(/^(Discard|Banish) all of /i,'$1 all ').replace(/^banish an opponent's /i,"Banish your opponent's ");
  text=text.replace(/^(Discard|Banish) (up to )?(\d+) of (your|your opponent's|your opponents') /i,'$1 $2$3 $4 ');
  // Older cards call the opponent "the defender" and list the same
  // permanent types in a different order. Keep the complete clause anchored.
  const targetText=text.replace(/ of your choice$/i,'')
    .replace(/^(Discard|Banish) (up to )?(\d+|one) of (your|the defender's) /i,'$1 $2$3 $4 ')
    .replace(/^(Discard|Banish) (up to )?(?:(\d+|one) )?(?:an opposing|opposing|the defender's) /i,
      (_,verb,upTo,n)=>verb+' '+(upTo||'')+(n?n+' ':'')+"your opponent's ")
    .replace(/Setups?, Drills?,? or All(?:y|ies)/i,'Setup or Drill or Ally');
  if ((m=targetText.match(/^(Discard|Banish) (?:up to )?(?:(\d+|a|an|one|all) )?(?:(your|your opponent's|your opponents'|an opponent's|each opponent's) )?(Setup or Drill or Ally|Setups? or Drills?|Setups? and Drills?|Drills? or All(?:y|ies)|All(?:y|ies) or Drills?|Setups?|Drills?|All(?:y|ies))(?: in play)?$/i))) {
    const all=m[2]?.toLowerCase()==='all';
    const target=m[3]?.toLowerCase()==='your'?'self':m[3]?'opponent':'either';
    const to=/banish/i.test(m[1])?'removed':'discard';
    const amount=all?99:number(m[2]||'a'),optional=/up to/i.test(text);
    const plural=amount!==1||target==='self';
    const types=m[4].replace(/All(?:y|ies)/g,plural?'Allies':'Ally').replace(/Setups?/g,plural?'Setups':'Setup')
      .replace(/Drills?/g,plural?'Drills':'Drill').replace(/(Setups?) or (Drills? or All)/,'$1, $2');
    const side=target==='opponent'?'opposing ':target==='self'?'of your ':'';
    const quantity=optional?'up to '+amount:amount===1&&target==='opponent'?'an':String(amount);
    const prompt='Choose '+quantity+' '+side+types+' to '+m[1].toLowerCase()+'.';
    return [{op:'move',target,from:'table',filter:m[4],to,choose:!all,amount,optional,prompt}];
  }
  if ((m=text.match(/^Search your (Life Deck or discard pile|Life Deck|discard pile) for (?:up to |any )?(\d+|a|an|one) (.+?)(?:, reveal (?:it|them)(?: to your opponent)?,)? and (?:(?:put|place) (?:it|them) (into your hand|in your hand|in play|into play|on top of your Life Deck)|play (?:it|them))(?: at (?:(\d+) stages above 0|its highest (?:power )?stage))?(?:, then shuffle your Life Deck)?$/i))) {
    const from=/ or /i.test(m[1])?'deckOrDiscard':/^discard/i.test(m[1])?'discard':'deck';
    const to=/hand/i.test(m[4])?'hand':/top/i.test(m[4])?'deck':'play';
    return [{op:'search',from,filter:m[3],amount:number(m[2]),optional:/up to/i.test(text),to,
      ...(m[5]?{stages:Number(m[5])}:/highest (?:power )?stage/i.test(text)?{full:true}:{})}];
  }
  if ((m=text.match(/^Shuffle (\d+|a|one) cards? from your discard pile into your Life Deck$/i))) return [{op:'move',target:'self',from:'discard',to:'deck',amount:number(m[1]),choose:true,shuffle:true}];
  if(/^After damage, if any, end Combat$/i.test(text))return [{op:'endCombat'}];
  if((m=text.match(/^Pay (\d+) stages? to stops? (?:a|an) (?:physical|energy|or|and| )+attack$/i)))return [{op:'stages',target:'performer',amount:-Number(m[1]),cost:true}];
  if((m=text.match(/^Your opponent loses (\d+) stages?(?: \(minimum 0\))?$/i)))return [{op:'stages',target:'opponentPerformer',amount:-Number(m[1])}];
  if(/^Stop one named opponent from performing a physical attack during their next phase$/i.test(text))return [{op:'forbidAttack',attackType:'physical',target:'opponent'}];
  if (/^(?:End Combat|Combat ends)$/i.test(text)) return [{op:'endCombat'}];
  if (/^Your opponent skips their next (?:Attack Phase|Attacker Attacks phase)$/i.test(text)) return [{op:'skipAttack',target:'opponent'}];
  if ((m=text.match(/^Capture (?:an opponent's|your opponent's|any other) Dragon Ball$/i))) return [{op:'capture'}];
  if((m=text.match(/^Your opponent banishes the top (\d+) cards of their Life Deck$/i)))
    return [{op:'move',target:'opponent',from:'deck',to:'removed',edge:'top',amount:Number(m[1])}];
  if((m=text.match(/^Prevent (\d+) stages of damage from the next attack performed against you this Combat$/i)))
    return [{op:'combatReduction',next:true,stages:Number(m[1])}];
  if((m=text.match(/^For the rest of Combat, prevent (\d+) stages and (\d+) life cards of damage from your opponent's attacks$/i)))
    return [{op:'combatReduction',stages:Number(m[1]),life:Number(m[2])}];
  if((m=text.match(/^Your opponent's attacks deal -(\d+) stages(?: and -(\d+) life cards)? for the rest of Combat$/i)))
    return [{op:'combatReduction',modifier:true,stages:Number(m[1]),life:Number(m[2]||0)}];
  if((m=text.match(/^Your opponent discards the top (?:(\d+) )?cards? of their Life Deck$/i)))return [{op:'move',target:'opponent',from:'deck',to:'discard',edge:'top',amount:Number(m[1]||1)}];
  if((m=text.match(/^(?:Prevent (?:up to )?\d+ (?:stages?|life cards?) of damage from (?:a physical|an energy) attack|Reduce damage from (?:a physical|an energy) attack (?:against you )?by \d+ (?:stages?|life cards?))$/i)))return [];
  if((m=text.match(/^(?:Lose|Pay) (\d+) stages?$/i)))return [{op:'stages',target:'performer',amount:-Number(m[1]),cost:/^Pay/i.test(text)}];
  if((m=text.match(/^One of your personalities gains (\d+) stages?, up to its highest stage$/i)))return [{op:'stages',target:'ownPersonality',amount:Number(m[1])}];
  if((m=text.match(/^Your Main Personality gains (\d+) stages?$/i)))return [{op:'stages',target:'mp',amount:Number(m[1])}];
  if((m=text.match(/^Banish (?:up to )?(\d+) cards? from your opponent's discard pile$/i)))return [{op:'move',target:'opponent',from:'discard',to:'removed',choose:true,optional:/up to/i.test(text),amount:Number(m[1])}];
  if((m=text.match(/^Shuffle the (top|bottom) (\d+) cards? of your discard pile into your Life Deck$/i)))return [{op:'move',target:'self',from:'discard',to:'deck',edge:m[1],amount:Number(m[2]),shuffle:true}];
  if((m=text.match(/^Look at your opponent's hand$/i)))return [{op:'lookHand',target:'opponent'}];
  if (/^Shuffle your Life Deck$/i.test(text)) return [{op:'shuffle'}];
  if ((m=text.match(/^Your (next )?(physical|energy)? ?attacks? (?:deal|do) \+(\d+) (stages?|life cards?) of damage(?: (?:for the rest of|for the remainder of|during|this) (?:this )?(Combat|turn))?$/i))) return [{op:'modifier',next:!!m[1],attackType:m[2]||'',amount:Number(m[3]),unit:/life/.test(m[4])?'life':'stages',duration:(m[5]||'combat').toLowerCase()}];
  // Splitting a conjunction is safe only when each side is a complete supported instruction.
  for (const separator of [' and then ', ', then ', ' and ']) {
    const at=text.indexOf(separator); if(at<0)continue;
    const left=compileClause(text.slice(0,at)),right=compileClause(text.slice(at+separator.length));
    if(![...left,...right].some(x=>x.op==='manual'))return [...left,...right];
  }
  return [manual(text)];
}

// These checks read the board at resolution. In a discard pile the most
// recent card is last, whereas the Life Deck is drawn from the front.
function boardCondition(t) {
  let m;
  if((m=t.match(/^(?:at least (\d+) dragon balls are|there are at least (\d+) dragon balls) in play$/))) {
    const count=Number(m[1]||m[2]);
    return (p,q)=>p.zones.dragonballs.length+q.zones.dragonballs.length>=count;
  }
  if((m=t.match(/^your opponent (?:controls (\d+) or more|has at least (\d+)) dragon balls in play$/))) {
    const count=Number(m[1]||m[2]);
    return (p,q)=>q.zones.dragonballs.length>=count;
  }
  if((m=t.match(/^you have at least (\d+) (allies|drills) in play$/))) {
    const [,count,zone]=m;
    return p=>p.zones[zone].length>=Number(count);
  }
  if(t==='your opponent has more cards in their discard pile than you do in yours')
    return (p,q)=>q.zones.discard.length>p.zones.discard.length;
  if((m=t.match(/^(red flying kick|blue flying kick) is in your discard pile$/)))
    return p=>p.zones.discard.some(c=>cardName(c).toLowerCase()===m[1]);
  if((m=t.match(/^the (top|bottom) (?:card of your discard pile is|(\d+) cards of your discard pile are) (red|saiyan)(?: style(?: cards)?)?$/))) {
    const count=Number(m[2]||1),style=m[3];
    return p=>{
      const pile=p.zones.discard;
      if(pile.length<count)return false;
      const cards=m[1]==='top'?pile.slice(-count):pile.slice(0,count);
      return cards.every(card=>cardData(card).style?.toLowerCase()===style);
    };
  }
  if(t==='your opponent has more stages than you')return (p,q)=>q.stages>p.stages;
  if((m=t.match(/^your mp is at least (\d+) stages above 0$/)))return p=>p.stages>=Number(m[1]);
  if(t==='your main personality is krillin at level 1')
    return p=>p.level===1&&personalityCharacter(p.personalities[0])==='krillin';
  return null;
}

export const isMajinPersonality=card=>/^(?:majin |dabura|pui pui|yakon|yamu|spopovitch)/.test(personalityCharacter(card));

// Match complete clauses. Both the compiler and the game use this same set of
// checks so that a missing style or zero anger is a result, never a choice.
export function playerCondition(text) {
  const t=normalize(text).toLowerCase();
  const parts=t.split(' and ');
  if(parts.length>1) {
    const checks=parts.map(playerCondition);
    return checks.every(Boolean)?(p,q,actor)=>checks.every(check=>check(p,q,actor)):null;
  }
  let m;
  if((m=t.match(/^(your|their|your opponent's) anger is (\d+)(?:(\+)| or (\d+))?$/))) {
    const [,whose,value,minimum,other]=m;
    return (p,q)=>{
      const anger=whose==='your'?p.anger:q.anger;
      return minimum?anger>=Number(value):anger===Number(value)||anger===Number(other);
    };
  }
  if((m=t.match(/^(you have|your opponent has) (\d+)(?: or (more|fewer))? anger$/))) {
    const [,whose,value,comparison]=m;
    return (p,q)=>{
      const anger=whose==='you have'?p.anger:q.anger;
      return comparison==='more'?anger>=Number(value):comparison==='fewer'?anger<=Number(value):anger===Number(value);
    };
  }
  if(t==='have more than 3 anger')return p=>p.anger>3;
  if((m=t.match(/^(you|your opponent) (?:(did not declare|declared|have) )?(?:an? )?(?:(red|blue|black|orange|namekian|saiyan|freestyle) )?tokui?[- ]waza$/))) {
    const [,who,verb,style]=m;
    return (p,q)=>{
      const declared=(who==='you'?p:q).tokui;
      const matches=style?declared?.toLowerCase()===style:!!declared;
      return verb==='did not declare'?!matches:matches;
    };
  }
  if(t==='your opponent did not')return (p,q)=>!q.tokui;
  if(/^both players declared (?:a )?tokui[- ]waza$/.test(t))return (p,q)=>!!p.tokui&&!!q.tokui;
  if(t==='used by hercule')return (p,q,actor)=>personalityCharacter(actor)==='hercule';
  if(t==='used by majin buu')return (p,q,actor)=>personalityCharacter(actor)==='majin buu';
  if(t==='goku uses this'||t==='used by goku')return (p,q,actor)=>personalityCharacter(actor)==='goku';
  if(t==="your opponent's main personality is a majin")return (p,q)=>isMajinPersonality(q.personalities[q.level-1]);
  if(t==='goku is in play')return (p,q)=>[p,q].some(player=>
    [player.personalities[player.level-1],...player.zones.allies].some(c=>c&&!c.faceDown&&personalityCharacter(c)==='goku'));
  if(t==='you have at least 2 allies in play with the bojack unbound emblem')
    return p=>p.zones.allies.filter(c=>!c.faceDown&&cardData(c).set==='Movie 9: Bojack Unbound').length>=2;
  return boardCondition(t);
}

export function supportedCondition(text) {
  if(playerCondition(text))return true;
  if (/^(?:your discard pile has more cards than theirs|used by Vegeta or Majin Vegeta|"Namek Dragon Ball 2" is in play)$/i.test(text))return true;
  if (/^(?:you then have at least \d+ cards in hand|you control \d+ or fewer Dragon Balls|Trunks or Kid Trunks uses this)$/i.test(text))return true;
  return /^(?:hero|villain|(?:saiyan|namekian)Heritage|named:.+|your opponent has \d+ or (?:fewer|more) cards in (?:their|his|her) (?:hand|life deck)|(?:you|your opponent) (?:have|has) an ally in play|you have no cards in your hand|your opponent has no cards in their hand|your (?:main personality|mp) is (?:a )?(?:hero|villain|piccolo or nail|piccolo|nail|goku|gohan|vegeta|cell|majin buu)|you (?:have|control) at least \d+ (?:dragon balls|(?:black|blue|red|orange|saiyan|namekian) setups)(?: in play)?)$/i.test(text);
}
export function compileCard(card) {
  const rules=normalize(cardRules(card)),key=card.id+'\0'+rules;if(cache.has(key))return cache.get(key);
  const d=cardData(card),result={rules,immediate:[],hit:[],afterHit:[],afterBlock:[],afterDamaged:[],onAttack:[],onPlay:[],entry:[],turnStart:[],rejuvenation:[],endTurn:[],endCombat:[],constants:[],empower:[],warnings:[],limit:'combat',uses:1,remain:Number(rules.match(/\bRemain:? (\d+)/i)?.[1]||rules.match(/(?:Remains|This (?:card|attack) stays) in play to be used (\d+) more times? this Combat/i)?.[1]||0)};
  if(/once per (?:game|turn)/i.test(rules))result.limit=rules.match(/once per (game|turn)/i)[1].toLowerCase();
  result.uses=/use this power twice per Combat/i.test(rules)?2:Number(rules.match(/(?:used|use(?: this power)?) (\d+) times per Combat/i)?.[1]||1);
  let scope='immediate',activationScope='immediate',trigger={};
  const sentences=rules.replace(/\(Limit ([^)]*)\)/gi,'Limit $1.').split(/\.\s+(?=[A-Z(])|\n/).map(x=>x.replace(/\.$/,'').trim()).filter(Boolean);
  for(let index=0;index<sentences.length;index++) {
    let text=sentences[index],m;
    if((m=text.match(/^If (.+?), this (?:(?:card|attack) stays|remains) in play to be used \d+ more times? this Combat$/i))&&playerCondition(m[1])) {
      result.remainCondition=m[1];
      continue;
    }
    // Some printings omit "of damage". Leave conditional replacements intact.
    if (/^Your (?:physical |energy )?attacks (?:deal|do) \+\d+ (?:stages?|life cards?)$/i.test(text) &&
        !/^If .+ instead$/i.test(sentences[index+1]||''))text+=' of damage';
    if((m=text.match(/^Empower:? (\d+)$/i))){result.empower.push({amount:Number(m[1]),index});continue;}
    if(/^Use at the end of Combat$/i.test(text)){activationScope=scope='endCombat';trigger={};continue;}
    if(/^Use at the end of (?:any|each) turn$/i.test(text)){activationScope=scope='endTurn';trigger={};continue;}
    if(/^POWER:\s*/i.test(text)){scope=activationScope;trigger={};text=text.replace(/^POWER:\s*/i,'');}
    if(/^HIT:\s*/i.test(text)){scope='hit';trigger={};text=text.replace(/^HIT:\s*/i,'');}
    // Expanded CRD, Personality Powers and Saiyan Energy Deflection. Even
    // printings without a POWER header (Saibaimen) require a defense choice.
    if (scope === 'immediate' && d.type === 'Main Personality' &&
        (m = text.match(/^(?:OR (?:use as a defense to )?)?Reduce damage from an? (?:successful )?(physical|energy) attack(?: against you)? (by|to) (\d+) (stages?|life cards?)$/i))) {
      result.defenseReduction = {attackType:m[1].toLowerCase(), mode:m[2].toLowerCase(),
        value:Number(m[3]), unit:/stage/i.test(m[4]) ? 'stages' : 'life'};
      result.limit = 'turn';
      continue;
    }
    // A conditional return changes the destination at cleanup, after the
    // attack or defense has resolved. Its other effect still applies on use.
    if((m=text.match(/^If (.+?), (?:(?:raise your anger (\d+) levels|deal \+(\d+) life cards) and )?shuffle this card into your Life Deck after use$/i))&&playerCondition(m[1])){
      result.afterUse={to:'deck',shuffle:true,condition:m[1],index,scope};
      if(m[2])result[scope].push({op:'if',condition:m[1],index,ops:[{op:'anger',target:'self',amount:Number(m[2])}]});
      if(m[3])result.conditionalLife={condition:m[1],amount:Number(m[3])};
      if(/^Otherwise, banish after use$/i.test(sentences[index+1])){
        result.afterUse.otherwise='removed';
        index++;
      }
      continue;
    }
    if(/^If this attack damages an Ally, discard that Ally$/i.test(text)){
      result.discardDamagedAlly=true;
      continue;
    }
    if((m=text.match(/^(Shuffle|Place|Put) this(?: card)? (into|on the bottom of) your Life Deck after use$/i))) result.afterUse={to:'deck',bottom:/bottom/i.test(m[2]),shuffle:/shuffle/i.test(m[1]),index,scope};
    if(/^CONSTANT:\s*/i.test(text)){scope='constants';trigger={};text=text.replace(/^CONSTANT:\s*/i,'');}
    if((m=text.match(/^Use when entering Combat(?: as the (attacker|defender))?$/i))){activationScope=scope='entry';trigger={entryRole:m[1]||''};continue;}
    const limit=text.match(/^Once per (Combat|turn|game),? /i)?.[1]?.toLowerCase()||'';
    text=text.replace(/^Once per (?:Combat|turn|game),? /i,'').replace(/^(?:during your turn )?in place of (?:an|your) attack,? /i,'');
    if((m=text.match(/^(?:When entering Combat(?: as the (attacker|defender|active player|defending player))?|At the beginning of (?:each|every) Combat),? (.+)$/i))){scope='entry';trigger={entryRole:m[1]||'',triggerLimit:limit};text=m[2];}
    else if((m=text.match(/^(?:At the beginning|At the start) of (each|your|every) turn,? (.+)$/i))){scope='turnStart';trigger={ownTurn:m[1].toLowerCase()==='your'};text=m[2];}
    else if((m=text.match(/^(?:At the start|At the beginning) of (your|every|each|any) Rejuvenation Step,? (.+)$/i))){scope='rejuvenation';trigger={ownTurn:m[1].toLowerCase()==='your'};text=m[2];}
    else if((m=text.match(/^At the end of (your|each player's|every|each) turn,? (.+)$/i))){scope='endTurn';trigger={ownTurn:m[1].toLowerCase()==='your'};text=m[2];}
    else if((m=text.match(/^At the end of (?:each|every|this) Combat,? (.+)$/i))){scope='endCombat';trigger={};text=m[1];}
    else if((m=text.match(/^(?:After (?:each of )?your (physical |energy )?attack (?:hits(?: (?:an opponent|your opponent))?|is successful)|After (?:each of )?your successful (physical |energy )?attack),? (.+)$/i))){scope='afterHit';trigger={triggerAttackType:(m[1]||m[2]||'').trim().toLowerCase(),triggerLimit:limit};text=m[3];}
    else if((m=text.match(/^You may (.+) after performing a successful attack$/i))){scope='afterHit';trigger={triggerLimit:limit};text='You may '+m[1];}
    else if((m=text.match(/^(?:When|After) you stop (?:a |an )?(physical |energy )?attack,? (.+)$/i))){scope='afterBlock';trigger={triggerAttackType:(m[1]||'').trim().toLowerCase(),triggerLimit:limit};text=m[2];}
    else if((m=text.match(/^After (?:taking|you take) damage from (?:a successful |an? )?(physical|energy) attack,? (.+)$/i))){scope='afterDamaged';trigger={triggerAttackType:m[1].toLowerCase(),triggerLimit:limit};text=m[2];}
    else if((m=text.match(/^When you perform an? attack,? (.+)$/i))){scope='onAttack';trigger={triggerLimit:limit};text=m[1];}
    else if((m=text.match(/^When you (?:play|put) (a Setup or Drill|an Ally)(?: into play)?,? (.+)$/i))){scope='onPlay';trigger={playFilter:m[1].replace(/^(?:a|an) /,''),triggerLimit:limit};text=m[2];}
    else if((m=text.match(/^When you (?:place|play) this card in play, immediately (.+)$/i)))text=m[1];
    if(/^Limit |^Endurance:? (?:\d+|X)$|^Sensei Deck(?: only)?$|^Starburst$/i.test(text))continue;
    if(defenseShieldRule.test(text)){result.constants.push({text,index});continue;}
    if(/^(?:Heroes|Villains|Saiyan Heritage|Namekian Heritage) only$/i.test(text)){result.immediate.push(...compileClause(text));continue;}
    const passive=scope==='constants'||d.type==='Drill'&&scope==='immediate'&&!/^POWER:|^Once per|^You may/i.test(sentences[index]);
    if(passive||/^(?:While you control|Your (?:successful )?(?:physical |energy )?attacks (?:deal|do)|Your PUR |Your Main Personality's PUR |(?:All |Reduce |Prevent )[\s\S]*attacks? against you)/i.test(text)&&!/^Once per/i.test(sentences[index])&&!/this Combat|rest of|remainder of|next |this turn/i.test(text)){result.constants.push({text,index});continue;}
    const replacement=sentences[index+1]?.match(/^If (.+?), (.+) instead$/i);
    if(replacement){result[scope].push({op:'conditional',condition:replacement[1],yes:compileClause(replacement[2]),no:compileClause(text),text:text+'. '+sentences[index+1],index,...trigger});index++;}
    else result[scope].push(...compileClause(text).map(op=>({...op,index,...trigger}))); 
  }
  // Keep dependent clauses in the same job. A search normally shuffles once,
  // except when the card explicitly orders the remaining cards.
  const search=(filter,to='hand',extra={})=>({op:'search',from:'deck',amount:1,filter,to,...extra});
  switch(d.id){
    // These clauses affect damage reveals, not the attack's own action
    // window. Keep any separate costs, HIT effects and cleanup in place.
    case 'shadow-dragon-gki2-your-wish-has-been-granted':
      result.immediate=[{op:'stages',target:'mp',full:true},{op:'wishRecovery'},{op:'borrowHand'}];
      break;
    case 'trunks-119-heros-lucky-break':
      result.immediate=[{op:'namePermanent'}];
      break;
    case 'super-17-154-trunks-reconstruction':
      result.immediate=[search('Ally or Setup or Drill','play')];
      break;
    case 'world-games-p4-huh':
      result.immediate=[{op:'move',target:'either',from:'dragonballs',to:'removed',choose:true,amount:1,
        prompt:'Choose a Dragon Ball in play to banish.'}];
      break;
    case 'grand-kai-invitational-gki1-you-re-invited':
      result.immediate=[];
      result.beforeGame=[{op:'optional',text:'Put You’re Invited into play from your Sensei Deck?',ops:[{op:'placeInvitation'}]}];
      result.opposingPowerUp=[
        {op:'move',from:'hand',to:'discard',target:'self',choose:true,amount:1,cost:true,
          prompt:'Discard a card from your hand to force your opponent to declare Combat.'},
        {op:'forceDeclaration'}
      ];
      break;
    case 'cosmic-anthology-ca23-piccolos-power-blast':
      result.immediate=[];
      break;
    case 'fusion-024-tien-s-surprise-technique':
      result.immediate=result.immediate.filter(op=>op.op==='anger');
      break;
    case 'super-17-001-android-17':
      result.immediate=[{op:'enduranceDelay',amount:2,index:2},{op:'android17Bonus',index:3}];
      break;
    case 'baby-259-baby-vegeta':
      result.immediate=[{op:'optional',text:'Discard a card to limit the opponent to two uses of Endurance against this attack?',ops:[
        {op:'move',from:'hand',to:'discard',target:'self',choose:true,cost:true,amount:1},{op:'enduranceLimit',amount:2}]}];
      break;
    case 'fusion-078-red-static-shot':
      result.immediate=[{op:'enduranceRule',rule:'noRedEndurance',target:'opponent'}];
      break;
    case 'babidi-020-orange-right-punch':
      result.immediate=[{op:'enduranceRule',rule:'noEndurance',target:'opponent',needsNamekBall:true},
        ...result.immediate.filter(op=>op.op==='anger')];
      break;
    case 'majin-buu-178-piccolo':
    case 'babidi-075-orange-high-block':
    case 'shadow-dragon-156-saiyan-aegis':
    case 'baby-225-red-fingertip-blast':
      result.immediate=[{op:'enduranceRule',rule:'retainEndurance',tokui:d.id==='baby-225-red-fingertip-blast'}];
      break;
    case 'shadow-dragon-vi19-nappa-saiyan-warrior':
      result.immediate=[{op:'enduranceRule',rule:'retainSaiyanEndurance'}];
      break;
    case 'fusion-048-blue-weaving':
      result.immediate=[{op:'enduranceGrant',physical:3,tokui:true}];
      break;
    case 'collectors-club-cc9-ki-charged-palm-block':
      result.immediate=[{op:'enduranceGrant',grant:2}];
      break;
    case 'world-games-ps3-piccolo-the-puppet':
      result.hit=[{op:'enduranceGrant',grant:1}];
      break;
    case 'super-17-018-blue-descent':
      result.hit=[{op:'enduranceGrant',boost:2,index:4}];
      break;
    case 'funimation-video-promos-f4-black-stomach-breaker':
      result.immediate=[{op:'enduranceGrant',boost:2},...result.immediate.filter(op=>op.op==='anger')];
      break;
    case 'kid-buu-064-orange-obliteration':
      result.immediate=[...result.immediate.filter(op=>op.op==='move'),{op:'enduranceRule',rule:'preventRemaining',index:4}];
      break;
    case 'kid-buu-049-energy-lob':
      result.immediate=[{op:'optional',text:'Discard one of your Setups or Drills to search your Life Deck and play a Setup or Drill?',ops:[
        {op:'move',target:'self',from:'table',filter:'Setups or Drills',amount:1,choose:true,cost:true,to:'discard'},
        search('Setup or Drill','play')
      ]}];
      break;
    case 'super-17-op34-super-android-17-s-ki-intensity':
      // The opponent's banish precedes Empower, the level change follows it.
      result.immediate=result.immediate.filter(op=>op.op==='move');
      result.hit=[{op:'levelUp',keepDrills:true,index:result.empower[0].index+1}];
      break;
    case 'majin-buu-p2-gokus-power-strike':
      result.immediate=[{op:'powerStrike'}];
      break;
    case 'fusion-006-dimension-scream':
      result.immediate=[{op:'move',from:'location',to:'discard',target:'either',amount:1},
        {op:'if',condition:'used by Majin Buu',ops:[{op:'anger',target:'self',amount:1}]}];
      break;
    case 'super-17-025-hercules-crescent-punch':
      // The draw instead triggers on an opponent's hand discard, outside attack resolution.
      result.immediate=[{op:'crescentProtection'}];
      break;
    case 'lost-episodes-072-orange-uppercut':
      result.immediate=[{op:'if',condition:'you declared a Tokui-Waza',ops:[
        {op:'optional',text:'Pay 2 stages to search your Life Deck for an Energy Combat card, reveal it and add it to your hand?',ops:[
          {op:'stages',target:'performer',amount:-2,cost:true},search('Energy Combat')
        ]}
      ]}];
      break;
    case 'cell-games-008-gohans-kick':
      result.immediate=[{op:'gohanKick'}];
      break;
    case 'android-106-orange-searching-maneuver': {
      const reserve=style=>({op:'optional',text:'Search for a '+style+' Drill to play at the end of Combat?',
        ops:[search(style+' Drill','reserve')]});
      result.immediate=[reserve('Freestyle'),{op:'if',condition:'you declared Tokui-Waza',ops:[reserve('Orange')]}];
      break;
    }
    case 'fusion-113-orange-reflex':
      result.immediate=[{op:'optional',text:'Pay 4 additional stages to replace Orange Reflex with an energy attack from your Life Deck?',ops:[
        {op:'stages',target:'performer',amount:-4,cost:true},{op:'reflex'}
      ]}];
      break;
    case 'trunks-070-orange-resistance':
    case 'world-games-081-orange-close-call':
      // The defense must finish before the card becomes an attack.
      result.immediate=[];
      result.followUp=d.id==='trunks-070-orange-resistance'?'mandatory':'optional';
      break;
    case 'lost-episodes-125-gust-of-wind':
      result.immediate=[{op:'opponentLevel'}];
      break;
    case 'fusion-098-dazed':
      result.immediate=[{op:'forcePasses',amount:2}];
      break;
    case 'super-17-152-mark-of-the-dragon':
      result.immediate=[search('Event, Physical Combat, or Energy Combat card')];
      break;
    case 'kid-buu-p6-hercule-s-amazing-techniques':
      result.immediate=[{op:'senseiAttack'}];
      break;
    case 'shadow-dragon-t4-old-school-beatdown':
      // Expanded CRD: no Remain, Banish after use. Empower deletes the
      // subsequent text, including Banish, when the attacker chooses it.
      result.masked=true;
      result.immediate=[
        {op:'shiftUltraRare',index:9},
        {op:'augmentZ',index:10},
        {op:'trainAbility',index:11},
        ...result.immediate.filter(op=>op.op==='if'),
        {op:'discardSenseiCards',index:13}
      ];
      break;
    case 'shadow-dragon-205-orange-breakout':
    case 'trunks-084-trunks-energy-sphere':
      // This Event interrupts the opponent's declaration in the room reducer.
      result.immediate=[];
      break;
    case 'androids-saga-previews-04-super-saiyan-effect':
      result.immediate=[{op:'forbidPhysicalCards',target:'opponent'}];
      break;
    case 'kid-buu-065-orange-vegeta-s-assault':
      result.immediate=[{op:'assault'}];
      break;
    case 'babidi-025-red-uppercut':
      result.immediate=[{op:'conditional',condition:"your opponent's anger is 0 or 1",
        yes:[{op:'focusAttack'}],no:[{op:'focusAttack',discardDrill:true}]}];
      break;
    case 'world-games-164-vegeta-the-dark-hero':
      result.entry=[{op:'move',from:'discard',to:'deck',target:'self',filter:'Vegeta Named cards',amount:3,choose:true,shuffle:true},
        {op:'anger',target:'opponent',amount:-2}];
      break;
    case 'android-053-black-studying-drill':
      result.entry=[{op:'draw',amount:1},{op:'move',from:'hand',to:'deck',target:'self',choose:true,amount:1}];
      break;
    case 'android-125-trunks-guardian-drill':
      result.immediate=[...result.immediate.filter(op=>op.op==='require'),
        {op:'search',from:'hand',to:'play',filter:'Setup or Drill',amount:1}];
      break;
    case 'cell-100-speaking-with-the-king-drill':
      result.immediate=[{op:'keepOneBanishRest',amount:3}];
      result.constants=[];
      break;
    case 'cell-games-111-caught-off-guard-drill':
      result.onPlay=[{op:'nameGuard',selfOnly:true}];
      result.constants=[];
      break;
    case 'kid-buu-025-red-kaio-ken-drill':
      result.ignoreDrillStyle=true;
      result.constants=result.constants.filter(op=>!op.text.startsWith('Ignores Tokui-Waza'));
      break;
    case 'cell-191-goku-earth-s-hero':
      result.entry=[{op:'revealDraw',filter:'Physical Combat or Energy Combat card',ops:[
        {op:'move',from:'deck',edge:'top',amount:3,target:'opponent',to:'discard'}]}];
      break;
    case 'movie7-m15-gohan':
      result.entry=[{op:'discardForName'}];
      break;
    case 'fusion-092-yamcha-the-amazing':
      result.entry=[{op:'optional',minimumDiscard:3,text:'Banish 3 discards to recover an energy attack with less than 6 base life damage?',ops:[
        {op:'move',target:'self',from:'discard',to:'removed',choose:true,cost:true,amount:3},
        search('card with an energy attack below 6 life cards','hand',{from:'discard'})
      ]}];
      break;
    case 'kid-buu-014-hercule-s-realization':
      result.entry=[{op:'replaceDrawWithAllies',amount:3,entryRole:'defender'}];
      break;
    case 'majin-buu-147-supreme-kai-s-help':
      result.entry=[search('Supreme Kai Ally','play',{supremeKai:true})];
      break;
    case 'babidi-121-supreme-kai-the-mentor':
      result.immediate=[];
      result.afterDefenderDraw=[{op:'optional',text:'Shuffle your hand into your Life Deck and draw the same number of cards?',ops:[{op:'redrawHand'}]}];
      break;
    case 'majin-buu-064-flight-training':
      result.immediate=[];
      result.unique=true;
      result.attachesTo='babidi-055-gotens-flying-drill';
      result.entry=[{op:'optional',text:'Search your Life Deck for a card with “Flight” in its title?',ops:[
        search('card with "Flight" in its title')
      ]}];
      break;
    case 'super-17-054-android-17-empowered':
      result.entry=result.entry.slice(0,1);
      result.onNamedUse='Android 17 Named card';
      break;
    case 'scoring-zone-sz5-victorious-drill':
      result.constants=[];
      result.immediate=[];
      result.entry=[{op:'anger',target:'opponent',amount:-2},{op:'stages',amount:2,target:'mp'}];
      result.beforeGame=[{op:'optional',text:'Search for Victorious Drill and put it into play?',ops:[
        search('Victorious Drill','play')
      ]}];
      break;
    case 'majin-buu-025-orange-spy-drill':
      result.entry=[{op:'optional',text:'Look at the top 5 cards of the opponent’s Life Deck?',ops:[
        {op:'inspectDeck',target:'opponent',amount:5}
      ]}];
      break;
    case 'babidi-pre4-namekian-knowledge-drill':
      result.entry=[{op:'orderDeck',amount:2,chooseEnd:true}];
      break;
    case 'shadow-dragon-138-orange-waiting-drill':
      result.immediate=[];
      result.entry=result.turnStart=[{op:'orderDeck',allyCount:true}];
      result.constants=[{text:'Your Allies gain +2 PUR'}];
      break;
    case 'shadow-dragon-t1-master-roshi':
      result.immediate=[];
      result.entry=result.turnStart=[{op:'orderDeck',amount:8}];
      break;
    case 'trunks-091-expectant-trunks':
      result.entry=[search('Event, Physical Combat, or Energy Combat card','hand',{from:'discard',reveal:true})];
      break;
    case 'kid-buu-101-gohan-the-bookworm':
      result.entry=[search('Gohan Named card','hand',{top:12}),
        ...compileClause("Banish 3 cards from your opponent's discard pile")];
      break;
    case 'majin-buu-081-orange-car-push':
      result.immediate=[search('Drill','play',{top:4,order:'top',index:3})];
      break;
    case 'fusion-097-blue-lunge':
      result.immediate=[search('Setup or Drill','play',{top:5,order:'bottom'})];
      break;
    case 'baby-284-dr-myuu':
      result.immediate=[{op:'move',from:'table',filter:'Setups or Drills',target:'self',amount:1,choose:true,cost:true,to:'discard'},
        search('Setup or Drill','play',{top:5})];
      break;
    case 'super-17-061-blue-agile-evasion':
      result.immediate=[{op:'if',condition:'you control at least 3 Dragon Balls',ops:[search('Starburst card','hand',{top:5})]}];
      break;
    case 'lost-episodes-op56-trunks':
      result.entry=[{op:'optional',text:'Search for a Trunks Named card, then discard a random card?',ops:[
        search('Trunks Named card'),{op:'move',from:'hand',to:'discard',target:'self',amount:1,random:true}
      ]}];
      break;
    case 'movie-8-broly-the-legendary-super-saiyan-007-brolys-evil-drill':
    case 'movie-8-broly-the-legendary-super-saiyan-022-heroic-drill':
      result.entry=result.entry.slice(0,1);
      result.unique=true;
      if(d.id.endsWith('-brolys-evil-drill'))result.entry[0].defendingMP='broly';
      break;
    case 'cosmic-anthology-ca20-tree-of-might':
      result.immediate=[];
      result.constants=[{text:'All attacks deal +2 stages'}];
      result.entry=[{op:'optional',text:'Search your Life Deck for a Freestyle Drill to put into play?',ops:[
        search('Freestyle Drill','play')
      ]}];
      result.entryPlayers='both';
      break;
    case 'cell-games-117-chazke-village':
      result.entry=[{op:'optional',text:'Search for an Ally to put into play at 3 stages?',ops:[search('Ally','play')]}];
      result.entryPlayers='attacker';
      break;
    case 'babidi-p8-outer-space':
      result.entry=[{op:'optional',minimumDiscard:3,text:'Banish the bottom 3 cards of your discard pile to shuffle the top 2 into your Life Deck?',ops:[
        {op:'move',target:'self',from:'discard',to:'removed',edge:'bottom',cost:true,amount:3},
        {op:'move',target:'self',from:'discard',to:'deck',edge:'top',amount:2,shuffle:true}
      ]}];
      break;
    case 'trunks-118-what-was-i-thinking':
      result.entry=[search('Ally','play',{entryRole:'defender',control:true})];
      break;
    case 'irwin-toys-ir20-releasing-the-sword':
      result.entry=[{op:'revealPermanents',amount:7}];
      break;
    case 'irwin-toys-ir21-long-journey':
      result.planningOnly=true;
      result.immediate=[search('Drills','hand',{amount:3,optional:true}),{op:'longJourney'}];
      break;
    case 'trunks-p02-confrontation':
    case 'android-090-android-18s-stare-down': {
      const shuffle=d.id==='trunks-p02-confrontation';
      result.immediate=[...result.immediate.filter(op=>op.op==='require'),
        {op:'move',from:'hand',target:'opponent',choose:true,amount:1,to:shuffle?'deck':'discard',shuffle,
          prompt:'Choose a card from your opponent’s hand to '+(shuffle?'shuffle into their Life Deck.':'discard.')}];
      break;
    }
    case 'movie-9-bojack-unbound-006-bujin': {
      // Without paying for a type choice there is no type to prohibit.
      const [choice,restriction]=result.hit;
      const typeChoice=choice?.ops?.find(op=>op.op==='manual');
      if(choice?.op==='optional'&&typeChoice&&restriction?.op==='manual'){
        typeChoice.text+='. '+restriction.text+'.';
        result.hit=[choice];
      }
      break;
    }
    case 'movie-9-bojack-unbound-011-the-sword-of-trunks':
      result.immediate=[];
      result.unique=true;
      result.attachesTo='mp';
      break;
  }
  // The search, alternative destination and shuffle are one entering-Combat effect.
  if (d.id === 'movie-9-bojack-unbound-003-trunks-the-weaponsmaster') {
    result.entry = [{op:'search', from:'deck', top:8, amount:1, to:'hand',
      filter:'card with "Sword" or "Swordplay" in its title', playInstead:'card with "Swordplay" in its title'}];
  }
  // Each eligible attack gets its own timing choice while the Drill is active.
  if (d.id === 'majin-buu-065-gohan-s-swordplay-drill') {
    result.immediate = [];
    result.constants = sentences.map((text,index)=>({text,index}));
  }
  // These personalities grant a HIT to all attacks. The quotation is separate
  // from Zarbon's attack on level 1 and his entry/level-loss triggers on 2–3.
  if (d.set === 'Cosmic Anthology' && ['CA7','CA8','CA9'].includes(d.number)) {
    result.constants = [];
    result.entry = [];
    result.afterHit = d.level === 3 ? [
      {op:'stages', target:'performer', amount:4},
      {op:'move', target:'opponent', from:'discard', edge:'bottom', to:'removed', amount:2}
    ] : [{op:'anger', target:'self', amount:1}, {op:'stages', target:'performer', amount:d.level+1}];
    if (d.level > 1) {
      result.entry = [{op:'move',target:'self',from:'discard',to:'hand',amount:1,
        ...(d.level === 2 ? {edge:'bottom'} : {choose:true,bottomChoices:3})}];
      result.afterDamaged = [{op:'levelDown',target:'self',atZero:true}];
    }
  }
  if (d.id === 'cosmic-anthology-ca13-caterpy') result.immediate = [
    {op:'move',target:'self',from:'hand',to:'discard',random:true,cost:true,amount:1},
    {op:'draw',target:'self',amount:1},{op:'anger',target:'self',amount:1}
  ];
  if (d.id === 'cosmic-anthology-ca14-caterpy-the-grappler') {
    result.entry=[{op:'optional',requiresPermanent:true,text:'Discard a Setup or Drill to gain 2 anger and set a card aside for the end of the turn?',ops:[
      {op:'move',from:'table',filter:'Setups or Drills',target:'self',amount:1,choose:true,cost:true,to:'discard'},
      {op:'anger',target:'self',amount:2},{op:'setAside'}
    ]}];
  }
  if(!rules)result.immediate=[manual('This card has no recorded gameplay text. Check its printed power.')];
  const warnings=ops=>ops.flatMap(x=>x.op==='manual'?[x.text]:x.condition&&!supportedCondition(x.condition)?[x.text||x.condition]:x.ops?warnings(x.ops):x.yes?[...warnings(x.yes),...warnings(x.no)]:[]);
  result.warnings=warnings(['immediate','hit','afterHit','afterBlock','afterDamaged','onAttack','onPlay','entry','turnStart','rejuvenation','endTurn','endCombat'].flatMap(k=>result[k]));
  if(dragonBallEffects[card.id])Object.assign(result,structuredClone(dragonBallEffects[card.id]));
  cache.set(key,result);return result;
}
