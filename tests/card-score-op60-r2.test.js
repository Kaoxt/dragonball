import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeSolid} from './helpers/pre-solid-starbursts.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughOP60} from './helpers/pre-score-z-78.js';
import {cardPath, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {promoDirectory, GT_PROMOTIONAL_SET} from '../public/cards/promo-collections.js';
import {finishForImage} from '../public/card-surface.js';
import {attackPower, cardPlayPlan} from '../public/card-play.js';
import {powerChart} from '../public/personality-power.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {renderGTComposite} from '../src/gt-composite.js';
const catalog = throughOP60('public/cards/catalog.js');
const codeCardIds = throughOP60('public/decks/code-card-ids.js');
import {addCard, createDeck, selectBacker} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {previousArray} from './helpers/pre-score-op60-r2.js';

const root = 'tools/card-corrections/v3-score-op60-r2/';
const read = path => JSON.parse(readFileSync(root + path));
const release = read('release.json');
const additions = read(release.catalogAdditions);
const ids = read(release.codeAdditions);
const card = n => catalog.find(c => c.id === additions.find(a => a.number === n).id);
const directory = promoDirectory(catalog);
const sha = data => createHash('sha256').update(data).digest('hex');

test('the R2 promos append 47 GT and 3 Z fronts without replacing cards or compact deck IDs', () => {
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.deepEqual(additions.map(c => c.id), ids);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.equal(ids.length, 50);
  assert.equal(additions.filter(c => c.game === 'Dragon Ball GT').length, 47);
  assert.deepEqual(release.sets, {'Shadow Dragon Saga':25, 'GT Atari Promos':2, 'Baby Saga':2,
    'Lost Episodes Saga':18, 'Judge Promos':3});
  for (const c of catalog.slice(-50)) {
    assert.equal(directory.route(cardPath(c)).card, c);
    assert.ok(directory.includes(c, c.game === 'Dragon Ball Z' ? PROMOTIONAL_SET : GT_PROMOTIONAL_SET));
    assert.equal(c.status, 'Ready');
    assert.equal(c.templateVersion, 3);
    if (!c.gtHiTech) assert.ok(cardPlayPlan(c));
    if (c.attackPanel) {
      const attack = attackPower(c, c.level ? 'mp' : 'hand');
      assert.ok(attack?.damage, c.id);
      assert.equal(attack.type, c.rules.includes('Physical attack') ? 'physical' : 'energy');
    }
    if (c.level) {
      assert.equal(c.powerStages.length, 17);
      assert.equal(c.powerStages.at(-1), 0);
      assert.deepEqual(powerChart(c), c.gtHiTech ? null : [...c.powerStages].reverse());
    }
  }
  for (const n of ['j1','j3']) {
    assert.equal(directory.route('/cards/judge-promos/' + n).card.game, 'Dragon Ball Z');
    assert.equal(directory.route('/cards/gt-judge-promos/' + n).card.game, 'Dragon Ball GT');
  }
  assert.equal(card('OP60').name, "Feeding the Youngins'");
  assert.equal(card('OP42').starburst, undefined);
  assert.equal(card('OP62').starburst, true);
  assert.equal(read('audit/OP62.json').rules[0].leading_inline_symbol, 'starburst');
  assert.match(card('VI18').rules, /Ascend/);
  assert.equal(card('T4').banishAfterUse, true);
  assert.doesNotMatch(card('T4').rules,/Remain/);
  assert.deepEqual(card('OP51').attackPanel,{life_cards:15, stages:{base:'AT',modifier:0}});
});

test('all 50 V3 masters use their R2 artwork and both lossless image sizes', () => {
  const source = release.sourceRoot + '/';
  const prints = JSON.parse(readFileSync(source + 'cards.json'));
  const supplied = JSON.parse(readFileSync(source + 'source.json'));
  const assets = read(release.assetManifest);
  assert.equal(prints.length, 50);
  assert.equal(assets.length, 100);
  assert.equal(new Set(assets.map(a => a.path)).size, 100);
  for (const [i, c] of additions.entries()) {
    const p = prints[i], proof = read('audit/' + c.number + '.json');
    assert.equal(p.id, c.id);
    assert.equal(supplied[i].number, c.sourceNumber);
    assert.equal(supplied[i].artwork_sha256, proof.art_sha256);
    assert.equal(sha(readFileSync(source + p.artwork_path)), proof.art_sha256);
    assert.equal(sha(readFileSync(source + p.svg)), proof.svg_sha256);
    assert.equal(sha(readFileSync(source + p.source_printing)), p.source_sha256);
    assert.equal(proof.rules.map(line=>line.text).join(' '), c.rules);
    assert.ok(proof.v3.visible_ink_anchors_verified);
    if (proof.icon) assert.ok(Math.abs(proof.icon.center_error) <= .01);
    for (const [field, key, scale] of [['image','image',1], ['downloadImage','download',2]]) {
      const asset = assets.find(a=>a.id === c.id && a.field === field);
      const bytes = beforeSolid(asset.path);
      assert.equal(bytes.toString('ascii',8,16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1], [1060*scale,1484*scale]);
      assert.equal(sha(bytes),asset.sha256);
      assert.equal(asset.sha256,proof.exports[key].sha256);
      assert.ok(proof.exports[key].native_png_pixel_match);
      assert.equal('public' + c[field], asset.path+'?v='+asset.sha256.slice(0,12));
      if (c.foilProfile) assert.equal(finishForImage(c[field])?.id, c.id);
    }
  }
});

test('new deck codes preserve Sensei placement, copy limits and only the A2 backer fields', async () => {
  const deck = createDeck();
  for (const c of additions) {
    if (c.gtHiTech) continue;
    const zone = c.senseiDeckOnly ? 'auto' : 'cards';
    addCard(deck, c, zone);
    if (c.limitPerDeck) assert.throws(()=>addCard(deck,c,zone),/limited to one per deck/);
  }
  assert.throws(()=>addCard(createDeck(),card('T4'),'cards'),/Sensei Deck/);
  assert.deepEqual(deck.senseiDeck.map(c=>c.id), [card('T4').id]);
  const decoded = await decodeDeck(await encodeDeck(deck),catalog);
  assert.deepEqual(decoded.cards,deck.cards);
  assert.deepEqual(decoded.senseiDeck,deck.senseiDeck);
  const front = card('A2');
  assert.throws(()=>addCard(createDeck(),front,'cards'),/Hi-Tech/);
  const stack = createDeck();
  addCard(stack,front);
  const backer = catalog.find(c => c.id === 'baby-046-goku-s-chin-break');
  selectBacker(stack,backer);
  const result = gtBackers.resolve(front,backer);
  assert.deepEqual(result.stages,[...backer.gtBacker.stages,5400000,5300000,5200000,5100000,
    5000000,4900000,4800000,4700000,4600000,4500000,0]);
  assert.equal(result.pur,backer.gtBacker.pur);
  assert.equal(result.power.rules,front.rules);
  assert.match(renderGTComposite(result,'data:image/webp;base64,AAAA'),/<svg/);
  const imported = await decodeDeck(await encodeDeck(stack),catalog);
  assert.equal(imported.backer.id, backer.id);
  assert.equal(imported.personalities[0].id, front.id);
});
