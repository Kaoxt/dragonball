import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, mkdtemp, readFile, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateManifest } from './sync-card-assets.mjs';
import { addRestored, gitManifest, readRestored, registryPath } from './restored-score.mjs';

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const digest = value => createHash('sha256').update(value).digest('hex');
const sha = value => /^[a-f0-9]{40}$/.test(value || '');

// These UI suites execute on every site release. Keep the exact filenames here:
// artwork tests, fixtures, helpers and changes to the test command stay protected.
const siteRegressionTests = new Set([
  'tests/arena-card-view.test.js', 'tests/arena-play-motion.test.js',
  'tests/arena-shuffle-motion.test.js', 'tests/avatar-image.test.js',
  'tests/card-browser.test.js', 'tests/forum-editor.test.js',
  'tests/forum-news.test.js', 'tests/forum-sections.test.js', 'tests/load-recovery.test.js',
]);

// The Arena browser workflow also runs on changes to each of these specs.
const arenaPresentationSpecs = new Set([
  'tests/arena-experience.spec.js', 'tests/arena-hand.spec.js', 'tests/arena-mastery.spec.js',
  'tests/arena-powers.spec.js', 'tests/arena-surface.spec.js', 'tests/piles.spec.js',
]);

export function isSiteFile(path) {
  if (path === registryPath) return true;
  if (siteRegressionTests.has(path) || arenaPresentationSpecs.has(path)) return true;
  if (path === 'public/arena/battle-numerals.ttf' || /^public\/arena\/portrait-(?:dots|paint)\.svg$/.test(path)) return true;
  if (/^public\/arena\/portraits\/[a-z0-9-]+\.webp$/.test(path)) return true;
  if (/^public\/assets\/news\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.(?:webp|svg)$/.test(path)) return true;
  if (path.startsWith('public/assets/')) return false;
  // These six files only reproduce the News illustrations from finished card exports.
  if (/^tools\/card-corrections\/dbz-hi-tech-no-silhouettes\/news\/(?:original-(?:layout|decks|table)\.webp|(?:project-card|render(?:-theme)?)\.mjs)$/.test(path)) return true;
  if (path.startsWith('public/') && /\.(?:html|css)$/.test(path)) return true;
  if (/^public\/(?:account|admin|forum|forums|mail)\/.*\.js$/.test(path)) return true;
  if (/^public\/(?:app|home|navigation(?:-design)?|load-recovery|arena-[a-z-]+)\.js$/.test(path)) return true;
  if (/^public\/decks\/(?:decks|gallery|deck-image)\.js$/.test(path)) return true;
  if (/^public\/cards\/(?:cards|finish-preference)\.js$/.test(path)) return true;
  if (/^src\/community\/.*\.js$/.test(path) || path === 'src/mail-receiver.js') return true;
  return path === 'README.md' || path.startsWith('docs/') && /\.md$/.test(path);
}

const isSiteRecord = record => record.type === 'blob' && record.mode === '100644' && isSiteFile(record.path);

export function sourceRecords(root, source = 'HEAD') {
  const commit = git(root, ['rev-parse', `${source}^{commit}`]).trim();
  if (!sha(commit)) throw new Error('Invalid source commit');
  const records = git(root, ['ls-tree', '-r', '-z', commit]).split('\0').filter(Boolean).map(line => {
    const tab = line.indexOf('\t');
    const [mode, type, oid] = line.slice(0, tab).split(' ');
    return { mode, type, oid, path: line.slice(tab + 1) };
  });
  return { commit, records };
}

export function auditFingerprint(records) {
  const inputs = [];
  for (const record of records) {
    if (isSiteRecord(record)) {
      // Test content runs afresh. Adding or losing a suite still changes the proof.
      if (record.path.startsWith('tests/')) inputs.push(`ui-test\t${record.path}\0`);
      // The registry is independently checked against Git, the catalog and R2.
      if (record.path === registryPath) inputs.push(`registry\t${record.path}\0`);
    } else {
      inputs.push(`${record.mode} ${record.type} ${record.oid}\t${record.path}\0`);
    }
  }
  return digest('site-audit-v1\0' + inputs.sort().join(''));
}

