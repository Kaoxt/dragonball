import {test, expect} from '@playwright/test';

test.use({viewport:{width:390, height:844}, hasTouch:true});

test.beforeEach(async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/assets/cards/**', r => r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"><rect width="1060" height="1484" fill="#803042"/></svg>'}));
});

test('swiping browses the hand while holding or tapping enlarges the chosen card', async ({page,browserName}) => {
  await page.goto('/arena/');
  await page.selectOption('#arena-format','z');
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
  await page.selectOption('#arena-format','z');
  await page.locator('#practice').click();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  const mat = page.locator('.shared-playmat');
  const cards = mat.locator('#hand .hand-slot button');
  await expect(page.locator('#arena-matchup')).toBeHidden();
  await expect(page.locator('#arena-draw-layer')).toBeHidden();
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
  await page.selectOption('#arena-format','z');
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

async function resumeHand(page, hand, {opponent = [], phase = 'Combat'} = {}) {
  await page.goto('/arena/');
  await page.evaluate(async ({hands, phase}) => {
    const {newGame,addPlayer,act} = await import('/game.js');
    const {practiceDeck} = await import('/practice-deck.js');
    const {catalog} = await import('/cards/catalog.js');
    const game = newGame();
    addPlayer(game,'a','Goku'); addPlayer(game,'b','Vegeta');
    for (let seat=0;seat<2;seat++) act(game,seat,{type:'load',deck:practiceDeck(Boolean(seat))});
    act(game,0,{type:'start'}); act(game,0,{type:'ready'}); act(game,1,{type:'ready'});
    game.phase=phase; game.turn=0;
    if (phase === 'Combat') game.combatActor=0;
    for (const [seat,ids] of hands.entries()) {
      game.players[seat].zones.hand=ids.map(id=>({...catalog.find(card=>card.id===id),uid:crypto.randomUUID()}));
    }
    sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',game,seat:0,version:1}));
  }, {hands:[hand,opponent], phase});
  await page.reload();
}

async function expectCleanHandPreview(page, card) {
  const zoom = page.locator('#card-zoom');
  await expect(zoom).toBeVisible();
  await expect(zoom).toHaveAccessibleName(await card.getAttribute('title'));
  await expect(zoom).toHaveClass(/table-card-preview/);
  await expect(zoom).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const image = zoom.locator('#card-zoom-image');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', await card.locator('img').getAttribute('src'));
  await expect(zoom.locator('#inspect :is(button,select,label,h2,.inspect-meta)')).toHaveCount(0);
}

test('clicking Red Blocking Hand without an incoming attack only enlarges the card', async ({page}) => {
  await resumeHand(page, ['frieza-p9-red-blocking-hand']);
  const block = page.locator('#hand .card');
  await expect(block).toHaveAccessibleName('Red Blocking Hand');
  await block.click();
  await expectCleanHandPreview(page, block);
  await expect(page.locator('#inspect')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(block).toBeVisible();
});

test('combat offers gray Pass and orange Final Physical Attack alongside hand attacks', async ({page}) => {
  await resumeHand(page, ['frieza-005-red-energy-disk']);
  const commands=page.locator('#turn-bar .turn-commands');
  await expect(commands.locator('button')).toHaveCount(2);
  const pass=commands.getByRole('button',{name:'Pass',exact:true});
  const finish=commands.getByRole('button',{name:'Final Physical Attack',exact:true});
  await expect(pass).toHaveCSS('background-color','rgb(213, 214, 216)');
  await expect(finish).toHaveCSS('background-color','rgb(243, 102, 43)');
  await expect(finish).toBeEnabled();
  for(const button of [pass,finish]){
    await expect(button).toHaveCSS('font-family',/Arena Headline/);
    await expect(button).toHaveCSS('font-style','italic');
    await expect(button).toHaveCSS('color','rgb(21, 21, 24)');
  }
  const card=page.locator('#hand .card'), rect=await card.boundingBox();
  const x=rect.x+rect.width/2,y=rect.y+rect.height/3;
  await page.mouse.move(x,y);await page.mouse.down();
  const zoom=page.locator('#card-zoom');
  await expect(zoom).toBeVisible();
  await page.mouse.up();
  await expectCleanHandPreview(page, card);
  await expect(zoom.locator('#inspect')).toHaveText('If unblocked · 7 life cards');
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
  // Keep the second gesture a drag even if a slow browser takes longer
  // than the 300 ms hold threshold between the two input events.
  await page.clock.install({time:new Date('2026-12-26T11:59:00Z')});
  await page.clock.pauseAt(new Date('2026-12-26T12:00:00Z'));
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-45,{steps:5});
  await page.clock.resume();
  const target=page.locator('#arena-play-target');await expect(target).toBeVisible();
  await expect(target.locator('#play-target-damage')).toHaveText('If unblocked · 7 life cards');
  const drop=await target.boundingBox();
  await page.mouse.move(drop.x+drop.width/2,drop.y+drop.height/2);await page.mouse.up();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.pendingAttack?.name)).toBe('Red Energy Disk');
});

test('Final Physical Attack confirms a hand discard and gives up defenses even if blocked', async ({page}) => {
  const block='frieza-p9-red-blocking-hand', setup='frieza-013-empowerment', punch='saiyan-006-red-lunge-punch';
  await resumeHand(page, [block,setup,punch], {opponent:[block,punch]});
  const trigger=page.locator('#turn-bar [data-action=finalPhysicalAttack]');
  const dialog=page.locator('#hand-attack-picker');
  const choices=dialog.locator('[data-discard-uid]');
  const confirm=dialog.locator('#hand-attack-confirm');
  const hand=page.locator('#hand .card');
  const saved=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game);
  await expect(hand).toHaveCount(3);
  const before=await saved();
  const cost=before.players[0].zones.hand[1].uid;

  for(const viewport of [{width:1280,height:800},{width:320,height:700}]) {
    await page.setViewportSize(viewport);
    await expect(trigger).toBeEnabled();
    await expect(trigger).toBeInViewport({ratio:1});
    await trigger.tap();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#hand-attack-warning')).toContainText(/pass/i);
    await expect(dialog.locator('#hand-attack-warning')).toContainText(/defen/i);
    await expect(dialog.locator('#hand-attack-preview')).toContainText('If unblocked');
    await expect(choices).toHaveCount(3);
    await expect(confirm).toBeDisabled();
    await choices.first().tap();
    await expect(confirm).toBeEnabled();
    await expect(dialog).toBeInViewport({ratio:1});
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    if (viewport.width===320) await dialog.locator('#hand-attack-cancel').tap();
    else await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect((await saved()).version).toBe(before.version);
    await expect(hand).toHaveCount(3);
  }

  await trigger.tap();
  await expect(confirm).toBeDisabled();
  await choices.first().tap();
  await dialog.locator('[data-discard-uid="'+cost+'"]').tap();
  await expect(choices.first()).toHaveAttribute('aria-pressed','false');
  await confirm.tap();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#combat-response-name')).toHaveText('Final Physical Attack');
  await expect(hand).toHaveCount(2);
  const after=await saved();
  expect(after.pendingAttack.type).toBe('physical');
  expect(after.players[0].zones.discard.at(-1).uid).toBe(cost);
  expect(after.players[0].zones.hand.map(c=>c.id)).toEqual([block,punch]);
  expect(after.players[0].anger).toBe(before.players[0].anger);

  await page.locator('#combat-switch-seat').click();
  await page.locator('#choose-defense').click();
  await page.getByRole('button',{name:/Block with Red Blocking Hand/}).click();
  await expect(page.locator('#combat-response')).toBeHidden();
  await expect(trigger).toBeEnabled();
  await page.locator('#hand .can-attack').press('Shift+Enter');
  await page.locator('#combat-switch-seat').click();
  await page.reload();
  await expect(page.locator('#combat-response-name')).toHaveText('Red Lunge Punch');
  await expect(page.locator('#choose-defense')).toBeHidden();
  await expect(page.locator('#hand .can-defend')).toHaveCount(0);
  await page.locator('#take-hit').click();
  await expect(page.locator('#turn-bar h2')).toContainText('Vegeta');
  await expect(trigger).toBeHidden();
});

test("Goku's Berserk replaces the final attack and keeps defenses available", async ({page}) => {
  const block='frieza-p9-red-blocking-hand';
  await resumeHand(page, ['babidi-053-gokus-berserk','frieza-013-empowerment',block], {opponent:[block,'saiyan-006-red-lunge-punch']});
  await page.locator('#hand .can-attack').press('Shift+Enter');
  await page.locator('#combat-switch-seat').click();
  await page.locator('#choose-defense').click();
  await page.getByRole('button',{name:/Block with Red Blocking Hand/}).click();
  await page.locator('#turn-bar [data-action=passAttack]').click();
  await page.locator('#battle-log-toggle').click();
  await page.locator('#switch-seat').click();

  await expect(page.locator('#turn-bar [data-action=finalPhysicalAttack]')).toBeHidden();
  await page.locator('#turn-bar [data-action=berserkAttack]').click();
  await expect(page.locator('#hand-attack-warning')).toContainText(/keep attacking and defending/i);
  await page.locator('#hand-attack-options').getByRole('button',{name:'Empowerment'}).click();
  await page.locator('#hand-attack-confirm').click();
  await page.locator('#combat-switch-seat').click();
  await page.locator('#take-hit').click();
  await page.locator('#hand .can-attack').press('Shift+Enter');
  await page.locator('#combat-switch-seat').click();
  await expect(page.locator('#choose-defense')).toBeEnabled();
  await expect(page.locator('#hand .can-defend')).toHaveCount(1);
});

test('Planning highlights only cards the active player can put into play', async ({page}) => {
  const setup = 'frieza-013-empowerment', drill = 'frieza-065-red-energy-defense-drill';
  await resumeHand(page, ['saiyan-006-red-lunge-punch', 'frieza-p9-red-blocking-hand', setup, drill, drill], {
    phase:'Planning', opponent:[setup]
  });
  const hand = page.locator('#hand');
  const placements = hand.locator('.can-place');
  const phase = page.locator('#turn-bar .phase-name');
  await expect(phase).toHaveText('Planning');
  await expect(hand.locator('.card').nth(0)).toHaveAccessibleName('Red Lunge Punch');
  await expect(hand.locator('.card').nth(1)).toHaveAccessibleName('Red Blocking Hand');
  await expect(placements).toHaveCount(3);
  await expect(placements.first()).toHaveAccessibleName('Empowerment! · Can put into play');
  await expect(placements.last()).toHaveAccessibleName('Red Energy Defense Drill · Can put into play');
  await expect(hand.locator('.can-attack, .can-defend')).toHaveCount(0);
  for (const card of await placements.all()) {
    const edge = await card.evaluate(el => {
      const style = getComputedStyle(el, '::after');
      return {border:style.borderTopStyle, width:style.borderTopWidth, color:style.borderTopColor, top:style.top, glow:style.boxShadow};
    });
    expect(edge).toMatchObject({border:'solid', width:'3px', color:'rgb(255, 64, 89)', top:'0px'});
    expect(edge.glow).toContain('inset');
  }

  const switchSeat = async () => {
    await page.locator('#battle-log-toggle').click();
    await page.locator('#switch-seat').click();
  };
  await switchSeat();
  await expect(hand.locator('.card')).toHaveAccessibleName('Empowerment!');
  await expect(placements).toHaveCount(0);
  await switchSeat();
  await expect(placements).toHaveCount(3);

  // Playing one copy makes the other Drill illegal while the Setup stays legal.
  await placements.last().press('Enter');
  await page.locator('#inspect [data-card-action=play]').click();
  await expect(hand.locator('.card')).toHaveCount(4);
  await expect(hand.locator('.card').last()).toHaveAccessibleName('Red Energy Defense Drill');
  await expect(placements).toHaveCount(1);
  await expect(placements).toHaveAccessibleName('Empowerment! · Can put into play');
  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await expect(phase).toHaveText('Declare');
  await expect(placements).toHaveCount(0);
  await expect(hand.locator('.card').nth(2)).toHaveAccessibleName('Empowerment!');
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

test('discard down enlarges cards on tap or Enter and selects only by drag or Shift+Enter', async ({page}) => {
  await resumeHand(page, ['saiyan-006-red-lunge-punch','frieza-013-empowerment','frieza-p9-red-blocking-hand'], {phase:'Declare'});
  await page.getByRole('button', {name:'Pass', exact:true}).click();
  await page.locator('[data-confirm-turn]').click();

  const hand = page.locator('#hand [data-card]');
  const box = page.locator('#power-response.discard-target');
  const previews = box.getByRole('list', {name:'Cards selected for discard'}).locator('img');
  const confirm = box.getByRole('button', {name:'Confirm Discard'});
  await expect(hand).toHaveCount(3);
  const art = await hand.locator('img').evaluateAll(images => images.map(img => img.src));
  const kept = await hand.nth(1).getAttribute('data-card');
  const block = hand.last();
  await expect(block).toHaveAttribute('aria-keyshortcuts', 'Shift+Enter');
  await block.scrollIntoViewIfNeeded();
  const last = await block.boundingBox();
  await page.mouse.move(last.x+last.width*.7, last.y+last.height*.4);
  await page.mouse.down();
  await expect(page.locator('#card-zoom')).toBeVisible();
  await page.mouse.up();
  await expectCleanHandPreview(page, block);
  await page.locator('#close-card-zoom').click();
  await expect(previews).toHaveCount(0);
  await block.tap();
  await expectCleanHandPreview(page, block);
  await page.locator('#close-card-zoom').tap();
  await expect(box).toContainText('0 of 2 selected');
  await expect(block).toHaveAttribute('aria-pressed', 'false');
  await expect(confirm).toBeDisabled();

  const punch = hand.first();
  for (const card of [hand.nth(1), punch]) {
    await card.press('Enter');
    await expectCleanHandPreview(page, card);
    await page.keyboard.press('Escape');
    await expect(box).toContainText('0 of 2 selected');
  }

  // Drag from the uncovered part of the first card in the overlapping fan.
  const start = await punch.boundingBox();
  const x = start.x+start.width*.25, y = start.y+start.height*.4;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y-36);
  await expect(page.locator('.drag-ghost')).toBeVisible();
  const drop = await box.boundingBox();
  await page.mouse.move(drop.x+drop.width/2,drop.y+drop.height/2);
  await page.mouse.up();
  await expect(page.locator('#card-zoom')).toBeHidden();
  await expect(previews).toHaveCount(1);
  await expect(previews.first()).toHaveJSProperty('src', art[0]);
  await expect(box.getByText('Tap a card in this box to remove it.')).toBeVisible();
  await expect(confirm).toBeDisabled();

  await hand.nth(1).press('Shift+Enter');
  await expect(previews).toHaveCount(2);
  await expect(previews.nth(1)).toHaveJSProperty('src', art[1]);
  await hand.nth(1).press('Shift+Enter');
  await expect(previews).toHaveCount(1);
  await block.press('Shift+Enter');
  await expect(previews.nth(1)).toHaveJSProperty('src', art[2]);
  await block.click();
  await expectCleanHandPreview(page, block);
  await page.keyboard.press('Escape');
  await expect(block).toHaveAttribute('aria-pressed', 'true');
  await expect(confirm).toBeEnabled();
  await box.getByRole('button', {name:'Remove Red Blocking Hand from discard selection'}).tap();
  await expect(block).toHaveAttribute('aria-pressed', 'false');
  await expect(previews).toHaveCount(1);
  await expect(confirm).toBeDisabled();
  await block.press('Shift+Enter');
  await expect(previews.nth(1)).toHaveJSProperty('src', art[2]);
  await expect(hand).toHaveCount(3);
  await confirm.click();
  await expect(box).toBeHidden();
  await expect(hand).toHaveCount(1);
  await expect(hand).toHaveAttribute('data-card', kept);
});

test('Report Error previews battle events and preserves comments on retry without sending private cards or chat', async ({page},testInfo) => {
  const requests = [];
  await page.route('**/api/arena-reports', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill(requests.length === 1 ? {status:503,json:{error:'Try again.'}} : {status:201,json:{id:42}});
  });
  await resumeHand(page,['frieza-p9-red-blocking-hand'],{opponent:['frieza-005-red-energy-disk']});
  await page.evaluate(() => {
    const key = 'score-arena-session-v1';
    const saved = JSON.parse(sessionStorage.getItem(key));
    saved.game.log.push({text:'Goku used a power.',at:Date.now()},{text:'Goku : secret chat',at:Date.now()});
    sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();
  const button = page.getByRole('button',{name:'Report Error',exact:true});
  await button.click();
  const dialog = page.getByRole('dialog',{name:'Report an error'});
  await expect(dialog).toBeVisible();
  await dialog.locator('summary').click();
  await expect(dialog.locator('ol')).toContainText('Goku used a power.');
  await expect(dialog).not.toContainText('secret chat');
  await dialog.locator('summary').click();
  const comment = dialog.getByRole('textbox');
  await comment.fill('The stage counter did not move.');
  await dialog.screenshot({path:testInfo.outputPath('arena-report.png')});
  const send = dialog.getByRole('button',{name:'Send Report'});
  await send.click();
  await expect(dialog.getByRole('status')).toHaveText('Try again.');
  await expect(comment).toHaveValue('The stage counter did not move.');
  await send.click();
  await expect(dialog.getByRole('status')).toContainText('Report #42 sent');
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual(requests[1]);
  expect(requests[0]).toMatchObject({comment:'The stage counter did not move.',seat:0,mode:'practice',phase:'Combat'});
  expect(requests[0].players.map(p=>p.handCount)).toEqual([1,1]);
  expect(JSON.stringify(requests[0])).not.toMatch(/secret chat|frieza-p9|frieza-005|zones|token/);
  await dialog.getByRole('button',{name:'Done'}).click();
  await expect(dialog).toBeHidden();
  await button.click();
  await expect(comment).toHaveValue('');
  await dialog.getByRole('button',{name:'Cancel'}).click();
  expect(requests).toHaveLength(2);
});

