import {test, expect} from '@playwright/test';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';

test('two seats see combat reveals and a defender can keep a block, reconnect, and play it later', async ({browser, baseURL}) => {
  test.setTimeout(75000);
  const host = await browser.newPage({baseURL, viewport:{width:1120,height:840}});
  const guest = await browser.newPage({baseURL, viewport:{width:390,height:844}, reducedMotion:'reduce'});
  const pages = [host, guest];
  try {
    for (const page of pages) await page.goto('/arena/');
    await host.locator('#name').fill('Goku'); await host.locator('#create').click();
    await expect(host).toHaveURL(/#[a-f0-9]{32}$/);
    const room = new URL(host.url()).hash.slice(1);
    await guest.locator('#name').fill('Vegeta'); await guest.locator('#room-code').fill(room);
    await guest.locator('#join-form button').click();
    for(const [i,page] of pages.entries()) {
      const deck = practiceDeck(!!i);
      const id = i ? 'frieza-p9-red-blocking-hand' : 'saiyan-006-red-lunge-punch';
      deck.cards = [{...catalog.find(c=>c.id===id),qty:4}];
      await page.locator('#open-deck').click();
      await page.locator('#deck-text').fill(JSON.stringify(deck));
      await page.locator('#deck-form button[type=submit]').click();
    }
    await host.locator('[data-action=start]').click();
    for (const page of pages) await page.locator('[data-action=ready]').click();
    for (const page of pages) await page.locator('[data-action=draw3]').click();
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    await expect(host.locator('#hand .arena-draw-pending')).toHaveCount(0,{timeout:15000});
    let forecast;
    const attack = async () => {
      await host.locator('#hand .card').first().click();
      forecast = (await host.locator('#inspect .attack-damage-preview').innerText()).replace('If unblocked · ', 'Damage · ');
      await host.getByRole('button',{name:'Use physical attack', exact:true}).click();
    };
    await attack();
    for(const page of pages) {
      await expect(page.locator('#arena-play-reveal[data-combat=attack] #arena-play-reveal-name')).toBeVisible();
      await expect(page.locator('#arena-play-reveal[data-combat=attack] #arena-play-reveal-name')).toHaveText('Red Lunge Punch');
      await expect(page.locator('#arena-play-reveal-destination')).toHaveText(forecast);
      await expect(page.locator('#combat-response')).toBeVisible();
    }
    await expect(host.locator('#combat-response-status')).toHaveText('Waiting for Vegeta');
    await expect(host.locator('#choose-defense')).toBeHidden();
    await expect(guest.locator('[data-action=damage]')).toBeDisabled();
    await guest.locator('#choose-defense').click();
    await expect(guest.locator('.defense-option')).toHaveCount(3);
    await guest.locator('#defense-close').click();
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    await guest.locator('#take-hit').click();
    for(const page of pages) await expect(page.locator('#combat-response')).toBeHidden();
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    await expect(host.locator('#log')).toContainText('took the hit from Red Lunge Punch');
    await expect(guest.locator('[data-action=damage]')).toBeEnabled();
    await attack();
    await expect(guest.locator('#combat-response')).toBeVisible();
    await guest.reload();
    await expect(guest.locator('#combat-response-name')).toHaveText('Red Lunge Punch');
    await expect(guest.locator('#arena-play-reveal')).toBeHidden();
    await guest.locator('#hand .card').first().click();
    await guest.getByRole('button',{name:'Block with this card',exact:true}).click();
    for(const page of pages) {
      await expect(page.locator('#arena-play-reveal[data-combat=block] #arena-play-reveal-name')).toHaveText('Red Blocking Hand');
      await expect(page.locator('#arena-play-reveal-destination')).toHaveText('Stopped Red Lunge Punch');
      await expect(page.locator('#log')).toContainText('blocked Red Lunge Punch with Red Blocking Hand.');
    }
    await expect(guest.locator('#hand .card')).toHaveCount(2);
  } finally {
    await Promise.all(pages.map(page=>page.close()));
  }
});