export function validateAudit(audit, records) {
  if (audit?.schema !== 1 || !sha(audit.sourceCommit) ||
      audit.inputHash !== auditFingerprint(records) || !audit.cardBlobs ||
      audit.manifest?.sourceCommit !== audit.sourceCommit) throw new Error('Artwork audit does not match the current inputs');
  validateManifest(audit.manifest);
  if (audit.manifest.restored) throw new Error('Reusable artwork audits must contain only Git images');
  const cards = records.filter(r => r.path.startsWith('public/assets/cards/'));
  if (!cards.length || Object.keys(audit.cardBlobs).length !== cards.length ||
      Object.keys(audit.manifest.assets).length !== cards.length) throw new Error('Artwork audit has an incomplete image manifest');
  for (const record of cards) {
    const path = record.path.slice('public'.length);
    if (record.type !== 'blob' || !['100644', '100755'].includes(record.mode) ||
        audit.cardBlobs[path] !== record.oid || !Object.hasOwn(audit.manifest.assets, path)) {
      throw new Error(`Artwork audit image differs from Git: ${path}`);
    }
  }
  return audit.manifest.assets;
}

function makeAudit(manifest, { commit, records }) {
  if (manifest.sourceCommit !== commit) throw new Error('Cannot certify a different source commit');
  const audit = { schema: 1, sourceCommit: commit, inputHash: auditFingerprint(records),
    cardBlobs: Object.fromEntries(records.filter(r => r.path.startsWith('public/assets/cards/')).map(r => [r.path.slice('public'.length), r.oid])), manifest };
  validateAudit(audit, records);
  return audit;
}

async function writeAudit(audit, output) {
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(audit) + '\n');
  return audit;
}

export async function saveAudit(root, manifestPath, output) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const source = sourceRecords(root);
  return writeAudit(makeAudit(gitManifest(root, source.records, manifest), source), output);
}

function fetchSourceIfMissing(root, source) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  try { git(root, ['cat-file', '-e', source + '^{commit}']); }
  catch { git(root, ['fetch', '--quiet', '--no-write-fetch-head', '--no-tags', '--depth=1', '--filter=blob:none', 'origin', source]); }
}

// The workflow checks the live verification status of this exact production commit.
// An isolated News package can have a newer UI source than its audited card source.
export async function recoverProductionAudit(root, production, output) {
  if (!sha(production)) throw new Error('Expected a pinned production package');
  const marker = JSON.parse(git(root, ['show', production + ':public/release-version.json']));
  const manifest = validateManifest(JSON.parse(git(root, ['show', production + ':deployment/card-assets.json'])));
  if (marker.schema !== 1 || !sha(marker.source) || marker.cardSource !== manifest.sourceCommit) {
    throw new Error('Production release marker and image manifest disagree');
  }
  fetchSourceIfMissing(root, marker.cardSource);
  const audited = sourceRecords(root, marker.cardSource);
  const current = sourceRecords(root);
  if (auditFingerprint(audited.records) !== auditFingerprint(current.records)) return false;
  const audit = makeAudit(gitManifest(root, audited.records, manifest), audited);
  validateAudit(audit, current.records);
  await writeAudit(audit, output);
  return true;
}

