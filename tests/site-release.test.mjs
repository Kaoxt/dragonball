import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packageRelease } from '../tools/deployment/package-release.mjs';
import './upload-restored.test.mjs';
import { registryPath, restoredAssets } from '../tools/deployment/restored-score.mjs';
import { checkPackageSize } from '../tools/deployment/package-size.mjs';
import { auditFingerprint, isSiteFile, nodeTests, readArtworkTests, recoverProductionAudit, releasePlan, saveAudit, siteTests, sourceRecords, validateAudit, withVerifiedImages } from '../tools/deployment/site-release.mjs';

test('production packages up to and including 400 MiB are allowed', () => {
  const limit = 400 * 1024 * 1024;
  assert.doesNotThrow(() => checkPackageSize(limit));
  assert.throws(() => checkPackageSize(limit + 1), /exceeds 400 MiB/);
});

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'site-release-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const root = join(directory, 'source');
  await mkdir(root);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = async (path, value) => { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), value); };
  const files = {
    'public/decks/index.html': '<input id="deck-name">',
    'public/decks/decks-layout.css': 'input { width: 300px; }',
    'public/decks/gallery.js': 'export const cover = true;',
    'public/cards/catalog.js': 'export const catalog = [];',
    'public/assets/cards/a.webp': 'original display image bytes',
    'public/assets/cards/downloads/a.webp': 'original lossless download bytes',
    'tools/card-templates/card.svg': '<svg>original native artwork</svg>',
    'src/card-assets.js': 'export const cardAsset = () => {};',
    'tools/deployment/sync-card-assets.mjs': 'export const syncAssets = () => {};',
    'tools/deployment/verify-release.mjs': '// release verification',
    'tests/card-assets.test.js': '// card serving tests',
    'tests/deployment-assets.test.mjs': '// image storage tests',
    'tests/game.test.js': '// game tests',
    'tests/deck-code.test.js': '// deck code tests',
    'tests/card-pages.test.js': '// card page tests',
    'tests/card-browser.test.js': '// card browser tests',
    'tests/arena-card-view.test.js': '// Arena display tests',
    'tests/arena-experience.spec.js': '// Arena browser tests',
    'package.json': JSON.stringify({ name: 'fixture', scripts: {} }),
    'package-lock.json': '{}',
    'wrangler.jsonc': JSON.stringify({ assets: { run_worker_first: [] }, r2_buckets: [] }),
  };
  for (const [path, value] of Object.entries(files)) await write(path, value);
  git('init', '--quiet');
  const commit = () => { git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '-m', 'Fixture change'); return git('rev-parse', 'HEAD'); };
  const source = commit();
  const full = join(directory, 'full');
  await packageRelease(root, full, source);
  const auditPath = join(directory, 'audit.json');
  const audit = await saveAudit(root, join(full, 'deployment/card-assets.json'), auditPath);
  return { directory, root, source, full, auditPath, audit, git, write, commit };
}

test('packaging compacts only the catalog JSON and preserves text, order and nested data', async t => {
  const f = await fixture(t);
  const path = 'public/cards/catalog.js';
  const cards = [
    {id: '051', rules: 'One  space?\n“Two  spaces”', stages: [0, 100, 200]},
    {id: '052', native: {svg: '<path d="M 0  0"/>', power: null}},
  ];
  const source = 'export const catalog = ' + JSON.stringify(cards, null, 2) + ';\n';
  await f.write(path, source);
  const output = join(f.directory, 'compact');
  await packageRelease(f.root, output, f.commit());
  const packed = await readFile(join(output, path), 'utf8');
  assert.ok(packed.length < source.length);
  assert.equal(packed, 'export const catalog = ' + JSON.stringify(cards) + ';\n');
  assert.equal(await readFile(join(f.root, path), 'utf8'), source);
  await f.write(path, source + 'export const extra = 1;\n');
  await assert.rejects(packageRelease(f.root, join(f.directory, 'invalid'), f.commit()), SyntaxError);
});

