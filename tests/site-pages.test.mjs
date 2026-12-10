import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {cardPath, catalogSets} from '../public/cards/card-links.js';
import {cardPage} from '../src/card-pages.js';

test('every shared viewer and Hi-Tech mask loads the corrected revision', () => {
  const css = readFileSync(new URL('../public/card-surface.css', import.meta.url), 'utf8');
  for (const name of ['hi-tech-mask', 'hi-tech-background', 'vegeta-background']) {
    assert.ok(css.includes(`/card-effects/${name}.svg?v=20261115-middle-contour`), name);
  }
  for (const page of ['cards', 'decks', 'arena', 'foil-test']) {
    const html = readFileSync(new URL(`../public/${page}/index.html`, import.meta.url), 'utf8');
    assert.ok(html.includes('/card-surface.css?v=20261115-middle-contour'), page);
  }
});

test('the current page template serves every published card and set with matching sharing metadata', async () => {
  const html = readFileSync(new URL('../public/cards/index.html', import.meta.url), 'utf8');
  const assets = {fetch: async () => new Response(html, {headers:{'Content-Type':'text/html'}})};
  const attribute = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  for (const card of catalog) {
    const url = 'https://dragonballocg.com' + cardPath(card);
    const response = await cardPage(new Request(url), assets);
    const body = await response.text();
    assert.equal(response.status, 200, card.id);
    assert.ok(body.includes(`rel="canonical" href="${attribute(url)}"`), card.id);
    assert.ok(body.includes(`property="og:image" content="${attribute(new URL(card.image, url).href)}"`), card.id);
    assert.ok(body.includes(`property="og:image:alt" content="${attribute(card.name)}"`), card.id);
    assert.ok(body.includes('id="card-grid"'), card.id);
  }
  for (const set of catalogSets(catalog)) {
    const response = await cardPage(new Request('https://dragonballocg.com' + set.path), assets);
    const body = await response.text();
    assert.equal(response.status, 200, set.name);
    assert.ok(body.includes(attribute(set.name)), set.name);
    assert.ok(body.includes('property="og:image"'), set.name);
  }
});

test('all thirteen site shells load the current theme before application scripts run',()=>{
 const pages=['index.html','arena/index.html','cards/index.html','circuit/index.html','decks/index.html','decks/shared.html','forums/index.html','forums/admin/index.html','rulebook/index.html','account/index.html','admin/index.html','mail/index.html','foil-test/index.html'];
 for(const page of pages){
  const html=readFileSync(new URL('../public/'+page,import.meta.url),'utf8');
  assert.match(html,/<html[^>]+data-site-variant="v3"/,page);
  assert.match(html,/href="\/news-theme\.css\?v=/,page);
  assert.match(html,/\/navigation\.js\?v=20261210-current-only/,page);
 }
 const design=readFileSync(new URL('../public/navigation-design.js',import.meta.url),'utf8');
 assert.match(design,/dataset\.siteVariant = 'v3'/);
 assert.match(design,/removeItem\('dragon:alternate-design'\)/);
 assert.doesNotMatch(design,/Classic Theme|Current Theme|site-theme-picker|localStorage\.getItem/);
});
