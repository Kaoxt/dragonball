import {beforeStarburst} from './helpers/pre-gt-inline-starburst.js';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughFirstBatch} from './helpers/pre-lost-episodes-051-100.js';
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {createDeck, addCard} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {attackPower} from '../public/card-play.js';
import {powerChart} from '../public/personality-power.js';
import {previousArray} from './helpers/pre-lost-episodes-001-050.js';

const catalog = throughFirstBatch('public/cards/catalog.js');
const codeCardIds = throughFirstBatch('public/decks/code-card-ids.js');
const root = 'tools/card-corrections/v3-lost-episodes-001-050';
const load = path => JSON.parse(readFileSync(path));
const release = load(root + '/release.json');
const additions = load(root + '/' + release.catalogAdditions);
const sources = load(release.editableRoot + '/cards.json');
const reviews = load(root + '/' + release.review).cards;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const batch = catalog.filter(card => card.set === 'Lost Episodes Saga');

test('Lost Episodes 1–50 append the supplied cards and permanent deck IDs without changing earlier entries', async () => {
  assert.deepEqual(batch, additions);
  assert.deepEqual(batch.map(c => c.number), Array.from({length:50}, (_, i) => String(i + 1)));
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...batch]);
  const ids = batch.map(c => c.id);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  for (const values of [codeCardIds, catalog.map(c => c.id)]) assert.equal(new Set(values).size, values.length);
  const set = browserSets(catalog).find(s => s.name === release.set);
  assert.deepEqual([set.series, set.count, set.directoryReady, set.path], ['Dragon Ball GT',50,true,'/cards/lost-episodes-saga/']);
  const deck = createDeck();
  for (const card of batch) {
    assert.equal(catalogRoute(cardPath(card), catalog).card, card);
    assert.equal(finishDownload(card, 'regular').href, card.downloadImage);
    assert.deepEqual([card.status, card.rarity, card.templateVersion], ['Ready','Common',3]);
    addCard(deck,card,'cards');
  }
  assert.deepEqual((await decodeDeck(await encodeDeck(deck),catalog)).cards, deck.cards);
});

test('every Lost Episodes master, illustration, print review and both lossless exports match the release', () => {
  const files = load(root + '/' + release.assetManifest);
  const byPath = new Map(files.map(f => ['/' + f.destination,f]));
  assert.equal(files.length,100);
  assert.equal(byPath.size,100);
  assert.equal(sources.length,50);
  assert.equal(reviews.length,50);
  for (const [i,card] of batch.entries()) {
    const source = sources[i], review = reviews[i], printed = review.printed_game_data;
    const audit = load(root + '/' + review.finished_exports.geometric_and_pixel_checks);
    for (const record of [source, review, audit]) assert.equal(record.id, card.id);
    assert.equal(card.name,printed.name);
    assert.equal(card.rules,printed.modern_rules);
    assert.equal(card.printedCost,printed.printed_cost);
    assert.equal(card.endurance,printed.endurance);
    assert.ok(audit.v3.native_outlined_text && audit.v3.fixed_category_svg_matches && audit.v3.visible_ink_anchors_verified);
    assert.equal(digest(readFileSync(release.editableRoot + '/' + source.svg)),audit.svg_sha256);
    assert.equal(digest(readFileSync(release.editableRoot + '/' + source.artwork_path)),audit.art_sha256);
    for (const [field,key,scale,hash] of [['image','image',1,'display_hash'],['downloadImage','download',2,'download_hash']]) {
      const [path,version] = card[field].split('?v=');
      const file = byPath.get(path), proof = audit.exports[key];
      assert.equal(file.source, source[key]);
      assert.equal(file.sha256, review.finished_exports[hash]);
      assert.equal(file.sha256, proof.sha256);
      assert.ok(proof.native_png_pixel_match);
      assert.equal(version, file.sha256.slice(0,12));
      const bytes = beforeStarburst('public' + path);
      assert.equal(bytes.length, proof.bytes);
      assert.equal(digest(bytes),file.sha256);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1, ((packed >>> 14) & 16383)+1], [1060*scale,1484*scale]);
    }
  }
});

