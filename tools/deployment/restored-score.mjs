import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

export const registryPath = 'tools/deployment/restored-score.json';
const prefix = '/assets/cards/restored/';

// The registry supplies only card IDs and digests. Storage keys and both public
// paths are derived here so it cannot redirect unrelated catalog entries.
export function restoredAssets(registry) {
  const assets = {};
  if (registry?.schema !== 1 || !Array.isArray(registry.cards) || Object.keys(registry).length !== 2) {
    throw new Error('Invalid Restored Score registry');
  }
  const sizes = new Map();
  for (const card of registry.cards) {
    if (typeof card?.id !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(card.id) || Object.keys(card).length !== 3) {
      throw new Error('Invalid Restored Score card');
    }
    for (const [field, folder] of [['display', ''], ['download', 'downloads/']]) {
      const path = prefix + folder + card.id + '.webp';
      const { sha256, size } = card[field] ?? {};
      if (Object.hasOwn(assets, path)) throw new Error('Duplicate Restored Score card: ' + card.id);
      if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256) || !Number.isSafeInteger(size) ||
          size <= 0 || size > 25 * 1024 * 1024 || Object.keys(card[field]).length !== 2 ||
          (sizes.has(sha256) && sizes.get(sha256) !== size)) throw new Error('Invalid Restored Score image: ' + path);
      sizes.set(sha256, size);
      assets[path] = { sha256, size, key: 'sha256/' + sha256 + '.webp' };
    }
  }
  return assets;
}

export function readRestored(root, records) {
  const record = records.find(r => r.path === registryPath);
  if (!record) {
    if (records.some(r => r.path.startsWith('public' + prefix))) throw new Error('Missing Restored Score registry');
    return null;
  }
  if (record.mode !== '100644' || record.type !== 'blob') throw new Error('Invalid Restored Score registry file');
  // Read this exact source revision, including during recovery from an older deployment.
  const data = JSON.parse(execFileSync('git', ['cat-file', 'blob', record.oid], { cwd: root, maxBuffer: 4 * 1024 * 1024 }));
  const assets = restoredAssets(data);
  if (!data.cards.length) throw new Error('Empty Restored Score registry');
  return { cards: data.cards, assets };
}

export function addRestored(manifest, registry) {
  if (!registry) return manifest;
  for (const [path, asset] of Object.entries(manifest.assets)) {
    if (path.startsWith(prefix) && !isDeepStrictEqual(asset, registry.assets[path])) {
      throw new Error('Restored Score registry differs from audited Git image: ' + path);
    }
  }
  return { ...manifest, restored: Object.keys(registry.assets), assets: { ...manifest.assets, ...registry.assets } };
}

// Only the images in the Git tree are covered by the reusable artwork audit.
// Rebuild the full mapping to prove every other entry came from the pinned registry.
export function gitManifest(root, records, manifest) {
  const registry = readRestored(root, records);
  if (!registry && !manifest.restored) return manifest;
  const paths = new Set(records.filter(r => r.path.startsWith('public/assets/cards/')).map(r => r.path.slice(6)));
  const { restored, ...base } = manifest;
  base.assets = Object.fromEntries(Object.entries(manifest.assets).filter(([path]) => paths.has(path)));
  if (!isDeepStrictEqual(manifest, addRestored(base, registry))) throw new Error('Release differs from the Restored Score registry');
  return base;
}
