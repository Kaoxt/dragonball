import {finishFirstPlayer} from './arena-setup-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {attackPower,defensePower} from '../public/card-play.js';
import {attackTable,attackDamage,enduranceValue} from '../public/attack-damage.js';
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
test('Saiyan Vegeta L1 reduces an energy attack automatically without consuming a defense choice',()=>{
 const g=table(true),p=g.players[1],mp=p.personalities[0];
 attack(g,'frieza-005-red-energy-disk');
 assert.equal(defensePower(mp,'mp',g.pendingAttack),null);
 assert.equal(view(g,1).pendingAttack.damageEstimate.life,2);
 assert.equal(p.zones.deck.length,30,'wait for the defender');
 act(g,1,reply(g,'take'));
 assert.equal(p.zones.deck.length,28);assert.equal(p.stages,5);
 assert.equal(mp.lastCombatUse,undefined);assert.equal(g.lastDamage.life,2);
 assert.match(g.log.at(-1).text,/Vegeta: reduced to 2 life cards/);
 g.players[0].stages=10; // Refill between the independent attack scenarios.
 attack(g,'frieza-005-red-energy-disk');defend(g,'cell-001-blue-sliding-dodge');
 assert.equal(p.zones.deck.length,28,'a complete block takes zero damage');
 assert.equal(g.lastDamage.life,0);
});
test('Vegeta never increases a small energy attack or reduces a physical attack',()=>{
 const g=table(true);
 let a={...attackPower(lookup('frieza-005-red-energy-disk'),'hand'),owner:0,from:'hand',cardId:'frieza-005-red-energy-disk',damage:'1 life card'};
 assert.equal(attackDamage(g,a).life,1);
 a={...a,type:'physical',damage:'4 life cards'};assert.equal(attackDamage(g,a).life,4);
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
 attack(g,'frieza-005-red-energy-disk');assert.equal(view(g,1).pendingAttack.damageEstimate.life,2);
 p.zones.drills.push(copy('kid-buu-005-black-groveling-drill'));
 assert.equal(view(g,1).pendingAttack.damageEstimate.life,0);
 act(g,1,reply(g,'take'));assert.equal(g.lastDamage.life,0);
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

test('energy preview applies passive Vegeta reduction and ignores hidden card identities', () => {
 const g=table(true), p=g.players[0], q=g.players[1];
 g.combatActor=0;
 const disk=copy('frieza-005-red-energy-disk');
 p.zones.hand=[disk];
 const preview=()=>view(g,0).attackPreviews[disk.uid];
 assert.equal(preview(),'If unblocked · 2 life cards');
 q.zones.hand=[copy('frieza-p9-red-blocking-hand')];
 q.zones.deck.reverse();
 assert.equal(preview(),'If unblocked · 2 life cards');
});

test('both seats see only the committed pile arrivals, including banishment and undo',()=>{
 const g=table(true), p=g.players[1], top=p.zones.deck.slice(0,2), secret=p.zones.deck[2];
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