test('the production catalog shares repeated outlines and reconstructs every original value', async t => {
  const f = await fixture(t);
  const path = 'public/cards/catalog.js';
  const outline = 'M0 0' + 'L1 2'.repeat(90);
  const cards = [
    { id: 'GT1', rules: `Keep "${outline}" and \\ exactly.`, native: { paths: [outline, outline] } },
    { id: 'GT2', [outline]: null, native: { d: outline }, rules: 'outlines[0]' },
  ];
  const source = 'export const catalog = ' + JSON.stringify(cards) + ';\n';
  await f.write(path, source);
  const output = join(f.directory, 'outlines');
  await packageRelease(f.root, output, f.commit());
  const packed = await readFile(join(output, path), 'utf8');
  assert.ok(packed.length < source.length);
  const { catalog } = await import('data:text/javascript;base64,' + Buffer.from(packed).toString('base64'));
  assert.deepEqual(catalog, cards);
});

test('a site update packages exact verified image hashes without reading image or native files', async t => {
  const f = await fixture(t);
  await f.write('public/decks/decks-layout.css', 'input { width: 220px; }');
  await f.write('public/decks/gallery.js', 'export const cover = false;');
  const newsImage = 'public/assets/news/alternate/decks.webp';
  await f.write(newsImage, 'reviewed News illustration');
  await f.write('public/assets/news/alternate/latest-news.svg', '<svg/>');
  await f.write('tools/card-corrections/dbz-hi-tech-no-silhouettes/news/render-theme.mjs', '// redraw News illustration');
  await f.write('public/cards/cards.js', '// search displayed card names');
  await f.write('tests/card-browser.test.js', '// verify the search results');
  await f.write('public/arena/battle-numerals.ttf', 'Arena display font');
  await f.write('tests/arena-card-view.test.js', '// verify the Arena display');
  await f.write('tests/arena-experience.spec.js', '// verify the Arena display in a browser');
  const source = f.commit();
  const plan = await releasePlan(f.root, f.auditPath);
  assert.equal(plan.mode, 'site');
  assert.equal(plan.auditedSource, f.source);
  await rm(join(f.root, 'public/assets/cards'), { recursive: true });
  await rm(join(f.root, 'tools/card-templates'), { recursive: true });
  const output = join(f.directory, 'site');
  const result = await packageRelease(f.root, output, source, { audit: f.audit });
  const manifest = JSON.parse(await readFile(join(output, 'deployment/card-assets.json')));
  assert.equal(manifest.sourceCommit, source);
  assert.deepEqual(manifest.assets, f.audit.manifest.assets);
  const runtime = JSON.parse(await readFile(join(output, 'src/card-assets-manifest.json')));
  assert.deepEqual(Object.keys(runtime),Object.keys(manifest.assets));
  for (const [path, {sha256,size,key}] of Object.entries(manifest.assets)) {
    assert.deepEqual(runtime[path],{sha256,size});
    assert.equal(key,`sha256/${runtime[path].sha256}.webp`);
  }
  assert.equal(await readFile(join(output, 'public/decks/decks-layout.css'), 'utf8'), 'input { width: 220px; }');
  assert.equal(await readFile(join(output, newsImage), 'utf8'), 'reviewed News illustration');
  assert.equal(result.cardFiles, 2);
  assert.equal(result.cardBytes, Object.values(manifest.assets).reduce((sum, a) => sum + a.size, 0));
  await assert.rejects(readFile(join(output, 'public/assets/cards/a.webp')), { code: 'ENOENT' });
});

test('artwork, card data, core rules, audit tooling, tests and unknown changes require a full audit', async t => {
  for (const path of ['public/assets/cards/a.webp', 'public/assets/cards/new.webp', 'public/cards/catalog.js',
    'public/cards/card-links.js', 'public/game.js', 'public/decks/store.js', 'public/decks/code-card-ids.js',
    'src/card-pages.js', 'tools/card-templates/card.svg', 'tools/card-corrections/evidence.json',
    '.github/workflows/security.yml', 'tools/deployment/site-release.mjs', 'package.json', 'package-lock.json',
    'public/assets/news/instructions.js', 'public/assets/newsletter/art.webp',
    'tools/card-corrections/dbz-hi-tech-no-silhouettes/news/release.json',
    'tests/card-assets.test.js', 'tests/card-dbz-hi-tech-backgrounds.test.js', 'tests/helpers/read-card-revision.js',
    'tests/unreviewed.test.js', 'public/arena/portraits/unknown.js', 'unreviewed/new-file.js']) {
    await t.test(path, async t => {
      const f = await fixture(t);
      await f.write(path, 'changed protected input');
      const source = f.commit();
      assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full');
      await assert.rejects(packageRelease(f.root, join(f.directory, 'rejected'), source, { audit: f.audit }), /audit does not match/);
    });
  }
});