async function verifyArtworkBatch(root, auditPath, previous, commit, records, inputHash) {
  if (!sha(previous?.sourceCommit) || previous.sourceCommit === commit ||
      !records.some(r => r.path === 'tools/card-corrections/v3-gt-published-art/active.json')) {
    throw new Error('No prior artwork-batch baseline.');
  }
  // A restore-key candidate is useful only after validation against its original Git tree.
  fetchSourceIfMissing(root, previous.sourceCommit);
  validateAudit(previous, sourceRecords(root, previous.sourceCommit).records);
  const temp = await mkdtemp(join(tmpdir(), 'checked-card-batch-'));
  try {
    const report = join(temp, 'changes.json');
    const verifier = fileURLToPath(new URL('./check-artwork-batch.py', import.meta.url));
    execFileSync(process.env.ARTWORK_PYTHON || 'python3', ['-I', verifier, previous.sourceCommit, commit, resolve(auditPath), report],
      {cwd: root, stdio: ['ignore','pipe','pipe'], timeout: 10 * 60 * 1000});
    const changed = JSON.parse(await readFile(report, 'utf8'));
    const cardBlobs = Object.fromEntries(records.filter(r => r.path.startsWith('public/assets/cards/')).map(r => [r.path.slice(6), r.oid]));
    const manifest = {...previous.manifest, sourceCommit: commit, assets: {...previous.manifest.assets, ...changed.assets}};
    const candidate = {schema: 1, sourceCommit: commit, inputHash, cardBlobs, manifest};
    validateAudit(candidate, records);
    const candidatePath = auditPath + '.candidate';
    await writeFile(candidatePath, JSON.stringify(candidate) + '\n');
    return {mode: 'batch', commit, inputHash, auditPath: candidatePath, auditedSource: previous.sourceCommit,
      count: changed.count, reason: 'Verified both image sizes, artwork bounds, native masters and catalog revisions for ' + changed.count + ' existing fronts.'};
  } finally {
    await rm(temp, {recursive: true, force: true});
  }
}

export async function releasePlan(root, auditPath, { forceFull = false } = {}) {
  const { commit, records } = sourceRecords(root);
  const inputHash = auditFingerprint(records);
  if (forceFull) return { mode: 'full', commit, inputHash, reason: 'A full audit was requested.' };
  try {
    const audit = JSON.parse(await readFile(auditPath, 'utf8'));
    if (audit.inputHash !== inputHash) return await verifyArtworkBatch(root, auditPath, audit, commit, records, inputHash);
    validateAudit(audit, records);
    return { mode: 'site', commit, inputHash, auditedSource: audit.sourceCommit, auditPath,
      reason: 'All artwork audit inputs and image Git objects match a successful audit.' };
  } catch (error) {
    const detail = error.stderr?.toString().trim().split('\n').pop() || error.message;
    return { mode: 'full', commit, inputHash, reason: 'Full audit required: ' + detail };
  }
}

export function nodeTests(script) {
  const match = /^node --test (.+) && python3 tools\/test_card_type_references\.py$/.exec(script || '');
  if (!match) throw new Error('Review the changed full-test command before using site checks');
  const tests = match[1].split(' ');
  if (tests.some(path => !/^tests\/[a-z0-9-]+\.test\.(?:js|mjs)$/.test(path)) || new Set(tests).size !== tests.length) {
    throw new Error('Review the changed full-test arguments before using site checks');
  }
  return tests;
}

export async function readArtworkTests() {
  const lists = await Promise.all(['artwork-tests.json', 'batch-test-sources.json'].map(async name =>
    JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))));
  if (!lists.every(Array.isArray)) throw new Error('Review the artwork-only test registry');
  return lists.flat();
}

