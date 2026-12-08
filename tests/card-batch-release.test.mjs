import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, copyFile, chmod } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { releasePlan, saveAudit } from '../tools/deployment/site-release.mjs';
import { packageRelease } from '../tools/deployment/package-release.mjs';
import { revisionReader } from './helpers/read-card-revision.js';
import instructions from '../tools/deployment/card-batch-instructions-history.json' with {type:'json'};

const verifier = fileURLToPath(new URL('../tools/deployment/card_batches.py', import.meta.url));
const historyHelper = fileURLToPath(new URL('./helpers/pre-card-batches.js', import.meta.url));
const python = process.env.ARTWORK_PYTHON || 'python3';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cmd = (cwd, command, args) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const catalogPath = 'public/cards/catalog.js', idsPath = 'public/decks/code-card-ids.js';
const indexPath = 'tools/card-batches/index.json';
const dataModule = (name, data) => `export const ${name} = ${JSON.stringify(data)};\n`;
const parseModule = text => JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));

test('new publishing instructions retain the exact file used by historical audits', async () => {
  const current = await readFile(new URL('../AGENTS.md', import.meta.url));
  const historical = revisionReader(instructions)(new URL('../AGENTS.md', import.meta.url));
  assert.equal(instructions.length, 1);
  assert.equal(instructions[0].path, 'AGENTS.md');
  assert.equal(hash(historical), 'f96de43644d694ef1b1aeaa54612c49ae5a7b420c1a46086e7776bc116bc1731');
  assert.notDeepEqual(historical, current);
  assert.match(current.toString(), /card_batches\.py prepare/);
  assert.ok(current.subarray(current.length - historical.length).equals(historical), 'existing instructions remain byte-identical');
  assert.throws(() => revisionReader(instructions, () => Buffer.from('unrecorded edit'))(new URL('../AGENTS.md', import.meta.url)), /AGENTS\.md/);
});

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'new-card-batch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'source');
  await mkdir(root);
  const write = async (path, data) => { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), data); };
  const git = (...args) => cmd(root, 'git', args).trim();
  git('init', '--quiet');
  const commit = () => { git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '-m', 'Fixture'); return git('rev-parse', 'HEAD'); };
  const oldCard = { id: 'old-001-card', set: 'Old Saga', number: '1', name: 'Verified old card', rules: 'Original power.' };
  for (const [path, data] of Object.entries({
    [catalogPath]: dataModule('catalog', [oldCard]),
    [idsPath]: dataModule('codeCardIds', [oldCard.id]),
    [indexPath]: '[]\n',
    'public/assets/cards/old.webp': 'verified old display bytes that must not be downloaded',
    'public/assets/cards/downloads/old.webp': 'verified old download bytes that must not be downloaded',
    'tools/card-templates/old.svg': '<svg>unchanged historical source</svg>',
    'src/card-assets.js': 'export const asset = true;',
    'public/game.js': 'export const game = true;',
    'tools/deployment/sync-card-assets.mjs': '// deployment tool',
    'tools/deployment/verify-release.mjs': '// release verification',
    'tests/card-assets.test.js': '// test',
    'tests/deployment-assets.test.mjs': '// test',
    'tests/game.test.js': '// test',
    'tests/deck-code.test.js': '// test',
    'tests/card-pages.test.js': '// test',
    'package.json': JSON.stringify({ type: 'module', scripts: {} }),
    'package-lock.json': '{}',
    'wrangler.jsonc': JSON.stringify({ assets: { run_worker_first: [] }, r2_buckets: [] }),
  })) await write(path, data);
  await mkdir(join(root, 'tests/helpers'), { recursive: true });
  await copyFile(historyHelper, join(root, 'tests/helpers/pre-card-batches.js'));
  const base = commit(), output = join(dir, 'base-package'), auditPath = join(dir, 'audit.json');
  await packageRelease(root, output, base);
  const audit = await saveAudit(root, join(output, 'deployment/card-assets.json'), auditPath);
  const samples = join(dir, 'samples');
  await mkdir(samples);
  cmd(root, python, ['-I', '-c', [
    'from PIL import Image', 'from pathlib import Path', 'import sys', 'root=Path(sys.argv[1])',
    'for scale in (1,2):',
    ' for name,size in (("portrait",(1060,1484)),("landscape",(1484,1060))):',
    '  Image.new("RGB",(size[0]*scale,size[1]*scale),(20,30,40)).save(root/f"{name}{scale}.webp",lossless=True,method=0)',
    'Image.new("RGB",(8,8),"red").save(root/"art.png")',
  ].join('\n'), samples]);
  return { dir, root, write, git, commit, base, audit, auditPath, samples, oldCard };
}

