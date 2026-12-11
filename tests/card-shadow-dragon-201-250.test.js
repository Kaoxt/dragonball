import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog, previousArray as beforeArtwork, beforeGtHiTechArtwork} from './helpers/pre-gt-hi-tech-artwork-61.js';
const codeCardIds = beforeArtwork('public/decks/code-card-ids.js');
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {gtBackers} from '../public/cards/gt-backers.js';
import {personalityCharacter} from '../public/cards/personality-identity.js';
import {powerChart} from '../public/personality-power.js';
import {createDeck, addCard, exportDeck} from '../public/decks/store.js';
import {assertTokuiRestrictions, assertDeckEligible} from '../public/decks/eligibility.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {catalog as previous, previousArray} from './helpers/pre-shadow-dragon-201-250.js';
import {verifyShadowDragonArt} from './helpers/verify-shadow-dragon-art.js';

const reviewRoot = 'tools/card-corrections/v3-shadow-dragon-201-250';
const editableRoot = 'tools/card-templates/v3/shadow-dragon-201-250/editable';
const read = path => JSON.parse(readFileSync(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const release = read(reviewRoot + '/release.json');
const additions = read(reviewRoot + '/site/catalog-additions.json');
const assets = read(reviewRoot + '/site/asset-files.json');
const sources = read(editableRoot + '/cards.json');
const batch = catalog.filter(c => c.set === release.set && Number(c.number) >= 201 && Number(c.number) <= 250);
const numbered = number => batch.find(c => Number(c.number) === number);

test('all 50 card pages are canonical and old catalog rows and deck IDs are preserved', () => {
  assert.deepEqual(batch.map(c => Number(c.number)), Array.from({length:50}, (_, i) => i+201));
  assert.deepEqual(catalog, [...previous, ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(c => c.id)]);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.equal(browserSets(catalog).find(s => s.name === release.set).count, 250);
  assert.deepEqual(release.rarity_counts, {Rare:36, 'Ultra Rare':8, Fixed:6});
  for (const card of batch) {
    assert.equal(card.status, 'Ready');
    assert.equal(cardPath(card), '/cards/shadow-dragon-saga/' + card.number);
    assert.equal(catalogRoute(cardPath(card),catalog).card.id, card.id);
  }
});

test('100 regular exports and all 16 brushed-foil exports match the supplied artwork, paths and download choices', () => {
  const review = read(reviewRoot + '/artwork-review.json');
  const comparisons = batch.map((card, i) => {
    const proofPath = 'audit/' + card.number + '.json';
    const proof = read(reviewRoot + '/' + proofPath);
    assert.deepEqual(proof, read(editableRoot + '/' + proofPath));
    assert.deepEqual([review[i].number,review[i].name,review[i].reference,review[i].art_sha256],
      [card.number,card.name,card.sourceScan,proof.art_sha256]);
    assert.ok(readFileSync(editableRoot + '/print-references/' + card.number + '.jpg').length > 1000);
    assert.ok(proof.v3.native_outlined_text && proof.v3.visible_ink_anchors_verified);
    return {title:card.name, export_proof:proofPath, display_sha256:proof.exports.image.sha256, download_sha256:proof.exports.download.sha256};
  });
  assert.deepEqual(release.retained_print_illustrations,[244,249]);
  verifyShadowDragonArt({batch, assets:assets.filter(a => !a.source.includes('/foil/')), sources, printReview:comparisons, reviewRoot, editableRoot, readAsset:beforeGtHiTechArtwork});
  const foil = read(reviewRoot + '/foil/finish-audit.json');
  assert.deepEqual(foil,read(editableRoot + '/foil/finish-audit.json'));
  assert.deepEqual(foil.cards.map(c => Number(c.number)),[237,238,239,240,241,242,243,244]);
  assert.equal(assets.length,116);
  for (const row of foil.cards) {
    const card = numbered(Number(row.number));
    assert.equal(card.rarity,'Ultra Rare');
    for (const [field,key] of [['foilImage','image'],['foilDownloadImage','download']]) {
      const proof = row.exports[key];
      const [path,revision] = card[field].split('?v=');
      const asset = assets.find(a => a.destination === path.slice(1));
      assert.equal(asset.sha256,proof.sha256);
      assert.equal(revision,proof.sha256.slice(0,12));
      const bytes = beforeGtHiTechArtwork(asset.source);
      assert.equal(hash(bytes),proof.sha256);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const dims = bytes.readUInt32LE(21);
      assert.deepEqual([1+(dims & 16383),1+((dims >>> 14) & 16383)],proof.size);
      assert.ok(proof.changed_pixels > 0 && proof.protected_pixels_unchanged > 0);
    }
    assert.equal(finishDownload(card,'foil').href,card.foilDownloadImage);
    assert.equal(finishDownload(card,'regular').href,card.downloadImage);
  }
});

test('printed level-six Personalities round-trip through the deck builder, deck code and Arena without a Hi-Tech Backer', async () => {
  const personal = batch.filter(c => c.type === 'Main Personality');
  assert.equal(personal.length,12);
  for (const c of personal) {
    const native = sources.find(row => row.id === c.id);
    assert.deepEqual([c.level,c.pur,c.powerStages],[native.level,native.pur,native.stages]);
    assert.deepEqual(powerChart({id:c.id}),[...native.stages].reverse());
  }
  for (const six of [numbered(238),numbered(242)]) {
    const deck = createDeck();
    for (let level=1;level<6;level++) {
      const lower = catalog.find(c => c.type === 'Main Personality' && !c.gtHiTech && c.level === level && personalityCharacter(c) === personalityCharacter(six));
      if (lower) addCard(deck,lower);
      else assert.ok(six.number === '242' && level < 4,'Expected a published lower level for ' + six.name);
    }
    addCard(deck,six);
    addCard(deck,numbered(203),'cards');
    assert.equal(deck.personalities[5].id,six.id);
    assert.equal(gtBackers.needsBacker(deck),false);
    const imported = await decodeDeck(await encodeDeck(deck),catalog);
    assert.equal(imported.personalities[5].id,six.id);
    if (six.number === '238') assert.equal(parseDeck(exportDeck(imported)).personalities[5].id,six.id);
    else assert.throws(() => parseDeck(exportDeck(imported)),/consecutive Main Personality levels/);
  }
});

test('native Backers, Sensei capacity, printed GT family references, and card-specific CRD rulings are retained', () => {
  const backers = read(reviewRoot + '/gt-backers.json').backers;
  assert.deepEqual(backers.map(b => b.number),['203','212','224','233','236']);
  for (const b of backers) {
    const card = numbered(Number(b.number));
    const mechanic = card.gtBacker;
    assert.equal(card.id,b.id);
    assert.deepEqual([mechanic.style,mechanic.characters,mechanic.pur,mechanic.stages,mechanic.power.rules],
      [b.style_restriction,b.characters,b.pur,b.stages,b.power]);
    for (const dir of [reviewRoot,editableRoot]) assert.equal(hash(readFileSync(dir + '/' + b.native_path)),b.native_sha256);
    for (const front of catalog.filter(c => c.gtHiTech)) {
      if (gtBackers.eligible(front,card,b.style_restriction || '')) assert.doesNotThrow(() => gtBackers.resolve(front,card,b.style_restriction || ''));
    }
  }
  assert.equal(numbered(234).senseiDeckSize,18);
  assert.deepEqual(batch.filter(c => c.type === 'Mastery').map(c => c.number),['208','219','231']);
  const crd = read(reviewRoot + '/rules-review.json');
  for (const card of batch) {
    assert.equal(card.crdReview.sha256,crd.sha256);
    assert.deepEqual(card.crdReview.card_specific_clarifications,crd.card_specific.find(x => x.number === card.number)?.rulings || []);
  }
  const reviewed = read('docs/card-type-audit-2026-10-25.json').reviewed_references;
  for (const n of [205,208,224,231,236]) {
    const c = numbered(n), record = reviewed.find(e => e.id === c.id);
    assert.equal(record.rules,c.rules);
    assert.equal(record.crd_sha256,crd.sha256);
    assert.equal(hash(readFileSync(record.source_scan)),record.source_sha256);
  }
});

test('five Ultra Rare copy limits apply across the Life and Sensei Decks and follow the declared Tokui-Waza', () => {
  for (const [n,style] of [[237,'Blue'],[239,'Red'],[240,'Orange'],[241,'Saiyan'],[243,'Black']]) {
    const deck = createDeck(), card = numbered(n);
    addCard(deck,card,'cards');
    assert.throws(() => addCard(deck,card,'senseiDeck'),/limited to one/);
    deck.tokui = style;
    addCard(deck,card,'senseiDeck');
    assert.doesNotThrow(() => assertDeckEligible(deck));
    assert.throws(() => assertTokuiRestrictions(deck,''),/limited to one/);
  }
});