test("Orange Vegeta's Assault offers a separate Drill attack on a phone",async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await resumeHand(page,['saiyan-006-red-lunge-punch']);
  await page.evaluate(async()=>{
    const {catalog}=await import('/cards/catalog.js');
    const key='score-arena-session-v1', saved=JSON.parse(sessionStorage.getItem(key));
    const g=saved.game,p=g.players[0];
    g.format='expanded';p.cardEffects={assaultCombat:g.combatId??g.turnNumber};
    p.zones.drills=[{...catalog.find(c=>c.id==='frieza-072-black-energy-stamina-drill'),uid:crypto.randomUUID()}];
    sessionStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload();
  const assault=page.locator('[data-action=assaultAttack]');
  await expect(assault).toBeVisible();
  await expect(page.locator('#turn-bar .turn-commands button')).toHaveCount(3);
  expect(await assault.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await assault.click();
  await expect(page.locator('#power-response')).toContainText('Discard one of your Drills');
  await page.locator('#power-response label').first().click();
  await page.locator('#power-response button[type=submit]').click();
  await expect(page.locator('#combat-response-name')).toHaveText("Orange Vegeta's Assault");
  const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game);
  expect(saved.players[0].zones.drills).toHaveLength(0);
  expect(saved.pendingAttack.damage).toBe('AT +3 stages');
});
