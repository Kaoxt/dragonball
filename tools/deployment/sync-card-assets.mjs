import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const hash = (bytes, algorithm = 'sha256') => createHash(algorithm).update(bytes).digest('hex');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const restoredPath = /^\/assets\/cards\/restored\/(downloads\/)?([A-Za-z0-9_-]+\.webp)$/;

function validDigest(asset) {
  return typeof asset?.sha256 === 'string' && /^[a-f0-9]{64}$/.test(asset.sha256) &&
    Number.isSafeInteger(asset.size) && asset.size > 0 && asset.size <= 25 * 1024 * 1024;
}

export function validateManifest(manifest) {
  if (manifest?.schema !== 1 || !/^[a-f0-9]{40}$/.test(manifest.sourceCommit) ||
      manifest.repository !== 'Kaoxt/dragonball' || !manifest.assets || !Object.keys(manifest.assets).length) {
    throw new Error('Invalid release manifest');
  }
  const sizes = new Map();
  for (const [path, asset] of Object.entries(manifest.assets)) {
    if (!/^\/assets\/cards\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.webp$/.test(path) ||
        path.split('/').some(s => s === '.' || s === '..') ||
        !validDigest(asset) || asset.key !== `sha256/${asset.sha256}.webp` ||
        (sizes.has(asset.sha256) && sizes.get(asset.sha256) !== asset.size)) {
      throw new Error(`Invalid card asset: ${path}`);
    }
    sizes.set(asset.sha256, asset.size);
  }
  // Only explicitly listed pairs come from R2. Older restored files remain Git-backed.
  if (manifest.restored !== undefined) {
    if (!Array.isArray(manifest.restored)) throw new Error('Invalid restored image list');
    const paths = new Set(manifest.restored);
    if (paths.size !== manifest.restored.length) throw new Error('Duplicate restored image path');
    for (const path of paths) {
      const match = typeof path === 'string' && restoredPath.exec(path);
      if (!match || !Object.hasOwn(manifest.assets, path)) throw new Error('Invalid restored image path');
      const companion = '/assets/cards/restored/' + (match[1] ? '' : 'downloads/') + match[2];
      if (!paths.has(companion)) throw new Error(`Missing restored image pair: ${path}`);
    }
  }
  return manifest;
}

// Walk the actual RIFF chunks. Metadata can contain arbitrary bytes, including
// the string "VP8L", and an extended canvas can disagree with the image itself.
export function verifyRestoredImage(path, bytes, asset) {
  const match = typeof path === 'string' && restoredPath.exec(path);
  if (!match || !validDigest(asset) ||
      (asset.key !== undefined && asset.key !== `sha256/${asset.sha256}.webp`)) {
    throw new Error(`Invalid restored image: ${path}`);
  }
  if (!(bytes instanceof Uint8Array) || bytes.length !== asset.size || hash(bytes) !== asset.sha256) {
    throw new Error(`Restored image checksum mismatch: ${path}`);
  }
  const data = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const [width, height] = match[1] ? [2500, 3500] : [1060, 1484];
  const invalid = () => { throw new Error(`Expected a lossless ${width}x${height} WebP: ${path}`); };
  if (data.length < 12 || data.toString('latin1', 0, 4) !== 'RIFF' ||
      data.readUInt32LE(4) !== data.length - 8 || data.toString('latin1', 8, 12) !== 'WEBP') invalid();
  let image = false;
  let flags = 0;
  for (let offset = 12; offset < data.length;) {
    if (offset + 8 > data.length) invalid();
    const kind = data.toString('latin1', offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > data.length || ((size & 1) && data[end] !== 0)) invalid();
    if (kind === 'VP8X') {
      // Only static WebP with optional ICC, alpha, EXIF or XMP flags.
      if (offset !== 12 || size !== 10 || (data.readUInt32LE(start) & ~0x3c) ||
          data.readUIntLE(start + 4, 3) + 1 !== width || data.readUIntLE(start + 7, 3) + 1 !== height) invalid();
      flags = data[start] & 0x2c;
    } else if (kind === 'VP8L') {
      if (image || size <= 5 || data[start] !== 0x2f || (flags & 0x20)) invalid();
      const bits = data.readUInt32LE(start + 1);
      if ((bits >>> 29) !== 0 || (bits & 0x3fff) + 1 !== width || ((bits >>> 14) & 0x3fff) + 1 !== height) invalid();
      image = true;
    } else {
      const flag = kind === 'ICCP' ? 0x20 : kind === 'EXIF' ? 0x08 : kind === 'XMP ' ? 0x04 : 0;
      if (!(flags & flag) || (kind === 'ICCP' ? image : !image)) invalid();
      flags &= ~flag;
    }
    offset = end + (size & 1);
  }
  if (!image || flags) invalid();
  return asset;
}

