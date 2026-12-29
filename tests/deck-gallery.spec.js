import {test, expect} from '@playwright/test';
import {catalog} from '../public/cards/catalog.js';
import {portraitChoices} from '../public/arena-portraits.js';
import {decodeDeck} from '../public/decks/deck-code.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {readFile} from 'node:fs/promises';

const byId=new Map(catalog.map(c=>[c.id,c]));
const goku=byId.get('saiyan-158-goku');
const mastery=byId.get('trunks-144-red-style-mastery');
function sample(){
 const first=createDeck();first.name='Goku • Red Mastery';first.personalities[0]=snapshot(goku);first.mastery=snapshot(mastery);first.coverCardId=mastery.id;
 const second=createDeck();second.name='A very long deck name that must stay readable on a small phone screen';second.personalities[0]=snapshot(goku);
 const legacy=createDeck();legacy.name='Older deck';delete legacy.createdAt;delete legacy.updatedAt;delete legacy.coverCardId;
 return {active:first.id,decks:[first,second,legacy]};
}
async function account(page,data=sample()){
 const state={data:structuredClone(data),version:1,posts:0};
 await page.route('**/api/decks',async route=>{
  if(route.request().method()==='POST'){
   const body=route.request().postDataJSON();
   if(body.version!==state.version)return route.fulfill({status:409,json:{error:'Decks changed on another device.'}});
   state.data=structuredClone(body.data);state.version++;state.posts++;
  }
  await route.fulfill({json:{userId:'test-user',version:state.version,data:state.data,shares:Object.fromEntries(state.data.decks.filter(d=>d.visibility==='public').map(d=>[d.id,'share-'+d.id]))}});
 });
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
 return state;
}
for(const signedIn of [false,true])test(`Decks opens the public directory first when signed ${signedIn?'in':'out'}`,async({page})=>{
 await page.setViewportSize({width:signedIn?1280:390,height:844});
 const user=signedIn?{id:'test-user',username:'reader'}:null;
 let privateLoads=0;
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user}}));
 await page.route('**/api/forum?*',route=>route.fulfill({json:{notifications:[]}}));
 await page.route('**/api/decks',route=>{privateLoads++;return route.abort();});
 await page.route('**/api/decks?list=1*',route=>route.fulfill({json:{decks:[],page:1,hasMore:false}}));
 await page.goto('/decks/');
 const tabs=page.locator('.deck-view-nav'),current=tabs.locator('[aria-current=page]');
 await expect(current).toHaveText('Public Decks');
 await current.hover();
 await expect(tabs).toHaveCSS('background-color','rgb(0, 0, 0)');
 await expect(current).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(current).toHaveCSS('color','rgb(255, 75, 100)');
 await expect(current).toHaveCSS('box-shadow',/inset.*-4px|-4px.*inset/);
 await expect(page.locator('#public-gallery .pd-status')).toContainText('No public decks yet');
 await expect(page.locator('#deck-access')).toBeHidden();
 expect(privateLoads).toBe(0);
});
for(const width of [390,1280])test(`public directory only shows a QR code after opening a deck at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});
 const decks=sample().decks.slice(0,2).map(deck=>({...deck,visibility:'public'}));
 const rows=decks.map((deck,i)=>({
  share_id:'share-'+i,title:deck.name,format:'Focused Z',author:'Dragon Ball OCG',created_at:'2026-12-24T12:00:00Z',
  style:deck.mastery?mastery.style:'Non-Tokui-Waza',mastery:deck.mastery?mastery:null,card_count:deck.mastery?2:1,comments:0,topic_id:i+1
 }));
 const unexpected=[];
 await page.route('**/api/**',route=>{
  const request=route.request(),{pathname,searchParams}=new URL(request.url());
  if(request.method()==='GET'){
   if(pathname==='/api/auth/session')return route.fulfill({json:{user:null}});
   if(pathname==='/api/decks'&&searchParams.get('list')==='1')return route.fulfill({json:{decks:rows,page:1,hasMore:false}});
   const index=rows.findIndex(row=>row.share_id===searchParams.get('share'));
   if(pathname==='/api/decks'&&index>=0)return route.fulfill({json:{deck:decks[index]}});
  }
  unexpected.push(request.method()+' '+request.url());
  return route.abort();
 });
 await page.goto('/decks/');
 const gallery=page.locator('#public-gallery'),list=gallery.locator('article.pd-row');
 await expect(list).toHaveCount(decks.length);
 await expect(gallery.locator('.pd-head span')).toHaveText(['Deck','Mastery','Cards','Discussion','Main Personality']);
 await expect(gallery.getByRole('button',{name:/QR code/i})).toHaveCount(0);
 await expect(page.locator('.pd-row .pd-by').first()).toContainText(' · Focused Z');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for(const index of [1,0]){
  const row=list.nth(index);
  await expect(row.locator('.pd-comments')).toHaveAttribute('href','/forums/topic/'+rows[index].topic_id);
  await row.locator('.pd-open').click();
  const detail=page.locator('#shared-deck .pd-detail');
  await expect(detail.locator('.pd-title h2')).toHaveText(decks[index].name);
  const image=detail.locator('.pd-qr-image'),download=detail.locator('a[download]');
  await expect(image).toBeVisible();
  await expect(download).toBeVisible();
  await detail.getByRole('button',{name:/Enlarge Deck QR/}).click();
  const zoom=page.locator('.pd-qr-zoom');
  await expect(zoom).toBeVisible();
  expect(await zoom.locator('img').getAttribute('src')).toBe(await image.getAttribute('src'));
  await page.keyboard.press('Escape');
  await expect(zoom).toHaveCount(0);
  await expect(detail).toBeVisible();
  await expect(download).toHaveAttribute('download',/\.png$/i);
  expect(await download.getAttribute('href')).toBe(await image.getAttribute('src'));
  await expect(detail.getByRole('link',{name:'Add to My Decks'})).toHaveAttribute('href','/decks/?view=library&copy='+rows[index].share_id);
  // Decode the visible image so a stale QR from a different row fails the test.
  const code=await image.evaluate(async img=>{
   await img.decode();
   const {default:jsQR}=await import('/decks/vendor/jsQR.js');
   const canvas=document.createElement('canvas');
   canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
   const ctx=canvas.getContext('2d');
   ctx.drawImage(img,0,0);
   const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height);
   return jsQR(data,width,height)?.data;
  });
  const selected=await decodeDeck(code,catalog);
  expect(selected.name).toBe(decks[index].name);
  expect(selected.mastery?.id).toBe(decks[index].mastery?.id);
  await page.locator('#shared-deck .pd-back').click();
  await expect(row).toBeVisible();
 }
 expect(unexpected).toEqual([]);
});
for(const width of [360,390,768,1280])test(`deck gallery and builder persist avatars and share at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:850});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const state=await account(page);
 await page.goto('/decks/?view=library');
 await expect(page.locator('.deck-tile')).toHaveCount(3);
 await expect(page.locator('.deck-tile-meta').filter({hasText:'2 cards · Focused Z · Private'})).toHaveCount(1);
 const choices=portraitChoices(goku);
 const base=choices[0],ssj=choices.find(c=>c.id==='goku-ssj-z'),ssj4=choices.find(c=>c.id==='goku-ssj4-gt');
 const tile=page.getByRole('link',{name:'Open Goku • Red Mastery',exact:true});
 await expect(tile.locator('.pd-face img')).toHaveAttribute('src',base.url);
 await expect(tile.locator('.pd-face img')).toHaveAttribute('loading','lazy');
 await expect(tile.locator('.pd-face img')).toHaveAttribute('srcset',/\/hd\/goku\.webp 512w/);
 await expect(page.locator('#builder-view')).toBeHidden();
 expect(state.posts).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect.poll(()=>page.locator('.deck-tile img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth>0))).toBe(true);
 await page.screenshot({path:`test-results/decks-gallery-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:'List view',exact:true}).click();
 await expect(page.locator('#deck-tiles')).toHaveAttribute('data-layout','list');
 const edit=page.getByRole('button',{name:'Change avatar for Goku • Red Mastery',exact:true});
 await edit.click();
 const picker=page.locator('#cover-dialog');
 await expect(picker).toBeVisible();
 await expect(picker.locator('.cover-choice')).toHaveCount(choices.length);
 await expect(picker.locator('img[srcset]')).toHaveCount(0);
 await expect(picker.locator('[aria-pressed=true] img')).toHaveAttribute('src',base.url);
 expect(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await picker.getByRole('button',{name:'Use '+ssj.label+' as deck avatar',exact:true}).click();
 await expect(edit).toBeFocused();
 await expect(tile.locator('.pd-face img')).toHaveAttribute('src',ssj.url);
 await expect.poll(()=>state.data.decks[0].avatarId).toBe(ssj.id);
 expect(state.data.decks[1].avatarId).toBeUndefined();
 await page.getByRole('button',{name:'Grid view',exact:true}).click();
 await page.locator('#deck-sort').selectOption('name');
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 await page.getByRole('link',{name:'Open Goku • Red Mastery',exact:true}).click();
 await expect(page.locator('#builder-view')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
 await expect(page.locator('#builder-cover img')).toHaveAttribute('src',ssj.url);
 await page.locator('#choose-cover').click();
 await expect(picker.locator('[aria-pressed=true] img')).toHaveAttribute('src',ssj.url);
 await picker.getByRole('button',{name:'Use '+ssj4.label+' as deck avatar',exact:true}).click();
 await expect(page.locator('#save-status')).toHaveText('Saved to your account');
 expect(state.data.decks[0].avatarId).toBe(ssj4.id);
 expect(state.data.decks[0].coverCardId).toBeUndefined();
 await page.reload();
 await expect(page.locator('#builder-cover img')).toHaveAttribute('src',ssj4.url);
 await expect.poll(()=>page.locator('#builder-cover img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await page.screenshot({path:`test-results/decks-builder-${width}.png`,fullPage:true});
 if(width<=1000){
  await expect(page.locator('.site-footer')).toBeHidden();
  const selectedFill='rgba(0, 0, 0, 0)',selectedInk='rgb(255, 75, 100)';
  await expect(page.locator('#deck-tab')).toHaveCSS('box-shadow',/inset.*-4px|-4px.*inset/);
  await expect(page.locator('#deck-tab')).toHaveCSS('background-color',selectedFill);
  await expect(page.locator('#deck-tab')).toHaveCSS('color',selectedInk);
  await expect(page.locator('#cards-tab')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  for(const tab of ['#deck-tab','#cards-tab'])await expect(page.locator(tab)).toHaveCSS('width',width/2+'px');
  await page.locator('#cards-tab').click();
  await expect(page.locator('#browse-panel')).toBeVisible();
  await expect(page.locator('#deck-panel')).toBeHidden();
  await expect(page.locator('#cards-tab')).toHaveCSS('background-color',selectedFill);
  await expect(page.locator('#cards-tab')).toHaveCSS('color',selectedInk);
  await expect(page.locator('#cards-tab')).toHaveCSS('box-shadow',/inset.*-4px|-4px.*inset/);
  await expect(page.locator('#deck-tab')).toHaveCSS('box-shadow','none');
  await expect(page.locator('#deck-tab')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 }
 await page.locator('#destination').selectOption('mastery');
 await expect(page.locator('#type')).toHaveValue('Mastery');
 await page.locator('#query').fill('Red Style Mastery');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 if(width<=1000)await page.locator('#deck-tab').click();
 await page.locator('#share-menu summary').click();
 await expect(page.locator('#share-deck')).toBeDisabled();
 await page.locator('#deck-visibility').selectOption('public');
 await expect(page.locator('#share-deck')).toBeEnabled();
 await page.screenshot({path:`test-results/decks-share-${width}.png`,fullPage:true});
 await page.keyboard.press('Escape');
 await expect(page.locator('#share-menu')).not.toHaveAttribute('open','');
 await page.locator('#share-menu summary').click();
 await page.locator('#export-deck-image').click();
 await expect(page.locator('#deck-image-preview canvas')).toBeVisible({timeout:15000});
 await expect(page.locator('#download-deck-image')).toBeVisible();
 const download=page.waitForEvent('download');await page.locator('#download-deck-image').click();const image=await download;
 await page.locator('#close-deck-image').click();
 await page.locator('#library-tab').click();
 await expect(page).toHaveURL(/\/decks\/\?view=library$/);
 await expect(page.locator('.deck-view-nav [aria-current=page]')).toHaveText('My Decks');
 await page.locator('#gallery-import').click();
 await page.locator('#deck-image-file').setInputFiles({name:image.suggestedFilename(),mimeType:'image/png',buffer:await readFile(await image.path())});
 await expect(page.locator('#confirm-image-import')).toBeVisible();
 await page.locator('#confirm-image-import').click();
 await expect(page.locator('#builder-view')).toBeVisible();
 await expect(page.locator('#save-status')).toHaveText('Saved to your account');
 expect(state.data.decks).toHaveLength(4);expect(state.data.decks[3].visibility).toBe('private');
 expect(state.data.decks[3].avatarId).toBe(ssj4.id);
 await page.locator('#library-tab').click();
 await expect(page.locator('.deck-tile')).toHaveCount(4);
 expect(errors).toEqual([]);
});
test('My Decks replaces a legacy level-one cover and remembers separate Supreme West Kai and Piccolo avatars',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const deck=createDeck();
 deck.name='West Kai';
 deck.tokui='Orange';
 deck.personalities[0]=snapshot(byId.get('cosmic-anthology-ca1-supreme-west-kai'));
 deck.coverCardId=deck.personalities[0].id;
 const piccolo=createDeck();
 piccolo.name='Piccolo';
 piccolo.personalities[0]=snapshot(byId.get('saiyan-161-piccolo'));
 const state=await account(page,{active:deck.id,decks:[deck,piccolo]});
 await page.goto('/decks/?view=library');
 const face=d=>page.getByRole('link',{name:'Open '+d.name,exact:true}).locator('.pd-face');
 const image=face(deck).locator('img');
 await expect(image).toHaveAttribute('src','/arena/portraits/supreme-west-kai.webp');
 await expect(image).toHaveAttribute('srcset',/\/hd\/supreme-west-kai\.webp/);
 await expect(face(deck)).toHaveCSS('--character-color','#f29216');
 await page.getByRole('button',{name:'Options for West Kai'}).click();
 await page.locator('#tile-actions-dialog').getByRole('button',{name:'Change avatar',exact:true}).click();
 const picker=page.locator('#cover-dialog');
 await expect(picker.locator('[aria-pressed=true] img')).toHaveAttribute('src',await image.getAttribute('src'));
 await page.keyboard.press('Escape');
 expect(state.posts).toBe(0);

 const saved=d=>state.data.decks.find(item=>item.id===d.id);
 for(const d of [deck,piccolo]){
  const choices=portraitChoices(d.personalities[0]);
  expect(choices.length).toBeGreaterThan(1);
  const alternate=choices[1];
  await page.getByRole('button',{name:'Change avatar for '+d.name,exact:true}).click();
  await expect(picker.locator('.cover-choice')).toHaveCount(choices.length);
  await expect(picker.locator('[aria-pressed=true] img')).toHaveAttribute('src',choices[0].url);
  await picker.getByRole('button',{name:'Use '+alternate.label+' as deck avatar',exact:true}).click();
  await expect.poll(()=>saved(d).avatarId).toBe(alternate.id);
  expect(saved(d).coverCardId).toBeUndefined();
  await expect(face(d).locator('img')).toHaveAttribute('src',alternate.url);
 }
 await page.reload();
 for(const d of [deck,piccolo]){
  const alternate=portraitChoices(d.personalities[0])[1];
  const portrait=face(d).locator('img');
  await expect(portrait).toHaveAttribute('src',alternate.url);
  await expect.poll(()=>portrait.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 }
});

test('empty accounts create, save, duplicate and delete decks without phantom decks',async({page})=>{
 await page.setViewportSize({width:390,height:850});
 const state=await account(page,{active:null,decks:[]});
 await page.goto('/decks/?view=library');await expect(page.locator('#empty-library')).toBeVisible();expect(state.posts).toBe(0);
 await page.locator('#empty-new-deck').click();await page.locator('#deck-name').fill('My first deck');
 await page.locator('#choose-cover').click();await expect(page.locator('#cover-empty')).toBeVisible();await page.locator('#close-cover').click();
 await page.locator('#save-deck').click();await expect(page.locator('#save-status')).toHaveText('Saved to your account');
 expect(state.data.decks).toHaveLength(1);expect(state.data.decks[0].name).toBe('My first deck');
 await page.locator('#tools-menu summary').click();await page.locator('#duplicate-deck').click();await expect(page.locator('#deck-name')).toHaveValue('My first deck copy');
 await page.locator('#save-status').filter({hasText:'Saved to your account'}).waitFor();
 await page.locator('#library-tab').click();await page.getByRole('button',{name:'Options for My first deck copy',exact:true}).click();await page.locator('#tile-delete').click();await page.locator('#cancel-delete').click();
 await expect(page.locator('.deck-tile')).toHaveCount(2);
 for(const name of ['My first deck copy','My first deck']){
  await page.getByRole('button',{name:'Options for '+name,exact:true}).click();await page.locator('#tile-delete').click();await page.locator('#confirm-delete').click();
 }
 await expect(page.locator('#empty-library')).toBeVisible();await expect.poll(()=>state.data.decks.length).toBe(0);
 await page.reload();await expect(page.locator('#empty-library')).toBeVisible();
});

test('public links wait for current edits to save and failed saves keep the local draft',async({page})=>{
 const data=sample();data.decks[0].visibility='public';
 await account(page,data);
 await page.goto('/decks/?view=builder&deck='+data.decks[0].id);
 await page.locator('#share-menu summary').click();await expect(page.locator('#share-deck')).toBeEnabled();
 let release;
 const pending=new Promise(resolve=>release=resolve);
 await page.route('**/api/decks',async route=>{
  if(route.request().method()!=='POST')return route.fallback();
  await pending;await route.fulfill({status:409,json:{error:'Decks changed on another device.'}});
 });
 await page.locator('#deck-name').fill('Unsaved changes');
 await page.locator('#share-menu summary').click();
 await expect(page.locator('#share-deck')).toBeDisabled();
 await expect(page.locator('#save-status')).toHaveText('Saving to account…');
 release();
 await expect(page.locator('#save-status')).toContainText('Decks changed on another device.');
 await expect(page.locator('#deck-name')).toHaveValue('Unsaved changes');
 await expect(page.locator('#export-deck')).toBeEnabled();
});

test('deck layouts group copies by type and keep the Sensei Deck separate',async({page})=>{
 await page.setViewportSize({width:800,height:1100});
 const data=sample(),deck=data.decks[0];
 const punch=catalog.find(c=>c.id==='saiyan-001-orange-standing-fist-punch');
 const ball=catalog.find(c=>c.id==='saiyan-015-earth-dragon-ball-1');
 deck.cards=[{...snapshot(punch),qty:2},{...snapshot(ball),qty:1}];
 deck.senseiDeck=[{...snapshot(punch),qty:1}];
 const state=await account(page,data);
 await page.goto('/decks/?view=builder&deck='+deck.id);
 const list=page.locator('#life-list'),side=page.locator('#sensei-list');
 await expect(page.locator('#deck-total')).toHaveText('5 cards');
 await expect(list.locator('h3')).toHaveText(['Dragon Ball (1)','Physical Combat (2)']);
 await expect(side.locator('h3')).toHaveText('Physical Combat (1)');
 await expect(list.locator('img').first()).toBeHidden();
 await page.getByRole('button',{name:'Card grid',exact:true}).click();
 await expect(list.locator('img').first()).toBeVisible();
 await expect(list.locator('h3')).toHaveText(['Dragon Ball (1)','Physical Combat (2)']);
 expect(state.posts).toBe(0);
 await list.getByRole('button',{name:'Remove one '+punch.name}).click();
 await expect(list.locator('h3').last()).toHaveText('Physical Combat (1)');
 await expect(page.locator('#save-status')).toHaveText('Saved to your account');
 await page.reload();
 await expect(page.locator('#builder-grid')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#deck-total')).toHaveText('4 cards');
 await page.getByRole('button',{name:'Card list',exact:true}).click();
 await list.getByRole('button',{name:'Add one '+punch.name}).click();
 await expect(list.locator('h3').last()).toHaveText('Physical Combat (2)');
 await expect(side.locator('h3')).toHaveText('Physical Combat (1)');
 await expect(page.locator('#save-status')).toHaveText('Saved to your account');
});

test('account keeps card view and profile without loading a second deck library',async({page})=>{
 let requested=false;
 const user={id:'member',displayName:'Reader',username:'reader',cardView:'v3'};
 await page.route('**/api/decks',route=>{requested=true;return route.abort();});
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user}}));
 await page.route('**/api/forum?*',route=>route.fulfill({json:{notifications:[]}}));
 await page.goto('/account/');
 await expect(page.locator('#overview')).toBeVisible();
 const nav=page.getByRole('navigation',{name:'Account settings'});
 await nav.getByRole('link',{name:'Card view'}).click();
 const toggle=page.getByRole('switch',{name:'Score Original Cards', exact:true});
 await expect(page.getByRole('switch',{name:'Classic Score artwork'})).toHaveCount(0);
 await expect(toggle).toHaveAccessibleDescription('Use original Score designs where available. Turn off to use V3 artwork for all cards.');
 await expect(toggle).not.toBeChecked();
 await page.route('**/api/auth/card-view',route=>{
  const expected=user.cardView==='classic'?'v3':'classic';
  expect(route.request().postDataJSON()).toEqual({userId:user.id,cardView:expected});
  user.cardView=expected;
  return route.fulfill({json:{userId:user.id,cardView:expected}});
 });
 await toggle.check();
 await expect(page.locator('#card-view [role=status]')).toHaveText('Card view saved.');
 await expect(toggle).toBeChecked();
 await page.reload();
 await nav.getByRole('link',{name:'Card view'}).click();
 await expect(toggle).toBeChecked();
 await toggle.uncheck();
 await expect(page.locator('#card-view [role=status]')).toHaveText('Card view saved.');
 await expect(toggle).not.toBeChecked();
 await nav.getByRole('link',{name:'Profile',exact:true}).click();
 await expect(page.locator('#community-profile')).toBeVisible();
 await expect(page.locator('#my-decks,#account-decks')).toHaveCount(0);
 expect(requested).toBe(false);
});

test('restored deck views retire old Score URLs without changing saved decks',async({page})=>{
 const data=sample(),deck=data.decks[0];
 const first=byId.get('saiyan-001-orange-standing-fist-punch');
 const last=byId.get('saiyan-200-cutting-the-tail');
 const next=byId.get('saiyan-201-the-tail-grows-back');
 const restored=card=>'/assets/cards/restored/'+card.id+'.webp';
 deck.personalities[0].image='/assets/cards/classic/'+goku.id+'.webp';
 deck.cards=[first,last,next].map(c=>({...snapshot(c),qty:1}));
 deck.cards[0].image='/assets/cards/classic/'+first.id+'.webp';
 const state=await account(page,data);
 await page.route('**/api/auth/session',route=>route.fulfill({json:{user:{id:'test-user',username:'reader',cardView:'classic'}}}));
 await page.route('**/api/forum?*',route=>route.fulfill({json:{notifications:[]}}));
 await page.goto('/decks/?view=builder&deck='+deck.id);
 const preview=card=>page.locator('#life-list').getByRole('button',{name:'Preview '+card.name,exact:true});
 await expect(preview(first).locator('img')).toHaveAttribute('src',restored(first));
 await expect(preview(last).locator('img')).toHaveAttribute('src',restored(last));
 await expect(preview(next).locator('img')).toHaveAttribute('src',next.image);
 await preview(last).click();
 await expect(page.locator('#deck-card-image')).toHaveAttribute('src',restored(last));
 await expect(page.locator('#card-preview')).toBeHidden();
 await page.getByRole('button',{name:'Close card',exact:true}).click();
 await expect(preview(last)).toBeFocused();
 expect(state.posts).toBe(0);
 await page.route('**/api/decks?share=history',route=>route.fulfill({json:{deck}}));
 await page.goto('/decks/shared.html?id=history');
 await expect(page.getByAltText(goku.name,{exact:true})).toHaveAttribute('src',restored(goku));
 await expect(page.getByAltText(first.name,{exact:true})).toHaveAttribute('src',restored(first));
 await expect(page.getByAltText(last.name,{exact:true})).toHaveAttribute('src',restored(last));
 await expect(page.getByAltText(next.name,{exact:true})).toHaveJSProperty('src',new URL(next.image,page.url()).href);
});

test('deck advancement saves per deck and travels from Deck Builder into an Arena table',async({page})=>{
 const {practiceDeck}=await import('../public/practice-deck.js');
 const data=sample(), first=data.decks[0];
 const cards=practiceDeck();
 Object.assign(first,cards,{name:'Goku Test',personalities:[...cards.personalities,null].map(c=>c?snapshot(byId.get(c.id)):null)});
 await page.route('**/assets/cards/**',route=>route.fulfill({status:204}));
 const state=await account(page,data);
 await page.goto('/decks/?deck='+first.id);
 const advancement=page.getByLabel('Advance with');
 await expect(advancement).toHaveValue('anger');
 await advancement.selectOption('discard');
 await expect.poll(()=>state.data.decks[0].advancement).toBe('discard');
 expect(state.data.decks[1].advancement).toBe('anger');
 await page.reload();
 await expect(advancement).toHaveValue('discard');
 await page.goto('/arena/');
 await page.locator('#lobby-deck').selectOption(first.id);
 await page.locator('#practice').click();
 await expect(page.locator('#setup-bar button')).toHaveText('Start');
 const players=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('score-arena-session-v1')).game.players);
 expect(players.map(player=>player.advancement)).toEqual(['discard','anger']);
});

test('forum deck puts the format beside the count and preserves the share link',async({page})=>{
 await account(page);
 await page.goto('/decks/?view=library');
 const meta=await page.evaluate(async()=>{
  const {forumDeck}=await import('/decks/presentation.js');
  const post=forumDeck({title:'Broly',style:'Saiyan',card_count:85,format:'Focused Z',
   share_id:'example',personalities:[],cards:[],senseiDeck:[]});
  return [post.querySelector('.pd-title small').textContent,post.querySelector('.pd-intro a').getAttribute('href')];
 });
 expect(meta).toEqual(['Saiyan · 85 cards · Focused Z','/decks/shared.html?id=example']);
});

for(const width of [360,1280])test(`listed deck keeps its compact QR below the cards and expanded gallery at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});
 const deck=sample().decks[0];
 deck.visibility='public';
 deck.discussion={title:deck.name,author:'Test',created_at:'2026-12-24T00:00:00Z',comments:0,
   topic_id:10,card_count:2,mastery:deck.mastery,masteryCard:{...deck.mastery,qty:1},
   personalities:[{...deck.personalities[0],qty:1}],cards:[],senseiDeck:[]};
 const state=await account(page);
 await page.route('**/api/decks?share=listed',route=>route.fulfill({json:{deck}}));
 await page.goto('/decks/shared.html?id=listed');
 await expect(page.locator('.pd-summary')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Copy link'})).toHaveCount(0);
 await expect(page.locator('.pd-title small')).toHaveText('2 cards · Focused Z');
 await expect(page.locator('.pd-intro + .pd-list + .pd-total')).toHaveText('Total 2 cards');
 const qr=page.locator('.pd-total + .pd-grid + .pd-export:last-child img');
 await expect(qr).toBeVisible();
 expect((await qr.boundingBox()).width).toBeLessThanOrEqual(120);
 const preview=page.locator('.pd-qr-preview');
 await preview.click();
 const zoom=page.locator('.pd-qr-zoom');
 await expect(zoom).toBeVisible();
 expect((await zoom.locator('img').boundingBox()).width).toBeGreaterThan(240);
 await zoom.getByRole('button',{name:'Close QR code'}).click();
 await expect(preview).toBeFocused();
 await page.locator('.pd-grid summary').click();
 await expect(page.locator('.pd-grid .account-card').last()).toBeVisible();
 const gallery=await page.locator('.pd-grid').boundingBox();
 expect((await qr.boundingBox()).y).toBeGreaterThanOrEqual(gallery.y+gallery.height);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(state.posts).toBe(0);
});

test('Add to My Decks waits for confirmation and preserves the existing library',async({page})=>{
 const deck=sample().decks[0];
 deck.visibility='unlisted';
 const avatar=portraitChoices(goku).find(c=>c.id==='goku-ssj3-z');
 deck.avatarId=avatar.id;
 const existing=createDeck();
 existing.name='Keep my private deck';
 const state=await account(page,{decks:[existing],active:existing.id});
 await page.route('**/api/decks?share=sample',route=>route.fulfill({json:{deck}}));
 await page.goto('/decks/shared.html?id=sample');
 await expect(page.locator('.pd-intro .pd-face img')).toHaveAttribute('src',avatar.url);
 await page.getByRole('link',{name:'Add to My Decks'}).click();
 const confirm=page.locator('#confirm-image-import');
 await expect(confirm).toBeVisible();
 await expect(confirm).toHaveText('Save to My Decks');
 await expect(page.locator('#deck-image-preview')).toContainText(deck.name);
 expect(state.posts).toBe(0);
 await confirm.click();
 await expect.poll(()=>state.data.decks.length).toBe(2);
 expect(state.posts).toBe(1);
 expect(state.data.decks[0]).toEqual(existing);
 const copy=state.data.decks[1];
 expect(copy.avatarId).toBe(avatar.id);
 expect(copy.id).not.toBe(deck.id);
 expect(copy.visibility).toBe('private');
 expect(copy.name).toBe(deck.name);
 expect(copy.personalities[0].id).toBe(goku.id);
 expect(copy.mastery.id).toBe(mastery.id);
});

test('a visitor can download a shared PNG and import it as a new private deck',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const deck=sample().decks[0];
 deck.visibility='public';
 const state=await account(page,{decks:[],active:null});
 await page.route('**/api/decks?share=sample',route=>route.fulfill({json:{deck}}));
 await page.goto('/decks/shared.html?id=sample');
 await expect(page.locator('.pd-grid[open] + .pd-total')).toHaveText('Total 2 cards');
 await expect(page.locator('.pd-total + .pd-export:last-child img')).toBeVisible();
 await expect(page.locator('.pd-export a[download]')).toBeVisible();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.pd-export a[download]').click()]);
 expect(download.suggestedFilename()).toMatch(/\.png$/);
 expect(state.posts).toBe(0);
 await page.getByRole('link',{name:'Import deck image'}).click();
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#gallery-import').click()]);
 await chooser.setFiles({name:download.suggestedFilename(),mimeType:'image/png',buffer:await readFile(await download.path())});
 await page.locator('#confirm-image-import').click();
 await expect.poll(()=>state.data.decks.length).toBe(1);
 const copy=state.data.decks[0];
 expect(copy.visibility).toBe('private');
 expect(copy.id).not.toBe(deck.id);
 expect(copy.name).toBe(deck.name);
 expect(copy.personalities[0].id).toBe(goku.id);
 expect(copy.mastery.id).toBe(mastery.id);
});

