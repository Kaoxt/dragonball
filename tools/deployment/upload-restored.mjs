import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { restoredAssets } from './restored-score.mjs';
import { cloudflareStorage, verifyRestoredImage } from './sync-card-assets.mjs';

// Only the approved export digests and sizes belong in the source checkout.
function approvedPair({ id, display, download }) {
  function approved(image, width, height) {
    if (image?.lossless !== true || image.width !== width || image.height !== height) {
      throw new Error(`Missing approved lossless ${width} × ${height} export for ${id}`);
    }
    return { sha256: image.sha256, size: image.bytes };
  }
  return { id, display: approved(display, 1060, 1484), download: approved(download, 2500, 3500) };
}

async function liveImage(path, fetcher) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetcher('https://dragonballocg.com' + path, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000),
      });
      if (response.status === 200) return Buffer.from(await response.arrayBuffer());
      await response.body?.cancel();
      throw new Error(`Live image returned ${response.status} for ${path}`);
    } catch (error) {
      if (attempt === 2) throw error;
      await sleep(1000 * (attempt + 1));
    }
  }
}

async function saveRegistry(path, before, cards) {
  const body = cards.map(card => '    ' + JSON.stringify(card)).join(',\n');
  const next = '{\n  "schema": 1,\n  "cards": [\n' + body + '\n  ]\n}\n';
  if (before === next) return;
  // Serialize updates and detect another batch registered during the upload.
  const temp = path + '.tmp';
  await writeFile(temp, next, { flag: 'wx' });
  try {
    if (await readFile(path, 'utf8') !== before) throw new Error('Registry changed during upload. Retry to merge.');
    await rename(temp, path);
  } catch (error) {
    await unlink(temp);
    throw error;
  }
}

export async function registerRestored({ mode = '--dry-run', proof, catalog, exportsDir, registry, storage, fetcher = fetch, replaceFrom }) {
  if (!['--dry-run', '--upload', '--adopt-live'].includes(mode)) throw new Error('Unknown upload mode');
  if (!Array.isArray(proof?.cards) || !proof.cards.length) throw new Error('Expected approved card proofs');
  const incoming = proof.cards.map(approvedPair);
  const files = Object.entries(restoredAssets({ schema: 1, cards: incoming }));
  const before = await readFile(registry, 'utf8');
  const current = JSON.parse(before);
  restoredAssets(current);
  const known = new Set(catalog.map(card => card.id));
  const byId = new Map(current.cards.map(card => [card.id, card]));
  // A replacement is a compare-and-swap of complete pairs, never a mixed add/update.
  let expected;
  if (replaceFrom !== undefined) {
    if (mode === '--adopt-live') throw new Error('Cannot replace artwork with --adopt-live');
    restoredAssets(replaceFrom);
    expected = new Map(replaceFrom.cards.map(card => [card.id, card]));
    if (expected.size !== incoming.length || incoming.some(pair => !expected.has(pair.id))) {
      throw new Error('Replacement baseline must match the proof card IDs');
    }
  }
  for (const pair of incoming) {
    if (!known.has(pair.id)) throw new Error(`Unknown catalog card: ${pair.id}`);
    if (expected) {
      // The first 200 Saiyan restorations must match the images audited in Git.
      if (/^saiyan-(?:[01]\d\d|200)-/.test(pair.id)) throw new Error(`Cannot replace Git-backed artwork: ${pair.id}`);
      if (!isDeepStrictEqual(byId.get(pair.id), expected.get(pair.id))) {
        throw new Error(`Replacement baseline differs from registry: ${pair.id}`);
      }
    } else if (byId.has(pair.id) && !isDeepStrictEqual(pair, byId.get(pair.id))) {
      throw new Error(`Refusing to replace registered artwork: ${pair.id}`);
    }
    byId.set(pair.id, pair);
  }
  const cards = [...byId.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  restoredAssets({ schema: 1, cards });

  async function local(path, asset) {
    const bytes = await readFile(join(exportsDir, path.slice('/assets/cards/restored/'.length)));
    verifyRestoredImage(path, bytes, asset);
    return bytes;
  }
  if (mode === '--adopt-live') {
    for (let i = 0; i < files.length; i += 4) {
      await Promise.all(files.slice(i, i + 4).map(async ([path, asset]) => {
        verifyRestoredImage(path, await liveImage(path, fetcher), asset);
      }));
    }
  } else {
    // Preflight the entire batch before the first write. Recheck each upload at read time.
    for (const [path, asset] of files) await local(path, asset);
    if (mode === '--dry-run') return;
    for (const [path, asset] of files) {
      let bytes = await storage.get(asset.key);
      if (bytes === null) {
        await storage.put(asset.key, await local(path, asset), 'image/webp');
        bytes = await storage.get(asset.key);
      }
      if (!bytes) throw new Error(`Missing R2 object after upload: ${path}`);
      verifyRestoredImage(path, bytes, asset);
    }
  }
  await saveRegistry(registry, before, cards);
}

async function main(args) {
  const mode = args[0]?.startsWith('--') && args[0] !== '--replace-from' ? args.shift() : '--dry-run';
  const baselinePath = args[0] === '--replace-from' ? args.splice(0, 2)[1] : undefined;
  if (!['--dry-run', '--upload', '--adopt-live'].includes(mode) || args.length !== (mode === '--adopt-live' ? 1 : 2) ||
      (baselinePath !== undefined && mode === '--adopt-live')) {
    throw new Error('Usage: node tools/deployment/upload-restored.mjs [--dry-run|--upload] [--replace-from expected-pair.json] proof.json exports-dir\n       node tools/deployment/upload-restored.mjs --adopt-live proof.json');
  }
  const [proofPath, exportsDir] = args;
  const replaceFrom = baselinePath === undefined ? undefined : JSON.parse(await readFile(baselinePath, 'utf8'));
  const proof = JSON.parse(await readFile(proofPath, 'utf8'));
  const { catalog } = await import('../../public/cards/catalog.js');
  const registry = fileURLToPath(new URL('./restored-score.json', import.meta.url));
  const storage = mode === '--upload' ? cloudflareStorage({
    accountId: 'c258dd1982f4b993816f209b2b7b57b5', bucket: 'dragonball-card-assets', token: process.env.CLOUDFLARE_API_TOKEN,
  }) : undefined;
  await registerRestored({ mode, proof, catalog, exportsDir, registry, storage, replaceFrom });
  console.log(`Verified ${proof.cards.length} Restored Score pairs. ` +
    (mode === '--dry-run' ? 'Dry run completed without writes.' : 'Review tools/deployment/restored-score.json before committing.'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
