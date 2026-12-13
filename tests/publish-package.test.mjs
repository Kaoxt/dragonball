import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {changes, pendingChanges, presentationRange, sameStyleResources} from '../tools/deployment/news-release.mjs';
import {createRequire} from 'node:module';
import {verify} from '../tools/deployment/verify-live.mjs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawnSync} from 'node:child_process';
const publisher=fileURLToPath(new URL('../tools/deployment/publish-package.mjs',import.meta.url));

async function fixture(t, {mismatch=false,advance=false,race=false,compact=false,newsPackage=''}={}) {
  const root=await mkdtemp(join(tmpdir(),'publish-package-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const repo=join(root,'repo'),artifact=join(root,'artifact'),requests=join(root,'requests.json');
  await mkdir(join(repo,'nested'),{recursive:true});
  await mkdir(join(artifact,'deployment'),{recursive:true});
  await writeFile(join(repo,'nested','card image.txt'),'unchanged source bytes');
  const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init');git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-m','Fixture');
  const source=git('rev-parse','HEAD'),blob=git('rev-parse','HEAD:nested/card image.txt');
  await writeFile(join(artifact,'source.txt'),'unchanged source bytes');
  await writeFile(join(artifact,'deployment','card-assets.json'),JSON.stringify({repository:'Kaoxt/dragonball',sourceCommit:mismatch?'f'.repeat(40):source}));
  let parent='a'.repeat(40);
  if (compact || newsPackage) {
    git('switch','--orphan','production');
    await writeFile(join(repo,'source.txt'),'unchanged source bytes');
    if (!newsPackage) await writeFile(join(repo,'retired.css'),'removed');
    else {
      const old='f'.repeat(40), assets={'/assets/cards/front.webp':{sha256:'1'.repeat(64)}};
      for (const [directory,cardSource] of [[repo,old],[artifact,source]]) {
        await mkdir(join(directory,'deployment'),{recursive:true});
        await mkdir(join(directory,'public'),{recursive:true});
        const bytes=newsPackage==='different' && directory===repo ? {} : assets;
        await writeFile(join(directory,'deployment/card-assets.json'),JSON.stringify({schema:1,repository:'Kaoxt/dragonball',sourceCommit:cardSource,assets:bytes}));
        await writeFile(join(directory,'public/release-version.json'),JSON.stringify({schema:1,source,cardSource}));
        await writeFile(join(directory,'README.md'),'generated from '+cardSource);
      }
    }
    git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','Old compact package');
    parent=git('rev-parse','HEAD');
  }
  const preload=join(root,'mock-api.mjs');
  await writeFile(preload, `
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const calls=[];let mainReads=0,productionReads=0,updates=0;
globalThis.fetch=async (url,options)=>{
 const path=new URL(url).pathname.replace('/repos/Kaoxt/dragonball/','');
 const body=options.body?JSON.parse(options.body):null;
 calls.push({path,method:options.method,body});writeFileSync(${JSON.stringify(requests)},JSON.stringify(calls));
 let result;
 if(path==='git/ref/heads/main')result={object:{sha:${JSON.stringify(advance)}&&++mainReads>1?'e'.repeat(40):${JSON.stringify(source)}}};
 else if(path==='git/ref/heads/cloudflare-production')result={object:{sha:${JSON.stringify(race)}&&++productionReads>1?'e'.repeat(40):${JSON.stringify(parent)}}};
 else if(path==='git/commits/'+${JSON.stringify(parent)})result={tree:{sha:'b'.repeat(40)}};
 else if(path==='git/blobs'&&options.method==='POST'){
  const bytes=Buffer.from(body.content,'base64');result={sha:createHash('sha1').update('blob '+bytes.length+'\\0').update(bytes).digest('hex')};
 }else if(path==='git/trees'&&options.method==='POST')result={sha:'c'.repeat(40)};
 else if(path==='git/commits'&&options.method==='POST')result={sha:'d'.repeat(40)};
 else if(path==='git/refs/heads/cloudflare-production'&&options.method==='PATCH'){if(${JSON.stringify(race)}&&++updates===1)return new Response('{}',{status:422}); result={object:{sha:body.sha}};}
 else throw new Error('Unexpected GitHub API request: '+options.method+' '+path);
 return new Response(JSON.stringify(result),{status:200});
};
`);
  const result=spawnSync(process.execPath,['--import',preload,publisher,artifact],{
    cwd:repo,encoding:'utf8',env:{...process.env,GITHUB_TOKEN:'test-token-only',SOURCE_COMMIT:source},
  });
  const calls=await readFile(requests,'utf8').then(JSON.parse).catch(()=>[]);
  return {result,calls,blob};
}

test('publisher reuses locally known blobs without requesting the recursive GitHub tree',async t=>{
  const {result,calls,blob}=await fixture(t);
  assert.equal(result.status,0,result.stderr);
  assert.equal(calls.some(c=>c.path.includes('recursive')||c.method==='GET'&&c.path.startsWith('git/trees/')),false);
  const uploads=calls.filter(c=>c.path==='git/blobs');
  assert.equal(uploads.length,1,'only the generated manifest is uploaded');
  const tree=calls.find(c=>c.path==='git/trees').body.tree;
  assert.equal(tree.find(e=>e.path==='source.txt').sha,blob);
  assert.deepEqual(calls.find(c=>c.path==='git/commits').body.parents,['a'.repeat(40)]);
  assert.deepEqual(calls.at(-1).body,{sha:'d'.repeat(40),force:false});
});
test('a mismatched artifact fails before any GitHub read or write',async t=>{
  const {result,calls}=await fixture(t,{mismatch:true});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Artifact source does not match/);assert.equal(calls.length,0);
});
test('a newer source during packaging prevents the production branch update',async t=>{
  const {result,calls}=await fixture(t,{advance:true});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/superseded/);
  assert.equal(calls.some(c=>c.method==='PATCH'),false);
});

