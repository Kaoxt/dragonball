import { appendFile, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const root = resolve(process.argv[2] || '');
const repository = 'Kaoxt/dragonball';
const token = process.env.GITHUB_TOKEN;
const source = process.env.SOURCE_COMMIT;
if (!token || !/^[a-f0-9]{40}$/.test(source || '')) throw new Error('GITHUB_TOKEN and SOURCE_COMMIT are required');
const manifest = JSON.parse(await readFile(resolve(root, 'deployment/card-assets.json')));
if (manifest.sourceCommit !== source || manifest.repository !== repository) throw new Error('Artifact source does not match the successful workflow');
async function api(path, method = 'GET', data) {
  const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
    body: data ? JSON.stringify(data) : undefined, redirect: 'error', signal: AbortSignal.timeout(120000),
  });
  if (response.status === 404 && method === 'GET') return null;
  if (!response.ok) throw Object.assign(new Error(`GitHub release operation failed (${response.status})`), {status:response.status});
  return response.json();
}
async function mainStillMatches() { return (await api('git/ref/heads/main'))?.object.sha === source; }
if (!await mainStillMatches()) { console.log('A newer source commit exists; this release was superseded.'); process.exit(0); }
const current = await api('git/ref/heads/cloudflare-production');
const parent = current?.object.sha || 'abee5ce913cc0e811b8ff36f48967648c80341b9';
const parentTree = current ? (await api(`git/commits/${parent}`)).tree.sha : undefined;
let previous;
if (current) {
  try {
    const listing = execFileSync('git', ['ls-tree', '-rz', parent], {encoding:'utf8', stdio:['ignore','pipe','pipe'], maxBuffer:16*1024*1024});
    previous = new Map(listing.split('\0').filter(Boolean).map(line => {
      const tab = line.indexOf('\t');
      return [line.slice(tab+1), line.slice(0,tab)];
    }));
  } catch { /* The first deployment or an unavailable Git tree uses a full reconstruction. */ }
}
// The workflow already checked out this exact source with blob:none. Read its
// local tree objects without downloading artwork or asking GitHub for one huge
// recursive tree response (which can fail with HTTP 500 as the repo grows).
const objects = execFileSync('git', ['ls-tree', '-r', '--format=%(objecttype) %(objectname)', source], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const knownBlobs = new Set(objects.trim().split('\n').filter(line => line.startsWith('blob ')).map(line => line.slice(5)));
const entries = []; let total = 0;
async function walk(directory, prefix = '') {
  for (const file of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = prefix + file.name;
    if (file.isDirectory()) { await walk(resolve(directory, file.name), path + '/'); continue; }
    if (!file.isFile() || path.startsWith('public/assets/cards/') || path.startsWith('.git/') || path.startsWith('node_modules/')) throw new Error(`Invalid production artifact file: ${path}`);
    const bytes = await readFile(resolve(directory, file.name)); total += bytes.length;
    if (total > 100 * 1024 * 1024) throw new Error('Production artifact exceeds 100 MiB');
    const sha = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    const same = previous?.get(path) === '100644 blob ' + sha;
    previous?.delete(path);
    if (same) continue;
    if (!knownBlobs.has(sha)) {
      const created = await api('git/blobs', 'POST', { content: bytes.toString('base64'), encoding: 'base64' });
      if (created.sha !== sha) throw new Error(`GitHub content mismatch: ${path}`);
    }
    entries.push({ path, mode: '100644', type: 'blob', sha });
  }
}
await walk(root);
// Starting at the actual compact parent carries forward identical files. Delete
// anything absent from the complete new artifact, including retired assets.
if (previous) entries.unshift(...[...previous.keys()].map(path => ({path, mode:'100644', type:'blob', sha:null})));
// A News release can reach production before the full audit catches up.
// Keep that exact package if only the generated provenance would change.
const provenance = ['README.md', 'deployment/card-assets.json', 'public/release-version.json'];
if (previous && entries.length && entries.every(entry => entry.sha && provenance.includes(entry.path))) {
  const readPrevious = path => {
    try { return JSON.parse(execFileSync('git', ['show', parent+':'+path], {encoding:'utf8', maxBuffer:16*1024*1024, stdio:['ignore','pipe','pipe']})); }
    catch { return null; }
  };
  const live = readPrevious('public/release-version.json');
  const cards = readPrevious('deployment/card-assets.json');
  if (live?.schema === 1 && live.source === source && live.cardSource !== source &&
      /^[0-9a-f]{40}$/.test(live.cardSource) && cards?.schema === 1 && manifest.schema === 1 &&
      manifest.assets && cards.sourceCommit === live.cardSource && cards.repository === manifest.repository &&
      isDeepStrictEqual(cards.assets, manifest.assets) && await mainStillMatches() &&
      (await api('git/ref/heads/cloudflare-production'))?.object.sha === parent) {
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'package=' + parent + '\n');
    console.log('The isolated News package already contains this fully audited release. Rechecking its public URLs.');
    process.exit(0);
  }
}
let tree = previous ? {sha:parentTree} : undefined;
for (let offset = 0; offset < entries.length; offset += 48) {
  tree = await api('git/trees', 'POST', {
    ...(tree ? { base_tree: tree.sha } : {}), tree: entries.slice(offset, offset + 48),
  });
}
if (current && parentTree === tree.sha) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'package=' + parent + '\n');
  console.log('This production package is already published.'); process.exit(0);
}
let head = parent, commit;
for (let attempt = 1; ; attempt++) {
  commit = await api('git/commits', 'POST', { message: `Deploy source ${source} with private card storage`, tree: tree.sha, parents: [head] });
  if (!await mainStillMatches()) { console.log('Source advanced during packaging; this release was superseded.'); process.exit(0); }
  try {
    if (current) await api('git/refs/heads/cloudflare-production', 'PATCH', { sha: commit.sha, force: false });
    else await api('git/refs', 'POST', { ref: 'refs/heads/cloudflare-production', sha: commit.sha });
    break;
  } catch (error) {
    if (!current || attempt >= 3 || ![409, 422].includes(error.status)) throw error;
    const latest = (await api('git/ref/heads/cloudflare-production'))?.object.sha;
    if (!latest || latest === head) throw error;
    // An isolated News update may have just landed. This complete, checked
    // source already includes it and can advance the compact history normally.
    head = latest;
  }
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'package=' + commit.sha + '\n');
console.log(`Production package published: ${commit.sha}; ${entries.length} tree entries submitted, ${total} package bytes.`);
