import {test, expect} from '@playwright/test';
import {practiceDeck} from '../public/practice-deck.js';

test('two seats see combat reveals and a defender can keep a block, reconnect, and play it later', async ({browser, baseURL}) => {
  test.setTimeout(120000);
  const host = await browser.newPage({baseURL, viewport:{width:1120,height:840}});
  const guest = await browser.newPage({baseURL, viewport:{width:390,height:844}});
  const pages = [host, guest];
  try {
    // Keep the real Worker and its shuffle. Use the table's search and move
    // actions after the draw so this scenario starts from two legal decks.
    for (const page of pages) {
      await page.addInitScript(()=>{
        window.WebSocket=class extends WebSocket {
          constructor(...args) {
            super(...args);
            if(!this.url.includes('/api/room/'))return;
            window.tableSocket=this;
            this.addEventListener('message',e=>{
              if(e.data==='pong')return;
              const data=JSON.parse(e.data);
              if(data.type==='state')window.tablePlayer=data.game.players[data.seat];
            });
          }
        };
      });
      await page.goto('/arena/');
    }
    for(const [i,page] of pages.entries()) {
      const deck = practiceDeck(!!i);
      await page.selectOption('#lobby-deck','@import');
      await page.locator('#deck-text').fill(JSON.stringify(deck));
      await page.locator('#deck-form button[type=submit]').click();
    }
    await host.selectOption('#arena-format','z');
    await host.selectOption('#table-visibility','private');
    await host.locator('#name').fill('Goku'); await host.locator('#create').click();
    await expect(host).toHaveURL(/#[a-f0-9]{32}$/);
    await expect(host.locator('#match-room #copy-invite')).toBeVisible();
    await expect(host.locator('#table')).toBeHidden();
    const room = new URL(host.url()).hash.slice(1);
    const directory=await guest.request.get('/api/rooms');
    expect((await directory.json()).tables.some(t=>t.id===room)).toBe(false);
    await guest.locator('#name').fill('Vegeta'); await guest.locator('#room-code').fill(room);
    await guest.locator('#join-form button').click();
    await host.locator('[data-action=start]').click();
    for (const page of pages) await page.locator('[data-action=ready]').click();
    await host.getByRole('button',{name:'Continue', exact:true}).click();
    await host.getByRole('button',{name:'Enter Combat', exact:true}).click();
    await expect(guest.locator('#turn-bar .phase-name')).toHaveText('Attack',{timeout:15000});
    await expect(guest.locator('#hand .card')).toHaveCount(3);
    for (const page of pages) {
      await expect(page.locator('#arena-combat-notice')).toBeHidden();
      await expect(page.locator('#arena-draw-layer')).toBeHidden({timeout:15000});
    }
    for (const [i,page] of pages.entries()) {
      await page.evaluate(async id=>{
        const ws=window.tableSocket;
        const play=action=>new Promise((resolve,reject)=>{
          const receive=e=>{
            if(e.data==='pong')return;
            ws.removeEventListener('message',receive);
            const msg=JSON.parse(e.data);
            msg.type==='error'?reject(Error(msg.error)):resolve();
          };
          ws.addEventListener('message',receive);
          ws.send(JSON.stringify(action));
        });
        for(const {uid} of window.tablePlayer.zones.hand)
          await play({type:'move',from:'hand',to:'deck',uid,bottom:true});
        await play({type:'search'});
        for(const {uid} of window.tablePlayer.searchCards.filter(c=>c.id===id))
          await play({type:'move',from:'deck',to:'hand',uid});
        await play({type:'shuffle'});
      }, i?'frieza-p9-red-blocking-hand':'saiyan-006-red-lunge-punch');
      await expect(page.locator('#hand .card')).toHaveCount(3);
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

test('a public table is unlisted on join and both players stay in chat until the host starts setup',async({browser,baseURL},info)=>{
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
    await expect(host.locator('#match-room #leave-match')).toBeVisible();
    await expect(host.locator('#table')).toBeHidden();
    await expect(host.locator('[data-action=start]')).toBeDisabled();
    await expect(host.locator('#match-room #chat')).toBeInViewport();
    await host.locator('#chat').fill('Want to play Expanded?');
    await host.locator('#chat').press('Enter');
    await expect(host.locator('.match-self p')).toHaveText('Want to play Expanded?');
    await host.screenshot({path:info.outputPath('waiting-host.png')});
    await guest.goto('/arena/');
    await guest.locator('#name').fill('Guest');
    await guest.selectOption('#arena-format','z');
    await guest.locator('[data-room="'+room+'"]').click();
    await expect(host.locator('[data-action=start]')).toBeEnabled();
    await expect(guest.locator('#match-format')).toHaveText('Expanded');
    await expect(guest.locator('[data-action=start]')).toBeHidden();
    for(const page of [host,guest]){
      await expect(page.locator('#match-room #chat')).toBeVisible();
      await expect(page.locator('#table')).toBeHidden();
      await expect(page.locator('#close-match-chat')).toBeHidden();
    }
    await expect.poll(async()=>(await tables()).some(t=>t.id===room)).toBe(false);
    await expect(guest.locator('.match-rival p')).toHaveText('Want to play Expanded?');
    await host.locator('#chat').fill('Good luck!');
    await guest.locator('#chat').fill('Ready!');
    await guest.locator('#chat').press('Enter');
    await expect(host.locator('.match-rival p')).toHaveText('Ready!');
    await expect(host.locator('#chat')).toHaveValue('Good luck!');
    await guest.reload();
    await expect(guest.locator('#match-room .match-self p')).toHaveText('Ready!');
    await expect(guest.locator('#match-room .match-rival p')).toHaveText('Want to play Expanded?');
    await expect(guest.locator('#match-room #chat')).toBeInViewport();
    await guest.screenshot({path:info.outputPath('guest-chat.png')});
    await host.getByRole('button',{name:'Go to Table'}).click();
    for(const page of [host,guest]){
      await expect(page.locator('#match-room')).toBeHidden();
      await expect(page.locator('#match-panel')).toBeHidden();
      await expect(page.locator('.shared-playmat')).toBeVisible();
      await expect(page.locator('#setup-bar .setup-format')).toHaveText('Expanded');
    }
    await guest.selectOption('#advancement-choice','discard');
    await expect(host.locator('#battle-log #log')).toContainText('will advance using 10 discarded cards.');
    await guest.reload();
    await expect(guest.locator('#advancement-choice')).toHaveValue('discard');
    await expect(guest.locator('#table')).toBeVisible();
    await expect(guest.locator('#match-room')).toBeHidden();
    await guest.locator('#battle-log-toggle').click();
    await guest.locator('#open-match-chat').click();
    await expect(guest.locator('.match-self p')).toHaveText('Ready!');
  } finally {
    await host.close();await guest.close();
  }
});

test('leaving an open table clears the chat draft before practice',async({page},info)=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/arena/');
  await page.locator('#name').fill('Mobile host');
  await page.locator('#create').click();
  const back=page.getByRole('button',{name:'Back to Lobby'});
  await expect(back).toBeInViewport();
  await expect(page.locator('#match-room [data-action=start]')).toBeDisabled();
  await page.screenshot({path:info.outputPath('mobile-host.png')});
  await page.locator('#chat').fill('An unsent message');
  await back.click();
  await page.locator('#practice').click();
  await expect(page.locator('.shared-playmat #start-practice-match')).toBeVisible();
  await expect(page.locator('#battle-log #chat')).toHaveValue('');
});