test('a concurrent News push preserves its history when the full release follows', async t => {
  const {result,calls} = await fixture(t,{race:true});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(calls.filter(c=>c.path==='git/commits').map(c=>c.body.parents),[['a'.repeat(40)],['e'.repeat(40)]]);
  assert.ok(calls.filter(c=>c.method==='PATCH').every(c=>c.body.force===false));
});

test('only an isolated presentation change on a matching production baseline can publish early', async t => {
  const root = await mkdtemp(join(tmpdir(),'news-baseline-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const save = msg => {git('add','.'); git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm',msg);return git('rev-parse','HEAD');};
  await mkdir(join(root,'public','forum'),{recursive:true});
  await mkdir(join(root,'public','assets','cards'),{recursive:true});
  await writeFile(join(root,'public','index.html'),'old home');
  await writeFile(join(root,'public','forum','common.js'),'old API');
  git('init','-q');
  const live=save('live');
  await writeFile(join(root,'public','assets','cards','card.webp'),'new front');
  const artwork=save('pending artwork');
  await writeFile(join(root,'public','index.html'),'new home');
  const news=save('News alone');
  assert.deepEqual(changes(artwork,news,live,root).map(f=>f.path),['public/index.html']);
  assert.deepEqual(changes(live,news,live,root),[], 'a mixed push stays together');
  assert.deepEqual(changes(artwork,news,news,root),[], 'preimage drift defers to the full release');
  await writeFile(join(root,'public','forum','common.js'),'changed API');
  const api=save('changed dependencies');
  await writeFile(join(root,'public','home.css'),'article {}');
  assert.deepEqual(changes(api,save('more news'),news,root),[], 'unshipped News dependencies stay together');
});

test('a 200 response alone does not prove a changed file or rendered page is live',async()=>{
  const bytes=Buffer.from('approved');
  const sha256=createHash('sha256').update(bytes).digest('hex');
  const oid=createHash('sha1').update('blob 8\0').update(bytes).digest('hex');
  const get=value=>async()=>new Response(value,{status:200});
  await verify({url:'/example.webp',sha256},get(bytes));
  await verify({url:'/',oid},get(bytes));
  await assert.rejects(verify({url:'/example.webp',sha256},get('older')),/different bytes/);
  await assert.rejects(verify({url:'/',oid},get('stale page')),/different bytes/);
  await assert.rejects(verify({url:'/missing',removed:true},get(bytes)),/still resolves/);
  await assert.rejects(verify({url:'/api/forum?view=news',news:true},get('{}')),/articles/);
});

