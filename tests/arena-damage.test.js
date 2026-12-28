import {finishFirstPlayer} from './arena-setup-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {computerActions} from '../public/arena-computer.js';
import {practiceDeck} from '../public/practice-deck.js';
import {attackPower,defensePower} from '../public/card-play.js';
import {attackTable,attackDamage,enduranceValue,printedRules} from '../public/attack-damage.js';
const lookup=id=>{const c=catalog.find(c=>c.id===id);assert.ok(c,id);return c;};
const copy=id=>({...lookup(id),uid:crypto.randomUUID(),faceDown:false});
function table(vegeta=false) {
 const g=newGame();addPlayer(g,'secret-a','Alice');addPlayer(g,'secret-b','Bob');
 for(let i=0;i<2;i++)act(g,i,{type:'load',deck:practiceDeck(i===1&&vegeta)});
 act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});finishFirstPlayer(g);g.phase='Combat';
 for(const p of g.players){p.stages=5;p.sensei=null;p.zones.deck=Array.from({length:30},()=>copy('saiyan-006-red-lunge-punch'));}
 return g;
}
function attack(g,id) {
 const c=copy(id);g.players[0].zones.hand.push(c);
 act(g,0,{type:'attack',from:'hand',uid:c.uid});return c;
}
const reply=(g,choice,extra={})=>({type:'respond',choice,attackVersion:g.pendingAttack.version,...extra});
function defend(g,id) {
 const c=copy(id);g.players[1].zones.hand.push(c);
 act(g,1,reply(g,'card',{from:'hand',uid:c.uid}));return c;
}

test('Score AT uses rating bands, equal ratings, the I/A cap and Z special ratings',()=>{
 assert.equal(attackTable(0,0),1);assert.equal(attackTable(1,0),2);
 assert.equal(attackTable(349999,350000),0);assert.equal(attackTable(350000,349999),2);
 assert.equal(attackTable(7300000,0),8);assert.equal(attackTable(7300000,1),8);
 assert.equal(attackTable(6000000,7300000),0);assert.equal(attackTable('Z',0),2);
 assert.equal(attackTable(null,1000),null);
});
const doubleBarrel = 'baby-030-blue-double-barrel';
test('Blue Double Barrel previews and deals 10 life cards for either seat, even against Vegeta',()=>{
 for(const seat of [0,1]) {
  const g=table(true),p=g.players[seat],q=g.players[1-seat],c=copy(doubleBarrel);
  g.turn=g.combatActor=seat;
  q.personalities[0]=copy('saiyan-173-vegeta');
  p.zones.hand=[c];p.stages=0;
  assert.equal(view(g,seat).attackPreviews[c.uid],'If unblocked · 10 life cards');
  act(g,seat,{type:'attack',from:'hand',uid:c.uid});
  assert.equal(p.stages,0);
  for(const viewer of [0,1]) {
   const state=view(g,viewer);
   assert.equal(state.pendingAttack.damageEstimate.life,10);
   assert.equal(state.lastPlay.cue.detail,'10 life cards');
  }
  assert.equal(q.zones.deck.length,30);
  act(g,1-seat,reply(g,'take'));
  assert.equal(q.zones.deck.length,20);assert.equal(q.zones.discard.length,10);
  assert.equal(q.stages,5);assert.equal(g.lastDamage.life,10);
  assert.equal(q.personalities[0].lastCombatUse,undefined);
 }
});
test('Vegeta can choose Saiyan Energy Deflection once per turn, including after a reload',()=>{
 const g=table(true),q=g.players[1],mp=q.personalities[0];
 g.combatId=4;
 const respond=game=>reply(game,'card',{from:'mp',uid:mp.uid});
 const eligible=game=>view(game,1).players[1].availableCards.includes('mp:'+mp.uid);
 attack(g,doubleBarrel);
 assert.ok(eligible(g));
 const computer=computerActions(view(g,1),1)[0];
 assert.deepEqual(computer,respond(g));
 act(g,1,computer);
 assert.equal(q.zones.deck.length,28);assert.equal(g.lastDamage.life,2);
 assert.match(g.log.at(-1).text,/reduced Blue Double Barrel with Vegeta/);
 const restored=JSON.parse(JSON.stringify(g));
 restored.combatId++;
 attack(restored,doubleBarrel);
 assert.equal(eligible(restored),false);
 assert.equal(computerActions(view(restored,1),1)[0].choice,'take');
 assert.throws(()=>act(restored,1,respond(restored)),/already been used/);
 act(restored,1,reply(restored,'take'));
 assert.equal(restored.players[1].zones.deck.length,18);
 restored.turnNumber++;
 attack(restored,doubleBarrel);
 assert.ok(eligible(restored));
 act(restored,1,respond(restored));assert.equal(restored.lastDamage.life,2);
});
test('single-attack personality reductions require the right defense and never trigger an alternate attack',()=>{
 const cases=[
  ...['170-raditz','172-raditz','173-vegeta','176-nappa','243-saibaimen','244-saibaimen','245-saibaimen'].map(id=>[id,'energy',2]),
  ['087-bulma','energy',8],['160-goku','energy',8],['178-nappa','physical',2],
  ['082-tien','physical',1],['163-piccolo','physical',1],['0P2-piccolo-silver-variant','physical',1]
 ];
 for(const [id,type,expected] of cases){
  const g=table(),mp=copy('saiyan-'+id),energy=type==='energy',unit=energy?'life':'stages';
  g.players[1].personalities[0]=mp;
  attack(g,energy?doubleBarrel:'cell-054-saiyan-strike');
  assert.equal(view(g,1).pendingAttack.damageEstimate[unit],energy?10:5,id);
  assert.equal(defensePower(mp,'mp',{type:energy?'physical':'energy'}),null,id);
  assert.ok(view(g,1).players[1].availableCards.includes('mp:'+mp.uid),id);
  act(g,1,reply(g,'card',{from:'mp',uid:mp.uid}));
  assert.equal(g.pendingPower,undefined,id);assert.equal(g.pendingAttack,undefined,id);
  assert.equal(g.lastDamage[unit],expected,id);
  assert.equal(g.lastDamage.blocked,false,id);
 }
});
test('Vegeta’s chosen defense cannot increase a small attack or reduce a physical attack',()=>{
 const g=table(true),mp=g.players[1].personalities[0];
 const a={owner:0,from:'hand',cardId:doubleBarrel,type:'energy',damage:'1 life card'};
 assert.equal(attackDamage(g,a,defensePower(mp,'mp',a)).life,1);
 assert.equal(defensePower(mp,'mp',{...a,type:'physical'}),null);
});
test('the computer saves Vegeta’s defense against small or unreducible attacks',()=>{
 for (const id of ['saiyan-115-yamchas-energy-attack','trunks-130-krillins-heat-seeking-blast']) {
  const g=table(true),mp=g.players[1].personalities[0];
  attack(g,id);
  assert.equal(computerActions(view(g,1),1)[0].choice,'take');
  if(id.startsWith('trunks-130')) {
   assert.ok(!view(g,1).players[1].availableCards.includes('mp:'+mp.uid));
   assert.throws(()=>act(g,1,reply(g,'card',{from:'mp',uid:mp.uid})),/cannot respond/);
  }
  act(g,1,reply(g,'take'));
  attack(g,doubleBarrel);
  assert.equal(computerActions(view(g,1),1)[0].uid,mp.uid);
 }
});
test('all flat life-card energy attacks keep their printed base against an unused defense',()=>{
 const g=table(true);
 let checked=0;
 for(const c of catalog) {
  const from=c.type==='Main Personality'?'mp':'hand';
  const power=attackPower(c,from);
  if(power?.type!=='energy')continue;
  const panels=printedRules(c).split('DAMAGE:');
  const amount=panels.length===2 && panels[1].match(/^\s*(\d+) life cards?\./);
  if(!amount)continue;
  const damage=attackDamage(g,{...power,cardId:c.id,owner:0,from});
  assert.equal(damage.life,Number(amount[1]),c.id);
  assert.equal(damage.stages,0,c.id);
  checked++;
 }
 assert.ok(checked>500,'scan the catalog, including GT attacks');
});

