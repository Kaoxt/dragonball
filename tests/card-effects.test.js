import {finishFirstPlayer} from './arena-setup-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {newGame,addPlayer,act,view,cardImage} from '../public/game.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {practiceDeck} from '../public/practice-deck.js';
import {compileCard,cardRules,compileClause} from '../public/card-rules.js';
import {dragonBallEffects} from '../public/dragon-ball-effects.js';
import {activeMastery,activeSensei,personalityPur,controlledPersonality,enqueuePower,drainPowers,beginGamePowers} from '../public/table-powers.js';
import {attackDamage,enduranceValue,sameDragonBall} from '../public/attack-damage.js';
const data=id=>{const c=catalog.find(c=>c.id===id);assert.ok(c,id);return c;};
const card=id=>({...data(id),uid:crypto.randomUUID(),stages:3,maxStages:10});
const red='saiyan-006-red-lunge-punch';
function game(){const g=newGame();addPlayer(g,'secret-a','Alice');addPlayer(g,'secret-b','Bob');for(const seat of [0,1])act(g,seat,{type:'load',deck:practiceDeck()});act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});finishFirstPlayer(g);g.phase='Combat';g.combatId=1;g.combatActor=0;g.combatSequence=0;for(const p of g.players){p.mastery=null;p.sensei=null;p.anger=0;p.zones.deck=Array.from({length:40},()=>card(red));}return g;}
function add(g,id,zone='hand',seat=0){const c=card(id);g.players[seat].zones[zone].push(c);return c;}
function play(g,id,seat=0){const c=add(g,id,'hand',seat);act(g,seat,{type:'play',uid:c.uid});return c;}
function answer(g,values){const q=g.pendingPower;assert.ok(q);act(g,q.seat,{type:'powerChoice',id:q.id,values});}
function resolve(g,{optional=false}={}){let count=0;while(g.pendingPower){assert.ok(count++<60,'effect loop');const q=g.pendingPower;assert.ok(!q.manual,q.prompt);const selected=q.options.slice(0,q.min).map(x=>x.value);answer(g,selected);}return g;}
function take(g){act(g,1-g.pendingAttack.owner,{type:'respond',choice:'take',attackVersion:g.pendingAttack.version});}
function use(g,c,from='noncombat',seat=0){act(g,seat,{type:'usePower',key:'card',from,uid:c.uid,previousUse:c.lastPowerVersion||0});}

test('one-player lobby and empty table serialize without exposing tokens',()=>{const g=newGame();addPlayer(g,'secret','Alice');assert.ok(!JSON.stringify(view(g,0)).includes('secret'));});
test('all published Dragon Balls have reviewed explicit effect programs',()=>{const balls=catalog.filter(c=>c.type==='Dragon Ball');assert.equal(balls.length,52);for(const c of balls){assert.ok(dragonBallEffects[c.id],c.id);assert.equal(compileCard(c).warnings.length,0);}});
test('an attack applies immediate anger, waits for a block, and discards only after resolving',()=>{const g=game(),c=play(g,red);assert.equal(g.players[0].anger,1);assert.equal(g.players[0].zones.combat[0].uid,c.uid);assert.equal(g.players[1].zones.deck.length,40);const block=add(g,'frieza-p9-red-blocking-hand','hand',1);act(g,1,{type:'respond',choice:'card',from:'hand',uid:block.uid,attackVersion:g.pendingAttack.version});assert.equal(g.lastDamage.life,0);assert.equal(g.players[0].zones.discard.at(-1).id,red);assert.equal(g.players[1].anger,2,'block secondary anger');});
test('HIT anger resolves only after an unblocked attack and survives response undo',()=>{for(const blocked of [false,true]){const g=game();play(g,'cell-games-003-black-preparation');assert.equal(g.players[0].anger,0);const response={type:'respond',attackVersion:g.pendingAttack.version,choice:'take'};if(blocked){const c=add(g,'cell-001-blue-sliding-dodge','hand',1);Object.assign(response,{choice:'card',from:'hand',uid:c.uid});}act(g,1,response);assert.equal(g.players[0].anger,blocked?0:1);act(g,1,{type:'undo'});assert.equal(g.players[0].anger,0);assert.ok(g.pendingAttack);}});
test('defense secondary deck discard completes before damage and does not use Endurance',()=>{const g=game();g.players[1].stages=0;play(g,'saiyan-007-red-reverse-punch');const before=g.players[0].zones.deck.length,c=add(g,'cell-games-027-saiyan-knee-block','hand',1);act(g,1,{type:'respond',choice:'card',from:'hand',uid:c.uid,attackVersion:g.pendingAttack.version});assert.equal(g.players[0].zones.deck.length,before-2);assert.equal(g.lastDamage.life,1);});
test('Setup recovery excludes the Setup itself, then banishes it with public animations',()=>{const g=game(),c=add(g,'saiyan-023-burning-rage','noncombat'),a=add(g,red,'discard'),b=add(g,'saiyan-007-red-reverse-punch','discard');use(g,c);assert.equal(g.players[0].anger,2);assert.deepEqual(g.players[0].zones.deck.slice(-2).map(c=>c.id),[a.id,b.id]);assert.equal(g.players[0].zones.removed.at(-1).id,c.id);assert.ok(g.lastTableEffect.counters.some(c=>c.counter==='anger'));assert.ok(g.lastTableEffect.moves.some(m=>m.to==='removed'));assert.equal(g.combatActor,1);});
test('Ally controls Combat, pays its own attack cost and cannot reuse a power this Combat',()=>{const g=game(),c=add(g,'saiyan-171-raditz','allies');g.players[0].stages=1;act(g,0,{type:'attack',from:'allies',uid:c.uid,previousUse:0});assert.equal(c.stages,2);assert.equal(g.players[0].stages,1);assert.equal(controlledPersonality(g,0).uid,c.uid);take(g);act(g,1,{type:'passAttack'});assert.throws(()=>act(g,0,{type:'attack',from:'allies',uid:c.uid,previousUse:c.lastCombatUse}),/already been used/);});
test('Ally activation is rejected above the takeover threshold without changing state',()=>{const g=game(),c=add(g,'saiyan-171-raditz','allies'),before=structuredClone(g.players);assert.throws(()=>act(g,0,{type:'attack',from:'allies',uid:c.uid,previousUse:0}),/bottom/);assert.deepEqual(g.players,before);});
test('non-attack Personality powers activate once per Combat',()=>{const g=game(),p=g.players[0];p.personalities[0]={...p.personalities[0],id:'saiyan-0P5-gohan-silver-variant'};const c=p.personalities[0];add(g,red,'discard');use(g,c,'mp');assert.equal(p.zones.hand.length,1);act(g,1,{type:'passAttack'});assert.throws(()=>use(g,c,'mp'),/Already used/);});
test('entry Drill draws automatically and its constant PUR ends on leaving play',()=>{const g=game();add(g,'saiyan-221-vegetas-quickness-drill','drills');const pur=personalityPur(g,0);const d=add(g,'frieza-068-black-zarbon-transformation-drill','drills');add(g,red,'discard');g.phase='Declare';act(g,0,{type:'phase',combat:true});assert.equal(g.players[0].zones.hand.length,1);assert.equal(personalityPur(g,0),pur+1);act(g,0,{type:'move',from:'drills',to:'discard',uid:d.uid});assert.equal(personalityPur(g,0),pur);});
test('Blue Mental Drill reveals hands only while the Drill is active',()=>{const g=game(),d=add(g,'frieza-066-blue-mental-drill','drills');add(g,red,'hand',1);assert.ok(Array.isArray(view(g,0).players[1].zones.hand));act(g,0,{type:'move',from:'drills',to:'discard',uid:d.uid});assert.deepEqual(view(g,0).players[1].zones.hand,{count:1});});
test('Dragon Ball entry powers draw and raise stages without a repeat activation',()=>{const g=game();g.phase='Planning';const c=play(g,'saiyan-015-earth-dragon-ball-1');assert.equal(g.players[0].stages,10);assert.equal(g.players[0].zones.hand.length,1);assert.equal(view(g,0).players[0].cardPowers[c.uid].actions.length,0);assert.throws(()=>use(g,c,'dragonballs'));});
test('captured Dragon Ball prompts all-or-none and clears its old floating power',()=>{const g=game(),c=add(g,'saiyan-015-earth-dragon-ball-1','dragonballs');act(g,0,{type:'giveDragonBall',uid:c.uid});assert.equal(g.pendingPower.seat,1);assert.ok(!view(g,0).pendingPower.options);answer(g,['yes']);assert.equal(g.players[1].stages,10);assert.equal(g.players[1].zones.hand.length,1);assert.equal(g.players[0].zones.hand.length,0);});
test('target selection is private, rejects duplicates, resumes exactly once, and can be undone',()=>{let g=game();g.phase='Planning';add(g,red,'discard');add(g,'saiyan-007-red-reverse-punch','discard');play(g,'cell-075-dende-dragon-ball-5');const q=g.pendingPower,oldDeck=g.players[0].zones.deck.length;assert.ok(q);assert.ok(!view(g,1).pendingPower.options);const uid=q.options[0].value;assert.throws(()=>answer(g,[uid,uid]));g=JSON.parse(JSON.stringify(g));answer(g,[uid]);assert.equal(g.players[0].zones.deck.length,oldDeck+1);assert.throws(()=>act(g,0,{type:'powerChoice',id:q.id,values:[uid]}));act(g,0,{type:'undo'});assert.equal(g.players[0].zones.deck.length,oldDeck);assert.notEqual(g.pendingPower.id,q.id);});
test('continuous Dragon Ball damage and PUR follow control',()=>{const g=game(),c=add(g,'majin-buu-002-alt-dende-dragon-ball-2','dragonballs');const a={owner:0,from:'hand',cardId:red,type:'physical',damage:'AT stages'};const base=attackDamage(g,{...a,owner:1}).stages;assert.equal(attackDamage(g,a).stages,base+3);const pur=personalityPur(g,0);add(g,'majin-buu-040-alt-dende-dragon-ball-5','dragonballs');assert.equal(personalityPur(g,0),pur+3);act(g,0,{type:'giveDragonBall',uid:c.uid});answer(g,['yes']);assert.equal(attackDamage(g,a).stages,base);assert.equal(attackDamage(g,{...a,owner:1}).stages,base+3);});
test('alternate Namek disables opposing Mastery and Sensei only while controlled',()=>{const g=game();g.players[1].mastery=card('trunks-144-red-style-mastery');g.players[1].sensei=card('majin-buu-153-master-roshi-sensei');g.players[0].tokui='Red';const a=add(g,'kid-buu-094-alternate-namek-dragon-ball-7','dragonballs'),b=add(g,'kid-buu-093-alternate-namek-dragon-ball-6','dragonballs');assert.equal(activeMastery(g,1),'');assert.equal(activeSensei(g,1),'');act(g,0,{type:'move',from:'dragonballs',to:'deck',uid:a.uid});act(g,0,{type:'move',from:'dragonballs',to:'deck',uid:b.uid});assert.equal(activeMastery(g,1),'trunks-144-red-style-mastery');assert.equal(activeSensei(g,1),'majin-buu-153-master-roshi-sensei');});
test('all Dragon Ball immediate powers resolve without an unsupported-effect prompt',()=>{for(const c of catalog.filter(c=>c.type==='Dragon Ball')){const g=game();g.phase='Planning';for(const seat of [0,1]){for(let i=0;i<8;i++)add(g,red,'discard',seat);add(g,'frieza-065-red-energy-defense-drill','drills',seat);add(g,'saiyan-023-burning-rage','noncombat',seat);add(g,'saiyan-171-raditz','allies',seat);}if(c.id!=='saiyan-015-earth-dragon-ball-1')add(g,'saiyan-015-earth-dragon-ball-1','dragonballs',1);play(g,c.id);resolve(g);assert.ok(!g.pendingPower,c.id);}});
test('same Dragon Ball identity includes alternate-print powers',()=>{assert.ok(sameDragonBall(data('cell-039-dende-dragon-ball-1'),data('majin-buu-001-alt-dende-dragon-ball-1')));});

