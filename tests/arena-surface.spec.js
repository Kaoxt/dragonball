import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.route('**/assets/cards/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"><rect width="1060" height="1484" rx="35" fill="#873445"/><path d="M790 160h230v680H790z" fill="#151a1e"/></svg>'}));
  await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
});

for(const width of [390,1440])test(`only the current navigation link is underlined at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/arena/');
  const nav=page.locator('#site-navigation');
  const underlines=()=>nav.locator('a:has(>.nav-wordmark)').evaluateAll(links=>links
    .filter(link=>getComputedStyle(link,'::after').content!=='none')
    .map(link=>link.getAttribute('aria-label')));
  if(width===390)await page.locator('#nav-toggle').click();
  const cards=nav.getByRole('link',{name:'Cards',exact:true});
  await cards.hover();
  await cards.focus();
  await expect.poll(underlines).toEqual(['Arena']);
  await cards.press('Enter');
  await page.waitForURL('**/cards/',{waitUntil:'load'});
  await expect(nav.locator('a[aria-label=Circuit]')).toHaveCount(1);
  await expect(nav.locator('[aria-current=page]')).toHaveAttribute('aria-label','Cards');
  if(width===390)await page.locator('#nav-toggle').click();
  await nav.getByRole('link',{name:'Circuit',exact:true}).focus();
  await expect.poll(underlines).toEqual(['Cards']);
});

for(const viewport of [{width:320,height:740},{width:390,height:844},{width:440,height:858},{width:844,height:390},{width:1440,height:900}])
test(`continuous mat, brush intro and external scouter at ${viewport.width}px`,async({page},testInfo)=>{
  await page.setViewportSize(viewport);
  await page.goto('/arena/');await page.selectOption('#arena-format','z');await page.locator('#practice').click();
  await page.clock.install({time:new Date('2026-12-09T11:59:00Z')});await page.clock.pauseAt(new Date('2026-12-09T12:00:00Z'));
  await page.locator('#start-practice-match').click();await page.clock.runFor(700);
  const intro=page.locator('#arena-matchup');await expect(intro).toBeVisible();
  const introBounds = await intro.boundingBox(), matBounds = await page.locator('.shared-playmat').boundingBox();
  for (const key of ['x','y','width','height']) expect(Math.abs(introBounds[key]-matBounds[key])).toBeLessThan(2);
  for(const banner of await intro.locator('.matchup-banner').all()){
    expect(await banner.evaluate(el=>getComputedStyle(el,'::after').maskImage)).toContain('matchup-purple.webp');
    expect(await banner.evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
    expect(await banner.evaluate(el=>getComputedStyle(el,'::after').backgroundImage)).toContain(await banner.evaluate(el=>el.classList.contains('matchup-self')?'rgb(22, 89, 201)':'rgb(197, 27, 50)'));
    const avatar=banner.locator('.character-avatar');
    expect(await avatar.evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
    expect(await avatar.evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
  }
  await intro.screenshot({path:testInfo.outputPath(`matchup-brush-${viewport.width}.png`),animations:'disabled'});
  for(const [i,name] of (await intro.locator('.matchup-banner strong').all()).entries()){
    const barName=page.locator('.player-badge .player-name').nth(i);
    await expect(name).toHaveCSS('text-transform','none');
    expect(await name.innerText()).toBe(i===0?'Computer':'Kaoxt');
    const type=el=>{const s=getComputedStyle(el);return [s.fontFamily,s.fontWeight,s.fontStyle,s.letterSpacing]};
    expect(await name.evaluate(type)).toEqual(await barName.evaluate(type));
    await expect(name).toHaveCSS('font-family',/^["']?Teko/);
    await expect(name).toHaveCSS('font-style','normal');
    await expect(name).toHaveCSS('-webkit-text-stroke-width','0px');
    const labelShadow=await intro.locator('.matchup-banner > span').nth(i).evaluate(el=>getComputedStyle(el).textShadow);
    expect(labelShadow).not.toBe('none');
    await expect(name).toHaveCSS('text-shadow',labelShadow);
    expect(await page.evaluate(()=>document.fonts.check('600 17px Teko'))).toBe(true);
    await expect(name).toHaveCSS('color','rgb(255, 255, 255)');
    expect(await name.evaluate(el=>Math.abs(el.clientHeight-parseFloat(getComputedStyle(el).lineHeight)))).toBeLessThan(1);
  }
  await page.clock.runFor(2500);await expect(intro).toBeHidden();await page.clock.resume();
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  const mat=page.locator('.shared-playmat'),hand=page.locator('#hand');
  await expect(mat.locator('#hand .card')).toHaveCount(3);
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
  const m=await mat.boundingBox(),h=await hand.boundingBox();
  expect(h.y+h.height).toBeLessThan(m.y+m.height);
  expect(h.x).toBeGreaterThanOrEqual(m.x);
  expect(h.x+h.width).toBeLessThanOrEqual(m.x+m.width+1);
  expect(await mat.evaluate(el=>getComputedStyle(el,'::after').backgroundImage)).toContain('oxblood-mat.webp');
  expect(await page.locator('.empty-cover').first().evaluate(el=>getComputedStyle(el).borderStyle)).toBe('solid');
  await expect(page.locator('#hand-title')).toHaveCount(0);
  await expect(page.locator('.arena-dock .zone-label')).toHaveCount(6);
  for(const count of await page.locator('.arena-dock .zone-label').all()){
    await expect(count).toHaveText(/^\d+$/);
    expect(await count.evaluate(el=>getComputedStyle(el).fontFamily)).toContain('Arena Battle Numerals');
  }
  await expect(mat.locator('[data-zone=deck] [data-pile-count]:visible')).toHaveText(['50','47']);
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.fonts.check('20px "Arena Battle Numerals"'))).toBe(true);
  await expect(page.locator('[id^=arena-level-]')).toHaveCount(0);
  for(const badge of await page.locator('.player-badge').all()){
    await expect(badge.locator('.hand-size')).toHaveText(/^\d+$/);
    await expect(badge.locator('.hand-count-icon')).toBeVisible();
    await expect(badge.locator('.anger-readout')).toHaveText(/^\d+$/);
    const b=await badge.boundingBox(),stats=await badge.locator('.badge-stats').boundingBox();
    expect(b.height).toBeLessThanOrEqual(viewport.width<=440?35:43);
    expect(await badge.locator('.player-name').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeLessThanOrEqual(viewport.width<=440?17:22);
    expect(stats.x-b.x).toBeGreaterThanOrEqual(11);
    expect(b.x+b.width-stats.x-stats.width).toBeGreaterThanOrEqual(11);
    const rim=await mat.evaluate(el=>parseFloat(getComputedStyle(el,'::after').bottom));
    const opponent=await badge.evaluate(el=>el.closest('.player-field').classList.contains('opponent'));
    if(!opponent){
      const portrait=await badge.locator('.character-avatar').boundingBox();
      expect(h.x>=b.x+b.width || h.y+h.height<=Math.min(b.y,portrait.y)+1).toBe(true);
      if(viewport.width===440) expect(h.x).toBeGreaterThan(b.x+b.width);
    }
    const frame=await mat.boundingBox();
    const horizontal=opponent?frame.x+frame.width-b.x-b.width:b.x-frame.x;
    const vertical=opponent?b.y-frame.y:frame.y+frame.height-b.y-b.height;
    expect(Math.abs(horizontal-rim)).toBeLessThan(1);
    expect(Math.abs(vertical-rim)).toBeLessThan(1);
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

test('level arrows browse either MP stack outside the card without changing the match',async({page})=>{
  await page.goto('/arena/');
  await page.locator('#practice').click();
  const dialog=page.locator('#card-zoom'), art=dialog.locator('#card-zoom-image');
  const previous=dialog.getByRole('button',{name:'Previous level'});
  const next=dialog.getByRole('button',{name:'Next level'});
  const saved=()=>page.evaluate(()=>sessionStorage.getItem('score-arena-session-v1'));
  const before=await saved();
  for(const [owner,width] of [[0,320],[1,1440]]){
    await page.setViewportSize({width,height:844});
    await page.locator('#board [data-card^="'+owner+':mp:"]').click();
    await expect(previous).toBeDisabled();
    await expect(dialog.locator('.personality-scouter')).toBeVisible();
    await next.click();
    await expect(dialog).toHaveAccessibleName(/Level 2 of 4/);
    await expect(art).toHaveAttribute('src',owner ? /saiyan-174-vegeta/ : /saiyan-159-goku/);
    await expect(dialog.locator('.personality-scouter,[data-card-action]')).toHaveCount(0);
    const [left,card,right]=await Promise.all([previous,art,next].map(el=>el.boundingBox()));
    expect(left.x).toBeGreaterThanOrEqual(0);
    expect(left.x+left.width).toBeLessThanOrEqual(card.x);
    expect(right.x).toBeGreaterThanOrEqual(card.x+card.width);
    expect(right.x+right.width).toBeLessThanOrEqual(width);
    await next.press('ArrowRight');
    await next.click();
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(dialog).toHaveAccessibleName(/Level 3 of 4/);
    await dialog.getByRole('button',{name:'View All Levels'}).click();
    await page.locator('#pile-dialog [data-mp-preview="'+owner+':0"]').click();
    await expect(previous).toBeDisabled();
    await expect(dialog.locator('.personality-scouter')).toBeVisible();
    await page.locator('#close-card-zoom').click();
  }
  expect(await saved()).toBe(before);
  await page.locator('#board [data-card^="0:mastery:"]').click();
  await expect(dialog.locator('.level-arrow:visible')).toHaveCount(0);
});

// The lobby can shift as Firefox finishes loading fonts and the profile.
// Activate the focused button and wait for the saved table before inspecting it.
async function openPracticeTable(page) {
  await page.goto('/arena/');
  await page.selectOption('#arena-format','z');
  await page.locator('#practice').press('Enter');
  await expect(page.locator('#start-practice-match')).toBeVisible();
}

for(const width of [390,1440])test(`scouter follows the displayed Score and V3 artwork on the mat and in zoom at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await openPracticeTable(page);
  await page.evaluate(async()=>{
    const {catalog}=await import('/cards/catalog.js');
    const key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key));
    const [self,opponent]=saved.game.players;
    self.stages=10;
    const gt=catalog.find(c=>c.id==='baby-101-baby-gohan');
    opponent.personalities[0]={...gt,uid:crypto.randomUUID(),maxStages:16};
    opponent.stages=16;
    sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();
  const goku=page.locator('#board [data-card^="0:mp:"]'),gt=page.locator('#board [data-card^="1:mp:"]');
  const zoom=page.locator('#card-zoom .card-object');
  // Compare painted coordinates in the card's own frame, before board perspective or zoom tilt.
  async function checkRow(container,art,stages,centerX,centerY,boxWidth,boxHeight){
    await expect(container.locator('img').first()).toHaveAttribute('src',art);
    const svg=container.locator('.personality-scouter');
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAttribute('aria-label',new RegExp('Scouter: '+stages+' stages'));
    const row=await svg.evaluate(el=>{
      const box=el.querySelector('.scouter-row').getBBox(),pointer=el.querySelector('.scouter-pointer').getBBox();
      const {width,height}=el.viewBox.baseVal;
      return {x:(box.x+box.width/2)*1060/width,y:(box.y+box.height/2)*1484/height,
        width:box.width*1060/width,height:box.height*1484/height,pointerY:(pointer.y+pointer.height/2)*1484/height};
    });
    expect(Math.abs(row.x-centerX)).toBeLessThan(5);
    expect(Math.abs(row.y-centerY)).toBeLessThan(4);
    expect(Math.abs(row.width-boxWidth)).toBeLessThan(5);
    expect(Math.abs(row.height-boxHeight)).toBeLessThan(4);
    expect(row.pointerY).toBeCloseTo(row.y,1);
  }
  const changeView=view=>page.evaluate(view=>{
    document.documentElement.dataset.cardView=view;
    window.dispatchEvent(new Event('dragon:card-view-change'));
  },view);
  await goku.click();
  for(const view of ['classic','v3']){
    await changeView(view);
    for(const container of [goku,zoom]){
      if(view==='classic')await checkRow(container,/\/restored\/saiyan-158-goku/,10,894,190,216,82);
      else await checkRow(container,/\/cards\/saiyan-158-goku/,10,930,176,226,54);
    }
  }
  await page.locator('#close-card-zoom').click();
  await gt.click();
  await changeView('classic');
  // No Score restoration exists for this 17-row card. Its V3 rail must stay in place.
  for(const container of [gt,zoom])await checkRow(container,/\/cards\/baby-101-baby-gohan/,16,930,167,226,36);
});

