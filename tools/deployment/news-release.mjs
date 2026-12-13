import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

const validSha = value => /^[0-9a-f]{40}$/.test(value);
const git = (args, options = {}) => execFileSync('git', args, {maxBuffer: 16 * 1024 * 1024, ...options});
const gitText = args => git(args).toString().trim();
const versionPath = 'public/release-version.json';

export function newsPath(path) {
  return /^public\/(?:index\.html|home\.css|news-theme\.css|forum\/(?:alternate-news|boot|forum)\.js)$/.test(path) ||
    /^public\/assets\/news\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.(?:webp|svg)$/.test(path);
}

const stylesheet = path => /^public\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.css$/.test(path) && !path.startsWith('public/assets/');
const pageShell = path => /^public\/(?:[a-z0-9-]+\/)*index\.html$/.test(path) && !path.startsWith('public/assets/');
const releaseFiles = ['.github/workflows/news-release.yml','tools/deployment/news-release.mjs','tests/publish-package.test.mjs'];

function changedPaths(before, source, cwd) {
  return git(['diff','--no-renames','--name-only','-z',before,source], {cwd}).toString().split('\0').filter(Boolean);
}

function presentationKind(paths) {
  if (paths.length && paths.every(newsPath)) return 'news';
  if (paths.some(stylesheet) && paths.every(path => stylesheet(path) || pageShell(path))) return 'styles';
  return '';
}

