import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog, previousArray as throughSecondBatch} from './helpers/pre-shadow-dragon-101-150.js';
import {browserSets, cardPath, catalogRoute} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {portraitCharacter, portraitUrl} from '../public/arena-portraits.js';
import {powerChart} from '../public/personality-power.js';
import {attackPower} from '../public/card-play.js';
import {catalog as priorCatalog, previousArray} from './helpers/pre-shadow-dragon-051-100.js';
import {verifyShadowDragonArt} from './helpers/verify-shadow-dragon-art.js';
import additions from '../tools/card-corrections/v3-shadow-dragon-051-100/site/catalog-additions.json' with {type: 'json'};
import assets from '../tools/card-corrections/v3-shadow-dragon-051-100/site/asset-files.json' with {type: 'json'};
import printReview from '../tools/card-corrections/v3-shadow-dragon-051-100/print-review.json' with {type: 'json'};
import rulesReview from '../tools/card-corrections/v3-shadow-dragon-051-100/rules-review.json' with {type: 'json'};
import backers from '../tools/card-corrections/v3-shadow-dragon-051-100/gt-backers.json' with {type: 'json'};
import sources from '../tools/card-templates/v3/shadow-dragon-051-100/editable/cards.json' with {type: 'json'};

const codeCardIds = throughSecondBatch('public/decks/code-card-ids.js');
const setName = 'Shadow Dragon Saga';
const set = catalog.filter(card => card.set === setName);
const batch = set.filter(card => Number(card.number) >= 51);
const get = n => batch.find(card => card.number === String(n));
const reviewRoot = 'tools/card-corrections/v3-shadow-dragon-051-100';
const editableRoot = 'tools/card-templates/v3/shadow-dragon-051-100/editable';

test('Shadow Dragon #51–100 append exactly 50 cards and preserve every earlier card and deck ID', () => {
  assert.deepEqual(batch, additions);
  assert.deepEqual(catalog, [...priorCatalog, ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(card => card.id)]);
  assert.equal(new Set(catalog.map(card => card.id)).size, catalog.length);
  assert.equal(new Set(codeCardIds).size, codeCardIds.length);
  assert.deepEqual(set.map(card => Number(card.number)), Array.from({length: 100}, (_, i) => i + 1));
  const directory = browserSets(catalog).find(item => item.name === setName);
  assert.equal(directory.count, 100);
  assert.equal(directory.directoryReady, true);
  for (const card of batch) {
    assert.equal(card.rarity, Number(card.number) < 92 ? 'Common' : 'Uncommon');
    assert.equal(card.status, 'Ready');
    assert.equal(cardPath(card), '/cards/shadow-dragon-saga/' + card.number.padStart(3, '0'));
    assert.equal(catalogRoute(cardPath(card), catalog).card, card);
  }
});

test('all 100 Shadow Dragon exports and all 50 editable fronts agree with the supplied proof', () => {
  verifyShadowDragonArt({batch, assets, sources, printReview, reviewRoot, editableRoot});
});

test('the three Named Backers retain their native stage slots, powers and character restrictions', () => {
  assert.deepEqual(batch.filter(c => c.gtBacker).map(c => c.number), ['62','90','91']);
  const system = createBackerSystem(catalog);
  for (const supplied of backers.backers) {
    const card = get(supplied.number);
    const b = card.gtBacker;
    assert.deepEqual(b.characters, supplied.characters);
    assert.equal(b.pur, supplied.pur);
    assert.equal(b.power.rules, supplied.power);
    assert.equal(b.style, null);
    assert.deepEqual(b.stages, supplied.stages);
    assert.deepEqual(b.native.stages.map(row => row.text), b.stages.map(n => n.toLocaleString('en-US')));
    const native = readFileSync(reviewRoot + '/' + supplied.native_path);
    assert.equal(createHash('sha256').update(native).digest('hex'), supplied.native_sha256);
    assert.deepEqual(native, readFileSync(editableRoot + '/' + supplied.native_path));
    const fronts = catalog.filter(c => c.gtHiTech?.verified && !c.banned);
    for (const front of fronts) {
      const fits = b.characters.includes(front.gtHiTech.character);
      assert.equal(system.eligible(front, card, 'Blue'), fits);
      if (fits) {
        const resolved = system.resolve(front, card, 'Blue');
        for (const slot of front.gtHiTech.inherit.stages) assert.equal(resolved.stages[slot], b.stages[slot]);
      }
    }
  }
  assert.deepEqual(get(90).gtBacker.stages, [1000000,2000000,3000000,4000000,5000000,6000000]);
});

test('Rage Shenron, Gallic Gun, and the three CRD entries use the reviewed card data', () => {
  const rage = get(63);
  assert.deepEqual([rage.type, rage.level, rage.alignment], ['Main Personality',1,'Villain']);
  assert.deepEqual(powerChart({id: rage.id}), [...rage.powerStages].reverse());
  const portrait = portraitUrl(portraitCharacter({id: rage.id}));
  assert.equal(portrait, '/arena/portraits/rage-shenron.webp');
  assert.equal(readFileSync('public' + portrait).toString('ascii', 8, 12), 'WEBP');
  const gun = get(78), attack = attackPower(gun, 'hand');
  assert.equal(gun.printedCost, 5);
  assert.deepEqual(gun.attackPanel, {life_cards: null, stages: {base: 'AT', modifier: 4}});
  assert.deepEqual([attack.type, attack.damage, attack.focused], ['energy','AT +4 stages',true]);
  assert.deepEqual(batch.filter(c => c.crdReview.card_specific_clarifications.length).map(c => c.number), ['81','88','92']);
  for (const [number, clarification] of Object.entries(rulesReview.card_specific)) {
    assert.deepEqual(get(number).crdReview.card_specific_clarifications, [clarification]);
  }
});