test('only the controlling, enabled personality can reduce damage and a new level refreshes the power',()=>{
 const g=table(true),q=g.players[1],mp=q.personalities[0],ally=copy('saiyan-170-raditz');
 q.stages=1;ally.stages=3;q.zones.allies=[ally];
 const eligible=()=>view(g,1).players[1].availableCards;
 attack(g,doubleBarrel);
 assert.deepEqual(eligible(),['mp:'+mp.uid]);
 mp.blankTurn=g.turnNumber;assert.deepEqual(eligible(),[]);
 assert.throws(()=>act(g,1,reply(g,'card',{from:'mp',uid:mp.uid})),/disabled/);
 delete mp.blankTurn;
 act(g,1,reply(g,'card',{from:'mp',uid:mp.uid}));
 act(g,1,{type:'counter',counter:'level',delta:1});
 act(g,1,{type:'counter',counter:'level',delta:-1});
 attack(g,doubleBarrel);
 assert.deepEqual(eligible(),['mp:'+mp.uid]);
 (q.tablePowers ||= {}).allyControl={combat:g.combatId??g.turnNumber,uid:ally.uid};
 assert.deepEqual(eligible(),['allies:'+ally.uid]);
 assert.throws(()=>act(g,1,reply(g,'card',{from:'mp',uid:mp.uid})),/controlling Combat/);
 act(g,1,reply(g,'card',{from:'allies',uid:ally.uid}));
 assert.equal(g.lastDamage.life,2);
});

const strike='cell-054-saiyan-strike';
const incoming=(g,id)=>attackDamage(g,{...attackPower(lookup(id),'hand'),owner:0,from:'hand',cardId:id});
test('Chapuchai protects against exactly the next attack after a hit, with no preview side effects',()=>{
 for (const blocked of [true,false]) {
  const g=table(),mp=copy('world-games-122-chapuchai');
  g.players[1].personalities[0]=mp;g.combatActor=1;
  assert.equal(incoming(g,strike).stages,5);
  act(g,1,{type:'attack',from:'mp',uid:mp.uid});
  const block=copy('frieza-p9-red-blocking-hand');g.players[0].zones.hand=[block];
  act(g,0,blocked?reply(g,'card',{from:'hand',uid:block.uid}):reply(g,'take'));
  const expected=blocked?5:1;
  assert.equal(incoming(g,strike).stages,expected);
  attack(g,strike);
  assert.equal(view(g,1).pendingAttack.damageEstimate.stages,expected);
  act(g,1,reply(g,'take'));assert.equal(g.lastDamage.stages,expected);
  g.players[1].stages=5;
  assert.equal(incoming(g,strike).stages,5);
 }
});
test('Majin Buu’s temporary attack penalties follow the printed attack and expire with Combat',()=>{
 for (const [id,life] of [['baby-140-majin-buu-the-cherub',10],['baby-210-majin-buu-the-benevolent',8]]){
  const g=table(),mp=copy(id);
  g.players[1].personalities[0]=mp;g.combatActor=1;
  assert.equal(incoming(g,strike).stages,5);assert.equal(incoming(g,doubleBarrel).life,10);
  act(g,1,{type:'attack',from:'mp',uid:mp.uid});
  act(g,0,reply(g,'take'));
  assert.equal(incoming(g,strike).stages,3);assert.equal(incoming(g,doubleBarrel).life,life);
  act(g,0,{type:'passAttack'});act(g,1,{type:'passAttack'});
  assert.equal(incoming(g,strike).stages,5);assert.equal(incoming(g,doubleBarrel).life,10);
 }
});
test('Rage Shenron and Black Bracing Drill need their triggers, and three banished cards are one effect',()=>{
 const g=table(),p=g.players[1],mp=copy('shadow-dragon-141-rage-shenron-puppeteer');
 p.personalities[0]=mp;p.zones.drills=[copy('lost-episodes-004-black-bracing-drill')];
 assert.equal(incoming(g,doubleBarrel).life,10);assert.equal(incoming(g,strike).stages,5);
 g.combatActor=1;
 act(g,1,{type:'usePower',key:'card',from:'mp',uid:mp.uid,previousUse:0});
 assert.equal(g.players[0].zones.removed.length,3);
 assert.equal(incoming(g,strike).stages,2);
 assert.equal(incoming(g,doubleBarrel).life,3);
 act(g,0,{type:'passAttack'});act(g,1,{type:'passAttack'});
 assert.equal(incoming(g,doubleBarrel).life,10);
});
test('Super Saiyan Trunks Attack Drill prevents damage only with Trunks as MP',()=>{
 const g=table(),q=g.players[1];
 q.zones.drills=[copy('shadow-dragon-090-super-saiyan-trunks-attack-drill')];
 assert.equal(incoming(g,doubleBarrel).life,10);
 q.personalities[0]=copy('trunks-150-trunks-the-hero');
 assert.equal(incoming(g,doubleBarrel).life,8);
});

