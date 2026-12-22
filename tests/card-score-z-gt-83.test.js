import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeSolid} from './helpers/pre-solid-starbursts.js';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughScoreGT} from './helpers/pre-score-op60-r2.js';
import {cardPath, promoCategory, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {promoDirectory, GT_PROMOTIONAL_SET} from '../public/cards/promo-collections.js';
import {finishForImage} from '../public/card-surface.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {cardPlayPlan} from '../public/card-play.js';
import {powerChart} from '../public/personality-power.js';
import {personalityCharacter} from '../public/cards/personality-identity.js';
const catalog = throughScoreGT('public/cards/catalog.js');
const codeCardIds = throughScoreGT('public/decks/code-card-ids.js');
import {addCard, createDeck} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {previousArray} from './helpers/pre-score-z-gt-83.js';

const base = 'tools/card-corrections/v3-score-z-gt-83/';
const load = path => JSON.parse(readFileSync(base + path));
const release = load('release.json');
const supplied = load(release.catalogAdditions);
const ids = load(release.codeAdditions);
const newCards = catalog.filter(c => ids.includes(c.id));
const sha = data => createHash('sha256').update(data).digest('hex');
const byId = new Map(catalog.map(c => [c.id, c]));
const directory = promoDirectory(catalog);

test('Score additions preserve the entire existing catalog, the 40 League cards and all deck codes', () => {
  const previous = previousArray('public/cards/catalog.js');
  const oldIds = previousArray('public/decks/code-card-ids.js');
  assert.deepEqual(catalog.slice(0, previous.length), previous);
  assert.deepEqual(catalog.slice(previous.length), newCards);
  assert.deepEqual(codeCardIds, [...oldIds, ...ids]);
  assert.equal(byId.size, catalog.length);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(ids.length, 83);
  assert.deepEqual(newCards.map(c => c.id), ids);
  assert.deepEqual(supplied.map(c => c.id), ids);
  assert.equal(previous.filter(c => c.promoCategory === 'League Promos').length, 40);
  for (const src of supplied) {
    const card = byId.get(src.id);
    for (const [key, value] of Object.entries(src)) assert.deepEqual(card[key], value, src.id + ' ' + key);
    assert.equal(card.game, card.set === 'League Promos' ? 'Dragon Ball Z' : 'Dragon Ball GT');
    assert.equal(directory.route(cardPath(card)).card, card);
    assert.equal(card.status, 'Ready');
  }
  const saga = catalog.filter(c => c.set === 'Super 17 Saga');
  assert.equal(saga.length, 185);
  assert.equal(new Set(saga.map(c => c.number.toLowerCase())).size, 185);
  assert.equal(directory.sets.find(s => s.name === 'Super 17 Saga').directoryReady, true);
  for (const number of ['P1', 'P5', 'OP17', 'OP30']) {
    assert.ok(previous.some(c => c.set === 'Super 17 Saga' && c.number === number));
  }
  const previews = newCards.filter(c => /^Pre/.test(c.number));
  assert.deepEqual(previews.map(c => c.number), ['Pre1','Pre2','Pre3','Pre4','Pre5','Pre6']);
  assert.ok(previews.every(c => cardPath(c) === '/cards/super-17-saga/' + c.number.toLowerCase()));
  for (const [set, category, parent, count] of [
    ['League Promos', 'League Promos', PROMOTIONAL_SET, 54],
    ['GT League Promos', 'League Promos', GT_PROMOTIONAL_SET, 36],
    ['GT Judge Promos', 'Judge Promos', GT_PROMOTIONAL_SET, 2]
  ]) {
    const subset = catalog.filter(c => directory.includes(c, parent) && promoCategory(c) === category);
    assert.equal(subset.length, count);
    assert.ok(subset.every(c => c.set === set));
    assert.equal(directory.parentOf(set), parent);
  }
  assert.deepEqual(newCards.filter(c => c.set === 'GT Judge Promos').map(c => c.number), ['J1','J3']);
});

test('all 184 lossless images, nine foil pairs and the revised Pre5 symbol agree with the handoff', () => {
  const manifests = load(release.assetManifest);
  const sums = new Map(readFileSync(base + 'checksums.sha256','utf8').trim().split('\n').map(s => [s.slice(66),s.slice(0,64)]));
  assert.equal(sums.size, 280);
  for (const [name, hash] of sums) {
    const path = name.startsWith('public/') ? name : (name.startsWith('editable/') ? release.sourceRoot + '/' : base) + name;
    assert.equal(sha(beforeSolid(path)), hash, name);
  }
  assert.equal(manifests.length, 184);
  assert.equal(new Set(manifests.map(f => f.path)).size, 184);
  const urls = new Map(manifests.map(file => [file.id + '/' + file.field, file]));
  const clean = text => text.replace(/\s+/g, ' ').trim().replaceAll('’', "'").replaceAll('–','-');
  for (const c of newCards) {
    const audit = load('evidence/card-audits/' + c.id + '.json');
    assert.equal(audit.id, c.id);
    assert.equal(clean(audit.rules.map(r => r.text).join(' ')), clean(c.rules));
    const fields = ['image','downloadImage'];
    if (c.foilCapable) {
      fields.push('foilImage','foilDownloadImage');
      assert.equal(finishDownload(c, 'foil').href, c.foilDownloadImage);
      for (const field of fields) assert.equal(finishForImage(c[field], undefined, {includePrinted:true})?.id, c.id);
    }
    for (const field of fields) {
      const key = c.id + '/' + field;
      const asset = urls.get(key);
      assert.ok(asset, key);
      urls.delete(key);
      assert.equal(asset.sha256, sums.get(asset.path));
      assert.equal('public' + c[field], asset.path + '?v=' + asset.sha256.slice(0,12));
      const bytes = beforeSolid(asset.path);
      const packed = bytes.readUInt32LE(21);
      assert.equal(bytes.toString('ascii',8,16), 'WEBPVP8L');
      const scale = /download/i.test(field) ? 2 : 1;
      assert.deepEqual([(packed & 16383)+1, ((packed >>> 14) & 16383)+1], [1060*scale,1484*scale]);
    }
    if (c.number === 'Pre5') {
      assert.equal(c.starburst, true);
      assert.match(c.rules, /^Endurance 2\./);
      assert.equal(audit.rules[0].leading_inline_symbol, 'starburst');
      assert.equal(sha(readFileSync(release.sourceRoot + '/editable/Pre5/native/masters/' + c.id + '.svg')), audit.svg_sha256);
      for (const [name, folder] of [['image','display'],['download','downloads']]) {
        const proof = audit.exports[name];
        assert.equal(sha(readFileSync(release.sourceRoot + '/sources/pre5/' + folder + '/' + c.id + '.webp')), proof.before_sha256);
        assert.equal(proof.outside_mask_changed_pixels, 0);
        assert.ok(proof.native_png_pixel_match && proof.changed_pixels > 0);
      }
    }
  }
  assert.equal(urls.size, 0);
  assert.equal(newCards.filter(c => c.foilCapable).length, 9);
});

test('Score registration preserves printed restrictions, personality charts and deck-code identities', async () => {
  const deck = createDeck();
  for (const card of newCards) {
    assert.ok(cardPlayPlan(card), card.id);
    addCard(deck, card, 'cards');
    if (/^\(?Limit 1 per deck\./.test(card.rules)) {
      assert.equal(card.limitPerDeck, 1);
      assert.throws(() => addCard(deck, card, 'senseiDeck'), /one per deck/);
    }
    if (card.type === 'Main Personality') {
      assert.deepEqual(powerChart(card), card.powerLevels);
      assert.equal(personalityCharacter(card), card.personalityName.toLowerCase());
    }
  }
  assert.equal(newCards.filter(c => c.limitPerDeck === 1).length, 14);
  assert.equal(newCards.filter(c => c.characterRestriction).length, 6);
  assert.deepEqual(newCards.filter(c => c.bannedIn?.includes('Expanded Tournaments')).map(c => c.number), ['L2-5','OP31']);
  assert.deepEqual(newCards.filter(c => c.permittedFormats?.includes('Expanded')).map(c => c.number), ['OP32','OP33','OP34','OP35']);
  const decoded = await decodeDeck(await encodeDeck(deck), catalog);
  assert.deepEqual(decoded.cards.map(c => c.id), ids);
});
