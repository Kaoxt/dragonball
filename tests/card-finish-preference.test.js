import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createFinishPreference} from '../public/cards/finish-preference.js';

test('the Cards page and finish controls share the same versioned viewer modules', () => {
  const html = readFileSync(new URL('../public/cards/index.html', import.meta.url), 'utf8');
  const finish = readFileSync(new URL('../public/cards/card-finish.js', import.meta.url), 'utf8');
  const motion = readFileSync(new URL('../public/card-motion.js', import.meta.url), 'utf8');
  const pageMotion = html.match(/src="([^\"]*\/card-motion\.js[^\"]*)"/)[1];
  const finishMotion = finish.match(/from '([^']*\/card-motion\.js[^']*)'/)[1];
  const finishSurface = finish.match(/from '([^']*\/card-surface\.js[^']*)'/)[1];
  const motionSurface = motion.match(/from '([^']*\/card-surface\.js[^']*)'/)[1];
  const origin = 'https://dragonballocg.com';
  assert.equal(new URL(finishMotion, origin + '/cards/card-finish.js').href,
    new URL(pageMotion, origin).href, 'different queries create separate motion controller registries');
  assert.equal(new URL(finishSurface, origin + '/cards/card-finish.js').href,
    new URL(motionSurface, origin + pageMotion).href, 'eligibility and rendering share one surface module');
});

function fixture(request, storage = new Map()) {
  let state;
  const preference = createFinishPreference({request, storage: {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},onChange:value=>{state=value;}});
  return {preference, state:()=>state, storage};
}
test('account choice loads from the server, saves once, and does not use the guest preference', async () => {
  const calls=[], p=fixture(async (url,options)=>{
    calls.push(options);
    return Response.json(options.method?JSON.parse(options.body):{userId:'alice',finish:'regular'});
  },new Map([['dragon:card-finish:guest','foil']]));
  await p.preference.load();assert.equal(p.state().finish,'regular');
  await p.preference.choose('foil');
  assert.deepEqual(JSON.parse(calls[1].body),{userId:'alice',finish:'foil'});
  assert.equal(p.state().saving,false);assert.equal(p.state().error,'');
});
test('guest choice survives a new controller without writing to an account', async () => {
  const request=async (_,options)=>{assert.equal(options.method,undefined);return Response.json({userId:null,finish:'foil'});};
  const p=fixture(request);await p.preference.load();await p.preference.choose('regular');
  const fresh=fixture(request,p.storage);await fresh.preference.load();assert.equal(fresh.state().finish,'regular');
});
test('failed account saves restore the saved finish and report the failure', async () => {
  const p=fixture(async (_,options)=>options.method?new Response('',{status:500}):Response.json({userId:'alice',finish:'regular'}));
  await p.preference.load();await p.preference.choose('foil');
  assert.equal(p.state().finish,'regular');assert.match(p.state().error,/Unable to save/);assert.equal(p.state().saving,false);
});
test('account changes invalidate old loads and pending saves', async () => {
  let oldLoad, oldSave, reads=0;
  const p=fixture(async (_,options)=>{
    if(options.method)return new Promise(resolve=>{oldSave=resolve;});
    if(++reads===1)return new Promise(resolve=>{oldLoad=resolve;});
    return Response.json({userId:reads===2?'alice':'bob',finish:'foil'});
  });
  const loading=p.preference.load();await p.preference.resetAccount();
  oldLoad(Response.json({userId:null,finish:'regular'}));await loading;
  assert.equal(p.state().userId,'alice');
  const saving=p.preference.choose('regular');
  await p.preference.resetAccount();
  oldSave(Response.json({userId:'alice',finish:'regular'}));await saving;
  assert.equal(p.state().userId,'bob');assert.equal(p.state().finish,'foil');assert.equal(p.state().saving,false);
});
test('offline loading never writes a choice to an unknown account', async () => {
  let calls=0;const p=fixture(async()=>{calls++;throw Error('offline');});
  await p.preference.load();await p.preference.choose('regular');
  assert.equal(calls,1);assert.equal(p.state().finish,'regular');assert.match(p.state().error,/this visit/);
});

test('Restored Score offers nonfoil fronts and downloads only for Saiyan #1–200',async()=>{
 const {cardViewImage}=await import('../public/cards/card-view.js');
 const {catalog}=await import('../public/cards/catalog.js');
 const {finishForImage}=await import('../public/card-surface.js');
 const origin='https://dragonball.test';
 const supported=catalog.filter(c=>c.set==='Saiyan Saga'&&+c.number>=1&&+c.number<=200);
 assert.deepEqual(supported.map(c=>+c.number).sort((a,b)=>a-b),Array.from({length:200},(_,i)=>i+1));
 for(const card of supported)for(const path of [card.image,card.downloadImage]){
  const restored='/assets/cards/restored/'+(path===card.downloadImage?'downloads/':'')+card.id+'.webp';
  assert.equal(finishForImage(restored,origin,{includePrinted:true}),null);
  assert.equal(cardViewImage(path,undefined,origin),path);
  for(const source of [path,restored,path.replace('.webp','.jpg'),restored.replace('/restored/','/classic/')]){
   assert.equal(cardViewImage(source,'classic',origin),restored);
   assert.equal(cardViewImage(source,'v3',origin),path);
  }
  assert.equal(cardViewImage('https://example.org'+path,'classic',origin),'https://example.org'+path);
 }
 for(const card of catalog.filter(c=>!supported.includes(c)))for(const path of [card.image,card.downloadImage]){
  assert.equal(cardViewImage(path,'classic',origin),path);
 }
 for(const path of ['', '/assets/dragon-ball-online-card-back.webp','/api/gt-backer?id=x'])assert.equal(cardViewImage(path,'classic',origin),path);
});

