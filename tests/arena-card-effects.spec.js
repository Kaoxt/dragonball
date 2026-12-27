import {finishFirstPlayer} from './arena-setup-fixture.js';
import {test,expect} from '@playwright/test';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID(),stages:3,maxStages:10,faceDown:false});
async function clients(browser,baseURL,configure){
 const game=newGame(),sockets=new Map(),errors=[],room='c'.repeat(32);
 addPlayer(game,'a','Alice');addPlayer(game,'b','Bob');
 for(let i=0;i<2;i++)act(game,i,{type:'load',deck:practiceDeck()});
 act(game,0,{type:'start'});act(game,0,{type:'ready'});act(game,1,{type:'ready'});finishFirstPlayer(game);
 for(const p of game.players){p.mastery=null;p.sensei=null;p.zones.deck=Array.from({length:40},()=>card('saiyan-006-red-lunge-punch'));}
 configure(game);
 const pages=[await browser.newPage({baseURL,viewport:{width:1120,height:840}}),await browser.newPage({baseURL,viewport:{width:390,height:844}})];
 const broadcast=()=>{for(const [seat,socket] of sockets)socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));};
 for(const [seat,page] of pages.entries()){
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/room/*/resume',route=>route.fulfill({json:{id:room,seat}}));
  await page.routeWebSocket('**/api/room/*/socket',socket=>{sockets.set(seat,socket);socket.onMessage(message=>{if(message==='ping'){socket.send('pong');return;}try{act(game,seat,JSON.parse(message));broadcast();}catch(error){socket.send(JSON.stringify({type:'error',error:error.message}));}});socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));});
  await page.goto('/arena/#'+room);await expect(page.locator('#table')).toBeVisible();
 }
 return {game,pages,errors,broadcast,close:()=>Promise.all(pages.map(p=>p.close()))};
}
test('Supreme West Kai caps her shuffle at five across searches, then finishes the level 3 effect',async({browser,baseURL})=>{
 const disk=card('frieza-005-red-energy-disk');
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=1;
  const p=g.players[1];
  p.level=3;p.personalities[2]=card('cosmic-anthology-ca3-supreme-west-kai');
  p.zones.discard=[...Array.from({length:7},()=>card('saiyan-006-red-lunge-punch')),card('frieza-p9-red-blocking-hand'),disk];
 });
 const [opponent,owner]=run.pages;
 const panel=owner.locator('#power-response'),boxes=panel.getByRole('checkbox');
 const search=panel.getByRole('searchbox'),shuffle=panel.getByRole('button',{name:'Shuffle',exact:true});
 try {
  await owner.getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(panel).toContainText('Supreme West Kai');
  await expect(opponent.locator('#power-response')).toContainText('Waiting for Bob');
  await expect(opponent.locator('#power-response input')).toHaveCount(0);
  await expect(boxes).toHaveCount(9);
  for(let i=0;i<5;i++)await boxes.nth(i).check();
  await expect(boxes.nth(5)).toBeDisabled();
  await expect(shuffle).toBeEnabled();
  await search.fill('Energy Disk');
  await expect(boxes).toHaveCount(1);
  await expect(boxes).toBeDisabled();
  await search.clear();
  await boxes.first().uncheck();
  await search.fill('Energy Disk');
  await boxes.check();
  await search.clear();
  await expect(panel.locator('input:checked')).toHaveCount(5);
  await expect(shuffle).toBeInViewport({ratio:0.95});
  await shuffle.click();
  const top=panel.getByRole('button',{name:'Take the top card',exact:true});
  await expect(top).toBeVisible();
  const zones=run.game.players[1].zones;
  expect(zones.deck).toHaveLength(45);
  expect(zones.deck.some(c=>c.id===disk.id)).toBe(true);
  expect(zones.discard).toHaveLength(4);
  await top.click();
  for(const page of run.pages)await expect(page.locator('#power-response')).toBeHidden();
  expect(run.game.players[1].zones.hand[0].id).toBe('frieza-p9-red-blocking-hand');
  expect(run.errors).toEqual([]);
 }finally{await run.close();}
});

test('Supreme West Kai can clear a single discard and only the attacker can call even or odd',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=0;
  g.players[0].zones.hand=[card('saiyan-006-red-lunge-punch')];
  g.players[1].personalities[0]=card('cosmic-anthology-ca1-supreme-west-kai');
  g.players[1].zones.discard=[card('frieza-005-red-energy-disk')];
 });
 const [attacker,defender]=run.pages;
 const choice=attacker.locator('#power-response'),panel=defender.locator('#power-response');
 try {
  await attacker.getByRole('button',{name:'Enter Combat',exact:true}).click();
  const only=panel.getByRole('checkbox');
  await only.check();
  await expect(panel.getByRole('button',{name:'Shuffle',exact:true})).toBeEnabled();
  await only.uncheck();
  await panel.getByRole('button',{name:'Skip',exact:true}).click();
  await expect(panel).toBeHidden();
  expect(run.game.players[1].zones.discard).toHaveLength(1);
  expect(run.game.lastShuffle).toBeUndefined();
  await attacker.locator('#hand .can-attack').press('Shift+Enter');
  await expect(choice.getByRole('button',{name:'Odd',exact:true})).toBeEnabled();
  await expect(panel).toContainText('Waiting for Alice');
  await expect(panel.locator('button')).toHaveCount(0);
  await expect(defender.locator('#combat-response')).toBeHidden();
  await choice.getByRole('button',{name:'Even',exact:true}).click();
  for(const page of run.pages)await expect(page.locator('#power-response')).toBeHidden();
  expect(run.game.players[1].zones.removed).toHaveLength(1);
  expect(run.game.lastDamage.blocked).toBe(false); // The deck contains Red Lunge Punch, #006.
  expect(run.game.pendingAttack).toBeUndefined();
  expect(run.errors).toEqual([]);
 }finally{await run.close();}
});

test('mobile Weaponsmaster entry and Swordplay searches stay private and complete before defense',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=1;g.combatDeclared=false;
  g.players[0].stages=10;
  const p=g.players[1];
  p.personalities=['movie-9-bojack-unbound-003-trunks-the-weaponsmaster','trunks-186-trunks-the-swordsman','cell-175-trunks-the-mighty'].map(card);
  p.zones.deck[7]=card('majin-buu-065-gohan-s-swordplay-drill');
  p.zones.deck[9]=card('movie7-m24-trunks-swordplay-drill');
  p.zones.hand=[card('majin-buu-013-gohan-s-sword-slash')];
 });
 const [defender,attacker]=run.pages;
 const panel=attacker.locator('#power-response'), waiting=defender.locator('#power-response');
 const chooseCard=async name=>{
  await expect(panel).toContainText(name);
  await expect(waiting).toContainText('Waiting for Bob');
  await expect(waiting.locator('input')).toHaveCount(0);
  const options=panel.locator('input[type=radio]');
  await expect(options).toHaveCount(1);
  await expect(panel.getByRole('button',{name:'Confirm Choice',exact:true})).toBeInViewport({ratio:0.95});
  await options.check();
  await panel.getByRole('button',{name:'Confirm Choice',exact:true}).click();
 };
 try {
  await attacker.getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(panel).toContainText('top 8');
  await chooseCard(/Gohan.*Swordplay Drill/);
  await expect(panel).toContainText('Add to hand');
  await attacker.reload();
  await panel.getByRole('button',{name:'Put into play',exact:true}).click();
  const drills=attacker.locator('[data-card^="1:drills:"]');
  await expect(drills).toHaveCount(1);
  await attacker.locator('#hand .can-attack').press('Shift+Enter');
  await expect(panel).toContainText('Wait for a hit');
  await expect(panel.getByRole('button',{name:'Wait for a hit'})).toBeInViewport({ratio:0.95});
  await expect(defender.locator('#combat-response')).toBeHidden();
  await attacker.screenshot({path:test.info().outputPath('swordplay-choice.png')});
  await panel.getByRole('button',{name:'Use before defense',exact:true}).click();
  await chooseCard(/Trunks.*Swordplay Drill/);
  await expect(drills).toHaveCount(2);
  await defender.locator('#take-hit').click();
  await expect(panel).toBeHidden();
  await expect(waiting).toBeHidden();
  expect(run.game.lastDamage.life).toBe(2);
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});
test('mobile Setup power applies anger, recovery and banishment to both players',async({browser,baseURL})=>{
 const setup=card('saiyan-023-burning-rage');
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.combatActor=1;g.turn=1;g.players[1].zones.noncombat=[setup];g.players[1].zones.discard=[card('saiyan-006-red-lunge-punch'),card('saiyan-007-red-reverse-punch')];});const guest=run.pages[1];
 try{
  await guest.locator('[data-card*="1:noncombat:"]').first().click();await guest.getByRole('button',{name:'Use Setup',exact:true}).click();
  await Promise.all(run.pages.map(page=>checkPower(page,'noncombat','Bob · Setup Used',setup)));
  expect(run.game.players[1].anger).toBe(2);expect(run.game.players[1].zones.removed).toHaveLength(1);expect(run.game.players[1].zones.deck).toHaveLength(42);
  for(const page of run.pages){await expect(page.locator('#power-response')).toBeHidden();await expect(page.locator('[data-owner="1"][data-zone="removed"] .zone-label')).toContainText('1');}
  await guest.screenshot({path:test.info().outputPath('setup-effects-mobile.png')});expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
test('Ally inspector can attack, pays Ally stages, and waits for the opponent',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.combatActor=0;g.combatSequence=0;g.players[0].level=2;g.players[0].stages=1;g.players[0].zones.allies=[card('saiyan-171-raditz')];});const [host,guest]=run.pages;
 try{
  await host.locator('[data-card*="0:allies:"]').first().click();await host.getByRole('button',{name:'Use energy attack',exact:true}).click();
  await Promise.all(run.pages.map(async page=>{
   const art=page.locator('#arena-play-reveal[data-combat=attack] #arena-play-reveal-image');
   await expect(art).toBeVisible();
   await expect(art).toHaveAttribute('src',/saiyan-171-raditz/);
  }));
  await expect(guest.locator('#combat-response')).toBeVisible();expect(run.game.players[0].zones.allies[0].stages).toBe(2);expect(run.game.players[0].stages).toBe(1);expect(run.game.players[1].zones.deck).toHaveLength(40);
  await Promise.all(run.pages.map(async page=>{
   const ribbon=page.locator(page===host?'[data-combat="attack"] #arena-play-reveal-name':'#combat-response-name');
   await expect(ribbon).toHaveText(/Raditz/);
   expect(await ribbon.evaluate(el=>getComputedStyle(el).clipPath)).toBe('none');
  }));
  await guest.locator('#take-hit').click();
  expect(run.game.lastDamage.life).toBe(3);expect(run.game.players[1].zones.deck).toHaveLength(37);
  await Promise.all(run.pages.map(async page=>{
   await expect(page.locator('.arena-impact.is-hit')).toHaveText('3 life cards');
   await expect(page.locator('.arena-pile-flight[data-to="discard"]')).toHaveCount(3);
   await expect(page.locator('#arena-battle-status')).toContainText('Bob · Discarded ×3');
  }));
  expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
test('Dragon Ball capture choices survive mobile reload and stay private',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Planning';g.players[0].zones.dragonballs=[card('saiyan-015-earth-dragon-ball-1')];});const [host,guest]=run.pages;
 try{
  await host.locator('[data-card*="0:dragonballs:"]').first().click();await host.getByRole('button',{name:'Transfer to Opponent',exact:true}).click();
  await expect(host.locator('#power-response')).toContainText('Waiting for Bob');await expect(host.locator('#power-response button')).toHaveCount(0);
  await guest.reload();await expect(guest.locator('#power-response')).toContainText('Dragon Ball powers');await guest.getByRole('button',{name:'Use effect',exact:true}).click();
  expect(run.game.players[1].stages).toBe(10);expect(run.game.players[1].zones.hand).toHaveLength(1);expect(run.game.players[0].zones.hand).toHaveLength(0);
  await expect(host.locator('#power-response')).toBeHidden();expect(run.errors).toEqual([]);
 }finally{await run.close();}
});

test('discard and banishment fly to their own piles for both seats',async({browser,baseURL})=>{
 const c=card('saiyan-006-red-lunge-punch');
 const run=await clients(browser,baseURL,g=>{g.phase='Planning';g.players[0].zones.hand=[c];});
 try {
  for(const [from,to,label] of [['hand','discard','Discarded'],['discard','removed','Banished']]) {
   act(run.game,0,{type:'move',from,to,uid:c.uid});run.broadcast();
   await Promise.all(run.pages.map(async page=>{
    const flight=page.locator('.arena-pile-flight[data-to="'+to+'"]');
    await expect(flight.locator('span')).toHaveText(label);
    await expect(flight.locator('img').first()).toHaveAttribute('src',/saiyan-006/);
   }));
  }
  act(run.game,0,{type:'undo'});run.broadcast();
  await Promise.all(run.pages.map(async page=>{
   await expect(page.locator('.arena-pile-flight[data-to="removed"]')).toHaveCount(0);
   await page.reload();await expect(page.locator('#table')).toBeVisible();
   await expect(page.locator('#arena-battle-layer')).toBeHidden();
  }));
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

for (const owner of [0,1]) test('combat entry names seat ' + owner + ' before either client shows the attack',async({browser,baseURL})=>{
 const attacking = card('frieza-005-red-energy-disk');
 const run = await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=owner;g.combatDeclared=false;
  g.players[owner].zones.hand=[attacking];g.players[owner].stages=10;
 });
 const name=run.game.players[owner].name;
 try {
  if (owner===1) await Promise.all(run.pages.map(page=>page.emulateMedia({reducedMotion:'reduce'})));
  await run.pages[owner].getByRole('button',{name:'Enter Combat',exact:true}).click();
  await Promise.all(run.pages.map(async(page,seat)=>{
   const cue=page.locator('#arena-combat-notice');
   await expect(cue).toBeVisible();
   await expect(cue.locator('strong')).toHaveText('Entering Combat');
   await expect(cue.locator('span')).toHaveText(name);
   await expect(cue).toHaveAttribute('data-side',owner===seat?'self':'opponent');
   expect(await cue.evaluate(el=>el.closest('.shared-playmat')!==null)).toBe(true);
   await expect(cue).toHaveCSS('pointer-events','none');
   await expect(cue.locator('strong')).toHaveCSS('font-family',/Arena Headline/);
   if (owner===1) expect(await cue.locator('div').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  }));
  // Another client can send the first attack even while this browser is reading the declaration.
  act(run.game,owner,{type:'attack',uid:attacking.uid,from:'hand'});run.broadcast();
  await Promise.all(run.pages.map(async (page,seat)=>{
   const cue=page.locator('#arena-combat-notice');
   await expect(cue).toHaveAttribute('data-kind','attack');
   await expect(cue.locator('strong')).toHaveText(/energy\s+attack/i);
   await expect(cue.locator('span')).toHaveText('Red Energy Disk');
   await expect(cue).toBeHidden();
   if(seat===owner) await expect(page.locator('#arena-play-reveal-name')).toHaveText('Red Energy Disk');
  }));
  const defender=run.pages[1-owner];
  await defender.reload();
  await expect(defender.locator('#arena-combat-notice')).toBeHidden();
  const art=defender.locator('#combat-response-art'),block=defender.locator('#choose-defense'),hit=defender.locator('#take-hit');
  await expect(art).toBeVisible();
  await expect(art).toHaveAttribute('src',/red-energy-disk/);
  await expect(block).toHaveCSS('background-color','rgb(243, 102, 43)');
  await expect(hit).toHaveCSS('background-color','rgb(213, 214, 216)');
  const mat=await defender.locator('.shared-playmat').boundingBox(),left=await art.boundingBox(),right=await hit.boundingBox();
  expect(left.x+left.width).toBeLessThan(right.x);
  expect(right.x).toBeGreaterThan(mat.x+mat.width/2);
  expect(right.x+right.width).toBeLessThanOrEqual(mat.x+mat.width);
  await defender.locator('.shared-playmat').screenshot({path:test.info().outputPath('attack-response.png')});
  await hit.click();
  await expect(defender.locator('#combat-response')).toBeHidden();
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

async function checkPower(page,kind,player,source,detail) {
 const panel=page.locator('#arena-play-reveal[data-combat=power][data-power="'+kind+'"]');
 await expect(panel.locator('#arena-play-reveal-name')).toHaveText(source.name);
 await expect(panel).toBeVisible();
 await expect(panel).toHaveCSS('pointer-events','none');
 await expect(panel.locator('#arena-play-reveal-player')).toHaveText(player);
 const art=panel.locator('#arena-play-reveal-image');
 await expect(art).toHaveAttribute('src',source.image);
 await expect.poll(()=>art.evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
 await expect(art).toBeVisible();
 if(detail)await expect(panel.locator('#arena-play-reveal-destination')).toHaveText(detail);
 await expect(page.locator('#arena-combat-notice')).toBeHidden();
}

async function pauseArenaClock(page) {
 await page.clock.install({time:new Date('2026-12-26T11:59:00Z')});
 await page.clock.pauseAt(new Date('2026-12-26T12:00:00Z'));
}

test('both players see each Personality and Drill entry result once, in order, before the attack',async({browser,baseURL})=>{
 test.slow(); // Both clients load the catalog again on reconnect.
 const attack=card('frieza-005-red-energy-disk');
 const nappa=card('saiyan-185-nappa-lvl-1-ht'), krillin=card('saiyan-182-krillin-lvl-1-ht');
 const drill=card('saiyan-221-vegetas-quickness-drill');
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=1;g.combatDeclared=false;
  g.players[1].personalities[0]=nappa;
  g.players[1].zones.hand=[attack];
  g.players[1].zones.drills=[drill];
  g.players[1].zones.discard=[card('saiyan-006-red-lunge-punch')];
  g.players[0].personalities[0]=krillin;
 });
 try {
  await run.pages[1].emulateMedia({reducedMotion:'reduce'});
  // Advance each reading pause separately so polling and screenshots
  // cannot skip a card on a busy browser runner.
  await Promise.all(run.pages.map(pauseArenaClock));
  await run.pages[1].getByRole('button',{name:'Enter Combat',exact:true}).click();
  await Promise.all(run.pages.map(page=>expect(page.locator('#arena-combat-notice')).toHaveAttribute('data-kind','entry')));
  run.broadcast();
  act(run.game,1,{type:'attack',uid:attack.uid,from:'hand'});run.broadcast();
  await Promise.all(run.pages.map(async(page,seat)=>{
   await page.clock.fastForward(1400);
   await checkPower(page,'trigger','Bob · Entry Effect',nappa,'+2 stages');
   await page.clock.fastForward(2150);
   await checkPower(page,'trigger','Bob · Entry Effect',drill,'Discard → Hand (1)');
   await page.screenshot({path:test.info().outputPath('drill-seat-'+seat+'.png')});
   await page.clock.fastForward(2150);
   await checkPower(page,'trigger','Alice · Entry Effect',krillin,'Drew 1 card.');
   await page.clock.fastForward(2150);
   const cue=page.locator('#arena-combat-notice');
   await expect(cue).toHaveAttribute('data-kind','attack');
   await page.clock.resume();
   await expect(cue).toBeHidden();
   await expect(page.locator('#arena-effect-notice')).toBeHidden();
   await page.reload();await expect(page.locator('#table')).toBeVisible();
   await expect(cue).toBeHidden();
   await expect(page.locator('#arena-play-reveal')).toBeHidden();
  }));
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

for(const seat of [0,1])test('defender draw reaches seat '+seat+' once after the entry notices',async({browser,baseURL})=>{
 const reduced=seat===1, attack=card('saiyan-006-red-lunge-punch'), block=card('frieza-p9-red-blocking-hand');
 const krillin=card('saiyan-182-krillin-lvl-1-ht');
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=1-seat;g.combatDeclared=false;g.computerSeat=1;
  g.players[1-seat].zones.hand=[attack];
  g.players[seat].zones.hand=[block];
  g.players[seat].personalities[0]=krillin;
 });
 const defender=run.pages[seat],attacker=run.pages[1-seat];
 const hand=defender.locator('#hand'), pending=hand.locator('.arena-draw-pending');
 try {
  await defender.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  await pauseArenaClock(defender);
  // Record every visible hand change, including any early flash or repeated deal.
  const history=await hand.evaluateHandle(el=>{
   const states=[];
   const observe=()=>{
    const visible=[...el.querySelectorAll('[data-card]')].filter(c=>getComputedStyle(c).visibility==='visible').map(c=>c.dataset.card);
    if(visible.join()!==states.at(-1)?.join())states.push(visible);
   };
   observe();
   new MutationObserver(observe).observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
   return states;
  });
  await attacker.getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(defender.locator('#arena-combat-notice')).toHaveAttribute('data-kind','entry');
  const ids=run.game.players[seat].zones.hand.map(c=>seat+':hand:'+c.uid);
  expect(ids).toHaveLength(5); // Existing block, Krillin's draw, then the three defender cards.
  await expect(hand.locator('[data-card]')).toHaveCount(5);
  const queued=async()=>{
   await expect(defender.locator('#arena-draw-layer')).toBeHidden();
   await expect(pending).toHaveCount(reduced?0:3);
   if(!reduced)expect(await pending.evaluateAll(cards=>cards.map(c=>c.dataset.card))).toEqual(ids.slice(2));
  };
  await queued();
  // The first attack rebuilds the hand with block highlights while the deal is queued.
  run.broadcast();
  act(run.game,1-seat,{type:'attack',uid:attack.uid,from:'hand'});run.broadcast();
  await expect(hand.locator('.can-defend')).toBeVisible();
  await defender.clock.fastForward(1400);
  await checkPower(defender,'trigger',run.game.players[seat].name+' · Entry Effect',krillin,'Drew 1 card.');
  await queued();
  await defender.clock.fastForward(2150);
  await expect(defender.locator('#arena-combat-notice')).toHaveAttribute('data-kind','attack');
  await defender.clock.fastForward(1000);
  const layer=defender.locator('#arena-draw-layer');
  if(reduced)await expect(layer).toBeHidden();
  else await expect(layer).toBeVisible();
  await defender.clock.resume();
  await expect(layer).toBeHidden({timeout:15000});
  await expect(hand.locator('[data-card]:visible')).toHaveCount(5);
  expect(await history.jsonValue()).toEqual((reduced?[1,5]:[1,2,3,4,5]).map(n=>ids.slice(0,n)));
  await expect(attacker.locator('#arena-draw-layer .arena-draw-face')).toHaveCount(0);
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

test('activated Personality power shows its card on both screens and Undo cancels it',async({browser,baseURL})=>{
 const gohan=card('saiyan-0P5-gohan-silver-variant');
 const run=await clients(browser,baseURL,g=>{
  g.phase='Combat';g.combatActor=0;g.combatSequence=0;
  g.players[0].personalities[0]=gohan;
  g.players[0].zones.discard=[card('saiyan-006-red-lunge-punch')];
 });
 try {
  await run.pages[0].locator('[data-card^="0:mp:"]').click();
  await run.pages[0].locator('#inspect [data-power-key=card]').click();
  await Promise.all(run.pages.map(page=>checkPower(page,'mp','Alice · Personality Power',gohan)));
  act(run.game,0,{type:'undo'});run.broadcast();
  for(const page of run.pages){
   await expect(page.locator('#arena-play-reveal')).toBeHidden();
   await expect(page.locator('#arena-effect-notice')).toBeHidden();
   await expect(page.locator('[data-card^="0:mp:"]')).toBeVisible();
  }
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

test('undo cancels a combat splash and passing skips it',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Declare';g.turn=0;g.combatDeclared=false;});
 try {
  await run.pages[0].getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(run.pages[1].locator('#arena-combat-notice')).toBeVisible();
  act(run.game,0,{type:'undo'});run.broadcast();
  await Promise.all(run.pages.map(page=>expect(page.locator('#arena-combat-notice')).toBeHidden()));
  act(run.game,0,{type:'turnAction',expectedVersion:run.game.version,combat:false});run.broadcast();
  await Promise.all(run.pages.map(page=>expect(page.locator('#arena-combat-notice')).toBeHidden()));
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

test('the right-side choices handle an empty defense hand and revealed Endurance',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{
  g.phase='Combat';g.turn=0;g.combatActor=0;g.players[0].stages=10;
  g.players[0].zones.hand=[card('frieza-005-red-energy-disk')];
  g.players[1].zones.hand=[];
  g.players[1].mastery=card('saiyan-144-red-style-mastery');
  g.players[1].tokui='Red';
  g.players[1].zones.deck.unshift(card('cell-games-034-black-double-attack-drill'));
 });
 try {
  const defender=run.pages[1];
  act(run.game,0,{type:'attack',from:'hand',uid:run.game.players[0].zones.hand[0].uid});run.broadcast();
  await defender.locator('#choose-defense').click();
  await expect(defender.locator('#defense-empty')).toBeVisible();
  await defender.locator('#defense-close').click();
  await defender.locator('#take-hit').click();
  await expect(defender.locator('#use-endurance')).toBeVisible();
  await expect(defender.locator('#take-hit')).toBeHidden();
  await defender.locator('#use-endurance').click();
  await expect(defender.locator('#combat-response')).toBeHidden();
  expect(run.game.lastDamage.prevented).toBe(2);
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

test('defender keeps a block, takes the hit, reconnects and blocks the next attack',async({browser,baseURL})=>{
  const run=await clients(browser,baseURL,g=>{
    g.phase='Combat';g.combatActor=0;g.turn=0;
    g.players[0].zones.hand=Array.from({length:2},()=>card('saiyan-006-red-lunge-punch'));
    g.players[1].zones.hand=[card('frieza-p9-red-blocking-hand')];
  });
  const [host,guest]=run.pages;
  const attack=async()=>{
    await host.locator('#hand .can-attack').first().press('Shift+Enter');
    await expect(guest.locator('#combat-response-art')).toBeVisible();
    await expect(guest.locator('#arena-play-reveal')).toBeHidden();
  };
  try {
    await attack();
    await expect(host.locator('#arena-play-reveal-name')).toHaveText('Red Lunge Punch');
    await expect(host.locator('#combat-response-status')).toHaveText('Waiting for Bob');
    await expect(host.locator('#choose-defense')).toBeHidden();
    await guest.locator('#choose-defense').click();
    await expect(guest.locator('.defense-option')).toHaveCount(1);
    await guest.locator('#defense-close').click();
    await guest.locator('#take-hit').click();
    await expect(guest.locator('#combat-response')).toBeHidden();
    await expect(guest.locator('#hand .card')).toHaveCount(1);
    await guest.locator('[data-action=passAttack]').click();
    await attack();
    await guest.reload();
    await expect(guest.locator('#combat-response-name')).toHaveText('Red Lunge Punch');
    await expect(guest.locator('#combat-response-art')).toBeVisible();
    await expect(guest.locator('#arena-combat-notice')).toBeHidden();
    await guest.locator('#choose-defense').click();
    await guest.getByRole('button',{name:'Block with Red Blocking Hand from Hand',exact:true}).click();
    for(const page of run.pages) {
      await expect(page.locator('#combat-response')).toBeHidden();
      await expect(page.locator('#arena-play-reveal[data-combat=block] #arena-play-reveal-name')).toHaveText('Red Blocking Hand');
      await expect(page.locator('#arena-play-reveal-destination')).toHaveText('Stopped Red Lunge Punch');
    }
    expect(run.game.lastDamage.blocked).toBe(true);
    expect(run.errors).toEqual([]);
  } finally {await run.close();}
});

test('Tree of Might offers each seat a private search and the attacker sees the chosen deck order',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{
  g.phase='Declare';g.turn=1;g.combatDeclared=false;
  g.players[1].personalities[0]=card('cell-182-android-18');
  g.players[1].zones.deck[5]=card('majin-buu-065-gohan-s-swordplay-drill');
  g.players[0].zones.location=[card('cosmic-anthology-ca20-tree-of-might')];
  g.players[0].zones.deck[6]=card('movie7-m24-trunks-swordplay-drill');
 });
 const [defender,attacker]=run.pages;
 const own=attacker.locator('#power-response'),other=defender.locator('#power-response');
 try {
  await attacker.getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(own).toContainText('Tree of Might');
  await own.getByRole('button',{name:'Skip',exact:true}).click();
  await expect(own).toContainText('top card first');
  await expect(other.locator('input')).toHaveCount(0);
  const boxes=own.getByRole('checkbox');
  await expect(boxes).toHaveCount(6);
  for(const i of [5,4,3,2,1,0])await boxes.nth(i).check();
  await expect(own.locator('[data-order]')).toHaveText(['6.','5.','4.','3.','2.','1.']);
  await own.getByRole('button',{name:'Confirm Choice',exact:true}).click();
  await expect(other).toContainText('Tree of Might');
  await other.getByRole('button',{name:'Use effect',exact:true}).click();
  await expect(other).toContainText(/Trunks.*Swordplay Drill/);
  await expect(own.locator('input')).toHaveCount(0);
  await other.getByRole('radio').check();
  await other.getByRole('button',{name:'Confirm Choice',exact:true}).click();
  await expect(own).toBeHidden();
  expect(run.game.players[0].zones.drills[0].id).toBe('movie7-m24-trunks-swordplay-drill');
  expect(run.game.players[1].zones.hand[0].id).toBe('majin-buu-065-gohan-s-swordplay-drill');
  expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
