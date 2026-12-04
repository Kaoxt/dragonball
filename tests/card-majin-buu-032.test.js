import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {catalog} from './helpers/pre-west-kai-centering.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {cardPath, catalogRoute} from '../public/cards/card-links.js';
import {cardPage} from '../src/card-pages.js';
import {createDeck, snapshot} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {catalog as previous, codeCardIds as previousIds} from './helpers/pre-majin-buu-032.js';
import release from '../tools/card-corrections/v3-majin-buu-032-20261203/release.json' with {type:'json'};
import validation from '../tools/card-corrections/v3-majin-buu-032-20261203/export-validation.json' with {type:'json'};

const card = catalog.find(row => row.id === 'majin-buu-032-saiyan-energy-deflection');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('Saiyan Energy Deflection completes Majin Buu without changing existing cards or deck IDs', () => {
  assert.ok(card);
  assert.deepEqual(catalog, [...previous, card]);
  assert.deepEqual(codeCardIds, [...previousIds, card.id]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const buu = catalog.filter(row => row.set === 'Majin Buu Saga');
  assert.equal(buu.length, 211);
  assert.deepEqual(buu.filter(row => /^\d+$/.test(row.number)).map(row => Number(row.number)).sort((a,b) => a-b),
    Array.from({length:201}, (_, i) => i+1));
  assert.deepEqual(buu.filter(row => /^P\d+$/.test(row.number)).map(row => Number(row.number.slice(1))).sort((a,b) => a-b),
    Array.from({length:10}, (_, i) => i+1));
  assert.deepEqual([card.number, card.type, card.style, card.rarity, card.rarityStars],
    ['32', 'Energy Combat', 'Saiyan', 'Common', 1]);
  assert.equal(card.rules, 'Stops an energy attack. Raise your anger 1 level.');
});

test('the approved illustration, native source and both lossless exports retain their reviewed hashes', () => {
  for (const file of release.files) {
    const bytes = readFileSync(file.path);
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(hash(bytes), file.sha256, file.path);
  }
  for (const [index, field] of ['image', 'downloadImage'].entries()) {
    const exportFile = validation.exports[index];
    const bytes = readFileSync(exportFile.path);
    assert.equal(card[field], exportFile.path.replace(/^public/, '') + '?v=' + hash(bytes).slice(0, 12));
    assert.deepEqual(exportFile.size, [1060 * (index+1), 1484 * (index+1)]);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8L');
    assert.equal(exportFile.lossless_decoded_pixels_match, true);
    assert.equal(exportFile.changed_pixels_outside_artwork, 0);
  }
  const svg = readFileSync(validation.native_source, 'utf8');
  assert.ok(svg.includes(validation.artwork_sha256));
  assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
  assert.doesNotMatch(svg, /REPLACEMENT NEEDED|artwork-status"|<\w*:text[\s>]/);
  assert.equal(validation.native_text_checks.fixed_category_svg_matches, true);
});

test('the card opens with sharing metadata and round-trips through existing deck codes', async () => {
  assert.equal(cardPath(card), '/cards/majin-buu-saga/032');
  assert.equal(catalogRoute(cardPath(card), catalog).card, card);
  const html = readFileSync('public/cards/index.html', 'utf8');
  const assets = {fetch: async () => new Response(html, {headers:{'Content-Type':'text/html'}})};
  const response = await cardPage(new Request('https://dragonballocg.com' + cardPath(card)), assets);
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.ok(body.includes(card.name));
  assert.ok(body.includes(card.image));
  const deck = createDeck();
  deck.cards = [{...snapshot(previous[0]), qty:1}, {...snapshot(card), qty:3}];
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(decoded.cards, deck.cards);
});