test('Empower adds life damage and deletes only the text following the chosen Empower',()=>{for(const empowered of [false,true]){const g=game();g.players[1].anger=3;play(g,'majin-buu-009-blue-slam');assert.match(g.pendingPower.prompt,/Empower/);assert.equal(g.players[1].anger,3);answer(g,[empowered?'0':'none']);assert.equal(g.players[1].anger,empowered?3:1);assert.equal(view(g,1).pendingAttack.damageEstimate.life,empowered?1:0);take(g);assert.equal(g.lastDamage.life,empowered?1:0);}});
test('Remain keeps a card for exactly its printed extra uses and then discards it',()=>{const g=game(),c=play(g,'baby-162-saiyan-destiny');take(g);assert.equal(g.players[0].zones.combat[0].uid,c.uid);act(g,1,{type:'passAttack'});act(g,0,{type:'attack',from:'combat',uid:c.uid,previousUse:c.lastCombatUse||0});take(g);assert.equal(g.players[0].zones.combat.length,0);assert.equal(g.players[0].zones.discard.at(-1).id,c.id);});
test('unused Remain uses expire when Combat ends',()=>{const g=game(),c=play(g,'baby-162-saiyan-destiny');take(g);act(g,0,{type:'phase'});assert.equal(g.phase,'Discard');assert.equal(g.players[0].zones.combat.length,0);assert.equal(g.players[0].zones.discard.at(-1).id,c.id);});
test('variable life costs require an authoritative choice and Black Energy Stamina changes only the cost',()=>{for(const stamina of [false,true]){const g=game();if(stamina)add(g,'frieza-072-black-energy-stamina-drill','drills');play(g,'frieza-024-straining-blocking-move');const before=g.players[0].zones.deck.length;assert.match(g.pendingPower.prompt,/cost X/);assert.throws(()=>answer(g,['100']));answer(g,['7']);assert.equal(g.players[0].zones.deck.length,before-(stamina?0:7));assert.equal(g.players[0].stages,stamina?4:5);assert.equal(g.pendingAttack.x,7);take(g);assert.equal(g.lastDamage.life,7);}});
test('a block pays its stage cost before it stops an attack and rejects insufficient stages atomically',()=>{for(const stages of [0,2]){const g=game();g.players[1].stages=stages;play(g,red);const c=add(g,'trunks-017-black-defensive-aura','hand',1),response={type:'respond',choice:'card',from:'hand',uid:c.uid,attackVersion:g.pendingAttack.version};if(!stages){const before=structuredClone(g.players);assert.throws(()=>act(g,1,response),/Not enough power stages/);assert.deepEqual(g.players,before);}else{act(g,1,response);assert.equal(g.players[1].stages,1);assert.equal(g.lastDamage.life,0);}}});
test('an immediate Setup such as Senzu Bean applies on placement and is consumed',()=>{const g=game();g.phase='Planning';play(g,'saiyan-043-senzu-bean');assert.equal(g.players[0].stages,10);assert.equal(g.players[0].zones.noncombat.length,0);assert.equal(g.players[0].zones.removed.at(-1).id,'saiyan-043-senzu-bean');});
test('a successful-attack Drill searches privately and reveals only the selected card',()=>{const g=game();add(g,'frieza-070-blue-allies-drill','drills');const ally=add(g,'saiyan-170-raditz','deck');play(g,red);take(g);assert.ok(g.pendingPower);assert.ok(view(g,0).pendingPower.options.some(o=>o.value===ally.uid));assert.ok(!view(g,1).pendingPower.options);answer(g,[ally.uid]);assert.equal(g.players[0].zones.hand.at(-1).id,ally.id);assert.ok(g.log.some(x=>x.text.includes('Found Raditz')));});
test('Drill entry effects respect attacker versus defender timing',()=>{const g=game();add(g,'saiyan-144-red-coordination-drill','drills',0);add(g,'saiyan-144-red-coordination-drill','drills',1);g.phase='Declare';act(g,0,{type:'phase',combat:true});assert.equal(g.pendingPower.seat,1);answer(g,['yes']);assert.equal(g.players[0].zones.hand.length,0);assert.equal(g.players[1].zones.hand.length,1);});
test('turn-start Drill destruction asks its controller to choose an opposing target',()=>{const g=game();add(g,'frieza-067-orange-destruction-drill','drills');const c=add(g,'saiyan-023-burning-rage','noncombat',1);g.phase='Rejuvenation';act(g,0,{type:'phase'});assert.equal(g.turn,1);assert.equal(g.pendingPower.seat,0);const value=g.pendingPower.options.find(o=>o.card.id===c.id).value;answer(g,[value]);assert.equal(g.players[1].zones.noncombat.length,0);});
test('end-turn Drill effects resolve for the outgoing player before the next Draw Step',()=>{const g=game();add(g,'baby-107-black-covert-operations-drill','drills');g.phase='Rejuvenation';act(g,0,{type:'phase'});assert.equal(g.players[1].zones.deck.length,39);assert.equal(g.turn,1);assert.equal(g.phase,'Draw');});
test('declining captured Dragon Ball powers does not activate continuous powers',()=>{const g=game(),c=add(g,'majin-buu-040-alt-dende-dragon-ball-5','dragonballs');const before=personalityPur(g,1);act(g,0,{type:'giveDragonBall',uid:c.uid});answer(g,['no']);assert.equal(personalityPur(g,1),before);assert.equal(c.ballPowerActive,false);});
test('Black Star 7 copies a chosen Dragon Ball power, including its continuous effect',()=>{const g=game();g.phase='Planning';add(g,'majin-buu-040-alt-dende-dragon-ball-5','dragonballs',1);const before=personalityPur(g,0);play(g,'baby-186-black-star-dragon-ball-7');answer(g,[g.pendingPower.options[0].value]);assert.equal(personalityPur(g,0),before+3);assert.equal(g.players[0].stages,10);});
test('playing the seventh Dragon Ball wins immediately; capturing it waits until your next turn',()=>{const ids=['saiyan-015-earth-dragon-ball-1','saiyan-016-earth-dragon-ball-2','saiyan-075-earth-dragon-ball-3','saiyan-076-earth-dragon-ball-4','saiyan-077-earth-dragon-ball-5','saiyan-186-earth-dragon-ball-6','saiyan-187-earth-dragon-ball-7'];for(const capture of [false,true]){const g=game();g.phase='Planning';for(const id of ids.slice(0,6))add(g,id,'dragonballs');if(capture){const c=add(g,ids[6],'dragonballs',1);g.turn=1;act(g,1,{type:'giveDragonBall',uid:c.uid});answer(g,['no']);assert.equal(g.status,'playing');g.phase='Rejuvenation';act(g,1,{type:'phase'});}else play(g,ids[6]);assert.equal(g.status,'finished');assert.equal(g.winner,0);}});
test('Earth Dragon Ball 4 skips one opposing declared Combat and cancels on capture',()=>{for(const capture of [false,true]){const g=game();g.phase='Planning';const c=play(g,'saiyan-076-earth-dragon-ball-4');if(capture){act(g,0,{type:'giveDragonBall',uid:c.uid});answer(g,['no']);}g.turn=1;g.phase='Declare';act(g,1,{type:'phase',combat:true});assert.equal(g.phase,capture?'Combat':'Discard');}});
test('an active Ally constant replaces the MP constant only while it controls Combat',()=>{const g=game();g.players[0].personalities[0]={...g.players[0].personalities[0],id:'trunks-176-garlic-jr'};const c=add(g,'saiyan-171-raditz','allies'),a={owner:1,from:'hand',type:'energy',cardId:'frieza-005-red-energy-disk',damage:'6 life cards'};assert.equal(attackDamage(g,a).life,4);g.players[0].stages=1;act(g,0,{type:'usePower',key:'control',from:'allies',uid:c.uid,previousUse:0});assert.equal(attackDamage(g,a).life,6);});

test('older Drill reductions and power-up bonuses apply only while face up',()=>{const g=game();const d=add(g,'saiyan-130-orange-tripping-drill','drills',1),attack={owner:0,cardId:'frieza-005-red-energy-disk',type:'energy',damage:'6 life cards'};assert.equal(attackDamage(g,attack).life,5);d.faceDown=true;assert.equal(attackDamage(g,attack).life,6);g.phase='Power Up';g.players[0].stages=0;const before=personalityPur(g,0);const bonus=add(g,'frieza-068-black-zarbon-transformation-drill','drills');act(g,0,{type:'powerUp'});assert.equal(g.players[0].stages,before+1+(g.players[0].tokui?1:0));bonus.faceDown=true;assert.equal(personalityPur(g,0),before);});
test('fixed life costs are paid before defense and skipped by Energy Stamina Drill',()=>{for(const stamina of [false,true]){const g=game();if(stamina)add(g,'frieza-072-black-energy-stamina-drill','drills');play(g,'frieza-022-straining-energy-move');assert.equal(g.players[0].zones.deck.length,stamina?40:39);assert.equal(g.players[0].stages,stamina?4:5);take(g);assert.equal(g.phase,'Discard');assert.equal(g.players[0].zones.removed.at(-1).id,'frieza-022-straining-energy-move');}});
test('a replacement conditional selects Piccolo’s two anger rather than stacking three',()=>{const g=game();g.players[0].personalities[0]=card('saiyan-161-piccolo');const c=add(g,'frieza-013-empowerment','noncombat');use(g,c);assert.equal(g.players[0].anger,2);assert.equal(g.pendingPower,undefined);});
test('entry Setups offer a choice and apply the chosen power without spending an Attack Phase',()=>{for(const accept of [false,true]){const g=game();const c=add(g,'android-086-tiens-mental-conditioning','noncombat');add(g,red,'discard');g.phase='Declare';act(g,0,{type:'phase',combat:true});assert.match(g.pendingPower.prompt,/Use Tien/);answer(g,[accept?'yes':'no']);assert.equal(g.players[0].anger,accept?1:0);assert.equal(g.players[0].stages,accept?10:5);assert.equal(g.players[0].zones.hand.length,accept?1:0);assert.equal(g.players[0].zones.noncombat.length,accept?0:1);assert.equal(g.combatActor,0);}});
test('printed two-use Personality blocks do not ask a spurious optional-power question',()=>{const g=game(),c=card('cell-195-trunks-time-s-hero');g.players[0].stages=10;g.players[1].personalities[0]=c;for(let i=0;i<2;i++){play(g,'frieza-005-red-energy-disk');act(g,1,{type:'respond',choice:'card',from:'mp',uid:c.uid,attackVersion:g.pendingAttack.version});assert.equal(g.pendingPower,undefined);assert.equal(g.lastDamage.life,0);act(g,1,{type:'passAttack'});}play(g,'frieza-005-red-energy-disk');assert.throws(()=>act(g,1,{type:'respond',choice:'card',from:'mp',uid:c.uid,attackVersion:g.pendingAttack.version}),/already been used/);});
test('HIT-only return-to-deck destination applies only after an unstopped attack',()=>{for(const blocked of [false,true]){const g=game();g.players[0].tokui='';const c=play(g,'world-games-110-saiyan-jump-shot');if(blocked){const defense=add(g,'world-games-027-red-energy-defensive-stance','hand',1);act(g,1,{type:'respond',choice:'card',from:'hand',uid:defense.uid,attackVersion:g.pendingAttack.version});}else take(g);assert.equal(g.players[0].zones.deck.some(x=>x.id===c.id),!blocked);assert.equal(g.players[0].zones.discard.some(x=>x.id===c.id),blocked);}});

