import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {beforeSolid} from './helpers/pre-solid-starbursts.js';
import test from 'node:test';
import {previousArray as throughStarburst} from './helpers/pre-score-z-gt-83.js';
const catalog = throughStarburst('public/cards/catalog.js');
import {beforeStarburst, previousCatalog} from './helpers/pre-gt-inline-starburst.js';
import edits from '../tools/card-corrections/gt-inline-starburst/catalog-edits.json' with {type:'json'};
import proof from '../tools/card-corrections/gt-inline-starburst/verification.json' with {type:'json'};
import layout from '../tools/card-corrections/gt-inline-starburst/editable/layout.json' with {type:'json'};

const sha256 = data => createHash('sha256').update(data).digest('hex');

test('each standalone Starburst becomes the first inline symbol and all other catalog fields survive', () => {
  const previous = previousCatalog();
  const byId = new Map(edits.map(edit => [edit.id, edit]));
  const standalone = /(?:^|(?<=\. ))Starburst\.\s*/;
  assert.equal(byId.size, 73);
  assert.deepEqual(new Set(previous.filter(c => standalone.test(c.rules || '')).map(c => c.id)), new Set(byId.keys()));
  const expected = previous.map(card => {
    const edit = byId.get(card.id);
    if (!edit) return card;
    assert.equal(card.starburst, true);
    assert.equal(card.rules, edit.beforeRules);
    assert.equal(edit.afterRules, card.rules.replace(standalone, '').trim());
    const rows = layout[card.id];
    assert.equal(rows[0].runs[0].item, 'starburst');
    const updated = {...card, rules: edit.afterRules};
    for (const [key, [before, after]] of Object.entries(edit.assets)) {
      assert.equal(card[key], before);
      updated[key] = after;
    }
    return updated;
  });
  assert.deepEqual(catalog, expected);
});

test('all 148 lossless display, download and foil files match their pixel-checked masters', () => {
  assert.equal(proof.length, 148);
  const assets = new Map(edits.flatMap(edit => Object.entries(edit.assets).map(([key, pair]) => [edit.id + '/' + key, pair])));
  for (const file of proof) {
    const key = file.id + '/' + file.variant;
    const urls = assets.get(key);
    assets.delete(key);
    assert.ok(urls);
    assert.equal('public' + urls[1], file.path + '?v=' + file.after.slice(0, 12));
    const current = beforeSolid(file.path);
    assert.equal(current.toString('ascii', 8, 16), 'WEBPVP8L');
    assert.equal(sha256(current), file.after);
    assert.equal(sha256(beforeStarburst(file.path)), file.before);
    assert.ok(file.changedPixels > 0);
    assert.equal(file.outsideMaskChangedPixels, 0);
  }
  assert.equal(assets.size, 0);
});
