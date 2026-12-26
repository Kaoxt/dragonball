import {test,expect} from '@playwright/test';
import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';

// Exercise real app rendering in two clients with the authoritative game reducer
// at the socket boundary, without creating public test rooms.
for(const reduced of [false,true]) {
 test(`Mastery banishment and anger reach both seats${reduced?' with reduced motion':''}`,async({browser,baseURL})=>{
  test.slow(); // Load the catalog in two seats and reconnect one during a second use.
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
   // Hold the reading pause and the much shorter banishment animation
   // independently of the time it takes to capture two browser screenshots.
   await Promise.all(pages.map(async page=>{
    await page.clock.install({time:new Date('2026-12-26T11:59:00Z')});
    await page.clock.pauseAt(new Date('2026-12-26T12:00:00Z'));
   }));
   const activate=async()=>{
    await host.locator('[data-owner="0"][data-zone="mastery"] .card').click();
    await host.getByRole('button',{name:'Use Mastery Power',exact:true}).click();
   };
   await activate();
   await Promise.all(pages.map(async (page,seat)=>{
    const reveal=page.locator('#arena-play-reveal[data-combat=power][data-power=mastery]');
    const art=reveal.locator('#arena-play-reveal-image');
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveCSS('pointer-events','none');
    await expect(reveal.locator('#arena-play-reveal-player')).toHaveText('Goku · Mastery Used');
    await expect(reveal.locator('#arena-play-reveal-name')).toHaveText('Red Style Mastery');
    await expect(art).toHaveAttribute('src',game.players[0].mastery.image);
    await expect(art).toBeInViewport({ratio:0.99});
    await expect.poll(()=>art.evaluate(img=>{
     const box=img.getBoundingClientRect();
     return Math.max(Math.abs(box.x+box.width/2-innerWidth/2),Math.abs(box.y+box.height/2-innerHeight/2));
    })).toBeLessThan(2);
    if(reduced)await expect(reveal.locator('#arena-play-reveal-panel')).toHaveCSS('transform','none');
    await expect(page.locator('#arena-combat-notice')).toBeHidden();
    await page.screenshot({path:test.info().outputPath(`mastery-reveal-${seat}.png`)});
    await page.clock.runFor(2150);
    await expect(reveal).toBeHidden();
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
   await Promise.all(pages.map(page=>page.clock.resume()));
   await activate();
   // Reconnect during the reveal. A fresh view keeps the result without replaying it.
   await expect(guest.locator('#arena-play-reveal[data-power=mastery]')).toBeVisible();
   await guest.reload();
   await expect(guest.locator('#arena-anger-0 > strong')).toHaveText('2');
   await expect(guest.locator('#arena-play-reveal')).toBeHidden();
   await expect(guest.locator('#arena-mastery-layer')).toBeHidden();
   await expect(host.locator('#arena-play-reveal')).toBeHidden();
   await expect(host.locator('#arena-mastery-layer')).toBeHidden();
   await expect(host.locator('.arena-mastery-arriving')).toHaveCount(0);
   await host.locator('[data-owner="0"][data-zone="mastery"] .card').click();
   await expect(host.getByRole('button',{name:'Use Mastery Power',exact:true})).toHaveCount(0);
   expect(errors).toEqual([]);
  } finally {await Promise.all(pages.map(page=>page.close()));}
 });
}