test('a Dragon Ball search plays the chosen Ball and runs its power privately',()=>{const g=game(),c=add(g,'saiyan-202-gokus-lucky-break','noncombat'),ball=add(g,'saiyan-015-earth-dragon-ball-1','deck');g.players[0].personalities[0]=card('saiyan-161-piccolo');use(g,c);assert.ok(g.pendingPower.options.some(o=>o.value===ball.uid));assert.ok(!view(g,1).pendingPower.options);answer(g,[ball.uid]);assert.equal(g.players[0].zones.dragonballs[0].id,ball.id);assert.equal(g.players[0].stages,10);assert.equal(g.players[0].zones.hand.length,1);});
test('passive-only Drills have no attack-phase activation button',()=>{const g=game(),d=add(g,'frieza-101-hero-teamwork-drill','drills');assert.deepEqual(view(g,0).players[0].cardPowers[d.uid].actions,[]);});

test('an optional secondary stage cost is not charged as the base attack cost',()=>{const g=game();g.players[0].tokui='Orange';play(g,'android-072-orange-uppercut');assert.equal(g.players[0].stages,5);assert.match(g.pendingPower.prompt,/pay 2 stages/);answer(g,['no']);assert.equal(g.players[0].stages,5);take(g);assert.equal(g.players[0].zones.removed.at(-1).id,'android-072-orange-uppercut');});
test('Dragon Ball MP PUR bonuses never increase an Ally’s PUR',()=>{const g=game(),ally=add(g,'saiyan-171-raditz','allies'),base=personalityPur(g,0,ally),mpPur=personalityPur(g,0);add(g,'majin-buu-040-alt-dende-dragon-ball-5','dragonballs');assert.equal(personalityPur(g,0),mpPur+3);assert.equal(personalityPur(g,0,ally),base);});
test('conditions naming the Main Personality do not switch to the controlling Ally',()=>{const g=game();g.players[0].personalities[0]=card('saiyan-161-piccolo');g.players[0].stages=1;const ally=add(g,'saiyan-171-raditz','allies');act(g,0,{type:'usePower',key:'control',from:'allies',uid:ally.uid,previousUse:0});use(g,add(g,'frieza-013-empowerment','noncombat'));assert.equal(g.players[0].anger,2);});
test('Namek Dragon Ball 2 lowers a level to five stages and preserves anger',()=>{const g=game();g.phase='Planning';g.players[1].level=2;g.players[1].stages=10;g.players[1].anger=3;const d=add(g,'saiyan-130-orange-tripping-drill','drills',1);play(g,'trunks-003-namek-dragon-ball-2');assert.equal(g.players[1].level,1);assert.equal(g.players[1].stages,5);assert.equal(g.players[1].anger,3);assert.equal(g.players[1].zones.discard.at(-1).id,d.id);});

test('a conditional anger effect confirms only the condition, then applies anger automatically',()=>{
 const g=game(),c={id:'condition-anger',name:'Conditional anger',uid:crypto.randomUUID()};g.players[0].zones.noncombat.push(c);c.rules='If the special condition is met, raise your anger 2 levels.';
 use(g,c);assert.match(g.pendingPower.prompt,/Does this condition apply/);assert.equal(g.players[0].anger,0);
 answer(g,['yes']);assert.equal(g.players[0].anger,2);assert.equal(g.pendingPower,undefined);
 act(g,0,{type:'undo'});assert.equal(g.players[0].anger,0);assert.ok(g.pendingPower);
});
test('passing applies Saiyan Mastery rejuvenation anger and stages before changing turn',()=>{
 const g=game();g.players[0].mastery=card('majin-buu-146-saiyan-style-mastery');g.players[0].stages=1;
 const c=add(g,red,'discard');
 // Use a catalog Saiyan card so the printed Mastery bonus is authoritative.
 const saiyan=catalog.find(c=>c.style==='Saiyan'&&c.type==='Physical Combat');Object.assign(c,{id:saiyan.id,name:saiyan.name});
 g.phase='Declare';act(g,0,{type:'turnAction',combat:false,expectedVersion:g.version});
 assert.equal(g.players[0].anger,2);assert.equal(g.players[0].stages,5);assert.equal(g.turn,1);
});
test('end-of-turn choices finish before handing over and do not repeat their anger',()=>{
 const g=game(),c={id:'end-anger',name:'End anger',uid:crypto.randomUUID()};g.players[0].zones.drills.push(c);c.rules='At the end of your turn, raise your anger 1 level. Draw a card.';
 g.phase='Declare';act(g,0,{type:'turnAction',combat:false,expectedVersion:g.version});
 assert.equal(g.players[0].anger,1);assert.equal(g.players[0].zones.hand.length,1);assert.equal(g.turn,1);
});

function effect(g,text){enqueuePower(g,{kind:'cardEffect',key:'card-effect',owner:0,source:{name:'Printed anger effect'},ops:compileClause(text),context:{}});drainPowers(g);}
test('printed anger choices apply only the selected legal target and amount',()=>{
 const g=game();effect(g,"Raise your opponent's anger up to 2 levels");assert.equal(g.players[1].anger,0);
 assert.throws(()=>answer(g,['3']));answer(g,['2']);assert.equal(g.players[1].anger,2);
 effect(g,"Raise either player's anger 1 level");answer(g,['1']);assert.equal(g.players[1].anger,3);assert.equal(g.players[0].anger,0);
 effect(g,"Raise or lower your opponent's anger 3 levels");answer(g,['lower']);assert.equal(g.players[1].anger,0);
});
test('anger applies to both players and counts the printed card targets',()=>{
 const g=game();effect(g,"Set all players' anger to 3");assert.deepEqual(g.players.map(p=>p.anger),[3,3]);
 effect(g,"Lower all players' anger to 0");assert.deepEqual(g.players.map(p=>p.anger),[0,0]);
 add(g,'saiyan-015-earth-dragon-ball-1','dragonballs',1);effect(g,'Raise your anger 1 level for each Dragon Ball your opponent controls');assert.equal(g.players[0].anger,1);
 add(g,'trunks-057-frieza-s-irritation-grows','discard');add(g,'trunks-057-frieza-s-irritation-grows','discard');effect(g,"Raise your anger 1 level for each Frieza's Irritation Grows in your discard pile");assert.equal(g.players[0].anger,3);
});
test('alternate anger amounts check the in-play card before applying the gain',()=>{
 for(const present of [false,true]){const g=game();if(present)add(g,'saiyan-186-earth-dragon-ball-6','dragonballs',1);effect(g,'Raise your anger 2 levels, or 3 levels instead if Earth Dragon Ball 6 is in play');assert.equal(g.players[0].anger,present?3:2);assert.ok(!g.pendingPower);}
});

test('conceding during a block search ends the game without resuming damage',()=>{
 const g=game();play(g,red);const block=add(g,'cell-games-092-tiens-block','hand',1);add(g,'frieza-065-red-energy-defense-drill','discard',1);
 act(g,1,{type:'respond',choice:'card',from:'hand',uid:block.uid,attackVersion:g.pendingAttack.version});
 assert.ok(g.pendingPower);assert.ok(g.cardResponse);
 act(g,1,{type:'concede'});assert.equal(g.status,'finished');assert.equal(g.winner,0);
 assert.equal(g.pendingAttack,undefined);assert.equal(g.pendingPower,undefined);assert.equal(g.cardResponse,undefined);assert.equal(g.lastDamage,undefined);
 assert.throws(()=>act(g,1,{type:'undo'}));
});

test('Cracked Dragon Ball 1 raises a chosen MP or Ally on either side and adds stage damage to each attack',()=>{
  for(const owner of [0,1])for(const zone of ['mp','allies']){
    const g=game();
    g.phase='Planning';
    const players=g.players;
    for(const player of players)player.stages=7;
    const allies=players.map((_,seat)=>add(g,'saiyan-171-raditz','allies',seat));
    const hidden=add(g,'saiyan-171-raditz','allies',1);
    hidden.faceDown=true;
    const mp=players[owner].personalities[0];
    const target=zone==='mp'?mp:allies[owner];
    const ball=play(g,'shadow-dragon-030-cracked-dragon-ball-1');
    assert.equal(g.pendingPower.seat,0);
    assert.deepEqual(new Set(g.pendingPower.options.map(o=>o.value)),new Set([...players.map(p=>p.personalities[0].uid),...allies.map(c=>c.uid)]));
    answer(g,[target.uid]);
    assert.equal(zone==='mp'?players[owner].stages:target.stages,target.maxStages);
    for(const [type,damage,stages,life] of [['physical','2 stages',6,0],['energy','3 life cards',4,3]]){
      const attack={owner:0,type,damage,from:'hand',cardId:red};
      assert.equal(attackDamage(g,attack).stages,stages);
      assert.equal(attackDamage(g,attack).life,life);
      assert.equal(attackDamage(g,{...attack,owner:1}).stages,stages-4);
    }
    act(g,0,{type:'giveDragonBall',uid:ball.uid});
    answer(g,['no']);
    assert.equal(attackDamage(g,{owner:0,type:'energy',damage:'3 life cards',cardId:red}).stages,0);
    assert.equal(attackDamage(g,{owner:1,type:'energy',damage:'3 life cards',cardId:red}).stages,0);
  }
});

