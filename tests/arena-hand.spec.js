import {test, expect} from '@playwright/test';

test.use({viewport:{width:390, height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce'});

test('a finger can preview every card in a visible hand without opening or playing one', async ({page}) => {
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-draw-test').click();
  await page.locator('.matchup-skip').click();
  const hand = page.locator('#hand'), slots = hand.locator('.hand-slot');
  await expect(slots).toHaveCount(3);
  await hand.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
  const before = await hand.evaluate(el => el.scrollLeft);
  const centers = await slots.evaluateAll(items => items.map(item => {
    const rect = item.getBoundingClientRect();
    return {x:rect.left + rect.width / 2, y:rect.top + rect.height / 2};
  }));
  const cdp = await page.context().newCDPSession(page);
  for (const indices of [[0,1,2], [2,1,0]]) {
    for (const [step, i] of indices.entries()) {
      await cdp.send('Input.dispatchTouchEvent', {type:step ? 'touchMove' : 'touchStart', touchPoints:[centers[i]]});
      await expect.poll(() => slots.nth(i).locator('button').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.14);
      await expect(page.locator('#arena-play-target')).toBeHidden();
    }
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await expect(page.locator('#card-zoom')).toBeHidden();
    expect(Math.abs(await hand.evaluate(el => el.scrollLeft) - before)).toBeLessThan(2);
    await expect(slots).toHaveCount(3);
  }
  await cdp.detach();
  await slots.nth(1).locator('button').tap();
  await expect(page.locator('#card-zoom')).toBeVisible();
});

test('browsing the hand lifts a card without inspecting or playing it', async ({page}) => {
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-draw-test').click();
  await page.locator('.matchup-skip').click();
  const hand = page.locator('#hand'), cards = hand.locator('button');
  const height = await hand.evaluate(el => el.clientHeight);
  await page.evaluate(async()=>{const {act}=await import('/game.js');const key='score-arena-session-v1';const saved=JSON.parse(sessionStorage.getItem(key));act(saved.game,0,{type:'draw',count:3});sessionStorage.setItem(key,JSON.stringify(saved));});
  await page.reload();
  await expect(cards).toHaveCount(6);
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
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x,y}]});
  for (const delta of [16, 40, 70, 100]) {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:x-delta,y}]});
  }
  await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
  await cdp.detach();
  await expect.poll(() => hand.evaluate(el => el.scrollLeft)).toBeGreaterThan(before + 35);
  await expect(page.locator('#card-zoom')).toBeHidden();
  await expect(page.locator('#arena-play-target')).toBeHidden();
  await expect(cards).toHaveCount(6);

  await page.getByRole('button', {name:'Draw', exact:true}).click();
  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await expect(page.getByRole('button', {name:'Power Up', exact:true})).toBeVisible();
});
