import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPriorFile as readFileSync} from './helpers/pre-gt-hi-tech-poses.js';
import test from 'node:test';
import {catalog, codeCardIds} from './helpers/pre-baby-playable-extras.js';
import {finishForImage, isHiTech, isUltraRare, usesBrushedFoil} from '../public/card-surface.js';
import {ultraRareMask} from '../public/ultra-rare-profiles.js';
import {cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
const gtBackers=createBackerSystem(catalog);
import {finishDownload} from '../public/cards/finish-download.js';
import {decodeDeck, encodeDeck} from '../public/decks/deck-code.js';
import {addCard, createDeck, exportDeck, selectBacker} from '../public/decks/store.js';
import {parseDeck} from '../public/game.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as currentCatalog} from '../public/cards/catalog.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {catalog as previousCatalog, codeCardIds as previousIds} from './helpers/pre-baby-251-301.js';

const source = 'tools/card-templates/v3/baby-251-301/';
const readJSON = path => JSON.parse(readFileSync(source + path));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const additions = readJSON('site/catalog-additions.json').map(card =>
  card.gtHiTech ? {...card, foilProfile: 'brushed-v3'} : card);
const byNumber = new Map(additions.map(card => [card.number, card]));
const backerAudit = readJSON('audit/gt-backers.json');
const checksums = readJSON('site/asset-checksums.json');

test('Baby Saga completes numbers 1–301 and appends the 51 supplied records and permanent deck IDs', () => {
  assert.deepEqual(catalog, [...previousCatalog, ...additions]);
  assert.deepEqual(codeCardIds, [...previousIds, ...additions.map(card => card.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(card => card.id)).size, catalog.length);
  assert.deepEqual(catalog.filter(card => card.set === 'Baby Saga').map(card => Number(card.number)),
    Array.from({length: 301}, (_, i) => i + 1));
  for (const card of additions) {
    assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
    assert.equal(card.status, 'Ready');
  }
  assert.equal(additions.filter(card => card.rarity === 'Ultra Rare').length, 3);
  assert.equal(additions.filter(card => card.rarity === 'Starter').length, 24);
  assert.equal(additions.filter(card => card.gtHiTech).length, 24);
});

test('the original release and all 156 published regular and foil exports match their manifests', () => {
  const manifest = readJSON('manifest.json');
  for (const [name, expected] of Object.entries(manifest.files)) {
    const bytes = readFileSync(source + name);
    assert.equal(bytes.length, expected.bytes, name);
    assert.equal(sha256(bytes), expected.sha256, name);
  }
  let count = 0;
  for (const card of additions) {
    for (const [kind, regular, foil, size] of [
      ['image', 'image', 'foilImage', [1060, 1484]],
      ['download', 'downloadImage', 'foilDownloadImage', [2120, 2968]]
    ]) {
      const record = checksums[card.number][kind];
      for (const [field, expected] of [[regular, record], [foil, record.foil]]) {
        if (!expected) {
          assert.equal(card[field], undefined);
          continue;
        }
        const [path, version] = card[field].split('?v=');
        const bytes = readFileSync('public' + path);
        assert.equal(bytes.length, expected.bytes, path);
        assert.equal(sha256(bytes), expected.sha256, path);
        assert.equal(version, expected.sha256.slice(0, 12));
        assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
        const bits = bytes.readUInt32LE(21);
        assert.deepEqual([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1], size);
        count++;
      }
    }
    assert.equal(finishDownload(card, 'regular').href, card.downloadImage);
    assert.equal(finishDownload(card, 'foil').href, card.foilDownloadImage || card.downloadImage);
  }
  assert.equal(count, 156);
});

test('each GT Hi-Tech resolves only its reviewed Backers and inherits precisely its blank fields', () => {
  let combinations = 0;
  for (const row of backerAudit.individual_cards) {
    const card = byNumber.get(row.number);
    const choices = gtBackers.choices({personalities: [card], tokui: ''});
    assert.deepEqual(choices.map(backer => backer.id).sort(), [...row.legal_backers].sort());
    for (const backer of choices) {
      const resolved = gtBackers.resolve(card, backer);
      assert.deepEqual(resolved.stages, [...backer.gtBacker.stages, ...card.gtHiTech.stages.slice(6)]);
      assert.equal(resolved.stages.at(-1), 0);
      assert.equal(resolved.pur, card.level === 2 ? backer.gtBacker.pur : card.pur);
      assert.equal(resolved.power.rules, card.rules);
      assert.match(renderGTComposite(resolved, 'data:image/webp;base64,AAAA'), /<path /);
      combinations++;
    }
  }
  assert.equal(combinations, 69);
});

test('the GT viewer uses the exact brushed material supplied for all 27 foil cards', () => {
  const material = readJSON('native/foil/material.json');
  for (const part of material.sources) {
    const published = part.source_path ?? 'public/' + part.file;
    assert.equal(sha256(readFileSync(published)), part.sha256, published);
    assert.equal(sha256(readFileSync(source + 'native/foil/' + part.file)), part.sha256, part.file);
  }
  const mask = material.sources.find(part => part.file.endsWith('.svg')).source_path.slice('public'.length);
  const gtCards = catalog.filter(card => card.set === 'Baby Saga' && Number(card.number) >= 251);
  for (const card of gtCards) {
    const surface = finishForImage(card.image);
    assert.equal(usesBrushedFoil(surface), Boolean(card.foilImage), card.id);
    if (surface) assert.equal(ultraRareMask(surface), mask, card.id);
    if (card.gtHiTech) {
      assert.ok(isHiTech(surface));
      assert.equal(isUltraRare(surface), false);
      const audit = backerAudit.individual_cards.find(row => row.number === card.number);
      const composite = gtBackers.imageURL(card, audit.selected_backer);
      assert.ok(usesBrushedFoil(finishForImage(composite)));
    }
  }
  assert.equal(gtCards.filter(card => usesBrushedFoil(finishForImage(card.image))).length, 27);
});

test('all 16 three-level stacks use current regular charts and preserve selected Backers through deck codes and Arena', async () => {
  for (let first = 254; first <= 299; first += 3) {
    const deck = createDeck();
    const stack = [0, 1, 2].map(offset => byNumber.get(String(first + offset)));
    for (const card of stack) addCard(deck, card);
    addCard(deck, byNumber.get('251'));
    if (stack[0].gtHiTech) {
      const {selected_backer} = backerAudit.individual_cards.find(row => row.number === stack[0].number);
      selectBacker(deck, gtBackers.current(selected_backer), gtBackers);
      assert.equal(gtBackers.current(stack[1]).pur, null);
    }
    const saved = await decodeDeck(await encodeDeck(deck), catalog);
    assert.deepEqual(saved.personalities, deck.personalities);
    assert.deepEqual(saved.backer, deck.backer);
    const arena = parseDeck(exportDeck(saved), {backers: gtBackers});
    for (const [i, card] of stack.entries()) {
      const expected = card.gtHiTech ? gtBackers.resolve(card, saved.backer) : currentCatalog.find(c => c.id === card.id);
      assert.equal(arena.personalities[i].id, card.id);
      assert.equal(arena.personalities[i].pur, expected.pur);
      assert.deepEqual(powerChart(arena.personalities[i]), expected.powerLevels);
      assert.equal(arena.personalities[i].maxStages, 16);
    }
  }
});