test('phase and combat banners share one size and stay centered on the field divider',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await openPracticeTable(page);
  for(const [width,height] of [[320,740],[575,1024],[844,390],[1440,900]]){
    await page.setViewportSize({width,height});
    const {seam,banners}=await page.evaluate(async()=>{
      const {setupTurnNotices}=await import('/arena-turn-flow.js');
      const notices=setupTurnNotices(()=>null);
      let game={status:'playing',matchId:'layout',turn:0,turnNumber:1,version:0,phase:'Draw',
        players:[{name:'Player'},{name:'Opponent'}]};
      const sync=patch=>{
        game={...game,...patch,version:game.version+1};
        notices.sync(game,0);
        notices.presentPhase();
      };
      const measure=element=>{
        const {x,y,width,height}=element.getBoundingClientRect();
        return {cx:x+width/2,cy:y+height/2,width,height};
      };
      const seam=measure(document.querySelector('.mat-controls'));
      const banners=[];
      const capture=()=>{
        const notice=document.querySelector(':is(#arena-phase-notice,#arena-combat-notice):not([hidden])');
        const title=notice.querySelector('strong');
        banners.push({art:measure(notice.querySelector('svg,.combat-notice-stamp')),
          title:measure(title),font:getComputedStyle(title).fontSize});
      };
      sync({});
      sync({phase:'Planning'});capture();
      sync({phase:'Power Up'});capture();
      sync({phase:'Declare'});
      sync({phase:'Combat',combatDeclared:true});capture();
      notices.reset();
      sync({});
      sync({lastPlay:{version:game.version+1,uid:'energy',cue:{kind:'attack'}},
        pendingAttack:{uid:'energy',owner:0,from:'hand',label:'Energy attack',name:'A long attack name that wraps on narrow screens'}});
      capture();
      notices.reset();
      return {seam,banners};
    });
    expect(banners[0].art.width).toBeGreaterThan(0);
    for(const {art,title,font} of banners){
      for(const box of [art,title]){
        expect(Math.abs(box.cx-seam.cx)).toBeLessThan(1);
        expect(Math.abs(box.cy-seam.cy)).toBeLessThan(1);
      }
      expect(art.width).toBeCloseTo(banners[0].art.width,0);
      expect(art.height).toBeCloseTo(banners[0].art.height,0);
      expect(font).toBe(banners[0].font);
    }
  }
});

