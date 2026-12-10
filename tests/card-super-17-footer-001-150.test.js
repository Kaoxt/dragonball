import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPriorFile as readFileSync} from './helpers/pre-gt-published-art.js';
import test from 'node:test';
import {catalog, publishedArray} from './helpers/pre-gt-hi-tech-poses.js';
import {cardPath, catalogRoute, browserSets} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {snapshot} from '../public/decks/store.js';
import {powerChart} from '../public/personality-power.js';
import {renderGTComposite} from '../src/gt-composite.js';
import {catalog as previous, codeCardIds as previousIds, readPrevious} from './helpers/pre-super-17-footer.js';

const evidence = 'tools/card-corrections/v3-super-17-footer-20261206';
const json = path => JSON.parse(readFileSync(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const release = json(evidence + '/release.json');
const supplied = json('tools/card-templates/v3/super-17-101-150/finished/site/catalog-additions.json');
const byId = new Map(catalog.map(card => [card.id, card]));
const currentSet = catalog.filter(card => card.set === 'Super 17 Saga');
const codeCardIds = publishedArray('public/decks/code-card-ids.js');
const fields = {image: 'image', download: 'downloadImage'};

test('150 set numbers have one route each, and prior deck IDs retain their positions', () => {
  assert.equal(browserSets(catalog).find(set => set.name === 'Super 17 Saga').count, 150);
  assert.deepEqual(currentSet.map(card => Number(card.number)), Array.from({length:150}, (_, i) => i + 1));
  assert.deepEqual(catalog.map(card => card.id), [...previous.map(card => card.id), ...supplied.map(card => card.id)]);
  assert.deepEqual(codeCardIds, [...previousIds, ...supplied.map(card => card.id)]);
  assert.equal(new Set(catalog.map(cardPath)).size, catalog.length);
  for (const card of currentSet) {
    assert.equal(cardPath(card), '/cards/super-17-saga/' + card.number.padStart(3, '0'));
    assert.equal(catalogRoute(cardPath(card), catalog).card.id, card.id);
  }
  for (const was of previous) {
    const now = byId.get(was.id);
    const expected = was.set === 'Super 17 Saga' ? {...was, image:now.image, downloadImage:now.downloadImage} : was;
    assert.deepEqual(now, expected);
  }
  const components = json(evidence + '/backer-141-native.json');
  for (const card of supplied) {
    const now = byId.get(card.id);
    if (card.number !== '141') {
      assert.deepEqual(now, card);
      continue;
    }
    const original = card.gtBacker;
    assert.deepEqual(components.pur, original.native.pur);
    assert.deepEqual(components.stages, original.native.stages);
    assert.equal(components.power.text, original.native.power.text);
    assert.equal(components.power.paths.length, original.native.power.paths.length);
    assert.deepEqual(now, {...card, gtBacker:{...original, native:components, revision:'9c8bc7ff69827361'}});
  }
});

test('every front uses the centered vector shield and its two exact lossless files', () => {
  assert.deepEqual(release.center, [211.75, 1409.5]);
  assert.deepEqual(release.visibleSize, [75.52, 72.96]);
  assert.equal(release.cards.length, 153);
  const variants = ['001-050', '051-100'].flatMap(span => json('public/cards/super-17-' + span + '-artwork-variants.json').cards);
  assert.deepEqual(variants.map(card => card.number), ['1', '54', '55']);
  let count = 0;
  for (const card of release.cards) {
    const master = readFileSync(card.master);
    assert.equal(hash(master), card.masterSha256);
    const svg = master.toString();
    assert.equal(svg.split(release.currentTransform).length, 2);
    assert.ok(!svg.includes(release.oldTransform));
    assert.equal(hash(readFileSync(card.artwork)), card.artworkSha256);
    if (Number(card.number) <= 100) {
      assert.equal(svg.replace(release.currentTransform, release.oldTransform), readPrevious(card.master, 'utf8'));
      assert.equal(hash(readPrevious(card.artwork)), card.artworkSha256);
    }
    const variant = variants.find(v => v.number === card.number);
    const record = variant ? variant.portraits.find(v => v.primary === !card.code.endsWith('b')) : byId.get(card.id);
    for (const row of card.exports) {
      const bytes = readFileSync(row.path);
      assert.equal(hash(bytes), row.sha256);
      assert.equal(bytes.length, row.size);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const scale = row.kind === 'image' ? 1 : 2;
      const flag = bytes.readUInt32LE(21);
      assert.deepEqual([(flag & 16383) + 1, ((flag >>> 14) & 16383) + 1], [1060*scale, 1484*scale]);
      assert.equal(record[fields[row.kind]], row.path.slice(6) + '?v=' + row.sha256.slice(0,12));
      if (variant && !card.code.endsWith('b')) assert.equal(byId.get(variant.id)[fields[row.kind]], record[fields[row.kind]]);
      assert.equal(row.changedPixelsOutsideShield, 0);
      assert.ok(row.changedPixels > 0 && row.bounds[0] >= 164*scale && row.bounds[2] <= 260*scale);
      if (row.previousSha256) assert.equal(hash(readPrevious(row.path)), row.previousSha256);
      count++;
    }
  }
  assert.equal(count, 306);
});

test('all new fixed charts and all 163 eligible inherited Backer combinations work in both sizes', () => {
  const added = currentSet.filter(card => Number(card.number) >= 101);
  const personalities = added.filter(card => card.level);
  assert.deepEqual(personalities.map(card => card.number), ['101','102','103','146']);
  for (const card of personalities) {
    assert.equal(card.powerLevels.length, 17);
    assert.deepEqual(powerChart(snapshot(card)), [...card.powerStages].reverse());
  }
  const backers = added.filter(card => card.gtBacker);
  assert.deepEqual(backers.map(card => card.number), ['118','125','134','135','140','141','149']);
  const system = createBackerSystem(catalog);
  let count = 0;
  for (const backer of backers) {
    for (const hi of catalog.filter(card => card.gtHiTech)) {
      const style = backer.gtBacker.style;
      if (!system.eligible(hi, backer, style)) continue;
      const resolved = system.resolve(hi, backer, style);
      for (const download of [false, true]) {
        const svg = renderGTComposite(resolved, 'data:image/webp;base64,AAAA', download);
        assert.match(svg, download ? /width="2120" height="2968"/ : /width="1060" height="1484"/);
      }
      count++;
    }
  }
  assert.equal(count, 163);
});
