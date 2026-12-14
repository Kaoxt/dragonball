import {test,expect} from '@playwright/test';
import {catalog} from '../public/cards/catalog.js';
import {promoDirectory} from '../public/cards/promo-collections.js';

for(const width of [320,390,768,1280])test(`set banners and global search at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/cards/');
 await expect(page.locator('#set-directory')).toBeVisible();
 await expect(page.locator('#card-browser')).toBeHidden();
 await expect(page.locator('.catalog-card')).toHaveCount(0);
 await expect(page.locator('.set-tile')).toHaveCount(promoDirectory(catalog).sets.length);
 for(const slug of ['saiyan-saga','frieza-saga','trunks-saga']){
  const tile=page.locator(`.set-tile[href="/cards/${slug}/"]`);
  await expect(tile).toBeVisible();
  await expect.poll(()=>tile.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.screenshot({path:`/tmp/card-sets-${width}.png`,fullPage:true});
 await page.getByRole('searchbox',{name:'Search cards',exact:true}).fill('Goku');
 await page.getByRole('button',{name:'Search cards',exact:true}).click();
 await expect(page).toHaveURL(/\/cards\/all\/\?query=Goku$/);
 await expect(page.locator('#set-directory')).toBeHidden();
 await expect(page.locator('#query')).toHaveValue('Goku');
 await expect(page.locator('#query')).toBeVisible();
 await expect(page.locator('#set')).toHaveValue('');
 await expect(page.locator('.catalog-card')).toHaveCount(52);
 const paths=await page.locator('.catalog-card').evaluateAll(cards=>cards.map(card=>new URL(card.href).pathname));
 expect(new Set(paths.map(path=>path.split('/')[2])).size).toBeGreaterThan(1);
 await page.reload();
 await expect(page.locator('#query')).toHaveValue('Goku');
 await page.locator('.catalog-card').first().click();
 await expect(page.locator('#card-detail')).toBeVisible();
 await page.locator('#close-detail').click();
 await expect(page).toHaveURL(/\/cards\/all\/\?query=Goku$/);
 await page.getByRole('link',{name:'All sets',exact:true}).click();
 await expect(page.locator('#set-directory')).toBeVisible();
 await page.locator('.set-tile[href="/cards/frieza-saga/"]').click();
 await expect(page.locator('#set')).toHaveValue('Frieza Saga');
 await expect(page.locator('.catalog-card')).toHaveCount(52);
 await page.reload();
 await expect(page.locator('#set')).toHaveValue('Frieza Saga');
 await page.goBack();
 await expect(page.locator('#set-directory')).toBeVisible();
 await page.getByRole('link',{name:'Browse all cards'}).click();
 await expect(page).toHaveURL(/\/cards\/all\/$/);
 await expect(page.locator('.catalog-card')).toHaveCount(52);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 expect(errors).toEqual([]);
});

test('set links and global search remain available before JavaScript loads',async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false});
 const page=await context.newPage();
 await page.goto('/cards/');
 await expect(page.locator('.set-tile')).toHaveCount(promoDirectory(catalog).sets.length);
 await page.getByRole('searchbox',{name:'Search cards',exact:true}).fill('Vegeta');
 await page.getByRole('button',{name:'Search cards',exact:true}).click();
 await expect(page).toHaveURL(/\/cards\/all\/\?query=Vegeta$/);
 await context.close();
});
