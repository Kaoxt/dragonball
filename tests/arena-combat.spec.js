import {test, expect} from '@playwright/test';
import {practiceDeck} from '../public/practice-deck.js';
import {catalog} from '../public/cards/catalog.js';

test('two seats see combat reveals and a defender can keep a block, reconnect, and play it later', async ({browser, baseURL}) => {
  test.setTimeout(75000);
  const host = await browser.newPage({baseURL, viewport:{width:1120,height:840}});
  const guest = await browser.newPage({baseURL, viewport:{width:390,height:844}});
  const pages = [host, guest];
  try {
    for (const page of pages) await page.goto('/arena/');
    for(const [i,page] of pages.entries()) {
      const deck = practiceDeck(!!i);
      const id = i ? 'frieza-p9-red-blocking-hand' : 'saiyan-006-red-lunge-punch';
      deck.cards = [{...catalog.find(c=>c.id===id),qty:12}];
      await page.locator('#lobby-import').click();
      await page.locator('#deck-text').fill(JSON.stringify(deck));
      await page.locator('#deck-form button[type=submit]').click();
    }
    await host.selectOption('#arena-format','z');
    await host.selectOption('#table-visibility','private');
    await host.locator('#name').fill('Goku'); await host.locator('#create').click();
    await expect(host).toHaveURL(/#[a-f0-9]{32}$/);
    const room = new URL(host.url()).hash.slice(1);
    const directory=await guest.request.get('/api/rooms');
    expect((await directory.json()).tables.some(t=>t.id===room)).toBe(false);
    await guest.locator('#name').fill('Vegeta'); await guest.locator('#room-code').fill(room);
    await guest.locator('#join-form button').click();
    await host.locator('[data-action=start]').click();
    for (const page of pages) await page.locator('[data-action=ready]').click();
    await host.getByRole('button',{name:'Continue', exact:true}).click();
    await host.getByRole('button',{name:'Enter Combat', exact:true}).click();
    await expect(guest.locator('#turn-bar .phase-name')).toHaveText('Attack');
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    for (const page of pages) {
      await expect(page.locator('#arena-combat-notice')).toBeHidden();
      await expect(page.locator('#arena-draw-layer')).toBeHidden({timeout:15000});
    }
    let forecast;
    const attack = async () => {
      await host.locator('#hand .can-attack').first().press('Enter');
      forecast = (await host.locator('#inspect .attack-damage-preview').innerText()).replace('If unblocked · ', 'Damage · ');
      await host.locator('#close-card-zoom').click();
      await host.locator('#hand .can-attack').first().press('Shift+Enter');
    };
    await attack();
    await expect(host.locator('#combat-response-status')).toHaveText('Waiting for Vegeta');
    await expect(host.locator('#arena-play-reveal-name')).toHaveText('Red Lunge Punch');
    await expect(host.locator('#arena-play-reveal-destination')).toHaveText(forecast);
    await expect(guest.locator('#combat-response-art')).toBeVisible();
    await expect(guest.locator('#arena-play-reveal')).toBeHidden();
    await expect(host.locator('#choose-defense')).toBeHidden();
    await expect(guest.locator('[data-action=damage]')).toHaveCount(0);
    await guest.locator('#choose-defense').click();
    await expect(guest.locator('.defense-option')).toHaveCount(3);
    await guest.locator('#defense-close').click();
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    await guest.locator('#take-hit').click();
    for(const page of pages) await expect(page.locator('#combat-response')).toBeHidden();
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    await expect(host.locator('#log')).toContainText('took the hit from Red Lunge Punch');
    await guest.locator('[data-action=passAttack]').click();
    await attack();
    await expect(guest.locator('#combat-response')).toBeVisible();
    await guest.reload();
    await expect(guest.locator('#combat-response-name')).toHaveText('Red Lunge Punch');
    await expect(guest.locator('#arena-play-reveal')).toBeHidden();
    await guest.locator('#hand .can-defend').first().press('Enter');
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

test('a waiting public table is discoverable and becomes unlisted when joined',async({browser,baseURL})=>{
  test.setTimeout(90000);
  const host=await browser.newPage({baseURL,viewport:{width:1240,height:900}});
  const guest=await browser.newPage({baseURL,viewport:{width:390,height:844}});
  const tables=async()=> (await (await guest.request.get('/api/rooms')).json()).tables;
  try {
    await host.goto('/arena/');
    await host.locator('#name').fill('Lobby host');
    await host.locator('#create').click();
    await expect(host).toHaveURL(/#[a-f0-9]{32}$/);
    const room=host.url().split('#')[1];
    await expect.poll(tables).toContainEqual({id:room,host:'Lobby host',format:'expanded'});
    await guest.goto('/arena/');
    await guest.locator('#name').fill('Guest');
    await guest.selectOption('#arena-format','z');
    await guest.locator('[data-room="'+room+'"]').click();
    await expect(host.locator('[data-action=start]')).toBeEnabled();
    await expect(guest.locator('#setup-bar .setup-format')).toHaveText('Expanded');
    await expect.poll(async()=>(await tables()).some(t=>t.id===room)).toBe(false);
  } finally {
    await host.close();await guest.close();
  }
});
