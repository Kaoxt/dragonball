import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog, previousArray as beforeArtReview} from './helpers/pre-gt-artwork-review-49.js';
const codeCardIds = beforeArtReview('public/decks/code-card-ids.js');
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import {powerChart} from '../public/personality-power.js';
import {attackPower} from '../public/card-play.js';
import {catalog as priorCatalog, previousArray} from './helpers/pre-shadow-dragon-101-150.js';
import {verifyShadowDragonArt} from './helpers/verify-shadow-dragon-art.js';
import additions from '../tools/card-corrections/v3-shadow-dragon-101-150/site/catalog-additions.json' with {type: 'json'};
import assets from '../tools/card-corrections/v3-shadow-dragon-101-150/site/asset-files.json' with {type: 'json'};
import release from '../tools/card-corrections/v3-shadow-dragon-101-150/release.json' with {type: 'json'};
import printReview from '../tools/card-corrections/v3-shadow-dragon-101-150/print-review.json' with {type: 'json'};
import rulesReview from '../tools/card-corrections/v3-shadow-dragon-101-150/rules-review.json' with {type: 'json'};
import backers from '../tools/card-corrections/v3-shadow-dragon-101-150/gt-backers.json' with {type: 'json'};
import sources from '../tools/card-templates/v3/shadow-dragon-101-150/editable/cards.json' with {type: 'json'};

const set = catalog.filter(c => c.set === 'Shadow Dragon Saga');
const batch = set.filter(c => Number(c.number) >= 101);
const get = n => batch.find(c => Number(c.number) === Number(n));
const reviewRoot = 'tools/card-corrections/v3-shadow-dragon-101-150';
const editableRoot = 'tools/card-templates/v3/shadow-dragon-101-150/editable';

test('Shadow Dragon #101–150 append the reviewed cards and deck IDs in order', () => {
  assert.deepEqual(batch, additions);
  assert.deepEqual(catalog, [...priorCatalog, ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(c => c.id)]);
  assert.equal(new Set(catalog.map(c => c.id)).size, catalog.length);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.deepEqual(set.map(c => Number(c.number)), Array.from({length: 150}, (_, i) => i + 1));
  const directory = browserSets(catalog).find(item => item.name === 'Shadow Dragon Saga');
  assert.equal(directory.count, 150);
  assert.equal(directory.directoryReady, true);
  for (const card of batch) {
    assert.equal(card.status, 'Ready');
    assert.equal(card.rarity, 'Uncommon');
    assert.equal(cardPath(card), '/cards/shadow-dragon-saga/' + card.number);
    assert.equal(catalogRoute(cardPath(card), catalog).card, card);
  }
});

test('the 100 exports and 50 editable fronts match the reviewed release, including revised Gohan and Vegeta', () => {
  verifyShadowDragonArt({batch, assets, sources, printReview, reviewRoot, editableRoot});
  const revised = printReview.filter(p => p.disposition === 'Illustration revised');
  assert.equal(revised.length, 34);
  assert.deepEqual(revised.map(p => p.number), release.illustrationsRevised);
  for (const card of printReview) {
    const changed = release.illustrationsRevised.includes(card.number);
    assert.equal(card.previous_display_sha256 !== card.display_sha256, changed);
    assert.deepEqual(Object.keys(card.changed_pixel_bounds).sort(), changed ? ['download','image'] : []);
  }
  assert.match(printReview.find(p => p.number === 117).visual_review, /Gold locks.*Gohan/);
  assert.match(printReview.find(p => p.number === 132).visual_review, /Goku’s hand rests on Vegeta’s outer shoulder/);
});

test('all 20 Main Personalities have their printed levels, PUR, stage charts and Arena portraits', () => {
  assert.deepEqual(batch.filter(c => c.type === 'Main Personality').map(c => Number(c.number)), release.personalities);
  assert.equal(release.personalities.length, 20);
  for (const n of release.personalities) {
    const card = get(n), native = sources.find(row => row.id === card.id);
    assert.equal(card.pur, native.pur);
    assert.equal(card.level, native.level);
    assert.equal(card.alignment.toUpperCase(), native.category);
    assert.equal(native.stages.length, 17);
    assert.deepEqual(card.powerStages, native.stages);
    assert.deepEqual(powerChart({id: card.id}), [...native.stages].reverse());
    const url = portraitUrl(portraitCharacter({id: card.id}));
    assert.ok(url, card.id);
    assert.equal(readFileSync('public' + url).toString('ascii', 8, 12), 'WEBP', card.id);
  }
});

test('four styled Backers require matching Tokui-Waza and the Named Backer requires Eis Shenron', () => {
  assert.deepEqual(backers.backers.map(b => [b.number,b.style_restriction,b.characters]), [
    ['101','Blue',[]], ['114',null,['Eis Shenron']], ['135','Orange',[]], ['144','Red',[]], ['146','Red',[]]
  ]);
  assert.deepEqual(batch.filter(c => c.gtBacker).map(c => c.id), backers.backers.map(b => b.id));
  const system = createBackerSystem(catalog);
  const fronts = catalog.filter(card => card.gtHiTech?.verified && !card.banned);
  assert.ok(fronts.length);
  for (const supplied of backers.backers) {
    const card = get(supplied.number), b = card.gtBacker;
    assert.equal(card.endurance, b.originalEndurance);
    assert.deepEqual(b.characters, supplied.characters);
    assert.equal(b.style, supplied.style_restriction);
    assert.equal(b.pur, supplied.pur);
    assert.equal(b.power.rules, supplied.power);
    assert.deepEqual(b.stages, supplied.stages);
    assert.deepEqual(b.native.stages.map(s => s.text), b.stages.map(n => n.toLocaleString('en-US')));
    const native = readFileSync(reviewRoot + '/' + supplied.native_path);
    assert.equal(createHash('sha256').update(native).digest('hex'), supplied.native_sha256);
    assert.deepEqual(native, readFileSync(editableRoot + '/' + supplied.native_path));
    for (const front of fronts) for (const tokui of ['','Blue','Orange','Red']) {
      const fits = b.style ? b.style === tokui : b.characters.includes(front.gtHiTech.character);
      assert.equal(system.eligible(front, card, tokui), fits);
      if (fits) {
        const resolved = system.resolve(front, card, tokui);
        for (const slot of front.gtHiTech.inherit.stages) assert.equal(resolved.stages[slot], b.stages[slot]);
      }
    }
  }
});

test('Dragon Balls, both CRD clarifications and Omega Shenron’s mixed damage match the review', () => {
  assert.deepEqual(batch.filter(c => c.type === 'Dragon Ball').map(c => c.name), ['Cracked Dragon Ball 3','Cracked Dragon Ball 4']);
  assert.deepEqual(batch.filter(c => c.crdReview.card_specific_clarifications.length).map(c => Number(c.number)), [118,128]);
  for (const [number, text] of Object.entries(rulesReview.card_specific)) {
    assert.deepEqual(get(number).crdReview.card_specific_clarifications, [text]);
  }
  const omega = get(130), attack = attackPower(omega, 'mp');
  assert.deepEqual(omega.attackPanel, {life_cards: 14, stages: {base:'AT',modifier:0}});
  assert.deepEqual([omega.printedCost,attack.type,attack.damage,attack.focused], [4,'energy','14 life cards and AT stages',true]);
});