test('regular energy damage is moved automatically exactly once and undo restores both players',()=>{
 const g=table();attack(g,'frieza-005-red-energy-disk');
 const before=structuredClone(g.players),response=reply(g,'take');
 act(g,1,response);assert.equal(g.players[1].zones.deck.length,24);assert.equal(g.lastDamage.life,6);
 assert.deepEqual(view(g,0).lastDamage,view(g,1).lastDamage);
 assert.throws(()=>act(g,1,response));assert.equal(g.players[1].zones.deck.length,24);
 act(g,1,{type:'undo'});assert.deepEqual(g.players,before);assert.equal(g.lastDamage,undefined);
 assert.throws(()=>act(g,1,response));act(g,1,reply(g,'take'));assert.equal(g.players[1].zones.deck.length,24);
});
test('physical stages overflow to life cards and permanent prevention applies after overflow',()=>{
 const g=table();g.players[1].stages=1;
 g.players[1].zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 attack(g,'saiyan-007-red-reverse-punch');
 const preview=view(g,1).pendingAttack.damageEstimate;
 assert.equal(preview.stages,1);assert.equal(preview.life,1,'AT 1 +3, one stage, then prevent two life');
 act(g,1,reply(g,'take'));assert.equal(g.players[1].stages,0);assert.equal(g.players[1].zones.deck.length,29);
});
test('passive drill damage bonuses and energy reduction apply only from face-up active cards',()=>{
 const g=table();g.players[0].zones.drills.push(copy('frieza-073-red-implosion-drill'));
 g.players[1].zones.drills.push(copy('frieza-065-red-energy-defense-drill'));
 attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,0).pendingAttack.damageEstimate.life,7);
 act(g,1,reply(g,'take'));assert.equal(g.lastDamage.life,7);
 g.players[0].stages=10;
 g.players[0].zones.drills[0].faceDown=true;g.players[1].zones.drills[0].faceDown=true;
 attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,0).pendingAttack.damageEstimate.life,6);
});
test('focused generic defense still takes damage, while the correct typed block prevents it',()=>{
 const g=table();attack(g,'cell-games-012-namekian-flying-kick');
 const stages=g.players[1].stages;defend(g,'cell-078-smokescreen');
 assert.ok(g.players[1].stages<stages);
 attack(g,'cell-games-012-namekian-flying-kick');const before=structuredClone(g.players[1].zones.deck);
 defend(g,'frieza-p9-red-blocking-hand');assert.deepEqual(g.players[1].zones.deck,before);assert.equal(g.lastDamage.life,0);
});
test('wrong attack type, attacker replies and stale responses cannot change either player',()=>{
 const g=table();attack(g,'frieza-005-red-energy-disk');const c=copy('frieza-p9-red-blocking-hand');g.players[1].zones.hand.push(c);
 const before=structuredClone(g.players);
 assert.throws(()=>act(g,0,reply(g,'take')));
 assert.throws(()=>act(g,1,reply(g,'card',{from:'hand',uid:c.uid})));
 assert.throws(()=>act(g,1,{...reply(g,'take'),attackVersion:-1}));assert.deepEqual(g.players,before);
});
test('Dragon Balls do not absorb damage, and duplicates are banished',()=>{
 for(const duplicate of [false,true]){
  const g=table(),p=g.players[1],ball=copy('trunks-025-namek-dragon-ball-1');p.zones.deck.unshift(ball);
  if(duplicate)g.players[0].zones.dragonballs.push(copy(ball.id));
  attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
  assert.equal(p.zones.discard.length,6);assert.equal(g.lastDamage.life,6);
  assert.equal(p.zones.deck.length,duplicate?24:25);
  assert.equal(duplicate?p.zones.removed[0].id:p.zones.deck.at(-1).id,ball.id);
 }
});
test('Endurance waits for the owner, survives reload and exposes only the revealed card',()=>{
 const g=table(),p=g.players[1];p.tokui='Red';p.zones.deck.unshift(copy('cell-games-034-black-double-attack-drill'));
 attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
 assert.equal(g.pendingAttack.endurance.value,2);assert.equal(g.pendingAttack.resolution.remaining,5);
 const visible=JSON.stringify(view(g,0));assert.ok(visible.includes(g.pendingAttack.endurance.name));
 assert.ok(!visible.includes(p.zones.deck[0].uid));assert.ok(!visible.includes('secret-b'));
 assert.throws(()=>act(g,1,{type:'draw'}));assert.throws(()=>act(g,1,reply(g,'take')));
 const restored=JSON.parse(JSON.stringify(g)),choice=reply(restored,'endurance');act(restored,1,choice);
 assert.equal(restored.lastDamage.life,4);assert.equal(restored.lastDamage.prevented,2);
 assert.equal(restored.players[1].zones.removed.length,1);assert.equal(restored.pendingAttack,undefined);
 assert.throws(()=>act(restored,1,choice));
 act(g,1,reply(g,'skipEndurance'));assert.equal(g.lastDamage.life,6);assert.equal(p.zones.removed.length,0);
});
test('survival and Dragon Ball loops finish without an infinite draw, and damage can be undone',()=>{
 for(const ballOnly of [false,true]) {
  const g=table();g.players[1].zones.deck=[copy(ballOnly?'trunks-025-namek-dragon-ball-1':'saiyan-006-red-lunge-punch')];
  attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
  assert.equal(g.status,'finished');assert.equal(g.winner,0);assert.equal(view(g,1).canUndo,true);
  act(g,1,{type:'undo'});assert.equal(g.status,'playing');assert.equal(g.players[1].zones.deck.length,1);
 }
});
test('conditional board counts and X use current state rather than supplied damage values',()=>{
 const g=table(), p=g.players[0];p.tokui='Blue';p.zones.allies.push(copy('trunks-154-krillin'));
 attack(g,'android-057-blue-rush');assert.equal(view(g,1).pendingAttack.damageEstimate.stages,5);
 act(g,1,reply(g,'take'));
 assert.equal(g.phase,'Discard');g.phase='Combat'; // Blue Rush ended the previous Combat.
 attack(g,'cell-150-android-16-s-battle-charge');assert.equal(view(g,1).pendingAttack.damageEstimate.life,3,'AT 2 + one Ally, zero opposing stages');
 act(g,1,{...reply(g,'take'),life:0,stages:0});assert.equal(g.lastDamage.life,3);
});
test('variable damage waits for its cost choice and ignores client-supplied damage',()=>{
 const g=table();attack(g,'frieza-024-straining-blocking-move');const before=structuredClone(g.players);
 assert.ok(view(g,1).pendingAttack.damageEstimate.reason);
 assert.throws(()=>act(g,1,reply(g,'take')));assert.deepEqual(g.players,before);
 act(g,0,{type:'powerChoice',id:g.pendingPower.id,values:['3']});
 assert.equal(g.pendingAttack.x,3);assert.equal(view(g,1).pendingAttack.damageEstimate.life,3);
 defend(g,'cell-001-blue-sliding-dodge');assert.equal(g.lastDamage.life,0);
});

test('focused attacks bypass generic prevention, including constants, but allow typed reduction',()=>{
 const g=table();g.players[1].stages=1;g.players[1].zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 attack(g,'cell-games-012-namekian-flying-kick');
 assert.equal(view(g,1).pendingAttack.damageEstimate.life,3);
 assert.equal(defensePower(copy('baby-035-blue-hand-clasp'),'hand',g.pendingAttack).outcome,'effect');
 defend(g,'cell-games-027-saiyan-knee-block');assert.equal(g.lastDamage.life,0);assert.equal(g.lastDamage.stages,0);
});
test('life prevention does not consume the selectable partial defense before the owner chooses it',()=>{
 const g=table();g.players[1].stages=0;attack(g,'saiyan-007-red-reverse-punch');
 const c=copy('cell-games-027-saiyan-knee-block');g.players[1].zones.hand.push(c);
 assert.equal(view(g,1).pendingAttack.damageEstimate.life,5);
 act(g,1,reply(g,'card',{from:'hand',uid:c.uid}));assert.equal(g.lastDamage.life,1);
});
test('unpreventable damage bypasses passive reductions and Endurance without bypassing ordinary blocks',()=>{
 const g=table();g.players[1].stages=0;g.players[1].tokui='Red';
 g.players[1].zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 g.players[1].zones.deck.unshift(copy('cell-games-034-black-double-attack-drill'));
 attack(g,'babidi-120-saiyan-headshot');act(g,1,reply(g,'take'));
 assert.equal(g.lastDamage.life,5);assert.equal(g.lastDamage.prevented,0);assert.equal(g.pendingAttack,undefined);
 attack(g,'babidi-120-saiyan-headshot');defend(g,'frieza-p9-red-blocking-hand');assert.equal(g.lastDamage.life,0);
});
test('Uub banishes damage and still lets the defender choose eligible Endurance',()=>{
 const g=table(),p=g.players[1];
 g.players[0].personalities[0]={...g.players[0].personalities[0],id:'kid-buu-086-uub'};
 p.tokui='Red';p.zones.deck.unshift(copy('cell-games-034-black-double-attack-drill'));
 attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
 assert.equal(g.pendingAttack.endurance.zone,'removed');
 act(g,1,reply(g,'endurance'));
 assert.equal(g.lastDamage.life,4);assert.equal(p.zones.removed.length,4);assert.equal(p.zones.discard.length,0);
});