for(const width of [390,844,1440])test(`phase titles follow the draw and leave controls and Life Deck counts clear at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:width===844?390:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  await openPracticeTable(page);
  const counts=page.locator('[data-zone=deck] [data-pile-count]:visible');
  await expect(counts).toHaveText(['50','50']);
  const notice=page.locator('#arena-phase-notice');
  await page.clock.install({time:new Date('2026-12-09T11:59:00Z')});
  await page.clock.pauseAt(new Date('2026-12-09T12:00:00Z'));
  await page.locator('#start-practice-match').click();
  await page.clock.runFor(1500);
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Planning');
  await expect(counts).toHaveText(['50','47']);
  await expect(notice).toBeHidden();
  await page.clock.runFor(600);
  await expect(notice).toHaveText('Planning Phase');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveCSS('animation-name','none');
  await expect(notice.locator('.phase-planning')).toBeVisible();
  await expect(notice.locator('.phase-power')).toBeHidden();
  const title=await notice.locator('strong').boundingBox();
  for(const target of [...await counts.all(),page.locator('.turn-commands')]){
    const box=await target.boundingBox();
    expect(title.x+title.width<=box.x || box.x+box.width<=title.x ||
      title.y+title.height<=box.y || box.y+box.height<=title.y).toBe(true);
  }
  await page.clock.runFor(1000);
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Planning');
  await expect(notice).toBeHidden();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#turn-bar button').click();
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText('Power Up');
  await expect(notice.locator('.phase-power')).toBeVisible();
  await expect(notice.locator('.phase-planning')).toBeHidden();
  await expect(notice).toHaveCSS('animation-name','phase-stamp');
  await page.clock.runFor(1000);
  await expect(notice).toBeHidden();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Declare');
  await expect(counts).toHaveText(['50','47']);
});

test('desktop hover, fine wheel, keyboard and large hands stay responsive without playing cards',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await openPracticeTable(page);
  await page.locator('#start-practice-match').click();await expect(page.locator('#arena-matchup')).toBeHidden();
  await expect(page.locator('#hand .card')).toHaveCount(3);
  await page.evaluate(async()=>{
    const {act}=await import('/game.js');const key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key));
    for(let i=0;i<12;i++)act(saved.game,0,{type:'draw',count:3});sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();const hand=page.locator('#hand'),cards=hand.locator('.card');await expect(cards).toHaveCount(39);
  await hand.scrollIntoViewIfNeeded();
  await cards.nth(12).focus();await page.keyboard.press('ArrowRight');await expect(cards.nth(13)).toBeFocused();
  const slot=hand.locator('.hand-slot').nth(12),box=await slot.boundingBox();
  const next = await hand.locator('.hand-slot').nth(13).boundingBox();
  await page.mouse.move((box.x+next.x)/2,box.y+box.height/2);
  await expect.poll(()=>cards.nth(12).evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.035);
  const before=await hand.evaluate(el=>el.scrollLeft);
  for(let i=0;i<8;i++)await page.mouse.wheel(0,8);
  await expect.poll(()=>hand.evaluate(el=>el.scrollLeft)).toBeGreaterThan(before+20);
  expect(await hand.locator('[data-hand-near]').count()).toBeLessThan(39);
  await cards.nth(13).focus();await page.keyboard.press('Home');await expect(cards.first()).toBeFocused();
  await expect.poll(()=>hand.evaluate(el=>el.scrollLeft)).toBeLessThan(2);
  await page.keyboard.press('End');await expect(cards.last()).toBeFocused();
  await expect.poll(()=>cards.last().evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBeGreaterThan(1.035);
  await expect(page.locator('#card-zoom')).toBeHidden();await expect(page.locator('#arena-play-target')).toBeHidden();await expect(cards).toHaveCount(39);
});

for(const viewport of [{width:320,height:740},{width:390,height:844},{width:844,height:390},{width:1440,height:900}])
test(`deliberate play target, compact log and controls at ${viewport.width}px`,async({page},testInfo)=>{
  await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');await page.selectOption('#arena-format','z');await page.locator('#practice').press('Enter');await page.locator('#start-practice-match').click();await expect(page.locator('#arena-matchup')).toBeHidden();
  await expect(page.locator('#hand .card')).toHaveCount(3);
  await expect(page.locator('#turn-bar')).toContainText('Planning');
  await page.evaluate(async()=>{
    const {catalog}=await import('/cards/catalog.js'), key='score-arena-session-v1', saved=JSON.parse(sessionStorage.getItem(key));
    saved.game.players[0].zones.hand=Array.from({length:3},()=>({...catalog.find(c=>c.id==='frieza-013-empowerment'),uid:crypto.randomUUID()}));
    sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();await expect(page.locator('#hand .card')).toHaveCount(3);
  await expect(page.locator('.player-field:not(.opponent) .player-badge #arena-anger-0 > strong')).toHaveText('0');
  const handLabel=page.locator('.player-field:not(.opponent) .hand-size');
  expect(await handLabel.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
  expect(Number(await handLabel.evaluate(el=>getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const hand=page.locator('#hand'),card=hand.locator('.card').nth(1),target=page.locator('#arena-play-target');
  const beginDrag=async()=>{
    await hand.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
    const r=await card.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-45,{steps:5});
    await expect(target).toBeVisible();
    // The floating card must follow the pointer even when a later theme stylesheet applies.
    const ghost=page.locator('.drag-ghost');
    await expect.poll(()=>ghost.evaluate((el,point)=>{
      const bounds=el.getBoundingClientRect();
      return Math.hypot(bounds.x+bounds.width/2-point.x,bounds.y+bounds.height/2-point.y);
    },{x,y:y-45})).toBeLessThan(3);
    return target.boundingBox();
  };
  let box=await beginDrag(),handBox=await hand.boundingBox();
  expect(box.y+box.height).toBeLessThanOrEqual(handBox.y-12);
  expect(box.width).toBeLessThanOrEqual(620.1);expect(box.height).toBeLessThanOrEqual(340.1);
  const handRow=await page.locator('.player-hand').boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(Math.min(620,handRow.width)-1);
  expect(Math.abs(box.x+box.width/2-handRow.x-handRow.width/2)).toBeLessThan(1);
  expect(box.height).toBeGreaterThan(viewport.height>420?190:120);
  expect(box.x).toBeGreaterThanOrEqual(16);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width-15);
  await expect(target).toHaveText('Play Here');await expect(target.locator('svg')).toBeVisible();
  expect(await target.evaluate(el=>getComputedStyle(el,'::before').animationName)).toBe('play-target-pulse');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:4});await expect(target).toHaveClass(/is-ready/);
  await page.screenshot({path:testInfo.outputPath(`play-target-${viewport.width}.png`)});
  await page.mouse.move(box.x+box.width/2,box.y+box.height+20,{steps:4});await expect(target).not.toHaveClass(/is-ready/);
  await page.mouse.up();await expect(target).toBeHidden();await expect(page.locator('.drag-ghost')).toHaveCount(0);
  await expect(hand.locator('.card')).toHaveCount(3);await expect(page.locator('#card-zoom')).toBeHidden();
  box=await beginDrag();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:4});await page.mouse.up();
  await expect(hand.locator('.card')).toHaveCount(2);
  await expect(page.locator('#arena-play-reveal')).toBeHidden();
  const played=page.locator('.player-field:not(.opponent) .free-table .card');await expect(played).toHaveCount(1);
  const playedBox=await played.boundingBox(),dock=await page.locator('.player-field:not(.opponent) .arena-dock').boundingBox();
  expect(dock.y-playedBox.y-playedBox.height).toBeGreaterThanOrEqual(18);
  await page.locator('#battle-log-toggle').click();
  const row=page.locator('#log .battle-entry').filter({hasText:'played Empowerment'});
  await expect(row).toHaveCount(1);await expect(row.locator('.battle-entry-art')).toHaveCount(1);
  await expect(row.locator('.battle-entry-heading strong')).toHaveText('Kaoxt');
  await page.locator('#battle-log-content').screenshot({path:testInfo.outputPath(`compact-log-${viewport.width}.png`)});
  await page.locator('#battle-log-toggle').click();
  await page.locator('.player-field:not(.opponent) [data-zone=mastery] .card').click();
  const preview=page.locator('#card-zoom');await expect(preview).toBeVisible();
  expect(await preview.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  await expect(preview.getByRole('button',{name:'Use Mastery Power',exact:true})).toHaveCount(0);
  const close=preview.getByRole('button',{name:'Close enlarged card'});
  const closeBox=await close.boundingBox(),art=await preview.locator('#card-zoom-image').boundingBox();
  expect(closeBox.width).toBeGreaterThan(44);
  expect(Math.abs(closeBox.x+closeBox.width-art.x-art.width)).toBeLessThan(1.5);
  await expect(close).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(preview).toHaveCSS('scrollbar-width','none');
  const closeMask=await close.evaluate(el=>getComputedStyle(el,'::before').maskImage);
  expect(closeMask).toBe(await page.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--nav-close-shape').trim()));
  await preview.screenshot({path:testInfo.outputPath(`mastery-clean-${viewport.width}.png`)});
  await page.locator('#close-card-zoom').click();
  const full=page.locator('#table .arena-fullscreen-toggle'),f=await full.boundingBox(),icon=await full.locator('svg').boundingBox();
  await expect(full).toHaveAccessibleName('Full Screen');
  await expect(full.locator('svg')).toBeVisible();
  if(viewport.width>=380){
    expect(icon.x + icon.width).toBeLessThan((await full.locator('.fullscreen-label').boundingBox()).x);
  }
  expect(Math.abs(f.y+f.height/2-icon.y-icon.height/2)).toBeLessThan(1);
  await full.click();await expect(full).toHaveAttribute('aria-pressed','true');
  await full.click();await expect(full).toHaveAttribute('aria-pressed','false');
});

test('Sensei setup offers an explicit swap or skip and preserves Piccolo choices',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');await page.locator('#practice').click();
  const prepare=async(piccolo=false)=>{
    const result=await page.evaluate(async piccolo=>{
      const {newGame,addPlayer,act}=await import('/game.js');
      const {practiceDeck}=await import('/practice-deck.js');
      const {catalog}=await import('/cards/catalog.js');
      const g=newGame();addPlayer(g,'self','Kaoxt');addPlayer(g,'other','Practice opponent');
      const deck=practiceDeck();
      deck.senseiDeck=catalog.filter(c=>c.type==='Setup'&&c.style==='Red').slice(0,2).map(c=>({id:c.id}));
      if(deck.senseiDeck.length<2)deck.senseiDeck=catalog.filter(c=>c.type==='Setup').slice(0,2).map(c=>({id:c.id}));
      if(piccolo)deck.sensei={id:'kid-buu-125-piccolo-sensei'};
      act(g,0,{type:'load',deck});act(g,1,{type:'load',deck:practiceDeck(true)});act(g,0,{type:'start'});
      const key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key));saved.game=g;saved.seat=0;sessionStorage.setItem(key,JSON.stringify(saved));
      return {before:g.players[0].zones.deck.map(c=>c.id),side:g.players[0].zones.senseiDeck.map(c=>c.id)};
    },piccolo);
    await page.reload();return result;
  };
  const before=await prepare(),dialog=page.locator('#sensei-setup');
  await expect(page.locator('#start-practice-match')).toHaveCount(0);
  await page.getByRole('button',{name:'Choose Sensei Cards',exact:true}).click();
  await expect(dialog).toBeVisible();await expect(dialog.locator('[data-confirm-sensei]')).toBeDisabled();
  await expect(page.locator('#sensei-outgoing')).toBeHidden();
  await dialog.locator('#sensei-setup-cards input').first().check();
  await expect(dialog.locator('[data-confirm-sensei]')).toBeEnabled();
  await dialog.screenshot({path:testInfo.outputPath('sensei-setup-mobile.png')});
  await dialog.getByRole('button',{name:'Swap Selected Cards',exact:true}).click();
  await expect(dialog).toBeHidden();
  const swapped=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0]);
  expect(swapped.zones.deck).toHaveLength(before.before.length);
  expect(swapped.zones.senseiDeck.map(c=>c.id)).toEqual([before.side[1],before.before[0]]);
  expect(swapped.senseiSwapped).toBe(true);expect(swapped.ready).toBeFalsy();
  await expect(page.getByRole('button',{name:'Choose Sensei Cards',exact:true})).toHaveCount(0);

  const skip=await prepare();
  await page.getByRole('button',{name:'Choose Sensei Cards',exact:true}).click();
  await dialog.getByRole('button',{name:'Skip Swaps & Start',exact:true}).click();
  const skipped=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0]);
  expect(skipped.ready).toBe(true);expect(skipped.zones.deck.map(c=>c.id)).toEqual(skip.before);
  expect(skipped.zones.senseiDeck.map(c=>c.id)).toEqual(skip.side);

  await prepare(true);await page.getByRole('button',{name:'Choose Sensei Cards',exact:true}).click();
  await expect(page.locator('#sensei-outgoing')).toBeVisible();
  await dialog.locator('#sensei-setup-cards input').first().check();
  await expect(dialog.locator('[data-confirm-sensei]')).toBeDisabled();
  const outgoing=dialog.locator('#sensei-outgoing-cards input').last(),uid=await outgoing.inputValue();
  await outgoing.check();await expect(dialog.locator('[data-confirm-sensei]')).toBeEnabled();
  await dialog.getByRole('button',{name:'Swap Selected Cards',exact:true}).click();
  const chosen=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0]);
  expect(chosen.zones.senseiDeck.some(c=>c.uid===uid)).toBe(true);
});

test('Playtest loads two independent My Decks and keeps the computer deck through refresh',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {playtestDeck}=await import('../public/practice-deck.js');
  const mine={...playtestDeck(),id:'mine',name:'Goku Red',avatarId:'goku-ssj-gt',createdAt:'2026-04-21',senseiDeck:[]};
  const opponent={...playtestDeck(true),id:'cpu',name:'Vegeta Red',avatarId:'vegeta-ssj-z',createdAt:'2026-01-01',updatedAt:'2026-05-03',advancement:'discard',senseiDeck:[{id:'frieza-013-empowerment'}]};
  opponent.cards[0].qty=2;
  await page.route('**/api/decks',r=>r.fulfill({json:{data:{active:'mine',decks:[mine,opponent]}}}));
  await page.goto('/arena/');
  await page.selectOption('#arena-format','z');
  const own=page.locator('#lobby-deck'),cpu=page.getByRole('combobox',{name:'Computer deck',exact:true});
  await expect(own.locator('option')).toHaveText(['Vegeta Red','Goku Red','Practice Deck','Import Deck…']);
  await expect(own).toHaveValue('cpu');
  await expect(cpu).toHaveValue('@practice');
  await own.selectOption('mine');
  await own.selectOption('@import');
  await page.locator('#close-deck').click();
  await expect(own).toHaveValue('mine');
  await expect(cpu.locator('option')).toHaveText(['Vegeta Red','Goku Red','Vegeta · Practice Deck']);
  await cpu.selectOption('cpu');
  await expect(page.locator('#computer-deck-status')).toContainText('49 Life Deck cards');
  const refreshed=page.waitForResponse('**/api/decks');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await refreshed;
  await expect(page.locator('#lobby-deck-status')).toBeHidden();
  await expect(own).toHaveValue('mine');
  await expect(cpu).toHaveValue('cpu');
  await page.locator('#practice').click();
  await expect(page.locator('#start-practice-match')).toBeVisible();
  const game=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game);
  const loaded=await game();
  expect(loaded.computerSeat).toBe(1);
  expect(loaded.players.map(p=>p.zones.deck.length)).toEqual([50,49]);
  expect(loaded.players.map(p=>p.advancement)).toEqual(['anger','discard']);
  expect(loaded.players.map(p=>p.avatarId)).toEqual([mine.avatarId,opponent.avatarId]);
  expect(loaded.players[1].alignment).toBe('villain');
  expect(loaded.players[1].zones.deck.map(c=>c.id).sort()).toEqual(opponent.cards.flatMap(c=>Array(c.qty||1).fill(c.id)).sort());
  await page.reload();
  await page.locator('#start-practice-match').click();
  for (const [side,deck] of [['self',mine],['opponent',opponent]]) {
    const image=page.locator(`#arena-matchup .matchup-${side} .player-avatar`);
    await expect(image).toHaveAttribute('src',`/arena/portraits/hd/${deck.avatarId}.webp`);
    expect(await image.evaluate(async img=>{await img.decode();return img.naturalWidth;})).toBeGreaterThanOrEqual(512);
    const field=page.locator(side==='self'?'.player-field:not(.opponent)':'.player-field.opponent');
    await expect(field.locator('.player-avatar')).toHaveAttribute('src',`/arena/portraits/${deck.avatarId}.webp`);
  }
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Planning');
  const playing=await game();
  expect(playing.players[1].zones.senseiDeck.map(c=>c.id)).toEqual(['frieza-013-empowerment']);
  expect(playing.players[1].zones.deck).toEqual(loaded.players[1].zones.deck);
});

