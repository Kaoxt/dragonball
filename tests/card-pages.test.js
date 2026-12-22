import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {catalog} from '../public/cards/catalog.js';
import {cardPath, cardFromPath, catalogSets, catalogRoute, browserSets, promoCategory} from '../public/cards/card-links.js';
import {promoDirectory} from '../public/cards/promo-collections.js';
import {setDirectoryHTML} from '../public/cards/set-directory.js';
import {cardPage} from '../src/card-pages.js';

const html = readFileSync(new URL('../public/cards/index.html', import.meta.url), 'utf8');
const assets = {fetch: async request => {
  assert.equal(new URL(request.url).pathname, '/cards/');
  return new Response(html, {headers:{'Content-Type':'text/html', 'X-Content-Type-Options':'nosniff', etag:'old-index'}});
}};

test('direct set links include exactly one matching booster logo before JavaScript runs',async()=>{
 for (const set of promoDirectory(catalog).sets) {
  const response=await cardPage(new Request('https://dragonballocg.com'+set.path),assets);
  const body=await response.text();
  const [logo,...others]=body.match(/<img id="collection-logo[^>]*>/g) || [];
  assert.equal(others.length,0);
  assert.ok(logo?.includes(`alt="${set.name}"`)&&!logo.includes('hidden'),set.name);
  const path=logo.match(/src="([^"]+)"/)[1];
  assert.ok(path.startsWith(`/assets/sets/${set.slug.replace(/-saga$/,'')}-booster-header.`));
  assert.ok(readFileSync(new URL('../public'+path,import.meta.url)).length>0);
 }
});

test('Fusion Saga has a working set URL with the published count and banner metadata',async()=>{
 const response=await cardPage(new Request('https://dragonballocg.com/cards/fusion-saga/'),assets);
 const body=await response.text();
 assert.equal(response.status,200);
 assert.ok(body.includes('<option value="Fusion Saga" selected>'));
 const count=catalog.filter(card=>card.set==='Fusion Saga').length;
 assert.ok(count>0);
 assert.ok(body.includes(`Browse ${count} Fusion Saga cards`));
 assert.ok(body.includes('property="og:image" content="https://dragonballocg.com/assets/sets/fusion-saga-logo.png?v=20261204-approved-emblem"'));
 assert.ok(body.includes('rel="canonical" href="https://dragonballocg.com/cards/fusion-saga/"'));
 const released=browserSets(catalog).filter(set=>set.name==='Fusion Saga');
 assert.equal(released.length,1);
 assert.equal(released[0].count,count);
 assert.ok(!released[0].comingSoon);
 assert.match(released[0].image,/fusion-saga-logo\.png/);
});

test('Personality card sharing metadata uses the renamed type',async()=>{
 const card=catalog.find(c=>c.type==='Main Personality');
 const body=await(await cardPage(new Request('https://dragonballocg.com'+cardPath(card)),assets)).text();
 assert.ok(body.includes('Personality · Freestyle. View'));
 assert.ok(!body.includes('Main Personality · Freestyle. View'));
});

test('every catalog card has a unique share link that resolves across sets and promo numbers', () => {
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
  for (const card of catalog) assert.equal(cardFromPath(cardPath(card), catalog), card);
  assert.equal(cardFromPath('/cards/frieza-saga/011', catalog).name, 'Saiyan Rapid Deflection');
  assert.notEqual(cardFromPath('/cards/saiyan-saga/011', catalog).id, cardFromPath('/cards/frieza-saga/011', catalog).id);
  assert.equal(cardFromPath('/cards/saiyan-saga/P1', catalog).number, 'P1');
  assert.equal(cardFromPath('/cards/frieza-saga/%zz', catalog), null);
});

test('fresh card URLs serve the database with card-specific sharing metadata', async () => {
  for (const path of ['/cards/frieza-saga/011', '/cards/saiyan-saga/p1', '/cards/trunks-saga/003']) {
    const response = await cardPage(new Request('https://dragonballocg.com'+path), assets);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.ok(body.includes('id="card-grid"'));
    assert.ok(body.includes('rel="canonical" href="https://dragonballocg.com'+path+'"'));
    assert.ok(body.includes('property="og:image"'));
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('etag'), null);
  }
  const apostrophe = catalog.find(c => c.name.includes("'"));
  const body = await (await cardPage(new Request('https://dragonballocg.com'+cardPath(apostrophe)), assets)).text();
  assert.ok(body.includes('&#39;'));
});

