import {test,expect} from '@playwright/test';

for (const viewport of [{width:390,height:844},{width:1120,height:840}]) {
 test(`Blue Double Barrel deals 10 unless blocked or reduced by Vegeta at ${viewport.width}px`,async ({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport,reducedMotion:'reduce'}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
   await page.goto('/arena/');
   await page.evaluate(async()=>{
    const {newGame,addPlayer,act}=await import('/game.js');
    const {practiceDeck}=await import('/practice-deck.js');const {catalog}=await import('/cards/catalog.js');
    const g=newGame();addPlayer(g,'a','Goku');addPlayer(g,'b','Vegeta');
    for(let i=0;i<2;i++)act(g,i,{type:'load',deck:practiceDeck(!!i)});
    act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
    g.phase='Combat';g.turn=g.combatActor=0;
    const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
    // Isolate the printed damage from Sensei bonuses, Dragon Balls and Endurance.
    for(const player of g.players)player.sensei=null;
    g.players[0].zones.hand=[card('baby-030-blue-double-barrel')];
    g.players[1].zones.deck=Array.from({length:30},()=>card('saiyan-006-red-lunge-punch'));
    g.players[1].zones.hand=[card('cell-001-blue-sliding-dodge'),card('frieza-p9-red-blocking-hand'),card('saiyan-006-red-lunge-punch')];
    sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',game:g,seat:0,version:1}));
   });
   await page.reload();
   const attack=page.locator('#hand .can-attack');
   await attack.click();
   await expect(page.locator('#inspect')).toHaveText('If unblocked · 10 life cards');
   await page.locator('#close-card-zoom').click();
   await attack.press('Shift+Enter');
   await page.locator('#combat-switch-seat').click();
   await expect(page.locator('#combat-response-name')).toHaveText('Blue Double Barrel');
   await expect(page.locator('#hand .can-defend')).toHaveCount(1);
   await expect(page.locator('#hand .hand-defense-label')).toHaveText('Block');
   await expect(page.locator('#combat-response-detail')).toContainText('10 life cards');
   await page.locator('#choose-defense').click();
   await expect(page.locator('.defense-option strong')).toHaveText(['Blue Sliding Dodge','Vegeta']);
   await page.locator('#defense-close').click();
   await page.locator('#hand').scrollIntoViewIfNeeded();
   await page.screenshot({path:`test-results/arena-defense-${viewport.width}.png`,fullPage:true});
   const block = page.locator('#hand .can-defend');
   const bounds = await block.boundingBox();
   // The next card covers the center of this card in the resting fan.
   await block.click({position: {x: 12, y: Math.round(bounds.height / 2)}});
   await page.getByRole('button',{name:'Block with this card',exact:true}).click();
   await expect(page.locator('#combat-response')).toBeHidden();
   await expect(page.locator('#hand .can-defend')).toHaveCount(0);
   await expect(page.locator('#log')).toContainText('0 damage applied');
   await expect(page.locator('.arena-impact')).toHaveText('Blocked');
   await expect(page.locator('.arena-impact.is-hit')).toHaveCount(0);
   const remaining=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players[1].zones.deck.length);
   const undoDefense=async()=>{
    await page.evaluate(async()=>{
     const {act}=await import('/game.js'),key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key));
     act(saved.game,1,{type:'undo'});sessionStorage.setItem(key,JSON.stringify(saved));
    });
    await page.reload();
    await expect(page.locator('#combat-response-detail')).toContainText('10 life cards');
    await expect(page.locator('#hand .can-defend')).toHaveCount(1);
   };
   expect(await remaining()).toBe(30);
   await undoDefense();
   await page.locator('#choose-defense').click();
   await page.getByRole('button',{name:'Use Vegeta from Main Personality'}).click();
   await expect(page.locator('#log')).toContainText('2 life cards applied');
   expect(await remaining()).toBe(28);
   await undoDefense();
   await page.locator('#take-hit').click();
   await expect(page.locator('#log')).toContainText('10 life cards applied');
   expect(await remaining()).toBe(20);
   await expect(page.locator('#hand .can-defend')).toHaveCount(0);
   await expect(page.locator('.arena-impact')).toHaveText('10 life cards');
   await expect(page.locator('.arena-pile-notice').filter({hasText:'Discarded ×10'})).toBeVisible();
   await expect(page.locator('.arena-pile-flight')).toHaveCount(0);
   expect(errors).toEqual([]);
  } finally {await page.close();}
 });
}

for (const mode of ['banish', 'keep', 'computer']) {
 test(`Orange Stare Down reveals Orange Vegeta's Assault and resumes after Endurance · ${mode}`, async ({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize(mode==='banish'?{width:320,height:640}:{width:800,height:1060});
  await page.goto('/arena/');
  await page.evaluate(async mode=>{
    const {newGame,addPlayer,act}=await import('/game.js');
    const {practiceDeck}=await import('/practice-deck.js');
    const {catalog}=await import('/cards/catalog.js');
    const g=newGame('z'); addPlayer(g,'a','Attacker');addPlayer(g,'b',mode==='computer'?'Computer':'Defender');
    for(let i=0;i<2;i++)act(g,i,{type:'load',deck:practiceDeck(!!i)});
    act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});
    g.phase='Combat';g.turn=g.combatActor=0;
    if(mode==='computer')g.computerSeat=1;
    const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
    for(const p of g.players){p.sensei=null;p.zones.hand=[];p.stages=10;}
    g.players[1].tokui='Red';
    const attack=card('android-070-orange-stare-down');
    g.players[0].zones.hand=[attack];
    g.players[1].zones.deck=[card('kid-buu-065-orange-vegeta-s-assault'),...Array.from({length:20},()=>card('saiyan-006-red-lunge-punch'))];
    act(g,0,{type:'attack',from:'hand',uid:attack.uid});
    if(mode!=='banish')act(g,1,{type:'respond',attackVersion:g.pendingAttack.version,choice:'take'});
    sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',game:g,seat:mode==='banish'?1:0,version:1}));
  },mode);
  await page.reload();
  if(mode==='banish') await page.locator('#take-hit').click();
  if(mode==='keep'){
    await expect(page.locator('#combat-response-note')).toHaveText('Defender decides whether to use Endurance.');
    await expect(page.locator('#combat-defender-actions')).toBeHidden();
    await page.locator('#combat-switch-seat').click();
  }
  if(mode!=='computer'){
    await expect(page.locator('#combat-response-name')).toHaveText('Orange Stare Down');
    await expect(page.locator('#combat-response-detail')).toHaveText("Orange Vegeta's Assault · Endurance 3 · 3 life cards remaining");
    await expect(page.locator('#use-endurance')).toHaveText('Banish · Prevent 3');
    for (const id of ['use-endurance','skip-endurance']) await expect(page.locator('#'+id)).toBeInViewport({ratio:.99});
    await page.locator(mode==='banish'?'#use-endurance':'#skip-endurance').click();
  }
  const outcome=()=>page.evaluate(()=>{
    const g=JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game;
    const zones=g.players[1].zones;
    return [!!g.pendingAttack,g.lastDamage?.prevented,g.lastDamage?.life,zones.removed.some(c=>c.id==='kid-buu-065-orange-vegeta-s-assault')];
  });
  await expect.poll(outcome).toEqual(mode==='keep'?[false,0,4,false]:[false,3,1,true]);
  await expect(page.locator('#combat-response')).toBeHidden();
  expect(errors).toEqual([]);
 });
}
