import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {test,expect} from '@playwright/test';

for(const width of [320,390,844])test(`matchup, scouter and automatic pass at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:width===844?390:844});
  // CI omits the large artwork bundle. Keep native card dimensions so this
  // verifies the scouter's attachment and geometry rather than a broken image.
  await page.route('**/assets/cards/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484" viewBox="0 0 1060 1484"><rect width="1060" height="1484" fill="#20242a"/></svg>'}));
  await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
  await page.goto('/arena/');await page.locator('#practice').click();await page.locator('#start-draw-test').click();
  const intro=page.locator('#arena-matchup');await expect(intro).toBeVisible();
  await expect(intro).toContainText('Kaoxt');await expect(intro).toContainText('Practice opponent');
  await expect(intro.locator('img')).toHaveCount(2);
  expect(await intro.locator('img').first().getAttribute('src')).toContain('default-avatar-dragonball');
  expect(await page.locator('.arena-play-reveal:popover-open').count()).toBe(0);
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  await page.locator('.matchup-skip').click();await expect(intro).toBeHidden();
  await page.locator('.player-field:not(.opponent) [data-zone=mp] .card').click();
  await expect(page.locator('#card-zoom .card-face #card-zoom-scouter .personality-scouter')).toBeVisible();
  expect(await page.locator('#card-zoom-scouter').evaluate(el=>{
    const marker=el.getBoundingClientRect(),image=el.parentElement.querySelector('img').getBoundingClientRect();
    return Math.abs(marker.width-image.width)<1&&Math.abs(marker.height-image.height)<1;
  })).toBe(true);
  await page.getByRole('button',{name:'Close enlarged card',exact:true}).click();
  await expect(page.locator('[data-counter=anger]')).toHaveCount(0);
  await expect(page.locator('#controls')).toHaveCount(0);
  await expect(page.locator('.player-badge')).toHaveCount(2);
  for(const badge of await page.locator('.player-badge').all()) {
    await expect(badge.locator('.player-avatar')).toHaveCount(1);
    await expect(badge.locator('.player-name')).toHaveCount(1);
    await expect(badge.locator('.hand-size')).toHaveCount(1);
    expect(await badge.evaluate(el=>getComputedStyle(el,'::before').maskImage)).toContain('navigation-title-v2-mask.svg');
  }
  expect(await page.locator('#concede').evaluate(el=>el.nextElementSibling.id)).toBe('leave');
  await expect(page.locator('#concede')).toBeEnabled();
  await expect(page.locator('#arena-stages-0 > strong')).toHaveText('10');
  await expect(page.locator('#arena-stages-1 > strong')).toHaveText('2');
  await expect(page.locator('#board .personality-scouter')).toHaveCount(2);
  await expect(page.locator('#table .arena-fullscreen-toggle')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Draw',exact:true}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.locator('#turn-bar').getByRole('button',{name:'Power Up',exact:true}).click();
  await page.getByRole('button',{name:'Pass',exact:true}).click();
  const choices=page.locator('#power-response input');await expect(choices).toHaveCount(3);
  await choices.nth(0).check();await choices.nth(1).check();
  await page.getByRole('button',{name:'Confirm choice',exact:true}).click();
  await expect(page.locator('#power-response')).toBeHidden();
  await expect(page.locator('#turn-bar')).toContainText('Turn 2');
  await expect(page.locator('.player-field:not(.opponent) [data-zone=deck] .zone-label')).toContainText('48');
  await expect(page.locator('#hand .card')).toHaveCount(1);
  await page.reload();await expect(page.locator('#table')).toBeVisible();await expect(intro).toBeHidden();
  await expect(page.locator('#turn-bar')).toContainText('Turn 2');
});

test('matching alignments choose first player privately, reconnect and concede beside Leave Table',async({browser,baseURL})=>{
  const g=newGame(),sockets=new Map(),errors=[],room='d'.repeat(32);
  for(const seat of [0,1]){addPlayer(g,'secret-'+seat,seat?'Opponent':'A very long player name');act(g,seat,{type:'load',deck:practiceDeck()});}
  act(g,0,{type:'start'});
  const pages=[await browser.newPage({baseURL,viewport:{width:390,height:844}}),await browser.newPage({baseURL,viewport:{width:320,height:740}})];
  const broadcast=()=>{for(const [seat,socket] of sockets)socket.send(JSON.stringify({type:'state',seat,game:view(g,seat)}));};
  try {
    for(const [seat,page] of pages.entries()) {
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/room/*/resume',r=>r.fulfill({json:{id:room,seat}}));
      await page.routeWebSocket('**/api/room/*/socket',socket=>{sockets.set(seat,socket);socket.onMessage(message=>{if(message==='ping'){socket.send('pong');return;}try{act(g,seat,JSON.parse(message));broadcast();}catch(error){socket.send(JSON.stringify({type:'error',error:error.message}));}});socket.send(JSON.stringify({type:'state',seat,game:view(g,seat)}));});
      await page.goto('/arena/#'+room);await page.getByRole('button',{name:'Ready',exact:true}).click();
    }
    await pages[0].getByRole('button',{name:'Rock',exact:true}).click();
    await expect(pages[0].locator('#setup-bar')).toContainText('Rock locked in');
    await expect(pages[1].locator('#setup-bar')).not.toContainText('locked in');
    await pages[0].reload();await expect(pages[0].locator('#setup-bar')).toContainText('Rock locked in');
    await pages[1].getByRole('button',{name:'Rock',exact:true}).click();
    for(const page of pages)await expect(page.locator('#setup-bar')).toContainText('Round 2');
    await pages[1].getByRole('button',{name:'Paper',exact:true}).click();
    await pages[0].getByRole('button',{name:'Rock',exact:true}).click();
    for(const page of pages){await expect(page.locator('#arena-matchup')).toBeVisible();await page.locator('.matchup-skip').click();await expect(page.locator('#turn-bar')).toContainText('Opponent');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
    expect(g.turn).toBe(1);
    pages[0].once('dialog',d=>d.accept());await pages[0].getByRole('button',{name:'Concede',exact:true}).click();
    for(const page of pages)await expect(page.locator('#turn-bar')).toContainText('Opponent wins');
    expect(errors).toEqual([]);
  } finally {await Promise.all(pages.map(page=>page.close()));}
});
