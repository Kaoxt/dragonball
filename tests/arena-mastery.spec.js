import {test,expect} from '@playwright/test';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';

// Exercise real app rendering in two clients with the authoritative game reducer
// at the socket boundary, without creating public test rooms.
for(const reduced of [false,true]) {
 test(`Mastery banishment and anger reach both seats${reduced?' with reduced motion':''}`,async({browser,baseURL})=>{
  const game=newGame(), errors=[], sockets=new Map(), room='a'.repeat(32);
  addPlayer(game,'a','Goku');addPlayer(game,'b','Vegeta');
  for(let seat=0;seat<2;seat++)act(game,seat,{type:'load',deck:practiceDeck(!!seat)});
  act(game,0,{type:'start'});act(game,0,{type:'ready'});act(game,1,{type:'ready'});
  game.phase='Combat';
  const cost={...catalog.find(c=>c.id==='saiyan-006-red-lunge-punch'),uid:'mastery-cost',faceDown:false};
  game.players[0].zones.discard=[cost];game.players[0].anger=0;
  const pages=[await browser.newPage({baseURL,viewport:{width:1120,height:840},reducedMotion:reduced?'reduce':'no-preference'}),
   await browser.newPage({baseURL,viewport:{width:390,height:844},reducedMotion:reduced?'reduce':'no-preference'})];
  const broadcast=()=>{for(const [seat,socket] of sockets)socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));};
  try {
   for(const [seat,page] of pages.entries()) {
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/room/*/resume',route=>route.fulfill({json:{id:room,seat}}));
    await page.routeWebSocket('**/api/room/*/socket',socket=>{
     sockets.set(seat,socket);
     socket.onMessage(message=>{
      if(message==='ping'){socket.send('pong');return;}
      try{act(game,seat,JSON.parse(message));broadcast();}
      catch(error){socket.send(JSON.stringify({type:'error',error:error.message}));}
     });
     socket.send(JSON.stringify({type:'state',seat,game:view(game,seat)}));
    });
    await page.goto('/arena/#'+room);
    await expect(page.locator('#table')).toBeVisible();
    await expect(page.locator('#arena-mastery-layer')).toBeHidden();
   }
   const host=pages[0], guest=pages[1];
   const activate=async()=>{
    await host.locator('[data-owner="0"][data-zone="mastery"] .card').click();
    await host.getByRole('button',{name:'Use Mastery Power',exact:true}).click();
   };
   await activate();
   await Promise.all(pages.map(async page=>{
    const banner=page.locator('#arena-combat-notice[data-kind=mastery]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Goku ·');
    await banner.waitFor({state:'hidden'});
   }));
   for(const page of pages){
    await expect(page.locator('#arena-anger-0 > strong')).toHaveText('2');
    await expect(page.locator('[data-owner="0"][data-zone="discard"] .zone-label')).toContainText('0');
    await expect(page.locator('[data-owner="0"][data-zone="removed"] .zone-label')).toContainText('1');
    await expect(page.locator('.arena-anger-gain')).toContainText('+2 Anger');
    await expect(page.locator('.arena-anger-gain')).toContainText('0 → 2');
    expect(await page.locator('.arena-banish-card').count()).toBe(reduced?0:1);
   }
   await Promise.all(pages.map((page,seat)=>page.screenshot({path:test.info().outputPath(`mastery-seat-${seat}.png`)})));
   // A chat render preserves the cue; Undo restores both costs and counters and
   // immediately clears the effect in both clients.
   act(game,1,{type:'chat',text:'Checking the Mastery'});broadcast();
   await expect(host.locator('.arena-anger-gain')).toHaveCount(1);
   act(game,0,{type:'undo'});broadcast();
   for(const page of pages){
    await expect(page.locator('#arena-anger-0 > strong')).toHaveText('0');
    await expect(page.locator('#arena-mastery-layer')).toBeHidden();
    await expect(page.locator('.arena-mastery-arriving')).toHaveCount(0);
   }
   await activate();
   await expect(guest.locator('.arena-anger-gain')).toHaveCount(1);
   await guest.reload();
   await expect(guest.locator('#arena-anger-0 > strong')).toHaveText('2');
   await expect(guest.locator('#arena-mastery-layer')).toBeHidden();
   await expect(host.locator('#arena-mastery-layer')).toBeHidden();
   await expect(host.locator('.arena-mastery-arriving')).toHaveCount(0);
   await host.locator('[data-owner="0"][data-zone="mastery"] .card').click();
   await expect(host.getByRole('button',{name:'Use Mastery Power',exact:true})).toHaveCount(0);
   expect(errors).toEqual([]);
  } finally {await Promise.all(pages.map(page=>page.close()));}
 });
}
