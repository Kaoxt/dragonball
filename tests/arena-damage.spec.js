import {test,expect} from '@playwright/test';

for (const viewport of [{width:390,height:844},{width:1120,height:840}]) {
 test(`defender highlights and automatic damage survive undo and reload at ${viewport.width}px`,async ({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport,reducedMotion:'reduce'}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
   await page.goto('/arena/');
   await page.evaluate(async()=>{
    const {newGame,addPlayer,act}=await import('/game.js?v=20261206-auto-damage');
    const {practiceDeck}=await import('/practice-deck.js');const {catalog}=await import('/cards/catalog.js');
    const g=newGame();addPlayer(g,'a','Goku');addPlayer(g,'b','Vegeta');
    for(let i=0;i<2;i++)act(g,i,{type:'load',deck:practiceDeck(!!i)});
    act(g,0,{type:'start'});act(g,0,{type:'ready'});act(g,1,{type:'ready'});g.phase='Combat';
    const card=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
    const attack=card('frieza-005-red-energy-disk');g.players[0].zones.hand=[attack];
    g.players[1].zones.hand=[card('cell-001-blue-sliding-dodge'),card('frieza-p9-red-blocking-hand'),card('saiyan-006-red-lunge-punch')];
    act(g,0,{type:'attack',from:'hand',uid:attack.uid});
    sessionStorage.setItem('score-arena-session-v1',JSON.stringify({kind:'practice',game:g,seat:1,version:1}));
   });
   await page.reload();
   await expect(page.locator('#combat-response')).toBeVisible();
   await expect(page.locator('#hand .can-defend')).toHaveCount(1);
   await expect(page.locator('#hand .hand-defense-label')).toHaveText('Block');
   await expect(page.locator('#combat-response-detail')).toContainText('2 life cards');
   await expect(page.locator('#combat-response-note')).toContainText('Vegeta');
   await page.locator('#choose-defense').click();
   await expect(page.locator('.defense-option')).toHaveCount(1);
   await expect(page.locator('.defense-option strong')).toHaveText('Blue Sliding Dodge');
   await page.locator('#defense-close').click();
   await page.locator('#hand').scrollIntoViewIfNeeded();
   await page.screenshot({path:`test-results/arena-defense-${viewport.width}.png`,fullPage:true});
   // The compact fan exposes each card's left strip. Preview and click that
   // visible part instead of a center point covered by the next card.
   const blocker=page.locator('#hand .can-defend');
   const point=await blocker.evaluate(card=>{
    const slot=card.parentElement,r=slot.getBoundingClientRect();
    const next=slot.nextElementSibling?.getBoundingClientRect().left ?? r.right;
    return {x:(r.left+next)/2,y:r.top+r.height/2};
   });
   await page.mouse.move(point.x,point.y);
   await expect.poll(()=>blocker.evaluate(el=>Math.hypot(new DOMMatrix(getComputedStyle(el).transform).a,new DOMMatrix(getComputedStyle(el).transform).b))).toBeGreaterThan(1.1);
   await page.mouse.click(point.x,point.y);
   await page.getByRole('button',{name:'Block with this card',exact:true}).click();
   await expect(page.locator('#combat-response')).toBeHidden();
   await expect(page.locator('#hand .can-defend')).toHaveCount(0);
   await expect(page.locator('#log')).toContainText('0 damage applied');
   // Restore the block through the reducer; manual table tools are no longer exposed.
   await page.evaluate(async()=>{const {act}=await import('/game.js');const key='score-arena-session-v1';const saved=JSON.parse(sessionStorage.getItem(key));act(saved.game,1,{type:'undo'});sessionStorage.setItem(key,JSON.stringify(saved));});
   await page.reload();await expect(page.locator('#combat-response')).toBeVisible();
   await expect(page.locator('#hand .can-defend')).toHaveCount(1);
   await page.locator('#take-hit').click();
   await expect(page.locator('#log')).toContainText('2 life cards applied');
   await expect(page.locator('#hand .can-defend')).toHaveCount(0);
   expect(errors).toEqual([]);
  } finally {await page.close();}
 });
}