test('Cracked Dragon Ball 2 sets opposing MP stages and modifies its rating in the attack table and both views',()=>{
  const g=game();
  g.phase='Planning';
  for(const p of g.players){
    p.personalities[0]={uid:crypto.randomUUID(),id:'practice-rated-fighter',name:'Fighter',maxStages:3,powerLevels:[0,500000,3000000,5000000]};
    p.stages=3;
  }
  const attack={owner:0,type:'physical',damage:'AT stages',cardId:red};
  const ball=play(g,'shadow-dragon-031-cracked-dragon-ball-2');
  assert.equal(g.players[1].stages,2);
  assert.deepEqual(view(g,0).players.map(p=>p.power),[5000000,1000000]);
  assert.equal(view(g,1).players[1].power,1000000);
  const first=attackDamage(g,attack);
  assert.deepEqual([first.stages,first.life],[2,3]);
  g.players[1].stages=1;
  assert.equal(view(g,1).players[1].power,0);
  g.players[1].stages=2;
  act(g,0,{type:'giveDragonBall',uid:ball.uid});
  answer(g,['yes']);
  assert.deepEqual(view(g,0).players.map(p=>p.power),[1000000,3000000]);
  const captured=attackDamage(g,{...attack,owner:1});
  assert.deepEqual([captured.stages,captured.life],[2,1]);
  assert.deepEqual(g.players[0].personalities[0].powerLevels,[0,500000,3000000,5000000]);
});

test('Cracked Dragon Ball 3 draws three and charges opposing Setups only when used', () => {
  const g = game(), ballId = 'shadow-dragon-112-cracked-dragon-ball-3';
  g.phase = 'Planning';
  const ball = play(g,ballId);
  assert.equal(g.players[0].zones.hand.length,3);
  assert.equal(g.players[0].zones.deck.length,37);
  g.turn = g.combatActor = 1;
  g.players[1].stages = 1;
  const setup = play(g,'frieza-013-empowerment',1);
  assert.equal(g.players[1].stages,1);
  g.phase = 'Combat';
  const available = () => view(g,1).players[1].availableCards.includes('noncombat:' + setup.uid);
  assert.equal(available(),false);
  assert.throws(() => use(g,setup,'noncombat',1),/2 additional power stages/);
  assert.equal(g.players[1].stages,1);
  g.players[1].stages = 3;
  assert.equal(available(),true);
  use(g,setup,'noncombat',1);
  assert.equal(g.players[1].stages,1);
  assert.equal(g.players[1].anger,1);
  g.combatActor = 0;
  const own = add(g,'frieza-013-empowerment','noncombat');
  g.players[0].stages = 0;
  use(g,own);
  assert.equal(g.players[0].anger,1);
  act(g,0,{type:'giveDragonBall',uid:ball.uid});
  answer(g,['no']);
  const next = add(g,'frieza-013-empowerment','noncombat');
  g.combatActor = 0;
  use(g,next);
  assert.equal(g.players[0].stages,0);
});

test('the Setup surcharge combines with an attack cost and applies to a Setup block', () => {
  const ball = 'shadow-dragon-112-cracked-dragon-ball-3';
  const g = game();
  add(g,ball,'dragonballs',1);
  const attack = add(g,'baby-122-blue-prepped-attack','noncombat');
  const declare = () => act(g,0,{type:'attack',from:'noncombat',uid:attack.uid,previousUse:0});
  const canUse = () => view(g,0).players[0].availableCards.includes('noncombat:' + attack.uid);
  g.players[0].stages = 6;
  assert.equal(canUse(),false);
  assert.throws(declare,/power stages|stages to pay/i);
  assert.equal(g.players[0].stages,6);
  g.players[0].stages = 7;
  assert.equal(canUse(),true);
  declare();
  assert.equal(g.players[0].stages,0);

  const h = game();
  add(h,ball,'dragonballs');
  const block = add(h,'shadow-dragon-132-orange-diving-protection','noncombat',1);
  play(h,red);
  const respond = () => act(h,1,{type:'respond',choice:'card',from:'noncombat',uid:block.uid,attackVersion:h.pendingAttack.version});
  h.players[1].stages = 1;
  assert.ok(!view(h,1).players[1].availableCards.includes('noncombat:' + block.uid));
  assert.throws(respond,/2 additional power stages/);
  h.players[1].stages = 2;
  respond();
  assert.equal(h.players[1].stages,0);
  assert.equal(h.lastDamage.life,0);
  assert.equal(h.players[1].zones.removed.at(-1).uid,block.uid);
});

test('an optional timed Setup only pays the Cracked Dragon Ball 3 cost when accepted', () => {
  for (const [stages,accept] of [[1,false],[5,false],[5,true]]) {
    const g = game();
    add(g,'shadow-dragon-112-cracked-dragon-ball-3','dragonballs',1);
    const setup = add(g,'android-086-tiens-mental-conditioning','noncombat');
    add(g,red,'discard');
    g.players[0].stages = stages;
    g.phase = 'Declare';
    act(g,0,{type:'phase',combat:true});
    if (stages >= 2) {
      assert.match(g.pendingPower.prompt,/Use Tien/);
      answer(g,[accept?'yes':'no']);
    }
    assert.equal(g.pendingPower,undefined);
    assert.equal(g.players[0].anger,accept?1:0);
    assert.equal(g.players[0].stages,accept?10:stages);
    assert.equal(g.players[0].zones.noncombat.some(c => c.uid === setup.uid),!accept);
    if (accept) assert.ok(g.lastTableEffect.counters.some(row => row.counter === 'stages' && row.before === 5 && row.after === 3));
  }
});

test('Cracked Dragon Ball 4 advances one level and grants four PUR to its controller’s MP', () => {
  const g = game(), p = g.players[0], ballId = 'shadow-dragon-113-cracked-dragon-ball-4';
  const next = p.personalities[1], drill = add(g,'saiyan-130-orange-tripping-drill','drills');
  const ally = add(g,'saiyan-171-raditz','allies'), allyPur = personalityPur(g,0,ally);
  p.anger = 3;
  g.phase = 'Planning';
  const ball = play(g,ballId);
  assert.deepEqual([p.level,p.stages,p.anger,g.status], [2,next.maxStages || 10,3,'playing']);
  assert.ok(p.zones.discard.some(c => c.uid === drill.uid));
  assert.equal(personalityPur(g,0), Number(next.pur) + 4);
  assert.equal(personalityPur(g,0,ally), allyPur);
  const otherBase = personalityPur(g,1);
  act(g,0,{type:'giveDragonBall',uid:ball.uid});
  answer(g,['no']);
  assert.equal(personalityPur(g,0),Number(next.pur));
  assert.equal(personalityPur(g,1),otherBase);
  const h = game();
  h.phase = 'Planning';
  h.players[0].level = h.players[0].personalities.length;
  h.players[0].stages = 1;
  play(h,ballId);
  assert.equal(h.players[0].stages,1);
  assert.equal(h.status,'playing');
});

test('Cracked Dragon Ball 5 draws two, prevents exactly two stages, and grants Endurance only while active', () => {
  const g = game(), p = g.players[0];
  p.tokui = 'Red';
  p.mastery = card('trunks-144-red-style-mastery');
  g.phase = 'Planning';
  const hand = p.zones.hand.length;
  p.stages = 10;
  const attack = {owner:1, from:'hand', cardId:red, type:'physical', damage:'8 stages'};
  const initial = attackDamage(g,attack).stages;
  const ball = play(g,'shadow-dragon-186-cracked-dragon-ball-5');
  assert.equal(p.zones.hand.length,hand+2);
  assert.equal(attackDamage(g,attack).stages,initial-2);
  assert.equal(enduranceValue(card(red),p,g,0),1);
  ball.ballPowerActive = false;
  assert.equal(attackDamage(g,attack).stages,initial);
  assert.equal(enduranceValue(card(red),p,g,0),0);
});

test('Cracked Dragon Ball 6 permits one Non-Combat play per turn and Ball 7 has its own Attack Phase permission', () => {
  const g = game(), p = g.players[0];
  add(g,'shadow-dragon-187-cracked-dragon-ball-6','dragonballs');
  const setupId = 'saiyan-023-burning-rage';
  const setup = play(g,setupId);
  assert.ok(p.zones.noncombat.some(c => c.uid === setup.uid));
  assert.equal(g.combatActor,1);
  g.combatActor = 0;
  const next = add(g,setupId);
  assert.throws(() => act(g,0,{type:'play',uid:next.uid}),/printed limit/);
  const seven = play(g,'shadow-dragon-188-cracked-dragon-ball-7');
  resolve(g);
  assert.ok(p.zones.dragonballs.some(c => c.uid === seven.uid));
  assert.equal(g.combatActor,1);
  g.turnNumber++;
  g.combatActor=0;
  act(g,0,{type:'play',uid:next.uid});
  assert.ok(p.zones.noncombat.some(c => c.uid === next.uid));
});

test('Cracked Dragon Ball 7 asks only its controller’s opponent to discard at the end of Rejuvenation', () => {
  const g = game();
  add(g,'shadow-dragon-188-cracked-dragon-ball-7','dragonballs');
  const other = g.players[1];
  other.zones.hand = [card(red),card(red)];
  g.turn = 0; g.phase = 'Rejuvenation';
  act(g,0,{type:'phase'});
  assert.equal(g.pendingPower.seat,1);
  assert.equal(view(g,0).pendingPower.options,undefined);
  answer(g,[g.pendingPower.options[0].value]);
  assert.equal(other.zones.hand.length,1);
  assert.equal(other.zones.discard.length,1);
});

const weaponsmaster = 'movie-9-bojack-unbound-003-trunks-the-weaponsmaster';
const gohanDrill = 'majin-buu-065-gohan-s-swordplay-drill';
const trunksDrill = 'movie7-m24-trunks-swordplay-drill';
const swordAttack = 'trunks-088-trunks-sword-position-2';
const swordSlice = 'tapkar-redemption-tr3-trunks-sword-slice';
function enterCombat(g) {
  g.phase='Declare';
  act(g,g.turn,{type:'turnAction',expectedVersion:g.version,combat:true});
}

test('both seats get ordered Personality entry notices even when the computer match draws for defense',()=>{
  const g=game();
  g.computerSeat=1;
  g.players[0].personalities[0]=card('saiyan-185-nappa-lvl-1-ht');
  g.players[1].personalities[0]=card('saiyan-182-krillin-lvl-1-ht');
  enterCombat(g);
  assert.equal(g.lastTableEffect.type,'draw');
  assert.equal(g.players[1].zones.hand.length,4);
  for(const seat of [0,1])assert.deepEqual(view(g,seat).lastTriggers,{version:g.version,notices:[
    {owner:0,trigger:'entry',sourceName:'Nappa',source:{id:'saiyan-185-nappa-lvl-1-ht'},detail:'+2 stages'},
    {owner:1,trigger:'entry',sourceName:'Krillin',source:{id:'saiyan-182-krillin-lvl-1-ht'},detail:'Drew 1 card.'}
  ]});
  act(g,0,{type:'undo'});
  for(const seat of [0,1])assert.equal(view(g,seat).lastTriggers,null);
});