// Allow an entry page to point at the new revision of a stylesheet in this
// same push. Compare the rest of the original HTML byte for byte.
function withoutStyleRevisions(html, styles) {
  const markup = /<!--[\s\S]*?-->|<(script|style|title|textarea|noscript|iframe|noembed|noframes|xmp|template)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<[a-z][\w-]*\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  return html.replace(markup, tag => {
    // Match the site's ordinary stylesheet link as a complete tag. A similar
    // string inside an attribute, script, or comment is never a cache key.
    const link = /^<link\s+rel=(["'])stylesheet\1\s+href=(["'])(\/[a-z0-9/-]+\.css)(?:\?v=[\w.-]+)?\2\s*\/?>$/i.exec(tag);
    return link && styles.has('public' + link[3]) ? tag.replace(/\?v=[\w.-]+(?=["']\s*\/?>$)/, '') : tag;
  });
}

// Analyze both pinned files with the CSS parser already used by Wrangler.
// Features that can compute image URLs without a normal CSS import stay on
// the complete release path. Existing local and remote imports must match.
export async function sameStyleResources(before, after, build) {
  async function resources(contents) {
    if (/\\|(?:[-\w]*image-set|image|src|paint|element|attr)\s*\(/i.test(contents)) return null;
    const result = await build({
      stdin: {contents, loader:'css', sourcefile:'site.css'}, bundle:true, external:['*'],
      write:false, metafile:true, logLevel:'silent',
    });
    if (result.warnings.length) return null;
    return Object.values(result.metafile.outputs)[0].imports.map(item => item.kind + '\0' + item.path).sort();
  }
  const [old, next] = await Promise.all([resources(before), resources(after)]);
  return old !== null && next !== null && old.length === next.length && old.every((entry, i) => entry === next[i]);
}

function pinned(commit, cwd) {
  if (!validSha(commit)) throw new Error('Expected a full commit ID');
  try { git(['cat-file', '-e', commit + '^{commit}'], {cwd,stdio:'ignore'}); return; } catch {}
  git(['fetch', '--quiet', '--depth=1', '--no-tags', '--filter=blob:none', 'origin', commit], {cwd});
}

function tree(ref, paths, cwd) {
  return new Map(git(['ls-tree', '-rz', ref, '--', ...paths], {cwd}).toString().split('\0').filter(Boolean).map(entry => {
    const tab = entry.indexOf('\t');
    return [entry.slice(tab + 1), entry.slice(0, tab)];
  }));
}

function parentOf(commit, cwd) {
  const headers = git(['cat-file','-p',commit], {cwd}).toString().split('\n\n',1)[0];
  const parents = [...headers.matchAll(/^parent ([a-f0-9]{40})$/gm)];
  return parents.length === 1 ? parents[0][1] : null;
}

function matchingStylePages(before, after, paths, cwd) {
  const styles = new Set(paths.filter(stylesheet));
  const html = (ref, path) => git(['show', ref + ':' + path], {cwd}).toString();
  return styles.size > 0 && paths.filter(pageShell).every(path =>
    withoutStyleRevisions(html(before,path), styles) === withoutStyleRevisions(html(after,path), styles));
}

export function presentationRange(before, source, cwd) {
  const paths = changedPaths(before,source,cwd);
  const kind = presentationKind(paths);
  if (kind) return {from:before, to:source, kind};
  // A release-tool rollout can pick up a still-pending standalone style edit.
  // Never extract styles from a mixed commit or cross a later stylesheet edit.
  if (!paths.some(path => releaseFiles.includes(path)) ||
      !paths.every(path => releaseFiles.includes(path) || path === 'docs/small-deployments.md')) return null;
  let commit = before;
  for (let depth = 0; depth < 8; depth++) {
    const parent = parentOf(commit,cwd);
    if (!parent) break;
    pinned(parent,cwd);
    const files = changedPaths(parent,commit,cwd);
    if (presentationKind(files) === 'styles') {
      const wanted = tree(source,files,cwd), original = tree(commit,files,cwd);
      if (files.every(path => wanted.get(path) === original.get(path))) return {from:parent, to:commit, kind:'styles'};
      break;
    }
    if (files.some(stylesheet)) break;
    commit = parent;
  }
  return null;
}

// Apply the complete push or defer it. News requires its live dependencies.
// A style-only push must start from the exact files visitors already have.
export function changes(before, source, base, cwd) {
  const paths = changedPaths(before, source, cwd), kind = presentationKind(paths);
  if (!kind) return [];
  const dependencies = kind === 'news' ? [...paths, 'public/index.html', 'public/home.js', 'public/forum', 'src/worker.js', 'src/community'] : paths;
  const previous = tree(before, dependencies, cwd);
  const production = tree(base, dependencies, cwd);
  if (previous.size !== production.size || [...previous].some(([path, entry]) => production.get(path) !== entry)) return [];
  const next = tree(source, paths, cwd);
  if (paths.some(path => !/^100644 blob [0-9a-f]{40}$/.test(next.get(path) || ''))) return [];
  if (kind === 'styles') {
    if (paths.some(path => !/^100644 blob [0-9a-f]{40}$/.test(previous.get(path) || ''))) return [];
    if (!matchingStylePages(before,source,paths,cwd)) return [];
  }
  return paths.map(path => ({path, oid: next.get(path).split(' ')[2]}));
}

// Rapid edits may reach main before an earlier candidate can publish. Take the
// longest contiguous presentation change whose complete preimage is still live.
export function pendingChanges(before, source, base, liveSource, cwd) {
  const latest = changedPaths(before,source,cwd);
  if (!presentationKind(latest)) return [];
  const starts = [before], touched = new Set(latest);
  for (let previous = before, depth = 0; previous !== liveSource; depth++) {
    const parent = parentOf(previous,cwd);
    if (!parent) break;
    pinned(parent,cwd);
    const earlier = changedPaths(parent,previous,cwd);
    if (!presentationKind(earlier)) break;
    if (depth === 8) return []; // Defer a longer burst rather than publishing only its tail.
    starts.push(parent);
    for (const path of earlier) touched.add(path);
    previous = parent;
  }
  const live = tree(base,[...touched],cwd), desired = tree(source,[...touched],cwd);
  const pending = new Set([...touched].filter(path => live.get(path) !== desired.get(path)));
  if (!pending.size) return [];
  for (const start of starts.reverse()) {
    const candidate = changes(start,source,base,cwd);
    if (candidate.length === pending.size && candidate.every(file => pending.has(file.path))) return candidate;
  }
  return [];
}

async function output(name, value) {
  if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, name + '=' + value + '\n', {flag:'a'});
}
async function run() {
  const [mode, before, source, base, directory] = process.argv.slice(2);
  if (mode === 'classify') {
    if (before === '0'.repeat(40)) return;
    for (const ref of [before, source]) pinned(ref);
    const paths = changedPaths(before,source);
    await output('release_tests', String(paths.some(path => releaseFiles.includes(path))));
    await output('kind', presentationRange(before,source)?.kind || '');
    return;
  }
  if (!['prepare', 'styles', 'publish'].includes(mode)) throw new Error('Use classify, prepare, styles or publish');
  for (const ref of [before, source, base]) pinned(ref);
  const marker = tree(base, [versionPath]).get(versionPath);
  if (!marker) { console.log('Waiting for the first verified production baseline.'); return; }
  const baseline = JSON.parse(gitText(['show', base + ':' + versionPath]));
  const manifest = JSON.parse(gitText(['show', base + ':deployment/card-assets.json']));
  if (baseline.schema !== 1 || !validSha(baseline.source) || baseline.cardSource !== manifest.sourceCommit || !validSha(baseline.cardSource)) {
    throw new Error('Invalid production baseline');
  }
  const range = presentationRange(before,source);
  if (!range) return;
  const files = pendingChanges(range.from, range.to, base, baseline.source);
  if (!files.length) { console.log('This push will use the regular release checks.'); return; }
  if (range.to !== source) {
    const paths = files.map(file => file.path);
    const desired = tree(source,paths), live = tree(base,paths);
    if (files.some(file => (!stylesheet(file.path) && !pageShell(file.path)) ||
        !/^100644 blob [0-9a-f]{40}$/.test(live.get(file.path) || '') || desired.get(file.path) !== '100644 blob ' + file.oid) ||
        !matchingStylePages(base,source,paths)) {
      console.log('The queued style change no longer matches main.'); return;
    }
    console.log('Checking the still-current stylesheet change from ' + range.to);
  }
  const styleOnly = range.to !== source || !files.every(file => newsPath(file.path));
  if (mode === 'styles') {
    if (styleOnly) {
      const require = createRequire(resolve(directory, 'package.json'));
      const {build} = createRequire(require.resolve('wrangler/package.json'))('esbuild');
      for (const {path} of files.filter(file => stylesheet(file.path))) {
        if (!await sameStyleResources(git(['show', base + ':' + path]).toString(), git(['show', source + ':' + path]).toString(), build)) {
          console.log(path + ' needs the complete release to verify its dependencies.'); return;
        }
      }
    }
    await output('compatible', 'true');
    return;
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
    console.log('Testing production with ' + files.length + ' changed ' + (styleOnly ? 'presentation' : 'News') + ' files.');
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
      'commit-tree',root,'-p',base,'-m','Publish site presentation from '+source+' on card release '+baseline.cardSource]);
    if (tip('main') !== source) { console.log('A newer main push will be checked.'); return; }
    try { git(['push','origin',commit+':refs/heads/cloudflare-production'], {stdio:'inherit'}); }
    catch (error) {
      if (tip('cloudflare-production') === base) throw error;
      console.log('Another checked package reached production first. The regular release will reconcile this change.'); return;
    }
    await output('package', commit);
  } finally { await rm(temp,{recursive:true,force:true}); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch(e => { console.error(e.message); process.exitCode = 1; });
}
