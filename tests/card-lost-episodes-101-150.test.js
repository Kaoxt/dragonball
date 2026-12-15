import {beforeStarburst} from './helpers/pre-gt-inline-starburst.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {assertDeckEligible} from '../public/decks/eligibility.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import test from 'node:test';
import {previousArray as throughThirdBatch} from './helpers/pre-lost-episodes-trunks.js';
const catalog = throughThirdBatch('public/cards/catalog.js');
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {finishDownload} from '../public/cards/finish-download.js';
const codeCardIds = throughThirdBatch('public/decks/code-card-ids.js');
import {createDeck, addCard} from '../public/decks/store.js';
import {encodeDeck, decodeDeck} from '../public/decks/deck-code.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {attackPower} from '../public/card-play.js';
import {gunzipSync} from 'node:zlib';
import {parseDeck} from '../public/game.js';
import {powerChart} from '../public/personality-power.js';
import {previousArray} from './helpers/pre-lost-episodes-101-150.js';

const root = 'tools/card-corrections/v3-lost-episodes-101-150';
const load = path => JSON.parse(readFileSync(path));
const release = load(root + '/release.json');
const additions = load(root + '/' + release.catalogAdditions);
const sources = load(release.editableRoot + '/cards.json');
const reviews = load(root + '/' + release.review).cards;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const setCards = catalog.filter(card => card.set === release.set);
const batch = setCards.filter(card => +card.number >= 101);

test('Lost Episodes 101–150 append the supplied cards and permanent deck IDs without changing earlier entries', async () => {
  assert.deepEqual(batch, additions);
  assert.deepEqual(setCards.map(c => +c.number), Array.from({length:150}, (_, i) => i + 1));
  assert.deepEqual(batch.map(c => c.number), Array.from({length:50}, (_, i) => String(i + 101)));
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...batch]);
  const ids = batch.map(c => c.id);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...ids]);
  for (const values of [codeCardIds, catalog.map(c => c.id)]) assert.equal(new Set(values).size, values.length);
  const set = browserSets(catalog).find(s => s.name === release.set);
  assert.deepEqual([set.series, set.count, set.directoryReady, set.path], ['Dragon Ball GT',150,true,'/cards/lost-episodes-saga/']);
  const deck = createDeck();
  for (const card of batch) {
    assert.equal(catalogRoute(cardPath(card), catalog).card, card);
    assert.equal(finishDownload(card, 'regular').href, card.downloadImage);
    assert.deepEqual([card.status, card.rarity, card.templateVersion], ['Ready',+card.number <= 104 ? 'Uncommon' : 'Rare',3]);
    addCard(deck,card,'cards');
  }
  assert.deepEqual((await decodeDeck(await encodeDeck(deck),catalog)).cards, deck.cards);
});

