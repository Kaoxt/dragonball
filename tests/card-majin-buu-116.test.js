import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {catalog, codeCardIds} from './helpers/pre-majin-buu-032.js';
import {catalog as liveCatalog} from '../public/cards/catalog.js';
import {cardPath, catalogRoute} from '../public/cards/card-links.js';
import {cardPage} from '../src/card-pages.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as previous, codeCardIds as previousIds} from './helpers/pre-majin-buu-116.js';
import ready from '../tools/card-templates/v3/majin-buu-116/ready-cards.json' with {type:'json'};
import manifest from '../tools/card-corrections/v3-majin-buu-116-20261203/source-package.json' with {type:'json'};

const approved = ready[0];
const card = catalog.find(row => row.id === approved.id);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('Goku #116 adds one card and appends one permanent ID without changing earlier cards or codes', () => {
  assert.deepEqual(catalog, [...previous, card]);
  assert.deepEqual(codeCardIds, [...previousIds, card.id]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(catalogRoute('/cards/majin-buu-saga/116', catalog).card, card);
  assert.equal(cardPath(card), '/cards/majin-buu-saga/116');
  assert.equal(card.rules, approved.authoritative_effect);
  assert.deepEqual([card.type, card.alignment, card.level, card.pur, card.rarityStars],
    ['Main Personality', 'Hero', 4, 4, 4]);
  assert.deepEqual(card.powerStages, [5100000,5060000,5020000,4980000,4940000,4900000,4860000,4820000,4780000,4740000,0]);
});

test('both public images and the portable native package preserve the approved bytes', () => {
  for (const file of manifest.files) {
    const bytes = readFileSync(`${manifest.native_root}/${file.path}`);
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(hash(bytes), file.sha256, file.path);
  }
  for (const [field, path] of [['image', approved.display_path], ['downloadImage', approved.download_path]]) {
    const approvedBytes = readFileSync(`${manifest.native_root}/${path}`);
    const [url, revision] = card[field].split('?v=');
    const bytes = readFileSync('public' + url);
    assert.deepEqual(bytes, approvedBytes);
    assert.equal(revision, hash(bytes).slice(0, 12));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  const svg = readFileSync(`${manifest.native_root}/${approved.native_path}`, 'utf8');
  assert.match(svg, /x="-146"/);
});

test('Goku opens with sharing metadata and survives deck-code and Arena round trips', async () => {
  const html = readFileSync(new URL('../public/cards/index.html', import.meta.url), 'utf8');
  const assets = {fetch: async () => new Response(html, {headers:{'Content-Type':'text/html'}})};
  const response = await cardPage(new Request('https://dragonballocg.com' + cardPath(card)), assets);
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.ok(body.includes(card.name));
  assert.ok(body.includes(liveCatalog.find(row => row.id === card.id).image));
  const deck = createDeck();
  deck.personalities[3] = snapshot(card);
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual([decoded.personalities[3].id, decoded.personalities[3].level, decoded.personalities[3].pur], [card.id, 4, 4]);
  const stack = Array.from({length:4}, (_, i) => ({id:'level-' + (i+1)}));
  stack[3] = decoded.personalities[3];
  const arena = parseDeck({personalities:stack, cards:[snapshot(previous[0])]});
  assert.deepEqual(arena.personalities[3].powerLevels, [...approved.stages].reverse());
  assert.deepEqual(powerChart(card), [...approved.stages].reverse());
});
