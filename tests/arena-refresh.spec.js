import { test, expect } from '@playwright/test';

test('practice refresh retains the current hand, deck count, counters and turn; Leave exits', async ({page}) => {
  await page.goto('/arena/');
  await page.getByRole('button', {name:'Try a Solo Practice Table', exact:true}).click();
  await page.getByRole('button', {name:'Start Practice', exact:true}).click();
  await page.locator('.matchup-skip').click();
  await page.getByRole('button', {name:'Continue', exact:true}).click();
  await page.locator('#turn-bar').getByRole('button', {name:'Power Up', exact:true}).click();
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
  await page.locator('#battle-log-toggle').click();
  await page.locator('#arena-settings-tab').click();
  await expect(page.locator('#arena-settings-pane')).toBeVisible();
  await page.getByRole('button', {name:'Leave Table', exact:true}).click();
  await page.reload();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#table')).toBeHidden();
});
