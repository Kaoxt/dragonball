import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeSolid} from './helpers/pre-solid-starbursts.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughZ78} from './helpers/pre-score-z-50-r04.js';
import {cardPath, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {promoDirectory} from '../public/cards/promo-collections.js';
import {finishForImage} from '../public/card-surface.js';
import {attackPower, cardPlayPlan} from '../public/card-play.js';
import {powerChart} from '../public/personality-power.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import {startsInSenseiDeck} from '../public/decks/eligibility.js';
const catalog = throughZ78('public/cards/catalog.js');
const codeCardIds = throughZ78('public/decks/code-card-ids.js');
import {addCard, createDeck} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {previousArray} from './helpers/pre-score-z-78.js';

const root = 'tools/card-corrections/v3-score-z-78/';
const read = path => JSON.parse(readFileSync(root + path));
const release = read('release.json');
const additions = read(release.catalogAdditions);
const ids = read(release.codeAdditions);
const directory = promoDirectory(catalog);
const sha = data => createHash('sha256').update(data).digest('hex');
const byNumber = number => additions.find(c => c.number === number);

test('Z batches A and B append all 78 distinct promos and preserve previous links and deck IDs', () => {
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.deepEqual(additions.map(c => c.id), ids);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.equal(ids.length, 78);
  assert.equal(new Set(additions.map(cardPath)).size, 78);
  for (const c of catalog.slice(-78)) {
    assert.equal(directory.route(cardPath(c)).card, c);
    assert.ok(directory.includes(c, PROMOTIONAL_SET));
    assert.equal(c.status, 'Ready');
    assert.equal(c.game, 'Dragon Ball Z');
    assert.equal(c.templateVersion, 3);
    if (c.rarity !== 'Hi-Tech' && c.type !== 'Sensei') assert.ok(cardPlayPlan(c), c.id);
    if (c.attackPanel) {
      const attack = attackPower(c, c.level ? 'mp' : c.type === 'Drill' ? 'drills' : 'hand');
      assert.ok(attack?.damage, c.id);
      assert.equal(attack.type, /physical attack/i.test(c.rules) ? 'physical' : 'energy');
    }
    if (c.level) {
      assert.equal(c.powerStages.length, c.number === 'SJ1' ? 13 : 11);
      assert.deepEqual(powerChart(c), [...c.powerStages].reverse());
      assert.equal(powerChart(c)[0], 0);
      const character = portraitCharacter(c);
      assert.equal(character, c.personalityName.toLowerCase(), c.id);
      assert.ok(!!portraitUrl(character), c.id);
    }
  }
  assert.equal(directory.route('/cards/kraft/k1').card.name, "Gohan's Kamehameha");
  assert.equal(directory.route('/cards/miscellaneous-z-promos/k1').card.name, 'King Cold, the Mighty');
  assert.equal(byNumber('TR1').name, "Krillin's Overhead Smack");
  assert.equal(byNumber('GKI1').sourceNumber, 'GKI-1');
  assert.match(byNumber('GKI1').rules, /Power Up Step/);
  assert.match(byNumber('CCPP3').rules, /up to .5.*Banish after use/);
  assert.doesNotMatch(byNumber('CCPP7').rules, /shuffle/i);
  assert.equal(byNumber('SZ6').endurance, 1000000);
  assert.equal(byNumber('K3').senseiDeckSize, 11);
  assert.equal(additions.filter(c => c.rarity === 'Hi-Tech').length, 6);
  assert.deepEqual(additions.filter(c => c.formatRestriction === 'Tuff Enuff only').map(c => c.number), ['CCPP3','CCPP11']);
});

test('all 78 V3 masters use the supplied artwork and both lossless image sizes', () => {
  const source = release.sourceRoot + '/';
  const prints = JSON.parse(readFileSync(source + 'cards.json'));
  const supplied = JSON.parse(readFileSync(source + 'input/records.json'));
  const assets = read(release.assetManifest);
  assert.equal(prints.length, 78);
  assert.equal(assets.length, 156);
  assert.equal(new Set(assets.map(a => a.path)).size, 156);
  for (const [i, c] of additions.entries()) {
    const p = prints[i], proof = read('audit/' + p.code + '.json');
    assert.equal(p.id, c.id);
    assert.equal(p.source_url, c.sourceScan);
    if (c.number === 'SJ1') assert.deepEqual(proof.placement.source, [1680,2112]);
    if (c.type === 'Sensei') assert.ok(proof.rules.every(line => line.width <= 548));
    if (p.hi_tech) {
      for (const layer of ['background','character']) {
        assert.equal(sha(readFileSync(source + 'input/' + p.layers[layer])), p.layers[layer+'Hash']);
      }
    }
    assert.equal(supplied[i].id, c.sourceNumber);
    assert.equal(supplied[i].artHash, proof.art_sha256);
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
      assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1], [c.width*scale,c.height*scale]);
      assert.equal(sha(bytes),asset.sha256);
      assert.equal(asset.sha256,proof.exports[key].sha256);
      assert.ok(proof.exports[key].native_png_pixel_match);
      assert.equal('public' + c[field], asset.path+'?v='+asset.sha256.slice(0,12));
      if (c.foilProfile) assert.equal(finishForImage(c[field])?.id, c.id);
    }
  }
});

test('new cards round trip in their intended zones and enforce printed restrictions', async () => {
  assert.deepEqual(additions.filter(startsInSenseiDeck).map(c => c.number), ['1','GKI1','CB1']);
  for (const card of additions) {
    const deck = createDeck();
    addCard(deck, card, 'auto');
    if (card.limitPerDeck) assert.throws(() => addCard(deck,card,'auto'), /limited to one per deck/);
    if (card.senseiDeckOnly) assert.throws(() => addCard(createDeck(),card,'cards'), /Sensei Deck/);
    if (card.rarity === 'Hi-Tech') assert.throws(() => addCard(createDeck(),card,'cards'), /Hi-Tech/);
    const result = await decodeDeck(await encodeDeck(deck),catalog);
    const restored = card.level ? result.personalities[card.level - 1] : card.type === 'Sensei' ? result.sensei
      : card.senseiDeckOnly ? result.senseiDeck[0] : result.cards[0];
    assert.equal(restored.id, card.id);
  }
});
