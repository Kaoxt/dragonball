import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {previousArray as throughTrunks} from './helpers/pre-lost-episodes-completion.js';
import {cardPath, catalogRoute, promoCategory} from '../public/cards/card-links.js';
import {powerChart} from '../public/personality-power.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {previousArray} from './helpers/pre-lost-episodes-trunks.js';

const catalog = throughTrunks('public/cards/catalog.js');
const codeCardIds = throughTrunks('public/decks/code-card-ids.js');
const root = 'tools/card-corrections/v3-lost-episodes-trunks-153-p5';
const read = path => JSON.parse(readFileSync(root + '/' + path));
const additions = read('site/catalog-additions.json');
test('both corrected Trunks cards append after every existing card and deck code', () => {
  assert.deepEqual(catalog, [...previousArray('public/cards/catalog.js'), ...additions]);
  assert.deepEqual(codeCardIds, [...previousArray('public/decks/code-card-ids.js'), ...additions.map(c => c.id)]);
  const [ss,promo] = additions;
  for (const card of additions) assert.equal(catalogRoute(cardPath(card),catalog).card.id,card.id);
  assert.equal(cardPath(ss),'/cards/lost-episodes-saga/153');
  assert.equal(cardPath(promo),'/cards/lost-episodes-saga/p5');
  assert.deepEqual([ss.level,ss.pur,ss.rarityStars],[5,10,6]);
  assert.deepEqual(powerChart({id:ss.id}),ss.powerStages.toReversed());
  assert.equal(finishDownload(ss,'foil').href,ss.foilDownloadImage);
  assert.equal(promo.originalReleaseStatus,'Unreleased');
  assert.equal(promoCategory(promo),'Lost Episodes Saga Promos');
  assert.deepEqual(promo.attackPanel.stages,{base:'fixed',value:10});
});
test('the six published images match their reviewed regular and foil exports', () => {
  const assets=read('site/asset-files.json');
  assert.equal(assets.length,6);
  for (const item of assets) {
    const data=readFileSync('public/'+item.destination);
    assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256);
    assert.ok(additions.some(c=>Object.values(c).includes('/'+item.destination+'?v='+item.sha256.slice(0,12))));
  }
  for(const card of read('verification.json')){
    assert.equal(card.changed_outside_mask,0);
    for(const exp of Object.values(card.exports)){
      assert.ok(exp.changed>0);
      assert.equal(exp.changed_outside_projected_mask,0);
    }
  }
});