test('the restored release includes both lossless WebPs for each of the first 200 cards',async()=>{
 const {cardViewImage}=await import('../public/cards/card-view.js');
 const {catalog}=await import('../public/cards/catalog.js');
 // On site-only builds the validated deployment manifest replaces the original bytes.
 const manifest=new URL('../deployment/card-assets.json',import.meta.url);
 const assets=existsSync(manifest)?JSON.parse(readFileSync(manifest,'utf8')).assets:null;
 const released=catalog.filter(c=>c.set==='Saiyan Saga'&&+c.number>=1&&+c.number<=200);
 for(const card of released)for(const [field,dims] of [['image',[1060,1484]],['downloadImage',[2500,3500]]]){
  const path=cardViewImage(card[field],'classic','https://dragonball.test');
  if(assets){assert.ok(Object.hasOwn(assets,path),path);continue;}
  const bytes=readFileSync(new URL('../public'+path,import.meta.url));
  assert.equal(bytes.toString('ascii',8,12),'WEBP',path);
  const chunk=bytes.indexOf('VP8L');
  assert.ok(chunk>=12&&bytes[chunk+8]===0x2f,path);
  const size=bytes.readUInt32LE(chunk+9);
  assert.deepEqual([(size&16383)+1,((size>>>14)&16383)+1],dims,path);
 }
});

test('saved classic Goku and prior Saiyan Hi-Tech images follow the viewer’s choice at both sizes',async()=>{
 const {cardViewImage}=await import('../public/cards/card-view.js');
 const {catalog}=await import('../public/cards/catalog.js');
 const origin='https://dragonball.test';
 const cards=catalog.filter(c=>c.set==='Saiyan Saga'&&(+c.number===158||(+c.number>=179&&+c.number<=185)));
 assert.equal(cards.length,8);
 for(const card of cards)for(const path of [card.image,card.downloadImage]){
  const suffix=(path===card.downloadImage?'downloads/':'')+card.id;
  const saved=card.id==='saiyan-158-goku'?['/assets/cards/classic/'+suffix+'.webp']:['/assets/cards/'+suffix+'.jpg?v=old'];
  if(path.includes('-paint.webp'))saved.push(path.split('?')[0].replace('-paint.webp','.webp'));
  for(const old of saved){
   assert.equal(cardViewImage(old,'classic',origin),'/assets/cards/restored/'+suffix+'.webp');
   assert.equal(cardViewImage(old,'v3',origin),path);
  }
 }
});

test('saved Majin Buu Hi-Tech image URLs show the current powers and opened artwork in both card views', async () => {
 const {cardViewImage}=await import('../public/cards/card-view.js');
 const {catalog}=await import('../public/cards/catalog.js');
 const origin='https://dragonballocg.com';
 const cards=catalog.filter(c=>c.set==='Majin Buu Saga' && /-(?:powers|opened)\.webp/.test(c.image));
 assert.deepEqual(cards.map(c=>c.number).sort(),['160','165','170','175','188','193','197','198','199','200']);
 for(const card of cards){
  for(const url of [card.image,card.downloadImage]){
   const prior=url.split('?')[0].replace(/-(?:powers|opened)\.webp$/,'.webp')+'?v=previous';
   for(const mode of ['classic','modern']) assert.equal(cardViewImage(prior,mode,origin),url);
   const external='https://example.org'+prior;
   assert.equal(cardViewImage(external,'modern',origin),external);
  }
 }
});

test('repaired Z Hi-Techs keep their foil controls and resolve saved images at both sizes', async () => {
 const {catalog}=await import('../public/cards/catalog.js');
 const {cardViewImage}=await import('../public/cards/card-view.js');
 const {finishForImage}=await import('../public/card-surface.js');
 const cards=catalog.filter(card=>card.image.includes('-paint.webp'));
 assert.deepEqual(cards.map(card=>card.id),[
  'saiyan-180-piccolo-lvl-1-ht','saiyan-181-gohan-lvl-1-ht','trunks-192-goku',
  'trunks-196-garlic-jr-the-merciless','trunks-199-trunks-the-saiyan'
 ]);
 for(const card of cards) for(const url of [card.image,card.downloadImage]){
  const prior=url.split('?')[0].replace('-paint.webp','.webp');
  for(const path of [prior,prior.replace('-no-silhouette.webp','.jpg')]){
   assert.equal(cardViewImage(path,'modern','https://dragonballocg.com'),url);
   assert.equal(finishForImage(path)?.id,card.id);
  }
 }
});
