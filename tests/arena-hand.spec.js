import {test, expect} from '@playwright/test';

test.use({viewport:{width:390, height:844}, hasTouch:true, reducedMotion:'reduce'});

test.beforeEach(async ({page}) => {
  await page.route('**/assets/cards/**', r => r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"><rect width="1060" height="1484" fill="#803042"/></svg>'}));
});

test('a finger can preview every card in a visible hand without opening or playing one', async ({page,browserName}) => {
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
      await expect.poll(() => slots.nth(i).locator('button').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.14);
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
  if(cdp) {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[centers[1]]});
    await page.waitForTimeout(350);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await expect(page.locator('#card-zoom')).toBeHidden();
    await expect(hand).not.toHaveAttribute('data-hand-preview', '');
    await cdp.detach();
  }
  await page.touchscreen.tap(centers[1].x, centers[1].y);
  await expect(page.locator('#card-zoom')).toBeVisible();
});

test('the default board keeps raised cards clear of the portraits above its slim corner panels', async ({page}) => {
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
        const rect = card.getBoundingClientRect(), hand = card.closest('#hand').getBoundingClientRect();
        const portrait = card.closest('.shared-playmat').querySelector('.player-field:not(.opponent) .character-avatar').getBoundingClientRect();
        return new DOMMatrix(getComputedStyle(card).transform).a > 1.14 && rect.bottom < portrait.top &&
          Math.min(rect.top - hand.top, hand.bottom - rect.bottom, rect.left - hand.left, hand.right - rect.right) >= 1;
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
  await expect.poll(() => cards.nth(2).evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.14);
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
  await expect(page.getByRole('button', {name:'Power Up', exact:true})).toBeVisible();
});
