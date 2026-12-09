import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
});
async function start(page,testInfo) {
 await page.goto('/arena/');await expect(page.locator('#arena-results')).toBeHidden();await page.locator('#practice').click();await page.locator('#start-draw-test').click();
 if(testInfo){
  const bounds=await page.locator('#arena-matchup').evaluate(el=>{const d=el.getBoundingClientRect(),b=el.querySelector('.matchup-skip').getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,dialogTop:d.top,dialogBottom:d.bottom,width:innerWidth,height:innerHeight};});
  expect(bounds.top).toBeGreaterThanOrEqual(Math.max(0,bounds.dialogTop));expect(bounds.bottom).toBeLessThanOrEqual(Math.min(bounds.height,bounds.dialogBottom));expect(bounds.left).toBeGreaterThanOrEqual(0);expect(bounds.right).toBeLessThanOrEqual(bounds.width);
  await page.locator('#arena-matchup').screenshot({path:testInfo.outputPath('character-intro.png'),animations:'disabled'});
 }
 await page.locator('.matchup-skip').click();await expect(page.locator('#hand .card')).toHaveCount(3);
 await expect(page.locator('#arena-draw-layer')).toBeHidden();
}
for(const width of [320,390,1440])test(`character HUD, card proportions and neutral hand at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});await start(page,width===390?testInfo:null);
 const mat=page.locator('.shared-playmat');
 for(const side of await page.locator('.player-field').all()){
  const card=side.locator('.starting-slot[data-zone=mp]>.card'),readout=side.locator('.mp-readout');
  await expect(card).not.toHaveAttribute('data-movable');await expect(side.locator('[data-zone=mastery]>.card')).not.toHaveAttribute('data-movable');
  await expect(side.locator('.player-avatar')).toHaveAttribute('src',/saiyan-(158|173)/);
  await expect(side.locator('.hand-size')).toHaveText(/^\d+$/);await expect(side.locator('.hand-size')).toHaveAttribute('aria-label',/^Hand:/);
  await expect(side.locator('.anger-readout')).toHaveText(/^\d+$/);
  const [c,r]=await side.evaluate(el=>[el.querySelector('.starting-slot[data-zone=mp]>.card'),el.querySelector('.mp-readout')].map(node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));expect(Math.abs(c.x+c.width/2-r.x-r.width/2)).toBeLessThan(2);expect(r.y).toBeGreaterThan(c.y+c.height-4);
  for(const area of ['mp','mastery','deck','discard','removed','senseiDeck']){
   const surface=side.locator(`.arena-dock [data-zone=${area}]`).locator('.card,.pile-cover').first();
   const ratio=await surface.evaluate(el=>el.offsetWidth/el.offsetHeight);expect(Math.abs(ratio-5/7)).toBeLessThan(.025);
  }
 }
 const scales=await page.locator('#hand .card').evaluateAll(cards=>cards.map(c=>Math.hypot(new DOMMatrix(getComputedStyle(c).transform).a,new DOMMatrix(getComputedStyle(c).transform).b)));
 expect(scales.every(s=>s<=1.001)).toBe(true);
 const bounds=await page.locator('#hand').evaluate(hand=>{
   const fan=hand.getBoundingClientRect();
   return [...hand.querySelectorAll('.card')].map(card=>{
     const r=card.getBoundingClientRect();
     return r.left>=fan.left-1 && r.right<=fan.right+1 && r.top>=fan.top-1 && r.bottom<=fan.bottom+1;
   });
 });
 expect(bounds).toEqual([true,true,true]);
 const stacking=await page.locator('#hand .hand-slot').evaluateAll(slots=>slots.map(s=>Number(s.style.zIndex)));expect(stacking[2]).toBeGreaterThan(stacking[1]);
 await mat.screenshot({path:testInfo.outputPath(`character-table-${width}.png`),animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const mp=page.locator('.player-field:not(.opponent) [data-zone=mp]>.card');await mp.scrollIntoViewIfNeeded();const rect=await mp.boundingBox();
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+50,rect.y-70,{steps:5});await page.mouse.up();
 await expect(page.locator('.drag-ghost')).toHaveCount(0);await expect(mp).toBeVisible();
});

test('legal cards pulse, used Mastery stops, upright plays have no visible caption',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await start(page);
 await page.evaluate(async()=>{
  const{catalog}=await import('/cards/catalog.js');const k='score-arena-session-v1',s=JSON.parse(sessionStorage.getItem(k)),g=s.game,p=g.players[0];
  g.phase='Combat';g.turn=0;g.combatActor=0;p.stages=10;
  const c=id=>({...catalog.find(c=>c.id===id),uid:crypto.randomUUID()});
  p.zones.hand=[c('frieza-005-red-energy-disk')];p.zones.discard=[c('saiyan-006-red-lunge-punch')];
  p.zones.noncombat=[c('frieza-013-empowerment')];sessionStorage.setItem(k,JSON.stringify(s));
 });await page.reload();
 const mastery=page.locator('.player-field:not(.opponent) [data-zone=mastery]>.card');
 await expect(mastery).toHaveClass(/is-available/);await expect(page.locator('#hand .card')).toHaveClass(/is-available/);
 await expect(page.locator('.opponent .is-available')).toHaveCount(0);
 await mastery.click();await page.getByRole('button',{name:'Use Mastery Power',exact:true}).click();
 await expect(mastery).not.toHaveClass(/is-available/);
 await page.evaluate(async()=>{const k='score-arena-session-v1',s=JSON.parse(sessionStorage.getItem(k));s.game.combatActor=0;sessionStorage.setItem(k,JSON.stringify(s));});await page.reload();
 await page.locator('#hand .card').click();await page.locator('[data-card-action=combatPower]').click();
 const reveal=page.locator('#arena-play-reveal');await expect(reveal).toBeVisible();
 const art=reveal.locator('.arena-play-reveal-art');expect(await art.evaluate(el=>getComputedStyle(el).transform)).toBe('none');
 expect(await reveal.locator('.arena-play-reveal-caption').evaluate(el=>getComputedStyle(el).clipPath)).toBe('inset(50%)');
 await reveal.screenshot({path:testInfo.outputPath('upright-play.png'),animations:'disabled'});
});
for(const win of [true,false])test(`match ${win?'victory':'defeat'} opens celebration then results and Battle Log`,async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await start(page);
 if(win)await page.locator('#switch-seat').click();
 page.once('dialog',d=>d.accept());await page.locator('#concede').click();
 // In practice the currently selected seat is the conceding player; switch to
 // the winning seat in the saved state to exercise the winner's live view too.
 if(win){await page.evaluate(()=>{const k='score-arena-session-v1',s=JSON.parse(sessionStorage.getItem(k));s.seat=0;sessionStorage.setItem(k,JSON.stringify(s));});await page.reload();}
 const result=page.locator('#arena-results');await expect(result).toBeVisible();await expect(result.locator('h2')).toHaveText(win?'Victory!':'Defeat');await expect(result.locator('.results-heading>p')).toHaveText('Kaoxt');
 await result.screenshot({path:testInfo.outputPath(win?'victory.png':'defeat.png'),animations:'disabled'});
 await result.locator('[data-results=summary]').click();await expect(result.locator('.results-details')).toContainText('Turns played');
 await result.screenshot({path:testInfo.outputPath('results-summary.png'),animations:'disabled'});
 await result.getByRole('button',{name:'Battle Log',exact:true}).click();await expect(result.locator('.results-log')).toContainText('conceded the game');
 await result.getByRole('button',{name:'Back to Results'}).click();await result.getByRole('button',{name:'Return to Table'}).click();await expect(result).toBeHidden();
 await page.getByRole('button',{name:'Match Results',exact:true}).click();await expect(result.locator('.results-details')).toBeVisible();
 await page.reload();await expect(result.locator('.results-details')).toBeVisible();
});
