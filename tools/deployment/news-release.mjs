import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const validSha = value => /^[0-9a-f]{40}$/.test(value);
const git = (args, options = {}) => execFileSync('git', args, {maxBuffer: 16 * 1024 * 1024, ...options});
const gitText = args => git(args).toString().trim();
const versionPath = 'public/release-version.json';

export function newsPath(path) {
  return /^public\/(?:index\.html|home\.css|news-theme\.css|forum\/(?:alternate-news|boot|forum)\.js)$/.test(path) ||
    /^public\/assets\/news\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.(?:webp|svg)$/.test(path);
}

function pinned(commit) {
  if (!validSha(commit)) throw new Error('Expected a full commit ID');
  try { git(['cat-file', '-e', commit + '^{commit}'], {stdio:'ignore'}); return; } catch {}
  git(['fetch', '--quiet', '--depth=1', '--no-tags', '--filter=blob:none', 'origin', commit]);
}

function tree(ref, paths, cwd) {
  return new Map(git(['ls-tree', '-rz', ref, '--', ...paths], {cwd}).toString().split('\0').filter(Boolean).map(entry => {
    const tab = entry.indexOf('\t');
    return [entry.slice(tab + 1), entry.slice(0, tab)];
  }));
}

// Apply the complete push or defer it. The News modules and their API must match
// the production package on which the candidate will actually run.
export function changes(before, source, base, cwd) {
  const paths = git(['diff', '--no-renames', '--name-only', '-z', before, source], {cwd}).toString().split('\0').filter(Boolean);
  if (!paths.length || !paths.every(newsPath)) return [];
  const dependencies = [...paths, 'public/index.html', 'public/home.js', 'public/forum', 'src/worker.js', 'src/community'];
  const previous = tree(before, dependencies, cwd);
  const production = tree(base, dependencies, cwd);
  if (previous.size !== production.size || [...previous].some(([path, entry]) => production.get(path) !== entry)) return [];
  const next = tree(source, paths, cwd);
  if (paths.some(path => !/^100644 blob [0-9a-f]{40}$/.test(next.get(path) || ''))) return [];
  return paths.map(path => ({path, oid: next.get(path).split(' ')[2]}));
}

async function output(name, value) {
  if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, name + '=' + value + '\n', {flag:'a'});
}
async function run() {
  const [mode, before, source, base, directory] = process.argv.slice(2);
  if (!['prepare', 'publish'].includes(mode)) throw new Error('Use prepare or publish');
  for (const ref of [before, source, base]) pinned(ref);
  const files = changes(before, source, base);
  if (!files.length) { console.log('This push will use the regular release checks.'); return; }
  const marker = tree(base, [versionPath]).get(versionPath);
  if (!marker) { console.log('Waiting for the first verified production baseline.'); return; }
  const baseline = JSON.parse(gitText(['show', base + ':' + versionPath]));
  const manifest = JSON.parse(gitText(['show', base + ':deployment/card-assets.json']));
  if (baseline.schema !== 1 || !validSha(baseline.source) || baseline.cardSource !== manifest.sourceCommit || !validSha(baseline.cardSource)) {
    throw new Error('Invalid production baseline');
  }
  const response = await fetch('https://dragonballocg.com/release-version.json', {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000)});
  if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json') ||
      (await response.text()).trim() !== gitText(['show', base + ':' + versionPath])) {
    console.log('The preceding package is still deploying. The regular release will reconcile this push.'); return;
  }
  const version = JSON.stringify({schema:1, source, cardSource:baseline.cardSource}) + '\n';
  if (mode === 'prepare') {
    const root = resolve(directory);
    if (git(['rev-parse','HEAD'], {cwd:root}).toString().trim() !== base) throw new Error('Production checkout moved');
    for (const {path} of files) {
      await mkdir(dirname(join(root, path)), {recursive:true});
      await writeFile(join(root, path), git(['show', source + ':' + path]));
    }
    await writeFile(join(root, versionPath), version);
    await copyFile('tests/forum-news.test.js', join(root, 'tests/forum-news.test.js'));
    for (const {path} of files.filter(file => file.path.endsWith('.js'))) {
      execFileSync(process.execPath, ['--check', join(root, path)], {stdio:'inherit'});
    }
    await output('eligible', 'true');
    console.log('Testing production with ' + files.length + ' changed News files.');
    return;
  }
  const tip = branch => gitText(['ls-remote', '--exit-code', 'origin', 'refs/heads/' + branch]).split(/\s/)[0];
  if (tip('main') !== source || tip('cloudflare-production') !== base) {
    console.log('The source or the tested production baseline advanced.'); return;
  }
  const temp = await mkdtemp(join(tmpdir(), 'news-index-'));
  try {
    const env = {...process.env, GIT_INDEX_FILE:join(temp,'index')};
    git(['read-tree', base], {env});
    const versionOid = git(['hash-object','-w','--stdin'], {input:version}).toString().trim();
    const entries = [...files, {path:versionPath, oid:versionOid}];
    git(['update-index','-z','--index-info'], {env,input:entries.map(f=>'100644 '+f.oid+'\t'+f.path+'\0').join('')});
    const root = git(['write-tree'], {env}).toString().trim();
    const commit = gitText(['-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit-tree',root,'-p',base,'-m','Publish News files from '+source+' on card release '+baseline.cardSource]);
    if (tip('main') !== source) { console.log('A newer main push will be checked.'); return; }
    git(['push','origin',commit+':refs/heads/cloudflare-production'], {stdio:'inherit'});
    await output('package', commit);
  } finally { await rm(temp,{recursive:true,force:true}); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch(e => { console.error(e.message); process.exitCode = 1; });
}