// Only publish after upload bytes have been checked. Existing verified objects are immutable.
export async function syncAssets(manifest, storage, download, {
  concurrency = 6, budgetMs = 14 * 60 * 1000, log = console.log,
} = {}) {
  validateManifest(manifest);
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error('Invalid transfer concurrency');
  const started = Date.now();
  const receiptKey = '_migration/verified-v1.json';
  const saved = await storage.get(receiptKey);
  const receipt = saved ? JSON.parse(Buffer.from(saved).toString('utf8')) : { schema: 1, verified: {} };
  const isMap = value => value && typeof value === 'object' && !Array.isArray(value);
  if (receipt?.schema !== 1 || !isMap(receipt.verified) ||
      (receipt.restored !== undefined && !isMap(receipt.restored))) throw new Error('Invalid R2 checkpoint');
  // Keep just the current digest for each restored URL. A rollback or re-add
  // must read R2 again, even if its digest was once uploaded by Git migration.
  const restored = new Set(manifest.restored);
  const checked = receipt.restored ??= {};
  let removed = false;
  for (const path of Object.keys(checked)) {
    const asset = manifest.assets[path];
    if (!restored.has(path) || checked[path]?.sha256 !== asset.sha256 || checked[path]?.size !== asset.size) {
      delete checked[path];
      removed = true;
    }
  }
  const unique = new Map();
  for (const [path, asset] of Object.entries(manifest.assets)) {
    if (!unique.has(asset.key)) unique.set(asset.key, { path, asset, restoredPaths: [] });
    if (restored.has(path)) unique.get(asset.key).restoredPaths.push(path);
  }
  // A key shared with a Git alias is still read-only if any path is R2-only.
  const pending = [...unique.values()].filter(({asset, restoredPaths}) => restoredPaths.length
    ? restoredPaths.some(path => !Object.hasOwn(checked, path))
    : receipt.verified[asset.sha256] !== asset.size);
  log(`Card storage: ${unique.size - pending.length}/${unique.size} objects already verified; ${pending.length} to check.`);
  if (removed && !pending.length) await storage.put(receiptKey, Buffer.from(JSON.stringify(receipt)), 'application/json');
  let completed = 0;
  for (let i = 0; i < pending.length; i += 24) {
    if (Date.now() - started >= budgetMs) throw new Error('Image migration checkpoint saved. Retry this build to resume; production has not changed.');
    const batch = pending.slice(i, i + 24);
    let next = 0;
    let failure;
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (next < batch.length) {
        const { path, asset, restoredPaths } = batch[next++];
        try {
          if (restoredPaths.length) {
            const bytes = await storage.get(asset.key);
            if (!bytes) throw new Error(`Missing restored image in R2: ${restoredPaths[0]}`);
            for (const url of restoredPaths) verifyRestoredImage(url, bytes, asset);
            for (const url of restoredPaths) checked[url] = { sha256: asset.sha256, size: asset.size };
            completed++;
            continue;
          }
          const bytes = Buffer.from(await download(path));
          if (bytes.length !== asset.size || hash(bytes) !== asset.sha256) throw new Error(`Source checksum mismatch: ${path}`);
          const uploaded = await storage.put(asset.key, bytes, 'image/webp');
          // Single-part R2 object ETags are MD5. Fall back to a read-back if absent.
          if (uploaded?.etag?.replaceAll('"', '') !== hash(bytes, 'md5')) {
            const check = await storage.get(asset.key);
            if (!check || hash(check) !== asset.sha256) throw new Error(`R2 checksum mismatch: ${path}`);
          }
          receipt.verified[asset.sha256] = asset.size;
          completed++;
        } catch (error) { failure ||= error; }
      }
    }));
    // Preserve progress even when one transfer fails; retries never start from zero.
    await storage.put(receiptKey, Buffer.from(JSON.stringify(receipt)), 'application/json');
    log(`Card storage: verified ${completed}/${pending.length} new objects.`);
    if (failure) throw failure;
  }
  await storage.put(`_releases/${manifest.sourceCommit}.json`, Buffer.from(JSON.stringify(manifest)), 'application/json');
  log(`Card storage ready: all ${unique.size} unique objects verified.`);
}

