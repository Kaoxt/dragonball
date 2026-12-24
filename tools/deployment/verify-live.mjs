import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFile, readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const origin = 'https://dragonballocg.com';
const marker = '/release-version.json';
const hash = (bytes, algorithm) => createHash(algorithm).update(bytes).digest('hex');
const blob = bytes => hash(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'), bytes]), 'sha1');
const git = (root, ...args) => execFileSync('git', args, {cwd:root, maxBuffer:32*1024*1024}).toString();

export async function plan(root, previous) {
  const full = path => resolve(root, path);
  const gitTree = ref => new Map(git(root, 'ls-tree','-rz',ref,'--','public').split('\0').filter(Boolean).map(record => {
    const [meta, path] = record.split('\t');
    return [path.slice(6), meta.split(' ')[2]];
  }));
  const next = gitTree('HEAD');
  const old = previous ? gitTree(previous) : new Map();
  const checks = new Map();
  const version = JSON.parse(await readFile(full('public'+marker)));
  if (version.schema !== 1 || ![version.source,version.cardSource].every(v=>/^[0-9a-f]{40}$/.test(v))) throw new Error('Invalid release marker');
  for (const [path, oid] of next) {
    if (path === marker || path === '/_headers' || path === '/_redirects' || path === '/cards/index.html') continue;
    if (path !== '/index.html' && old.get(path) === oid) continue;
    const url = path.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
    checks.set(url, {url, oid});
  }
  for (const path of old.keys()) {
    if (!next.has(path) && !path.endsWith('.html') && !path.startsWith('/_')) checks.set(path,{url:path, removed:true});
  }
  const manifest = JSON.parse(await readFile(full('deployment/card-assets.json')));
  if (manifest.sourceCommit !== version.cardSource) throw new Error('Card and site revision mismatch');
  const prior = previous ? JSON.parse(git(root, 'show', previous+':deployment/card-assets.json')).assets : {};
  const changed = new Set();
  for (const [path, image] of Object.entries(manifest.assets)) {
    if (prior[path]?.sha256 === image.sha256) continue;
    changed.add(path);
    checks.set(path,{url:path, sha256:image.sha256});
  }
  const {catalog} = await import(pathToFileURL(full('public/cards/catalog.js')));
  const {cardPath} = await import(pathToFileURL(full('public/cards/card-links.js')));
  const {cardPage} = await import(pathToFileURL(full('src/card-pages.js')));
  const shell = await readFile(full('public/cards/index.html'),'utf8');
  const assets = {fetch: async () => new Response(shell, {headers:{'content-type':'text/html'}})};
  const routes = new Set(['/cards/']);
  for (const card of catalog) {
    if (changed.has('/assets/cards/restored/' + card.id + '.webp') ||
        changed.has('/assets/cards/restored/downloads/' + card.id + '.webp')) routes.add(cardPath(card));
    for (const address of [card.image, card.downloadImage].filter(Boolean)) {
      const url = new URL(address, origin);
      if (url.origin !== origin || !changed.has(url.pathname)) continue;
      routes.add(cardPath(card));
      if (url.search) {
        const versioned = url.pathname + url.search;
        checks.delete(url.pathname);
        checks.set(versioned, {url:versioned, sha256:manifest.assets[url.pathname].sha256});
      }
    }
  }
  for (const url of routes) {
    const page = await cardPage(new Request(origin+url), assets);
    if (!page?.ok) throw new Error('No card page in package for '+url);
    checks.set(url,{url, oid:blob(Buffer.from(await page.arrayBuffer()))});
  }
  checks.set('/api/forum?view=news', {url:'/api/forum?view=news', news:true});
  return {markerCheck:{url:marker,oid:next.get(marker)}, checks:[...checks.values()], version};
}

export async function verify(check, request = fetch) {
  const response = await request(new URL(check.url,origin), {cache:'no-store', redirect:'manual', signal:AbortSignal.timeout(20000)});
  if (check.removed) {
    await response.body?.cancel();
    if (![404,410].includes(response.status)) throw new Error(check.url+' still resolves ('+response.status+')');
    return;
  }
  if (response.status !== 200) { await response.body?.cancel(); throw new Error(check.url+' returned '+response.status); }
  if (check.news) {
    if (!Array.isArray((await response.json()).articles)) throw new Error('The News feed did not return articles');
    return;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const exact = check.sha256 ? hash(bytes,'sha256') === check.sha256 : blob(bytes) === check.oid;
  if (!exact) throw new Error(check.url+' still serves different bytes');
}

// Exercise the actual browser entry points and check the thumbnail URLs chosen
// by the page, including their real cache keys.
async function newsInBrowser(root) {
  const require = createRequire(resolve(root,'package.json'));
  const {chromium} = require('playwright');
  const revision = {url:marker, oid:git(root,'rev-parse','HEAD:public'+marker).trim()};
  await verify(revision);
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const page = await browser.newPage();
    const feed = await page.request.get(origin+'/api/forum?view=news');
    if (!feed.ok()) throw new Error('Public News feed returned '+feed.status());
    const {articles} = await feed.json();
    const checked = new Set();
    for (const route of ['/', '/#all-news']) {
      await page.goto(origin+route);
      const heading = route === '/' ? 'Latest News' : 'All News';
      await page.getByRole('heading', {name:heading, exact:true}).waitFor({state:'visible'});
      if (!articles.length) continue;
      const stories = page.locator('a.latest-story[href^="/news/"] img, a.latest-story[href^="#topic/"] img');
      await stories.first().waitFor({state:'visible'});
      for (const story of await stories.all()) {
        await story.scrollIntoViewIfNeeded();
        const address = await story.evaluate(async img => { await img.decode(); return img.currentSrc; });
        const url = new URL(address);
        if (url.origin !== origin || !url.pathname.startsWith('/assets/news/') || checked.has(url.href)) continue;
        const oid = git(root,'rev-parse','HEAD:public'+url.pathname).trim();
        await verify({url:url.pathname+url.search, oid});
        checked.add(url.href);
      }
      console.log('Rendered '+await stories.count()+' story thumbnails on '+origin+route);
    }
    await verify(revision);
  } finally { await browser.close(); }
}

async function run() {
  const root = resolve(process.argv[2]), previous = process.argv[3];
  if (previous === '--news-browser') return newsInBrowser(root);
  if (previous && !/^[a-f0-9]{40}$/.test(previous)) throw new Error('Invalid production comparison commit');
  const {markerCheck,checks,version} = await plan(root,previous);
  const cutoff = Date.now() + 15*60*1000;
  let pending = checks;
  while (Date.now() < cutoff) {
    try {
      await verify(markerCheck);
      const failed = [];
      let firstFailure;
      // Retry only missing files, keeping card downloads within a small window.
      for (let index=0; index<pending.length; index+=4) {
        await Promise.all(pending.slice(index,index+4).map(async check=>{
          try { await verify(check); } catch (error) { failed.push(check); firstFailure ||= error; }
        }));
      }
      pending = failed;
      if (!pending.length) {
        await verify(markerCheck);
        if (process.env.GITHUB_OUTPUT && checks.some(check => /^(?:\/assets\/news\/|\/forum\/|\/(?:home|news-theme)\.css)/.test(check.url) || check.url === '/' && previous && git(root,'rev-parse',previous+':public/index.html').trim() !== check.oid)) {
          await appendFile(process.env.GITHUB_OUTPUT,'news=true\n');
        }
        console.log('Verified '+checks.length+' production URLs for '+version.source+'; card release '+version.cardSource+'.');
        return;
      }
      console.log(pending.length+' URLs pending. '+firstFailure.message);
    } catch (error) { console.log(error.message); }
    await sleep(10000);
  }
  throw new Error('Live verification timed out for '+version.source+'.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch(error => {console.error(error.message);process.exitCode=1;});
}
