import { test, expect } from '@playwright/test';

test('practice refresh retains the current hand, deck count, counters and turn; confirmed concession returns to the lobby', async ({page}) => {
  await page.goto('/arena/');
  await page.selectOption('#arena-format','z');
  await page.getByRole('button', {name:'Playtest', exact:true}).click();
  await page.getByRole('button', {name:'Start', exact:true}).click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Declare');
  const cards = await page.locator('#hand [data-card]').evaluateAll(els => els.map(el => el.dataset.card));
  const counters = await page.locator('.player-field:not(.opponent) .mp-readout').textContent();
  await page.reload();
  await expect(page.locator('#table')).toBeVisible();
  await expect(page.locator('#lobby')).toBeHidden();
  await expect(page.locator('#hand .card')).toHaveCount(3);
  expect(await page.locator('#hand [data-card]').evaluateAll(els => els.map(el => el.dataset.card))).toEqual(cards);
  await expect(page.locator('.player-field:not(.opponent) .mp-readout')).toHaveText(counters);
  await expect(page.locator('.player-field:not(.opponent) [data-zone=deck] .zone-label')).toContainText('47');
  await expect(page.locator('#turn-bar')).toContainText('Declare');
  await expect(page.locator('#hand .card')).toHaveCount(3);
  const sound = page.locator('#arena-sound');
  const initial = await sound.getAttribute('aria-pressed');
  await sound.click();
  await expect(sound).not.toHaveAttribute('aria-pressed',initial);
  await page.locator('#concede').click();
  await expect(page.locator('#cancel-concede')).toBeFocused();
  await page.locator('#cancel-concede').click();
  await expect(page.locator('#concede-dialog')).toBeHidden();
  await page.locator('#concede').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#concede-dialog')).toBeHidden();
  await expect(page.locator('#turn-bar')).toContainText('Declare');
  await page.locator('#concede').click();
  await page.locator('#confirm-concede').click();
  await page.locator('.results-proceed').click();
  await page.locator('[data-results=close]').click();
  await page.locator('[data-return-lobby]').click();
  await page.reload();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#table')).toBeHidden();
});

test('Playtest computer blocks, responds with an attack and waits for the player through refresh', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/arena/');
  await page.selectOption('#arena-format','z');
  await page.getByRole('button',{name:'Playtest',exact:true}).click();
  // Fix only the opening shuffle so the same real deck always offers the
  // defender a matching block and an affordable counterattack.
  await page.evaluate(() => {
    const key = 'score-arena-session-v1', session = JSON.parse(sessionStorage.getItem(key));
    const deck = session.game.players[1].zones.deck;
    const openers = ['saiyan-056-red-side-kick','saiyan-007-red-reverse-punch','saiyan-054-red-knee-strike'];
    deck.unshift(...openers.map(id => deck.splice(deck.findIndex(c => c.id === id),1)[0]));
    sessionStorage.setItem(key,JSON.stringify(session));
  });
  await page.reload();
  await page.locator('#start-practice-match').click();
  await expect(page.locator('#arena-matchup')).toBeHidden();
  await page.locator('#turn-bar').getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.locator('#turn-bar .phase-name')).toHaveText('Declare');
  await page.locator('#turn-bar').getByRole('button',{name:'Enter Combat',exact:true}).click();
  await expect(page.locator('.opponent .hand-size')).toHaveText('3');
  await page.locator('.player-field:not(.opponent) [data-zone=mp] .card').click();
  await page.locator('[data-card-action=combatPower]').click();
  await expect(page.locator('#log')).toContainText('with Red Side Kick');
  await expect(page.locator('#combat-response-status')).toHaveText('Computer attacked');
  await page.reload();
  await expect(page.locator('#take-hit')).toBeVisible();
  const currentVersion = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.version);
  const version = await currentVersion();
  await page.waitForTimeout(900);
  expect(await currentVersion()).toBe(version);
  await page.locator('#take-hit').click();
  await expect(page.locator('#combat-response')).toBeHidden();
  await expect(page.locator('#turn-bar [data-action=passAttack]')).toBeEnabled();
});