test('Lost Episodes preserves three Arena power charts and all six Named or Styled GT Backers', () => {
  const system = createBackerSystem(catalog);
  const personalities = batch.filter(c => c.type === 'Main Personality');
  assert.deepEqual(personalities.map(c => +c.number), [16,26,27]);
  for (const card of personalities) {
    const printed = reviews[+card.number-1].printed_game_data;
    assert.deepEqual([card.alignment, card.level, card.pur], ['Villain',1,printed.pur]);
    assert.deepEqual(card.powerStages, printed.stages);
    assert.deepEqual(powerChart({id:card.id}), [...printed.stages].reverse());
  }
  const backers = batch.filter(c => c.gtBacker);
  assert.deepEqual(backers.map(c => +c.number), [10,24,34,35,38,46]);
  for (const card of backers) {
    const b = card.gtBacker, printed = sources[+card.number-1].backer;
    assert.deepEqual([b.characters,b.style,b.pur,b.stages,b.power.rules],
      [printed.characters,printed.style_restriction,printed.pur,printed.stages,printed.power]);
    assert.deepEqual(b.native, load(release.editableRoot + '/native/backers/' + card.id + '.json'));
    assert.equal(b.native.pur.text, String(b.pur));
    assert.equal(b.native.power.text, b.power.rules);
    assert.deepEqual(b.native.stages.map(s => s.text), b.stages.map(n => n.toLocaleString('en-US')));
    const matches = catalog.filter(c => c.gtHiTech && (!b.characters.length || b.characters.includes(c.gtHiTech.character)));
    assert.ok(matches.length);
    for (const hi of matches) {
      const resolved = system.resolve(hi,card,b.style || 'Blue');
      for (const download of [false,true]) {
        const svg = renderGTComposite(resolved,'data:image/webp;base64,AAAA',download);
        assert.ok(svg.includes(download ? 'width="2120" height="2968"' : 'width="1060" height="1484"'));
      }
      for (const slot of hi.gtHiTech.inherit.stages) assert.equal(resolved.stages[slot],b.stages[slot]);
      if (hi.gtHiTech.inherit.power) assert.equal(resolved.power.rules,b.power.rules);
      if (hi.gtHiTech.inherit.pur) assert.equal(resolved.pur,b.pur);
    }
    const other = catalog.find(c => c.gtHiTech?.character === 'Vegeta');
    assert.equal(system.eligible(other,card,'Black'),false);
  }
});

test('the #10 overlay reflows only inherited text and preserves the supplied game data and all other components', () => {
  const original = JSON.parse(gunzipSync(readFileSync(root + '/supplied/site/catalog-additions.json.gz')));
  const reflow = load(root + '/backer-010-reflow.json');
  const old = original[9].gtBacker;
  const current = batch[9].gtBacker;
  assert.equal(old.revision,reflow.originalRevision);
  assert.equal(current.revision,reflow.revision);
  assert.equal(old.native.power.text,current.native.power.text);
  assert.deepEqual(current.native.power.bounds,reflow.bounds);
  assert.ok(reflow.bounds[2] <= 903 && reflow.bounds[3] <= 279);
  old.native.power = current.native.power;
  old.revision = current.revision;
  assert.deepEqual(batch,original);
});

test('Lost Episodes keeps energy and physical attack types independent of printed damage units', () => {
  const attacks = batch.filter(card => card.attackPanel);
  assert.equal(attacks.length,18);
  for (const card of attacks) {
    const {life_cards:life,stages} = card.attackPanel;
    const action = attackPower(card,card.level ? 'mp' : 'hand');
    const damage = life ? life + ' life cards' : stages.base === 'AT' ? 'AT +' + stages.modifier + ' stages' : stages.value + ' stages';
    assert.equal(action.damage, damage, card.id);
    assert.equal(action.type, /Energy attack/.test(card.rules) ? 'energy' : 'physical',card.id);
  }
});