test('missing, malformed and explicitly bypassed cached audits fall back to full checks', async t => {
  const f = await fixture(t);
  assert.equal((await releasePlan(f.root, join(f.directory, 'absent.json'))).mode, 'full');
  assert.equal((await releasePlan(f.root, f.auditPath, { forceFull: true })).mode, 'full');
  await writeFile(f.auditPath, '{broken');
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full');
});

test('an evicted proof can be recovered only for the verified package’s exact card inputs', async t => {
  const f = await fixture(t);
  const branch = f.git('branch', '--show-current');
  f.git('switch', '-c', 'production-fixture');
  const marker = {schema: 1, source: 'a'.repeat(40), cardSource: f.source};
  await f.write('public/release-version.json', JSON.stringify(marker));
  await f.write('deployment/card-assets.json', JSON.stringify(f.audit.manifest));
  const production = f.commit();
  await f.write('public/release-version.json', JSON.stringify({...marker, cardSource: marker.source}));
  const wrongMarker = f.commit();
  f.git('switch', branch);
  await f.write('tests/card-browser.test.js', '// search regression');
  f.commit();
  const recovered = join(f.directory, 'recovered', 'audit.json');
  assert.equal(await recoverProductionAudit(f.root, production, recovered), true);
  assert.deepEqual(JSON.parse(await readFile(recovered)), f.audit);
  assert.equal((await releasePlan(f.root, recovered)).mode, 'site');
  await assert.rejects(recoverProductionAudit(f.root, wrongMarker, recovered), /disagree/);
  await f.write('public/assets/cards/a.webp', 'changed front');
  f.commit();
  assert.equal(await recoverProductionAudit(f.root, production, recovered), false);
  assert.deepEqual(JSON.parse(await readFile(recovered)), f.audit, 'keep a restored batch baseline on a miss');
  assert.equal((await releasePlan(f.root, recovered)).mode, 'full');
});

test('image membership and Git blob checks reject incomplete or mismatched audit metadata', async t => {
  const f = await fixture(t), { records } = sourceRecords(f.root);
  for (const mutate of [
    audit => { delete audit.manifest.assets['/assets/cards/a.webp']; },
    audit => { delete audit.cardBlobs['/assets/cards/a.webp']; },
    audit => { audit.cardBlobs['/assets/cards/a.webp'] = 'a'.repeat(40); },
    audit => { audit.manifest.assets['/assets/cards/a.webp'].sha256 = 'invalid'; },
    audit => { audit.manifest.sourceCommit = 'b'.repeat(40); },
    audit => { audit.manifest.assets['/assets/cards/untracked.webp'] = audit.manifest.assets['/assets/cards/a.webp']; },
  ]) {
    const audit = structuredClone(f.audit); mutate(audit);
    assert.throws(() => validateAudit(audit, records));
  }
});

