import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog} from '../public/cards/catalog.js';
import {cardPath, catalogSets} from '../public/cards/card-links.js';
import {cardPage} from '../src/card-pages.js';

test('every card viewer loads the same silver surface and lighting code', () => {
  const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
  const revision = '20261214-silver-foil';
  assert.match(read('card-surface.css'), /\.card-silver-foil/);
  assert.match(read('card-surface.js'), /import \{createLiveFoil\} from '\.\/live-card-foil\.js'/);
  assert.match(read('live-card-foil.js'), /from '\.\/silver-foil\.js'/);
  for (const page of ['cards', 'decks', 'arena', 'foil-test']) {
    const html = read(page + '/index.html');
    assert.ok(html.includes('/card-surface.css?v=' + revision), page);
    const controller = page === 'foil-test' ? 'foil-test/foil.js' : 'card-motion.js';
    assert.ok(html.includes('/' + controller + '?v=' + revision), page);
    assert.ok(read(controller).includes('card-surface.js?v=' + revision), page);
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
