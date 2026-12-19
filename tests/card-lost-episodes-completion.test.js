import {beforeStarburst} from './helpers/pre-gt-inline-starburst.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {previousArray as throughCompletion} from './helpers/pre-score-50-op37-gold.js';
import {browserSets,cardPath,catalogRoute,promoCategory} from '../public/cards/card-links.js';
import {finishForImage} from '../public/card-surface.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {addCard,createDeck} from '../public/decks/store.js';
import {decodeDeck,encodeDeck} from '../public/decks/deck-code.js';
import {parseDeck} from '../public/game.js';
import {powerChart} from '../public/personality-power.js';
import {portraitCharacter,portraitUrl} from '../public/arena-portraits.js';
import {attackPower} from '../public/card-play.js';
import {previousArray} from './helpers/pre-lost-episodes-completion.js';

const catalog = throughCompletion('public/cards/catalog.js');
const codeCardIds = throughCompletion('public/decks/code-card-ids.js');
const dir = 'tools/card-corrections/v3-lost-episodes-completion/';
const load = path => JSON.parse(readFileSync(path));
const release = load(dir+'release.json');
const additions = load(dir+release.catalogAdditions);
const supplied = load(dir+'supplied/site/catalog-additions.json');
const retained = load(release.retainedRelease+'/site/catalog-additions.json');
const set = catalog.filter(c => c.set === release.set);
const byNumber = n => set.find(c => c.number === String(n));
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');

test('the final 16 complete the 166-card Lost Episodes checklist without replacing either revised Trunks card', async () => {
  assert.equal(additions.length,14);
  assert.deepEqual(additions,supplied.filter(c => !release.retainedCards.includes(c.id)));
  assert.deepEqual(catalog,[...previousArray('public/cards/catalog.js'),...additions]);
  assert.deepEqual(codeCardIds,[...previousArray('public/decks/code-card-ids.js'),...additions.map(c => c.id)]);
  assert.equal(new Set(codeCardIds).size,codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size,catalog.length);
  assert.equal(set.length,166);
  const numbers = Array.from({length:154},(_,i) => String(i+1));
  for (const prefix of ['PR','P']) for (let i=1;i<=6;i++) numbers.push(prefix+i);
  assert.deepEqual(new Set(set.map(c => c.number)),new Set(numbers));
  const tile = browserSets(catalog).find(c => c.name === release.set);
  assert.deepEqual([tile.series,tile.count,tile.directoryReady],['Dragon Ball GT',166,true]);
  assert.deepEqual([byNumber(153),byNumber('P5')],retained);
  for (const card of retained) {
    const old = supplied.find(c => c.id === card.id);
    assert.notEqual(old.image,card.image);
    assert.notEqual(old.downloadImage,card.downloadImage);
    assert.equal(old.rules,card.rules);
  }
  const deck = createDeck();
  for (const card of set) {
    assert.equal(card.status,'Ready');
    assert.equal(catalogRoute(cardPath(card),catalog).card,card);
    if (/^PR/.test(card.number)) {
      assert.equal(promoCategory(card),'Lost Episodes Saga Previews');
      assert.equal(card.sourceNumber,'Preview '+card.number.slice(2));
    } else if (/^P/.test(card.number)) assert.equal(promoCategory(card),'Lost Episodes Saga Promos');
  }
  for (const card of [...retained,...additions]) {
    assert.equal(card.originalReleaseStatus,/^P[456]$/.test(card.number) ? 'Unreleased' : 'Released');
    addCard(deck,card,'cards');
  }
  assert.deepEqual((await decodeDeck(await encodeDeck(deck),catalog)).cards,deck.cards);
});

