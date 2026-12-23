import {test,expect} from '@playwright/test';
import {catalog} from '../public/cards/catalog.js';
import {cardPage} from '../src/card-pages.js';
import {readFile} from 'node:fs/promises';

test.beforeEach(async({page})=>{
 const html=await readFile(new URL('../public/cards/index.html',import.meta.url),'utf8');
 await page.route('**/cards/**',async route=>{
  if(route.request().resourceType()!=='document')return route.fallback();
  const response=await cardPage(new Request(route.request().url()),{fetch:async()=>new Response(html)});
  if(!response)return route.fallback();
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
 });
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
});

test('a saved Score preference switches the gallery, viewer and full-size download together',async({page})=>{
 let user={id:'member',username:'reader',cardView:'classic'};
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user}}));
 await page.route('**/api/auth/card-finish',route=>route.fulfill({json:{userId:user?.id||null,finish:'foil'}}));
 await page.route('**/api/forum?*',route=>route.fulfill({json:{notifications:[]}}));
 await page.goto('/cards/saiyan-saga/');
 const cardAt=number=>catalog.find(c=>c.set==='Saiyan Saga'&&+c.number===number);
 const front=card=>page.locator('#card-grid a[href="/cards/saiyan-saga/'+card.number.padStart(3,'0')+'"] img');
 for(const number of [1,50,51,52]){
  const card=cardAt(number);
  await expect(front(card)).toHaveAttribute('src','/assets/cards/restored/'+card.id+'.webp');
 }
 await page.locator('#pagination-top').getByRole('link',{name:'Next page',exact:true}).click();
 for(const number of [53,82,83,100]){
  const card=cardAt(number);
  await expect(front(card)).toHaveAttribute('src','/assets/cards/restored/'+card.id+'.webp');
 }
 await expect(front(cardAt(101))).toHaveAttribute('src',cardAt(101).image);
 const last=cardAt(100);
 await front(last).click();
 await expect(page.locator('#detail-image')).toHaveAttribute('src','/assets/cards/restored/'+last.id+'.webp');
 await expect(page.locator('#detail-image')).toHaveJSProperty('naturalWidth',1060);
 await expect(page.locator('#download')).toHaveAttribute('href','/assets/cards/restored/downloads/'+last.id+'.webp');
 await expect(page.locator('#card-finish-controls')).toBeHidden();
 user=null;
 await page.evaluate(()=>window.dispatchEvent(new Event('dragon:auth-signed-out')));
 await expect(front(last)).toHaveAttribute('src',last.image);
 await expect(page.locator('#detail-image')).toHaveAttribute('src',last.image);
 await expect(page.locator('#download')).toHaveAttribute('href',last.downloadImage);
});

for(const width of [320,390,768,1280]) test(`database browsing at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto('/cards/all/');
 await expect(page.locator('.catalog-card')).toHaveCount(Math.min(52,catalog.length));
 await expect(page.locator('#filters')).toBeHidden();
 await expect(page.locator('#sort')).toBeHidden();
 await expect(page.locator('#results-count')).toBeVisible();
 for(const img of (await page.locator('.catalog-card img').all()).slice(0,5)){await img.scrollIntoViewIfNeeded();await expect.poll(()=>img.evaluate(i=>i.naturalWidth)).toBeGreaterThan(0);}
 await page.evaluate(()=>scrollTo(0,0));
 await page.screenshot({path:`/tmp/arena-database-${width}.png`,fullPage:false});
 await page.locator('#search-options > summary').focus();
 await page.keyboard.press('Enter');
 await expect(page.locator('#filters')).toBeVisible();
 await page.locator('#sort').selectOption('name');
 await page.locator('#search-options > summary').click();
 await expect(page.locator('#filters')).toBeHidden();
 await expect(page.locator('#sort')).toHaveValue('name');
 await page.locator('#pagination-top').getByRole('link',{name:'Next page',exact:true}).click();
 await expect(page).toHaveURL(/sort=name&page=2/);
 await expect(page.locator('#filters')).toBeHidden();
 await page.locator('#search-options > summary').click();
 await page.locator('#set').selectOption('Saiyan Saga');
 await expect(page).toHaveURL(/\/cards\/saiyan-saga\/$/);
 await expect(page.locator('.catalog-card')).toHaveCount(Math.min(52,catalog.filter(c=>c.set==='Saiyan Saga').length));
 await page.locator('#search-options > summary').click();
 await page.locator('#query').fill('Orange Standing Fist Punch');
 await page.locator('#search-options > summary').click();
 await expect(page.locator('#query')).toHaveValue('Orange Standing Fist Punch');
 await page.locator('.catalog-card').click();
 await expect(page.locator('#card-detail')).toBeVisible();
 await expect(page.locator('#detail-name')).toHaveText('Orange Standing Fist Punch');
 await expect(page.locator('#detail-image')).toHaveJSProperty('complete',true);
 expect(await page.locator('#detail-image').evaluate(i=>i.naturalWidth)).toBeGreaterThan(1000);
 await expect(page.locator('#download')).toHaveAttribute('href',/saiyan-001.*webp/);
 await page.keyboard.press('Escape');
 await expect(page.locator('#card-detail')).toBeHidden();
 await expect(page.locator('#filters')).toBeHidden();
 await page.locator('#search-options > summary').click();
 await page.locator('#clear').click();
 await page.locator('#query').fill('no-such-card');
 await expect(page.locator('#no-results')).toBeVisible();
 await page.locator('#clear').click();
 await page.locator('#type').selectOption('Drill');
 await expect(page.locator('.catalog-card')).toHaveCount(catalog.filter(c=>c.type==='Drill'&&c.set==='Saiyan Saga').length);
 await page.locator('.catalog-card').first().click();
 await expect(page.getByRole('button',{name:'Share',exact:true})).toBeVisible();
 await page.locator('#close-detail').click();
 await page.goto('/cards/promotional-cards/?subset=Movie+7');
 await page.locator('#search-options > summary').click();
 await expect(page.locator('#subset')).toHaveValue('Movie 7');
 await expect(page.locator('.catalog-card')).toHaveCount(34);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.screenshot({path:`/tmp/arena-database-options-${width}.png`,fullPage:false});
 await page.locator('#search-options > summary').focus();
 await page.keyboard.press('Space');
 await expect(page.locator('#filters')).toBeHidden();
 await expect(page.locator('#subset')).toHaveValue('Movie 7');
 await expect(page.locator('.catalog-card')).toHaveCount(34);
 for(const path of ['/cards/','/','/rulebook/']){
  await page.goto(path);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 }
});