test('each third-batch Lost Episodes master, illustration, print review and both lossless exports match the release', () => {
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

test('Lost Episodes 101–150 resolve 13 portraits and power charts and all four GT Backers', () => {
  const system = createBackerSystem(catalog);
  const personalities = batch.filter(c => c.type === 'Main Personality');
  assert.deepEqual(personalities.map(c => +c.number), [104,117,118,120,122,123,124,128,129,134,135,147,150]);
  for (const card of personalities) {
    const printed = reviews[+card.number-101].printed_game_data;
    assert.deepEqual([card.alignment, card.level, card.pur], [printed.alignment === 'HERO' ? 'Hero' : 'Villain',printed.level,printed.pur]);
    const portrait = portraitUrl(portraitCharacter({id:card.id}));
    assert.ok(portrait && existsSync('public' + portrait),card.id);
    assert.deepEqual(card.powerStages, printed.stages);
    assert.deepEqual(powerChart({id:card.id}), [...printed.stages].reverse());
  }
  const backers = batch.filter(c => c.gtBacker);
  assert.deepEqual(backers.map(c => +c.number), [133,136,145,149]);
  for (const card of backers) {
    const b = card.gtBacker, printed = sources[+card.number-101].backer;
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

test('Lost Episodes 101–150 keep energy and physical attack types independent of printed damage units', () => {
  const attacks = batch.filter(card => card.attackPanel);
  assert.equal(attacks.length,15);
  for (const card of attacks) {
    const {life_cards:life,stages} = card.attackPanel;
    const action = attackPower(card,card.level ? 'mp' : card.type === 'Setup' ? 'noncombat' : 'hand');
    const units = [];
    if (stages) units.push(stages.base === 'AT' ? 'AT +' + stages.modifier + ' stages' : stages.value + ' stages');
    if (life) units.push(life + ' life cards');
    const damage = units.join(' and ');
    assert.equal(action.damage, damage, card.id);
    assert.equal(action.type, /Energy attack/.test(card.rules) ? 'energy' : 'physical',card.id);
  }
});

const numbered = n => batch.find(c => +c.number === n);

test('Orange Volcano fits Hi-Tech fronts without changing the printed card, rules, stages or PUR', () => {
  const reflow = load(root + '/backer-133-reflow.json');
  const supplied = JSON.parse(gunzipSync(readFileSync(root + '/supplied/site/catalog-additions.json.gz')));
  const original = supplied.find(c => c.id === reflow.id);
  const card = numbered(133);
  assert.equal(card.id, original.id);
  const {native,revision} = card.gtBacker;
  assert.equal(revision, reflow.revision);
  assert.equal(original.gtBacker.revision, reflow.originalRevision);
  assert.equal(native.power.text, original.gtBacker.native.power.text);
  assert.ok(native.power.bounds[2] <= 903 && native.power.bounds[3] <= 279);
  original.gtBacker.native.power = native.power;
  original.gtBacker.revision = revision;
  assert.deepEqual(batch, supplied);
});

test('both Level 1 Pan prints retain their own powers and King Kai Sensei permits eight cards', () => {
  const pans = [numbered(134),numbered(135)];
  assert.deepEqual(pans.map(c => [c.name,c.level,c.pur]), [['Pan',1,4],['Pan',1,5]]);
  assert.match(pans[0].rules, /Train/);
  assert.match(pans[1].rules, /attached card/);
  const sensei = numbered(127);
  assert.deepEqual([sensei.name,sensei.senseiDeckSize],['King Kai Sensei',8]);
  for (const pan of pans) {
    const deck = {
      personalities:[{id:pan.id},{id:'baby-270-pan-the-youthful'},{id:'baby-271-pan-the-young-saiyan'}],
      sensei:{id:sensei.id}, cards:[{id:numbered(126).id}],
      senseiDeck:[106,107,108,109,110,111,112,113].map(n => ({id:numbered(n).id}))
    };
    const parsed = parseDeck(deck);
    assert.equal(parsed.personalities[0].pur, pan.pur);
    assert.equal(parsed.senseiDeck.length,8);
    deck.senseiDeck.push({id:numbered(114).id});
    assert.throws(() => parseDeck(deck), /at most 8 Sensei Deck cards/);
  }
});

test('Foreshadowing deals both damage types and #108 and #129 use their Expanded CRD clarifications', () => {
  assert.equal(attackPower(numbered(121),'noncombat').damage,'5 stages and 5 life cards');
  assert.match(numbered(108).rules, /Black Science Mastery, count the cards in both hands/);
  assert.match(numbered(129).rules, /no more than 2 Styled attacks this Combat/);
  const rulings = load(root + '/' + release.rulesReview);
  for (const n of [108,129]) {
    const review = numbered(n).crdReview;
    assert.equal(review.sha256, rulings.sha256);
    assert.deepEqual(review.card_specific_clarifications, [rulings.card_specific_updates.find(u => u.number === n).change]);
  }
});

test('the three printed one-copy limits include the Sensei Deck and the Cell Games printing', () => {
  const original = catalog.find(c => c.id === 'cell-games-101-the-power-of-the-dragon');
  const limited = batch.filter(c => c.limitPerDeck === 1);
  assert.deepEqual(limited.map(c => +c.number),[105,119,125]);
  for (const [first, second] of [...limited.map(c => [c,c]), [original,numbered(105)], [numbered(105),original]]) {
    const deck = createDeck();
    addCard(deck,first,'cards');
    const message = first.name + ' is limited to one per deck.';
    assert.throws(() => addCard(deck,second,'senseiDeck'), {message});
    deck.senseiDeck.push({id:second.id, qty:1});
    assert.throws(() => assertDeckEligible(deck), {message});
  }
});
