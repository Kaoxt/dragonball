// Powers reviewed against the published native card text and Expanded CRD.
// Dragon Balls use their immediate powers on play, or all/none on capture.
const full={op:'stages',target:'mp',full:true};
const anger=(amount,target='self')=>({op:'anger',target,amount});
const draw=amount=>({op:'draw',amount});
const recover=(amount,edge='top',to='deck')=>({op:'move',target:'self',from:'discard',to,edge,amount,bottom:true});
const select=(amount,to='deck',extra={})=>({op:'move',target:'self',from:'discard',to,choose:true,amount,...extra});
const discard=(filter,amount=99,target='opponent')=>({op:'move',target,from:'table',to:'discard',filter,amount,choose:amount!==99});
const mill=amount=>({op:'move',target:'opponent',from:'deck',to:'discard',edge:'top',amount});
const entry=(immediate,rest={})=>({immediate,hit:[],entry:[],turnStart:[],endCombat:[],constants:[],empower:[],warnings:[],audited:true,...rest});
export const dragonBallEffects={
 'saiyan-015-earth-dragon-ball-1':entry([full,draw(1)]),
 'saiyan-016-earth-dragon-ball-2':entry([{op:'setStages',target:'opponent',amount:2}]),
 'saiyan-075-earth-dragon-ball-3':entry([{op:'optional',text:'Draw 3 cards?',ops:[draw(3)]},recover(1)]),
 'saiyan-076-earth-dragon-ball-4':entry([anger(2),{op:'skipNextCombat'}]),
 'saiyan-077-earth-dragon-ball-5':entry([{...full,target:'ownPersonality'},anger(2),draw(2),recover(2)]),
 'saiyan-186-earth-dragon-ball-6':entry([anger(-2,'opponent'),{op:'endCombatAvailable'}]),
 'saiyan-187-earth-dragon-ball-7':entry([anger(-2,'opponent'),select(3,'deck',{ordered:true}),{op:'endCombatIfPlayed'}]),
 'trunks-003-namek-dragon-ball-2':entry([{op:'levelDown',target:'opponent'}]),
 'trunks-025-namek-dragon-ball-1':entry([{op:'draw',until:3},recover(2)]),
 'trunks-079-namek-dragon-ball-3':entry([{op:'edgeCount',amount:3,edge:'bottom',to:'hand'}]),
 'trunks-080-namek-dragon-ball-4':entry([discard('Setups and Drills')]),
 'trunks-113-namek-dragon-ball-6':entry([{op:'branch',text:'Choose the anger effect.',options:[{label:'Raise your anger 2 levels',ops:[anger(2)]},{label:"Lower your opponent's anger 2 levels",ops:[anger(-2,'opponent')]}]}]),
 'trunks-114-namek-dragon-ball-7':entry([{op:'capture'}]),
 'trunks-136-namek-dragon-ball-5':entry([full,anger(1),recover(2)]),
 'cell-039-dende-dragon-ball-1':entry([full,anger(-3,'opponent')]),
 'cell-040-dende-dragon-ball-2':entry([full,{op:'returnBall'}]),
 'cell-073-dende-dragon-ball-3':entry([full,recover(3,'top','hand')]),
 'cell-074-dende-dragon-ball-4':entry([full,{...discard('Allies',3,'either'),optional:true}]),
 'cell-075-dende-dragon-ball-5':entry([full,select(5,'deck',{optional:true,shuffle:true})]),
 'cell-121-dende-dragon-ball-6':entry([full,{op:'setStages',target:'opponent',all:true,amount:4}]),
 'cell-122-dende-dragon-ball-7':entry([full,select(3,'deck',{ordered:true})]),
 'world-games-015-earth-dragon-ball-3':entry([draw(3),recover(1)]),
 'majin-buu-001-alt-dende-dragon-ball-1':entry([full,anger(2)]),
 'majin-buu-002-alt-dende-dragon-ball-2':entry([full],{continuous:'physical3'}),
 'majin-buu-038-alt-dende-dragon-ball-3':entry([full],{turnStart:[{op:'blankLocation'}]}),
 'majin-buu-039-alt-dende-dragon-ball-4':entry([full,{op:'supportLimit',target:'either',amount:2}]),
 'majin-buu-040-alt-dende-dragon-ball-5':entry([full],{continuous:'pur3'}),
 'majin-buu-121-alt-dende-dragon-ball-6':entry([full],{continuous:'ally4'}),
 'majin-buu-122-alt-dende-dragon-ball-7':entry([full,{op:'branch',text:'Recover from which end of your discard pile?',options:[{label:'Top 7 cards',ops:[recover(7)]},{label:'Bottom 7 cards',ops:[recover(7,'bottom')]}]}]),
 'majin-buu-201-earth-dragon-ball-3':entry([draw(3),recover(1)]),
 'kid-buu-001-alternate-namek-dragon-ball-1':entry([{op:'draw',until:3},anger(2),anger(-2,'opponent')]),
 'kid-buu-002-alternate-namek-dragon-ball-2':entry([select(3,'deck',{shuffle:true}),draw(1)],{continuous:'namekPur'}),
 'kid-buu-003-alternate-namek-dragon-ball-3':entry([recover(3,'bottom','hand'),{op:'stages',target:'mp',amount:5},{op:'move',target:'opponent',from:'discard',to:'removed',choose:true,optional:true,amount:6}]),
 'kid-buu-032-alternate-namek-dragon-ball-4':entry([discard('Allies')],{continuous:'protectBanish'}),
 'kid-buu-033-alternate-namek-dragon-ball-5':entry([mill(4)],{turnStart:[{op:'reorderNamek'}],ownTurn:true}),
 'kid-buu-093-alternate-namek-dragon-ball-6':entry([anger(2),discard('Setup or Drill',1,'either')],{continuous:'disableSensei'}),
 'kid-buu-094-alternate-namek-dragon-ball-7':entry([],{continuous:'disableMastery'}),
 'cosmic-anthology-ca27-alt-earth-dragon-ball-3':entry([draw(2)],{continuous:'endurance1capture7'}),
 'baby-024-black-star-dragon-ball-1':entry([recover(1,'bottom','hand'),full]),
 'baby-025-black-star-dragon-ball-2':entry([{op:'search',from:'discard',to:'play',filter:'Setup or Drill',amount:1},{op:'stages',target:'opponentPersonality',amount:-5}]),
 'baby-112-black-star-dragon-ball-3':entry([draw(3),select(3,'deck',{shuffle:true})]),
 'baby-113-black-star-dragon-ball-4':entry([discard('Setup',1),discard('Drill',1),discard('Ally',1),mill(3)]),
 'baby-184-black-star-dragon-ball-5':entry([{op:'move',target:'opponent',chooser:'opponent',from:'hand',to:'discard',choose:true,amount:2},{op:'banishSubtype'}]),
 'baby-185-black-star-dragon-ball-6':entry([{op:'supportMatch'},draw(1)]),
 'baby-186-black-star-dragon-ball-7':entry([{op:'copyBall'}]),
 'shadow-dragon-030-cracked-dragon-ball-1':entry([{op:'stages',target:'anyPersonality',full:true}],{continuous:'attackStages4'}),
 'shadow-dragon-031-cracked-dragon-ball-2':entry([{op:'setStages',target:'opponent',amount:2}],{continuous:'opponentPowerMinus2000000'}),
 'shadow-dragon-112-cracked-dragon-ball-3':entry([draw(3)],{continuous:'opponentSetupCost2'}),
 'shadow-dragon-113-cracked-dragon-ball-4':entry([{op:'levelUp'}],{continuous:'mpPur4'}),
 'shadow-dragon-186-cracked-dragon-ball-5':entry([draw(2)],{continuous:'crackedPrevention'}),
 'shadow-dragon-187-cracked-dragon-ball-6':entry([{...full,target:'ownPersonality'}],{continuous:'attackPhaseNonCombat'}),
 'shadow-dragon-188-cracked-dragon-ball-7':entry([select(3,'deck',{ordered:true})],{continuous:'rejuvenationDiscard'})
};
export function dragonBallKey(name) {return name.replace(/^(?:Alt\.?|Alternate) /i,'').toLowerCase();}
