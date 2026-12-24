import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { syncAssets, validateManifest, cloudflareStorage, verifyRestoredImage } from '../tools/deployment/sync-card-assets.mjs';

const hash = (bytes, algorithm = 'sha256') => createHash(algorithm).update(bytes).digest('hex');
function fixture() {
  const files = new Map([['/assets/cards/a.webp', Buffer.from('first original card')], ['/assets/cards/downloads/a.webp', Buffer.from('full resolution original')]]);
  const manifest = { schema: 1, repository: 'Kaoxt/dragonball', sourceCommit: 'a'.repeat(40), assets: {} };
  for (const [path, bytes] of files) manifest.assets[path] = { sha256: hash(bytes), key: `sha256/${hash(bytes)}.webp`, size: bytes.length };
  const objects = new Map(); const writes = [];
  const storage = { get: async key => objects.get(key) || null, put: async (key, bytes) => {
    writes.push(key); objects.set(key, bytes); return { etag: `"${hash(bytes, 'md5')}"` };
  } };
  return { files, manifest, objects, storage, writes };
}
const options = { log: () => {} };
test('migration preserves exact bytes and subsequent releases skip unchanged objects', async () => {
  const { files, manifest, objects, storage, writes } = fixture();
  await syncAssets(manifest, storage, async path => files.get(path), options);
  for (const [path, asset] of Object.entries(manifest.assets)) assert.deepEqual(objects.get(asset.key), files.get(path));
  writes.length = 0;
  await syncAssets(manifest, storage, async () => { throw new Error('unchanged images must not download'); }, options);
  assert.equal(writes.filter(k => k.startsWith('sha256/')).length, 0);
});
test('source checksum failures cannot mark an image or release as verified', async () => {
  const { manifest, objects, storage } = fixture();
  await assert.rejects(syncAssets(manifest, storage, async () => Buffer.from('modified artwork'), options), /checksum mismatch/);
  assert.equal([...objects.keys()].filter(k => k.startsWith('sha256/')).length, 0);
  assert.equal([...objects.keys()].filter(k => k.startsWith('_releases/')).length, 0);
});
test('an interrupted batch checkpoints successful objects and retry uploads only the remainder', async () => {
  const { files, manifest, objects, storage, writes } = fixture();
  let fail = true;
  const download = async path => { if (fail && path.includes('downloads')) throw new Error('interrupted'); return files.get(path); };
  await assert.rejects(syncAssets(manifest, storage, download, options), /interrupted/);
  assert.equal(Object.keys(JSON.parse(objects.get('_migration/verified-v1.json')).verified).length, 1);
  assert.equal(objects.has(`_releases/${manifest.sourceCommit}.json`), false);
  fail = false; writes.length = 0;
  await syncAssets(manifest, storage, download, options);
  assert.equal(writes.filter(k => k.startsWith('sha256/')).length, 1);
});
test('read-back verification detects damaged storage when no valid ETag is returned', async () => {
  const { files, manifest, storage } = fixture();
  const put = storage.put;
  storage.put = async (...args) => { await put(...args); return {}; };
  await syncAssets(manifest, storage, async path => files.get(path), options);
  const bad = { get: async key => key.startsWith('sha256/') ? Buffer.from('corrupted') : null, put: async () => ({}) };
  await assert.rejects(syncAssets(manifest, bad, async path => files.get(path), options), /R2 checksum mismatch/);
});
test('invalid manifests cannot redirect uploads, fetch unpinned sources, or escape image paths', () => {
  const { manifest } = fixture();
  for (const patch of [{ repository: 'attacker/repo' }, { sourceCommit: 'main' }, { assets: { '/assets/cards/../secret.webp': Object.values(manifest.assets)[0] } }]) {
    assert.throws(() => validateManifest({ ...manifest, ...patch }), /Invalid/);
  }
  assert.throws(() => cloudflareStorage({ accountId: 'a'.repeat(32), bucket: 'cards' }), /CLOUDFLARE_API_TOKEN/);
});
test('a migration time limit stops before publication and leaves a clear retry instruction', async () => {
  const { files, manifest, objects, storage } = fixture();
  await assert.rejects(syncAssets(manifest, storage, async path => files.get(path), { ...options, budgetMs: 0 }), /Retry this build/);
  assert.equal(objects.size, 0);
});

