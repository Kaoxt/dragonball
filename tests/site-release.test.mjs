import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { packageRelease } from '../tools/deployment/package-release.mjs';
import { auditFingerprint, isSiteFile, nodeTests, releasePlan, saveAudit, siteTests, sourceRecords, validateAudit, withVerifiedImages } from '../tools/deployment/site-release.mjs';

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

test('a site update packages exact verified image hashes without reading image or native files', async t => {
  const f = await fixture(t);
  await f.write('public/decks/decks-layout.css', 'input { width: 220px; }');
  await f.write('public/decks/gallery.js', 'export const cover = false;');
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
  assert.deepEqual(JSON.parse(await readFile(join(output, 'src/card-assets-manifest.json'))), manifest.assets);
  assert.equal(await readFile(join(output, 'public/decks/decks-layout.css'), 'utf8'), 'input { width: 220px; }');
  assert.equal(result.cardFiles, 2);
  assert.equal(result.cardBytes, Object.values(manifest.assets).reduce((sum, a) => sum + a.size, 0));
  await assert.rejects(readFile(join(output, 'public/assets/cards/a.webp')), { code: 'ENOENT' });
});

test('artwork, card data, core rules, audit tooling, tests and unknown changes require a full audit', async t => {
  for (const path of ['public/assets/cards/a.webp', 'public/assets/cards/new.webp', 'public/cards/catalog.js',
    'public/cards/card-links.js', 'public/game.js', 'public/decks/store.js', 'public/decks/code-card-ids.js',
    'src/card-pages.js', 'tools/card-templates/card.svg', 'tools/card-corrections/evidence.json',
    '.github/workflows/security.yml', 'tools/deployment/site-release.mjs', 'package.json', 'package-lock.json',
    'tests/card-assets.test.js', 'unreviewed/new-file.js']) {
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
  assert.equal(isSiteFile('public/assets/cards/unusual.css'), false);
});

test('application checks include new tests by default and reject unreviewed test commands', () => {
  const script = 'node --test tests/card-art.test.js tests/game.test.js tests/new-feature.test.mjs && python3 tools/test_card_type_references.py';
  assert.deepEqual(siteTests(script, ['tests/card-art.test.js']), ['tests/game.test.js', 'tests/new-feature.test.mjs']);
  assert.throws(() => siteTests(script, ['tests/missing.test.js']), /registry/);
  assert.throws(() => siteTests(script, ['tests/card-art.test.js', 'tests/card-art.test.js']), /registry/);
  for (const command of [script + ' && echo unsafe', script.replace('tests/game.test.js', '--test-name-pattern=skip'), 'node --test']) {
    assert.throws(() => nodeTests(command), /Review/);
  }
});

test('the checked-in registry retains every application suite and registers these release checks', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
  const artwork = JSON.parse(await readFile(new URL('../tools/deployment/artwork-tests.json', import.meta.url)));
  const selected = siteTests(pkg.scripts.test, artwork);
  for (const path of ['tests/site-release.test.mjs', 'tests/game.test.js', 'tests/community.test.js', 'tests/card-browser.test.js', 'tests/deck-builder.test.js', 'tests/deployment-assets.test.mjs']) {
    assert.ok(selected.includes(path), path);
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