async function addBatch(f, { name = 'fixture-001-050', count = 2, offset = 0, configure } = {}) {
  const directory = `tools/card-batches/${name}`, reviewPath = `${directory}/review.json`;
  const cards = [];
  for (let i = 1; i <= count; i++) {
    const id = `fixture-${String(i + offset).padStart(3, '0')}-card`;
    const landscape = i % 2 === 0, width = landscape ? 1484 : 1060, height = landscape ? 1060 : 1484;
    const card = { id, name: 'Reviewed card ' + (i + offset), number: String(i + offset), set: 'New Saga',
      type: i === 1 ? 'Main Personality' : 'Physical Combat', style: 'Freestyle', status: 'Ready', templateVersion: 3,
      source: 'https://example.invalid/original-scan', rules: 'Draw one card.', width, height };
    if (i === 1) Object.assign(card, { level: 1, pur: 2, powerStages: [10000,9000,8000,7000,6000,5000,4000,3000,2000,1000,0],
      powerLevels: [0,1000,2000,3000,4000,5000,6000,7000,8000,9000,10000] });
    const exports = [];
    for (const [field, scale, sub] of [['image', 1, ''], ['downloadImage', 2, 'downloads/']]) {
      const bytes = await readFile(join(f.samples, `${landscape ? 'landscape' : 'portrait'}${scale}.webp`));
      const path = `public/assets/cards/${sub}${id}.webp`;
      await f.write(path, bytes);
      exports.push({ field, path, sha256: hash(bytes), bytes: bytes.length, width: width * scale, height: height * scale });
      card[field] = path.slice(6) + '?v=' + hash(bytes).slice(0, 12);
    }
    const art = `${directory}/native/art/${id}.png`, master = `${directory}/native/masters/${id}.svg`;
    await f.write(art, await readFile(join(f.samples, 'art.png')));
    const native = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><image href="../art/${id}.png"/><path aria-label="Draw one card." d="M1 1L2 2"/></svg>`;
    await f.write(master, native);
    const evidencePath = `${directory}/evidence/${id}.json`, evidence = Buffer.from(JSON.stringify({ originalRules: 'Draw one card.', reviewedRules: card.rules }));
    await f.write(evidencePath, evidence);
    cards.push({ card, master, masterSHA256: hash(native), exports,
      evidence: [{ path: evidencePath, sha256: hash(evidence), bytes: evidence.length }] });
  }
  if (configure) await configure(cards, directory);
  const review = { schema: 1, cards };
  await f.write(reviewPath, JSON.stringify(review));
  const log = cmd(f.root, python, ['-I', verifier, 'prepare', reviewPath]);
  assert.match(log, new RegExp(`Prepared ${count} cards`));
  return { review, reviewPath, directory, manifestPath: `${directory}/manifest.json`, head: f.commit() };
}

test('a 50-card release audits its exports and sources while reusing older images exactly', async t => {
  const f = await fixture(t), b = await addBatch(f, { count: 50 });
  const plan = await releasePlan(f.root, f.auditPath);
  assert.equal(plan.mode, 'batch', plan.reason);
  assert.equal(plan.kind, 'new-cards'); assert.equal(plan.count, 50);
  assert.equal(plan.checkedImages, 100); assert.equal(plan.reusedImages, 2);
  assert.deepEqual(JSON.parse(await readFile(f.auditPath)), f.audit, 'candidate must not overwrite successful cache');
  const candidate = JSON.parse(await readFile(plan.auditPath));
  const full = join(f.dir, 'full');
  await packageRelease(f.root, full, b.head);
  assert.deepEqual(candidate.manifest, JSON.parse(await readFile(join(full, 'deployment/card-assets.json'))));
  assert.match(cmd(f.root, python, ['-I', verifier, 'verify-all']), /1 card batches \(50 cards\)/);
  const historic = await import(pathToFileURL(join(f.root, 'tests/helpers/pre-card-batches.js')));
  assert.deepEqual(historic.catalog, [f.oldCard]);
  assert.deepEqual(historic.codeCardIds, [f.oldCard.id]);
  assert.equal(parseModule(await readFile(join(f.root, catalogPath), 'utf8')).length, 51, 'application data remains current');
  // Packaging can now proceed with no card images or native artwork on disk.
  await rm(join(f.root, 'public/assets/cards'), { recursive: true });
  await rm(join(f.root, b.directory, 'native'), { recursive: true });
  const sparse = join(f.dir, 'sparse-package');
  await packageRelease(f.root, sparse, b.head, { audit: candidate });
  assert.deepEqual(await readFile(join(sparse, 'deployment/card-assets.json')), await readFile(join(full, 'deployment/card-assets.json')));
});

test('successive batches retain all prior records, deck IDs and full-audit history', async t => {
  const f = await fixture(t); await addBatch(f);
  const firstPlan = await releasePlan(f.root, f.auditPath);
  const first = JSON.parse(await readFile(firstPlan.auditPath));
  const output = join(f.dir, 'first-package');
  await packageRelease(f.root, output, first.sourceCommit, { audit: first });
  await saveAudit(f.root, join(output, 'deployment/card-assets.json'), f.auditPath);
  await addBatch(f, { name: 'fixture-051-100', offset: 50 });
  const second = await releasePlan(f.root, f.auditPath);
  assert.equal(second.mode, 'batch', second.reason); assert.equal(second.reusedImages, 6);
  assert.match(cmd(f.root, python, ['-I', verifier, 'verify-all']), /2 card batches \(4 cards\)/);
  const history = await import(pathToFileURL(join(f.root, 'tests/helpers/pre-card-batches.js')));
  assert.deepEqual(history.catalog, [f.oldCard]);
  assert.equal(history.readBeforeCardBatches(join(f.root, catalogPath), 'utf8'), f.git('show', `${f.base}:${catalogPath}`) + '\n');
  assert.equal((await releasePlan(f.root, f.auditPath, { forceFull: true })).mode, 'full');
});

test('unrelated changes, invalid reviews and damaged batch bytes fall back to a full audit', async t => {
  const f = await fixture(t), b = await addBatch(f);
  const manifest = JSON.parse(await readFile(join(f.root, b.manifestPath)));
  const catalog = parseModule(await readFile(join(f.root, catalogPath), 'utf8'));
  const ids = parseModule(await readFile(join(f.root, idsPath), 'utf8'));
  const review = b.review;
  const changeReview = fn => { const c = structuredClone(review); fn(c); return JSON.stringify(c); };
  const changeManifest = fn => { const m = structuredClone(manifest); fn(m); return JSON.stringify(m); };
  const cases = [
    ['game change', 'public/game.js', 'export const game = false;'],
    ['shared template', 'tools/card-templates/old.svg', '<svg>different template</svg>'],
    ['workflow change', '.github/workflows/security.yml', 'changed workflow'],
    ['test change', 'tests/game.test.js', '// weakened check'],
    ['dependency change', 'package-lock.json', '{"changed":true}'],
    ['old image', 'public/assets/cards/old.webp', 'overwritten image'],
    ['unexpected image', 'public/assets/cards/extra.webp', 'unlisted image'],
    ['corrupt new image', review.cards[0].exports[0].path, 'corrupt WebP'],
    ['changed source', review.cards[0].master, '<svg>unreviewed master</svg>'],
    ['changed evidence', review.cards[0].evidence[0].path, '{"unreviewed":true}'],
    ['old card data', catalogPath, dataModule('catalog', [{ ...catalog[0], rules: 'Changed power.' }, ...catalog.slice(1)])],
    ['deck reorder', idsPath, dataModule('codeCardIds', [...ids].reverse())],
    ['deck omission', idsPath, dataModule('codeCardIds', ids.slice(0, -1))],
    ['missing download', b.reviewPath, changeReview(r => r.cards[0].exports.pop())],
    ['duplicate ID', b.reviewPath, changeReview(r => r.cards[1].card.id = r.cards[0].card.id)],
    ['stage order', b.reviewPath, changeReview(r => r.cards[0].card.powerLevels.reverse())],
    ['missing power', b.reviewPath, changeReview(r => delete r.cards[0].card.rules)],
    ['unreviewed legacy rule', b.reviewPath, changeReview(r => r.cards[0].card.rules = 'Name a Combat card.')],
    ['missing level', b.reviewPath, changeReview(r => delete r.cards[0].card.level)],
    ['missing evidence', b.reviewPath, changeReview(r => r.cards[0].evidence = [])],
    ['missing native', b.reviewPath, changeReview(r => r.cards[0].master = 'missing.svg')],
    ['51 cards', b.reviewPath, changeReview(r => r.cards = Array.from({ length: 51 }, () => r.cards[0]))],
    ['missing source inventory', b.manifestPath, changeManifest(m => m.files.pop())],
    ['wrong source checksum', b.manifestPath, changeManifest(m => m.files[0].sha256 = '0'.repeat(64))],
    ['traversal', b.manifestPath, changeManifest(m => m.files[0].path = '../../outside')],
    ['missing history', b.manifestPath, changeManifest(m => m.history.pop())],
    ['corrupt history', manifest.history[0].before_file, 'wrong previous catalog'],
    ['unregistered manifest', indexPath, '[]'],
    ['duplicate manifest', indexPath, JSON.stringify([b.manifestPath, b.manifestPath])],
  ];
  for (const [name, path, value] of cases) await t.test(name, async () => {
    f.git('reset', '--hard', b.head); await f.write(path, value); f.commit();
    const plan = await releasePlan(f.root, f.auditPath);
    assert.equal(plan.mode, 'full', name + ': ' + plan.reason);
    assert.deepEqual(JSON.parse(await readFile(f.auditPath)), f.audit);
  });
  f.git('reset', '--hard', b.head);
  await chmod(join(f.root, review.cards[0].master), 0o755); f.commit();
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full', 'file mode change');
  f.git('reset', '--hard', b.head);
  await rm(join(f.root, review.cards[0].exports[0].path)); f.commit();
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full', 'deletion');
});

test('partial checkouts fetch only the new package and do not retrieve historical image blobs', async t => {
  const f = await fixture(t); await addBatch(f);
  f.git('config', 'uploadpack.allowFilter', 'true'); f.git('config', 'uploadpack.allowAnySHA1InWant', 'true');
  const sparse = join(f.dir, 'partial');
  cmd(f.dir, 'git', ['clone', '--quiet', '--depth=1', '--filter=blob:none', '--no-checkout', pathToFileURL(f.root).href, sparse]);
  cmd(sparse, 'git', ['sparse-checkout', 'set', '--no-cone', '/package.json', '/package-lock.json', '/public/cards/catalog.js', '/public/decks/code-card-ids.js', '/public/game.js', '/src/', '/tests/', '/tools/deployment/', '/wrangler.jsonc']);
  cmd(sparse, 'git', ['read-tree', '-mu', 'HEAD']);
  cmd(sparse, 'git', ['fetch', '--quiet', '--depth=1', '--filter=blob:none', 'origin', f.base]);
  const plan = await releasePlan(sparse, f.auditPath);
  assert.equal(plan.mode, 'batch', plan.reason);
  const objects = cmd(sparse, 'git', ['cat-file', '--batch-all-objects', '--batch-check=%(objectname)']).split('\n');
  for (const p of ['public/assets/cards/old.webp', 'public/assets/cards/downloads/old.webp', 'tools/card-templates/old.svg']) {
    assert.ok(!objects.includes(f.git('rev-parse', `${f.base}:${p}`)), 'must not fetch ' + p);
  }
  await packageRelease(sparse, join(f.dir, 'partial-package'), plan.commit, { audit: JSON.parse(await readFile(plan.auditPath)) });
});

test('GT inherited blanks and the separate foil pair retain every reviewed value and file', async t => {
  const f = await fixture(t);
  const b = await addBatch(f, { count: 1, configure: async ([row]) => {
    const c = row.card;
    delete c.powerStages; delete c.powerLevels;
    c.pur = null; c.rules = '';
    row.blankPowerReason = 'Printed blank power inherited from the selected Backer.';
    c.gtHiTech = { verified: true, character: 'Fixture', stages: [null, ...Array(15).fill(1000), 0],
      inherit: { stages: [0], pur: true, power: true }, power: { rules: '' } };
    for (const [field, original, sub] of [['foilImage', 'image', 'foil/'], ['foilDownloadImage', 'downloadImage', 'downloads/foil/']]) {
      const source = row.exports.find(e => e.field === original);
      const path = `public/assets/cards/${sub}${c.id}-foil.webp`;
      await f.write(path, await readFile(join(f.root, source.path)));
      row.exports.push({ ...source, field, path });
      c[field] = path.slice(6) + '?v=' + source.sha256.slice(0, 12);
    }
  } });
  const plan = await releasePlan(f.root, f.auditPath);
  assert.equal(plan.mode, 'batch', plan.reason); assert.equal(plan.checkedImages, 4);
  assert.match(cmd(f.root, python, ['-I', verifier, 'verify-all']), /1 card batches \(1 cards\)/);
  const overrides = JSON.parse(cmd(f.root, python, ['-I', '-c',
    'import json,pathlib,runpy,sys; print(json.dumps(runpy.run_path(sys.argv[1])["catalog_review_overrides"](pathlib.Path.cwd())))', verifier]));
  assert.deepEqual(overrides, [{ [b.review.cards[0].card.id]: b.review.cards[0].card.image }, {}]);
  const bad = structuredClone(b.review);
  bad.cards[0].card.gtHiTech.inherit.stages.push(16);
  await f.write(b.reviewPath, JSON.stringify(bad)); f.commit();
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full', 'printed zero cannot be inherited');
});

test('an exact reviewed legacy reference is shared with the full wording audit', async t => {
  const f = await fixture(t);
  const b = await addBatch(f, { count: 1, configure: async ([row]) => {
    row.card.rules = 'Name a Combat card.';
    row.terminologyReview = { rules: row.card.rules,
      findings: [['$.rules', 'Resolve Combat card reference: standalone Event type or broad three-type family.']],
      resolution: 'The supplied original-card review confirms the broad Combat family.' };
  } });
  const plan = await releasePlan(f.root, f.auditPath);
  assert.equal(plan.mode, 'batch', plan.reason);
  const overrides = JSON.parse(cmd(f.root, python, ['-I', '-c',
    'import json,pathlib,runpy,sys; print(json.dumps(runpy.run_path(sys.argv[1])["catalog_review_overrides"](pathlib.Path.cwd())))', verifier]));
  assert.deepEqual(overrides, [{}, { [b.review.cards[0].card.id]: b.review.cards[0].terminologyReview }]);
  const invalid = structuredClone(b.review);
  invalid.cards[0].terminologyReview.rules = 'Different reviewed wording.';
  await f.write(b.reviewPath, JSON.stringify(invalid)); f.commit();
  assert.equal((await releasePlan(f.root, f.auditPath)).mode, 'full');
});

test('preparation refuses dirty catalog data and does not replace a prepared release', async t => {
  const f = await fixture(t), b = await addBatch(f);
  const before = await readFile(join(f.root, catalogPath));
  assert.throws(() => cmd(f.root, python, ['-I', verifier, 'prepare', b.reviewPath]));
  assert.deepEqual(await readFile(join(f.root, catalogPath)), before);
  const dirtyReview = 'tools/card-batches/dirty-fixture/review.json';
  await f.write(dirtyReview, '{}');
  await f.write(catalogPath, 'uncommitted catalog');
  assert.throws(() => cmd(f.root, python, ['-I', verifier, 'prepare', dirtyReview]));
  assert.equal(await readFile(join(f.root, catalogPath), 'utf8'), 'uncommitted catalog');
  await assert.rejects(readFile(join(f.root, 'tools/card-batches/dirty-fixture/manifest.json')), { code: 'ENOENT' });
  // Direct verification rejects stale baseline metadata too.
  const invalid = join(f.dir, 'invalid-audit.json');
  await writeFile(invalid, JSON.stringify({ ...f.audit, sourceCommit: '0'.repeat(40) }));
  assert.equal((await releasePlan(f.root, invalid)).mode, 'full');
});