test('guest Playtest rejects incomplete opponent decks and supports a mirror match',async({page})=>{
  await page.route('**/api/decks',r=>r.fulfill({status:401,json:{error:'Sign in required'}}));
  await page.goto('/arena/');
  const saved=await page.evaluate(async()=>{
    const {playtestDeck}=await import('/practice-deck.js');
    const deck={...playtestDeck(),id:'goku',name:'Goku',senseiDeck:[{id:'frieza-013-empowerment'}]};
    const raw=JSON.stringify({active:'goku',decks:[deck,{...deck,id:'draft',name:'Draft',updatedAt:'2026-06-01',personalities:[null]}]});
    localStorage.setItem('score-builder-v1',raw);
    return raw;
  });
  await page.reload();
  await expect(page.locator('#lobby-deck option').first()).toHaveText('Draft');
  await expect(page.locator('#lobby-deck')).toHaveValue('@practice');
  await page.locator('#lobby-deck').selectOption('goku');
  const cpu=page.locator('#computer-deck');
  await cpu.selectOption('draft');
  await page.locator('#practice').click();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(cpu).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#computer-deck-status')).toContainText('Main Personality');
  await cpu.selectOption('goku');
  await expect(cpu).not.toHaveAttribute('aria-invalid','true');
  await page.locator('#practice').click();
  await page.getByRole('button',{name:'Choose Sensei Cards'}).click();
  await page.getByRole('button',{name:'Skip Swaps & Start'}).click();
  const game=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game);
  expect(game.status).toBe('playing');
  expect(game.players.map(p=>p.personalities[0].id)).toEqual(['saiyan-158-goku','saiyan-158-goku']);
  expect(game.players[0].personalities[0].uid).not.toBe(game.players[1].personalities[0].uid);
  expect(await page.evaluate(()=>localStorage.getItem('score-builder-v1'))).toBe(saved);
});

