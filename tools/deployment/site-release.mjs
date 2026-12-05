import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateManifest } from './sync-card-assets.mjs';

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const digest = value => createHash('sha256').update(value).digest('hex');
const sha = value => /^[a-f0-9]{40}$/.test(value || '');

// Only reviewed site files can change without invalidating the artwork audit.
// Card data, images, native sources, core game/deck rules, tests, dependencies,
// build instructions and every unknown path remain part of the fingerprint.
export function isSiteFile(path) {
  if (path.startsWith('public/assets/')) return false;
  if (path.startsWith('public/') && /\.(?:html|css)$/.test(path)) return true;
  if (/^public\/(?:account|admin|forum|forums|mail)\/.*\.js$/.test(path)) return true;
  if (/^public\/(?:app|navigation(?:-design)?|load-recovery|arena-[a-z-]+)\.js$/.test(path)) return true;
  if (/^public\/decks\/(?:decks|gallery|deck-image)\.js$/.test(path)) return true;
  if (/^public\/cards\/(?:cards|finish-preference)\.js$/.test(path)) return true;
  if (/^src\/community\/.*\.js$/.test(path) || path === 'src/mail-receiver.js') return true;
  return path === 'README.md' || path.startsWith('docs/') && /\.md$/.test(path);
}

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
  return digest('site-audit-v1\0' + records.filter(r => !isSiteFile(r.path))
    .map(r => `${r.mode} ${r.type} ${r.oid}\t${r.path}\0`).sort().join(''));
}

export function validateAudit(audit, records) {
  if (audit?.schema !== 1 || !sha(audit.sourceCommit) ||
      audit.inputHash !== auditFingerprint(records) || !audit.cardBlobs ||
      audit.manifest?.sourceCommit !== audit.sourceCommit) throw new Error('Artwork audit does not match the current inputs');
  validateManifest(audit.manifest);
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

export async function saveAudit(root, manifestPath, output) {
  const { commit, records } = sourceRecords(root);
  const manifest = validateManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
  if (manifest.sourceCommit !== commit) throw new Error('Cannot certify a different source commit');
  const audit = { schema: 1, sourceCommit: commit, inputHash: auditFingerprint(records),
    cardBlobs: Object.fromEntries(records.filter(r => r.path.startsWith('public/assets/cards/')).map(r => [r.path.slice('public'.length), r.oid])), manifest };
  validateAudit(audit, records);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(audit) + '\n');
  return audit;
}

export async function releasePlan(root, auditPath, { forceFull = false } = {}) {
  const { commit, records } = sourceRecords(root);
  const inputHash = auditFingerprint(records);
  if (forceFull) return { mode: 'full', commit, inputHash, reason: 'A full audit was requested.' };
  try {
    const audit = JSON.parse(await readFile(auditPath, 'utf8'));
    validateAudit(audit, records);
    return { mode: 'site', commit, inputHash, auditedSource: audit.sourceCommit,
      reason: 'All artwork audit inputs and image Git objects match a successful full audit.' };
  } catch (error) {
    return { mode: 'full', commit, inputHash, reason: `Full audit required: ${error.message}` };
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

export function siteTests(script, artworkTests) {
  const tests = nodeTests(script);
  if (!Array.isArray(artworkTests) || !artworkTests.length || new Set(artworkTests).size !== artworkTests.length ||
      artworkTests.some(path => !tests.includes(path))) throw new Error('Review the artwork-only test registry');
  const excluded = new Set(artworkTests);
  // Newly registered tests run by default; omissions require an explicit review.
  const selected = tests.filter(path => !excluded.has(path));
  if (!selected.length) throw new Error('No application tests selected');
  return selected;
}

export async function withVerifiedImages(root, audit, run) {
  if (!audit) return run();
  validateAudit(audit, sourceRecords(root).records);
  // Existing game tests already verify images through this production manifest.
  // Expose the verified list temporarily without changing tracked source files.
  const directory = resolve(root, 'deployment');
  const path = resolve(directory, 'card-assets.json');
  await mkdir(directory, { recursive: true });
  await writeFile(path, JSON.stringify(audit.manifest) + '\n', { flag: 'wx' });
  try { return await run(); }
  finally {
    await unlink(path);
    await rmdir(directory).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
  }
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const [command, path, output] = process.argv.slice(2);
  if (command === 'key') {
    const { records } = sourceRecords(root);
    const inputHash = auditFingerprint(records);
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `key=verified-card-audit-v1-${inputHash}\n`);
    console.log(inputHash);
  } else if (command === 'plan') {
    const plan = await releasePlan(root, path, { forceFull: process.env.GITHUB_EVENT_NAME === 'schedule' || process.env.FULL_CARD_AUDIT === 'true' });
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `mode=${plan.mode}\n`);
    console.log(JSON.stringify(plan));
  } else if (command === 'record') {
    const audit = await saveAudit(root, path, output);
    console.log(`Saved artwork audit for ${Object.keys(audit.cardBlobs).length} image files.`);
  } else if (command === 'test') {
    const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
    const artwork = JSON.parse(await readFile(resolve(root, 'tools/deployment/artwork-tests.json'), 'utf8'));
    const tests = ['tests/site-pages.test.mjs', ...siteTests(pkg.scripts.test, artwork)];
    console.log(`Running all ${tests.length} application test files; unchanged artwork uses its verified audit.`);
    const audit = path ? JSON.parse(await readFile(path, 'utf8')) : undefined;
    await withVerifiedImages(root, audit, () => execFileSync(process.execPath, ['--test', ...tests], { cwd: root, stdio: 'inherit' }));
  } else throw new Error('Use key, plan <audit>, record <manifest> <audit>, or test');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