test('R2 additions preserve the audited Git inventory and publish both resolutions without a Git image', async t => {
  const f = await fixture(t);
  const id = 'saiyan-201-test';
  const pair = { id, display: { sha256: '1'.repeat(64), size: 101 }, download: { sha256: '2'.repeat(64), size: 202 } };
  const later = { id: 'frieza-125-test', display: { sha256: '3'.repeat(64), size: 303 }, download: { sha256: '4'.repeat(64), size: 404 } };
  const catalog = [pair, later].map(({id}) => ({id, image: '/assets/cards/a.webp', downloadImage: '/assets/cards/downloads/a.webp'}));
  await f.write('public/cards/catalog.js', 'export const catalog = ' + JSON.stringify(catalog) + ';');
  await f.write('public/cards/card-view.js', 'const extraRestorations=new Set([]);');
  const register = cards => f.write(registryPath, JSON.stringify({ schema: 1, cards }));
  await register([pair]);
  const first = join(f.directory, 'first');
  await packageRelease(f.root, first, f.commit());
  const path = 'deployment/card-assets.json';
  const audit = await saveAudit(f.root, join(first, path), f.auditPath);
  assert.deepEqual(audit.manifest.assets, f.audit.manifest.assets);
  assert.equal(audit.manifest.restored, undefined);
  const branch = f.git('branch', '--show-current');
  f.git('switch', '-c', 'deployed');
  await f.write(path, await readFile(join(first, path)));
  await f.write('public/release-version.json', await readFile(join(first, 'public/release-version.json')));
  const deployed = f.commit();
  f.git('switch', branch);
  await register([pair, later]);
  const source = f.commit();
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'site');
  const recovered = join(f.directory, 'recovered.json');
  assert.equal(await recoverProductionAudit(f.root, deployed, recovered), true);
  assert.deepEqual(JSON.parse(await readFile(recovered)), audit);
  const additions = restoredAssets({ schema: 1, cards: [pair, later] });
  await withVerifiedImages(f.root, audit, async () => {
    const images = JSON.parse(await readFile(join(f.root, path)));
    assert.deepEqual(images.assets, { ...audit.manifest.assets, ...additions });
  });
  // An uncommitted registry must not enter the package.
  await register([pair]);
  const output = join(f.directory, 'second');
  await packageRelease(f.root, output, source, { audit });
  const release = JSON.parse(await readFile(join(output, path)));
  assert.deepEqual(release.assets, { ...audit.manifest.assets, ...additions });
  assert.deepEqual(release.restored, Object.keys(additions));
  assert.equal(await readFile(join(output, 'public/cards/card-view.js'), 'utf8'),
    'const extraRestorations=new Set(' + JSON.stringify([id, later.id]) + ');');
  await assert.rejects(readFile(join(output, 'public/assets/cards/restored/' + id + '.webp')), { code: 'ENOENT' });
  release.assets[release.restored[0]].size++;
  await f.write(path, JSON.stringify(release));
  await assert.rejects(saveAudit(f.root, join(f.root, path), recovered), /differs/);
});

test('the restored registry rejects unsafe, incomplete, unknown and conflicting images', async t => {
  const f = await fixture(t);
  const row = { id: 'example', display: { sha256: '1'.repeat(64), size: 123 }, download: { sha256: '2'.repeat(64), size: 345 } };
  for (const cards of [[row, row], [{ ...row, id: '../bad' }], [{ ...row, download: null }],
    [{ ...row, key: 'unrelated' }], [{ ...row, display: { ...row.display, size: 0 } }]]) {
    assert.throws(() => restoredAssets({ schema: 1, cards }));
  }
  await f.write(registryPath, JSON.stringify({ schema: 1, cards: [row] }));
  await assert.rejects(packageRelease(f.root, join(f.directory, 'unknown'), f.commit()), /Unrecognized/);
  await f.write('public/cards/catalog.js', 'export const catalog = [{"id":"example","image":"a","downloadImage":"b"}];');
  await f.write('public/assets/cards/restored/example.webp', 'unverified changes');
  await assert.rejects(packageRelease(f.root, join(f.directory, 'collision'), f.commit()), /differs from audited Git image/);
});

test('valid image reuse still rejects dirty runtime files and incorrect source certification', async t => {
  const f = await fixture(t);
  await f.write('public/decks/index.html', 'uncommitted page');
  await assert.rejects(packageRelease(f.root, join(f.directory, 'dirty'), f.source, { audit: f.audit }), /Uncommitted or mismatched source/);
  f.commit();
  await assert.rejects(saveAudit(f.root, join(f.full, 'deployment/card-assets.json'), join(f.directory, 'wrong.json')), /different source commit/);
});