test('entry effects moving cards show the public Drill artwork and count to both seats',()=>{
  const g=game();
  const drill=add(g,'saiyan-221-vegetas-quickness-drill','drills');
  drill.image='https://example.com/alternate.webp';
  add(g,red,'discard');
  enterCombat(g);
  for(const seat of [0,1]){
    const [notice]=view(g,seat).lastTriggers.notices;
    assert.equal(notice.detail,'Discard → Hand (1)');
    assert.deepEqual(notice.source,{id:drill.id,image:drill.image});
    assert.equal(cardImage(notice.source),drill.image);
  }
});

test('a confirmed GT Hi-Tech entry notice uses its selected Backer without sending the power or choices',()=>{
  const g=game(),id='shadow-dragon-275-nouva-shenron';
  const backerId='shadow-dragon-040-nouva-shenrons-entrance-drill',backerTokui='Black';
  const {power}=gtBackers.resolve(id,backerId,backerTokui);
  const image=gtBackers.imageURL(id,backerId,backerTokui);
  g.players[0].personalities[0]={...card(id),gtPower:power,backerId,backerTokui,image};
  add(g,red,'discard');
  enterCombat(g);
  assert.equal(view(g,1).lastTriggers,null);
  answer(g,['yes']);
  for(const seat of [0,1]){
    const [notice]=view(g,seat).lastTriggers.notices;
    assert.deepEqual(notice.source,{id,backerId,backerTokui});
    assert.equal(cardImage(notice.source),image);
  }
});

test('Vegeta’s entry notice says a hand was seen without identifying any cards',()=>{
  const g=game();
  const vegeta=g.players[0].personalities[0]=card('cell-193-vegeta-the-last-prince');
  add(g,'frieza-005-red-energy-disk','hand',1);
  enterCombat(g);
  assert.equal(view(g,1).lastTriggers,null);
  answer(g,[]);
  for(const seat of [0,1])assert.deepEqual(view(g,seat).lastTriggers.notices,[
    {owner:0,trigger:'entry',sourceName:vegeta.name,source:{id:vegeta.id},detail:'Looked at the opponent’s hand.'}
  ]);
});

test('only accepting the defender’s optional entry effect produces a public notice',()=>{
  for(const accept of [false,true]){
    const g=game();
    for(const seat of [0,1])add(g,'saiyan-144-red-coordination-drill','drills',seat);
    enterCombat(g);
    assert.equal(g.pendingPower.seat,1);
    assert.equal(view(g,0).lastTriggers,null);
    answer(g,[accept?'yes':'no']);
    for(const seat of [0,1])assert.deepEqual(view(g,seat).lastTriggers,accept?{version:g.version,notices:[
      {owner:1,trigger:'entry',sourceName:'Red Coordination Drill',source:{id:'saiyan-144-red-coordination-drill'},detail:'Drew 1 card.'}
    ]}:null);
  }
});

test('Weaponsmaster searches just the top eight, privately, after Freestyle Mastery on either side',()=>{
  for(const seat of [0,1]){
    const g=game(),p=g.players[seat],z=p.zones;
    p.personalities[0]=card(weaponsmaster);
    p.mastery=card('majin-buu-131-freestyle-mastery');
    p.tokui='Freestyle';
    const drill=card(gohanDrill),sword=card(swordAttack),ninth=card(swordSlice);
    z.deck[0]=drill;z.deck[7]=sword;z.deck[8]=ninth;
    const ids=z.deck.map(c=>c.uid);
    enterCombat(g);
    assert.equal(g.pendingPower.job.source.id,p.mastery.id);
    answer(g,['no']);
    const q=view(g,seat).pendingPower;
    assert.equal(q.manual,false);
    assert.deepEqual(q.options.map(o=>o.value),[drill.uid,sword.uid]);
    assert.equal(view(g,1-seat).pendingPower.options,undefined);
    assert.ok(!JSON.stringify(view(g,1-seat)).includes(sword.uid));
    assert.throws(()=>act(g,1-seat,{type:'powerChoice',id:q.id,values:[sword.uid]}),/no longer yours/);
    assert.throws(()=>answer(g,[ninth.uid]),/eligible/);
    answer(g,[sword.uid]);
    assert.ok(!g.pendingPower);
    assert.equal(z.hand[0].id,swordAttack);
    assert.equal(z.deck.length,39);
    assert.ok(z.deck.every(c=>!ids.includes(c.uid)));
    assert.deepEqual(g.lastShuffle.owners,[seat]);
    assert.equal(view(g,1-seat).lastTableEffect.revealed.id,swordAttack);
    assert.ok(!JSON.stringify(view(g,1-seat)).includes(z.hand[0].uid));
    assert.throws(()=>act(g,seat,{type:'powerChoice',id:q.id,values:[ids[7]]}),/no longer yours/);
  }
});

test('Weaponsmaster can put Swordplay straight into play or into hand and resume before the defender draw',()=>{
  for(const to of ['play','hand']){
    let g=game();
    g.computerSeat=1;
    g.players[1].personalities[0]=card(weaponsmaster);
    const drill=card(gohanDrill);
    g.players[1].zones.deck[1]=drill;
    enterCombat(g);
    answer(g,[drill.uid]);
    assert.deepEqual(g.pendingPower.options.map(o=>o.value).sort(),['hand','play']);
    assert.equal(g.players[1].zones.hand.length,0);
    assert.equal(g.players[1].zones.deck.length,40);
    g=JSON.parse(JSON.stringify(g));
    answer(g,[to]);
    const z=g.players[1].zones;
    assert.equal(z.deck.length,36);
    assert.equal(z.drills.length,to==='play'?1:0);
    assert.equal(z.hand.length,to==='play'?3:4);
    assert.equal(z[to==='play'?'drills':'hand'][0].id,gohanDrill);
    assert.equal(g.combatActor,0);
    assert.ok(!g.pendingPower);
  }
});

test('Weaponsmaster shuffles a short deck without a match and excludes Swordsman',()=>{
  const g=game(),p=g.players[0];
  p.personalities[0]=card(weaponsmaster);
  p.zones.deck=[card(red),card('trunks-186-trunks-the-swordsman')];
  const ids=p.zones.deck.map(c=>c.uid);
  enterCombat(g);
  assert.ok(!g.pendingPower);
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.ok(p.zones.deck.every(c=>!ids.includes(c.uid)));
  assert.equal(p.zones.hand.length,0);
  assert.ok(g.log.some(e=>/Weaponsmaster.*no .*card/i.test(e.text)));
});

test('Gohan’s Swordplay Drill can move HIT before defense or keep it conditional, never both',()=>{
  for(const early of [true,false])for(const blocked of [true,false]){
    const g=game(),defender=g.players[1];
    const drill=add(g,gohanDrill,'drills');
    const plan=view(g,0).players[0].cardPowers[drill.uid];
    assert.deepEqual(plan.actions,[]);
    assert.deepEqual(plan.exceptions,[]);
    for(let i=0;i<4;i++)add(g,red,'discard',1);
    const block=add(g,'frieza-p9-red-blocking-hand','hand',1);
    const attack=play(g,swordAttack);
    const q=view(g,0).pendingPower;
    assert.equal(q.manual,false);
    assert.equal(q.chooser,0);
    assert.equal(view(g,1).pendingPower.options,undefined);
    assert.throws(()=>take(g),/effect choice/);
    answer(g,[early?'yes':'no']);
    assert.equal(defender.zones.removed.length,early?2:0);
    assert.equal(g.players[0].zones.combat[0].uid,attack.uid);
    if(blocked)act(g,1,{type:'respond',choice:'card',from:'hand',uid:block.uid,attackVersion:g.pendingAttack.version});
    else take(g);
    assert.equal(defender.zones.removed.length,early||!blocked?2:0);
    assert.equal(g.players[0].zones.discard.at(-1).id,swordAttack);
    assert.ok(!g.pendingPower);
  }
});

test('Swordplay bonuses stack for Sword attacks only, including energy and previews, with one timing choice',()=>{
  const g=game(),p=g.players[0];
  p.stages=10;g.players[1].stages=10;
  const a=add(g,gohanDrill,'drills'),b=add(g,gohanDrill,'drills');
  const energy=add(g,'trunks-089-trunks-sword-position-3');
  const other=add(g,'frieza-005-red-energy-disk');
  const preview=()=>view(g,0).attackPreviews;
  assert.match(preview()[energy.uid],/4 stages \+ 4 life cards/);
  assert.doesNotMatch(preview()[other.uid],/stages/);
  a.faceDown=true;b.blankTurn=g.turnNumber;
  assert.doesNotMatch(preview()[energy.uid],/stages/);
  a.faceDown=false;delete b.blankTurn;
  const recovered=add(g,red,'discard');
  act(g,0,{type:'play',uid:energy.uid});
  assert.equal(p.stages,8);
  answer(g,['yes']);
  answer(g,[g.pendingPower.options[0].value]);
  assert.ok(!g.pendingPower);
  assert.equal(p.zones.deck[0].id,recovered.id);
  assert.equal(p.zones.discard.length,0);
  take(g);
  assert.equal(g.lastDamage.stages,4);
  assert.equal(g.lastDamage.life,4);
  assert.equal(p.zones.removed.at(-1).id,energy.id);
  assert.ok(!g.pendingPower);
});

test('Inactive and opposing Swordplay Drills, non-Sword attacks and attacks without HIT never offer conversion',()=>{
  for(const mode of ['faceDown','blank','opponent','other','noHit']){
    const g=game(),d=add(g,gohanDrill,'drills',mode==='opponent'?1:0);
    if(mode==='faceDown')d.faceDown=true;
    if(mode==='blank')d.blankTurn=g.turnNumber;
    play(g,mode==='other'?red:mode==='noHit'?'trunks-090-trunks-sword-position-4':swordAttack);
    assert.ok(!g.pendingPower);
    const notes=view(g,0).pendingAttack.damageEstimate.notes;
    assert.equal(notes.some(n=>n.includes('Swordplay')),mode==='noHit');
  }
});

test('Sword Slash and Sword Slice resolve their distinct title searches even when used before defense',()=>{
  for(const slash of [true,false]){
    const g=game(),z=g.players[0].zones;
    g.players[1].stages=10;
    add(g,gohanDrill,'drills');
    const drill=card(trunksDrill),attack=card(swordAttack);
    z.deck[9]=drill;z.deck[10]=attack;z.deck[11]=card(swordSlice);
    play(g,slash?'majin-buu-013-gohan-s-sword-slash':swordSlice);
    answer(g,['yes']);
    assert.deepEqual(g.pendingPower.options.map(o=>o.value),[slash?drill.uid:attack.uid]);
    answer(g,[slash?drill.uid:attack.uid]);
    assert.deepEqual(g.lastShuffle.owners,[0]);
    assert.equal(z[slash?'drills':'hand'].at(-1).id,slash?trunksDrill:swordAttack);
    assert.equal(view(g,0).pendingAttack.damageEstimate.life,slash?2:0);
    take(g);
    assert.ok(!g.pendingPower);
    assert.equal(z.deck.length,39);
    if(slash)assert.equal(z.removed.at(-1).id,'majin-buu-013-gohan-s-sword-slash');
  }
});

