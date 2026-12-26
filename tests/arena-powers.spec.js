import {finishFirstPlayer} from './arena-setup-fixture.js';
import {test,expect} from '@playwright/test';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';
const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID(),stages:0,faceDown:false});
async function clients(browser,baseURL,configure){
 const game=newGame(),sockets=new Map(),errors=[],room='b'.repeat(32);
 addPlayer(game,'a','Alice');addPlayer(game,'b','Bob');
 for(let i=0;i<2;i++)act(game,i,{type:'load',deck:practiceDeck(false)});
 act(game,0,{type:'start'});act(game,0,{type:'ready'});act(game,1,{type:'ready'});finishFirstPlayer(game);configure(game);
 const pages=[await browser.newPage({baseURL,viewport:{width:1120,height:840}}),await browser.newPage({baseURL,viewport:{width:390,height:844}})];
 const broadcast=()=>{for(const [seat,socket] of sockets)socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));};
 for(const [seat,page] of pages.entries()){
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/room/*/resume',route=>route.fulfill({json:{id:room,seat}}));
  await page.routeWebSocket('**/api/room/*/socket',socket=>{
   sockets.set(seat,socket);socket.onMessage(message=>{
    if(message==='ping'){socket.send('pong');return;}
    try{act(game,seat,JSON.parse(message));broadcast();}catch(error){socket.send(JSON.stringify({type:'error',error:error.message}));}
   });socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));
  });await page.goto('/arena/#'+room);await expect(page.locator('#table')).toBeVisible();
 }
 return {game,pages,errors,broadcast,close:()=>Promise.all(pages.map(p=>p.close()))};
}
async function selectVisibleCard(page,name) {
 const list=page.locator('#power-response .arena-power-options');
 const option=list.locator('label').filter({hasText:name});
 // An oversized radio can push the name and image out of the list even
 // though clicking the radio in an automated test still succeeds.
 await expect(option.locator('span')).toBeInViewport({ratio:0.99});
 await expect(option.locator('img')).toBeInViewport({ratio:0.99});
 expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await option.locator('span').click();
 await expect(option.getByRole('radio')).toBeChecked();
 await page.getByRole('button',{name:'Confirm Choice',exact:true}).click();
}
test('Cell Black private choices survive reconnect without leaking the opposing hand',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.combatActor=0;g.players[0].mastery=card('cell-129-black-style-mastery');g.players[0].zones.hand=[card('saiyan-006-red-lunge-punch')];g.players[1].zones.hand=[card('cell-001-blue-sliding-dodge'),card('frieza-p9-red-blocking-hand')];});
 const [host,guest]=run.pages;
 try{
  await host.locator('[data-owner="0"][data-zone="mastery"] .card').click();await host.getByRole('button',{name:'Use Mastery Power',exact:true}).click();
  await expect(host.locator('#power-response')).toContainText('Choose a card to discard');
  await selectVisibleCard(host,'Red Lunge Punch');
  await expect(host.locator('#power-response')).toContainText('Waiting for Bob');await expect(host.locator('#power-response input')).toHaveCount(0);
  await guest.reload();await expect(guest.locator('#power-response input[type=radio]')).toHaveCount(2);
  await selectVisibleCard(guest,'Red Blocking Hand');
  await expect(guest.locator('#power-response')).toBeHidden();
  expect(run.game.players[1].zones.discard.at(-1).id).toBe('frieza-p9-red-blocking-hand');
  for(const page of run.pages){await expect(page.locator('#power-response')).toBeHidden();await expect(page.locator('[data-owner="0"][data-zone="discard"] .zone-label')).toContainText('1');await expect(page.locator('[data-owner="1"][data-zone="discard"] .zone-label')).toContainText('1');}
  expect(run.game.players[0].zones.hand).toHaveLength(0);expect(run.game.combatActor).toBe(1);expect(run.errors).toEqual([]);
  await guest.screenshot({path:test.info().outputPath('mastery-opponent-choice-mobile.png')});
 }finally{await run.close();}
});
test('East Kai stages, animation, usage limit and Undo reach both clients',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Planning';g.players[1].sensei=card('world-games-125-east-kai-sensei');g.players[1].stages=0;});const [host,guest]=run.pages;
 try{
  await guest.locator('[data-inspect-sensei="1"]').click();
  const preview = guest.locator('#card-zoom');
  await expect(preview).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(preview.getByRole('button',{name:'View Sensei Deck',exact:true})).toBeVisible();
  const activate = preview.getByRole('button',{name:'Use Sensei Power',exact:true});
  expect(await activate.evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('radial-gradient');
  await activate.click();
  for(const page of run.pages)await expect(page.locator('.arena-power-counter')).toContainText('+10 Stages');expect(run.game.players[1].stages).toBe(10);
  await guest.locator('[data-inspect-sensei="1"]').click();await expect(guest.getByRole('button',{name:'Use Sensei Power',exact:true})).toHaveCount(0);
  await guest.getByRole('button',{name:'Close enlarged card',exact:true}).click();act(run.game,1,{type:'undo'});run.broadcast();expect(run.game.players[1].stages).toBe(0);await expect(host.locator('#arena-mastery-layer')).toBeHidden();expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
test('Cell Blue appears in defenses, asks for a cost and applies the block',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{g.phase='Combat';g.players[1].mastery=card('cell-126-blue-style-mastery');g.players[1].zones.hand=[card('saiyan-006-red-lunge-punch')];const c=card('saiyan-007-red-reverse-punch');g.players[0].zones.hand=[c];act(g,0,{type:'attack',from:'hand',uid:c.uid});});const guest=run.pages[1];
 try{
  await guest.locator('#choose-defense').click();await guest.getByRole('button',{name:'Blue Style Mastery · Discard to defend',exact:true}).click();await expect(guest.locator('#combat-response')).toBeHidden();
  await guest.locator('#power-response input[type=radio]').check();await guest.getByRole('button',{name:'Confirm Choice',exact:true}).click();await expect(guest.locator('#power-response')).toBeHidden();expect(run.game.lastDamage.life+run.game.lastDamage.stages).toBe(0);expect(run.game.players[1].zones.discard).toHaveLength(1);expect(run.errors).toEqual([]);
 }finally{await run.close();}
});

test('North Kai announces the Sensei and marks only the opposing Mastery until next turn',async({browser,baseURL})=>{
 const run=await clients(browser,baseURL,g=>{
  g.phase='Planning';g.turn=0;
  g.players[0].sensei=card('world-games-140-north-kai-sensei');
  g.players[1].mastery=card('trunks-145-black-style-mastery');
 });
 const [host,guest]=run.pages;
 try {
  await host.locator('[data-inspect-sensei="0"]').click();
  await host.getByRole('button',{name:'Use Sensei Power',exact:true}).click();
  await Promise.all(run.pages.map(async page=>{
   const reveal=page.locator('#arena-play-reveal[data-combat=power][data-power=sensei]');
   const art=reveal.locator('#arena-play-reveal-image');
   await expect(reveal).toBeVisible();
   await expect(reveal).toHaveCSS('pointer-events','none');
   await expect(reveal.locator('#arena-play-reveal-player')).toHaveText('Alice · Sensei Used');
   await expect(reveal.locator('#arena-play-reveal-name')).toHaveText('North Kai Sensei');
   await expect(art).toHaveAttribute('src',run.game.players[0].sensei.image);
   await expect(art).toBeInViewport({ratio:0.99});
   await expect.poll(()=>art.evaluate(img=>{
    const box=img.getBoundingClientRect();
    return Math.max(Math.abs(box.x+box.width/2-innerWidth/2),Math.abs(box.y+box.height/2-innerHeight/2));
   })).toBeLessThan(2);
   await expect(page.locator('#arena-combat-notice')).toBeHidden();
   await expect(page.locator('#board .power-disabled')).toHaveCount(1);
   await expect(page.locator('[data-owner="1"][data-zone=mastery] .power-disabled svg')).toBeVisible();
  }));
  await guest.locator('.shared-playmat').screenshot({path:test.info().outputPath('north-kai-mobile.png')});
  await guest.locator('[data-owner="1"][data-zone=mastery] .card').click();
  await expect(guest.locator('#inspect')).toContainText('rest of this turn');
  await expect(guest.getByRole('button',{name:'Use Mastery Power'})).toHaveCount(0);
  run.game.turnNumber++;run.game.version++;run.broadcast();
  for(const page of run.pages)await expect(page.locator('#board .power-disabled')).toHaveCount(0);
  expect(run.errors).toEqual([]);
 }finally{await run.close();}
});