test('a missing or cancelled shared copy never changes My Decks',async({page})=>{
 const state=await account(page);
 await page.route('**/api/decks?share=gone',route=>route.fulfill({status:404,json:{error:'This deck is private or no longer available.'}}));
 await page.goto('/decks/?view=library&copy=gone');
 await expect(page.locator('#deck-image-status')).toHaveText('This deck is private or no longer available.');
 await expect(page.locator('#confirm-image-import')).toBeHidden();
 await page.locator('#close-deck-image').click();
 await page.route('**/api/decks?share=live',route=>route.fulfill({json:{deck:sample().decks[0]}}));
 await page.goto('/decks/?view=library&copy=live');
 await expect(page.locator('#confirm-image-import')).toBeVisible();
 await page.keyboard.press('Escape');
 await page.reload();
 await expect(page.locator('.deck-tile')).toHaveCount(3);
 await expect(page.locator('#deck-image-dialog')).toBeHidden();
 expect(state.posts).toBe(0);
});

test('a private deck can export a QR image from its options without publishing',async({page})=>{
 const state=await account(page);
 await page.goto('/decks/?view=library');
 await page.getByRole('button',{name:'Options for Goku • Red Mastery'}).click();
 await page.getByRole('button',{name:'Download QR code'}).click();
 await expect(page.locator('#deck-image-preview canvas')).toBeVisible();
 await expect(page.locator('#download-deck-image')).toHaveAttribute('download',/\.png$/);
 expect(state.posts).toBe(0);
 expect(state.data.decks[0].visibility).toBe('private');
});

