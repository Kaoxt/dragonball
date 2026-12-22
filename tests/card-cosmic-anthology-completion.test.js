import {beforeArtworkQC} from './helpers/pre-artwork-qc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {previousCatalog} from './helpers/pre-goku-116-cel-shading.js';
import {cardPath,catalogRoute,promoCategory,cardInSet,PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {previousArray as throughCosmic} from './helpers/pre-league-final-40.js';
import {addCard,createDeck,exportDeck} from '../public/decks/store.js';
import {assertDeckEligible,assertTokuiRestrictions} from '../public/decks/eligibility.js';
import {decodeDeck,encodeDeck} from '../public/decks/deck-code.js';
import {powerChart} from '../public/personality-power.js';
import {portraitCharacter,portraitUrl} from '../public/arena-portraits.js';
import {parseDeck} from '../public/game.js';
import {attackTable} from '../public/attack-damage.js';
import {cardPlayPlan} from '../public/card-play.js';
import {previousArray} from './helpers/pre-cosmic-anthology-completion.js';

const catalog = previousCatalog();
const codeCardIds = throughCosmic('public/decks/code-card-ids.js');
const dir = 'tools/card-corrections/v3-cosmic-anthology-completion/';
const load = path => JSON.parse(readFileSync(path));
const release = load(dir+'release.json');
const additions = load(dir+release.catalogAdditions);
const ca = n => additions.find(c => c.number === 'CA'+n);
const lookup = id => catalog.find(c => c.id===id);
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');

test('Cosmic Anthology completes CA1–CA36 with unique routes and append-only deck codes', () => {
  assert.equal(additions.length,12);
  assert.deepEqual(catalog,[...previousArray('public/cards/catalog.js'),...additions]);
  assert.deepEqual(additions.map(c=>c.id),load(dir+'deck-code-ids.json'));
  assert.deepEqual(codeCardIds,[...previousArray('public/decks/code-card-ids.js'),...additions.map(c=>c.id)]);
  assert.equal(new Set(codeCardIds).size,codeCardIds.length);
  assert.equal(new Set(catalog.map(c=>c.id)).size,catalog.length);
  const cards = catalog.filter(c=>c.set==='Cosmic Anthology');
  assert.equal(cards.length,36);
  for (let n=1; n<=36; n++) {
    const c = cards.find(c=>c.number==='CA'+n);
    assert.equal(c.status,'Ready');
    assert.equal(promoCategory(c),'Cosmic Anthology');
    assert.ok(cardInSet(c,PROMOTIONAL_SET) && cardInSet(c,c.set));
    assert.equal(cardPath(c),'/cards/cosmic-anthology/ca'+n);
    assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);
  }
});

test('Cosmic Anthology native masters, scans and all 24 lossless fronts match the handoff', () => {
  const root = release.editableRoot+'/';
  const sources = load(root+'new-cards.json');
  const art = load(dir+release.review);
  const assets = new Map(load(dir+release.assetManifest).map(a=>[a.source,a]));
  const checks = new Map(readFileSync(dir+'checksums.sha256','utf8').trim().split('\n').map(line=>[line.slice(66),line.slice(0,64)]));
  assert.equal(assets.size,24);
  for (const [i,c] of additions.entries()) {
    const src = sources[i], review = art[i], proof = load(dir+'audit/'+c.id+'.json');
    assert.deepEqual([src.id,review.number,proof.id],[c.id,c.number,c.id]);
    assert.deepEqual([c.name,c.source,c.rules,c.powerStages,c.pur],[src.name,src.source_scan,src.modern_rules,src.stages,src.pur]);
    assert.equal(proof.review_status,'native_render_verified');
    assert.ok(proof.native_text_outlines);
    assert.equal(hash(root+'native/masters/'+c.id+'.svg'),proof.source_svg_sha256);
    for (const file of [review.originalPrint,review.artwork,review.styleReferenceImage,...proof.assets.map(a=>'native/assets/'+a)]) {
      assert.equal(hash(root+file),checks.get(file));
    }
    assert.equal(proof.exports.length,2);
    for (const [index,item] of proof.exports.entries()) {
      const asset = assets.get(item.path), scale = index+1;
      assert.ok(item.lossless_verified);
      assert.equal(item.sha256,asset.sha256);
      assert.equal(item.sha256,checks.get(item.path));
      assert.equal(c[index?'downloadImage':'image'],'/'+asset.destination+'?v='+item.sha256.slice(0,12));
      const bytes = beforeArtworkQC('public/'+asset.destination);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1],[1060*scale,1484*scale]);
      assets.delete(item.path);
    }
  }
  assert.equal(assets.size,0);
});