test('older pending attacks recover their current card rules after a saved game resumes',()=>{
 const g=table();g.players[1].stages=0;g.players[1].zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 attack(g,'babidi-120-saiyan-headshot');delete g.pendingAttack.cardId;
 const restored=JSON.parse(JSON.stringify(g));act(restored,1,reply(restored,'take'));
 assert.equal(restored.lastDamage.life,5);
});

test('negative damage modifiers apply before Vegeta’s cap, while prevention applies afterward',()=>{
 const g=table(true),p=g.players[1];p.zones.drills.push(copy('frieza-065-red-energy-defense-drill'));
 attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,1).pendingAttack.damageEstimate.life,5);
 p.zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 assert.equal(view(g,1).pendingAttack.damageEstimate.life,3);
 act(g,1,reply(g,'card',{from:'mp',uid:p.personalities[0].uid}));assert.equal(g.lastDamage.life,0);
});


test('Master Roshi Sensei modifies outgoing and incoming damage automatically',()=>{
 const g=table();g.players[0].sensei=copy('majin-buu-153-master-roshi-sensei');
 attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,1).pendingAttack.damageEstimate.life,7);
 g.players[1].sensei=copy('majin-buu-153-master-roshi-sensei');assert.equal(view(g,1).pendingAttack.damageEstimate.life,6);
 g.players[0].sensei.faceDown=true;assert.equal(view(g,1).pendingAttack.damageEstimate.life,5);
 act(g,1,reply(g,'take'));assert.equal(g.lastDamage.life,5);
});
test('constant mixed prevention applies each stage and life amount without offering an activation',()=>{
 const g=table(),p=g.players[1];p.personalities[0]={...p.personalities[0],id:'fusion-103-hercule-goku'};
 attack(g,'frieza-005-red-energy-disk');
 const a={...g.pendingAttack,type:'physical',damage:'4 stages +2 life cards'};
 const d=attackDamage(g,a);assert.equal(d.stages,2);assert.equal(d.life,1);
 assert.equal(defensePower(p.personalities[0],'mp',a),null);
});
test('opponent-turn constants and typed life prevention cover Buu and Bulma wording',()=>{
 for(const id of ['majin-buu-197-majin-buu','kid-buu-045-bulma-the-wife']) {
  const g=table(),p=g.players[1];p.personalities[0]={...p.personalities[0],id};
  attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,1).pendingAttack.damageEstimate.life,4);
  assert.equal(defensePower(p.personalities[0],'mp',g.pendingAttack),null);
 }
});
test('conditional Blue Deviation and per-Dragon-Ball Trunks prevention use public state',()=>{
 const g=table(),p=g.players[1];p.zones.drills.push(copy('kid-buu-040-blue-deviation-drill'));
 attack(g,'frieza-005-red-energy-disk');const a={...g.pendingAttack,type:'physical',damage:'5 stages'};
 assert.equal(attackDamage(g,a).stages,3);
 g.players[0].tokui='Saiyan';assert.equal(attackDamage(g,a).stages,1);
 p.zones.drills=[];p.personalities[0]={...p.personalities[0],id:'baby-243-trunks-the-brilliant'};
 p.zones.dragonballs=[copy('trunks-025-namek-dragon-ball-1'),copy('trunks-003-namek-dragon-ball-2')];
 const d=attackDamage(g,{...a,damage:'6 stages +6 life cards'});assert.equal(d.stages,2);assert.equal(d.life,2);
});
test('Froug stage modifiers use the same pre-prevention ordering as other modifiers',()=>{
 const g=table(),p=g.players[1];p.personalities[0]={...p.personalities[0],id:'world-games-129-froug-the-huge'};
 attack(g,'frieza-005-red-energy-disk');const a={...g.pendingAttack,type:'physical',damage:'4 stages',focused:true};
 assert.equal(attackDamage(g,a).stages,1);
});
test('Majin Vegeta adjusts the physical AT base without changing an energy AT attack',()=>{
 const g=table();for(const p of g.players)p.stages=0;
 g.players[0].personalities[0]={...g.players[0].personalities[0],id:'majin-buu-193-majin-vegeta'};
 attack(g,'saiyan-007-red-reverse-punch');const a={...g.pendingAttack,damage:'AT stages'};
 assert.equal(attackDamage(g,a).life,3);
 g.players[1].personalities[0]={...g.players[1].personalities[0],id:'majin-buu-193-majin-vegeta'};
 assert.equal(attackDamage(g,a).life,1);
 assert.equal(attackDamage(g,{...a,type:'energy'}).life,1);
});
test('prevention requiring an untracked choice remains explicit and is ignored by focused attacks',()=>{
 const g=table();g.players[1].zones.drills.push(copy('frieza-063-yajirobes-gifting-drill'));
 attack(g,'frieza-005-red-energy-disk');assert.ok(view(g,1).pendingAttack.damageEstimate.reason);
 assert.equal(attackDamage(g,{...g.pendingAttack,focused:true}).life,6);
 defend(g,'cell-001-blue-sliding-dodge');assert.equal(g.lastDamage.life,0);
});


test('Endurance recognizes GT values, Z keyword clauses and variable X, not grants to other cards',()=>{
 const p=table().players[1];p.tokui='Red';p.anger=3;
 assert.equal(enduranceValue({id:'custom-e',endurance:2},p),2);
 assert.equal(enduranceValue({id:'custom-e',rules:'Limit 1 per deck. Endurance: 2. Physical attack.'},p),2);
 assert.equal(enduranceValue({id:'custom-e',rules:'Endurance X. X is your anger.'},p),3);
 assert.equal(enduranceValue({id:'custom-e',rules:'Your cards gain Endurance 1.'},p),0);
 p.tokui='';assert.equal(enduranceValue({id:'custom-e',endurance:2},p),0);
 p.tokui='Red';p.mastery=null;assert.equal(enduranceValue({id:'custom-e',endurance:2},p),0);
});
test('Super Android 17 uses Endurance against energy damage without banishing the card',()=>{
 const g=table(),p=g.players[1],super17=catalog.find(c=>c.set==='Super 17 Saga'&&Number(c.number)===95);
 assert.ok(super17);p.personalities[0]={...p.personalities[0],...super17,uid:'s17',maxStages:10};p.tokui='Red';
 p.zones.deck.unshift(copy('cell-games-034-black-double-attack-drill'));
 attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
 assert.equal(g.pendingAttack.endurance.retain,true);
 act(g,1,reply(g,'endurance'));assert.equal(g.lastDamage.prevented,2);
 assert.equal(p.zones.removed.length,0);assert.equal(p.zones.discard.length,4);
});