test('shared list and gallery keep the same tiltable card viewer without navigating or saving',async({page})=>{
 const deck=sample().decks[0],state=await account(page);
 deck.discussion={title:deck.name,author:'Player',created_at:'2026-12-24T00:00:00Z',comments:0,
   topic_id:10,card_count:1,personalities:[{name:goku.name,set:goku.set,number:goku.number,qty:1}],cards:[],senseiDeck:[]};
 await page.route('**/api/decks?share=cards',route=>route.fulfill({json:{deck}}));
 await page.setViewportSize({width:390,height:844});
 await page.goto('/decks/shared.html?id=cards');
 const row=page.locator('.pd-list a').first();
 await expect(row).toHaveAttribute('href','/cards/saiyan-saga/158');
 await row.click();
 const viewer=page.locator('#deck-card-lightbox'),close=viewer.locator('button');
 await expect(viewer).toBeVisible();
 await expect(viewer).toHaveCSS('border-top-width','0px');
 await expect(viewer.locator('button')).toHaveCount(1);
 await expect(close).toHaveAccessibleName('Close card');
 await expect(close).toHaveCSS('width','50px');
 await expect(viewer.locator('img')).toHaveAttribute('src',goku.image);
 await expect.poll(()=>viewer.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 // A shared deck should remain visible around the card, including on tablets
 // and in landscape, without shrinking the close target or cropping the art.
 for(const [width,height] of [[390,844],[800,1147],[1280,900],[844,390]]){
  await page.setViewportSize({width,height});
  const card=await viewer.locator('img').boundingBox(),button=await close.boundingBox();
  expect(card.width).toBeGreaterThan(150);
  expect(card.width).toBeLessThanOrEqual(Math.min(450,width*.8)+1);
  expect(card.height).toBeLessThanOrEqual(height*.65);
  expect(card.width/card.height).toBeCloseTo(5/7,2);
  expect(button.width).toBeCloseTo(50,2);
  expect(button.height).toBeCloseTo(50,2);
  expect(button.y).toBeGreaterThan(0);
  expect(button.y+button.height).toBeLessThanOrEqual(card.y);
  expect(card.y+card.height).toBeLessThan(height);
 }
 // At full left tilt the top-right corner can extend over the close control.
 await page.setViewportSize({width:800,height:1147});
 const stage=viewer.locator('.card-motion-stage');
 for(let i=0;i<5;i++)await stage.press('ArrowLeft');
 await expect(viewer.locator('.card-object')).toHaveAttribute('style',/rotateY\(-30deg\)/);
 expect(await close.evaluate(button=>{
  const {x,y,width,height}=button.getBoundingClientRect();
  const image=button.closest('dialog').querySelector('img');
  // The face ignores clicks by default, even when it visually hides the X.
  image.style.pointerEvents='auto';
  const top=document.elementFromPoint(x+width/2,y+height/2);
  image.style.removeProperty('pointer-events');
  return top===button;
 })).toBe(true);
 await page.setViewportSize({width:390,height:844});
 await stage.press('ArrowRight');
 await expect(viewer.locator('.card-object')).toHaveAttribute('style',/rotateY/);
 await close.click();
 await expect(row).toBeFocused();
 await page.locator('.pd-grid summary').click();
 await page.locator('.shared-card-grid a').first().click();
 await expect(viewer).toBeVisible();
 await expect(viewer.locator('img')).toHaveAttribute('src',goku.image);
 await page.keyboard.press('Escape');
 await expect(viewer).toBeHidden();
 await expect(page).toHaveURL(/shared.html\?id=cards$/);
 expect(state.posts).toBe(0);
});

test('GT Backer belongs with the MP in the builder, shared list and gallery',async({page})=>{
 const deck=createDeck(),hi=snapshot(byId.get('shadow-dragon-273-goku-child-warrior')),backer=snapshot(byId.get('shadow-dragon-036-gokus-return'));
 deck.personalities[1]=hi;
 deck.cards=[{...backer,qty:2}];
 const state=await account(page,{active:deck.id,decks:[deck]});
 const art=route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"/>'});
 await page.route('**/assets/cards/**',art);
 await page.route('**/api/cards/gt-composite?*',art);
 await page.goto('/decks/?view=builder&deck='+deck.id);
 await page.locator('#gt-backer').selectOption(backer.id);
 const selected=page.locator('#personalities .mp-backer');
 await expect(page.locator('#starting-extras')).not.toContainText(backer.name);
 await expect(selected).toContainText(backer.name);
 await expect(page.locator('#deck-total')).toHaveText('3 cards');
 await expect(page.locator('#starting-count')).toHaveText('1');
 const composite=new RegExp('hiTech='+hi.id+'&backer='+backer.id);
 await expect(page.locator('#personalities img').first()).toHaveAttribute('src',composite);
 await page.locator('#personalities .deck-row .row-name').first().click();
 await expect(page.locator('#deck-card-image')).toHaveAttribute('src',composite);
 await page.keyboard.press('Escape');
 await expect.poll(()=>state.data.decks[0].backer?.id).toBe(backer.id);
 // The same Backer and two separate Life Deck copies must survive a PNG round trip.
 const pngCode=await page.evaluate(async saved=>{
  const {drawDeckImage}=await import('/decks/deck-image.js');
  const {default:jsQR}=await import('/decks/vendor/jsQR.js');
  const canvas=await drawDeckImage(saved),{width,height}=canvas;
  return jsQR(canvas.getContext('2d').getImageData(0,0,width,height).data,width,height)?.data;
 },state.data.decks[0]);
 const copy=await decodeDeck(pngCode,catalog);
 expect(copy.backer?.id).toBe(backer.id);
 expect(copy.cards.map(c=>[c.id,c.qty])).toEqual([[backer.id,2]]);
 await selected.getByRole('button',{name:'Clear GT Backer'}).click();
 await expect(selected).toHaveCount(0);
 await expect(page.locator('#deck-total')).toHaveText('3 cards');
 await expect(page.locator('#life-list .copies')).toHaveText('2');
 await expect(page.locator('#personalities img')).toHaveAttribute('src',hi.image);

 deck.backer=backer;
 deck.discussion={title:deck.name,author:'Player',created_at:'2026-12-24T00:00:00Z',comments:0,
   topic_id:10,card_count:3,personalities:[{name:hi.name,set:hi.set,number:hi.number,level:hi.level,qty:1}],
   backer:{name:backer.name,set:backer.set,number:backer.number,qty:1},cards:deck.cards,senseiDeck:[]};
 await page.route('**/api/decks?share=gt',route=>route.fulfill({json:{deck}}));
 await page.goto('/decks/shared.html?id=gt');
 await expect(page.locator('.pd-group').filter({hasText:'Main Personality'}).locator('.pd-backer')).toContainText('Excluded from total');
 await expect(page.locator('.pd-backer')).toContainText('Shadow Dragon Saga #36');
 await expect(page.locator('.pd-total')).toHaveText('Total 3 cards');
 await page.locator('.pd-backer a').click();
 await expect(page.locator('#deck-card-image')).toHaveAttribute('src',backer.image);
 await page.keyboard.press('Escape');
 await page.locator('.pd-list a').first().click();
 await expect(page.locator('#deck-card-image')).toHaveAttribute('src',composite);
 await page.keyboard.press('Escape');
 await page.locator('.pd-grid summary').click();
 await expect(page.locator('.pd-grid h2').first()).toHaveText('Main Personality · 1');
 await expect(page.locator('.shared-card-grid img').first()).toHaveAttribute('src',composite);
 await expect(page.locator('.shared-card-grid').first()).toContainText('GT Backer · '+backer.name);
 deck.discussion=null;
 await page.reload();
 await expect(page.locator('.shared-card-grid').first()).toContainText('GT Backer · '+backer.name);
 deck.backer=null;
 await page.reload();
 await expect(page.locator('.pd-grid')).toContainText('No Backer selected');
});

for(const viewport of [{width:800,height:1150},{width:390,height:844}])
test('Sensei preview action adds directly to a separate pile at '+viewport.width+'px',async({page})=>{
 const deck=createDeck(),card=byId.get('shadow-dragon-240-maniacal-blinding-slash');
 deck.sensei=snapshot(byId.get('world-games-140-north-kai-sensei'));
 deck.cards=[{...snapshot(byId.get('saiyan-001-orange-standing-fist-punch')),qty:84}];
 const state=await account(page,{active:deck.id,decks:[deck]});
 await page.route('**/assets/cards/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"/>'}));
 await page.setViewportSize(viewport);
 await page.goto('/decks/?view=builder&deck='+deck.id);
 await expect(page.locator('#deck-total')).toHaveText('85 cards');
 if(await page.locator('#cards-tab').isVisible())await page.locator('#cards-tab').click();
 await page.locator('#query').fill(card.name);
 const art=page.getByRole('button',{name:/^Preview Maniacal Blinding Slash,/});
 await art.click();
 const primary=page.locator('#preview-add'),sensei=page.getByRole('button',{name:'Add to Sensei Deck',exact:true});
 await expect(primary).toBeInViewport({ratio:1});
 await expect(sensei).toBeInViewport({ratio:1});
 await expect(sensei).toBeEnabled();
 await expect(page.locator('#card-preview')).toHaveJSProperty('open',true);
 expect(await page.locator('#card-preview').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await sensei.click();
 await expect(page.locator('#preview-status')).toHaveText('Added '+card.name+' to Sensei Deck');
 await expect(sensei).toBeDisabled();
 await expect(primary).toBeDisabled();
 await expect.poll(()=>state.data.decks[0].senseiDeck[0]?.id).toBe(card.id);
 expect(state.data.decks[0].cards).toEqual(deck.cards);
 await page.locator('#close-preview').click();
 await expect(page.locator('#destination')).toHaveValue('auto');
 await expect(page.locator('#sensei-count')).toHaveText('1');
 await expect(page.locator('#deck-total')).toHaveText('85 cards');
 await page.locator('#destination').selectOption('senseiDeck');
 await art.click();
 await expect(primary).toBeHidden();
 await expect(sensei).toBeDisabled();
 await expect(page.locator('#preview-status')).toContainText('limited to one per deck');
});