test('lobby selects a saved deck before setup; table tools stay outside the battle log',async({page})=>{
  await page.route('**/api/decks',r=>r.fulfill({status:401,json:{error:'Sign in required'}}));
  await page.goto('/arena/');
  await page.evaluate(async()=>{
    const {practiceDeck}=await import('/practice-deck.js');
    localStorage.setItem('score-builder-v1',JSON.stringify({active:'test',decks:[{...practiceDeck(true),id:'test',name:'Vegeta Test Deck',tokui:'',senseiDeck:[]}]}));
  });
  await page.reload();
  await expect(page.locator('#lobby-deck option[value=test]')).toHaveText('Vegeta Test Deck');
  await page.selectOption('#arena-format','z');
  await page.locator('#lobby-deck').selectOption('test');
  await expect(page.locator('#lobby-deck-status')).toBeHidden();
  await page.locator('#practice').click();
  await expect(page.locator('#table')).toBeVisible();
  await expect(page.locator('.player-field:not(.opponent) [data-zone=mp] .card')).toHaveAttribute('aria-label',/Vegeta/);
  await expect(page.locator('#table-title,#open-deck')).toHaveCount(0);
  await expect(page.locator('.turn-bar,#advancement-choice')).toHaveCount(0);
  await expect(page.locator('.shared-playmat #setup-bar button')).toHaveText('Start');
  await expect(page.locator('.arena-table-tools #arena-sound')).toBeVisible();
  await expect(page.locator('#concede')).toBeDisabled();
  await page.locator('#battle-log-toggle').click();
  await expect(page.locator('#arena-log-pane')).toBeVisible();
  await expect(page.locator('#arena-settings-tab,#arena-settings-pane,#leave')).toHaveCount(0);
  await expect(page.locator('#switch-seat')).toBeHidden();
  await page.locator('#battle-log-toggle').click();
  await expect(page.locator('#arena-log-pane')).toBeHidden();
});
for(const width of [390,844,1440])test('all six dock cards use consistent spacing at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/arena/');await page.locator('#practice').click();
  for(const dock of await page.locator('.arena-dock').all()){
    const gaps=await dock.evaluate(el=>{
      const zones=['removed','discard','deck','mp','mastery','senseiDeck'];
      const rects=zones.map(z=>el.querySelector('[data-zone='+z+'] :is(.card,.pile-cover)').getBoundingClientRect());
      return rects.slice(1).map((r,i)=>r.left-rects[i].right);
    });
    expect(Math.min(...gaps)).toBeGreaterThan(3);
    expect(Math.max(...gaps)-Math.min(...gaps)).toBeLessThan(3);
  }
});