test('previews match declared damage and remain private to the attacking seat', () => {
 for (const seat of [0,1]) {
  const g=table(true), p=g.players[seat], other=g.players[1-seat];
  g.turn=g.combatActor=seat;
  const punch=copy('saiyan-007-red-reverse-punch');
  p.zones.hand=[punch];
  other.stages=1;
  const before=structuredClone(g);
  const previews=view(g,seat).attackPreviews;
  assert.match(previews[punch.uid], /^If unblocked · 1 stage \+ \d+ life cards?$/);
  assert.deepEqual(view(g,1-seat).attackPreviews,{});
  assert.deepEqual(g,before);
  act(g,seat,{type:'attack',from:'hand',uid:punch.uid});
  assert.equal('If unblocked · '+view(g,seat).lastPlay.cue.detail,previews[punch.uid]);
  assert.deepEqual(view(g,seat).attackPreviews,{});
 }
});

test('energy preview excludes optional defenses and ignores hidden card identities', () => {
 const g=table(true), p=g.players[0], q=g.players[1];
 g.combatActor=0;
 const disk=copy('frieza-005-red-energy-disk');
 p.zones.hand=[disk];
 const preview=()=>view(g,0).attackPreviews[disk.uid];
 assert.equal(preview(),'If unblocked · 6 life cards');
 q.zones.hand=[copy('frieza-p9-red-blocking-hand')];
 q.zones.deck.reverse();
 assert.equal(preview(),'If unblocked · 6 life cards');
});

test('both seats see only the committed pile arrivals, including banishment and undo',()=>{
 const g=table(true), p=g.players[1], top=p.zones.deck.slice(0,6), secret=p.zones.deck[6];
 attack(g,'frieza-005-red-energy-disk');act(g,1,reply(g,'take'));
 const event=view(g,0).lastPileMoves;
 assert.deepEqual(event,view(g,1).lastPileMoves);
 assert.deepEqual(event.moves.filter(m=>m.owner===1),top.map(c=>({owner:1,uid:c.uid,from:'deck',to:'discard'})));
 assert.ok(!JSON.stringify(event).includes(secret.uid));
 const uid=top[0].uid;
 act(g,1,{type:'move',uid,from:'discard',to:'removed'});
 assert.deepEqual(view(g,0).lastPileMoves.moves,[{owner:1,uid,from:'discard',to:'removed'}]);
 act(g,1,{type:'undo'});assert.equal(view(g,0).lastPileMoves,null);
 assert.ok(g.players[1].zones.discard.some(c=>c.uid===uid));
});

const finalPunch = 'saiyan-006-red-lunge-punch';
const berserk = 'babidi-053-gokus-berserk';
function combatTable() {
  const g = table();
  for (const p of g.players) {
    p.mastery = null;
    p.zones.hand = [copy(finalPunch),copy('frieza-p9-red-blocking-hand')];
  }
  g.phase = 'Declare';
  act(g,0,{type:'phase',combat:true});
  return g;
}
const handAttack = (g, seat=0, type='finalPhysicalAttack') =>
  ({type, uid:g.players[seat].zones.hand[0]?.uid, expectedVersion:g.version});

test('Final Physical Attack needs a fresh declaration, a hand card and a legal physical Attack Phase', () => {
  const g = combatTable(), p = g.players[0], before = structuredClone(g);
  assert.equal(view(g,1).handAttackOption,null);
  assert.equal(view(g,0).handAttackOption.final,true);
  assert.ok(view(g,0).players[0].availableCards.includes('hand:'+p.zones.hand[0].uid));
  assert.throws(()=>act(g,1,handAttack(g,1)),/unavailable/);
  assert.throws(()=>act(g,0,handAttack(g,0,'berserkAttack')),/unavailable/);
  assert.throws(()=>act(g,0,{...handAttack(g),uid:g.players[1].zones.hand[0].uid}),/hand/);
  assert.throws(()=>act(g,0,{...handAttack(g),expectedVersion:0}),/changed/);
  assert.deepEqual(g,before);
  p.cardEffects = {uses:{},modifiers:[],forbiddenAttack:'physical',forbiddenSequence:g.combatSequence};
  assert.equal(view(g,0).handAttackOption,null);
  assert.throws(()=>act(g,0,handAttack(g)),/prevents physical/);
  p.cardEffects.forbiddenAttack = 'energy';
  assert.ok(view(g,0).handAttackOption);
  g.phase = 'Planning';
  assert.equal(view(g,0).handAttackOption,null);
  assert.throws(()=>act(g,0,handAttack(g)));
  g.phase='Combat';
  p.zones.hand=[];
  assert.equal(view(g,0).handAttackOption,null);
  assert.throws(()=>act(g,0,handAttack(g)));
});

test('the discard pays only the cost, normal AT modifiers apply, and undo restores the choice', () => {
  const g = combatTable(), p = g.players[0], cost = p.zones.hand[0] = copy(berserk);
  p.cardEffects={uses:{},modifiers:[{combat:g.combatId,attackType:'physical',unit:'stages',amount:2,sourceName:'Bonus'}]};
  const preview = view(g,0).handAttackOption;
  assert.equal(preview.stages,3);
  const request = handAttack(g);
  act(g,0,request);
  assert.equal(p.zones.discard.at(-1).uid,cost.uid);
  assert.equal(p.cardEffects.berserkCombat,undefined);
  assert.equal(g.lastPileMoves.moves[0].uid,cost.uid);
  assert.notEqual(g.pendingAttack.uid,cost.uid);
  assert.equal(g.pendingAttack.performerUid,p.personalities[0].uid);
  assert.equal(view(g,1).pendingAttack.damageEstimate.stages,preview.stages);
  assert.equal(g.pendingPower,undefined);
  assert.equal(view(g,0).handAttackOption,null);
  assert.throws(()=>act(g,1,handAttack(g,1)));
  act(g,0,{type:'undo'});
  assert.equal(g.players[0].zones.hand[0].uid,cost.uid);
  assert.deepEqual(view(g,0).handAttackOption,preview);
  assert.throws(()=>act(g,0,request));
  act(g,0,handAttack(g));
  act(g,1,reply(g,'take'));
  assert.equal(g.players[1].stages,2);
  assert.equal(g.combatActor,1);
  assert.equal(g.combatPasses,0);
});