test('every new Lost Episodes card uses both approved lossless exports and the verified V3 source', () => {
  const assets = load(dir+release.assetManifest);
  const sources = load(release.editableRoot+'/cards.json');
  const reviews = load(dir+release.review).cards;
  assert.equal(assets.length,28);
  assert.equal(sources.length,14);
  assert.equal(reviews.length,14);
  for (const [i,c] of additions.entries()) {
    const src = sources[i], review = reviews[i], printed = review.verified_fields;
    const audit = load(dir+review.exports);
    assert.equal(c.id,src.id);
    assert.equal(c.id,audit.id);
    assert.equal(review.code,c.number);
    assert.deepEqual([c.name,c.rules,c.rarityStars,c.printedCost,c.endurance],
      [printed.name,printed.modern_rules,printed.rarity_stars,printed.printed_cost,printed.endurance]);
    assert.ok(audit.v3.native_outlined_text && audit.v3.fixed_category_svg_matches && audit.v3.visible_ink_anchors_verified);
    assert.equal(hash(release.editableRoot+'/'+src.svg),audit.svg_sha256);
    assert.equal(hash(release.editableRoot+'/'+src.artwork_path),audit.art_sha256);
    for (const [field,key,scale] of [['image','image',1],['downloadImage','download',2]]) {
      const version = assets.find(f => f.source === src[key]);
      const proof = audit.exports[key];
      assert.equal(c[field],'/'+version.destination+'?v='+version.sha256.slice(0,12));
      assert.equal(proof.sha256,version.sha256);
      assert.ok(proof.native_png_pixel_match);
      const bytes = beforeStarburst('public/'+version.destination);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),proof.sha256);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1],[1060*scale,1484*scale]);
    }
  }
});

test('Ultra Rares use the shared foil, four personalities have 17 stages, and GT damage matches the panels', () => {
  for (const number of [151,152,153,154]) {
    const c = byNumber(number);
    assert.equal(c.rarity,'Ultra Rare');
    assert.equal(finishForImage(c.image).id,c.id);
    assert.equal(finishForImage(c.downloadImage).id,c.id);
    assert.equal(finishDownload(c,'regular').href,c.downloadImage);
  }
  assert.equal(finishDownload(byNumber(153),'foil').href,retained[0].foilDownloadImage);
  for (const number of [153,154,'P1','P2']) {
    const c = byNumber(number);
    assert.equal(c.powerStages.length,17);
    assert.deepEqual(powerChart({id:c.id}),c.powerStages.toReversed());
    assert.ok(existsSync('public'+portraitUrl(portraitCharacter(c))));
  }
  for (const [n,type,damage] of [['PR1','energy','11 life cards'],['PR2','energy','10 life cards'],
    ['PR4','energy','12 life cards'],['PR5','physical','12 stages'],['P3','energy','9 life cards'],['P5','physical','10 stages']]) {
    const attack = attackPower(byNumber(n),'hand');
    assert.deepEqual([attack.type,attack.damage],[type,damage]);
  }
});

test('Bulma Sensei and the two one-copy limits apply to imported and edited decks', () => {
  const sensei = byNumber(151), review = load(dir+release.rulesReview);
  assert.equal(sensei.senseiDeckSize,4);
  for (const n of ['151','P6']) {
    assert.deepEqual(byNumber(n).crdReview.card_specific_clarifications,[review.card_specific_updates[n]]);
  }
  const deck = {
    personalities:[{id:byNumber(134).id},{id:'baby-270-pan-the-youthful'},{id:'baby-271-pan-the-young-saiyan'}],
    sensei:{id:sensei.id},cards:[{id:byNumber(152).id}],
    senseiDeck:['PR1','PR2','PR4','PR5'].map(n => ({id:byNumber(n).id}))
  };
  assert.equal(parseDeck(deck).senseiDeck.length,4);
  deck.senseiDeck.push({id:byNumber('PR6').id});
  assert.throws(() => parseDeck(deck),/at most 4 Sensei Deck cards/);
  for (const n of ['PR3','P6']) {
    const d = createDeck(), c = byNumber(n);
    assert.equal(c.limitPerDeck,1);
    addCard(d,c,'cards');
    assert.throws(() => addCard(d,c,'senseiDeck'),/limited to one per deck/);
    assert.throws(() => parseDeck({...deck,cards:[{id:c.id}],senseiDeck:[{id:c.id}]}),/limited to one per deck/);
  }
});
