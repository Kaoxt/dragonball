import {test,expect} from '@playwright/test';
import {existsSync,readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {isPersonality} from '../public/cards/card-types.js';
import {portraitCharacter,portraitUrl} from '../public/arena-portraits.js';
const productionCsp=readFileSync(new URL('../public/_headers',import.meta.url),'utf8').match(/Content-Security-Policy: (.+)/)[1];

test('published Main Personalities resolve to shared character artwork', () => {
 const portraits = new Map();
 for (const card of catalog.filter(isPersonality)) {
  const character = portraitCharacter(card);
  const src = portraitUrl(character);
  expect(src,card.id).toBeTruthy();
  portraits.set(character,src);
 }
 for (const [character,src] of portraits) {
  expect(existsSync(new URL('../public'+src,import.meta.url)),character).toBe(true);
 }
 const portraitFor = id => portraitUrl(portraitCharacter({id}));
 for (const id of ['saiyan-158-goku','frieza-125-super-saiyan-goku','baby-ht1-goku-the-victorious']) {
  expect(portraitFor(id)).toBe('/arena/portraits/goku.webp');
 }
 expect(portraitFor('fusion-099-den-goku')).toBe('/arena/portraits/den-goku.webp');
 expect(portraitFor('unknown-personality')).toBeNull();
});

test.beforeEach(async({page})=>{
 await page.route('**/arena/',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,headers:{...response.headers(),'content-security-policy':productionCsp}});
 });
 await page.route('**/api/auth/session',r=>r.fulfill({json:{user:{displayName:'Kaoxt',avatarUrl:''}}}));
});
async function start(page,testInfo) {
 await page.goto('/arena/');await expect(page.locator('#arena-results')).toBeHidden();await page.selectOption('#arena-format','z');await page.locator('#practice').click();await page.locator('#start-practice-match').click();
 if(testInfo){
  const mark=page.locator('#arena-matchup .matchup-vs img');
  await expect(mark).toHaveAccessibleName('VS');
  await expect(mark).toBeInViewport({ratio:1});
  await page.locator('#arena-matchup').screenshot({path:testInfo.outputPath('character-intro.png'),animations:'disabled'});
 }
 await expect(page.locator('#arena-matchup')).toBeHidden();await expect(page.locator('#hand .card')).toHaveCount(3);
 await expect(page.locator('#arena-draw-layer')).toBeHidden();
}
for(const width of [320,390,1440])test(`character HUD, card proportions and neutral hand at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});await start(page,width===390?testInfo:null);
 const mat=page.locator('.shared-playmat');
 const background=width<900?'charcoal-brush-portrait.webp':'charcoal-brush-landscape.webp';
 expect(await page.locator('body').evaluate(el=>getComputedStyle(el,'::before').backgroundImage)).toContain(background);
 expect(await page.locator('body').evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
 for(const side of await page.locator('.player-field').all()){
  const card=side.locator('.starting-slot[data-zone=mp]>.card'),readout=side.locator('.mp-readout');
  await expect(card).not.toHaveAttribute('data-movable');await expect(side.locator('[data-zone=mastery]>.card')).not.toHaveAttribute('data-movable');
  const portraitImage = side.locator('.player-avatar');
  await expect(portraitImage).toHaveAttribute('src',/\/arena\/portraits\/(goku|vegeta)\.webp$/);
  await portraitImage.evaluate(image=>image.decode());
  await expect(side.locator('.hand-size')).toHaveText(/^\d+$/);await expect(side.locator('.hand-size')).toHaveAttribute('aria-label',/^Hand:/);
  await expect(side.locator('.anger-readout')).toHaveText(/^\d+$/);
  await expect(side.locator('.arena-dock .mp-readout')).toHaveCount(0);
  await expect(side.locator('.player-badge .mp-readout')).toHaveCount(1);
  await expect(side.locator('.character-power>strong')).toHaveText(/^[\d,]+$/);
  await expect(readout).toHaveText(/^\d+$/);
  await expect(readout.locator('strong')).toHaveAttribute('aria-label',/^\d+ stages? above 0$/);
  for (const number of [readout.locator('strong'),side.locator('.character-power strong'),side.locator('.hand-size b')]) {
    expect(await number.evaluate(el=>getComputedStyle(el).fontFamily)).toContain('Arena Battle Numerals');
  }
  const bounds=await side.evaluate(el=>Object.fromEntries(['player-meta','player-identity','player-badge','mp-readout','character-avatar','badge-stats'].map(cls=>{const r=el.querySelector('.'+cls).getBoundingClientRect();return [cls,{x:r.x,y:r.y,right:r.right,bottom:r.bottom,height:r.height}]})));
  const b=bounds['player-badge'],r=bounds['mp-readout'];
  const art=await side.locator('.character-art').boundingBox(),power=await side.locator('.character-power strong').boundingBox();
  expect(power.y).toBeGreaterThanOrEqual(art.y+art.height);
  expect(r.x).toBeGreaterThanOrEqual(b.x);expect(r.right).toBeLessThanOrEqual(b.right+1);
  expect(r.y).toBeGreaterThanOrEqual(b.y);expect(r.bottom).toBeLessThanOrEqual(b.bottom+1);
  const opponent=await side.evaluate(el=>el.classList.contains('opponent'));
  expect(Math.abs(opponent?bounds['player-identity'].right-b.right:b.x-bounds['player-identity'].x)).toBeLessThan(1);
  for(const area of ['mp','mastery','deck','discard','removed','senseiDeck']){
   const surface=side.locator(`.arena-dock [data-zone=${area}]`).locator('.card,.pile-cover').first();
   const ratio=await surface.evaluate(el=>el.offsetWidth/el.offsetHeight);expect(Math.abs(ratio-5/7)).toBeLessThan(.025);
  }
 }
 const portraits=await page.locator('.player-badge .character-avatar').evaluateAll(els=>els.map(el=>{
  const image=el.querySelector('img'),art=el.querySelector('.character-art');
  return {loaded:image.complete && image.naturalWidth>0, color:getComputedStyle(el).getPropertyValue('--character-color'),splash:getComputedStyle(el,'::before').backgroundImage,ratio:parseFloat(getComputedStyle(image).width)/parseFloat(getComputedStyle(art).width),top:parseFloat(getComputedStyle(image).top)};
 }));
 expect(portraits[0].color).not.toBe(portraits[1].color);
 for(const portrait of portraits){expect(portrait.color).toMatch(/^#[a-f\d]{6}$/i);expect(portrait.splash).toContain('linear-gradient');expect(portrait.loaded).toBe(true);expect(portrait.ratio).toBeCloseTo(1);expect(portrait.top).toBe(0);}
 const scales=await page.locator('#hand .card').evaluateAll(cards=>cards.map(c=>Math.hypot(new DOMMatrix(getComputedStyle(c).transform).a,new DOMMatrix(getComputedStyle(c).transform).b)));
 expect(scales.every(s=>s<=1.001)).toBe(true);
 const bounds=await page.locator('#hand').evaluate(hand=>{
   const fan=hand.getBoundingClientRect();
   return [...hand.querySelectorAll('.card')].map(card=>{
     const r=card.getBoundingClientRect();
     const visibleHeight=Math.min(r.bottom,fan.bottom)-Math.max(r.top,fan.top);
     return r.left>=fan.left-1 && r.right<=fan.right+1 && visibleHeight>=fan.height*.65 &&
       r.bottom>fan.bottom && card.offsetHeight<card.offsetWidth*1.4;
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

test('the turn lights the acting player’s panel and long usernames fit both sides',async({page},testInfo)=>{
 await page.setViewportSize({width:960,height:1000});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/arena/');await page.selectOption('#arena-format','z');await page.locator('#practice').click();
 const badges=page.locator('#board .player-badge');
 const active=page.locator('#board .player-badge[aria-current=true]');
 await expect(badges).toHaveCount(2);
 await expect(active).toHaveCount(0);
 await page.locator('#start-practice-match').click();
 await expect(page.locator('#arena-matchup')).toBeHidden();
 await expect(page.locator('#turn-bar')).toContainText('Planning');
 await page.evaluate(()=>document.fonts.ready);
 const shortWidths=await badges.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().width));
 const names=['W'.repeat(23)+'A','W'.repeat(23)+'B'];
 await page.evaluate(names=>{
  const key='score-arena-session-v1',saved=JSON.parse(sessionStorage.getItem(key)),g=saved.game;
  delete g.computerSeat;g.turn=0;g.combatActor=0;g.phase='Combat';g.combatPasses=0;
  g.players.forEach((p,i)=>{p.name=names[i];});
  g.players[1].zones.hand=g.players[1].zones.deck.splice(0,5);
  sessionStorage.setItem(key,JSON.stringify(saved));
 },names);
 await page.reload();
 await expect(active.locator('.player-name')).toHaveText(names[0]);
 await page.evaluate(()=>document.fonts.ready);
 const longWidths=await badges.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().width));
 longWidths.forEach((width,i)=>expect(width).toBeGreaterThan(shortWidths[i]));
 await page.locator('#turn-bar [data-action=passAttack]').click();
 await expect(active.locator('.player-name')).toHaveText(names[1]);
 await expect(page.locator('#turn-bar h2')).toContainText(names[1]);
 expect(await active.evaluate(el=>getComputedStyle(el,'::after').clipPath)).toContain('polygon');
 expect(await badges.last().evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
 for(const width of [320,390,768,960,1440]){
  await page.setViewportSize({width,height:1000});
  for(const badge of await badges.all()){
   const fits=await badge.evaluate(el=>{
    const mat=el.closest('.shared-playmat').getBoundingClientRect(),box=el.getBoundingClientRect();
    const name=el.querySelector('.player-name'),stats=el.querySelector('.badge-stats').getBoundingClientRect();
    const avatar=el.querySelector('.character-avatar').getBoundingClientRect(),range=document.createRange();
    range.selectNodeContents(name);
    const separate=(a,b)=>a.right<=b.left+1 || a.left>=b.right-1 || a.bottom<=b.top+1 || a.top>=b.bottom-1;
    return box.left>=mat.left && box.right<=mat.right+1 && name.scrollWidth<=name.clientWidth+1 &&
      [...range.getClientRects()].every(line=>line.left>=box.left && line.right<=box.right+1 && line.top>=box.top && line.bottom<=box.bottom+1 && separate(line,avatar) && separate(line,stats));
   });
   expect(fits,`full username and stats at ${width}px`).toBe(true);
  }
  const hand=await page.locator('.opponent-hand-backs').boundingBox(),hud=await badges.first().boundingBox();
  expect(hand.y>=hud.y+hud.height-1 || hand.x+hand.width<=hud.x+1).toBe(true);
  const fan=await page.locator('#hand').boundingBox(), self=await badges.last().boundingBox();
  const portrait=await badges.last().locator('.character-avatar').boundingBox();
  expect(fan.x>=self.x+self.width || fan.y+fan.height<=Math.min(self.y,portrait.y)+1).toBe(true);
  expect(await page.locator('.player-field:not(.opponent) .player-meta').evaluate(el=>Number(getComputedStyle(el).zIndex)))
   .toBeGreaterThan(await page.locator('.player-hand').evaluate(el=>Number(getComputedStyle(el).zIndex)));
  if(width===390 || width===960) await page.locator('.shared-playmat').screenshot({path:testInfo.outputPath(`turn-panel-${width}.png`),animations:'disabled'});
 }
 await page.locator('#battle-log-toggle').click();
 await page.locator('#switch-seat').click();
 await expect(page.locator('.player-field:not(.opponent) .player-badge')).toHaveAttribute('aria-current','true');
 await page.locator('#concede').click();await page.locator('#confirm-concede').click();
 await expect(page.locator('#arena-results')).toBeVisible();await expect(active).toHaveCount(0);
});

test('legal cards pulse, used Mastery stops, upright attacks show damage',async({page},testInfo)=>{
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
 await page.locator('#hand .card').click();
 await expect(page.locator('#inspect')).toHaveText('If unblocked · 7 life cards');
 await page.locator('#close-card-zoom').click();
 await page.locator('#hand .can-attack').press('Shift+Enter');
 const reveal=page.locator('#arena-play-reveal');await expect(reveal).toBeVisible();
 const art=reveal.locator('.arena-play-reveal-art');expect(await art.evaluate(el=>getComputedStyle(el).transform)).toBe('none');
 await expect(reveal.locator('#arena-play-reveal-destination')).toHaveText('Damage · 7 life cards');
 expect(await reveal.locator('.arena-play-reveal-caption').evaluate(el=>getComputedStyle(el).clipPath)).toBe('none');
 await reveal.screenshot({path:testInfo.outputPath('upright-play.png'),animations:'disabled'});
});
for(const win of [true,false])test(`match ${win?'victory':'defeat'} opens celebration then results and Battle Log`,async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await start(page);
 if(win){
  await page.evaluate(()=>{const k='score-arena-session-v1',s=JSON.parse(sessionStorage.getItem(k));delete s.game.computerSeat;s.seat=1;sessionStorage.setItem(k,JSON.stringify(s));});
  await page.reload();
 }
 await page.locator('#concede').click();await page.locator('#confirm-concede').click();
 // In practice the currently selected seat is the conceding player; switch to
 // the winning seat in the saved state to exercise the winner's live view too.
 if(win){await page.evaluate(()=>{const k='score-arena-session-v1',s=JSON.parse(sessionStorage.getItem(k));s.seat=0;sessionStorage.setItem(k,JSON.stringify(s));});await page.reload();}
 const result=page.locator('#arena-results');await expect(result).toBeVisible();await expect(result.locator('h2')).toHaveText(win?'WIN':'LOSE');await expect(result.locator('.results-heading>p')).toHaveText('Kaoxt');
 const title=result.locator('#match-result-title img');
 await expect(title).toHaveAttribute('src',win?'/arena/result-win.svg':'/arena/result-lose.svg');
 await expect.poll(()=>title.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 await expect(title).toBeInViewport({ratio:1});
 await expect(result.locator('.results-proceed')).toBeInViewport({ratio:1});
 await result.screenshot({path:testInfo.outputPath(win?'victory.png':'defeat.png'),animations:'disabled'});
 await result.locator('[data-results=summary]').click();await expect(result.locator('.results-details')).toContainText('Turns played');
 await result.screenshot({path:testInfo.outputPath('results-summary.png'),animations:'disabled'});
 await result.getByRole('button',{name:'Battle Log',exact:true}).click();await expect(result.locator('.results-log')).toContainText('conceded the game');
 await result.getByRole('button',{name:'Back to Results'}).click();await result.getByRole('button',{name:'Return to Table'}).click();await expect(result).toBeHidden();
 await page.getByRole('button',{name:'Match Results',exact:true}).click();await expect(result.locator('.results-details')).toBeVisible();
 await page.reload();await expect(result.locator('.results-details')).toBeVisible();
});

test('Arena reports are admin-only and export the selected match with comments and its battle log',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 let isAdmin=false;
 const timestamp=Date.UTC(2026,11,27,15,30);
 const summary={id:42,createdAt:timestamp,reporter:'TestPlayer',mode:'multiplayer',format:'expanded',turnNumber:2,phase:'Combat',
   comment:'Could not block <b data-test-markup>Red Energy Disk</b>.'};
 const report={...summary,matchId:'908819eb-a649-4588-afc1-30a594f5d477',version:17,status:'playing',seat:1,
   players:[
     {name:'Player one',personality:'Goku',level:1,anger:0,stages:4,handCount:3,deckCount:46},
     {name:'TestPlayer',personality:'Vegeta',level:2,anger:1,stages:6,handCount:2,deckCount:45}
   ],
   log:[{at:timestamp-2000,text:'Player one entered Combat.'},{at:timestamp-1000,text:'Player one used Red Energy Disk.'}],
   lastError:'The attack changed.'};
 const requests=[];
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user:{id:'test-account',displayName:'Administrator',isAdmin}}}));
 await page.route('**/api/admin/uploads',route=>route.fulfill({json:{storageReady:true,files:[]}}));
 await page.route('**/api/admin/arena-reports*',route=>{
  const params=new URL(route.request().url()).searchParams;
  requests.push(params.toString());
  if(params.get('id')==='42')return route.fulfill({json:{report}});
  if(params.get('before')==='42')return route.fulfill({json:{reports:[{...summary,id:41,createdAt:timestamp-5000,comment:''}],nextBefore:null}});
  return route.fulfill({json:{reports:[summary],nextBefore:42}});
 });
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedReport=text;}}}));
 await page.goto('/admin/#arena-reports');
 await expect(page.locator('#admin-account')).toBeVisible();
 await expect(page.locator('#arena-reports')).toBeHidden();
 expect(requests).toHaveLength(0);
 isAdmin=true;
 await page.reload();
 const list=page.locator('#arena-report-list button[data-report-id]');
 await expect(list).toHaveCount(1);
 await page.locator('#more-reports').click();
 await expect(list).toHaveCount(2);
 await expect(page.locator('#more-reports')).toBeHidden();
 await page.locator('#arena-report-list button[data-report-id="42"]').click();
 const dialog=page.locator('#report-dialog');
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('#report-comment')).toContainText(summary.comment);
 await expect(page.locator('[data-test-markup]')).toHaveCount(0);
 await expect(dialog.locator('#report-error')).toContainText(report.lastError);
 await expect(dialog.locator('#report-players')).toContainText('Vegeta');
 await expect(dialog.locator('#report-log li')).toHaveCount(2);
 await expect(dialog.locator('#report-log li').last()).toContainText(report.log[1].text);
 await dialog.screenshot({path:testInfo.outputPath('arena-report-mobile.png'),animations:'disabled'});
 await page.locator('#copy-report').click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(window.copiedReport||'null'))).toEqual(report);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download-report').click()]);
 expect(JSON.parse(readFileSync(await download.path(),'utf8'))).toEqual(report);
 await page.locator('#close-report').click();
 await expect(dialog).toBeHidden();
 await page.locator('#refresh-reports').click();
 await expect(list).toHaveCount(1);
 const current=page.locator('.admin-tabs [aria-current=page]');
 for(const [width,tab] of [[390,'arena-reports-tab'],[320,'uploads-tab'],[800,'arena-reports-tab']]){
  await page.setViewportSize({width,height:844});
  await page.locator('#'+tab).click();
  await expect(current).toHaveId(tab);
  await expect(current).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(current).toHaveCSS('box-shadow',/rgb\(202, 16, 51\).*0px -4px/);
  await expect(page.locator('.admin-tabs a')).toHaveCount(5);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await expect(list).toHaveCount(1);
});