test('Trunks’ Swordplay Drill raises only Trunks’ PUR and adds life damage only to Sword attacks',()=>{
  const g=game(),p=g.players[0],other=p.personalities[0];
  const trunks=card(weaponsmaster);
  p.personalities[0]=trunks;
  const base=personalityPur(g,0),otherBase=personalityPur(g,0,other);
  const drill=add(g,trunksDrill,'drills');
  assert.equal(personalityPur(g,0),base+1);
  assert.equal(personalityPur(g,0,other),otherBase);
  assert.deepEqual(view(g,0).players[0].cardPowers[drill.uid].exceptions,[]);
  const damage=id=>attackDamage(g,{owner:0,from:'hand',type:'physical',cardId:id,damage:'AT stages'}).life;
  assert.equal(damage(swordAttack),2);
  assert.equal(damage(red),0);
  drill.blankTurn=g.turnNumber;
  assert.equal(personalityPur(g,0),base);
  assert.equal(damage(swordAttack),0);
});

test('Trunks the Swordsman adds two physical stages independently of Swordplay',()=>{
  const g=game(),p=g.players[0];
  g.players[1].stages=10;
  p.personalities[1]=card('trunks-186-trunks-the-swordsman');
  p.level=2;
  const physical=cardId=>attackDamage(g,{owner:0,from:'hand',type:'physical',cardId,damage:'AT stages'}).stages;
  p.personalities[1].blankTurn=g.turnNumber;
  const base=physical(swordAttack);
  delete p.personalities[1].blankTurn;
  assert.equal(physical(swordAttack),base+2);
  add(g,gohanDrill,'drills');
  assert.equal(physical(swordAttack),base+4);
  assert.equal(physical(red),base+2);
  const energy=attackDamage(g,{owner:0,from:'hand',type:'energy',cardId:'trunks-089-trunks-sword-position-3',damage:'4 life cards'});
  assert.equal(energy.stages,2);
});

test('Orange Sword Slash respects Tokui-Waza when its HIT is used before defense',()=>{
  for(const tokui of ['Orange','']){
    const g=game(),opponent=g.players[1].zones;
    g.players[0].tokui=tokui;
    add(g,gohanDrill,'drills');
    add(g,trunksDrill,'drills',1);
    add(g,gohanDrill,'drills',1);
    play(g,'android-071-orange-sword-slash');
    answer(g,['yes']);
    assert.ok(!g.pendingPower);
    assert.equal(opponent.drills.length,tokui?0:2);
    assert.equal(opponent.discard.length,tokui?2:0);
    assert.equal(g.players[0].zones.drills.length,1);
    take(g);
    assert.ok(!g.pendingPower);
  }
});

test('Swordplay resolves the linked deck’s anger and target choices before a block',()=>{
  for(const [id,targets] of [
    ['majin-buu-012-focused-sword-strike',[]],
    ['trunks-p06-king-colds-sword-trick',['drills']],
    ['majin-buu-014-gohan-s-sword-sweep',['allies']],
    ['majin-buu-015-gohan-s-sword-thrust',['noncombat','drills']]
  ]){
    let g=game();
    g.players[1].anger=2;
    const block=add(g,'frieza-p9-red-blocking-hand','hand',1);
    add(g,gohanDrill,'drills');
    add(g,trunksDrill,'drills',1);
    add(g,'saiyan-171-raditz','allies',1);
    add(g,'saiyan-023-burning-rage','noncombat',1);
    play(g,id);
    answer(g,['yes']);
    if(targets.length){
      g=JSON.parse(JSON.stringify(g));
      const choices=g.pendingPower.options.filter(o=>o.value.startsWith('1:'));
      assert.deepEqual(choices.map(o=>o.value.split(':')[1]).sort(),[...targets].sort());
      answer(g,choices.map(o=>o.value));
    }
    const defender=g.players[1];
    assert.equal(defender.anger,targets.length?2:0);
    for(const zone of ['drills','allies','noncombat'])assert.equal(defender.zones[zone].length,targets.includes(zone)?0:1);
    act(g,1,{type:'respond',choice:'card',from:'hand',uid:block.uid,attackVersion:g.pendingAttack.version});
    assert.equal(g.lastDamage.blocked,true);
    assert.ok(!g.pendingPower);
  }
});

const treeOfMight='cosmic-anthology-ca20-tree-of-might';
const blade='movie-9-bojack-unbound-011-the-sword-of-trunks';
const expectant='trunks-091-expectant-trunks';
const redHit='cell-games-084-red-overhand-slash';
function nextAttack(g){
  take(g);
  assert.ok(!g.pendingPower);
  act(g,1,{type:'passAttack'});
}
function onlyChoice(g,c){
  const q=g.pendingPower;
  assert.ok(q&&!q.manual&&!q.ruling,q?.prompt);
  assert.deepEqual(q.options.map(o=>o.card?.id),[c.id],q.prompt);
  assert.equal(view(g,1-q.seat).pendingPower.options,undefined);
  answer(g,[q.options[0].value]);
}

