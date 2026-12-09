import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.route('**/assets/cards/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"><rect width="1060" height="1484" rx="35" fill="#873445"/><path d="M790 160h230v680H790z" fill="#151a1e"/></svg>'}));
  await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
});

for(const viewport of [{width:320,height:740},{width:390,height:844},{width:844,height:390},{width:1440,height:900}])
test(`continuous mat, brush intro and external scouter at ${viewport.width}px`,async({page},testInfo)=>{
  await page.setViewportSize(viewport);
  await page.goto('/arena/');await page.locator('#practice').click();
  await page.clock.install({time:new Date('2026-12-09T12:00:00Z')});await page.clock.pauseAt(new Date('2026-12-09T12:00:00Z'));
  await page.locator('#start-draw-test').click();await page.clock.runFor(700);
  const intro=page.locator('#arena-matchup');await expect(intro).toBeVisible();
  for(const banner of await intro.locator('.matchup-banner').all()){
    expect(await banner.evaluate(el=>getComputedStyle(el,'::before').maskImage)).toContain('navigation-title-v2-mask.svg');
  }
  await intro.screenshot({path:testInfo.outputPath(`matchup-brush-${viewport.width}.png`),animations:'disabled'});
  for(const name of await intro.locator('.matchup-banner strong').all()){
    expect(await name.evaluate(el=>el.clientHeight>=parseFloat(getComputedStyle(el).fontSize))).toBe(true);
  }
  await page.locator('.matchup-skip').click();await page.clock.resume();
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  const mat=page.locator('.shared-playmat'),hand=page.locator('#hand');
  await expect(mat.locator('#hand .card')).toHaveCount(3);
  const m=await mat.boundingBox(),h=await hand.boundingBox();
  expect(h.y+h.height).toBeLessThan(m.y+m.height);
  expect(h.x).toBeGreaterThanOrEqual(m.x);
  expect(h.x+h.width).toBeLessThanOrEqual(m.x+m.width+1);
  expect(await mat.evaluate(el=>getComputedStyle(el,'::before').transform)).not.toBe('none');
  expect(await page.locator('.empty-cover').first().evaluate(el=>getComputedStyle(el).borderStyle)).toBe('solid');
  for(const badge of await page.locator('.player-badge').all()){
    expect(await badge.evaluate(el=>parseFloat(getComputedStyle(el,'::before').width)-el.clientWidth)).toBeGreaterThanOrEqual(25);
  }
  for(const pointer of await page.locator('#board .scouter-pointer').all()){
    expect(await pointer.evaluate(el=>el.getBoundingClientRect().left>el.closest('.card').getBoundingClientRect().right)).toBe(true);
    expect(await pointer.evaluate(el=>getComputedStyle(el.closest('.card')).overflow)).toBe('visible');
  }
  await mat.screenshot({path:testInfo.outputPath(`playmat-${viewport.width}.png`)});
  await page.locator('.player-field:not(.opponent) [data-zone=mp] .card').click();
  const scouter=page.locator('#card-zoom .card-object > #card-zoom-scouter');
  await expect(scouter.locator('.scouter-pointer')).toBeVisible();
  expect(await scouter.locator('.scouter-pointer').evaluate(el=>el.getBoundingClientRect().left>el.closest('.card-object').querySelector('img').getBoundingClientRect().right)).toBe(true);
  await page.getByRole('button',{name:'Close enlarged card',exact:true}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('desktop hover, fine wheel, keyboard and large hands stay responsive without playing cards',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');await page.locator('#practice').click();await page.locator('#start-draw-test').click();await page.locator('.matchup-skip').click();
  await page.evaluate(async()=>{
    const {act}=await import('/game.js');const key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key));
    for(let i=0;i<7;i++)act(saved.game,0,{type:'draw',count:3});sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();const hand=page.locator('#hand'),cards=hand.locator('.card');await expect(cards).toHaveCount(24);
  await hand.scrollIntoViewIfNeeded();
  await cards.nth(12).focus();await page.keyboard.press('ArrowRight');await expect(cards.nth(13)).toBeFocused();
  const slot=hand.locator('.hand-slot').nth(12),box=await slot.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await expect.poll(()=>cards.nth(12).evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.14);
  const before=await hand.evaluate(el=>el.scrollLeft);
  for(let i=0;i<8;i++)await page.mouse.wheel(0,8);
  await expect.poll(()=>hand.evaluate(el=>el.scrollLeft)).toBeGreaterThan(before+20);
  expect(await hand.locator('[data-hand-near]').count()).toBeLessThan(24);
  await cards.nth(13).focus();await page.keyboard.press('Home');await expect(cards.first()).toBeFocused();
  await expect.poll(()=>hand.evaluate(el=>el.scrollLeft)).toBeLessThan(2);
  await page.keyboard.press('End');await expect(cards.last()).toBeFocused();
  await expect.poll(()=>cards.last().evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.14);
  await expect(page.locator('#card-zoom')).toBeHidden();await expect(page.locator('#arena-play-target')).toBeHidden();await expect(cards).toHaveCount(24);
});