test('GT Backer moves one existing Sensei card to the MP, persists, and can repair a duplicate',async({page})=>{
 const deck=createDeck(),get=id=>snapshot(byId.get(id));
 const backer=get('baby-046-goku-s-chin-break');
 deck.personalities[1]=get('shadow-dragon-273-goku-child-warrior');
 deck.sensei=get('world-games-140-north-kai-sensei');
 deck.senseiDeck=[{...backer,qty:1},{...get('android-092-city-in-turmoil'),qty:13}];
 const state=await account(page,{active:deck.id,decks:[deck]});
 await page.route('**/assets/cards/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1060" height="1484"/>'}));
 await page.setViewportSize({width:390,height:844});
 await page.goto('/decks/?view=builder&deck='+deck.id);
 await expect(page.locator('#checks')).toContainText('13 Sensei Deck cards');
 await expect(page.locator('#gt-backer option[value="'+backer.id+'"]')).toContainText('from Sensei Deck');
 await page.locator('#gt-backer').selectOption(backer.id);
 await expect(page.locator('#personalities .mp-backer')).toContainText(backer.name);
 await expect(page.locator('#sensei-list')).not.toContainText(backer.name);
 await expect(page.locator('#sensei-count')).toHaveText('13');
 await expect(page.locator('#checks')).not.toContainText('13 Sensei Deck cards');
 await expect(page.locator('#deck-total')).toHaveText('2 cards');
 await expect.poll(()=>state.data.decks[0].backer?.id).toBe(backer.id);
 expect(state.data.decks[0].senseiDeck).toHaveLength(1);
 // A legacy save may have both the selection and an extra playable copy.
 state.data.decks[0].senseiDeck.push({...backer});
 await page.reload();
 await expect(page.locator('#sensei-count')).toHaveText('14');
 await page.getByRole('button',{name:'Remove one extra copy from Sensei Deck'}).click();
 await expect(page.locator('#sensei-count')).toHaveText('13');
 await expect(page.locator('#personalities .mp-backer')).toContainText(backer.name);
 await expect.poll(()=>state.data.decks[0].senseiDeck.length).toBe(1);
 expect(state.data.decks[0].visibility).toBe('private');
});