test('Tree of Might offers both players private searches in turn order and adds two stages on both sides',()=>{
  for(const owner of [0,1]){
    let g=game();
    const tree=add(g,treeOfMight,'location',owner);
    const base=seat=>attackDamage(g,{cardId:red,owner:seat,type:'physical',damage:'AT stages'}).stages;
    tree.blankTurn=g.turnNumber;
    const ratings=[base(0),base(1)];
    delete tree.blankTurn;
    for(const p of g.players){
      p.zones.deck[1]=card('frieza-065-red-energy-defense-drill');
      p.zones.deck[12]=card(gohanDrill);
    }
    enterCombat(g);
    assert.equal(g.pendingPower.seat,0);
    answer(g,['yes']);
    onlyChoice(g,data(gohanDrill));
    g=JSON.parse(JSON.stringify(g));
    assert.equal(g.pendingPower.seat,1);
    answer(g,['no']);
    assert.equal(g.players[0].zones.drills.length,1);
    assert.equal(g.players[1].zones.drills.length,0);
    assert.deepEqual(g.players.map(p=>p.zones.deck.length),[39,40]);
    assert.deepEqual([base(0),base(1)],ratings.map(x=>x+2));
    assert.ok(!g.pendingPower);
  }
});
test('Expectant Trunks recovers and reveals one eligible discard or stays in play when skipped',()=>{
  for(const skip of [true,false]){
    const g=game(),z=g.players[0].zones;
    add(g,expectant,'noncombat');
    const attack=add(g,swordAttack,'discard');
    add(g,'frieza-005-red-energy-disk','discard');
    add(g,'frieza-030-time-is-a-warriors-tool','discard');
    add(g,trunksDrill,'discard');
    enterCombat(g);
    answer(g,[skip?'no':'yes']);
    if(!skip){
      assert.deepEqual(g.pendingPower.options.map(o=>data(o.card.id).type),['Physical Combat','Energy Combat','Event']);
      answer(g,[attack.uid]);
      assert.equal(view(g,1).lastTableEffect.revealed.id,swordAttack);
      assert.equal(z.hand[0].id,swordAttack);
      assert.equal(z.discard.at(-1).id,expectant);
    }
    assert.equal(z.noncombat.length,skip?1:0);
    assert.ok(!g.pendingPower);
  }
});
test('Releasing the Sword reveals seven and rechecks legality after each placement, then shuffles and banishes',()=>{
  const g=game(),z=g.players[0].zones;
  const setup=card(expectant),drill=card(gohanDrill);
  z.deck[0]=setup;z.deck[6]=drill;z.deck[7]=card(trunksDrill);
  add(g,'irwin-toys-ir20-releasing-the-sword','noncombat');
  enterCombat(g);answer(g,['yes']);
  assert.deepEqual(g.pendingPower.options.map(o=>o.value),[setup.uid,drill.uid]);
  assert.ok(view(g,1).log.some(x=>x.text.includes('Revealed Expectant Trunks')));
  answer(g,[setup.uid]);onlyChoice(g,drill);
  assert.deepEqual(z.noncombat.map(c=>c.id),[expectant]);
  assert.equal(z.drills[0].id,gohanDrill);
  assert.equal(z.removed[0].id,'irwin-toys-ir20-releasing-the-sword');
  assert.equal(z.deck.length,38);
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.ok(!g.pendingPower);
});
test('The Sword of Trunks is a single attachment and banishes damage only from Sword attacks',()=>{
  const g=game(),p=g.players[0],def=g.players[1].zones;
  g.phase='Planning';g.players[1].stages=10;
  const sword=play(g,blade);
  assert.deepEqual(view(g,0).players[0].cardPowers[sword.uid].actions,[]);
  assert.deepEqual(view(g,0).players[0].cardPowers[sword.uid].exceptions,[]);
  const duplicate=add(g,blade);
  assert.throws(()=>act(g,0,{type:'play',uid:duplicate.uid}),/one copy/);
  assert.ok(!view(g,0).players[0].availableCards.includes('hand:'+duplicate.uid));
  enterCombat(g);
  play(g,swordAttack);
  assert.equal(view(g,0).pendingAttack.damageEstimate.life,3);
  nextAttack(g);
  assert.equal(def.removed.length,3);
  assert.equal(def.discard.length,0);
  play(g,'frieza-005-red-energy-disk');take(g);
  assert.equal(def.removed.length,3);
  assert.equal(def.discard.length,6);
});
test('Gohan the Bookworm only offers Gohan Named cards from twelve, shuffles, then banishes three opposing discards',()=>{
  let g=game();
  const p=g.players[0],gohan='saiyan-026-gohans-physical-attack';
  p.personalities[0]=card('kid-buu-101-gohan-the-bookworm');
  p.zones.deck[0]=card('trunks-170-gohan-the-furious');
  p.zones.deck[11]=card(gohan);p.zones.deck[12]=card(gohan);
  for(let i=0;i<4;i++)add(g,red,'discard',1);
  enterCombat(g);
  assert.equal(g.pendingPower.options[0].value,p.zones.deck[11].uid);
  assert.equal(view(g,1).lastTriggers,null);
  onlyChoice(g,data(gohan));
  assert.deepEqual(g.lastShuffle.owners,[0]);
  assert.equal(p.zones.hand[0].id,gohan);
  const notice=view(g,1).lastTriggers;
  assert.equal(notice.version,g.version);
  assert.deepEqual(notice.notices.map(n=>n.sourceName),[p.personalities[0].name]);
  assert.deepEqual(notice.notices[0].source,{id:p.personalities[0].id});
  g=JSON.parse(JSON.stringify(g));
  answer(g,g.pendingPower.options.slice(0,3).map(o=>o.value));
  assert.deepEqual(view(g,1).lastTriggers,notice,'resuming the same effect must not announce it again');
  for(const seat of [0,1]){
    const effect=view(g,seat).lastTableEffect;
    assert.equal(effect.version,g.version);
    assert.equal(effect.triggered,true,'a resumed effect must also suppress the generic power notice');
  }
  assert.equal(g.players[1].zones.removed.length,3);
  assert.ok(!g.pendingPower);
});
test('Orange Car Push and Blue Lunge order the remainder exactly at the specified end without a shuffle',()=>{
  for(const bottom of [false,true])for(const found of [false,true]){
    let g=game();
    const z=g.players[0].zones,n=bottom?5:4;
    if(found)z.deck[n-1]=card(gohanDrill);
    z.deck[n]=card(trunksDrill);
    const ids=z.deck.map(c=>c.uid);
    play(g,bottom?'fusion-097-blue-lunge':'majin-buu-081-orange-car-push');
    if(!bottom)answer(g,['none']);
    if(found)onlyChoice(g,data(gohanDrill));
    g=JSON.parse(JSON.stringify(g));
    const selected=ids.slice(0,n-Number(found)).reverse();
    assert.equal(g.pendingPower.min,selected.length);
    assert.throws(()=>answer(g,[...selected.slice(1),ids[n]]),/eligible/);
    answer(g,selected);
    assert.deepEqual(g.players[0].zones.deck.map(c=>c.uid),bottom?[...ids.slice(n),...selected]:[...selected,...ids.slice(n)]);
    assert.ok(!g.lastShuffle);
    assert.ok(!g.pendingPower);
    take(g);
    if(bottom)assert.equal(g.players[0].zones.removed.at(-1).id,'fusion-097-blue-lunge');
  }
  const g=game();g.players[0].zones.deck[0]=card(gohanDrill);
  play(g,'majin-buu-081-orange-car-push');answer(g,['0']);
  assert.ok(!g.pendingPower);assert.equal(g.players[0].zones.drills.length,0);
});
test('Dr Myuu pays one Setup before the top-five search and cannot use a sixth card',()=>{
  const g=game(),p=g.players[0];
  p.personalities[0]=card('baby-284-dr-myuu');
  add(g,expectant,'noncombat');p.zones.deck[4]=card(gohanDrill);p.zones.deck[5]=card(trunksDrill);
  use(g,p.personalities[0],'mp');
  onlyChoice(g,data(expectant));onlyChoice(g,data(gohanDrill));
  assert.equal(p.zones.discard[0].id,expectant);
  assert.equal(p.zones.drills[0].id,gohanDrill);
  assert.deepEqual(g.lastShuffle.owners,[0]);
});
test('Blue Agile Evasion searches for Starburst only with three Dragon Balls and resumes defense',()=>{
  for(const active of [false,true]){
    const g=game(),z=g.players[1].zones;
    if(active)for(const id of ['saiyan-015-earth-dragon-ball-1','saiyan-016-earth-dragon-ball-2','saiyan-075-earth-dragon-ball-3'])add(g,id,'dragonballs',1);
    const star=card('baby-003-saiyan-lift');
    z.deck[4]=star;z.deck[5]=card(star.id);
    const c=add(g,'super-17-061-blue-agile-evasion','hand',1);
    play(g,'frieza-005-red-energy-disk');
    act(g,1,{type:'respond',choice:'card',from:'hand',uid:c.uid,attackVersion:g.pendingAttack.version});
    if(active)onlyChoice(g,star);
    assert.equal(z.hand.length,active?1:0);
    assert.equal(g.lastDamage.life,0);
    assert.equal(!!g.lastShuffle,active);
    assert.ok(!g.pendingPower);
  }
});
test('Combat entry searches distinguish title words, Named cards, card types and play restrictions',()=>{
  const cases=[
    ['babidi-032-android-18s-kneeing-drill','saiyan-054-red-knee-strike'],
    ['babidi-034-android-18s-throwing-drill','saiyan-012-blue-hip-spring-throw'],
    ['babidi-054-gokus-shifted-balance-drill','saiyan-036-straining-fake-left-move'],
    ['babidi-055-gotens-flying-drill','saiyan-212-piccolos-flight'],
    ['babidi-069-majin-vegetas-powerful-drill','saiyan-017-hidden-power-level'],
    ['babidi-057-majin-vegeta-the-evil','world-games-044-black-majin-blast'],
    ['kid-buu-pre5-goku-young-again','saiyan-018-saiyan-arm-throw'],
    ['cell-165-gohan-the-swift',red],
    ['cell-189-cell-stage-two','frieza-005-red-energy-disk'],
    ['movie-8-broly-the-legendary-super-saiyan-022-heroic-drill','saiyan-078-roshis-training'],
    ['movie-8-broly-the-legendary-super-saiyan-007-brolys-evil-drill','saiyan-045-saiyan-city-destruction']
  ];
  for(const [id,match] of cases){
    const g=game(),drill=data(id).type==='Drill',seat=drill&&id.startsWith('babidi')?1:0,p=g.players[seat];
    if(drill)add(g,id,'drills',seat);else p.personalities[0]=card(id);
    p.zones.deck=[card(data(match).type==='Physical Combat'&&match===red?trunksDrill:expectant),card(match),card(gohanDrill)];
    enterCombat(g);
    if(drill){assert.equal(g.pendingPower.seat,seat);answer(g,['yes']);}
    onlyChoice(g,data(match));
    assert.equal(p.zones.hand[0].id,match);
    assert.ok(!g.pendingPower,id);
  }
});
test('Red Torso Chop advances only the anger part of a mixed HIT and expires when Combat ends',()=>{
  for(const blocked of [false,true]){
    const g=game();
    g.players[1].stages=10;
    play(g,'babidi-pre6-red-torso-chop');nextAttack(g);
    const top=g.players[0].zones.discard.at(-1);
    g.players[1].anger=3;
    play(g,'cell-094-namekian-side-kick');
    assert.equal(g.players[1].anger,1);
    assert.equal(g.players[0].zones.hand.length,0);
    if(blocked){
      const block=add(g,'frieza-p9-red-blocking-hand','hand',1);
      act(g,1,{type:'respond',choice:'card',from:'hand',uid:block.uid,attackVersion:g.pendingAttack.version});
    }else take(g);
    assert.equal(g.players[1].anger,blocked?3:1);
    assert.equal(g.players[0].zones.hand.length,blocked?0:1);
    if(!blocked)assert.equal(g.players[0].zones.hand[0].id,top.id);
    act(g,0,{type:'phase'});
    assert.equal(g.players[0].cardEffects.earlyAnger,undefined);
  }
});
test('Red Tooth Removal requires all five Sensei cards, waits for the next Red attack and applies once',()=>{
  for(const paid of [false,true]){
    let g=game();
    const z=g.players[0].zones;
    z.senseiDeck=Array.from({length:paid?6:4},()=>card(swordAttack));
    play(g,'lost-episodes-139-red-tooth-removal');
    if(paid){
      assert.equal(view(g,1).pendingPower.options,undefined);
      assert.throws(()=>answer(g,z.senseiDeck.slice(0,4).map(c=>c.uid)),/required number/);
      answer(g,z.senseiDeck.slice(0,5).map(c=>c.uid));
    }
    assert.equal(z.removed.length,paid?5:0);
    nextAttack(g);
    play(g,swordAttack);nextAttack(g);
    g=JSON.parse(JSON.stringify(g));
    play(g,redHit);
    assert.equal(g.players[0].anger,paid?2:0);
    nextAttack(g);
    assert.equal(g.players[0].anger,2);
    play(g,redHit);
    assert.equal(g.players[0].anger,2);
    take(g);
    assert.equal(g.players[0].anger,4);
  }
});
test('Red Sword Cleave grants Sword to Red hand attacks only for this Combat with Tokui-Waza',()=>{
  for(const tokui of ['Red','']){
    const g=game();
    g.players[0].tokui=tokui;
    add(g,gohanDrill,'drills');
    play(g,'kid-buu-077-red-sword-cleave');nextAttack(g);
    play(g,redHit);
    if(tokui){
      assert.equal(g.pendingPower.key,'swordplay');
      answer(g,['yes']);
      assert.equal(g.players[0].anger,3);
    }else assert.ok(!g.pendingPower);
    assert.equal(view(g,0).pendingAttack.damageEstimate.notes.some(n=>n.includes('Swordplay')),!!tokui);
    take(g);
    assert.equal(g.players[0].anger,3);
    act(g,0,{type:'phase'});
    assert.equal(g.players[0].cardEffects.redSword,undefined);
  }
});
test('Combat entry ordering is private and the reordered top card is drawn first',()=>{
  const g=game(),p=g.players[0];
  p.personalities[0]=card('cell-182-android-18');
  const cards=p.zones.deck.slice(0,6);
  cards[5].id=gohanDrill;
  const next=p.zones.deck[6].uid;
  enterCombat(g);
  assert.equal(g.pendingPower.options.length,6);
  assert.equal(view(g,1).pendingPower.options,undefined);
  answer(g,cards.map(c=>c.uid).reverse());
  assert.equal(p.zones.hand[0].id,gohanDrill);
  assert.equal(p.zones.deck[5].uid,next);
  assert.ok(!g.lastShuffle);
});
test('Trunks’ Speedy Flight can recover a Named card and Empower omits that effect',()=>{
  for(const empower of [false,true]){
    const g=game(),p=g.players[0];
    p.personalities[0]=card(weaponsmaster);
    add(g,red,'discard');const sword=add(g,swordAttack,'discard');
    play(g,'z-judge-k5-trunks-speedy-flight');
    answer(g,[empower?'0':'none']);
    if(!empower)onlyChoice(g,sword);
    assert.equal(p.zones.hand.length,empower?0:1);
    assert.ok(!g.pendingPower);
    take(g);
  }
});

