import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog} from './helpers/pre-portrait-gatefold.js';
import {cardPath, catalogRoute, promoCategory} from '../public/cards/card-links.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {powerChart} from '../public/personality-power.js';
import {previousArray as throughShadowDragon} from './helpers/pre-lost-episodes-001-050.js';
import {createDeck, addCard, exportDeck} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import {catalog as previous, previousArray} from './helpers/pre-shadow-dragon-complete-emblem.js';

const codeCardIds = throughShadowDragon('public/decks/code-card-ids.js');
const root = 'tools/card-corrections/shadow-dragon-complete-emblem';
const load = name => JSON.parse(readFileSync(root + '/' + name));
const records = load('site/catalog-records-if-missing.json');
const patches = new Map(load('site/catalog-image-patch.json').map(row => [row.id, row]));
const existing = new Map(previous.map(card => [card.id, card]));
const additions = records.filter(card => !existing.has(card.id));
const shadow = new Map(catalog.filter(c => c.set === 'Shadow Dragon Saga').map(c => [c.number, c]));

test('the complete Shadow Dragon set and 33 reviewed GT cards resolve to the approved catalog records and finishes', () => {
  assert.equal(patches.size, 333);
  assert.equal(additions.length, 26);
  assert.deepEqual(catalog, [...previous.map(card => ({...card, ...patches.get(card.id)})), ...additions]);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(c => c.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  const numbered = Array.from({length:292}, (_, i) => String(i + 1));
  const promos = Array.from({length:8}, (_, i) => 'VI' + (i + 1));
  assert.deepEqual(new Set(shadow.keys()), new Set([...numbered, ...promos]));
  assert.deepEqual(additions.map(c => c.number), [...numbered.slice(250,268), ...promos]);
  const unchanged = records.filter(c => existing.has(c.id) &&
    Object.entries(patches.get(c.id)).every(([key,value]) => existing.get(c.id)[key] === value));
  assert.equal(unchanged.length, 61);
  const priorShadow = unchanged.filter(c => c.set === 'Shadow Dragon Saga');
  assert.equal(priorShadow.length, 28);
  const retained = load('review/in-flight-emblem-check.json');
  assert.deepEqual(new Set(retained.map(c => c.id)), new Set(priorShadow.map(c => c.id)));
  assert.equal(retained.length, 106);
  assert.ok(retained.every(c => c.differentPixelsInsideEmblem === 0));
  for (const reviewed of records) {
    const card = catalogRoute(cardPath(reviewed), catalog).card;
    assert.equal(card.id, reviewed.id);
    assert.equal(finishDownload(card, 'regular').href, reviewed.downloadImage);
    if (reviewed.foilImage) assert.equal(finishDownload(card, 'foil').href, reviewed.foilDownloadImage);
  }
  assert.equal(records.filter(c => c.foilImage).length, 60);
});

test('all new printed Personalities expose their stage charts and the complete Omega stack survives a deck-code and Arena import', async () => {
  for (const card of additions) {
    assert.equal(card.type, 'Main Personality');
    assert.deepEqual(powerChart({id:card.id}), card.powerStages.toReversed());
    assert.equal(card.powerStages.length, 17);
    if (card.number.startsWith('VI')) assert.equal(promoCategory(card), 'Villain Invasion');
  }
  const deck = createDeck();
  const omega = [...shadow.values()].filter(c => c.personalityName === 'Omega Shenron' && !c.gtHiTech);
  for (let level = 1; level <= 6; level++) {
    const card = omega.find(c => c.level === level);
    assert.ok(card, 'Expected printed Omega Shenron level ' + level);
    addCard(deck, card);
  }
  addCard(deck, shadow.get('1'), 'cards');
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(decoded.personalities.map(c => c.id), deck.personalities.map(c => c.id));
  assert.equal(parseDeck(exportDeck(decoded)).personalities[5].id, shadow.get('242').id);
});

test('all native front links resolve and the approved images match the historical footer-only changes', () => {
  const output = execFileSync(process.env.ARTWORK_PYTHON || 'python3',
    ['tools/deployment/verify_shadow_emblem.py',
      '--before', 'tools/card-corrections/artwork-qc/integration-files.json',
      '--before', 'tools/card-corrections/solid-starbursts-161/integration-files.json',
      '--before', 'tools/card-corrections/gt-inline-starburst/integration-files.json'], {encoding:'utf8'});
  assert.match(output, /Verified 333 cards, 786 lossless exports and 506 footer-only image replacements/);
});