for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1440,height:900}])
test('compact lobby commands, striped player panels and Arena controls at '+viewport.width+'px',async({page},testInfo)=>{
 await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/arena/');
 const lobbyPanel=page.locator('#lobby .lobby-panel');
 const stripes=await lobbyPanel.evaluate(el=>getComputedStyle(el).backgroundImage);
 const shade=await lobbyPanel.evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(stripes).toContain('repeating-linear-gradient');
 for(const button of await lobbyPanel.locator('button.wide').all()){
   const bounds=await button.boundingBox();
   expect(bounds.width).toBeLessThanOrEqual(224);
   expect(Math.round(bounds.height)).toBeGreaterThanOrEqual(44);
 }
 await page.locator('#practice').press('Enter');
 const start=page.locator('#start-practice-match');
 await expect(start).toBeVisible();
 await expect(start).toHaveCSS('font-family',/Arena Headline/);
 await expect(start).toHaveCSS('font-style','italic');
 await expect(start).toHaveCSS('color','rgb(21, 21, 24)');
 const command=await start.evaluate(el=>{
   const c=getComputedStyle(el);return {color:c.backgroundColor,shadow:c.boxShadow,border:c.borderTopColor};
 });
 expect(command.color).toBe('rgb(243, 102, 43)');
 expect(command.shadow).not.toContain('inset');
 expect(command.border).toBe('rgb(19, 19, 21)');
 const full=page.locator('#table .arena-fullscreen-toggle');
 await expect(full).toHaveAccessibleName('Full Screen');
 await expect(full).toHaveCSS('background-color','rgb(202, 16, 51)');
 await expect(full).toHaveCSS('border-radius','9px');
 expect(await full.evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('radial-gradient');
 const icon=await full.locator('svg').boundingBox(),label=await full.locator('span').boundingBox();
 expect(label.x).toBeGreaterThanOrEqual(icon.x+icon.width);
 const mat=await page.locator('.shared-playmat').boundingBox(),action=await start.boundingBox();
 const fullBox=await full.boundingBox();
 expect(fullBox.y).toBeGreaterThanOrEqual(mat.y+mat.height);
 expect(Math.abs(fullBox.x+fullBox.width-mat.x-mat.width)).toBeLessThan(1);
 const farField=await page.locator('#board>.opponent').boundingBox();
 expect(action.x).toBeGreaterThan(mat.x+mat.width/2);
 expect(Math.abs(action.y+action.height/2-farField.y-farField.height)).toBeLessThan(2);
 for(const badge of await page.locator('.player-badge').all()){
   await expect(badge).toHaveCSS('background-image',stripes);
   await expect(badge).toHaveCSS('background-color',shade);
 }
 const menu=page.locator('#battle-log-toggle .battle-log-menu');
 if(viewport.width<=1000){
   const mat=await page.locator('.shared-playmat').boundingBox(),disc=await menu.boundingBox();
   expect(disc.y-mat.y-mat.height).toBeGreaterThanOrEqual(14);
   expect(disc.y-mat.y-mat.height).toBeLessThanOrEqual(24);
 }
 const menuStyle=()=>menu.evaluate(el=>({radius:getComputedStyle(el).borderTopLeftRadius,shadow:getComputedStyle(el).boxShadow,mask:getComputedStyle(el,'::before').maskImage,width:el.offsetWidth,height:el.offsetHeight}));
 const closed=await menuStyle();expect(closed.radius).toBe('50%');expect(closed.shadow).not.toBe('none');expect(closed.mask).toContain('data:image/svg+xml');expect(closed.width).toBe(closed.height);
 await page.locator('#battle-log-toggle').click();const opened=await menuStyle();expect(opened.radius).toBe('50%');expect(opened.shadow).toBe(closed.shadow);expect(opened.mask).not.toBe(closed.mask);
 await page.locator('#battle-log-toggle').click();
 await page.screenshot({path:testInfo.outputPath('arena-polished-controls-'+viewport.width+'.png'),animations:'disabled'});
 await full.click();await expect(full).toHaveAttribute('aria-pressed','true');
 await full.click();await expect(full).toHaveAttribute('aria-pressed','false');
});

test('Expanded draw on a phone lets the player inspect and swap cards before drawing once',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  await expect(page.locator('#arena-format')).toHaveValue('expanded');
  await page.locator('#practice').click();
  await expect(page.locator('.setup-format')).toHaveText('Expanded');
  await page.locator('#start-practice-match').click();
  const tiles=page.locator('.draw-order button');
  await expect(tiles).toHaveCount(6,{timeout:10000});
  const state=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0].zones);
  const zones=await state();
  expect(zones.hand).toHaveLength(0);
  const deck=zones.deck.map(c=>c.uid);
  const first=tiles.first();
  await expect(first).toHaveCSS('border-radius','6px');
  await first.click();
  await page.getByRole('button',{name:'View card',exact:true}).click();
  await expect(page.locator('.draw-card-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await tiles.nth(4).click();
  await page.getByRole('button',{name:'Draw 3',exact:true}).click();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Planning');
  const after=await state();
  [deck[0],deck[4]]=[deck[4],deck[0]];
  expect(after.hand.map(c=>c.uid)).toEqual(deck.slice(0,3));
  expect(after.deck.map(c=>c.uid)).toEqual(deck.slice(3));
});