test('an isolated style push includes only compatible CSS and its cache keys on the live pages', async t => {
  const root = await mkdtemp(join(tmpdir(), 'style-baseline-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const git = (...args) => execFileSync('git', args, {cwd:root,encoding:'utf8'}).trim();
  const save = () => {
    git('add','.');
    git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','Fixture');
    return git('rev-parse','HEAD');
  };
  const css = 'public/arena/experience.css', page = 'public/arena/index.html';
  const html = revision => '<link rel="stylesheet" href="/arena/experience.css?v=' + revision + '">' +
    '<main>Arena</main><div data-example=\'<link rel="stylesheet" href="/arena/experience.css?v=example">\'></div>';
  await mkdir(join(root,'public','arena'),{recursive:true});
  await mkdir(join(root,'public','cards'),{recursive:true});
  git('init','-q');
  await writeFile(join(root,css),'button { border-width: 1px }');
  await writeFile(join(root,'public/navigation.css'),'nav { gap: 1px }');
  await writeFile(join(root,page),html('old'));
  const live = save();
  await writeFile(join(root,'public/cards/catalog.js'),'// unpublished card set');
  const art = save();
  await writeFile(join(root,css),'button { border-width: 2px }');
  await writeFile(join(root,page),html('new'));
  const style = save();
  const paths = (from, to, base = live) => changes(from,to,base,root).map(item => item.path);
  assert.deepEqual(paths(art,style),[css,page]);
  await writeFile(join(root,'public/navigation.css'),'nav { gap: 2px }');
  const navigation = save();
  assert.deepEqual(pendingChanges(style,navigation,live,live,root).map(file => file.path),[css,page,'public/navigation.css']);
  assert.deepEqual(pendingChanges(style,navigation,style,style,root).map(file => file.path),['public/navigation.css']);
  await writeFile(join(root,css),'button { border-width: 1px }');
  const reverted = save();
  assert.deepEqual(pendingChanges(navigation,reverted,style,style,root).map(file => file.path),[css,'public/navigation.css']);
  git('checkout','--quiet','--detach',style);
  assert.deepEqual(paths(live,style),[], 'a mixed card and CSS push stays together');
  assert.deepEqual(paths(art,style,style),[], 'a different live preimage cannot be overwritten');
  await writeFile(join(root,page),html('new').replace('Arena</main>', 'New markup</main>'));
  assert.deepEqual(paths(art,save()),[], 'new markup can have unshipped dependencies');
  await writeFile(join(root,page),html('new') + '<script src="/game.js"></script>');
  assert.deepEqual(paths(art,save()),[], 'executable changes wait for the complete release');
  await writeFile(join(root,page),html('new').replace('/arena/experience.css','/unshipped.css'));
  assert.deepEqual(paths(art,save()),[], 'a different stylesheet is not a cache-key edit');
  await writeFile(join(root,page),html('new').replace('?v=example','?v=changed'));
  assert.deepEqual(paths(art,save()),[], 'text resembling a stylesheet link inside another attribute remains protected');
  git('checkout','--quiet','--detach',style);
  await mkdir(join(root,'tests'));
  await writeFile(join(root,'tests/card-audit.test.js'),'// catalog revision');
  const auditFix = save();
  assert.equal(presentationRange(style,auditFix,root),null);
  await writeFile(join(root,'tests/publish-package.test.mjs'),'// release check');
  const rollout = save();
  assert.deepEqual(presentationRange(auditFix,rollout,root),{from:art,to:style,kind:'styles'});
  git('checkout','--quiet','--detach',auditFix);
  await writeFile(join(root,page),html('new') + '<script src="/new.js"></script>');
  const newerPage = save();
  await writeFile(join(root,'tests/publish-package.test.mjs'),'// release check');
  assert.equal(presentationRange(newerPage,save(),root),null, 'a newer version of the page stays together with its dependencies');
  git('checkout','--quiet','--detach',auditFix);
  await writeFile(join(root,'public/navigation.css'),'nav { gap: 3px }');
  await writeFile(join(root,'public/cards/catalog.js'),'// mixed card and style commit');
  const mixed = save();
  await writeFile(join(root,'tests/publish-package.test.mjs'),'// release check');
  assert.equal(presentationRange(mixed,save(),root),null, 'a mixed change cannot supply or be crossed for a pending style edit');
});

test('style-only checks reject changed or computed asset URLs and preserve parsed CSS imports', async () => {
  const require = createRequire(import.meta.url);
  const {build} = createRequire(require.resolve('wrangler/package.json'))('esbuild');
  const before = '@import "/base.css"; .button { background: url(/paper.webp); border-width: 1px }';
  assert.equal(await sameStyleResources(before, before.replace('1px', '2px'), build),true);
  for (const next of [
    before.replace('paper.webp','missing.webp'), before.replace('/base.css','/unreleased.css'),
    before + '.button { background: image-set("missing.webp" 2x) }',
  ]) assert.equal(await sameStyleResources(before,next,build),false);
});

test('incremental publishing reuses identical files and removes retired paths', async t => {
  const {result,calls}=await fixture(t,{compact:true});
  assert.equal(result.status,0,result.stderr);
  const tree=calls.find(call=>call.path==='git/trees').body;
  assert.equal(tree.base_tree,'b'.repeat(40));
  assert.deepEqual(tree.tree.map(entry=>entry.path),['retired.css','deployment/card-assets.json']);
  assert.equal(tree.tree[0].sha,null);
});

test('a full audit reuses an identical News package without another Cloudflare build',async t=>{
  const {result,calls}=await fixture(t,{newsPackage:'same'});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/already contains this fully audited release/);
  assert.ok(!calls.some(call=>call.path==='git/trees'||call.method==='PATCH'));
});
test('a changed card manifest still publishes after an isolated News release',async t=>{
  const {result,calls}=await fixture(t,{newsPackage:'different'});
  assert.equal(result.status,0,result.stderr);
  assert.ok(calls.some(call=>call.method==='PATCH'));
});
