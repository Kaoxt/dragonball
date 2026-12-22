import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {catalog, previousArray as beforeEmblem} from './helpers/pre-shadow-dragon-complete-emblem.js';
const codeCardIds = beforeEmblem('public/decks/code-card-ids.js');
import {cardPath, catalogRoute} from '../public/cards/card-links.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {catalog as liveCatalog} from '../public/cards/catalog.js';
import {createBackerSystem, gtBackers, GT_RENDERER_VERSION} from '../public/cards/gt-backers.js';
import {gtCompositeRequest, renderGTComposite} from '../src/gt-composite.js';
import {powerChart} from '../public/personality-power.js';
import {catalog as previous, previousArray} from './helpers/pre-gt-hi-tech-artwork-61.js';

const directory = 'tools/card-corrections/gt-hi-tech-artwork-61';
const load = file => JSON.parse(readFileSync(directory + '/site/' + file));
const patches = new Map(load('catalog-image-patch.json').map(row => [row.id,row]));
const records = load('catalog-records-if-missing.json');
const layouts = JSON.parse(readFileSync(directory + '/backer-layout.json'));
const byId = new Map(catalog.map(card => [card.id,card]));

test('61 reviewed fronts update only approved image fields and append 25 stable identities', () => {
  const priorIds = new Set(previous.map(card => card.id));
  const added = structuredClone(records.filter(card => !priorIds.has(card.id)));
  assert.deepEqual(layouts.map(row => row.id),['shadow-dragon-279-oceanus-shenron-of-the-ocean','shadow-dragon-280-oceanus-shenron-of-the-wind']);
  for (const layout of layouts) {
    const hiTech = added.find(card => card.id === layout.id).gtHiTech;
    assert.equal(hiTech.revision,layout.previousRevision);
    assert.equal(hiTech.render.power.height,layout.previousHeight);
    const reference = byId.get(layout.referencePanel).gtHiTech.render.power;
    assert.equal(byId.get(layout.backer).gtBacker.native.power.bounds[3],layout.nativePowerHeight);
    assert.ok(layout.nativePowerHeight > layout.previousHeight && layout.nativePowerHeight <= reference.height);
    hiTech.render.power.height = layout.height;
    assert.deepEqual(hiTech.render.power,reference);
    hiTech.revision = layout.revision;
  }
  assert.equal(patches.size,61);
  assert.equal(added.length,25);
  assert.deepEqual(catalog,[...previous.map(card => ({...card,...patches.get(card.id)})),...added]);
  assert.deepEqual(codeCardIds,[...previousArray('public/decks/code-card-ids.js'),...added.map(card => card.id)]);
  assert.equal(byId.size,catalog.length);
  assert.equal(new Set(codeCardIds).size,codeCardIds.length);
  for (const row of records) {
    const card = byId.get(row.id);
    assert.equal(catalogRoute(cardPath(card),catalog).card,card);
    assert.equal(finishDownload(card,'regular').href,row.downloadImage);
    if (row.foilImage) assert.equal(finishDownload(card,'foil').href,row.foilDownloadImage);
  }
  const promo = byId.get('super-17-p5-goku-the-martial-artist');
  assert.deepEqual(powerChart({id:promo.id}),promo.powerStages.toReversed());
});

// The resolver looks up both IDs in its own catalog. Keep the historical
// expectations pinned to their approved fronts and exercise production separately.
async function checkComposites(cards, system) {
  const current = cards === liveCatalog;
  const index = new Map(cards.map(card => [card.id,card]));
  const hiTechs = records.map(row => index.get(row.id)).filter(card => card.rarity === 'Hi-Tech');
  assert.equal(hiTechs.length,52);
  assert.deepEqual(hiTechs.filter(card => !card.gtHiTech).map(card => card.id),['baby-f1-broly']);
  const fronts = hiTechs.filter(card => card.gtHiTech);
  const backers = cards.filter(card => card.gtBacker);
  for (const card of fronts) {
    assert.equal(powerChart(card),null,card.id);
    let count = 0;
    for (const backer of backers) {
      const tokui = backer.gtBacker.style || '';
      if (!system.eligible(card,backer,tokui)) continue;
      const resolved = system.resolve(card,backer,tokui);
      assert.equal(resolved.card.id,card.id);
      assert.equal(resolved.card,card);
      assert.equal(resolved.backer,backer);
      assert.deepEqual(powerChart({...card,backerId:backer.id,powerLevels:resolved.powerLevels}),resolved.powerLevels);
      for (const [download,asset] of [[false,card.image],[true,card.downloadImage]]) {
        const size = download ? 'download' : 'display';
        const label = [current ? 'current' : 'reviewed',card.id,backer.id,size].join(' ');
        const svg = renderGTComposite(resolved,'data:image/webp;base64,AAAA',download);
        assert.match(svg,/<svg/,label);
        assert.match(svg,download ? /<svg [^>]*width="2120" height="2968"/ : /<svg [^>]*width="1060" height="1484"/,label);
        const url = new URL(system.imageURL(card,backer,tokui,download),'https://dragonballocg.com');
        assert.equal(url.pathname,'/api/cards/gt-composite',label);
        assert.equal(url.searchParams.get('hiTech'),card.id,label);
        assert.equal(url.searchParams.get('backer'),backer.id,label);
        assert.equal(url.searchParams.get('tokui'),tokui,label);
        assert.equal(url.searchParams.get('size'),size,label);
        const revision = asset.split('?v=')[1];
        assert.ok(revision,label);
        assert.ok(url.searchParams.get('v').endsWith('.' + revision),label);
        assert.equal(url.searchParams.get('v'),
          [GT_RENDERER_VERSION,card.gtHiTech.revision,backer.gtBacker.revision,revision].join('.'),label);

        // For each current front, pass both sizes through the real request handler
        // with its default resolver. Only the image byte fetch is substituted.
        if (current && count === 0) {
          let requested;
          const response = await gtCompositeRequest(new Request(url), {
            loadAsset: request => {
              requested = request.url;
              return new Response(new Uint8Array(3),{headers:{'Content-Type':'image/webp'}});
            }
          });
          assert.equal(requested,new URL(asset,url.origin).href,label);
          assert.equal(response.status,200,label);
          assert.equal(await response.text(),svg,label);
        }
      }
      count++;
    }
    assert.ok(count,card.id + ' has no compatible Backer');
  }
}

test('eligible reviewed Hi-Techs render with each compatible printed Backer', async () => {
  await checkComposites(catalog,createBackerSystem(catalog));
  await checkComposites(liveCatalog,gtBackers);
});

test('the combined export audit verifies every reviewed finish, size and editable source', () => {
  const output = execFileSync(process.env.ARTWORK_PYTHON || 'python3',
    ['tools/deployment/check-artwork-batch.py','--reviewed-exports',directory,
      '--before', 'tools/card-corrections/artwork-qc/integration-files.json',
      '--before', 'tools/card-corrections/solid-starbursts-161/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-unreleased-7-r02/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-50-r04/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-78/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-op60-r2/integration-files.json',
      '--before', 'tools/card-corrections/v3-score-z-gt-83/integration-files.json',
      '--before','tools/card-corrections/gt-inline-starburst/integration-files.json'],{encoding:'utf8'});
  assert.match(output,/Verified 61 card IDs, 228 lossless exports, 16 correction reports/);
});