test('card aliases redirect; missing cards return a useful 404; assets remain untouched', async () => {
  const redirect = await cardPage(new Request('https://dragonballocg.com/cards/Frieza-Saga/11/'), assets);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), 'https://dragonballocg.com/cards/frieza-saga/011');
  const missing = await cardPage(new Request('https://dragonballocg.com/cards/frieza-saga/999'), assets);
  assert.equal(missing.status, 404);
  assert.ok((await missing.text()).includes('id="card-link-error" role="status"'));
  assert.equal(await cardPage(new Request('https://dragonballocg.com/cards/cards.js'), assets), null);
  assert.equal((await cardPage(new Request('https://dragonballocg.com/cards/'), assets)).status, 200);
  const head = await cardPage(new Request('https://dragonballocg.com/cards/frieza-saga/011',{method:'HEAD'}), assets);
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  assert.equal((await cardPage(new Request('https://dragonballocg.com/cards/frieza-saga/011',{method:'POST'}), assets)).status,405);
});

test('Cards defaults to server-rendered set banners and an all-set search form', async () => {
  const response=await cardPage(new Request('https://dragonballocg.com/cards/'),assets);
  const body=await response.text();
  assert.equal(response.status,200);
  assert.ok(body.includes('id="set-directory" aria-labelledby'));
  assert.match(body, /<h2 id="set-series-z"><img [^>]*src="\/assets\/sets\/dragon-ball-z\.svg" alt="Dragon Ball Z"[^>]*><\/h2>/);
  assert.ok(body.includes('id="card-browser" hidden'));
  assert.ok(body.includes('action="/cards/all/" method="get"'));
  assert.ok(body.includes('id="set-search-query" name="query"'));
  for(const set of browserSets(catalog).filter(set=>set.directoryReady!==false))assert.ok(body.includes(`class="set-tile" href="${set.path}"`));
  const illustratedSets = [
    'saiyan-saga', 'frieza-saga', 'trunks-saga', 'androids-saga',
    'cell-saga', 'cell-games-saga', 'world-games-saga', 'babidi-saga',
    'majin-buu-saga', 'fusion-saga', 'kid-buu-saga', 'promotional-cards'
  ];
  for (const slug of illustratedSets) {
    const coverSlug = slug === 'androids-saga' ? 'android-saga' : slug;
    const tile = body.match(new RegExp(`<a class="set-tile" href="/cards/${slug}/"[^>]*>.*?</a>`))?.[0];
    const folder = ['trunks-saga', 'fusion-saga', 'kid-buu-saga'].includes(slug) ? '/assets/sets/framed' : '/assets/sets';
    assert.ok(tile?.includes(`${folder}/${coverSlug}-cover.webp`), slug);
    assert.ok(tile.includes(`${folder}/${coverSlug}-cover-large.webp`), slug);
  }
  const labels = [...body.matchAll(/src="\/assets\/sets\/early-cover-labels\.svg#([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(labels, illustratedSets.slice(0, 5));
  assert.equal(catalogRoute('/cards/',catalog).kind,'directory');
  const legacy=await cardPage(new Request('https://dragonballocg.com/cards/?query=goku&page=2'),assets);
  assert.equal(legacy.status,308);
  assert.equal(legacy.headers.get('location'),'https://dragonballocg.com/cards/all/?query=goku&page=2');
  const search=await cardPage(new Request('https://dragonballocg.com/cards/all/?query=goku'),assets);
  const searchBody=await search.text();
  assert.equal(search.status,200);
  assert.ok(searchBody.includes('id="set-directory" hidden'));
  assert.ok(!searchBody.includes('id="card-browser" hidden'));
  assert.ok(searchBody.includes('id="search-options" open'));
});

const gtChecklist = (set, count) => Array.from({length:count}, (_, i) => ({
  set, number:String(i + 1).padStart(3, '0'), status:'Ready',
  image:`/assets/cards/gt-test-${i + 1}.webp`,
  downloadImage:`/assets/cards/downloads/gt-test-${i + 1}.webp`
}));

test('completed GT sets get their own gallery while Kid Buu GT previews stay with their original set', () => {
  const preview = {set:'Kid Buu Saga', subset:'GT Preview', number:'PR1'};
  const releases = [...gtChecklist('Baby Saga',301), preview, ...gtChecklist('Super 17 Saga',154)];
  const zOnly = setDirectoryHTML(promoDirectory([preview]).sets);
  assert.match(zOnly, /<h2 id="set-series-z"><img [^>]*alt="Dragon Ball Z"[^>]*><\/h2>/);
  assert.doesNotMatch(zOnly, /href="\/cards\/baby-saga\/"/);
  const directory = setDirectoryHTML(promoDirectory(releases).sets);
  const [z, gt] = directory.split('<section class="set-series" aria-labelledby="set-series-gt">');
  assert.match(z, /href="\/cards\/kid-buu-saga\/"/);
  assert.match(gt, /href="\/cards\/gt-promotional-cards\/"/);
  assert.doesNotMatch(z, /href="\/cards\/gt-promotional-cards\/"/);
  assert.doesNotMatch(z, /href="\/cards\/baby-saga\/"/);
  assert.match(gt, /<h2 id="set-series-gt"><img [^>]*src="\/assets\/sets\/dragon-ball-gt\.webp" alt="Dragon Ball GT"[^>]*><\/h2>/);
  assert.match(gt, /href="\/cards\/baby-saga\/" aria-label="Baby Saga, 301 cards"/);
  assert.match(gt, /\/assets\/sets\/framed\/baby-saga-cover\.webp 424w, \/assets\/sets\/framed\/baby-saga-cover-large\.webp 848w/);
  assert.match(gt, /href="\/cards\/super-17-saga\/"/);
  assert.doesNotMatch(gt, /href="\/cards\/kid-buu-saga\/"/);
  assert.equal(directory.match(/class="browse-all-cards"/g)?.length, 1);
  assert.equal(catalogRoute('/cards/baby-saga/', releases).set, 'Baby Saga');
});

test('Shadow Dragon and Lost Episodes retain their covers throughout a partial release', () => {
  const releases = [
    ['Shadow Dragon Saga',292,'shadow-dragon-saga'], ['Lost Episodes',154,'lost-episodes-saga']
  ];
  assert.doesNotMatch(setDirectoryHTML(browserSets([])), /id="set-series-gt"/);
  for (const [name, count, slug] of releases) {
    const complete = gtChecklist(name,count);
    const partial = complete.slice(0,-1);
    const path = catalogSets(partial)[0].path;
    assert.ok(setDirectoryHTML(browserSets(partial)).includes(`href="${path}"`));
    assert.equal(catalogRoute(path,partial).set, name);
    assert.equal(cardFromPath(cardPath(partial[0]),partial), partial[0]);
    const directory = setDirectoryHTML(browserSets(complete));
    assert.ok(directory.includes(`href="${path}"`), name);
    assert.ok(directory.includes(`/assets/sets/framed/${slug}-cover.webp`), name);
    for (const suffix of ['','-large']) {
      const bytes = readFileSync(new URL(`../public/assets/sets/framed/${slug}-cover${suffix}.webp`,import.meta.url));
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
    }
  }
  const mixed = [...gtChecklist('Baby Saga',301), ...gtChecklist('Shadow Dragon Saga',50), ...gtChecklist('Lost Episodes',153)];
  const directory = setDirectoryHTML(browserSets(mixed));
  assert.ok(directory.includes('href="/cards/baby-saga/"'));
  assert.ok(directory.includes('href="/cards/shadow-dragon-saga/"'));
  assert.ok(directory.includes('href="/cards/lost-episodes/"'));
});

test('Lost Episodes needs a ready numbered front and download before the directory shows its cover', () => {
  const [first] = gtChecklist('Lost Episodes Saga',1);
  const incomplete = [
    {...first,number:'155'}, {...first,number:'PR1'}, {...first,number:'P1'},
    {...first,status:'Pending'}, {...first,image:''}, {...first,downloadImage:''}
  ];
  assert.equal(catalogSets(incomplete)[0].directoryReady,false);
  assert.doesNotMatch(setDirectoryHTML(browserSets(incomplete)),/id="set-series-gt"/);
  for (const number of ['1','050','154']) {
    const sets = browserSets([...incomplete,{...first,number}]);
    assert.equal(sets.find(set=>set.name==='Lost Episodes Saga').directoryReady,true);
    assert.match(setDirectoryHTML(sets),/href="\/cards\/lost-episodes-saga\/"/);
  }
});

test('GT release aliases use the same approved cover and completion checklist', () => {
  for (const [name,count,slug] of [
    ['Dragon Ball GT Baby Saga',301,'baby-saga'],
    ['Super Android 17 Saga',154,'super-17-saga'],
    ['GT Shadow Dragon Saga',292,'shadow-dragon-saga'],
    ['Lost Episodes Saga',154,'lost-episodes-saga']
  ]) {
    const partial = catalogSets(gtChecklist(name,count-1))[0];
    assert.equal(partial.directoryReady, true);
    const set = catalogSets(gtChecklist(name,count))[0];
    assert.equal(set.series,'Dragon Ball GT');
    assert.equal(set.directoryReady,true);
    assert.equal(set.cover,`/assets/sets/${slug}-cover.webp?v=20261205-gt-covers`);
  }
});

test('GT sets show their covers in release order from the first published card', async () => {
  const body = await (await cardPage(new Request('https://dragonballocg.com/cards/'),assets)).text();
  const gt = body.split('aria-labelledby="set-series-gt">')[1].split('</section>')[0];
  const tiles = [...gt.matchAll(/<a class="set-tile".*?<\/a>/g)].map(match=>match[0]);
  for (const [position, name, slug] of [[0,'Baby Saga','baby-saga'], [1,'Super 17 Saga','super-17-saga'], [2,'Shadow Dragon Saga','shadow-dragon-saga'], [3,'Lost Episodes Saga','lost-episodes-saga']]) {
    const [first] = gtChecklist(name,1);
    for (const card of [{...first,status:'Pending'}, {...first,image:''}, {...first,downloadImage:''}, {...first,number:'PR1'}]) {
      assert.doesNotMatch(setDirectoryHTML(browserSets([card])),/id="set-series-gt"/,name);
    }
    assert.ok(setDirectoryHTML(browserSets([first])).includes(`href="/cards/${slug}/"`));
    const count = catalog.filter(card=>card.set===name).length;
    assert.ok(tiles[position].includes(`href="/cards/${slug}/" aria-label="${name}, ${count} cards"`));
    for (const suffix of ['', '-large']) {
      const path = `/assets/sets/framed/${slug}-cover${suffix}.webp`;
      assert.ok(tiles[position].includes(path));
      assert.equal(readFileSync(new URL('../public'+path,import.meta.url)).toString('ascii',8,12),'WEBP');
    }
  }
});

test('Baby and Super 17 keep their original horizontal banners in sharing metadata', async () => {
  for (const [name, slug, alias, banner] of [
    ['Baby Saga','baby-saga','Dragon Ball GT Baby Saga','/assets/sets/baby-saga-logo.png?v=c940697397dc'],
    ['Super 17 Saga','super-17-saga','Super Android 17 Saga','/assets/sets/super-17-saga-logo.webp?v=d084cc77dc65']
  ]) {
    const url = new URL(banner,'https://dragonballocg.com');
    const bytes = readFileSync(new URL('../public'+url.pathname,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,12),url.searchParams.get('v'));
    const setPage = await (await cardPage(new Request(`${url.origin}/cards/${slug}/`),assets)).text();
    assert.ok(setPage.includes(`id="collection-logo" alt="${name}" src="/assets/sets/${slug.replace(/-saga$/,'')}-booster-header.webp"`));
    assert.ok(setPage.includes(`property="og:image" content="${url.href}"`));
    assert.equal(catalogSets(gtChecklist(alias,1))[0].gtBanner,banner);
  }
});

test('Baby Saga follows Z Promotional Cards in set selectors even when GT catalog rows arrive first', async () => {
  const input = [...gtChecklist('Lost Episodes Saga',1), ...gtChecklist('Shadow Dragon Saga',1), ...gtChecklist('Baby Saga',1),
    ...gtChecklist('Super 17 Saga',1), {set:'Kid Buu Saga',number:'001'},
    {set:'Kid Buu Saga',number:'PR1'}];
  const names = browserSets(input).map(set=>set.name);
  const promo = names.indexOf('Promotional Cards');
  assert.deepEqual(names.slice(promo),['Promotional Cards','Baby Saga','Super 17 Saga','Shadow Dragon Saga','Lost Episodes Saga']);
  for (const path of ['/cards/','/cards/all/','/cards/baby-saga/']) {
    const body = await (await cardPage(new Request('https://dragonballocg.com'+path),assets)).text();
    const select = body.match(/<select id="set">(.*?)<\/select>/s)[1];
    const options = [...select.matchAll(/<option value="([^"]*)"/g)].map(match=>match[1]);
    assert.equal(options[options.indexOf('Promotional Cards')+1],'Baby Saga',path);
  }
});

test('fresh requests and refreshes retain the URL-selected set and show set breadcrumbs', async () => {
  for(const path of ['/cards/frieza-saga/', '/cards/saiyan-saga/', '/cards/trunks-saga/']) {
    const name=catalogRoute(path,catalog).set;
    for(let visit=0;visit<2;visit++) {
      const response=await cardPage(new Request('https://dragonballocg.com'+path),assets);
      const body=await response.text();
      assert.equal(response.status,200);
      assert.ok(body.includes(`<option value="${name}" selected>`));
      assert.ok(body.includes(`id="breadcrumb-current" aria-current="page">${name}`));
      assert.ok(body.includes('id="set-directory" hidden'));
      assert.ok(!body.includes('id="card-browser" hidden'));
      assert.ok(body.includes(`rel="canonical" href="https://dragonballocg.com${path}"`));
    }
  }
  const alias=await cardPage(new Request('https://dragonballocg.com/cards/Frieza-Saga'),assets);
  assert.equal(alias.status,308);
  assert.equal(alias.headers.get('location'),'https://dragonballocg.com/cards/frieza-saga/');
  assert.equal((await cardPage(new Request('https://dragonballocg.com/cards/missing-set/'),assets)).status,404);
  const all=await cardPage(new Request('https://dragonballocg.com/cards/all/?page=2'),assets);
  assert.equal(all.status,200);assert.ok((await all.text()).includes('id="card-browser"'));
});

test('actual Worker dispatch routes card links and still delegates database assets', async () => {
  const source = readFileSync(new URL('../src/worker.js', import.meta.url),'utf8')
    .replace(/^export \{ Community \}[^\n]*\n/m,'').replace(/^import [^\n]*\n/gm,'')
    .replace('export default {','const worker = {').replace('export class GameRoom','class GameRoom');
  const context = vm.createContext({URL,Request,Response,cardPage,DurableObject:class{}});
  vm.runInContext(source+'\nglobalThis.worker = worker;',context);
  const result = await context.worker.fetch(new Request('https://dragonballocg.com/cards/frieza-saga/011'),{ASSETS:assets});
  assert.equal(result.status,200);
  const plain = await context.worker.fetch(new Request('https://dragonballocg.com/cards/cards.js'),{ASSETS:{fetch:async()=>new Response('module')}});
  assert.equal(await plain.text(),'module');
});

test('Androids Saga serves the corrected name, matching banner and existing card bookmarks',async()=>{
 const response=await cardPage(new Request('https://dragonballocg.com/cards/androids-saga/'),assets);
 const body=await response.text();
 assert.equal(response.status,200);
 assert.ok(body.includes('property="og:image" content="https://dragonballocg.com/assets/sets/androids-saga-logo-brushed-crimson.webp?v=20261205-androids"'));
 assert.ok(body.includes('<option value="Androids Saga" selected>Androids Saga</option>'));
 assert.ok(body.includes('<title>Androids Saga | Dragon Ball OCG</title>'));
 assert.ok(body.includes('aria-current="page">Androids Saga</'));
 assert.ok(body.includes('Browse 142 Androids Saga cards'));
 const cards = catalog.filter(card => card.set === 'Androids Saga');
 for (const card of cards) {
   const canonical = cardPath(card);
   assert.equal(cardFromPath(canonical.replace('/androids-saga/', '/android-saga/'), catalog), card);
 }
 for (const suffix of ['/?page=2', '/001', '/p3', '/c2']) {
   const legacy = await cardPage(new Request('https://dragonballocg.com/cards/android-saga'+suffix), assets);
   assert.equal(legacy.status, 308);
   assert.equal(legacy.headers.get('location'), 'https://dragonballocg.com/cards/androids-saga'+suffix);
 }
});



test('Promotional Cards loads directly with the shared collection filter and canonical URL',async()=>{
 const response=await cardPage(new Request('https://dragonballocg.com/cards/promotional-cards/?page=2'),assets);
 const body=await response.text();
 assert.equal(response.status,200);
 assert.ok(body.includes('<option value="Promotional Cards" selected>'));
 assert.ok(!body.includes('<option value="Movie 7: Super Android 13"'));
 assert.ok(!body.includes('id="promo-subsets-section"'));
 assert.ok(body.includes(`Browse ${catalog.filter(c=>promoCategory(c)&&c.game!=='Dragon Ball GT'&&c.subset!=='GT Preview').length} promotional cards by category`));
 assert.ok(body.includes('rel="canonical" href="https://dragonballocg.com/cards/promotional-cards/"'));
 const alias=await cardPage(new Request('https://dragonballocg.com/cards/Promotional-Cards?query=Movie+7'),assets);
 assert.equal(alias.status,308);
 assert.equal(alias.headers.get('location'),'https://dragonballocg.com/cards/promotional-cards/?query=Movie+7');
 const legacy=await cardPage(new Request('https://dragonballocg.com/cards/movie-7-super-android-13/m16'),assets);
 assert.equal(legacy.status,200);
 assert.ok((await legacy.text()).includes('<option value="Promotional Cards" selected>'));
});


test('GT promotion has its own directory tile, header, card count and bookmark redirects',async()=>{
 const origin='https://dragonballocg.com';
 const page=async path=>cardPage(new Request(origin+path),assets);
 const directory=await (await page('/cards/')).text();
 const [z,gt]=directory.split('<section class="set-series" aria-labelledby="set-series-gt">');
 assert.ok(!z.includes('href="/cards/gt-promotional-cards/"'));
 assert.ok(!gt.includes('href="/cards/promotional-cards/"'));
 const n=catalog.filter(c=>promoCategory(c)&&(c.game==='Dragon Ball GT'||c.subset==='GT Preview')).length;
 assert.ok(gt.includes('href="/cards/gt-promotional-cards/" aria-label="GT Promotional Cards, '+n+' cards"'));
 assert.ok(gt.indexOf('href="/cards/gt-promotional-cards/"')>gt.indexOf('href="/cards/lost-episodes-saga/"'));
 for(const suffix of ['','-large']){
  const path='/assets/sets/framed/gt-promotional-cards-cover'+suffix+'.webp';
  assert.ok(gt.includes(path));assert.equal(readFileSync(new URL('../public'+path,import.meta.url)).toString('ascii',8,12),'WEBP');
 }
 const pageBody=await (await page('/cards/gt-promotional-cards/')).text();
 assert.ok(pageBody.includes('value="GT Promotional Cards" selected'));
 assert.ok(pageBody.includes('property="og:image" content="'+origin+'/assets/sets/gt-promotional-cards-logo.webp"'));
 const moved=await page('/cards/promotional-cards/?subset=GT+Previews&sort=name');
 assert.equal(moved.status,308);assert.equal(moved.headers.get('location'),origin+'/cards/gt-promotional-cards/?subset=GT+Previews&sort=name');
});
