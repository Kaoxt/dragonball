import {test, expect} from '@playwright/test';

test.use({viewport:{width:390, height:844}, hasTouch:true});

test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/assets/cards/**', r => r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"><rect width="1060" height="1484" fill="#803042"/></svg>'}));
});

test('swiping browses the hand while holding or tapping enlarges the chosen card', async ({page,browserName}) => {
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  const hand = page.locator('#hand'), slots = hand.locator('.hand-slot');
  await expect(slots).toHaveCount(3);
  await hand.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
  const before = await hand.evaluate(el => el.scrollLeft);
  const resting = await slots.evaluateAll(items => items.map(slot => ({
    transform:slot.firstElementChild.style.transform, stack:slot.style.zIndex
  })));
  const centers = await slots.evaluateAll(items => items.map((item, i) => {
    const rect = item.getBoundingClientRect();
    const next = items[i + 1]?.getBoundingClientRect().left ?? rect.right;
    return {x:(rect.left + next) / 2, y:rect.top + rect.height / 2};
  }));
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  for (const indices of [[0,1,2], [2,1,0]]) {
    for (const [step, i] of indices.entries()) {
      if(cdp) await cdp.send('Input.dispatchTouchEvent', {type:step ? 'touchMove' : 'touchStart', touchPoints:[centers[i]]});
      else await slots.nth(indices[0]).locator('button').dispatchEvent(step?'pointermove':'pointerdown', {pointerType:'touch',pointerId:7,isPrimary:true,button:0,buttons:1,clientX:centers[i].x,clientY:centers[i].y});
      await expect.poll(() => slots.nth(i).locator('button').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.035);
      await expect(page.locator('#arena-play-target')).toBeHidden();
    }
    if(cdp) await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    else await slots.nth(indices[0]).locator('button').dispatchEvent('pointerup',{pointerType:'touch',pointerId:7,isPrimary:true,button:0,clientX:centers[indices.at(-1)].x,clientY:centers[indices.at(-1)].y});
    await expect.poll(() => slots.evaluateAll(items => items.map(slot => ({
      transform:slot.firstElementChild.style.transform, stack:slot.style.zIndex
    })))).toEqual(resting);
    await expect(page.locator('#card-zoom')).toBeHidden();
    expect(Math.abs(await hand.evaluate(el => el.scrollLeft) - before)).toBeLessThan(2);
    await expect(slots).toHaveCount(3);
  }
  const middle = slots.nth(1).locator('button');
  const zoom = page.locator('#card-zoom');
  const touch = {pointerType:'touch',pointerId:8,isPrimary:true,button:0,clientX:centers[1].x,clientY:centers[1].y};
  if(cdp) await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[centers[1]]});
  else await middle.dispatchEvent('pointerdown', {...touch,buttons:1});
  await expect(zoom).toBeVisible();
  await expect(zoom).toHaveAccessibleName(await middle.getAttribute('title'));
  if(cdp) {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await cdp.detach();
  } else await middle.dispatchEvent('pointerup', touch);
  await expect(zoom).toBeVisible();
  await expect(hand).not.toHaveAttribute('data-hand-preview', '');
  await expect(slots).toHaveCount(3);
  await page.locator('#close-card-zoom').click();
  await page.touchscreen.tap(centers[1].x, centers[1].y);
  await expect(zoom).toBeVisible();
  await expect(zoom).toHaveAccessibleName(await middle.getAttribute('title'));
});

test('the default board lifts the selected card slightly inside the bottom fan', async ({page}) => {
  await page.goto('/arena/');
  await expect(page.locator('html')).toHaveAttribute('data-site-variant', 'v3');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  const mat = page.locator('.shared-playmat');
  const cards = mat.locator('#hand .hand-slot button');
  await expect(page.locator('#arena-matchup')).toBeHidden();
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  if (await cards.count() === 0) { await page.locator('#battle-log-toggle').click(); await page.locator('#arena-settings-tab').click(); await page.locator('#switch-seat').click(); }
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toBeVisible();
  for (const viewport of [{width:1007,height:643}, {width:390,height:844}]) {
    await page.setViewportSize(viewport);
    const layout = await mat.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll('.player-field')].map(field => {
        const opponent = field.classList.contains('opponent');
        const badge = field.querySelector('.player-badge').getBoundingClientRect();
        const deck = field.querySelector('[data-zone=deck] .life-deck-stack');
        const pile = deck.getBoundingClientRect();
        const portrait = field.querySelector('.character-avatar').getBoundingClientRect();
        const personality = field.querySelector('[data-zone=mp] .card').getBoundingClientRect();
        return {
          lifeGap:personality.left - pile.right,
          sameRow:pile.top < personality.bottom && personality.top < pile.bottom,
          edgeX:opponent ? bounds.right - badge.right : badge.left - bounds.left,
          edgeY:opponent ? badge.top - bounds.top : bounds.bottom - badge.bottom,
          portraitOverhang:opponent ? portrait.bottom - badge.bottom : badge.top - portrait.top
        };
      });
    });
    for (const side of layout) {
      expect(side.edgeX).toBeGreaterThan(0);
      expect(side.edgeX).toBeLessThan(32);
      expect(side.edgeY).toBeGreaterThan(0);
      expect(side.edgeY).toBeLessThan(32);
      expect(side.portraitOverhang).toBeGreaterThan(10);
      expect(side.sameRow).toBe(true);
      expect(side.lifeGap).toBeGreaterThanOrEqual(0);
      expect(side.lifeGap).toBeLessThan(32); // Equal dock spacing replaces the formerly tight MP gap.
    }
    await cards.first().focus();
    for (const [index, key] of ['Home', 'ArrowRight', 'End'].entries()) {
      await page.keyboard.press(key);
      await expect.poll(() => cards.nth(index).evaluate(card => {
        const hand = card.closest('#hand').getBoundingClientRect();
        const mat = card.closest('.shared-playmat').getBoundingClientRect();
        const slot = card.parentElement.getBoundingClientRect();
        const rise = (slot.top - card.getBoundingClientRect().top) / slot.width;
        return document.querySelector('#hand-preview').hidden &&
          card.getBoundingClientRect().height > slot.height && rise > .14 && rise < .24 &&
          Math.abs(hand.bottom - mat.bottom) < 16;
      })).toBe(true);
    }
  }
});

test('browsing the hand lifts a card without inspecting or playing it', async ({page,browserName}) => {
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  const hand = page.locator('#hand'), cards = hand.locator('button');
  const height = await hand.evaluate(el => el.clientHeight);
  await page.evaluate(async()=>{const {act}=await import('/game.js');const key='score-arena-session-v1';const saved=JSON.parse(sessionStorage.getItem(key));for(let i=0;i<10;i++)act(saved.game,0,{type:'draw',count:3});sessionStorage.setItem(key,JSON.stringify(saved));});
  await page.reload();
  await expect(cards).toHaveCount(33);
  expect(await hand.evaluate(el => el.clientHeight)).toBe(height);
  await cards.nth(1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cards.nth(2)).toBeFocused();
  await expect.poll(() => cards.nth(2).evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.035);
  for (const viewport of [{width:844, height:390}, {width:390, height:844}]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => cards.nth(2).evaluate(card => {
      const slot = card.parentElement.getBoundingClientRect(), fan = card.closest('#hand').getBoundingClientRect();
      return Math.abs(slot.left + slot.width / 2 - fan.left - fan.width / 2);
    })).toBeLessThan(2);
  }

  await hand.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
  const before = await hand.evaluate(el => el.scrollLeft);
  const rect = await cards.nth(2).boundingBox();
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  if(browserName==='chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x,y}]});
    for (const delta of [16, 40, 70, 100]) await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:x-delta,y}]});
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await cdp.detach();
  } else {
    // Firefox's desktop driver has no native Android touch dispatcher. Exercise
    // the same scrolling geometry with real mouse drag; compact touch logic is
    // covered above, while Chromium separately checks native touch/momentum.
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-100,y,{steps:8});await page.mouse.up();
  }
  await expect.poll(() => hand.evaluate(el => el.scrollLeft)).toBeGreaterThan(before + 35);
  await expect(page.locator('#card-zoom')).toBeHidden();
  await expect(page.locator('#arena-play-target')).toBeHidden();
  await expect(cards).toHaveCount(33);

  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Declare');
});

test('play an attack directly from the hand or use the orange combat Pass', async ({page}) => {
  await page.goto('/arena/');
  await page.evaluate(async () => {
    const {newGame,addPlayer,act} = await import('/game.js');
    const {practiceDeck} = await import('/practice-deck.js');
    const {catalog} = await import('/cards/catalog.js');
    const game = newGame();
    addPlayer(game,'a','Goku'); addPlayer(game,'b','Vegeta');
    for (let seat=0;seat<2;seat++) act(game,seat,{type:'load',deck:practiceDeck(Boolean(seat))});
    act(game,0,{type:'start'}); act(game,0,{type:'ready'}); act(game,1,{type:'ready'});
    game.phase='Combat'; game.combatActor=0;
    game.players[0].zones.hand=[{...catalog.find(card=>card.id==='frieza-005-red-energy-disk'),uid:crypto.randomUUID()}];
    sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',game,seat:0,version:1}));
  });
  await page.reload();
  const commands=page.locator('#turn-bar .turn-commands button');
  await expect(commands).toHaveCount(1);
  await expect(commands).toHaveText('Pass');
  await expect(commands).toHaveCSS('background-color','rgb(243, 102, 43)');
  const card=page.locator('#hand .card'), rect=await card.boundingBox();
  const x=rect.x+rect.width/2,y=rect.y+rect.height/3;
  await page.mouse.move(x,y);await page.mouse.down();
  const zoom=page.locator('#card-zoom');
  await expect(zoom).toBeVisible();
  await page.mouse.up();
  await expect(zoom).toHaveClass(/table-card-preview/);
  await expect(zoom).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(zoom.locator('#inspect')).toHaveText('If unblocked · 2 life cards');
  await expect(zoom.locator('#inspect :is(button,select,label,h2,.inspect-meta)')).toHaveCount(0);
  const image=await zoom.locator('#card-zoom-image').boundingBox();
  const damage=await zoom.locator('.attack-damage-preview').boundingBox();
  const close=zoom.locator('#close-card-zoom');
  const cross=await close.boundingBox();
  expect(cross.width).toBeGreaterThan(44);
  expect(Math.abs(cross.x+cross.width-image.x-image.width)).toBeLessThan(1.5);
  expect(await close.evaluate(el=>getComputedStyle(el,'::before').maskImage))
    .toBe(await page.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--nav-close-shape').trim()));
  expect(damage.y).toBeGreaterThanOrEqual(image.y+image.height-1);
  expect(damage.y+damage.height).toBeLessThan(844);
  await page.locator('#close-card-zoom').click();
  await expect(card).toHaveCount(1);
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-45,{steps:5});
  const target=page.locator('#arena-play-target');await expect(target).toBeVisible();
  await expect(target.locator('#play-target-damage')).toHaveText('If unblocked · 2 life cards');
  const drop=await target.boundingBox();
  await page.mouse.move(drop.x+drop.width/2,drop.y+drop.height/2);await page.mouse.up();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.pendingAttack?.name)).toBe('Red Energy Disk');
});

test('the hand marks only legal attacks in red while the player has combat priority', async ({page}) => {
  await page.goto('/arena/');
  await page.evaluate(async () => {
    const {newGame, addPlayer, act} = await import('/game.js');
    const {practiceDeck} = await import('/practice-deck.js');
    const {catalog} = await import('/cards/catalog.js');
    const game = newGame();
    addPlayer(game, 'a', 'Kaoxt');
    addPlayer(game, 'b', 'Opponent');
    for (const seat of [0, 1]) act(game, seat, {type:'load', deck:practiceDeck(Boolean(seat))});
    act(game, 0, {type:'start'});
    act(game, 0, {type:'ready'});
    act(game, 1, {type:'ready'});
    game.phase = 'Combat';
    game.turn = game.combatActor = 0;
    game.players[0].stages = 0;
    const card = id => ({...catalog.find(c => c.id === id), uid:crypto.randomUUID()});
    game.players[0].zones.hand = [
      card('saiyan-006-red-lunge-punch'), card('baby-072-red-headbutt'),
      card('frieza-p9-red-blocking-hand'), card('trunks-070-orange-resistance'),
      card('frieza-005-red-energy-disk')
    ];
    sessionStorage.setItem('score-arena-session-v1', JSON.stringify({kind:'practice', game, seat:0, version:1}));
  });
  await page.reload();
  const hand = page.locator('#hand');
  const attacks = hand.locator('.can-attack');
  await expect(attacks).toHaveCount(2);
  await expect(attacks.nth(0)).toHaveAccessibleName('Red Lunge Punch · Can attack');
  await expect(attacks.nth(1)).toHaveAccessibleName('Red Headbutt · Can attack');
  for (const attack of await attacks.all()) {
    const edge = await attack.evaluate(el => getComputedStyle(el, '::after').borderTopColor);
    expect(edge).toBe('rgb(255, 64, 89)');
  }
  await attacks.first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#inspect')).toHaveText('If unblocked · 1 life card');
  await page.keyboard.press('Escape');
  await attacks.first().press('Shift+Enter');
  await expect(page.locator('#combat-response')).toBeVisible();
  await expect(hand.getByRole('button', {name:'Red Headbutt', exact:true})).toHaveCount(1);
  await expect(attacks).toHaveCount(0);
});

test('discard down previews exactly the selected hand cards before confirmation', async ({page}) => {
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await page.getByRole('button', {name:'Pass', exact:true}).click();
  await page.locator('[data-confirm-turn]').click();

  const hand = page.locator('#hand [data-card]');
  const box = page.locator('#power-response.discard-target');
  const previews = box.getByRole('list', {name:'Cards selected for discard'}).getByRole('img');
  const confirm = box.getByRole('button', {name:'Confirm Discard'});
  await expect(hand).toHaveCount(3);
  const art = await hand.locator('img').evaluateAll(images => images.map(img => img.src));
  const kept = await hand.nth(1).getAttribute('data-card');
  await hand.last().scrollIntoViewIfNeeded();
  const last = await hand.last().boundingBox();
  await page.mouse.move(last.x+last.width*.7, last.y+last.height*.4);
  await page.mouse.down();
  await expect(page.locator('#card-zoom')).toBeVisible();
  await page.mouse.up();
  await page.locator('#close-card-zoom').click();
  await expect(previews).toHaveCount(0);
  await hand.nth(0).press('Enter');
  await expect(previews).toHaveCount(1);
  await expect(previews.first()).toHaveJSProperty('src', art[0]);
  await expect(confirm).toBeDisabled();
  await hand.nth(1).press('Enter');
  await expect(previews).toHaveCount(2);
  await expect(previews.nth(1)).toHaveJSProperty('src', art[1]);
  await hand.nth(1).press('Enter');
  await expect(previews).toHaveCount(1);
  await hand.nth(2).press('Enter');
  await expect(previews.nth(1)).toHaveJSProperty('src', art[2]);
  await expect(hand).toHaveCount(3);
  await confirm.click();
  await expect(box).toBeHidden();
  await expect(hand).toHaveCount(1);
  await expect(hand).toHaveAttribute('data-card', kept);
});