test('Hercule replaces the defender draw and rechecks both piles, levels and duplicate Allies after each pick',()=>{
  let g=game();
  g.computerSeat=1;
  const z=g.players[1].zones;
  add(g,'kid-buu-014-hercule-s-realization','noncombat',1);
  z.deck[0]=card('saiyan-171-raditz');
  z.deck[1]=card('saiyan-175-vegeta');
  add(g,'saiyan-170-raditz','discard',1);
  add(g,'trunks-170-gohan-the-furious','discard',1);
  enterCombat(g);answer(g,['yes']);
  assert.equal(g.pendingPower.seat,1);
  assert.equal(g.pendingPower.options.length,3);
  assert.equal(view(g,0).pendingPower.options,undefined);
  answer(g,['deck:'+z.deck[0].uid]);
  g=JSON.parse(JSON.stringify(g));
  onlyChoice(g,data('trunks-170-gohan-the-furious'));
  const result=g.players[1].zones;
  assert.equal(result.hand.length,0);
  assert.equal(result.deck.length,39);
  assert.equal(result.allies.length,2);
  assert.ok(result.allies.every(c=>c.stages===c.maxStages));
  assert.deepEqual(g.lastShuffle.owners,[1]);
  assert.ok(!g.pendingPower);
});
test('Supreme Kai’s Help lets a higher-level Mentor redraw after the defender draw and return at Combat end',()=>{
  const g=game(),z=g.players[1].zones;
  g.computerSeat=1;
  add(g,'majin-buu-147-supreme-kai-s-help','noncombat',1);
  const kai=z.deck[15]=card('babidi-121-supreme-kai-the-mentor');
  enterCombat(g);answer(g,['yes']);onlyChoice(g,kai);
  assert.equal(z.allies[0].stages,10);
  assert.equal(z.hand.length,3);
  assert.match(g.pendingPower.prompt,/Shuffle your hand/);
  const original=z.hand.map(c=>c.uid);
  answer(g,['yes']);
  assert.equal(z.hand.length,3);
  assert.ok(z.hand.every(c=>!original.includes(c.uid)));
  assert.equal(controlledPersonality(g,1).uid,g.players[1].personalities[0].uid);
  act(g,0,{type:'phase'});
  assert.match(g.pendingPower.prompt,/Shuffle Supreme Kai/);
  answer(g,['yes']);
  assert.equal(z.allies.length,0);
  assert.ok(z.deck.some(c=>c.id===kai.id));
});
test('What Was I Thinking gives the defending Ally control and its optional entry, Chazke Village serves only the attacker',()=>{
  for(const forced of [true,false]){
    const g=game(),seat=forced?1:0,z=g.players[seat].zones;
    if(forced)add(g,'trunks-118-what-was-i-thinking','noncombat',1);
    else add(g,'cell-games-117-chazke-village','location',1);
    z.deck.length=12;
    const ally=z.deck[0]=card('kid-buu-101-gohan-the-bookworm');
    const named=z.deck[1]=card('saiyan-026-gohans-physical-attack');
    enterCombat(g);
    assert.equal(g.pendingPower.seat,seat);
    answer(g,['yes']);onlyChoice(g,ally);
    assert.equal(z.allies[0].stages,forced?10:3);
    if(forced){
      assert.equal(controlledPersonality(g,seat).uid,ally.uid);
      answer(g,['yes']);
      onlyChoice(g,named);
    }
    assert.ok(!g.pendingPower);
  }
});
test('Gohan can name a Styled card only after a Gohan discard and the opponent privately finds the copy',()=>{
  const g=game(),p=g.players[0],q=g.players[1];
  p.personalities[0]=card('movie7-m15-gohan');
  const c=add(g,'saiyan-026-gohans-physical-attack');
  enterCombat(g);onlyChoice(g,c);
  assert.ok(g.pendingPower.options.some(o=>o.value===data(red).name));
  assert.ok(!g.pendingPower.options.some(o=>o.value===data(gohanDrill).name));
  answer(g,[data(red).name]);
  assert.equal(g.pendingPower.seat,1);
  assert.equal(view(g,0).pendingPower.options,undefined);
  answer(g,[q.zones.deck[0].uid]);
  assert.equal(q.zones.discard.at(-1).id,red);
  assert.deepEqual(g.lastShuffle.owners,[1]);
});
test('Yamcha banishes three first and retrieves only an eligible energy attack below six life cards',()=>{
  const g=game(),p=g.players[0];
  p.personalities[0]=card('fusion-092-yamcha-the-amazing');
  for(let i=0;i<3;i++)add(g,red,'discard');
  add(g,'frieza-005-red-energy-disk','discard');
  const choice=add(g,'trunks-089-trunks-sword-position-3','discard');
  enterCombat(g);answer(g,['yes']);
  answer(g,g.pendingPower.options.slice(0,3).map(o=>o.value));
  onlyChoice(g,choice);
  assert.equal(p.zones.removed.length,3);assert.equal(p.zones.hand[0].id,choice.id);
});
test('Flight Training grants an additional Flight search and leaves with Goten’s Flying Drill',()=>{
  const g=game(),z=g.players[0].zones;
  g.phase='Planning';
  const drill=play(g,'babidi-055-gotens-flying-drill');
  play(g,'majin-buu-064-flight-training');
  const flight=z.deck[15]=card('saiyan-212-piccolos-flight');
  enterCombat(g);answer(g,['yes']);onlyChoice(g,flight);
  assert.equal(z.hand[0].id,flight.id);
  assert.equal(z.noncombat.length,1);
  act(g,0,{type:'move',from:'drills',to:'discard',uid:drill.uid});
  assert.equal(z.noncombat.length,0);
  assert.equal(z.discard.at(-1).id,'majin-buu-064-flight-training');
});
test('Android 17 can find his Named attack on entry and shuffle a previous Named discard on use',()=>{
  const g=game(),p=g.players[0],z=p.zones;
  p.personalities[0]=card('super-17-054-android-17-empowered');
  const attack=z.deck[0]=card('android-001-android-17s-neck-hold');
  const discard=add(g,'android-037-android-17s-back-bash','discard');
  add(g,red,'discard');
  enterCombat(g);onlyChoice(g,attack);
  act(g,0,{type:'play',uid:z.hand[0].uid});
  onlyChoice(g,discard);
  assert.equal(z.discard.length,1);
  assert.equal(z.deck.length,40);
  take(g);
});
test('Caterpy pays once, sets the named card aside and waits until the end of the turn',()=>{
  let g=game();
  const p=g.players[0];
  p.personalities[0]=card('cosmic-anthology-ca14-caterpy-the-grappler');
  const setup=add(g,expectant,'noncombat');
  const target=p.zones.deck[1]=card(gohanDrill);
  enterCombat(g);answer(g,['yes']);onlyChoice(g,setup);
  answer(g,[target.name]);onlyChoice(g,target);
  assert.equal(p.anger,2);
  assert.equal(p.zones.drills.length,0);
  assert.equal(p.zones.deck.length,39);
  g=JSON.parse(JSON.stringify(g));g.phase='Rejuvenation';
  act(g,0,{type:'phase'});
  assert.equal(g.players[0].zones.drills[0].id,gohanDrill);
  assert.ok(!g.players[0].cardEffects.setAside);
});
test('Broly, Goku and Trunks entry searches resolve their own follow-up clauses exactly once',()=>{
  for(const [id,wanted,discard] of [
    ['world-games-170-goku-the-warrior',gohanDrill,true],
    ['broly-movie-promos-b2-broly-the-electrified','saiyan-018-saiyan-arm-throw',false],
    ['baby-f1-broly',red,false],
    ['lost-episodes-op56-trunks',swordAttack,false]
  ]){
    const g=game(),p=g.players[0],z=p.zones;
    p.personalities[0]=card(id);
    z.deck=[card(gohanDrill),card('saiyan-043-senzu-bean')];
    const target=add(g,wanted,discard?'discard':'deck');
    if(id==='baby-f1-broly')for(let i=0;i<5;i++)add(g,red);
    g.players[1].anger=2;
    enterCombat(g);
    if(id==='lost-episodes-op56-trunks')answer(g,['yes']);
    onlyChoice(g,target);
    if(discard)assert.equal(g.players[1].anger,1);
    if(id==='baby-f1-broly')assert.equal(p.level,2);
    if(id==='lost-episodes-op56-trunks')assert.equal(z.discard[0].id,wanted);
    else assert.equal(z.hand.at(-1).id,wanted);
    assert.ok(!g.pendingPower);
  }
});
test('Red Wishing Drill offers a legal Dragon Ball at two and stops at three',()=>{
  for(const count of [2,3]){
    const g=game(),z=g.players[0].zones;
    add(g,'shadow-dragon-222-red-wishing-drill','drills');
    for(const id of ['saiyan-015-earth-dragon-ball-1','saiyan-016-earth-dragon-ball-2','saiyan-075-earth-dragon-ball-3'].slice(0,count))add(g,id,'dragonballs');
    z.deck[0]=card(z.dragonballs[0].id);
    const ball=z.deck[2]=card('saiyan-076-earth-dragon-ball-4');
    enterCombat(g);
    if(count===2){answer(g,['yes']);onlyChoice(g,ball);resolve(g);}
    assert.equal(z.dragonballs.length,3);
    assert.ok(!g.pendingPower);
  }
});
test('Victorious Drill has a private pregame offer and applies both entry effects in play',()=>{
  const g=game(),p=g.players[0];
  g.phase='Draw';
  const c=p.zones.deck[1]=card('scoring-zone-sz5-victorious-drill');
  beginGamePowers(g);
  assert.equal(view(g,1).pendingPower.sourceName,'Life Deck');
  assert.ok(!JSON.stringify(view(g,1).pendingPower).includes(c.id));
  assert.equal(view(g,1).lastTriggers,null);
  answer(g,['yes']);onlyChoice(g,c);
  assert.equal(p.zones.drills[0].id,c.id);
  assert.equal(view(g,1).lastTriggers,null);
  g.players[1].anger=3;
  const stages=p.stages;
  enterCombat(g);
  assert.equal(p.stages,stages+2);
  assert.equal(g.players[1].anger,1);
  assert.ok(!g.pendingPower);
  assert.deepEqual(view(g,1).lastTriggers.notices[0].source,{id:c.id});
});
test('Abbreviated bonuses apply only to eligible attacks and skip conditional replacements',()=>{
  const g=game(),p=g.players[0];
  g.players[1].stages=10;
  const energy=()=>attackDamage(g,{owner:0,type:'energy',from:'hand',cardId:'trunks-089-trunks-sword-position-3',damage:'4 life cards'});
  add(g,'baby-062-orange-warm-up-drill','drills');
  assert.equal(energy().life,6);
  p.zones.drills[0].faceDown=true;
  assert.equal(energy().life,4);
  assert.ok(!compileCard(data('android-065-orange-aura-drill')).constants.some(x=>x.text.endsWith('of damage')));
});
test('Torso Chop preserves Tokui-Waza requirements on anger effects moved before defense',()=>{
  for(const tokui of ['Red','']){
    const g=game();
    g.players[0].tokui=tokui;
    play(g,'babidi-pre6-red-torso-chop');nextAttack(g);
    g.players[1].anger=3;
    play(g,'world-games-100-red-light-jab');
    assert.equal(g.players[1].anger,tokui?0:3);
    assert.ok(!g.pendingPower);
    take(g);
    assert.equal(g.players[1].anger,tokui?0:3);
  }
});
test('All current Combat-entry searches and top-card searches have compiled choices',()=>{
  const cards=catalog.filter(c=>!['Mastery','Sensei'].includes(c.type)&&
    (/entering combat/i.test(cardRules(c))&&/search/i.test(cardRules(c))||/search the top \d+/i.test(cardRules(c))));
  assert.ok(cards.filter(c=>/entering combat/i.test(cardRules(c))).length>=30);
  assert.ok(cards.filter(c=>/search the top \d+/i.test(cardRules(c))).length>=6);
  for(const c of cards){
    const p=compileCard(c);
    assert.deepEqual(p.warnings,[],c.id);
    assert.ok(p.entry.length||p.immediate.length,c.id);
    // A valid search clause can still reach manual resolution if the filter
    // is missing at runtime. Exercise nested searches with a nonempty pile.
    const inspect=ops=>{
      for(const op of ops){
        if(op.op==='search'){
          const g=game();
          add(g,red,'discard');
          enqueuePower(g,{kind:'cardEffect',owner:0,source:card(c.id),ops:[structuredClone(op)]});
          drainPowers(g);
          assert.ok(!g.pendingPower?.manual,c.id+' / '+op.filter);
        }
        for(const nested of [op.ops,op.yes,op.no])if(nested)inspect(nested);
      }
    };
    inspect([...p.entry,...p.immediate,...(p.beforeGame||[])]);
  }
});