// Solid white lossless WebPs. Keep this suite self-contained in production.
const run = 'P//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//zn';
const front = Buffer.from('UklGRmgAAABXRUJQVlA4TFwAAAAvI8RyAQfQ//73v/8BA2nbzL/97U9E/zP85z//+c9//vOf//zn' +
  run + 'P//5z3/+85///Oc///nPf/7zn/9VAQ==', 'base64');
const full = Buffer.from('UklGRpQBAABXRUJQVlA4TIcBAAAvw8lqAwfQ//73v/8BAUnS//9kRP8z/vOf//zn' +
  run.repeat(10) + 'P//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf/1cBAA==', 'base64');
const display = '/assets/cards/restored/Saiyan-201_A.webp';
const download = '/assets/cards/restored/downloads/Saiyan-201_A.webp';
const checkpoint = '_migration/verified-v1.json';
const assetFor = bytes => ({ sha256: hash(bytes), size: bytes.length, key: `sha256/${hash(bytes)}.webp` });

function extendedFront() {
  const canvas = Buffer.alloc(18);
  canvas.write('VP8X');
  canvas.writeUInt32LE(10, 4);
  canvas[8] = 4; // XMP metadata with an odd chunk length and padding.
  canvas.writeUIntLE(1059, 12, 3);
  canvas.writeUIntLE(1483, 15, 3);
  const metadata = Buffer.from('XMP \x05\0\0\0<x/> \0');
  const bytes = Buffer.concat([front.subarray(0, 12), canvas, front.subarray(12), metadata]);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  return bytes;
}

function restoredFixture() {
  const f = fixture();
  const { manifest, objects, storage } = f;
  manifest.restored = [display, download];
  const stage = (path, bytes) => {
    const asset = manifest.assets[path] = assetFor(bytes);
    objects.set(asset.key, bytes);
  };
  stage(display, front);
  stage(download, full);
  const reads = [];
  const get = storage.get;
  storage.get = async key => { if (key.startsWith('sha256/')) reads.push(key); return get(key); };
  return { ...f, stage, reads };
}

test('only matched, unique restored paths from the release inventory can use R2 directly', () => {
  const { manifest } = restoredFixture();
  assert.equal(validateManifest(manifest), manifest);
  for (const restored of [null, display, {}, [display], [download], [display, download, display],
    [display, download, '/assets/cards/a.webp'], [display, download, '/assets/cards/restored/missing.webp'],
    [display, download, false], [display, download, [display]]]) {
    assert.throws(() => validateManifest({ ...manifest, restored }), /restored image/);
  }
  for (const id of ['nested/id', 'id.more', 'id?x', '']) {
    const restored = [display, download].map(path => path.replace('Saiyan-201_A', id));
    const assets = { [restored[0]]: assetFor(front), [restored[1]]: assetFor(full) };
    assert.throws(() => validateManifest({ ...manifest, restored, assets }), /Invalid/);
  }
  manifest.assets['/assets/cards/alias.webp'] = { ...assetFor(front), size: front.length + 1 };
  assert.throws(() => validateManifest(manifest), /Invalid card asset/);
});

test('restored WebPs must have the exact digest, size, static lossless chunk and matching canvas', () => {
  const extended = extendedFront();
  for (const [path, bytes] of [[display, front], [display, extended], [download, full]]) {
    assert.doesNotThrow(() => verifyRestoredImage(path, bytes, assetFor(bytes)));
    assert.throws(() => verifyRestoredImage(path, bytes, { ...assetFor(bytes), size: 1 }), /checksum/);
    assert.throws(() => verifyRestoredImage(path, bytes, { ...assetFor(bytes), key: 'other' }), /Invalid/);
  }
  assert.throws(() => verifyRestoredImage('/assets/cards/a.webp', front, assetFor(front)), /Invalid/);
  assert.throws(() => verifyRestoredImage(download, front, assetFor(front)), /2500x3500/);
  assert.throws(() => verifyRestoredImage(display, full, assetFor(full)), /1060x1484/);
  for (const mutate of [
    b => b.write('JPEG', 8), b => b.writeUInt32LE(1, 4), b => b.writeUInt32LE(500, 16),
    b => { b[20] |= 2; }, b => { b[24] ^= 1; }, b => { b[38] = 0; },
    b => { b[39] ^= 1; }, b => { b[42] |= 0x20; }, b => { b[b.length - 1] = 1; },
    b => { b.write('VP8 ', 30); b.write('VP8L', b.length - 6); },
  ]) {
    const bytes = Buffer.from(extended);
    mutate(bytes);
    assert.throws(() => verifyRestoredImage(display, bytes, assetFor(bytes)), /lossless/);
  }
});

