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
test('mobile Setup power applies anger, recovery and banishment to both players',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.combatActor=1;g.turn=1;g.players[1].zones.noncombat=[card('saiyan-023-burning-rage')];g.players[1].zones.discard=[card('saiyan-006-red-lunge-punch'),card('saiyan-007-red-reverse-punch')];});const guest=run.pages[1];
 try{
  await guest.locator('[data-card*="1:noncombat:"]').first().click();await guest.getByRole('button',{name:'Use Setup',exact:true}).click();
  expect(run.game.players[1].anger).toBe(2);expect(run.game.players[1].zones.removed).toHaveLength(1);expect(run.game.players[1].zones.deck).toHaveLength(42);
  for(const page of run.pages){await expect(page.locator('#power-response')).toBeHidden();await expect(page.locator('[data-owner="1"][data-zone="removed"] .zone-label')).toContainText('1');}
  await guest.screenshot({path:test.info().outputPath('setup-effects-mobile.png')});expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
test('Ally inspector can attack, pays Ally stages, and waits for the opponent',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.combatActor=0;g.combatSequence=0;g.players[0].level=2;g.players[0].stages=1;g.players[0].zones.allies=[card('saiyan-171-raditz')];});const [host,guest]=run.pages;
 try{
  await host.locator('[data-card*="0:allies:"]').first().click();await host.getByRole('button',{name:'Use energy attack',exact:true}).click();
  await expect(guest.locator('#combat-response')).toBeVisible();expect(run.game.players[0].zones.allies[0].stages).toBe(2);expect(run.game.players[0].stages).toBe(1);expect(run.game.players[1].zones.deck).toHaveLength(40);
  await Promise.all(run.pages.map(async page=>{
   const ribbon=page.locator('[data-combat="attack"] #arena-play-reveal-name');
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
   const cue=page.locator('#arena-combat-declaration');
   await expect(cue).toBeVisible();await expect(cue).toHaveText(name+' is entering combat');
   await expect(cue).toHaveAttribute('data-side',owner===seat?'self':'opponent');
   expect(await cue.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('none');
   expect(await cue.locator('div').evaluate(el=>getComputedStyle(el,'::before').maskImage)).toContain('matchup-sweep.svg');
   if (owner===1) expect(await cue.locator('div').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  }));
  // Another client can send the first attack even while this browser is reading the declaration.
  act(run.game,owner,{type:'attack',uid:attacking.uid,from:'hand'});run.broadcast();
  await Promise.all(run.pages.map(async page=>{
   await expect(page.locator('#arena-play-reveal')).toBeHidden();
   await expect(page.locator('#arena-combat-declaration')).toBeHidden();
   await expect(page.locator('#arena-play-reveal-name')).toHaveText('Red Energy Disk');
  }));
  await run.pages[1-owner].reload();
  await expect(run.pages[1-owner].locator('#combat-response')).toBeVisible();
  await expect(run.pages[1-owner].locator('#arena-combat-declaration')).toBeHidden();
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});

test('undo cancels a combat splash and passing skips it',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Declare';g.turn=0;g.combatDeclared=false;});
 try {
  await run.pages[0].getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(run.pages[1].locator('#arena-combat-declaration')).toBeVisible();
  act(run.game,0,{type:'undo'});run.broadcast();
  await Promise.all(run.pages.map(page=>expect(page.locator('#arena-combat-declaration')).toBeHidden()));
  act(run.game,0,{type:'turnAction',expectedVersion:run.game.version,combat:false});run.broadcast();
  await Promise.all(run.pages.map(page=>expect(page.locator('#arena-combat-declaration')).toBeHidden()));
  expect(run.errors).toEqual([]);
 } finally {await run.close();}
});