for(const id of ['android-007-blasted-land','android-008-gravity-chamber','movie7-m24-trunks-swordplay-drill'])
test(`shared and builder thumbnails preserve portrait slots and previews stay readable: ${id}`,async({page})=>{
 const card=byId.get(id);
 const state=await account(page),deck=state.data.decks[0];
 deck.cards=[{...snapshot(card),qty:1}];
 await page.route('**/api/decks?share=wide',route=>route.fulfill({json:{deck}}));
 const view=await readFile(new URL('../public/cards/card-view.js',import.meta.url),'utf8');
 await page.route('**/cards/card-view.js*',route=>route.fulfill({contentType:'application/javascript',
  body:view.replace('const extraRestorations=new Set([]);','const extraRestorations=new Set(["'+card.id+'"]);')}));
 await page.route(new RegExp('/assets/cards/(?:restored/)?'+id+'\\.webp'),route=>{
  const classic=route.request().url().includes('/restored/');
  return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="'+(classic?1060:card.width)+'" height="'+(classic?1484:card.height)+'"/>'});
 });
 const setEdition=edition=>page.evaluate(value=>{
  document.documentElement.dataset.cardView=value;
  window.dispatchEvent(new Event('dragon:card-view-change'));
 },edition);
 const check=async(img,classic,thumbnail=false)=>{
  await expect(img).toHaveJSProperty('naturalWidth',classic?1060:card.width);
  const sideways=thumbnail&&(card.type==='Battleground'||card.type==='Location');
  const wide=!sideways&&(classic||card.width>card.height);
  await expect.poll(()=>img.evaluate(el=>{
   const b=el.getBoundingClientRect();
   return b.width/b.height;
  })).toBeCloseTo(wide?1.4:5/7,2);
  const rotation=sideways?(classic?0:-1):(classic?1:0);
  expect(await img.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).b)).toBeCloseTo(rotation);
 };
 await page.setViewportSize({width:800,height:1280});
 await page.goto('/decks/shared.html?id=wide');
 const gallery=page.locator('.shared-card-grid img[alt="'+card.name+'"]');
 await expect(gallery).toBeVisible();
 await check(gallery,false,true);
 await setEdition('classic');await check(gallery,true,true);
 await gallery.locator('..').click();
 const image=page.locator('#deck-card-image');
 await check(image,true);
 await setEdition('v3');await check(image,false);
 await page.keyboard.press('Escape');
 await page.goto('/decks/?view=builder&deck='+deck.id);
 await page.getByRole('button',{name:'Card grid',exact:true}).click();
 const row=page.locator('#life-list .row-thumbnail');
 await check(row,false,true);
 await setEdition('classic');await check(row,true,true);
 await setEdition('v3');await check(row,false,true);
 await page.locator('#cards-tab').click();
 await page.locator('#query').fill(card.name);
 const tile=page.locator('.card-art img[alt="'+card.name+'"]');
 await check(tile,false,true);await setEdition('classic');await check(tile,true,true);
 await tile.click();
 await check(page.locator('#preview-image'),true);
 await expect(page.locator('#preview-name')).toHaveText(card.name);
 await expect(page.locator('#close-preview')).toBeInViewport();
 await setEdition('v3');await check(page.locator('#preview-image'),false);
 await expect(page.locator('#card-preview')).toHaveAttribute('data-layout',card.width>card.height?'landscape':'portrait');
});