test('input fingerprints include deletions and modes and do not depend on record order', async t => {
  const f = await fixture(t), { records } = sourceRecords(f.root);
  assert.equal(auditFingerprint(records), auditFingerprint([...records].reverse()));
  const changed = structuredClone(records);
  changed.find(r => r.path === 'public/assets/cards/a.webp').mode = '100755';
  assert.notEqual(auditFingerprint(records), auditFingerprint(changed));
  assert.notEqual(auditFingerprint(records), auditFingerprint(records.filter(r => r.path !== 'public/cards/catalog.js')));
  assert.notEqual(auditFingerprint(records), auditFingerprint(records.filter(r => r.path !== 'tests/card-browser.test.js')));
  const changedSuite = records.map(r => r.path === 'tests/card-browser.test.js' ? {...r, mode: '120000'} : r);
  assert.notEqual(auditFingerprint(changedSuite), auditFingerprint(records));
  assert.equal(isSiteFile('public/assets/cards/unusual.css'), false);
  const image = { path: 'public/assets/news/banner.webp', mode: '100644', type: 'blob', oid: 'a'.repeat(40) };
  const original = auditFingerprint(records);
  assert.equal(auditFingerprint([...records, image]), original);
  for (const mode of ['100755', '120000', '160000']) {
    assert.notEqual(auditFingerprint([...records, { ...image, mode }]), original);
  }
});

test('application checks include new tests by default and reject unreviewed test commands', () => {
  const script = 'node --test tests/card-art.test.js tests/game.test.js tests/new-feature.test.mjs && python3 tools/test_card_type_references.py';
  assert.deepEqual(siteTests(script, ['tests/card-art.test.js']), ['tests/game.test.js', 'tests/new-feature.test.mjs']);
  assert.throws(() => siteTests(script, ['tests/missing.test.js']), /registry/);
  assert.throws(() => siteTests(script, ['tests/card-art.test.js', 'tests/card-art.test.js']), /registry/);
  const requiresOriginals = { file: 'tests/card-art.test.js', batchSources: ['/public/assets/cards/front.webp'] };
  assert.deepEqual(siteTests(script, [requiresOriginals], 'site'), ['tests/game.test.js', 'tests/new-feature.test.mjs']);
  assert.deepEqual(siteTests(script, [requiresOriginals], 'batch'), nodeTests(script));
  assert.throws(() => siteTests(script, [{ ...requiresOriginals, batchSources: ['../untracked'] }]), /source paths/);
  assert.throws(() => siteTests(script, ['tests/card-art.test.js', requiresOriginals]), /registry/);
  for (const command of [script + ' && echo unsafe', script.replace('tests/game.test.js', '--test-name-pattern=skip'), 'node --test']) {
    assert.throws(() => nodeTests(command), /Review/);
  }
});