test('a blocked Final Physical Attack still locks active defenses and passes until Combat ends', () => {
  let g = combatTable();
  act(g,0,handAttack(g));
  defend(g,'frieza-p9-red-blocking-hand');
  assert.ok(g.lastDamage.blocked);
  assert.equal(g.players[1].stages,7, 'Red Blocking Hand still grants two stages');
  g=JSON.parse(JSON.stringify(g));
  assert.equal(view(g,1).players[0].finalPhysicalUsed,true);
  assert.throws(()=>act(g,0,{type:'phase'}),/passes/);
  const c = g.players[0].zones.hand[0];
  for (let i=0; i<2; i++) {
    const hit = copy(finalPunch);
    g.players[1].zones.hand.push(hit);
    act(g,1,{type:'attack',from:'hand',uid:hit.uid});
    assert.equal(g.combatPasses,0);
    assert.deepEqual(view(g,0).players[0].availableCards,[]);
    assert.equal(view(g,0).players[0].masteryPower,null);
    assert.throws(()=>act(g,0,reply(g,'card',{from:'hand',uid:c.uid})),/cannot actively defend/);
    assert.throws(()=>act(g,0,reply(g,'manual')),/cannot actively defend/);
    assert.throws(()=>act(g,0,{type:'usePower',from:'mp'}),/cannot actively defend/);
    act(g,0,reply(g,'take'));
    assert.equal(g.combatActor,1);
    assert.equal(g.combatPasses,1);
    assert.equal(view(g,0).handAttackOption,null);
  }
  act(g,1,{type:'passAttack'});
  assert.equal(g.phase,'Discard');
  assert.equal(view(g,0).players[0].finalPhysicalUsed,false);
  g.phase='Declare';
  act(g,0,{type:'phase',combat:true});
  assert.ok(view(g,0).handAttackOption?.final);
});

test('either player can make a final attack, two forced passes end Combat only after the second attack', () => {
  const g = combatTable();
  act(g,0,handAttack(g));
  act(g,1,reply(g,'take'));
  assert.equal(view(g,1).handAttackOption.final,true);
  act(g,1,handAttack(g,1));
  assert.equal(g.phase,'Combat');
  assert.equal(g.players.every(p=>p.finalPhysicalUsed),true);
  act(g,0,reply(g,'take'));
  assert.equal(g.phase,'Discard');
  assert.equal(g.combatPasses,2);
  assert.ok(!g.players.some(p=>p.finalPhysicalUsed));
});

test('a player committed to passing can still use Endurance before passing automatically', () => {
  const g = combatTable();
  act(g,0,handAttack(g));
  act(g,1,reply(g,'take'));
  const disk = copy('frieza-005-red-energy-disk');
  g.players[1].zones.hand.push(disk);
  g.players[0].tokui='Red';
  g.players[0].mastery=copy('trunks-144-red-style-mastery');
  g.players[0].zones.deck[0]=copy('cell-games-034-black-double-attack-drill');
  act(g,1,{type:'attack',from:'hand',uid:disk.uid});
  act(g,0,reply(g,'take'));
  assert.ok(g.pendingAttack.endurance);
  assert.equal(g.combatPasses,0);
  act(g,0,reply(g,'endurance'));
  assert.equal(g.lastDamage.prevented,2);
  assert.equal(g.lastDamage.life,4);
  assert.equal(g.combatPasses,1);
  assert.equal(g.combatActor,1);
});

test('discarding a Dragon Ball for the attack follows duplicate and hidden deck rules', () => {
  for (const duplicate of [false,true]) {
    const g = combatTable(),p=g.players[0],ball=copy('trunks-025-namek-dragon-ball-1'),uid=ball.uid;
    if (duplicate) g.players[1].zones.dragonballs.push(copy(ball.id));
    p.zones.hand[0]=ball;
    act(g,0,handAttack(g));
    assert.equal(p.zones.discard.length,0);
    assert.equal(p.zones.dragonballs.length,0);
    if (duplicate) assert.equal(p.zones.removed.at(-1).uid,uid);
    else {
      assert.equal(p.zones.deck.at(-1).id,ball.id);
      assert.notEqual(p.zones.deck.at(-1).uid,uid);
      assert.ok(!JSON.stringify(view(g,1)).includes(uid));
    }
  }
});

test('playing Goku’s Berserk grants repeatable non-final attacks even when blocked, for one Combat', () => {
  const g = combatTable();
  attack(g,berserk);
  defend(g,'frieza-p9-red-blocking-hand');
  for (let i=0; i<2; i++) {
    act(g,1,{type:'passAttack'});
    assert.equal(view(g,0).handAttackOption.final,false);
    assert.throws(()=>act(g,0,handAttack(g)),/unavailable/);
    act(g,0,handAttack(g,0,'berserkAttack'));
    assert.equal(g.pendingAttack.damage,'AT stages');
    act(g,1,reply(g,'take'));
    assert.equal(view(g,0).players[0].finalPhysicalUsed,false);
    assert.equal(g.combatActor,1);
  }
  act(g,1,{type:'passAttack'});
  act(g,0,{type:'passAttack'});
  assert.equal(g.phase,'Discard');
  g.players[0].zones.hand.push(copy(finalPunch));
  g.phase='Declare';
  act(g,0,{type:'phase',combat:true});
  assert.ok(view(g,0).handAttackOption.final);
});

const punch = 'cell-006-saiyan-right-cross';
const focused = 'cell-games-009-gohans-strike';
const shield = 'saiyan-030-fall-7-times-get-up-8-times';
const drill = 'cell-games-039-black-shifting-drill';
function play(g, seat, action, id) {
  const c = copy(id);
  g.players[seat].zones.hand.push(c);
  act(g, seat, {...action, uid:c.uid, from:'hand'});
}
const take = (g, seat) => act(g, seat, {type:'respond', choice:'take', attackVersion:g.pendingAttack.version});
test('after a Final Physical Attack the defender still chooses one matching shield, even after reload', () => {
  let g = combatTable();
  const setup = copy(shield), physical = copy(drill), energy = copy('cell-games-032-black-anticipation-drill');
  g.players[0].zones.noncombat.push(setup);
  g.players[0].zones.drills.push(physical, energy);
  act(g,0,handAttack(g));
  take(g,1);
  play(g, 1, {type:'attack'}, punch);
  take(g, 0);
  g = JSON.parse(JSON.stringify(g));
  const choice = view(g, 0).pendingPower;
  assert.deepEqual(new Set(choice.options.map(o => o.value)), new Set([setup.uid, physical.uid]));
  const select = (seat, uid) => act(g, seat, {type:'powerChoice', id:choice.id, values:[uid]});
  assert.throws(() => select(1, setup.uid));
  assert.throws(() => select(0, energy.uid));
  select(0, setup.uid);
  assert.ok(g.players[0].zones.removed.some(c => c.uid === setup.uid));
  assert.equal(g.lastDamage.blocked, true);
  for (const blocked of [true, false]) {
    assert.equal(g.combatActor, 1);
    play(g, 1, {type:'attack'}, punch);
    take(g, 0);
    assert.equal(g.lastDamage.blocked, blocked, 'the remaining Drill fires just once');
  }
  act(g, 1, {type:'passAttack'});
  assert.equal(g.phase, 'Discard');
  assert.equal(g.players[0].cardEffects.shieldUses, undefined);
});

test('focused and unpreventable attacks spend all matching shields and still deal damage', () => {
  for (const id of [focused, 'babidi-120-saiyan-headshot']) {
    const g = combatTable(), p = g.players[1], setup = copy(shield);
    p.zones.noncombat.push(setup);
    p.zones.drills.push(copy(drill));
    play(g, 0, {type:'attack'}, id);
    take(g, 1);
    assert.ok(g.lastDamage.stages + g.lastDamage.life > 0);
    assert.ok(p.zones.removed.includes(setup));
    act(g, 1, {type:'passAttack'});
    play(g, 0, {type:'attack'}, punch);
    take(g, 1);
    assert.equal(g.lastDamage.blocked, false, 'the Drill was spent too');
  }
});