test('new R2 pairs are read-only even when a Git alias or old upload receipt shares their digest', async () => {
  const { files, manifest, objects, storage, reads, writes } = restoredFixture();
  const old = '/assets/cards/restored/prior.webp';
  files.set(old, Buffer.from('existing Git export'));
  manifest.assets[old] = assetFor(files.get(old));
  manifest.assets['/assets/cards/alias.webp'] = assetFor(front);
  objects.set(checkpoint, Buffer.from(JSON.stringify({ schema: 1, verified: { [hash(full)]: full.length } })));
  const requested = [];
  await syncAssets(manifest, storage, async path => { requested.push(path); return files.get(path); }, options);
  assert.deepEqual(requested.sort(), [...files.keys()].sort());
  assert.deepEqual(reads.sort(), [assetFor(front).key, assetFor(full).key].sort());
  assert.deepEqual(writes.filter(key => key.startsWith('sha256/')).sort(), [...files.values()].map(b => assetFor(b).key).sort());
  const receipt = JSON.parse(objects.get(checkpoint));
  assert.equal(receipt.restored[display].sha256, hash(front));
  assert.equal(receipt.restored[download].sha256, hash(full));
  assert.equal(receipt.verified[hash(front)], undefined);
});

test('missing, corrupt or mislabeled R2 images block deployment and only successful reads are checkpointed', async () => {
  for (const failure of ['missing', 'corrupt', 'wrong size']) {
    const { files, manifest, objects, storage, reads, writes, stage } = restoredFixture();
    const key = manifest.assets[display].key;
    objects.set(checkpoint, Buffer.from(JSON.stringify({ schema: 1, verified: { [hash(front)]: front.length } })));
    if (failure === 'missing') objects.delete(key);
    if (failure === 'corrupt') objects.set(key, Buffer.alloc(front.length));
    if (failure === 'wrong size') stage(display, full);
    const sync = () => syncAssets(manifest, storage, async path => files.get(path), options);
    await assert.rejects(sync(), /Missing restored image|checksum mismatch|lossless/);
    assert.equal(objects.has(`_releases/${manifest.sourceCommit}.json`), false);
    assert.equal(JSON.parse(objects.get(checkpoint)).restored[display], undefined);
    assert.ok(!writes.includes(key) && !writes.includes(assetFor(full).key));
    // An invalid shared object cannot certify either size.
    reads.length = 0;
    stage(display, front);
    await sync();
    assert.deepEqual(reads, failure === 'wrong size' ? [key, assetFor(full).key] : [key]);
  }
});

test('unchanged restored pairs skip downloads, while changes, rollbacks and re-additions require fresh R2 reads', async () => {
  const { files, manifest, storage, reads, stage } = restoredFixture();
  const sync = async () => {
    reads.length = 0;
    await syncAssets(manifest, storage, async path => files.get(path), options);
    return [...reads];
  };
  await sync();
  manifest.sourceCommit = 'b'.repeat(40);
  assert.deepEqual(await sync(), []);
  const changed = extendedFront();
  stage(display, changed);
  assert.deepEqual(await sync(), [assetFor(changed).key]);
  stage(display, front);
  assert.deepEqual(await sync(), [assetFor(front).key]);
  delete manifest.restored;
  delete manifest.assets[display];
  delete manifest.assets[download];
  assert.deepEqual(await sync(), []);
  manifest.restored = [display, download];
  stage(display, front);
  stage(download, full);
  assert.deepEqual(await sync(), [assetFor(front).key, assetFor(full).key]);
});