export function cloudflareStorage({ accountId, bucket, token, fetcher = fetch }) {
  if (!/^[a-f0-9]{32}$/.test(accountId || '') || !token || !/^[a-z0-9-]+$/.test(bucket || '')) {
    throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN with R2 edit permission in the build environment.');
  }
  const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets`;
  let nextRequest = 0;
  async function request(url, init = {}) {
    for (let attempt = 0; attempt < 5; attempt++) {
      // Stay below the standard Cloudflare API request limit during the initial migration.
      const delay = Math.max(0, nextRequest - Date.now());
      nextRequest = Math.max(nextRequest, Date.now()) + 300;
      await sleep(delay);
      let response;
      try {
        response = await fetcher(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers },
          redirect: 'error', signal: AbortSignal.timeout(120000) });
      } catch {
        if (attempt === 4) throw new Error('Cloudflare storage network request failed. Retry to resume.');
        await sleep(1000 * 2 ** attempt); continue;
      }
      if (response.status === 429 || response.status >= 500) {
        await response.body?.cancel();
        if (attempt === 4) throw new Error(`Cloudflare storage temporarily unavailable (${response.status}). Retry to resume.`);
        const retry = Number(response.headers.get('Retry-After'));
        await sleep(Math.min(60000, Math.max(1000 * 2 ** attempt, Number.isFinite(retry) ? retry * 1000 : 0)));
        continue;
      }
      if (!response.ok && response.status !== 404) {
        await response.body?.cancel();
        throw new Error(`Cloudflare storage request failed (${response.status}); check the build token's R2 permissions.`);
      }
      return response;
    }
  }
  const objectUrl = key => `${base}/${bucket}/objects/${key.split('/').map(encodeURIComponent).join('/')}`;
  return {
    async ensureBucket() {
      const existing = await request(`${base}/${bucket}`);
      if (existing.status !== 404) { await existing.body?.cancel(); return; }
      await existing.body?.cancel();
      const response = await request(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: bucket }) });
      if (!response.ok) throw new Error('Unable to create the private card-assets bucket');
      await response.body?.cancel();
    },
    async get(key) {
      const response = await request(objectUrl(key));
      if (response.status === 404) { await response.body?.cancel(); return null; }
      return Buffer.from(await response.arrayBuffer());
    },
    async put(key, bytes, contentType) {
      const response = await request(objectUrl(key), { method: 'PUT', headers: { 'Content-Type': contentType, 'Content-Length': String(bytes.length) }, body: bytes });
      if (!response.ok) throw new Error('Card-assets bucket does not exist');
      const etag = response.headers.get('ETag');
      await response.body?.cancel();
      return { etag };
    },
  };
}

async function main() {
  const manifest = validateManifest(JSON.parse(await readFile(new URL('../../deployment/card-assets.json', import.meta.url))));
  const storage = cloudflareStorage({ accountId: process.env.CLOUDFLARE_ACCOUNT_ID || 'c258dd1982f4b993816f209b2b7b57b5',
    bucket: 'dragonball-card-assets', token: process.env.CLOUDFLARE_API_TOKEN });
  await storage.ensureBucket();
  await syncAssets(manifest, storage, async path => {
    const url = `https://raw.githubusercontent.com/${manifest.repository}/${manifest.sourceCommit}/public${path}`;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120000) });
        if (!response.ok) { await response.body?.cancel(); throw new Error(`GitHub image download failed (${response.status})`); }
        return Buffer.from(await response.arrayBuffer());
      } catch (error) { if (attempt === 3) throw error; await sleep(1000 * 2 ** attempt); }
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