test('all three stacks round trip through the builder and Arena with their printed power charts', async () => {
  for (const start of [1,7,13]) {
    const deck = createDeck();
    for (const n of [start,start+1,start+2]) {
      const c = ca(n);
      assert.equal(c.level,n-start+1);
      assert.equal(c.pur,c.level+1);
      assert.equal(c.alignment,start===7?'Villain':'Hero');
      assert.deepEqual(c.powerLevels,c.powerStages.toReversed());
      assert.deepEqual(powerChart({id:c.id}),c.powerLevels);
      assert.ok(existsSync('public'+portraitUrl(portraitCharacter(c))));
      if (start===1) assert.deepEqual(c.powerLevels,[0,...Array(9+n).fill('Z')]);
      if (start===13) assert.equal(c.celestialFighter,true);
      addCard(deck,c);
    }
    addCard(deck,ca(34));
    addCard(deck,lookup('world-games-125-east-kai-sensei'));
    addCard(deck,lookup('saiyan-006-red-lunge-punch'));
    addCard(deck,ca(35));
    addCard(deck,ca(36));
    const decoded = await decodeDeck(await encodeDeck(deck),catalog);
    const parsed = parseDeck(exportDeck(decoded));
    assert.equal(parsed.mastery.id,ca(34).id);
    assert.deepEqual(parsed.senseiDeck.map(c=>c.id),[ca(35).id,ca(36).id]);
    assert.deepEqual(parsed.personalities.map(c=>c.powerLevels),[start,start+1,start+2].map(n=>ca(n).powerLevels));
  }
  assert.equal(attackTable('Z',900000),2);
  assert.equal(attackTable(3300000,'Z'),2);
});

test('Supreme West Kai cannot be an Ally or share a deck with Combat-ending cards', () => {
  const end = lookup('saiyan-199-dream-fighting'), protect = lookup('trunks-042-breakthrough-drill');
  for (const zone of ['cards','senseiDeck']) {
    assert.throws(()=>addCard(createDeck(),ca(1),zone),/cannot be an Ally/);
    assert.throws(()=>assertDeckEligible({[zone]:[{id:ca(2).id}]}),/cannot be an Ally/);
    const deck = createDeck();
    addCard(deck,ca(1));
    addCard(deck,protect,zone);
    assert.throws(()=>addCard(deck,end,zone),/end Combat/);
    const other = createDeck();
    addCard(other,end,zone);
    assert.throws(()=>addCard(other,ca(3)),/end Combat/);
  }
});

test('Sensei-only cards, mixed Black Scout printings, Tokui-Waza changes and imported decks', async () => {
  const deck = createDeck();
  for (const n of [35,36]) {
    assert.throws(()=>addCard(deck,ca(n),'cards'),/must start in the Sensei Deck/);
    assert.throws(()=>assertDeckEligible({cards:[{id:ca(n).id}]}),/must start in the Sensei Deck/);
    assert.equal(cardPlayPlan(ca(n)).afterUse,'removed');
    addCard(deck,ca(n));
  }
  assert.equal(ca(36).style,'Freestyle');
  const original = lookup('android-098-black-scout-maneuver');
  addCard(deck,original,'senseiDeck');
  assert.throws(()=>addCard(deck,ca(36)),/limited to 2/);
  assert.throws(()=>addCard(deck,original,'cards'),/limited to 2/);
  deck.tokui='Black';
  addCard(deck,ca(36));
  assertDeckEligible(deck);
  assert.throws(()=>assertTokuiRestrictions(deck,'Blue'),/limited to 2/);
  deck.tokui='';
  const code = await encodeDeck(deck);
  await assert.rejects(decodeDeck(code,catalog),/limited to 2/);
});
