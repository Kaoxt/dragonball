import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {beforeSolid, previousCatalog} from './helpers/pre-solid-starbursts.js';
import {catalog as liveCatalog} from '../public/cards/catalog.js';
const catalog = previousCatalog();
import {cardPath, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {GT_PROMOTIONAL_SET, promoDirectory} from '../public/cards/promo-collections.js';
import {attackPower, cardPlayPlan} from '../public/card-play.js';
import {codeCardIds} from '../public/decks/code-card-ids.js';
import {addCard, createDeck} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {previousArray} from './helpers/pre-score-unreleased-7-r02.js';

const root = 'tools/card-corrections/v3-score-unreleased-7-r02/';
const read = path => JSON.parse(readFileSync(root + path));
const release = read('release.json');
const additions = read(release.catalogAdditions);
const ids = read(release.codeAdditions);
const directory = promoDirectory(catalog);
const sha = data => createHash('sha256').update(data).digest('hex');

test('R02 appends two FUNimation promos and five Lost Episodes promos without moving any deck codes', () => {
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  assert.deepEqual(additions.map(c => c.id), ids);
  assert.deepEqual(additions.map(c => c.number), ['F5','F6','L0-6','L0-7','L0-8','L0-9','L0-10']);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  for (const c of catalog.slice(-7)) {
    const gt = c.number.startsWith('L0-');
    assert.equal(c.set, gt ? 'Lost Episodes Saga' : 'FUNimation Video Promos');
    assert.equal(c.promoCategory, gt ? 'Lost Episodes League Redemption' : 'FUNimation Video Promos');
    assert.equal(directory.route(cardPath(c)).card, c);
    assert.equal(directory.includes(c, GT_PROMOTIONAL_SET), gt);
    assert.equal(directory.includes(c, PROMOTIONAL_SET), !gt);
    assert.equal(c.originalReleaseStatus, 'Unreleased');
    assert.equal(c.status, 'Ready');
  }
});

test('R02 preserves the rules, masters and both lossless exports with edits confined to three illustrations', () => {
  const source = release.sourceRoot + '/';
  const prints = JSON.parse(readFileSync(source + 'cards.json'));
  const verification = read('pixel-verification.json');
  const assets = read(release.assetManifest);
  assert.equal(assets.length, 14);
  assert.equal(new Set(assets.map(a => a.path)).size, 14);
  for (const [i,c] of additions.entries()) {
    const p = prints[i], check = verification[i];
    const audit = JSON.parse(readFileSync(source + 'audit/' + c.number + '.json'));
    assert.equal(p.id, c.id);
    assert.equal(p.sourceScan, c.sourceScan);
    assert.equal(sha(readFileSync(root + 'scans/' + c.number + '.jpg')), p.sourceReferenceSHA256);
    assert.equal(sha(readFileSync(source + p.artwork)), audit.art_sha256);
    assert.equal(sha(readFileSync(source + p.svg)), audit.svg_sha256);
    assert.equal(check.id, c.id);
    assert.ok(check.identicalMaster && audit.v3.visible_ink_anchors_verified);
    assert.equal(c.type, p.category);
    assert.equal(c.rules, p.modern_rules);
    assert.equal(audit.rules.map(line => line.text).join(' '), c.rules);
    for (const [field,key,scale] of [['image','image',1], ['downloadImage','download',2]]) {
      const asset = assets.find(a => a.id === c.id && a.field === field);
      // The supplied R02 hashes belong to the same release as the pinned catalog.
      const data = beforeSolid(asset.path);
      const served = readFileSync(asset.path);
      const current = liveCatalog.find(card => card.id === c.id);
      assert.equal('public' + current[field], asset.path + '?v=' + sha(served).slice(0,12));
      assert.equal(served.toString('ascii',8,16), 'WEBPVP8L');
      assert.equal(served.readUInt32LE(21) & 0x0fffffff, data.readUInt32LE(21) & 0x0fffffff);
      assert.equal(data.toString('ascii',8,16), 'WEBPVP8L');
      const packed = data.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1, ((packed >>> 14)&16383)+1], [1060*scale,1484*scale]);
      assert.equal(sha(data), asset.sha256);
      assert.equal(asset.sha256, audit.exports[key].sha256);
      assert.equal('public' + c[field], asset.path + '?v=' + asset.sha256.slice(0,12));
      const pixels = check.exports[key];
      assert.equal(pixels.decodedRgbSha256, audit.exports[key].decoded_rgb_sha256);
      assert.equal(pixels.changedOutsideArt, 0);
      assert.equal(pixels.changedPixels > 0, ['F5','F6','L0-9'].includes(c.number));
    }
  }
});

test('all seven promos round trip in a deck and keep printed costs, damage and destinations', async () => {
  const deck = createDeck();
  for (const card of additions) addCard(deck, card, 'auto');
  const result = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(result.cards.map(c => c.id).sort(), ids.slice().sort());
  assert.deepEqual(additions.map(c => cardPlayPlan(c).to), ['drills','drills','discard','discard','discard','removed','discard']);
  assert.deepEqual(additions.map(c => c.endurance), [null,null,1,2,1,1,0]);
  assert.deepEqual(additions.map(c => c.printedCost), [null,null,6,null,4,0,0]);
  const attacks = additions.map(c => attackPower(c,'hand')).filter(Boolean);
  assert.deepEqual(attacks.map(a => a.type), ['energy','energy','physical','physical']);
  assert.deepEqual(attacks.map(a => a.damage.split('.')[0]), ['20 life cards','13 life cards','0 stages','AT +4 stages']);
});
