import {newGame,addPlayer,act,view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
import {test,expect} from '@playwright/test';

for(const width of [320,390,844,1440])test(`matchup, scouter and automatic pass at ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:width===844?390:844});
  // CI omits the large artwork bundle. Keep native card dimensions so this
  // verifies the scouter's attachment and geometry rather than a broken image.
  await page.route('**/assets/cards/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484" viewBox="0 0 1060 1484"><rect width="1060" height="1484" fill="#20242a"/></svg>'}));
  await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
  await page.goto('/arena/');await page.selectOption('#arena-format','z');await page.locator('#practice').click();await page.locator('#start-practice-match').click();
  const intro=page.locator('#arena-matchup');await expect(intro).toBeVisible();
  await expect(intro).toContainText('Kaoxt');await expect(intro).toContainText('Computer');
  await expect(intro.locator('.matchup-portrait img')).toHaveCount(2);
  await expect(intro.locator('.matchup-portrait img').first()).toHaveAttribute('src','/arena/portraits/hd/vegeta.webp');
  expect(await page.locator('.arena-play-reveal:popover-open').count()).toBe(0);
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  await expect(intro.getByRole('button',{name:'Continue',exact:true})).toHaveCount(0);
  await expect(intro).toBeHidden();
  await page.locator('.player-field:not(.opponent) [data-zone=mp] .card').click();
  await expect(page.locator('#card-zoom .card-object > #card-zoom-scouter .personality-scouter')).toBeVisible();
  expect(await page.locator('#card-zoom-scouter').evaluate(el=>{
    const marker=el.getBoundingClientRect(),image=el.parentElement.querySelector('.card-face img').getBoundingClientRect();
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
  await expect(page.locator('#arena-sound + #concede + #report-error + .arena-fullscreen-toggle')).toBeVisible();
  const tools = await page.locator('.arena-table-tools').boundingBox();
  const toggle = await page.locator('#battle-log-toggle').boundingBox();
  expect(tools.x + tools.width).toBeLessThanOrEqual(width + 1);
  if (width <= 1000) expect(tools.x).toBeGreaterThanOrEqual(toggle.x + toggle.width);
  await expect(page.locator('#concede')).toBeEnabled();
  await expect(page.locator('#arena-stages-0 > strong')).toHaveText('10');
  await expect(page.locator('#arena-stages-1 > strong')).toHaveText('2');
  await expect(page.locator('#board .personality-scouter')).toHaveCount(2);
  await expect(page.locator('#table .arena-fullscreen-toggle')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(width===1440)await page.screenshot({path:testInfo.outputPath('arena-desktop-brushes.png'),fullPage:true});
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Declare');
  await page.getByRole('button',{name:'Pass',exact:true}).click();
  await expect(page.locator('#arena-turn-confirm')).toBeVisible();
  await page.locator('[data-cancel-turn]').click();
  await expect(page.locator('#turn-bar')).toContainText('Declare');
  await page.getByRole('button',{name:'Pass',exact:true}).click();
  await page.locator('[data-confirm-turn]').click();
  const discard=page.locator('#power-response.discard-target');
  await expect(discard).toContainText('Discard Here');
  const choices=page.locator('#hand [data-card]');await expect(choices).toHaveCount(3);
  await page.locator('#hand').scrollIntoViewIfNeeded();
  const start=await choices.first().boundingBox(), x=start.x+start.width*.25, y=start.y+start.height*.4;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-36,{steps:5});
  await expect(page.locator('.drag-ghost')).toBeVisible();
  const drop=await discard.boundingBox();
  await page.mouse.move(drop.x+drop.width/2,drop.y+drop.height/2);await page.mouse.up();
  await expect(discard).toContainText('1 of 2 selected');
  await choices.nth(1).press('Shift+Enter');
  // The shuffled practice deck has one Dragon Ball. If selected, it
  // returns to the Life Deck in addition to the rejuvenated card.
  const returnedBall=await discard.getByRole('button',{name:/Remove Namek Dragon Ball 1 from discard selection/}).count();
  await discard.getByRole('button',{name:'Confirm Discard',exact:true}).click();
  await page.getByRole('button',{name:'Rejuvenate',exact:true}).click();
  await expect(page.locator('#power-response')).toBeHidden();
  await expect(page.locator('.player-field:not(.opponent) [data-zone=deck] .zone-label')).toHaveText(String(48+returnedBall));
  await expect(page.locator('#hand .card')).toHaveCount(1);
  await page.reload();await expect(page.locator('#table')).toBeVisible();await expect(intro).toBeHidden();
  // The computer finishes its own setup, draw and planning after a reload.
  // Depending on its hand, it can challenge us or hand back the next turn.
  await expect.poll(() => page.evaluate(() => {
    const {game,seat} = JSON.parse(sessionStorage.getItem('score-arena-session-v1'));
    // Rejuvenation can return a card to the computer’s deck after the draw.
    const drew = game.log.some(entry => entry.text === game.players[1].name + ' drew 3 cards.');
    return seat === 0 && drew &&
      (game.turnNumber >= 3 || game.phase === 'Combat' || game.pendingPower?.seat === 0);
  }), {timeout:15000}).toBe(true);
});

for(const {winner,width,reduced} of [{winner:0,width:390},{winner:1,width:320},{winner:1,width:844,reduced:true}])
test(`shared coin ${winner?'tails':'heads'} at ${width}px${reduced?' with reduced motion':''}`,async({browser,baseURL},testInfo)=>{
  const g=newGame(),sockets=new Map(),errors=[],room='d'.repeat(32);
  for(const seat of [0,1]){addPlayer(g,'secret-'+seat,seat?'Opponent':'A very long player name');act(g,seat,{type:'load',deck:practiceDeck()});}
  act(g,0,{type:'start'});
  const pages=await Promise.all([0,1].map(()=>browser.newPage({baseURL,viewport:{width,height:width===844?390:844},reducedMotion:reduced?'reduce':'no-preference'})));
  const broadcast=()=>{for(const [seat,socket] of sockets)socket.send(JSON.stringify({type:'state',seat,game:view(g,seat)}));};
  try {
    for(const [seat,page] of pages.entries()) {
      await page.clock.install({time:new Date('2026-12-08T11:59:00Z')});await page.clock.pauseAt(new Date('2026-12-08T12:00:00Z'));
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/room/*/resume',r=>r.fulfill({json:{id:room,seat}}));
      await page.routeWebSocket('**/api/room/*/socket',socket=>{
        sockets.set(seat,socket);socket.onMessage(message=>{
          if(message==='ping'){socket.send('pong');return;}
          const original=crypto.getRandomValues;
          try {
            crypto.getRandomValues=array=>{array[0]=winner;return array;};
            act(g,seat,JSON.parse(message));broadcast();
          } catch(error) {socket.send(JSON.stringify({type:'error',error:error.message}));}
          finally {crypto.getRandomValues=original;}
        });socket.send(JSON.stringify({type:'state',seat,game:view(g,seat)}));
      });
      await page.goto('/arena/#'+room);await page.getByRole('button',{name:'Start',exact:true}).click();
    }
    const face=winner?'tails':'heads',name=g.players[winner].name,result={...g.firstPlayer};
    expect(g.status).toBe('playing');expect(g.turn).toBe(winner);
    for(const [seat,page] of pages.entries()) {
      const intro=page.locator('#arena-matchup'),coin=intro.locator('.matchup-coin');
      await expect(intro).toBeVisible();await expect(coin).toHaveAttribute('data-face',face);
      await expect(page.getByRole('button',{name:'Rock',exact:true})).toHaveCount(0);
      if(!reduced) {
        await expect(intro.locator('.matchup-banner > span')).toHaveText(seat?['Heads','Tails']:['Tails','Heads']);
        await page.clock.runFor(900);await expect(coin).toBeVisible();
        await expect(coin.locator('.coin-rotor')).toHaveClass(/is-flipping/);
        expect(await coin.locator('.coin-rotor').evaluate(el=>getComputedStyle(el).animationName)).toBe('arena-coin-spin');
        if(seat===0)await page.clock.runFor(2200);
        else await intro.getByRole('button',{name:'Skip animation',exact:true}).click();
      } else await expect(coin.locator('.is-flipping')).toHaveCount(0);
      await expect(coin).toHaveAttribute('data-revealed','true');
      await expect(coin.locator('.coin-result')).toHaveText(`${winner?'Tails':'Heads'} · ${name} goes first`);
      const rotation=await coin.locator('.coin-rotor').evaluate(el=>{const matrix=new DOMMatrix(getComputedStyle(el).transform);return [matrix.m11,matrix.m22,matrix.m33];});
      expect(rotation[0]).toBeCloseTo(1);expect(rotation[1]).toBeCloseTo(winner?-1:1);expect(rotation[2]).toBeCloseTo(winner?-1:1);
      expect(await coin.locator('.coin-face').first().evaluate(async el=>{
        const image=new Image();image.src=getComputedStyle(el).backgroundImage.slice(5,-2);await image.decode();return image.naturalWidth/image.naturalHeight;
      })).toBe(2);
      const bounds=await coin.boundingBox(),dialogBounds=await intro.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(dialogBounds.x);expect(bounds.x+bounds.width).toBeLessThanOrEqual(dialogBounds.x+dialogBounds.width);
      if(seat===0)await intro.screenshot({path:testInfo.outputPath(`arena-coin-${face}-${width}.png`),animations:'disabled'});
      await expect(intro.getByRole('button')).toHaveCount(0);
      await page.clock.runFor(2200);await expect(intro).toBeHidden();
      await expect(page.locator('#turn-bar')).toContainText(name);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await pages[0].reload();await expect(pages[0].locator('#table')).toBeVisible();
    await expect(pages[0].locator('#arena-matchup')).toBeHidden();expect(g.firstPlayer).toEqual(result);expect(g.turn).toBe(winner);
    await pages[0].locator('#concede').click();
    await pages[0].locator('#confirm-concede').click();
    for(const page of pages)await expect(page.locator('#turn-bar')).toContainText('Opponent wins');
    expect(errors).toEqual([]);
  } finally {await Promise.all(pages.map(page=>page.close()));}
});
