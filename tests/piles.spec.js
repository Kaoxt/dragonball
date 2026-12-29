import { test, expect } from '@playwright/test';
for (const width of [390, 1280]) {
  test(`piles stay compact and let cards be inspected and moved at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto('/arena/');
    await page.evaluate(async () => {
      const {newGame, addPlayer, act} = await import('/game.js');
      const {practiceDeck} = await import('/practice-deck.js');
      const {saveArenaSession} = await import('/arena-session.js');
      const game = newGame();
      for (const seat of [0, 1]) {
        addPlayer(game, String(seat), seat ? 'Opponent' : 'You');
        act(game, seat, {type:'load', deck:practiceDeck(seat === 1)});
      }
      act(game, 0, {type:'start'});
      for (const seat of [0, 1]) act(game, seat, {type:'ready'});
      game.phase = 'Planning';
      const zones = game.players[0].zones;
      // Use ordinary combat cards. A randomly chosen Dragon Ball would go to
      // the bottom of the Life Deck when moved to the discard pile.
      for (const id of ['saiyan-006-red-lunge-punch','saiyan-007-red-reverse-punch','frieza-005-red-energy-disk']) {
        const index = zones.deck.findIndex(card=>card.id===id);
        if (index < 0) throw Error('Missing pile test card ' + id);
        zones.removed.push(...zones.deck.splice(index,1));
      }
      saveArenaSession({kind:'practice', game, seat:0});
    });
    await page.reload();
    const switchSeat = async () => {
      await page.locator('#battle-log-toggle').click();
      await page.locator('#switch-seat').click();
    };
    const inspectPile = async pile => {
      await pile.locator('[data-show-count]').click();
      await expect(pile.locator('[data-pile-count]')).toBeVisible();
      await expect(page.locator('#pile-dialog')).toBeHidden();
      await pile.locator('[data-pile]').press('Enter');
    };
    const deck = page.locator('.player-field:not(.opponent) [data-zone=deck]');
    const deckCounts = page.locator('[data-zone=deck] [data-pile-count]:visible');
    await expect(deckCounts).toHaveText(['50', '47']);
    await expect(page.locator('[data-pile-count]:visible')).toHaveCount(2);
    await page.clock.install();
    await deck.locator('[data-show-count]').click();
    await deck.locator('[data-show-count]').press('Enter');
    await page.clock.fastForward(3000);
    await expect(deckCounts).toHaveText(['50', '47']);
    await expect(page.locator('#pile-dialog')).toBeHidden();
    const removed = page.locator('.player-field:not(.opponent) [data-zone="removed"]');
    const discard = page.locator('.player-field:not(.opponent) [data-zone="discard"]');
    await discard.locator('[data-show-count]').click();
    await expect(discard.locator('[data-pile-count]')).toHaveText('0');
    await expect(discard.locator('[data-pile-count]')).toBeVisible();
    await page.clock.fastForward(2100);
    await expect(discard.locator('[data-pile-count]')).toBeHidden();
    await expect(deckCounts).toHaveText(['50', '47']);
    await discard.locator('[data-show-count]').click();
    await deck.locator('[data-show-count]').click();
    await expect(discard.locator('[data-pile-count]')).toBeHidden();
    const initialHeight = (await removed.boundingBox()).height;
    await expect(removed.locator('.zone-label')).toContainText('3');
    await expect(removed.locator('.pile-cover')).toHaveCount(1);
    await inspectPile(removed);
    await expect(page.locator('#pile-dialog')).toBeVisible();
    await expect(page.locator('#pile-cards .card')).toHaveCount(3);
    await page.locator('#pile-cards .card').first().click();
    await expect(page.locator('#pile-dialog')).toBeHidden();
    await page.locator('#destination').selectOption('discard');
    await page.locator('#move-selected').click();
    await expect(removed.locator('.zone-label')).toContainText('2');
    expect((await removed.boundingBox()).height).toBe(initialHeight);
    await expect(discard.locator('.zone-label')).toContainText('1');
    await expect(page.locator('#card-zoom')).toBeHidden();
    await inspectPile(discard);
    await expect(page.locator('#pile-cards .card')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('#pile-dialog')).toBeHidden();
    await inspectPile(removed);
    await page.locator('#pile-cards .card').first().click();
    await page.getByRole('button', {name:'Flip',exact:true}).click();
    await page.locator('#close-card-zoom').click();
    await switchSeat();
    await expect(deckCounts).toHaveText(['47', '50']);
    await expect(page.locator('.opponent [data-zone=removed] .pile-cover img')).toHaveAttribute('src',/^\/assets\/dragon-ball-online-card-back\.webp(?:\?|$)/);
    await inspectPile(page.locator('.opponent [data-zone="removed"]'));
    await page.locator('#pile-cards .card').first().click();
    await expect(page.locator('#inspect h2')).toHaveText('Face-down card');
    await expect(page.locator('#move-selected')).toHaveCount(0);
    await expect(page.locator('#inspect')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.locator('#close-card-zoom').click();
    await switchSeat();
    await removed.scrollIntoViewIfNeeded();
    await page.screenshot({path:`test-results/compact-piles-${width}.png`});
  });
}