function siteChecks(script, artworkTests, mode) {
  const tests = nodeTests(script);
  if (!['site', 'batch'].includes(mode)) throw new Error('Unknown site check mode');
  if (!Array.isArray(artworkTests) || !artworkTests.length) throw new Error('Review the artwork-only test registry');
  const registered = new Set();
  const excluded = new Set();
  const sources = new Set();
  for (const entry of artworkTests) {
    const path = typeof entry === 'string' ? entry : entry?.file;
    if (!tests.includes(path) || registered.has(path) || siteRegressionTests.has(path)) throw new Error('Review the artwork-only test registry');
    registered.add(path);
    if (typeof entry === 'string') {
      excluded.add(path);
      continue;
    }
    if (!Array.isArray(entry.batchSources) || !entry.batchSources.length ||
        entry.batchSources.some(pattern => typeof pattern !== 'string' || !/^\/(?:[a-zA-Z0-9_*.-]+\/)*[a-zA-Z0-9_*.-]+$/.test(pattern) || pattern.split('/').includes('..'))) {
      throw new Error('Review the batch source paths in the artwork-only test registry');
    }
    if (mode === 'site') excluded.add(path);
    else {
      for (const pattern of entry.batchSources) sources.add(pattern);
    }
  }
  // Newly registered tests run by default; omissions require an explicit review.
  const selected = tests.filter(path => !excluded.has(path));
  if (!selected.length) throw new Error('No application tests selected');
  return { tests: selected, sources: [...sources] };
}

export function siteTests(script, artworkTests, mode = 'batch') {
  return siteChecks(script, artworkTests, mode).tests;
}

export async function withVerifiedImages(root, audit, run) {
  if (!audit) return run();
  const { records } = sourceRecords(root);
  validateAudit(audit, records);
  const manifest = validateManifest(addRestored(audit.manifest, readRestored(root, records)));
  // Existing game tests already verify images through this production manifest.
  // Expose the verified list temporarily without changing tracked source files.
  const directory = resolve(root, 'deployment');
  const path = resolve(directory, 'card-assets.json');
  await mkdir(directory, { recursive: true });
  await writeFile(path, JSON.stringify(manifest) + '\n', { flag: 'wx' });
  try { return await run(); }
  finally {
    await unlink(path);
    await rmdir(directory).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
  }
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const [command, path, output] = process.argv.slice(2);
  if (command === 'site-paths') {
    if (!sha(path)) throw new Error('Expected a pinned source commit');
    const { records } = sourceRecords(process.cwd(), path);
    console.log(JSON.stringify(records.filter(isSiteRecord).map(record => record.path)));
  } else if (command === 'key') {
    const { records } = sourceRecords(root);
    const inputHash = auditFingerprint(records);
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `key=verified-card-audit-v1-${inputHash}\n`);
    console.log(inputHash);
  } else if (command === 'plan') {
    const plan = await releasePlan(root, path, { forceFull: process.env.GITHUB_EVENT_NAME === 'schedule' || process.env.FULL_CARD_AUDIT === 'true' });
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `mode=${plan.mode}\naudit_path=${plan.auditPath || ''}\n`);
    console.log(JSON.stringify(plan));
  } else if (command === 'record') {
    const audit = await saveAudit(root, path, output);
    console.log(`Saved artwork audit for ${Object.keys(audit.cardBlobs).length} image files.`);
  } else if (command === 'recover') {
    const recovered = await recoverProductionAudit(root, path, output);
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `recovered=${recovered}\n`);
    console.log(recovered ? 'Recovered the matching audit from verified production.' : 'Production has different artwork audit inputs.');
  } else if (command === 'test' || command === 'batch-sources') {
    const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
    const artwork = await readArtworkTests();
    const checks = siteChecks(pkg.scripts.test, artwork, command === 'batch-sources' ? 'batch' : output || 'batch');
    if (command === 'batch-sources') {
      for (const pattern of checks.sources) console.log(pattern);
      return;
    }
    if (output === 'site' && !path) throw new Error('Site-only test reuse requires a verified artwork manifest');
    const tests = ['tests/site-pages.test.mjs', ...checks.tests];
    console.log(`Running ${tests.length} test files with the verified artwork manifest.`);
    const audit = path ? JSON.parse(await readFile(path, 'utf8')) : undefined;
    await withVerifiedImages(root, audit, () => execFileSync(process.execPath, ['--test', ...tests], { cwd: root, stdio: 'inherit' }));
  } else throw new Error('Use key, plan <audit>, record <manifest> <audit>, recover <package> <audit>, batch-sources, or test <audit> <mode>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