test('an earlier floating stop survives a Final Physical Attack and resolves before shields', () => {
  for (const [id, typed] of [['frieza-030-time-is-a-warriors-tool', false], ['saiyan-028-vegetas-physical-stance', true]]) {
    const g = combatTable(), p = g.players[1], setup = copy(shield);
    p.zones.noncombat.push(setup);
    play(g, 0, {type:'attack'}, punch);
    play(g, 1, {type:'respond', choice:'card', attackVersion:g.pendingAttack.version}, id);
    act(g,1,handAttack(g,1));
    take(g,0);
    play(g, 0, {type:'attack'}, punch);
    take(g, 1);
    assert.equal(g.lastDamage.blocked, true);
    assert.ok(p.zones.noncombat.includes(setup), 'the shield was not spent');
    play(g, 0, {type:'attack'}, focused);
    take(g, 1);
    assert.equal(g.lastDamage.blocked, typed, 'only the physical-only stop covers Focused');
    assert.equal(p.zones.noncombat.includes(setup), typed);
    act(g, 0, {type:'passAttack'});
    assert.equal(p.cardEffects.floatingStops, undefined);
  }
});

test('a controlling Ally performs the final attack at its own power rating', () => {
  const g = combatTable(), p = g.players[0];
  const ally = {uid:crypto.randomUUID(),id:'test-ally',name:'Ally',powerLevels:[0,7300000],stages:1};
  p.stages=0;
  p.tablePowers={allyControl:{uid:ally.uid,combat:g.combatId}};
  p.zones.allies.push(ally);
  const preview=view(g,0).handAttackOption;
  assert.ok(preview.stages>1);
  act(g,0,handAttack(g));
  assert.equal(g.pendingAttack.performerUid,ally.uid);
  act(g,1,reply(g,'take'));
  assert.equal(g.lastDamage.stages,preview.stages);
  assert.equal(g.lastDamage.life,preview.life);
});

test('manual damage still spends a bypassed shield and advances past the locked seat', () => {
  const g = combatTable(), setup = copy(shield);
  act(g,0,handAttack(g));
  take(g,1);
  g.players[0].zones.noncombat.push(setup);
  play(g,1,{type:'attack'},focused);
  g.pendingAttack.damage='X stages';
  assert.ok(view(g,0).pendingAttack.damageEstimate.reason);
  act(g,0,reply(g,'manual'));
  assert.ok(g.players[0].zones.removed.includes(setup));
  assert.equal(g.combatActor,1);
  assert.equal(g.combatPasses,1);
});

test('Every positive or variable printed Endurance card offers a usable choice after reload',()=>{
 const seed=table(),defender=seed.players[1];
 seed.format='expanded';
 defender.anger=3;
 defender.personalities[0].pur=4;
 defender.tokui='Red';
 defender.zones.dragonballs=[copy('saiyan-015-earth-dragon-ball-1'),copy('cell-039-dende-dragon-ball-1')];
 // Use a small, deterministic deck and re-use the same attack declaration.
 defender.zones.deck=defender.zones.deck.slice(0,6).map(({id,uid})=>({id,uid}));
 seed.players[0].zones.deck=seed.players[0].zones.deck.slice(0,6).map(({id,uid})=>({id,uid}));
 seed.players[0].tokui='';
 attack(seed,'android-070-orange-stare-down');
 delete seed.undo;
 let count=0;
 for(const card of catalog){
  const raw=card.endurance||printedRules(card).match(/(?:^|[.\n)]\s*)Endurance\s*:?\s*([\d,]+|X)\b/i)?.[1];
  if(raw!=='X'&&!(Number(String(raw).replaceAll(',',''))>0))continue;
  const g=structuredClone(seed);
  g.players[1].zones.deck.unshift({id:card.id,uid:'revealed'});
  act(g,1,reply(g,'take'));
  assert.ok(g.pendingAttack?.endurance?.value>0,card.id);
  const [answer]=computerActions(view(g,1),1);
  assert.equal(answer?.choice,'endurance',card.id);
  const saved=JSON.stringify(g);
  for(const choice of ['endurance','skipEndurance']){
   const restored=JSON.parse(saved);
   act(restored,1,{...answer,choice});
   assert.equal(restored.pendingAttack,undefined,card.id);
   const prevented=choice==='endurance'?Math.min(g.pendingAttack.endurance.value,3):0;
   assert.equal(restored.lastDamage.prevented,prevented,card.id);
   assert.equal(restored.lastDamage.life,4-prevented,card.id);
   assert.ok(restored.players[1].zones[prevented?'removed':'discard'].some(c=>c.uid==='revealed'),card.id);
  }
  count++;
 }
 assert.ok(count>750);
});
test('Endurance values track Broly, Piccolo and live PUR, including bonuses and disabled grants',()=>{
 const g=table(),p=g.players[1];p.tokui='Red';
 const broly=copy('movie-8-broly-the-legendary-super-saiyan-011-saiyan-broly-smash');
 const blast=copy('cosmic-anthology-ca23-piccolos-power-blast');
 const wish=copy('shadow-dragon-gki2-your-wish-has-been-granted');
 const value=card=>enduranceValue(card,p,g,1);
 assert.equal(value(broly),3);assert.equal(value(blast),0);
 p.personalities[0]=copy('movie-8-broly-the-legendary-super-saiyan-001-broly');
 assert.equal(value(broly),6);
 p.personalities[0]=copy('saiyan-161-piccolo');
 p.personalities[0].pur=4;
 assert.equal(value(blast),3);assert.equal(value(wish),4);
 p.mastery=copy('shadow-dragon-177-blue-amplified-mastery');
 assert.equal(value(wish),7);
 const drill=copy('cell-games-112-vegetas-anger-drill'),setup=copy('frieza-013-empowerment');
 p.zones.drills=[drill];
 assert.equal(value(setup),1);
 drill.faceDown=true;
 assert.equal(value(setup),0);
 p.zones.drills=[copy('fusion-018-red-striking-drill')];
 assert.equal(value(setup),0);
 assert.equal(value(blast),4);
 assert.equal(value(copy('baby-007-red-ducking-coverage')),1);
});
test('Android 17 delays Endurance only for the first two life cards and later choices advance',()=>{
 const g=table(),[p,q]=g.players;
 q.tokui='Red';
 p.personalities[0]=copy('super-17-001-android-17');
 q.zones.deck.unshift(...Array.from({length:5},()=>copy('cell-games-034-black-double-attack-drill')));
 act(g,0,{type:'attack',from:'mp',uid:p.personalities[0].uid});
 assert.ok(!g.pendingPower);
 act(g,1,reply(g,'take'));
 assert.equal(g.pendingAttack.resolution.dealt,3);
 const first=reply(g,'skipEndurance');act(g,1,first);
 assert.equal(g.pendingAttack.resolution.dealt,4);
 assert.throws(()=>act(g,1,first),/no longer/);
 act(g,1,reply(g,'endurance'));
 act(g,1,reply(g,'endurance'));
 assert.equal(g.lastDamage.life,5);
 assert.equal(g.lastDamage.prevented,3);
});
test('Tien’s Surprise Technique has a usable reveal effect at Endurance 0 only for Tien',()=>{
 const g=table(),[p,q]=g.players;
 q.tokui='Red';q.personalities[0]=copy('saiyan-082-tien');
 const technique=copy('fusion-024-tien-s-surprise-technique');
 q.zones.deck.unshift(technique);
 attack(g,'android-070-orange-stare-down');
 act(g,1,reply(g,'take'));
 assert.ok(g.pendingAttack.endurance.tien);
 assert.equal(g.pendingAttack.endurance.value,0);
 act(g,1,reply(g,'endurance'));
 assert.equal(p.zones.deck.length,28);
 assert.ok(q.zones.hand.some(c=>c.id===technique.id));
 assert.equal(g.lastDamage.life,4);
});
test('Saiyan Aegis allows a later Endurance choice to keep its card for this Combat only',()=>{
 const g=table(),q=g.players[1];q.tokui='Red';g.combatId=1;
 attack(g,'android-070-orange-stare-down');
 defend(g,'shadow-dragon-156-saiyan-aegis');
 assert.ok(!g.pendingAttack&&!g.pendingPower);
 for(const combat of [1,2]){
  g.combatId=combat;g.combatActor=0;g.players[0].stages=6;
  const c=copy('kid-buu-065-orange-vegeta-s-assault');
  q.zones.deck.unshift(c);
  attack(g,'android-070-orange-stare-down');act(g,1,reply(g,'take'));
  assert.equal(g.pendingAttack.endurance.retain,combat===1);
  act(g,1,reply(g,'endurance'));
  assert.ok(q.zones[combat===1?'discard':'removed'].some(x=>x.uid===c.uid));
 }
});