for(const width of [360,1280])test(`public table list follows the host format and respects visibility at ${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:900});
  const id='1'.repeat(32), host='<i>Player</i>';
  const tables=[{id,host,format:'gt'}];
  await page.route('**/api/decks',route=>route.fulfill({status:401,json:{error:'Sign in required'}}));
  await page.route('**/api/rooms',route=>route.fulfill({json:{tables}}));
  await page.route('**/api/room/*/join',route=>route.fulfill({status:409,json:{error:'Table already filled.'}}));
  await page.goto('/arena/');
  await expect(page.locator('#arena-format')).toHaveValue('expanded');
  await expect(page.locator('#arena-format option')).toHaveText(['Expanded','Z Focused','GT Focused']);
  await expect(page.locator('#table-visibility')).toHaveValue('public');
  await expect(page.locator('#create-label')).toHaveText('Create Public Table');
  await expect(page.locator('#lobby .lobby-deck-actions,#lobby-import,#lobby a[href*="/decks/"]')).toHaveCount(0);
  await expect(page.locator('#lobby-deck-status')).toBeHidden();
  const selects=page.locator('#lobby select');
  await expect(selects).toHaveCount(4);
  for(const select of await selects.all()){
    await expect(select).toHaveCSS('background-image',/chevron-down\.svg/);
    expect(await select.evaluate(el=>parseFloat(getComputedStyle(el).paddingRight))).toBeGreaterThanOrEqual(36);
  }
  await page.locator('#room-form').screenshot({path:info.outputPath('room-form.png')});
  await expect(page.locator('#open-tables li strong')).toHaveText(host);
  await expect(page.locator('#public-tables h2')).toHaveCSS('font-family',/^["']?Teko/);
  await expect(page.locator('#open-tables li strong')).toHaveCSS('font-family',/JetBrains Sans/);
  await expect(page.locator('#open-tables li span')).toHaveText('GT Focused');
  await expect(page.locator('#open-tables i')).toHaveCount(0);
  const panel=page.locator('#public-tables');
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({path:info.outputPath('public-lobby.png')});
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.selectOption('#table-visibility','private');
  await expect(page.locator('#create-label')).toHaveText('Create Private Table');
  tables.length=0;
  const joining=page.waitForRequest('**/api/room/'+id+'/join');
  await page.locator('#open-tables button').click();
  expect((await joining).method()).toBe('POST');
  await expect(page.locator('#toast')).toHaveText('Table already filled.');
  await expect(page.locator('#tables-status')).toContainText('No open tables');
  tables.push({id,host,format:'expanded'});
  await page.locator('#tables-refresh').click();
  await expect(page.locator('#open-tables li span')).toHaveText('Expanded');
});

test('regional deck changes eligibility with the format and reaches the Expanded draw on a phone',async({page})=>{
  test.setTimeout(60000);
  const {regionalDeck}=await import('./arena-regional-fixture.js');
  const deck={...regionalDeck(),id:'regional'};
  const tuff={...regionalDeck(),id:'tf',name:'Restricted promo',cards:[{id:'tuff-enuff-tf1-black-smackdown'},...deck.cards.slice(1)]};
  await page.route('**/api/decks',r=>r.fulfill({json:{data:{active:deck.id,decks:[deck,tuff]}}}));
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  const own=page.locator('#lobby-deck'),format=page.locator('#arena-format');
  const status=page.locator('#lobby-deck-status');
  await own.selectOption('tf');
  await expect(status).toContainText('Tuff Enuff');
  await own.selectOption('regional');
  await expect(status).toBeHidden();
  for(const [value,wrong] of [['gt','Supreme West Kai'],['z',"Trunks' Reconstruction"]]){
    await format.selectOption(value);
    await expect(status).toContainText(wrong);
    await expect(own).toHaveAttribute('aria-invalid','true');
  }
  await format.selectOption('expanded');
  await expect(own).not.toHaveAttribute('aria-invalid','true');
  await page.locator('#practice').click();
  await page.getByRole('button',{name:'Choose Sensei Cards'}).click();
  await expect(page.locator('#sensei-setup-cards input')).toHaveCount(6);
  await expect(page.locator('#sensei-outgoing-cards input')).toHaveCount(80);
  await page.getByRole('button',{name:'Skip Swaps & Start'}).click();
  const panel=page.locator('#power-response');
  await expect(panel.locator('h3')).toHaveText("You're Invited",{timeout:12000});
  await panel.getByRole('button',{name:'Use effect'}).click();
  await expect(panel.locator('h3')).toHaveText('Victorious Drill');
  await panel.getByRole('button',{name:'Use effect'}).click();
  await panel.getByRole('radio',{name:'Victorious Drill'}).check();
  await panel.getByRole('button',{name:'Confirm Choice'}).click();
  await expect(page.locator('.draw-order button')).toHaveCount(6,{timeout:12000});
  await page.getByRole('button',{name:'Draw 3'}).click();
  await expect(page.locator('#hand .card')).toHaveCount(3);
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Planning');
});

test('Caught Off Guard Drill can be named from the search input after a search places it',async({page})=>{
  test.setTimeout(60000);
  const {newGame,addPlayer,act}=await import('../public/game.js');
  const {practiceDeck}=await import('../public/practice-deck.js');
  const {printing}=await import('./arena-regional-fixture.js');
  const game=newGame('expanded');
  for (const i of [0,1]) {
    addPlayer(game,'a'+i,'Player '+i);
    act(game,i,{type:'load',deck:practiceDeck(!!i)});
  }
  act(game,0,{type:'start'});
  for (const i of [0,1])act(game,i,{type:'ready'});
  Object.assign(game,{phase:'Combat',turn:0,combatActor:0,combatId:1,combatSequence:0});
  const setup=printing(14),zones=game.players[0].zones;
  zones.noncombat=[setup];zones.deck.unshift(printing(33));
  act(game,0,{type:'usePower',from:'noncombat',key:'card',uid:setup.uid,previousUse:0});
  await page.setViewportSize({width:360,height:780});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(game=>sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',version:1,seat:0,game})),game);
  await page.goto('/arena/');
  const panel=page.locator('#power-response');
  const pick=async title=>{
    await panel.getByRole('radio',{name:title,exact:true}).check();
    await panel.getByRole('button',{name:'Confirm Choice'}).click();
  };
  await panel.getByRole('searchbox').fill('caught off guard');
  await pick('Caught Off Guard Drill');
  await pick('Caught Off Guard Drill');
  await expect(panel.locator('h3')).toHaveText('Caught Off Guard Drill');
  await panel.getByRole('searchbox').fill('orange stare down');
  await pick('Orange Stare Down');
  await expect(panel).toBeHidden();
  const board=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game);
  expect(board.players[0].zones.drills[0].namedCard).toBe('Orange Stare Down');
  expect(board.lastTriggers.notices[0].detail).toContain('Orange Stare Down');
});

test('Drills match the dock size and stay close to both players’ Mastery and Sensei after resizing',async({page},testInfo)=>{
  test.setTimeout(60000);
  const {newGame,addPlayer,act}=await import('../public/game.js');
  const {playtestDeck}=await import('../public/practice-deck.js');
  const game=newGame('z');
  for(const i of [0,1]){
    addPlayer(game,'a'+i,'Player '+i);
    act(game,i,{type:'load',deck:playtestDeck(!!i)});
  }
  act(game,0,{type:'start'});
  for(const i of [0,1])act(game,i,{type:'ready'});
  game.phase='Planning';
  for(const p of game.players){
    const z=p.zones;
    z.drills.push(z.deck.splice(z.deck.findIndex(c=>c.id==='saiyan-128-red-knee-pick-drill'),1)[0]);
  }
  await page.addInitScript(game=>sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',version:1,seat:0,game})),game);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  await expect(page.locator('.free-zone[data-zone=drills] .card')).toHaveCount(2);
  for(const [width,height] of [[800,1146],[390,844],[844,390],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const rows=await page.locator('.arena-mat').evaluateAll(mats=>mats.map(mat=>{
      const rect=selector=>mat.querySelector(selector).getBoundingClientRect();
      const drill=rect('[data-zone=drills] .card'), mastery=rect('[data-zone=mastery] .card'), sensei=rect('[data-zone=senseiDeck] .pile-cover');
      const opponent=!!mat.closest('.opponent');
      return {opponent,drill:drill.width,mastery:mastery.width,sensei:sensei.width,
        heightDiff:Math.abs(drill.height-sensei.height),offset:Math.abs(sensei.right-drill.right),
        gap:opponent?drill.top-sensei.bottom:sensei.top-drill.bottom};
    }));
    for(const row of rows){
      const info=width+'px '+JSON.stringify(row);
      expect(Math.abs(row.drill-row.mastery),info).toBeLessThan(1);
      expect(Math.abs(row.drill-row.sensei),info).toBeLessThan(1);
      expect(row.heightDiff,info).toBeLessThan(1);
      expect(row.offset,info).toBeLessThan(2);
      expect(row.gap,info).toBeGreaterThanOrEqual(8);
      expect(row.gap,info).toBeLessThanOrEqual(24);
    }
    if(width===800)await page.locator('#board').screenshot({path:testInfo.outputPath('drill-rows.png')});
  }
});

test('draw order swaps by dragging across groups, cancels safely and submits the exact six only once',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:1150,height:830});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  const tiles=page.locator('.draw-order button'),ghost=page.locator('.draw-drag-card');
  const zones=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0].zones);
  await expect(tiles).toHaveCount(6,{timeout:12000});
  const original=(await zones()).deck.map(c=>c.uid);
  const reset=page.getByRole('button',{name:'Reset',exact:true});
  async function moveTo(tile) {
    const r=await tile.boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:4});
    return r;
  }
  async function begin(from,to) {
    await moveTo(tiles.nth(from));
    await page.mouse.down();
    const target=await moveTo(tiles.nth(to));
    await expect(ghost).toBeVisible();
    await expect(tiles.nth(to)).toHaveClass(/draw-drop-target/);
    const box=await ghost.boundingBox();
    expect(Math.abs(box.x-target.x)).toBeLessThan(2);
    expect(Math.abs(box.y-target.y)).toBeLessThan(2);
  }
  await begin(0,4);
  await page.mouse.move(2,2);
  await page.mouse.up();
  await expect(reset).toBeDisabled();
  await begin(4,0);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect(reset).toBeDisabled();
  await begin(4,0);
  await page.mouse.up();
  await expect(reset).toBeEnabled();
  await expect(page.locator('.draw-order [aria-pressed=true]')).toHaveCount(0);
  await expect(ghost).toHaveCount(0);
  await reset.click();
  await expect(reset).toBeDisabled();
  await begin(5,1);
  await page.mouse.up();
  await begin(2,0);
  await page.mouse.up();
  await tiles.nth(3).press('Enter');
  await tiles.nth(4).press('Enter');
  const before=await zones();
  expect(before.hand).toHaveLength(0);
  expect(before.deck.map(c=>c.uid)).toEqual(original);
  await page.getByRole('button',{name:'Draw 3',exact:true}).click();
  await expect(tiles).toHaveCount(0);
  const after=await zones();
  expect(after.hand.map(c=>c.uid)).toEqual([original[2],original[5],original[0]]);
  expect(after.deck.map(c=>c.uid)).toEqual([original[4],original[3],original[1],...original.slice(6)]);
});

test('drag a kept card into the Expanded draw on a phone',async({page,browserName})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:360,height:700});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  const tiles=page.locator('.draw-order button');
  await expect(tiles).toHaveCount(6,{timeout:12000});
  const zones=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[0].zones);
  const order=(await zones()).deck.map(c=>c.uid);
  const center=async i=>{
    const r=await tiles.nth(i).boundingBox();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  };
  const from=await center(5),to=await center(0);
  // Exercise native touch when available, plus Firefox's narrow pointer layout.
  const cdp=browserName==='chromium'?await page.context().newCDPSession(page):null;
  if(cdp) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]});
  } else {
    await page.mouse.move(from.x,from.y);
    await page.mouse.down();
    await page.mouse.move(to.x,to.y,{steps:4});
  }
  await expect(tiles.first()).toHaveClass(/draw-drop-target/);
  if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.mouse.up();
  await expect(page.locator('.draw-drag-card')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'View card',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Draw 3',exact:true}).click();
  await expect(tiles).toHaveCount(0);
  [order[0],order[5]]=[order[5],order[0]];
  const drawn=await zones();
  expect(drawn.hand.map(c=>c.uid)).toEqual(order.slice(0,3));
  expect(drawn.deck.map(c=>c.uid)).toEqual(order.slice(3));
});

test('lobby match chat and private deck image follow the player through reconnect',async({page},info)=>{
  const {newGame, addPlayer, act, view}=await import('../public/game.js');
  const {practiceDeck}=await import('../public/practice-deck.js');
  const game=newGame('expanded'), id='2'.repeat(32);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  // Names can be identical. Only the server's seat distinguishes the two sides.
  for(const seat of [0,1]){
    addPlayer(game,'token'+seat,'Player');
    act(game,seat,{type:'load',deck:practiceDeck(!!seat)});
  }
  const greeting='<b>Good luck</b>';
  act(game,0,{type:'chat',text:greeting});
  await page.route('**/api/room/*/resume',route=>route.fulfill({json:{id,seat:1}}));
  let publish;
  await page.routeWebSocket('**/api/room/*/socket',socket=>{
    publish=()=>socket.send(JSON.stringify({type:'state',seat:1,game:view(game,1)}));
    socket.onMessage(message=>{
      if(message==='ping'){socket.send('pong');return;}
      act(game,1,JSON.parse(message));
      publish();
    });
    publish();
  });
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/arena/#'+id);
  const chat=page.locator('#match-chat'), input=chat.getByRole('textbox');
  const list=page.locator('#match-deck'), image=page.locator('#match-deck-image');
  const expectRoom=async()=>{
    await expect(page.locator('#match-room')).toBeVisible();
    await expect(page.locator('#table')).toBeHidden();
    await expect(page.locator('.shared-playmat')).toBeHidden();
    await expect(page.locator('.arena-table-tools')).toBeHidden();
    await expect(page.locator('#battle-log')).toBeHidden();
    await expect(page.locator('#board .player-field')).toHaveCount(0);
    await expect(page.locator('[data-action=start]')).toBeHidden();
    await expect(chat).toBeVisible();
    await expect(list).toBeVisible();
    for(const selector of ['#match-chat-title','#match-deck-title']){
      await expect(page.locator(selector)).toHaveCSS('font-family',/^["']?Teko/);
    }
    for(const selector of ['.match-sender strong','#match-deck h3']){
      await expect(page.locator(selector).first()).toHaveCSS('font-family',/JetBrains Sans/);
    }
  };
  await expectRoom();
  await expect(chat.locator('.match-rival p')).toHaveText(greeting);
  await expect(chat.locator('b')).toHaveCount(0);
  await expect(chat.locator('.match-rival time')).toHaveAttribute('datetime',/T/);
  await input.fill('Thanks!');
  await chat.getByRole('button',{name:'Send chat'}).click();
  await expect(input).toHaveValue('');
  await expect(chat.locator('.match-self p')).toHaveText('Thanks!');
  await expect(list).toContainText('Vegeta Lv. 1');
  await expect(list).not.toContainText('Goku Lv. 1');
  await expect(list.locator('#match-deck-size')).toHaveText('56 cards');
  await expect(list.locator('li').filter({hasText:'Red Lunge Punch'})).toContainText('3 ×');
  await expect(page.locator('#battle-log-content')).toBeHidden();
  await page.reload();
  await expectRoom();
  await expect(chat.locator('.match-self p')).toHaveText('Thanks!');
  await input.fill('Still typing');
  act(game,0,{type:'chat',text:'Ready?'});
  publish();
  await expect(chat.locator('.match-rival p').last()).toHaveText('Ready?');
  await expect(input).toHaveValue('Still typing');
  for(const width of [800,360]){
    await page.setViewportSize({width,height:844});
    await expectRoom();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await list.getByRole('button',{name:'Open as Image'}).click();
    await expect(image).toBeVisible();
    await expect(image.locator('img').first()).toHaveAttribute('alt','Vegeta');
    await expect(image.locator('#deck-image-title')).toHaveCSS('font-family',/^["']?Teko/);
    await expect(image.locator('#match-gallery h2').first()).toHaveCSS('font-family',/JetBrains Sans/);
    await expect(image.locator('figure').filter({hasText:'Red Lunge Punch'})).toHaveCount(1);
    await expect(image.locator('figure').filter({hasText:'Red Lunge Punch'})).toContainText('3 ×');
    await image.locator('a').first().click();
    await expect(page.locator('#deck-card-lightbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(image).toBeVisible();
    await image.getByRole('button',{name:'Close deck image'}).click();
    await expect(image).toBeHidden();
  }
  await chat.screenshot({path:info.outputPath('match-chat.png')});
  // Setup may start while the other player is inspecting a card.
  await list.getByRole('button',{name:'Open as Image'}).click();
  await image.locator('a').first().click();
  await expect(page.locator('#deck-card-lightbox')).toBeVisible();
  act(game,0,{type:'start'});
  publish();
  await expect(page.locator('#match-room')).toBeHidden();
  await expect(chat).toBeHidden();
  await expect(image).toBeHidden();
  await expect(page.locator('#deck-card-lightbox')).toBeHidden();
  await expect(page.locator('.shared-playmat')).toBeVisible();
  await expect(page.locator('#setup-bar [data-action=ready]')).toBeVisible();
  await page.locator('#battle-log-toggle').click();
  await page.locator('#open-match-chat').click();
  await expect(chat).toBeVisible();
  await expect(page.locator('#match-actions')).toBeHidden();
  await expect(input).toHaveValue('Still typing');
  await input.press('Enter');
  await expect(chat.locator('.match-self p').last()).toHaveText('Still typing');
  await page.locator('#close-match-chat').click();
  await expect(chat).toBeHidden();
  expect(errors).toEqual([]);
});
