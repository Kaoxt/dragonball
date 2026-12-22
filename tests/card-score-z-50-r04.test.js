import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeSolid} from './helpers/pre-solid-starbursts.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughZ50R04} from './helpers/pre-score-unreleased-7-r02.js';
import {cardPath, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {promoDirectory} from '../public/cards/promo-collections.js';
import {finishForImage} from '../public/card-surface.js';
import {attackPower, cardPlayPlan} from '../public/card-play.js';
import {powerChart} from '../public/personality-power.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import {personalityStackError} from '../public/cards/personality-identity.js';
const catalog = throughZ50R04('public/cards/catalog.js');
const codeCardIds = throughZ50R04('public/decks/code-card-ids.js');
import {addCard, createDeck} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {previousArray} from './helpers/pre-score-z-50-r04.js';

const root = 'tools/card-corrections/v3-score-z-50-r04/';
const read = path => JSON.parse(readFileSync(root + path));
const release = read('release.json');
const additions = read(release.catalogAdditions);
const ids = read(release.codeAdditions);
const directory = promoDirectory(catalog);
const sha = data => createHash('sha256').update(data).digest('hex');
const byNumber = number => additions.find(c => c.number === number);

test('R04 adds 50 distinct promos and preserves previous links and deck IDs', () => {
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.deepEqual(additions.map(c => c.id), ids);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.equal(ids.length, 50);
  assert.equal(new Set(additions.map(cardPath)).size, 50);
  for (const c of catalog.slice(-50)) {
    assert.equal(directory.route(cardPath(c)).card, c);
    assert.ok(directory.includes(c, PROMOTIONAL_SET));
    assert.equal(c.status, 'Ready');
    assert.equal(c.game, 'Dragon Ball Z');
    assert.equal(c.templateVersion, 3);
    if (c.rarity !== 'Hi-Tech' && c.type !== 'Sensei') assert.ok(cardPlayPlan(c), c.id);
    if (c.attackPanel) {
      const attack = attackPower(c, c.level ? 'mp' : c.type === 'Drill' ? 'drills' : 'hand');
      assert.ok(attack?.damage, c.id);
      assert.equal(attack.type, /physical attack/i.test(c.rules.split('DAMAGE:')[0]) ? 'physical' : 'energy');
    }
    if (c.level) {
      assert.equal(c.powerStages.length, c.number === 'R10' ? 12 : 11);
      assert.deepEqual(powerChart(c), [...c.powerStages].reverse());
      assert.equal(powerChart(c)[0], 0);
      const character = portraitCharacter(c);
      assert.equal(character, c.personalityName.toLowerCase(), c.id);
      assert.ok(!!portraitUrl(character), c.id);
    }
  }
  assert.equal(directory.route('/cards/kraft/k1').card.name, "Gohan's Kamehameha");
  assert.equal(directory.route('/cards/miscellaneous-z-promos/k1').card.name, 'King Cold, the Mighty');
  assert.equal(byNumber('K1').name, 'King Kai');
  assert.equal(byNumber('R1').powerStages[4], 220000);
  assert.equal(byNumber('R2').pur, 3);
  assert.match(byNumber('R7').rules, /rest of Combat/i);
  assert.match(byNumber('CP7').rules, /top 6 cards/);
  assert.match(byNumber('CP11').rules, /additional card/);
  assert.match(byNumber('CP28').rules, /Event, Physical Combat or Energy Combat/);
  assert.equal(additions.filter(c => c.rarity === 'Hi-Tech').length, 10);
  assert.equal(additions.filter(c => c.level).length, 48);
  assert.deepEqual(additions.filter(c => c.formatRestriction === 'Tuff Enuff only').map(c => c.number), ['CP16','CP17','CP18']);
  for (const [set,count] of Object.entries({'Judge Promos':8, 'Androids Redemption':15, 'Capsule Corp Power Pack 1':15, 'Capsule Corp Power Pack 2':28})) {
    assert.equal(catalog.filter(card => card.set === set).length, count);
  }
  assert.equal(personalityStackError(['K1','CP2','K3'].map(byNumber).concat(catalog.find(c => c.number === 'CP31'))), '');
  assert.ok(personalityStackError(['CP1','CP5'].map(byNumber)));
});

test('all 50 V3 masters use the supplied artwork and both lossless image sizes', () => {
  const source = release.sourceRoot + '/';
  const prints = JSON.parse(readFileSync(source + 'cards.json'));
  const supplied = JSON.parse(readFileSync(source + 'input/records.json'));
  const assets = read(release.assetManifest);
  assert.equal(prints.length, 50);
  assert.deepEqual(supplied.filter(c => c.eyeCorrection).map(c => c.id),
    ['R4','R15','R16','R17','R18','CP13','CP15','CP19','CP22','CP28']);
  for (const face of read('arena-portraits.json')) {
    const card = additions.find(c => c.id === face.fromCard);
    assert.equal('public' + portraitUrl(portraitCharacter(card)), face.path);
    assert.equal(sha(readFileSync(face.path)), face.sha256);
    assert.equal(sha(readFileSync(source + face.source)), face.sourceSHA256);
  }
  assert.equal(assets.length, 100);
  assert.equal(new Set(assets.map(a => a.path)).size, 100);
  for (const [i, c] of additions.entries()) {
    const p = prints[i], proof = read('audit/' + p.code + '.json');
    assert.equal(p.id, c.id);
    assert.equal(p.source_url, c.sourceScan);
    const {window:[x,y,w,h],art:[ax,ay,aw,ah],source:[sw,sh]} = proof.placement;
    assert.ok(ax >= x-.001 && ay >= y-.001 && ax+aw <= x+w+.001 && ay+ah <= y+h+.001);
    assert.ok(Math.abs(aw/ah - sw/sh) < 1e-6);
    assert.equal(p.hi_tech, !!supplied[i].paintedBackground);
    if (p.hi_tech) assert.equal(c.foilProfile, 'brushed-v3');
    assert.deepEqual(p.eye_correction, supplied[i].eyeCorrection ?? null);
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
  for (const card of additions) {
    const deck = createDeck();
    addCard(deck, card, 'auto');
    if (card.rarity === 'Hi-Tech') assert.throws(() => addCard(createDeck(),card,'cards'), /Hi-Tech/);
    const result = await decodeDeck(await encodeDeck(deck),catalog);
    const restored = card.level ? result.personalities[card.level - 1] : result.cards[0];
    assert.equal(restored.id, card.id);
  }
});