for (const mandatory of [true,false]) {
 const id=mandatory?'trunks-070-orange-resistance':'world-games-081-orange-close-call';
 test(lookup(id).name+' can only attack after blocking and allows Endurance on the return hit',()=>{
  for(const pass of [true,false]){
   const g=table(),[p,q]=g.players;
   Object.assign(g,{format:'expanded',combatActor:0,combatSequence:0,combatId:1,turn:0});
   q.tokui='Orange';p.tokui='Black';
   const block=copy(id),other=copy('saiyan-006-red-lunge-punch');
   q.zones.hand=[block,other];
   p.zones.deck.unshift(copy('kid-buu-065-orange-vegeta-s-assault'));
   attack(g,mandatory?'frieza-005-red-energy-disk':'saiyan-006-red-lunge-punch');
   act(g,1,reply(g,'card',{from:'hand',uid:block.uid}));
   assert.ok(!g.pendingPower&&!g.pendingAttack);
   assert.equal(g.combatActor,1);
   const legal=view(g,1).players[1].availableCards;
   assert.ok(legal.includes('combat:'+block.uid));
   assert.equal(legal.includes('hand:'+other.uid),!mandatory);
   if(mandatory)assert.throws(()=>act(g,1,{type:'attack',from:'hand',uid:other.uid}),/Resistance or pass/);
   if(pass)act(g,1,{type:'passAttack'});
   else {
    p.stages=0;
    act(g,1,{type:'attack',from:'combat',uid:block.uid});
    assert.equal(g.pendingAttack.cardId,id);
    if(mandatory)assert.equal(q.stages,3);
    act(g,0,reply(g,'take'));
    assert.ok(g.pendingAttack?.endurance);
    act(g,0,reply(g,'endurance'));
    assert.equal(g.lastDamage.life,1);
   }
   assert.ok(!g.pendingPower&&!g.pendingAttack);
   assert.ok(q.zones.discard.some(c=>c.uid===block.uid));
   assert.ok(!q.zones.combat.some(c=>c.uid===block.uid));
   assert.ok(!q.cardEffects.blockAttack);
  }
 });
}
test('Orange Close Call has no follow-up against a non-Black Tokui-Waza',()=>{
 const g=table();
 g.players[0].tokui='Red';g.players[1].tokui='Orange';
 attack(g,'saiyan-006-red-lunge-punch');
 const c=defend(g,'world-games-081-orange-close-call');
 assert.ok(g.players[1].zones.discard.some(x=>x.uid===c.uid));
 assert.ok(!g.pendingPower);
});
test('Blue Weaving grants Endurance only against physical damage, unlike Ki-Charged Palm Block',()=>{
 for (const [block,physical,energy] of [['fusion-048-blue-weaving',3,0],['collectors-club-cc9-ki-charged-palm-block',2,2]]) {
  const g=table(),q=g.players[1];q.tokui='Blue';g.combatId=1;
  attack(g,'saiyan-006-red-lunge-punch');
  defend(g,block);
  assert.ok(!g.pendingAttack&&!g.pendingPower);
  for(const [id,value] of [['android-070-orange-stare-down',energy],['saiyan-006-red-lunge-punch',physical]]){
   g.combatActor=0;q.stages=0;g.players[0].stages=6;
   attack(g,id);act(g,1,reply(g,'take'));
   assert.equal(g.pendingAttack?.endurance?.value||0,value,block+' against '+id);
   while(g.pendingAttack?.endurance)act(g,1,reply(g,'endurance'));
   assert.ok(!g.pendingAttack&&!g.pendingPower);
  }
 }
});
test('Orange Right Punch only suppresses Endurance when Namek Dragon Ball 5 or 6 is on the table',()=>{
 for (const ball of [null,'trunks-136-namek-dragon-ball-5','trunks-113-namek-dragon-ball-6']) {
  const g=table(),q=g.players[1];q.tokui='Red';q.stages=0;
  if(ball)g.players[0].zones.dragonballs=[copy(ball)];
  q.zones.deck.unshift(copy('kid-buu-065-orange-vegeta-s-assault'));
  attack(g,'babidi-020-orange-right-punch');act(g,1,reply(g,'take'));
  assert.equal(!!g.pendingAttack?.endurance,!ball);
  if(!ball)act(g,1,reply(g,'endurance'));
  assert.ok(!g.pendingPower&&!g.pendingAttack);
 }
});
test('Baby Vegeta limits Endurance to two uses only after paying the discard',()=>{
 for (const pay of [true,false]) {
  const g=table(),[p,q]=g.players;q.tokui='Red';q.stages=0;
  p.personalities[0]=copy('baby-259-baby-vegeta');
  p.zones.hand=[copy('saiyan-006-red-lunge-punch')];
  q.zones.deck=Array.from({length:30},()=>copy('cell-games-034-black-double-attack-drill'));
  act(g,0,{type:'attack',from:'mp',uid:p.personalities[0].uid});
  const choose=value=>act(g,0,{type:'powerChoice',id:g.pendingPower.id,values:[value]});
  choose(pay?'yes':'no');
  if(pay&&g.pendingPower)choose(view(g,0).pendingPower.options[0].value);
  assert.equal(p.zones.hand.length,pay?0:1);
  act(g,1,reply(g,'take'));
  let uses=0;
  while(g.pendingAttack?.endurance){act(g,1,reply(g,'endurance'));uses++;}
  assert.ok(!g.pendingPower&&!g.pendingAttack);
  assert.ok(pay?uses===2:uses>2,'Endurance choices: '+uses);
 }
});