test('the checked-in registry retains every application suite', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
  const artwork = await readArtworkTests();
  const uiTests = (await readdir(new URL('./', import.meta.url))).map(name => 'tests/' + name).filter(isSiteFile);
  const browserConfig = await readFile(new URL('./arena-damage.config.js', import.meta.url), 'utf8');
  const browserSpecs = new Set(Array.from(browserConfig.matchAll(/['"]([\w-]+\.spec\.js)['"]/g), match => 'tests/' + match[1]));
  for (const path of uiTests.filter(path => path.endsWith('.spec.js'))) {
    assert.ok(browserSpecs.has(path), path);
  }
  for (const mode of ['site', 'batch']) {
    const selected = siteTests(pkg.scripts.test, artwork, mode);
    for (const path of uiTests.filter(path => path.endsWith('.test.js'))) assert.ok(selected.includes(path), path);
    assert.throws(() => siteTests(pkg.scripts.test, [...artwork, 'tests/card-browser.test.js'], mode), /registry/);
    for (const path of ['tests/game.test.js', 'tests/community.test.js', 'tests/card-browser.test.js', 'tests/deck-builder.test.js', 'tests/deployment-assets.test.mjs']) {
      assert.ok(selected.includes(path), path);
    }
    assert.equal(selected.includes('tests/card-dbz-hi-tech-backgrounds.test.js'), mode === 'batch');
  }
});

test('application tests receive the verified production image list and failures clean it up', async t => {
  const f = await fixture(t);
  const path = join(f.root, 'deployment/card-assets.json');
  await assert.rejects(withVerifiedImages(f.root, f.audit, async () => {
    assert.deepEqual(JSON.parse(await readFile(path)), f.audit.manifest);
    throw new Error('intentional test failure');
  }), /intentional test failure/);
  await assert.rejects(readFile(path), { code: 'ENOENT' });
  assert.equal(f.git('status', '--porcelain'), '');
});

test('verification never overwrites an existing local deployment manifest', async t => {
  const f = await fixture(t);
  await f.write('deployment/card-assets.json', 'existing local file');
  await assert.rejects(withVerifiedImages(f.root, f.audit, () => assert.fail('must not run')), { code: 'EEXIST' });
  assert.equal(await readFile(join(f.root, 'deployment/card-assets.json'), 'utf8'), 'existing local file');
});

const artworkCheckout = fileURLToPath(new URL('../tools/deployment/checkout-artwork.py', import.meta.url));
const command = (cwd, executable, args) => execFileSync(executable, args, {
  cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});

test('full artwork checkouts reuse exact blobs and fetch changed files from a pinned revision', async t => {
  const f = await fixture(t);
  f.git('config', 'uploadpack.allowFilter', 'true');
  f.git('config', 'uploadpack.allowAnySHA1InWant', 'true');
  const discarded = 'public/assets/cards/old.webp';
  await f.write(discarded, 'removed image');
  f.commit();
  const pack = join(f.directory, 'images.pack');
  assert.match(command(f.root, 'python3', [artworkCheckout, 'seed', pack]), /Saved 3 unique image blobs/);
  await f.write('public/assets/cards/a.webp', 'changed display bytes');
  await f.write('public/assets/cards/new.webp', 'new card image');
  await f.write('tools/card-templates/card.svg', '<svg>updated native master</svg>');
  await rm(join(f.root, discarded));
  const head = f.commit();

  const sparse = name => {
    const target = join(f.directory, name);
    command(f.directory, 'git', ['clone', '--quiet', '--depth=1', '--sparse', '--filter=blob:none',
      pathToFileURL(f.root).href, target]);
    return target;
  };
  const invalid = join(f.directory, 'broken.pack');
  await writeFile(invalid, 'incomplete optional cache');
  for (const [name, source, expected] of [
    ['warm', pack, /Reused 1 current objects?/],
    ['cold', join(f.directory, 'absent.pack'), /Fetching \d+ missing Git objects/],
    ['damaged', invalid, /Image source cache unavailable/],
  ]) {
    const checkout = sparse(name);
    const log = command(checkout, 'python3', [artworkCheckout, 'checkout', source]);
    assert.match(log, expected);
    assert.doesNotMatch(log, /Retrying with the complete pinned source/);
    assert.equal(command(checkout, 'git', ['rev-parse', 'HEAD']).trim(), head);
    assert.equal(command(checkout, 'git', ['status', '--porcelain']), '');
    assert.equal(await readFile(join(checkout, 'public/assets/cards/a.webp'), 'utf8'), 'changed display bytes');
    assert.equal(await readFile(join(checkout, 'public/assets/cards/downloads/a.webp'), 'utf8'), 'original lossless download bytes');
    assert.equal(await readFile(join(checkout, 'public/assets/cards/new.webp'), 'utf8'), 'new card image');
    assert.equal(await readFile(join(checkout, 'tools/card-templates/card.svg'), 'utf8'), '<svg>updated native master</svg>');
    await assert.rejects(readFile(join(checkout, discarded)), { code: 'ENOENT' });
  }
  const offline = sparse('offline');
  command(offline, 'git', ['remote', 'set-url', 'origin', join(f.directory, 'missing-origin')]);
  assert.throws(() => command(offline, 'python3', [artworkCheckout, 'checkout', pack]));

  const retry = sparse('fallback');
  const bin = join(f.directory, 'fixture-bin');
  await mkdir(bin);
  // Model a remote that refuses individual objects but serves a pinned full fetch.
  await writeFile(join(bin, 'git'), [
    '#!/bin/sh', 'for arg do', '  if [ "$arg" = "--stdin" ]; then exit 1; fi', 'done',
    'PATH="$ARTWORK_TEST_GIT_PATH" exec git "$@"', '',
  ].join('\n'), { mode: 0o755 });
  const fallback = execFileSync('python3', [artworkCheckout, 'checkout', pack], {
    cwd: retry, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ARTWORK_TEST_GIT_PATH: process.env.PATH, PATH: bin + ':' + process.env.PATH },
  });
  assert.match(fallback, /Retrying with the complete pinned source/);
  assert.equal(command(retry, 'git', ['rev-parse', 'HEAD']).trim(), head);
  assert.equal(command(retry, 'git', ['status', '--porcelain']), '');
  assert.equal(await readFile(join(retry, 'public/assets/cards/a.webp'), 'utf8'), 'changed display bytes');
});

test('the source cache is size bounded and only stores unique published WebP blobs', async t => {
  const f = await fixture(t);
  await f.write('public/assets/cards/other.webp', 'original display image bytes');
  await f.write('public/assets/cards/notes.txt', 'small');
  f.commit();
  const pack = join(f.directory, 'bounded.pack');
  const script = 'import pathlib,runpy,sys; runpy.run_path(sys.argv[1])["write_image_pack"](pathlib.Path(sys.argv[2]), int(sys.argv[3]))';
  const size = Buffer.byteLength('original display image bytes');
  assert.match(command(f.root, 'python3', ['-c', script, artworkCheckout, pack, String(size)]), /Saved 1 unique image blobs/);
  command(f.root, 'git', ['index-pack', pack]);
  const indexed = command(f.root, 'git', ['verify-pack', '-v', join(f.directory, 'bounded.idx')]);
  const blobs = [...indexed.matchAll(/^([0-9a-f]{40}) blob /gm)].map(match => match[1]);
  assert.deepEqual(blobs, [f.git('rev-parse', 'HEAD:public/assets/cards/a.webp')]);
});

test('a small verified art correction reuses untouched images and keeps its cache isolated until publication', async t => {
  const f = await fixture(t);
  const {createHash} = await import('node:crypto');
  const hash = data => createHash('sha256').update(data).digest('hex');
  const samples = join(f.directory,'image-samples');
  await mkdir(samples);
  execFileSync(process.env.ARTWORK_PYTHON || 'python3',['-I','-c',[
    'from PIL import Image',
    'from pathlib import Path',
    'import sys',
    'root=Path(sys.argv[1])',
    'for scale in (1,2):',
    ' im=Image.new("RGB",(1060*scale,1484*scale),"white")',
    ' im.save(root/f"before{scale}.webp",lossless=True,method=0)',
    ' im.paste((1,2,3),(20*scale,200*scale,30*scale,210*scale))',
    ' im.save(root/f"after{scale}.webp",lossless=True,method=0)',
    'Image.new("RGB",(4,4),"red").save(root/"native.png")',
  ].join('\n'),samples]);
  const id='baby-999-fixture';
  const arch='tools/card-corrections/v3-gt-published-art';
  const active=arch+'/active.json', history=arch+'/integration-files.json';
  const catalog='public/cards/catalog.js';
  const canonical='tools/card-templates/v3/fixture/native/masters/'+id+'.svg';
  const source='tools/card-templates/v3/fixture/native/assets/art.png';
  const master=arch+'-02/native/masters/'+id+'.svg';
  const newArt=arch+'-02/native/art/'+id+'.png';
  const art=await readFile(join(samples,'native.png'));
  const svg=href=>'<svg xmlns="http://www.w3.org/2000/svg"><text>Printed power</text><image id="card-illustration" x="14" y="146" width="1033" height="706" href="'+href+'"/></svg>';
  await f.write(canonical,svg('../assets/art.png'));
  await f.write(source,art);
  await f.write(active,'[]'); await f.write(history,'[]');
  for(const range of ['001-050','051-100']) await f.write('public/cards/super-17-'+range+'-artwork-variants.json','{"cards":[]}');
  const row={id,set:'Baby Saga',rules:'Draw one card.'};
  const baseData=new Map(), nextData=new Map(), exports=[];
  for(const [field,scale,sub] of [['image',1,''],['downloadImage',2,'downloads/']]){
    const path='public/assets/cards/'+sub+id+'.webp';
    const old=await readFile(join(samples,'before'+scale+'.webp')), fresh=await readFile(join(samples,'after'+scale+'.webp'));
    baseData.set(path,old); nextData.set(path,fresh); await f.write(path,old);
    exports.push({field,path,previous:hash(old),sha256:hash(fresh),bytes:fresh.length,width:1060*scale,height:1484*scale,
      bounds:[20*scale,200*scale,30*scale,210*scale],changedPixels:100*scale*scale,changedOutsideIllustration:0});
    row[field]=path.slice(6)+'?v='+hash(old).slice(0,12);
  }
  const catalogText=()=>Buffer.from('export const catalog = '+JSON.stringify([row])+';\n');
  baseData.set(catalog,catalogText());await f.write(catalog,catalogText());
  const base=f.commit(), output=join(f.directory,'baseline-package');
  await packageRelease(f.root,output,base);
  const trusted=await saveAudit(f.root,join(output,'deployment/card-assets.json'),f.auditPath);
  for(const e of exports)row[e.field]=e.path.slice(6)+'?v='+e.sha256.slice(0,12);
  nextData.set(catalog,catalogText());
  const snapshots=[];
  for(const [path,old] of baseData){
    const name=arch+'/history/'+hash(old)+'.'+path.split('.').pop(), next=nextData.get(path);
    await f.write(name,old);await f.write(path,next);
    snapshots.push({path,before_file:name,before_encoding:'raw',before_sha256:hash(old),after_sha256:hash(next)});
  }
  const entry={id,set:'Baby Saga',batch:2,master,illustration:newArt,nativeArtSha256:hash(art),exports};
  await f.write(history,JSON.stringify(snapshots));await f.write(active,JSON.stringify([entry]));
  await f.write(master,svg('../art/'+id+'.png'));await f.write(newArt,art);
  f.commit();
  assert.equal((await releasePlan(f.root,f.auditPath)).mode,'batch');
  await f.write('public/assets/news/alternate/decks.webp','updated News illustration');
  await f.write('public/decks/index.html','<input id="deck-name" required>');
  const head=f.commit();
  const plan=await releasePlan(f.root,f.auditPath);
  assert.equal(plan.mode,'batch',plan.reason);assert.equal(plan.count,1);
  assert.deepEqual(JSON.parse(await readFile(f.auditPath)),trusted);
  const candidate=JSON.parse(await readFile(plan.auditPath));
  await packageRelease(f.root,join(f.directory,'incremental-package'),head,{audit:candidate});
  await packageRelease(f.root,join(f.directory,'complete-package'),head);
  const manifest=async folder=>JSON.parse(await readFile(join(f.directory,folder,'deployment/card-assets.json')));
  assert.deepEqual(await manifest('incremental-package'),await manifest('complete-package'));
  assert.deepEqual(candidate.manifest.assets['/assets/cards/a.webp'],trusted.manifest.assets['/assets/cards/a.webp']);
  const cases=[
    [master,svg('../art/'+id+'.png').replace('Printed power','Modified power')],
    [catalog,catalogText().toString().replace('Draw one card','Draw five cards')],
    [history,JSON.stringify(snapshots.slice(1))],
    [snapshots[0].before_file,'different historical image'],
    [active,JSON.stringify([{...entry,exports:exports.slice(1)}])],
    [active,JSON.stringify([{...entry,exports:exports.map(e=>({...e,changedPixels:e.changedPixels+1}))}])],
    ['public/game.js','unrelated game rule'],
  ];
  for(const [path,bad] of cases){
    f.git('reset','--hard',head);await f.write(path,bad);f.commit();
    const rejected=await releasePlan(f.root,f.auditPath);assert.equal(rejected.mode,'full',path);
  }
});

test('historical checks share the same immutable read within one lookup and reread on the next lookup', async () => {
  const {revisionReader,withRevisionSnapshot}=await import('./helpers/read-card-revision.js');
  let calls=0;
  const read=revisionReader([],()=>Buffer.from(String(++calls)));
  withRevisionSnapshot(()=>{
    assert.equal(read('/card').toString(),'1');
    withRevisionSnapshot(()=>assert.equal(read('/card').toString(),'1'));
    assert.equal(read('/card').toString(),'1');
  });
  assert.equal(read('/card').toString(),'2');
  assert.throws(()=>withRevisionSnapshot(()=>{read('/card');throw Error('invalid historical bytes');}),/invalid historical bytes/);
  assert.equal(read('/card').toString(),'4');
});
