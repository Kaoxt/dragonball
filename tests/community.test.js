import { arenaReportsSchema, arenaReportsRequest } from '../src/community/arena-reports.js';
import {decksRequest} from '../src/community/decks-api.js';
import { avatarRequest, AVATAR_LIMIT } from '../src/community/avatar-upload.js';
import { forumImageRequest, FORUM_IMAGE_LIMIT } from '../src/community/forum-images.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { authSchema,authRequest } from '../src/community/auth.js';
import { forumDb } from '../src/community/forum.js';
import { onRequestGet,onRequestPost } from '../src/community/forum-api.js';
import { database } from '../src/community/database.js';
import { hash,previousLogin } from '../src/community/session.js';
import { migrateKurtUsername, migrateKaoxtIdentity, grantKaoxtAdministrator, grantJarrettAdministrator } from '../src/community/account-migrations.js';
import { recordTopicView } from '../src/community/topic-views.js';
function storage(){const db=new DatabaseSync(':memory:');return {sql:{exec(query,...args){const p=db.prepare(query);let values;try{values=p.all(...args);}catch(e){throw e;}return {toArray:()=>values};}},transactionSync(fn){db.exec('SAVEPOINT tx');try{const r=fn();db.exec('RELEASE tx');return r;}catch(e){db.exec('ROLLBACK TO tx; RELEASE tx');throw e;}}};}
async function fixture(){const env={DB:database(storage()),OWNER_SETUP_HASH:hash('test-owner-code')};authSchema(env.DB);await forumDb(env);const cookies={};return {env,cookies,async auth(who,action,data,origin='https://dragonball.test'){const request=new Request('https://dragonball.test/api/auth/'+action,{method:data?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':who,Cookie:cookies[who]||''},...(data?{body:JSON.stringify(data)}:{})});const r=await authRequest(request,env);const cookie=r.headers.get('set-cookie');if(cookie)cookies[who]=cookie.split(';')[0];return {status:r.status,data:await r.json(),cookie};},async forum(who,data,params={},origin='https://dragonball.test'){const request=new Request('https://dragonball.test/api/forum?'+new URLSearchParams(params),{method:data?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookies[who]||''},...(data?{body:JSON.stringify(data)}:{})});const r=await(data?onRequestPost:onRequestGet)({env,request});return {status:r.status,data:await r.json()};},async register(who){const r=await this.auth(who,'register',{username:who,password:'My private password 123!'});assert.equal(r.status,201,JSON.stringify(r));return r;}};}
const topic={action:'topic',categoryId:1,title:'My first Dragon Ball deck',body:'What do you think of this deck?'};
test('card finish belongs to the account, survives a new session, and rejects foreign writes', async () => {
 const f=await fixture();await f.register('alice');await f.register('bob');
 const initial=await f.auth('alice','card-finish');
 assert.equal(initial.data.finish,'foil');
 const userId=initial.data.userId;
 assert.equal((await f.auth('alice','card-finish',{userId,finish:'regular'})).status,200);
 assert.equal((await f.auth('alice','card-finish')).data.finish,'regular');
 assert.equal((await f.auth('bob','card-finish')).data.finish,'foil');
 assert.equal((await f.auth('bob','card-finish',{userId,finish:'regular'})).status,409);
 assert.equal((await f.auth('guest','card-finish',{userId,finish:'regular'})).status,401);
 assert.equal((await f.auth('alice','card-finish',{userId,finish:'invalid'})).status,400);
 assert.equal((await f.auth('alice','card-finish',{userId,finish:'foil'},'https://evil.test')).status,403);
 await f.auth('new-device','login',{username:'alice',password:'My private password 123!'});
 assert.equal((await f.auth('new-device','card-finish')).data.finish,'regular');
 await f.auth('alice','profile',{displayName:'Alice updated'});
 assert.equal((await f.auth('alice','card-finish')).data.finish,'regular');
 authSchema(f.env.DB);
 assert.equal((await f.auth('alice','card-finish')).data.finish,'regular','schema is safe to repeat');
 await f.auth('new-device','card-finish',{userId,finish:'foil'});
 assert.equal((await f.auth('alice','card-finish')).data.finish,'foil');
 assert.deepEqual((await f.auth('guest','card-finish')).data,{userId:null,finish:'foil'});
});
test('Turnstile protects login and recovery before session or password changes',async t=>{
 const f=await fixture(),created=await f.register('alice');
 const oldCookie=f.cookies.alice;
 f.env.TURNSTILE_SITE_KEY='public-site-key';f.env.TURNSTILE_SECRET_KEY='private-server-key';
 let result={success:true,hostname:'dragonball.test',action:'login'};
 t.mock.method(globalThis,'fetch',async()=>Response.json(result));
 const login={username:'alice',password:'My private password 123!'};
 const recover={username:'alice',password:'Replacement password 123!',recoveryCode:created.data.recoveryCode};
 const before=f.env.DB.prepare('SELECT password_version FROM auth_accounts').first().password_version;
 for(const action of ['login','recover']){
  const data=action==='login'?login:recover;
  assert.equal((await f.auth(action+'missing',action,data)).status,400);
  result={success:true,hostname:'dragonball.test',action:'register'};
  assert.equal((await f.auth(action+'wrongaction',action,{...data,'cf-turnstile-response':'token'})).status,400);
  result={success:true,hostname:'other.test',action};
  assert.equal((await f.auth(action+'wronghost',action,{...data,'cf-turnstile-response':'token'})).status,400);
  result={success:false,'error-codes':['timeout-or-duplicate']};
  assert.equal((await f.auth(action+'replayed',action,{...data,'cf-turnstile-response':'token'})).status,400);
 }
 assert.equal(f.env.DB.prepare('SELECT password_version FROM auth_accounts').first().password_version,before);
 assert.equal(f.env.DB.prepare('SELECT COUNT(*) AS n FROM auth_sessions').first().n,1);
 result={success:true,hostname:'dragonball.test',action:'login'};
 assert.equal((await f.auth('validlogin','login',{...login,'cf-turnstile-response':'token'})).status,200);
 result={success:true,hostname:'dragonball.test',action:'recover'};
 assert.equal((await f.auth('validrecover','recover',{...recover,'cf-turnstile-response':'token'})).status,200);
 f.cookies.alice=oldCookie;
 assert.equal((await f.auth('alice','session')).data.user,null);
 assert.equal(f.env.DB.prepare('SELECT password_version FROM auth_accounts').first().password_version,before+1);
});
test('topic views count visits, deduplicate refreshes, and ignore pagination and hidden topics',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const id=(await f.forum('alice',topic)).data.id;
 assert.equal((await f.forum(null,null,{view:'topic',id})).data.topic.view_count,1);
 assert.equal((await f.forum(null,null,{view:'topic',id})).data.topic.view_count,1);
 assert.equal((await f.forum('bob',null,{view:'topic',id,after:1})).data.topic.view_count,1);
 assert.equal((await f.forum('bob',null,{view:'topic',id})).data.topic.view_count,2);
 assert.equal((await f.forum(null,null,{view:'list'})).data.topics[0].view_count,2);
 const member=(await f.auth('bob','session')).data.user,request=new Request('https://dragonball.test/');
 assert.equal(recordTopicView(f.env.DB,request,member,id,Date.now()+1800001),3);
 await f.auth('alice','claim-owner',{code:'test-owner-code'});
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(id).run();
 assert.equal((await f.forum(null,null,{view:'topic',id})).status,404);
 assert.equal((await f.forum('alice',null,{view:'topic',id})).data.topic.view_count,3);
});
test('forum NEW badges follow member reads and the last seven days of visible posts for guests',async()=>{
 const f=await fixture(),db=f.env.DB;
 await f.register('alice');await f.register('bob');
 const badge=async who=>(await f.forum(who,null,{view:'categories'})).data.categories.find(c=>c.id===1).has_new;
 const id=(await f.forum('alice',topic)).data.id;
 const daysAgo=n=>new Date(Date.now()-n*86400000).toISOString();
 db.prepare('UPDATE forum_topics SET created_at=? WHERE id=?').bind(daysAgo(6),id).run();
 assert.equal(await badge(null),1);
 // A recent edit or moderation timestamp does not make an old post new.
 db.prepare('UPDATE forum_topics SET created_at=? WHERE id=?').bind(daysAgo(8),id).run();
 assert.equal(await badge(null),0);
 assert.equal(await badge('alice'),0);
 assert.equal(await badge('bob'),1);
 await f.forum('bob',null,{view:'topic',id});
 assert.equal(await badge('bob'),0);
 const reply=(await f.forum('alice',{action:'reply',id,body:'One more idea.'})).data.id;
 assert.equal(await badge('alice'),0);
 assert.equal(await badge('bob'),1);
 assert.equal(await badge(null),1);
 db.prepare('UPDATE forum_replies SET hidden=1 WHERE id=?').bind(reply).run();
 const hidden=(await f.forum('alice',topic)).data.id;
 db.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(hidden).run();
 assert.equal(await badge('bob'),0);
 assert.equal(await badge(null),0);
});
test('subforum NEW badges agree across the index, section and parent listing',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const categories=async params=>(await f.forum('bob',null,params)).data.categories;
 const index={view:'categories'},parent={view:'list',category:6};
 const child=(await categories(index)).find(c=>c.parent_id===6);
 await f.forum('alice',{...topic,categoryId:child.id});
 const views=[index,{view:'section',id:child.section_id},parent];
 const badges=()=>Promise.all(views.map(async params=>(await categories(params)).find(c=>c.id===child.id).has_new));
 assert.deepEqual(await badges(),[1,1,1]);
 assert.equal((await categories(index)).find(c=>c.id===6).has_new,0);
 await f.forum('bob',{action:'markForumRead',id:child.id});
 assert.deepEqual(await badges(),[0,0,0]);
});
test('mark forum read applies to the account across pages and only to visible topics in that forum',async()=>{
 const f=await fixture(),db=f.env.DB;
 for(const user of ['alice','bob','carol'])await f.register(user);
 const reader=(await f.auth('bob','session')).data.user;
 const id=(await f.forum('alice',topic)).data.id;
 const other=(await f.forum('alice',{...topic,categoryId:2})).data.id;
 const hidden=(await f.forum('alice',topic)).data.id;
 db.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(hidden).run();
 for(let i=0;i<25;i++)db.prepare(`INSERT INTO forum_topics(member_id,category_id,title,body,created_at,updated_at)
   SELECT member_id,category_id,title,body,created_at,updated_at FROM forum_topics WHERE id=?`).bind(id).run();
 for(const topicId of [id,other]){
   await f.forum('bob',{action:'follow',id:topicId,following:true});
   await f.forum('alice',{action:'reply',id:topicId,body:`Hello @[bob](member:${reader.memberId})`});
 }
 const list=async (who,category=1,page=1)=>(await f.forum(who,null,{view:'list',category,page})).data.topics;
 const follows=async ()=>(await f.forum('bob',null,{view:'self'})).data.follows.unread;
 const mark={action:'markForumRead',id:1};
 assert.equal((await f.forum(null,mark)).status,401);
 assert.equal((await f.forum('bob',mark,{},'https://evil.test')).status,403);
 assert.equal((await f.forum('bob',{...mark,id:99999})).status,404);
 assert.equal(await follows(),2);
 assert.ok((await list('bob')).every(t=>t.unread));
 assert.ok((await list('bob',1,2))[0].unread);
 assert.equal((await f.forum('bob',mark)).status,200);
 assert.equal((await f.forum('bob',mark)).status,200);
 assert.ok((await list('bob')).every(t=>!t.unread));
 assert.equal((await list('bob',1,2))[0].unread,0);
 assert.ok((await list('carol')).every(t=>t.unread));
 assert.ok((await list('bob',2))[0].unread);
 assert.equal(await follows(),1);
 assert.equal((await f.forum('bob',null,{view:'alerts'})).data.notifications,2);
 db.prepare('UPDATE forum_topics SET hidden=0 WHERE id=?').bind(hidden).run();
 await f.forum('alice',{action:'reply',id,body:'One more reply'});
 const next=(await f.forum('carol',topic)).data.id;
 const unread=(await f.forum('bob',null,{view:'list',category:1,filter:'unread',page:2})).data;
 assert.equal(unread.total,3);
 assert.equal(unread.page,1);
 assert.deepEqual(unread.topics.map(t=>t.id).sort(),[hidden,id,next].sort());
});
test('topic reads advance only through visible replies served, including accounts without a forum profile',async()=>{
 const f=await fixture(),db=f.env.DB;
 await f.register('alice');await f.register('bob');
 db.prepare("DELETE FROM forum_members WHERE author='bob'").run();
 const id=(await f.forum('alice',topic)).data.id;
 const unread=async who=>(await f.forum(who,null,{view:'list',category:1})).data.topics[0].unread;
 const read=async args=>(await f.forum('bob',null,{view:'topic',id,...args})).data;
 assert.equal(await unread('alice'),0);
 assert.equal(await unread('bob'),1);
 await read();
 assert.equal(await unread('bob'),0);
 for(let i=1;i<=22;i++)db.prepare(`INSERT INTO forum_replies(topic_id,member_id,body,created_at,hidden)
   SELECT id,member_id,body,created_at,? FROM forum_topics WHERE id=?`).bind(+(i===22),id).run();
 const first=await read();
 assert.equal(first.replies.length,20);
 assert.equal(await unread('bob'),1);
 await read({after:first.replies.at(-1).id});
 await read();
 assert.equal(await unread('bob'),0);
 assert.equal((await f.forum('bob',{action:'markForumRead',id:1})).status,200);
 db.prepare('UPDATE forum_replies SET hidden=0 WHERE topic_id=?').bind(id).run();
 assert.equal(await unread('bob'),1);
 assert.equal((await f.auth('bob','session')).data.user.memberId,null);
});
test('topic rows use the latest visible poster and preserve the original creation date',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const id=(await f.forum('alice',topic)).data.id;
 const original=(await f.forum(null,null,{view:'list'})).data.topics[0];
 assert.equal(original.latest_author,'alice');assert.equal(original.latest_reply_id,null);
 await f.auth('bob','profile',{displayName:'Bob',avatarUrl:'https://example.com/bob.png'});
 await f.forum('bob',{action:'reply',id,body:'Latest reply.'});
 const latest=(await f.forum(null,null,{view:'list'})).data.topics[0];
 assert.equal(latest.latest_author,'Bob');assert.equal(latest.latest_avatar_url,'https://example.com/bob.png');assert.ok(latest.latest_reply_id);
 assert.equal(latest.created_at,original.created_at);assert.equal(latest.author,'alice');
 f.env.DB.prepare('UPDATE forum_replies SET hidden=1 WHERE id=?').bind(latest.latest_reply_id).run();
 const hidden=(await f.forum(null,null,{view:'list'})).data.topics[0];
 assert.equal(hidden.latest_author,'alice');assert.equal(hidden.latest_reply_id,null);
});
test('requested login rename preserves identity and credentials and runs only once',async()=>{
 const f=await fixture();await f.register('kaoxt');
 const before=(await f.auth('kaoxt','session')).data.user;
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',before.id).run();
 const credentials=f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(before.id).first();
 const post=(await f.forum('kaoxt',topic)).data.id;
 assert.equal(migrateKurtUsername(f.env.DB),'renamed');
 assert.deepEqual({...f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(before.id).first()},{...credentials,username:'Kurt'});
 assert.equal((await f.auth('kaoxt','session')).data.user.id,before.id);
 assert.equal((await f.forum('kaoxt',{action:'topicEdit',id:post,title:'Still my post',body:'Same account.'})).status,200);
 assert.equal((await f.auth('new-session','login',{username:'Kurt',password:'My private password 123!'})).status,200);
 assert.equal((await f.auth('old-name','login',{username:'kaoxt',password:'My private password 123!'})).status,401);
 assert.equal(migrateKurtUsername(f.env.DB),'completed');
});
test('login rename does not affect other identities or take an occupied username',async()=>{
 const f=await fixture();await f.register('kaoxt');await f.register('kurt');
 const account=(await f.auth('kaoxt','session')).data.user;
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',account.id).run();
 assert.equal(migrateKurtUsername(f.env.DB),'conflict');
 assert.equal((await f.auth('kaoxt','session')).data.user.username,'kaoxt');
 const other=await fixture();await other.register('kaoxt');
 assert.equal(migrateKurtUsername(other.env.DB),'not-applicable');
 assert.equal((await other.auth('kaoxt','session')).data.user.username,'kaoxt');
});
test('accounts: registration, secure cookie, login, no leaked password/recovery, logout',async()=>{
 const f=await fixture();const created=await f.register('alice');assert.match(created.data.recoveryCode,/^[a-f0-9]{64}$/);assert.match(created.cookie,/HttpOnly; SameSite=Lax/);assert.match(created.cookie,/Secure/);
 const self=await f.auth('alice','session');assert.equal(self.data.user.username,'alice');assert.equal(self.data.user.isAdmin,false);assert.ok(self.data.user.memberId);assert.doesNotMatch(JSON.stringify(self),/password|recovery_hash/);
 assert.equal((await f.auth('bob','login',{username:'alice',password:'bad'})).status,401);
 assert.equal((await f.auth('bob','register',{username:'ALICE',password:'My private password 123!'})).status,409);
 const stolen=f.cookies.alice;await f.auth('alice','logout',{});f.cookies.bob=stolen;assert.equal((await f.auth('bob','session')).data.user,null);
 assert.equal((await f.auth('alice','login',{username:'alice',password:'My private password 123!'})).status,200);
});
test('previous login is private, survives logout and changes only on a successful sign-in',async()=>{
 const f=await fixture(),db=f.env.DB;
 await f.register('alice');await f.register('bob');
 const alice=(await f.auth('alice','session')).data.user,bob=(await f.auth('bob','session')).data.user;
 const first=db.prepare('SELECT created_at FROM auth_sessions WHERE user_id=?').bind(alice.id).first('created_at');
 const login={username:'alice',password:'My private password 123!'};
 assert.equal(await previousLogin(db,alice),null);
 await f.auth('alice','logout',{});
 assert.equal((await f.auth('alice','login',{...login,password:'wrong'})).status,401);
 assert.equal(await previousLogin(db,alice),null);
 assert.equal((await f.auth('alice','login',login)).status,200);
 const expected=new Date(first).toISOString();
 assert.equal(await previousLogin(db,alice),expected);
 assert.equal(await previousLogin(db,bob),null);
 assert.equal(await previousLogin(db,null),null);
 assert.deepEqual((await f.auth('alice','session')).data.user,alice);
 assert.equal((await f.auth('alice','password',{currentPassword:login.password,password:'My replacement password'})).status,200);
 authSchema(db);
 assert.equal(await previousLogin(db,alice),expected,'rotating the session is not a new sign-in');
});
test('login tracking upgrades existing sessions once and preserves the last known login',async()=>{
 const f=await fixture(),db=f.env.DB;
 await f.register('alice');await f.register('bob');
 const alice=(await f.auth('alice','session')).data.user,bob=(await f.auth('bob','session')).data.user;
 const first=db.prepare('SELECT created_at FROM auth_sessions WHERE user_id=?').bind(alice.id).first('created_at');
 await f.auth('other','login',{username:'alice',password:'My private password 123!'});
 db.prepare('DROP TABLE auth_login_history').run();
 authSchema(db);
 assert.equal(await previousLogin(db,alice),new Date(first).toISOString());
 assert.equal(await previousLogin(db,bob),null);
 await f.auth('alice','logout',{});
 authSchema(db);
 assert.equal(await previousLogin(db,alice),new Date(first).toISOString());
});
test('password recovery rotates code, revokes sessions, requires new password',async()=>{
 const f=await fixture(),r=await f.register('alice');const original=f.cookies.alice;
 assert.equal((await f.auth('bob','recover',{username:'alice',recoveryCode:'bad',password:'My replacement password'})).status,401);
 const recovered=await f.auth('bob','recover',{username:'alice',recoveryCode:r.data.recoveryCode,password:'My replacement password'});assert.equal(recovered.status,200);assert.notEqual(recovered.data.recoveryCode,r.data.recoveryCode);
 f.cookies.alice=original;assert.equal((await f.auth('alice','session')).data.user,null);
 assert.equal((await f.auth('carol','recover',{username:'alice',recoveryCode:r.data.recoveryCode,password:'Third private password'})).status,401);
 assert.equal((await f.auth('alice','login',{username:'alice',password:'My replacement password'})).status,200);
 const other=await f.auth('carol','login',{username:'alice',password:'My replacement password'});assert.equal(other.status,200);
 const changed=await f.auth('alice','password',{currentPassword:'My replacement password',password:'Third private password'});assert.equal(changed.status,200);assert.equal((await f.auth('carol','session')).data.user,null);assert.equal((await f.auth('alice','session')).data.user.username,'alice');
});
test('owner access is token-protected, one-time, and not assigned to first signup',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 assert.equal((await f.forum('alice',null,{view:'admin'})).status,403);
 assert.equal((await f.auth('alice','claim-owner',{code:'wrong'})).status,403);
 assert.equal((await f.auth('alice','claim-owner',{code:'test-owner-code'})).status,200);
 assert.equal((await f.auth('alice','session')).data.user.isAdmin,true);
 assert.equal((await f.auth('bob','claim-owner',{code:'test-owner-code'})).status,409);
 assert.equal((await f.forum('alice',null,{view:'admin'})).status,200);
});
test('CSRF, validation, and persistent brute-force limits',async()=>{
 const f=await fixture();assert.equal((await f.auth('alice','register',{username:'alice',password:'My private password 123!'},'https://evil.test')).status,403);
 assert.equal((await f.auth('alice','register',{username:'alice',password:'short'})).status,400);
 for(let i=0;i<10;i++)assert.equal((await f.auth('attacker','login',{username:'missing',password:'wrong'})).status,401);
 assert.equal((await f.auth('attacker','login',{username:'missing',password:'wrong'})).status,429);
});
test('posting, replies, likes, follows, profile, mentions and notification ownership',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 assert.equal((await f.forum(null,topic)).status,401);assert.equal((await f.forum('alice',topic,{},'https://evil.test')).status,403);
 const b=(await f.auth('bob','session')).data.user;
 const created=await f.forum('alice',{...topic,body:`Hello @[bob](member:${b.memberId})!`,author:'fake',role:'admin'});assert.equal(created.status,201,JSON.stringify(created));const id=created.data.id;
 const detail=await f.forum(null,null,{view:'topic',id});assert.equal(detail.data.topic.author,'alice');assert.doesNotMatch(JSON.stringify(detail),/password|user_id|recovery/);
 assert.equal((await f.forum('bob',{action:'reply',id,body:'Great deck!'})).status,201);
 assert.equal((await f.forum('bob',{action:'like',kind:'topic',id,liked:true})).status,200);assert.equal((await f.forum('alice',{action:'like',kind:'topic',id,liked:true})).status,403);
 const likedDetail=(await f.forum(null,null,{view:'topic',id})).data;
 assert.equal(likedDetail.topic.likes_received,1);assert.equal(likedDetail.topic.post_count,1);
 assert.equal(likedDetail.replies[0].likes_received,0);assert.equal(likedDetail.replies[0].post_count,1);
 const unliked=await f.forum('bob',{action:'like',kind:'topic',id,liked:false});
 assert.equal(unliked.data.likes_received,0);assert.equal((await f.forum(null,null,{view:'topic',id})).data.topic.likes_received,0);
 await f.forum('bob',{action:'follow',id,following:true});assert.equal((await f.forum('bob',null,{view:'followed'})).data.topics.length,1);
 const notices=await f.forum('bob',null,{view:'notifications'});assert.equal(notices.data.unreadCount,1);assert.match(notices.data.notifications[0].url,/^\/forums\/topic/);assert.equal((await f.forum('alice',null,{view:'notifications'})).data.unreadCount,0);
 await f.auth('bob','profile',{displayName:'Vegeta fan',about:'I play Saiyan decks.',avatarUrl:'https://example.com/avatar.webp'});
 const member=await f.forum(null,null,{view:'member',id:b.memberId});assert.equal(member.data.member.author,'Vegeta fan');assert.equal(member.data.member.reply_count,1);
 assert.equal((await f.auth('bob','profile',{displayName:'Bad avatar',avatarUrl:'javascript:alert(1)'})).status,400);
});
test('only authorized staff edits can hide the note and the next normal edit restores it',async()=>{
 const f=await fixture();
 for(const who of ['owner','helper','author'])await f.register(who);
 await f.auth('owner','claim-owner',{code:'test-owner-code'});
 f.env.DB.prepare("UPDATE auth_accounts SET role='moderator' WHERE username='helper'").run();
 const id=(await f.forum('author',topic)).data.id;
 const replyId=(await f.forum('helper',{action:'reply',id,body:'First reply'})).data.id;
 const edit={action:'topicEdit',id,title:'Title correction',body:'Corrected text',hideEdit:true};
 const replyEdit={action:'replyEdit',id:replyId,body:'A corrected reply',hideEdit:true};
 assert.equal((await f.forum('author',edit)).status,403);
 assert.equal((await f.forum('helper',edit)).status,403);
 assert.equal((await f.forum('owner',edit)).status,200);
 assert.equal((await f.forum('helper',replyEdit)).status,200);
 const detail=async who=>(await f.forum(who,null,{view:'topic',id})).data;
 const {topic:post,replies,isStaff}=await detail('helper');
 assert.equal(isStaff,true);
 assert.equal((await detail('author')).isStaff,false);
 for(const item of [post,replies[0]]){
   assert.equal(item.edit_hidden,1);
   assert.ok(Date.parse(item.edited_at));
 }
 assert.equal((await f.forum('author',{...edit,hideEdit:false})).status,200);
 assert.equal((await detail(null)).topic.edit_hidden,0);
 f.env.DB.prepare("UPDATE forum_members SET banned=1 WHERE author='helper'").run();
 assert.equal((await detail('helper')).isStaff,false);
 assert.equal((await f.forum('helper',replyEdit)).status,403);
});
test('member ownership, 24-hour editing, admin-only delete, moderation and locked replies',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');await f.register('owner');await f.auth('owner','claim-owner',{code:'test-owner-code'});
 assert.equal((await f.forum('alice',{...topic,categoryId:4})).status,403);
 const id=(await f.forum('alice',topic)).data.id;
 const edit={action:'topicEdit',id,title:'Updated deck title',body:'Updated explanation'};
 assert.equal((await f.forum('bob',edit)).status,403);assert.equal((await f.forum('alice',edit)).status,200);
 f.env.DB.prepare('UPDATE forum_topics SET created_at=? WHERE id=?').bind(new Date(Date.now()-90000000).toISOString(),id).run();assert.equal((await f.forum('alice',edit)).status,403);assert.equal((await f.forum('owner',edit)).status,200);
 assert.equal((await f.forum('alice',{action:'topicDelete',id})).status,403);
 const mod={action:'topicModerate',id,categoryId:1,pinned:true,locked:true,hidden:false};assert.equal((await f.forum('owner',mod)).status,200);assert.equal((await f.forum('bob',{action:'reply',id,body:'Blocked'})).status,409);
 await f.forum('owner',{...mod,hidden:true});assert.equal((await f.forum(null,null,{view:'topic',id})).status,404);
 assert.equal((await f.forum('owner',{action:'topicDelete',id})).status,200);
});
test('SQL batch rollback and 25-topic pagination',async()=>{
 const f=await fixture();await f.register('alice');const m=(await f.auth('alice','session')).data.user.memberId;
 assert.throws(()=>f.env.DB.batch([f.env.DB.prepare("INSERT INTO auth_settings(key,value) VALUES('rollback','yes')"),f.env.DB.prepare('INSERT INTO nonexistent_table VALUES(1)')]));assert.equal(f.env.DB.prepare("SELECT value FROM auth_settings WHERE key='rollback'").first(),null);
 for(let i=0;i<26;i++)f.env.DB.prepare('INSERT INTO forum_topics(member_id,category_id,title,body,created_at,updated_at) VALUES(?,1,?,?,?,?)').bind(m,'Topic '+i,'A body',new Date().toISOString(),new Date().toISOString()).run();
 assert.equal((await f.forum(null,null,{view:'list'})).data.topics.length,25);assert.equal((await f.forum(null,null,{view:'list',page:2})).data.topics.length,1);
});

test('Turnstile registration: config privacy, fail-closed verification, hostname/action, replay and outage',async t=>{
 const f=await fixture();
 assert.deepEqual((await f.auth('guest','config')).data.turnstile,{required:false,ready:false,siteKey:''});
 f.env.TURNSTILE_SITE_KEY='public-site-key';
 const registration={username:'protected',password:'A private registration password'};
 assert.equal((await f.auth('partial','register',registration)).status,503);
 f.env.TURNSTILE_SECRET_KEY='private-server-key';
 const config=await f.auth('guest','config');assert.deepEqual(config.data.turnstile,{required:true,ready:true,siteKey:'public-site-key'});assert.doesNotMatch(JSON.stringify(config),/private-server-key/);
 let calls=0,result={success:true,hostname:'dragonball.test',action:'register'};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++;assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const data=JSON.parse(options.body);assert.equal(data.secret,'private-server-key');assert.equal(data.response,'challenge-token');assert.ok(options.signal);
  return Response.json(result);
 });
 assert.equal((await f.auth('missing','register',registration)).status,400);
 assert.equal((await f.auth('oversize','register',{...registration,'cf-turnstile-response':'a'.repeat(2049)})).status,400);assert.equal(calls,0);
 const verified={...registration,'cf-turnstile-response':'challenge-token'};
 result={success:false,'error-codes':['timeout-or-duplicate']};assert.equal((await f.auth('invalid','register',verified)).status,400);
 result={success:true,hostname:'evil.test',action:'register'};assert.equal((await f.auth('wronghost','register',verified)).status,400);
 result={success:true,hostname:'dragonball.test',action:'login'};assert.equal((await f.auth('wrongaction','register',verified)).status,400);
 assert.equal(f.env.DB.prepare('SELECT count(*) AS n FROM auth_accounts').first().n,0);
 result={success:true,hostname:'dragonball.test',action:'register'};assert.equal((await f.auth('valid','register',verified)).status,201);
 result={success:false,'error-codes':['timeout-or-duplicate']};assert.equal((await f.auth('replay','register',{...verified,username:'replayed'})).status,400);
 t.mock.method(globalThis,'fetch',async()=>{throw Error('network down');});
 assert.equal((await f.auth('outage','register',{...verified,username:'outage'})).status,503);
 assert.equal(f.env.DB.prepare('SELECT count(*) AS n FROM auth_accounts').first().n,1);
 assert.equal((await f.auth('valid','login',{username:'protected',password:registration.password})).status,400);
});

test('avatar uploads enforce size, ownership and origin and appear in profiles',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1sAAAAASUVORK5CYII=','base64');
 const upload=(who,bytes=png,origin='https://dragonball.test')=>avatarRequest(new Request('https://dragonball.test/api/auth/avatar',{method:'POST',headers:{Origin:origin,Cookie:f.cookies[who]||'','Content-Type':'image/png'},body:bytes}),f.env);
 assert.equal((await upload(null)).status,401);
 assert.equal((await upload('alice',png,'https://evil.test')).status,403);
 assert.equal((await upload('alice',Buffer.from('<svg onload="alert(1)"/>'))).status,400);
 assert.equal((await upload('alice',Buffer.alloc(AVATAR_LIMIT+1))).status,413);
 const response=await upload('alice');assert.equal(response.status,200);const {avatarUrl}=await response.json();
 const image=await avatarRequest(new Request('https://dragonball.test'+avatarUrl),f.env);
 assert.equal(image.headers.get('Content-Type'),'image/png');assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
 assert.equal((await f.auth('alice','session')).data.user.avatarUrl,avatarUrl);
 const id=(await f.forum('alice',topic)).data.id;
 const guest=(await f.forum(null,null,{view:'topic',id})).data;
 assert.equal(guest.topic.avatar_url,avatarUrl);
 assert.equal(guest.replyAuthor,null);
 assert.equal((await f.forum('alice',null,{view:'topic',id})).data.replyAuthor.avatar_url,avatarUrl);
 const bob=(await f.auth('bob','session')).data.user;
 assert.deepEqual((await f.forum('bob',null,{view:'topic',id})).data.replyAuthor,{author:bob.displayName,avatar_url:bob.avatarUrl});
 await f.auth('alice','profile',{displayName:'Alice',about:'Hello',avatarUrl:''});
 assert.equal((await f.auth('alice','session')).data.user.avatarUrl,avatarUrl);
 const remove=who=>avatarRequest(new Request('https://dragonball.test/api/auth/avatar-remove',{method:'POST',headers:{Origin:'https://dragonball.test',Cookie:f.cookies[who]}}),f.env);
 await remove('bob');assert.equal((await f.auth('alice','session')).data.user.avatarUrl,avatarUrl);
 await remove('alice');assert.equal((await f.auth('alice','session')).data.user.avatarUrl,'');
 assert.equal((await avatarRequest(new Request('https://dragonball.test'+avatarUrl),f.env)).status,404);
});

test('account decks are private, persistent, origin-checked and versioned',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const call=async(who,data,origin='https://dragonball.test')=>{const r=await decksRequest(new Request('https://dragonball.test/api/decks',{method:data?'POST':'GET',headers:{Cookie:f.cookies[who]||'',Origin:origin,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),f.env);return {status:r.status,data:await r.json()};};
 assert.equal((await call(null)).status,401);
 const first=(await call('alice')).data;assert.equal(first.version,0);
 const deck={id:'test-deck',name:'My deck',tokui:'Black',personalities:[null,null,null,null,null],cards:[],senseiDeck:[],mastery:null,sensei:null};
 const {catalog}=await import('../public/cards/catalog.js');
 const mastery=catalog.find(c=>c.type==='Mastery'&&c.style==='Black');
 deck.mastery={id:mastery.id,name:mastery.name,type:mastery.type};
 deck.coverCardId=mastery.id;deck.createdAt='2026-12-04T12:00:00.000Z';deck.updatedAt=deck.createdAt;
 const payload={userId:first.userId,version:0,data:{decks:[deck],active:deck.id}};
 assert.equal((await call(null,payload)).status,401);
 f.cookies.expired='dragon_session='+'a'.repeat(64);
 assert.equal((await call('expired',payload)).status,401);
 assert.equal((await call('alice',payload,'https://evil.test')).status,403);
 assert.equal((await call('bob',payload)).status,409);
 assert.equal((await call('alice',payload)).status,200);
 assert.equal((await call('alice')).data.data.decks[0].name,'My deck');
 const restored=(await call('alice')).data.data.decks[0];
 assert.equal(restored.coverCardId,mastery.id);assert.equal(restored.createdAt,deck.createdAt);assert.equal(restored.updatedAt,deck.updatedAt);
 assert.equal((await call('bob')).data.data.decks.length,0);
 assert.equal((await call('alice',payload)).status,409);
 assert.equal((await call('alice',{...payload,version:1,data:{decks:[],active:null}})).status,200);
 assert.equal((await call('alice')).data.data.decks.length,0);
});

test('private messages require login, isolate conversations, and mark only received messages read',async()=>{
 const f=await fixture();for(const name of ['alice','bob','charlie'])await f.register(name);
 const member=async who=>(await f.auth(who,'session')).data.user.memberId;
 const a=await member('alice'),b=await member('bob'),c=await member('charlie');
 assert.equal((await f.forum(null,null,{view:'messages'})).status,401);
 for(const action of ['messageSend','messageOptions','messagesRead']){
   const stale=await f.forum('alice',{action,expectedMemberId:c,member:b,body:'Stale tab',muted:true,through:1});
   assert.equal(stale.status,409);
 }
 const sent=await f.forum('alice',{action:'messageSend',member:b,body:'Private deck advice'});assert.equal(sent.status,201,JSON.stringify(sent));
 assert.equal((await f.forum('bob',null,{view:'alerts'})).data.messages,1);
 assert.equal((await f.forum('alice',null,{view:'messages'})).data.conversations[0].member_id,b);
 assert.equal((await f.forum('bob',null,{view:'messages',member:a})).data.messages[0].body,'Private deck advice');
 assert.equal((await f.forum('charlie',null,{view:'messages',member:a})).data.messages.length,0);
 assert.equal((await f.forum('charlie',null,{view:'messages',member:b})).data.messages.length,0);
 await f.forum('charlie',{action:'messagesRead',member:a,through:sent.data.id});
 assert.equal((await f.forum('bob',null,{view:'alerts'})).data.messages,1);
 await f.forum('bob',{action:'messagesRead',member:a,through:sent.data.id});
 assert.equal((await f.forum('bob',null,{view:'alerts'})).data.messages,0);
 assert.equal((await f.forum('alice',{action:'messageSend',member:a,body:'Self'})).status,400);
 f.env.DB.prepare('UPDATE forum_members SET banned=1 WHERE id=?').bind(c).run();
 assert.equal((await f.forum('alice',{action:'messageSend',member:c,body:'Blocked'})).status,404);
 assert.equal((await f.forum('charlie',{action:'messageSend',member:a,body:'Blocked'})).status,403);
 assert.equal((await f.forum('alice',{action:'messageSend',member:b,body:'Bad origin'},{},'https://evil.test')).status,403);
});
test('private messages show public participant profiles and read times only for that conversation',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const alice=(await f.auth('alice','session')).data.user,bob=(await f.auth('bob','session')).data.user;
 const a=alice.memberId,b=bob.memberId;
 await f.auth('alice','profile',{displayName:'Alice Plays',avatarUrl:'https://example.com/alice.webp'});
 f.env.DB.prepare('INSERT INTO account_avatars(user_id,id,updated_at) VALUES(?,?,?)').bind(bob.id,'bob-photo',new Date().toISOString()).run();
 const thread=async()=>(await f.forum('bob',null,{view:'messages',member:a})).data;
 const empty=await thread();
 assert.equal(empty.latestId,null);
 assert.equal(empty.myMemberId,b);
 assert.deepEqual(empty.me,{member_id:b,author:'bob',avatar_color:'#842a40',avatar_url:'/api/avatars/bob-photo'});
 assert.deepEqual(empty.member,{member_id:a,author:'Alice Plays',avatar_color:'#842a40',avatar_url:'https://example.com/alice.webp',banned:0});
 const first=await f.forum('alice',{action:'messageSend',member:b,body:'First'});
 const second=await f.forum('alice',{action:'messageSend',member:b,body:'Second'});
 const inbox=(await f.forum('alice',null,{view:'messages'})).data;
 assert.equal(inbox.myMemberId,a);
 assert.equal(inbox.conversations[0].avatar_url,empty.me.avatar_url);
 assert.equal(inbox.conversations[0].avatar_color,empty.me.avatar_color);
 assert.equal((await thread()).latestId,second.data.id);
 assert.deepEqual((await thread()).messages.map(row=>row.read_at),[null,null]);
 await f.forum('bob',{action:'messagesRead',member:a,through:first.data.id});
 const read=(await thread()).messages[0].read_at;
 assert.ok(Number.isFinite(Date.parse(read)));
 assert.deepEqual((await f.forum('alice',null,{view:'messages',member:b})).data.messages.map(row=>row.read_at),[read,null]);
});

test('message folders and mute persist per member without clearing unread counts or hiding other alerts',async()=>{
 const f=await fixture();for(const name of ['alice','bob','carol'])await f.register(name);
 const a=(await f.auth('alice','session')).data.user.memberId,b=(await f.auth('bob','session')).data.user.memberId;
 const list=async(who,folder='inbox')=>(await f.forum(who,null,{view:'messages',folder})).data.conversations;
 const alerts=async()=>(await f.forum('bob',null,{view:'alerts'})).data.messages;
 const update=async data=>assert.equal((await f.forum('bob',{action:'messageOptions',member:a,...data})).status,200);
 await f.forum('alice',{action:'messageSend',member:b,body:'Hello Bob'});
 await f.forum('carol',{action:'messageSend',member:b,body:'From Carol'});
 assert.equal(await alerts(),2);
 await update({folder:'new'});await update({muted:true});
 await f.forum('alice',{action:'messageSend',member:b,body:'Still muted'});
 assert.equal(await alerts(),1);
 assert.deepEqual((await list('bob')).map(r=>r.author),['carol']);
 assert.deepEqual((await list('bob','all')).map(r=>r.body),['Still muted','From Carol']);
 await f.auth('phone','login',{username:'bob',password:'My private password 123!'});
 const [moved]=await list('phone','new');
 assert.deepEqual([moved.member_id,moved.folder,moved.muted,moved.unread],[a,'new',true,2]);
 const [other]=await list('alice');
 assert.deepEqual([other.member_id,other.folder,other.muted,other.unread],[b,'inbox',false,0]);
 await update({folder:'drafts'});
 const thread=(await f.forum('bob',null,{view:'messages',member:a})).data;
 assert.deepEqual([thread.folder,thread.muted],['drafts',true]);
 assert.equal((await list('bob','new')).length,0);
 await update({muted:false});
 assert.equal(await alerts(),3);
 assert.equal((await list('bob','drafts'))[0].muted,false);
 await update({folder:'inbox'});
 assert.equal((await f.forum('bob',null,{view:'messages'})).data.conversations.length,2);
});

test('deleting a conversation hides only my history through the selected message, even with a newer reply',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const a=(await f.auth('alice','session')).data.user.memberId,b=(await f.auth('bob','session')).data.user.memberId;
 const update=data=>f.forum('bob',{action:'messageOptions',member:a,...data});
 const send=async body=>(await f.forum('alice',{action:'messageSend',member:b,body})).data.id;
 const thread=async params=>(await f.forum('bob',null,{view:'messages',member:a,...params})).data;
 const all=async()=>(await f.forum('bob',null,{view:'messages',folder:'all'})).data.conversations;
 const alerts=async()=>(await f.forum('bob',null,{view:'alerts'})).data.messages;
 const first=await send('Original');
 const sent=(await f.forum('bob',{action:'messageSend',member:a,body:'Reply'})).data.id;
 await update({folder:'drafts'});await update({muted:true});
 assert.equal((await thread({before:sent})).latestId,sent);
 const raced=await send('Arrived during confirmation');
 assert.equal((await update({deleteThrough:sent})).status,200);
 assert.equal(await alerts(),1);
 const [visible]=await all();
 assert.deepEqual([visible.id,visible.unread,visible.folder,visible.muted],[raced,1,'inbox',false]);
 assert.deepEqual((await thread()).messages.map(m=>m.id),[raced]);
 assert.deepEqual((await thread({before:raced})).messages,[]);
 assert.equal((await update({deleteThrough:first})).status,404);
 assert.equal((await update({deleteThrough:raced})).status,200);
 assert.deepEqual(await all(),[]);
 assert.equal((await thread()).latestId,null);
 assert.equal(await alerts(),0);
 const next=await send('Fresh start');
 assert.deepEqual((await thread()).messages.map(m=>m.id),[next]);
 assert.equal((await all())[0].unread,1);
 await f.forum('bob',{action:'messagesRead',member:a,through:next});
 assert.equal(await alerts(),0);
 const theirs=(await f.forum('alice',null,{view:'messages',member:b})).data.messages;
 assert.deepEqual(theirs.map(m=>m.id),[first,sent,raced,next]);
 assert.deepEqual(theirs.map(m=>!!m.read_at),[false,false,false,true]);
});

test('message pages apply folder and deletion filters before limiting results',async()=>{
 const f=await fixture(),db=f.env.DB;await f.register('alice');
 const a=(await f.auth('alice','session')).data.user.memberId;
 const send=peer=>db.prepare("INSERT INTO forum_messages(sender_id,recipient_id,body,created_at) VALUES(?,?,'Hello','2026-12-24')").bind(peer,a).run().meta.last_row_id;
 for(let i=0;i<51;i++){
  const peer='peer-'+i;
  db.prepare("INSERT INTO forum_members(id,user_id,author,created_at) VALUES(?,?,?,'2026-12-24')").bind(peer,peer,peer).run();
  send(peer);
 }
 const messages=async params=>(await f.forum('alice',null,{view:'messages',...params})).data;
 const member='peer-50';
 const update=data=>f.forum('alice',{action:'messageOptions',member,...data});
 assert.equal((await messages()).hasMore,true);
 assert.equal((await messages({page:2})).conversations[0].member_id,'peer-0');
 await update({folder:'new'});
 const inbox=await messages();
 assert.equal(inbox.conversations.length,50);
 assert.equal(inbox.hasMore,false);
 assert.equal((await messages({folder:'all'})).hasMore,true);
 const ids=Array.from({length:51},()=>send(member));
 const latest=await messages({member});
 assert.equal(latest.hasMore,true);
 assert.deepEqual(latest.messages.map(m=>m.id),ids.slice(1));
 const older=await messages({member,before:latest.messages[0].id});
 assert.equal(older.latestId,ids.at(-1));
 assert.equal(older.messages.length,2);
 await update({deleteThrough:ids[0]});
 assert.equal((await messages({member})).hasMore,false);
 assert.deepEqual((await messages({member,before:ids[1]})).messages,[]);
});

test('message options require a same-origin active participant and a valid operation and cutoff',async()=>{
 const f=await fixture();for(const name of ['alice','bob','carol'])await f.register(name);
 const a=(await f.auth('alice','session')).data.user.memberId,b=(await f.auth('bob','session')).data.user.memberId;
 const first=(await f.forum('alice',{action:'messageSend',member:b,body:'Hello'})).data.id;
 const c=(await f.auth('carol','session')).data.user.memberId;
 const unrelated=(await f.forum('alice',{action:'messageSend',member:c,body:'Different recipient'})).data.id;
 const update=(who,data,origin)=>f.forum(who,{action:'messageOptions',member:a,...data},{},origin);
 assert.equal((await update(null,{muted:true})).status,401);
 assert.equal((await update('bob',{muted:true},'https://evil.test')).status,403);
 assert.equal((await update('bob',{member:c,muted:true})).status,404);
 assert.equal((await update('bob',{deleteThrough:unrelated})).status,404);
 assert.equal((await update('carol',{deleteThrough:first})).status,404);
 for(const data of [{},{folder:'all'},{folder:'bogus'},{muted:1},{folder:'new',muted:false},{deleteThrough:0},{deleteThrough:1.5},{deleteThrough:'1'},{member:b,muted:true}]){
  assert.equal((await update('bob',data)).status,400);
 }
 assert.equal((await f.forum('bob',null,{view:'messages',folder:'bogus'})).status,400);
 assert.equal((await f.forum('bob',null,{view:'messages',member:a,before:-1})).status,400);
 assert.equal((await f.forum('bob',null,{view:'alerts'})).data.messages,1);
 f.env.DB.prepare('UPDATE forum_members SET banned=1 WHERE id=?').bind(b).run();
 assert.equal((await update('bob',{deleteThrough:first})).status,403);
 assert.equal((await f.forum('bob',null,{view:'messages',member:a})).status,403);
});
test('following a forum notifies members of new topics and respects read state and unfollow',async()=>{
 const f=await fixture();
 for(const name of ['alice','bob','carol'])await f.register(name);
 const follow=(name,following=true)=>f.forum(name,{action:'categoryFollow',id:1,following});
 const inbox=async name=>(await f.forum(name,null,{view:'notifications'})).data;
 const alerts=async name=>(await f.forum(name,null,{view:'alerts'})).data.notifications;
 await f.forum('alice',topic);
 await follow('alice');await follow('bob');await follow('bob');
 await f.forum('alice',{...topic,categoryId:2});
 assert.equal(await alerts('bob'),0);
 const {data:{id}}=await f.forum('alice',topic);
 assert.equal(await alerts('alice'),0);
 assert.equal(await alerts('carol'),0);
 assert.equal(await alerts('bob'),1);
 const notices=await inbox('bob');
 assert.equal(notices.unreadCount,1);
 const [notice]=notices.notifications;
 assert.equal(notice.followedForum,'General');
 assert.equal(notice.reason,null);
 assert.equal(notice.actor.author,'alice');
 assert.equal(notice.topicTitle,topic.title);
 assert.equal(notice.url,`/forums/topic/${id}`);
 assert.equal(notice.replyId,null);
 await f.forum('carol',{action:'notificationsRead',ids:[notice.id]});
 assert.equal(await alerts('bob'),1);
 const read=await f.forum('bob',{action:'notificationsRead',ids:[notice.id]});
 assert.equal(read.data.unreadCount,0);
 await f.forum('alice',{action:'reply',id,body:'A reply, not a new topic.'});
 await follow('bob',false);
 await f.forum('alice',topic);
 assert.equal(await alerts('bob'),0);
 const history=await inbox('bob');
 assert.equal(history.notifications.length,1);
 assert.ok(history.notifications[0].readAt);
});

test('forum alerts survive mention edits, respect bans and disappear for hidden or deleted topics',async()=>{
 const f=await fixture();
 for(const name of ['owner','alice','bob','carol'])await f.register(name);
 await f.auth('owner','claim-owner',{code:'test-owner-code'});
 for(const name of ['alice','bob','carol'])await f.forum(name,{action:'categoryFollow',id:4,following:true});
 const alice=(await f.auth('alice','session')).data.user.memberId;
 f.env.DB.prepare("UPDATE forum_members SET banned=1 WHERE author='carol'").run();
 const created=await f.forum('owner',{...topic,action:'news',body:`Hello @[alice](member:${alice})!`});
 assert.equal(created.status,201);
 const id=created.data.id;
 const inbox=async name=>(await f.forum(name,null,{view:'notifications'})).data;
 const mentioned=await inbox('alice');
 assert.equal(mentioned.notifications.length,1);
 assert.equal(mentioned.notifications[0].reason,'mention');
 assert.equal(mentioned.notifications[0].followedForum,'Announcements');
 assert.equal((await inbox('bob')).notifications[0].followedForum,'Announcements');
 f.env.DB.prepare("UPDATE forum_members SET banned=0 WHERE author='carol'").run();
 assert.equal((await inbox('carol')).notifications.length,0);
 assert.equal((await f.forum('owner',{...topic,action:'topicEdit',id})).status,200);
 const followed=await inbox('alice');
 assert.equal(followed.unreadCount,1);
 assert.equal(followed.notifications[0].reason,null);
 assert.equal(followed.notifications[0].id,mentioned.notifications[0].id);
 assert.equal((await inbox('bob')).unreadCount,1);
 const moderate={action:'topicModerate',id,categoryId:4,pinned:false,locked:false};
 await f.forum('owner',{...moderate,hidden:true});
 assert.equal((await inbox('bob')).notifications.length,0);
 assert.equal((await inbox('bob')).unreadCount,0);
 await f.forum('owner',{...moderate,hidden:false});
 assert.equal((await inbox('bob')).unreadCount,1);
 assert.equal((await f.forum('owner',{action:'topicDelete',id})).status,200);
 assert.equal((await inbox('bob')).notifications.length,0);
});

test('plain tags resolve exact public names, deduplicate notifications and survive reply edits',async()=>{
 const f=await fixture();
 for(const name of ['alice','player','bob'])await f.register(name);
 await f.auth('player','profile',{displayName:'Kaoxt'});
 const player=(await f.auth('player','session')).data.user;
 const tag=name=>`@[${name}](member:${player.memberId})`;
 const inbox=async name=>(await f.forum(name,null,{view:'notifications'})).data.notifications;
 const created=await f.forum('alice',{...topic,body:'Hi @kaoxt! @Kaoxt, any ideas?'});
 assert.equal(created.status,201);
 const id=created.data.id,detail=async()=>(await f.forum(null,null,{view:'topic',id})).data;
 assert.equal((await detail()).topic.body,`Hi ${tag('kaoxt')}! ${tag('Kaoxt')}, any ideas?`);
 const notices=await inbox('player');
 assert.equal(notices.length,1);
 assert.equal(notices[0].reason,'mention');
 assert.equal(notices[0].url,`/forums/topic/${id}`);
 const reply=await f.forum('bob',{action:'reply',id,body:'@KAOXT and @bob'});
 assert.equal(reply.status,201);
 assert.ok((await detail()).replies[0].body.startsWith(tag('KAOXT')+' and '));
 const [notice]=await inbox('player');
 assert.equal(notice.reason,'mention');
 assert.equal(notice.url,`/forums/topic/${id}?reply=${reply.data.id}`);
 assert.deepEqual(await inbox('bob'),[],'self tag');
 assert.deepEqual(await inbox('alice'),[],'topic owner was not tagged');
 const edit=body=>f.forum('bob',{action:'replyEdit',id:reply.data.id,body});
 assert.equal((await edit('Removing the tag')).status,200);
 assert.deepEqual(await inbox('player'),notices);
 assert.equal((await edit('Thanks @Kaoxt!')).status,200);
 assert.equal((await detail()).replies[0].body,`Thanks ${tag('Kaoxt')}!`);
 assert.deepEqual((await inbox('player')).map(n=>n.id),[notice.id,notices[0].id]);
 assert.equal((await edit('Thanks @Kaoxt and @alice!')).status,200);
 assert.deepEqual((await inbox('alice')).map(n=>[n.reason,n.url]),[['mention',notice.url]]);
});

test('ambiguous, unknown and banned tags remain plain text and send no notifications',async()=>{
 const f=await fixture();
 for(const name of ['alice','bob','carol','dave'])await f.register(name);
 await f.auth('bob','profile',{displayName:'Kaoxt'});
 await f.auth('carol','profile',{displayName:'kaoxt'});
 f.env.DB.prepare("UPDATE forum_members SET banned=1 WHERE author='dave'").run();
 const body='Hi @Kaoxt, @unknown, @bob and @dave!';
 const created=await f.forum('alice',{...topic,body});
 assert.equal(created.status,201);
 assert.equal((await f.forum(null,null,{view:'topic',id:created.data.id})).data.topic.body,body);
 assert.equal(f.env.DB.prepare('SELECT COUNT(*) AS n FROM forum_notifications').first().n,0);
});

test('copied text, literal examples and partial names do not create tags or quote alerts',async()=>{
 const f=await fixture();await f.register('alice');await f.register('kaoxt');
 const id=(await f.forum('kaoxt',topic)).data.id;
 const body=[
  '> @Kaoxt in a quote', '`@Kaoxt` and \\@Kaoxt', 'mail@Kaoxt.com', 'https://example.com/@Kaoxt',
  '[profile](https://example.com/@Kaoxt)', '@kaoxt_extra', '```md', '@Kaoxt',
  `> [On Dec 21, 2026, 8:37 PM, kaoxt wrote:](/forums/topic/${id})`, '> Another example', '```'
 ].join('\n');
 assert.equal((await f.forum('alice',{action:'reply',id,body})).status,201);
 assert.equal((await f.forum(null,null,{view:'topic',id})).data.replies[0].body,body);
 assert.deepEqual((await f.forum('kaoxt',null,{view:'notifications'})).data.notifications,[]);
});

test('quoting a topic or a reply alerts its author and skips nested quotations',async()=>{
 const f=await fixture();
 for(const name of ['alice','bob','carol'])await f.register(name);
 const id=(await f.forum('alice',topic)).data.id;
 const inbox=async name=>(await f.forum(name,null,{view:'notifications'})).data.notifications;
 const quote=(name,url,body)=>`> [On Dec 21, 2026, 8:37 PM, ${name} wrote:](${url})\n${body.split('\n').map(line=>'> '+line).join('\n')}`;
 const url=`/forums/topic/${id}`;
 const body=quote('alice',url,topic.body)+'\n\nGreat deck!';
 const first=await f.forum('bob',{action:'reply',id,body});
 assert.equal(first.status,201);
 const second=await f.forum('carol',{action:'reply',id,body:quote('bob',url+'?reply='+first.data.id,body)+'\n\nAgreed!'});
 assert.equal(second.status,201);
 for(const [name,reply] of [['alice',first],['bob',second]]){
  const notices=await inbox(name);
  assert.equal(notices.length,1);
  assert.equal(notices[0].reason,'quote');
  assert.equal(notices[0].url,url+'?reply='+reply.data.id);
 }
});

test('linked quotes notify the original author, deduplicate mentions, and skip hidden sources',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const t=(await f.forum('alice',topic)).data.id;
 const a=(await f.auth('alice','session')).data.user.memberId;
 const body=`> [alice wrote:](/forums/topic/${t})\n> What do you think?\n\nGood idea @[alice](member:${a})`;
 const r=await f.forum('bob',{action:'reply',id:t,body});assert.equal(r.status,201,JSON.stringify(r));
 const n=(await f.forum('alice',null,{view:'notifications'})).data;
 assert.equal(n.unreadCount,1);assert.equal(n.notifications[0].replyId,r.data.id);
 assert.equal(n.notifications[0].reason,'quote');
 assert.equal(n.notifications[0].url,`/forums/topic/${t}?reply=${r.data.id}`);
 const self=await f.forum('alice',{action:'reply',id:t,body});assert.equal(self.status,201);
 assert.equal((await f.forum('alice',null,{view:'notifications'})).data.unreadCount,1);
 const other=(await f.forum('bob',topic)).data.id;
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(t).run();
 await f.forum('bob',{action:'reply',id:other,body:`> [alice wrote:](/forums/#topic/${t})\n> Hidden post\n\nTest`});
 assert.equal(f.env.DB.prepare('SELECT COUNT(*) AS n FROM forum_notifications').first().n,1);
});


test('News imports the three original articles as Kurt once and shares announcement replies',async()=>{
 const f=await fixture();
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles.length,0);
 await f.register('kaoxt');await f.auth('kaoxt','claim-owner',{code:'test-owner-code'});
 const account=(await f.auth('kaoxt','session')).data.user;
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',account.id).run();
 await f.auth('kaoxt','profile',{displayName:'Kurt'});
 const news=(await f.forum(null,null,{view:'news'})).data.articles;
 assert.equal(news.length,3);assert.ok(news.every(t=>t.author==='Kurt'));
 assert.equal(news[0].title,'A place to build your next deck.');
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles.length,3);
 await f.register('reader');
 assert.equal((await f.forum('reader',{action:'topic',categoryId:4,title:'Unauthorized announcement',body:'No.'})).status,403);
 assert.equal((await f.forum(null,{action:'reply',id:news[0].id,body:'Anonymous comment'})).status,401);
 assert.equal((await f.forum('reader',{action:'reply',id:news[0].id,body:'Shared comment from News'})).status,201);
 const detail=(await f.forum(null,null,{view:'newsTopic',id:news[0].id})).data;
 assert.equal(detail.replies[0].body,'Shared comment from News');
 assert.equal((await f.forum(null,null,{view:'topic',id:news[0].id})).data.replies[0].id,detail.replies[0].id);
 const fresh=await f.forum('kaoxt',{action:'topic',categoryId:4,title:'A new announcement',body:'Automatically in News.'});
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles[0].id,fresh.data.id);
 await f.forum('kaoxt',{action:'topicDelete',id:news[1].id});
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles.length,3);
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles.some(t=>t.id===news[1].id),false);
 await f.forum('kaoxt',{action:'topicModerate',id:fresh.data.id,categoryId:4,hidden:true,locked:false,pinned:false});
 assert.equal((await f.forum(null,null,{view:'news'})).data.articles.some(t=>t.id===fresh.data.id),false);
});

test('News loads five visible stories per batch and only offers more when another exists',async()=>{
 const f=await fixture();await f.register('alice');
 const member=f.env.DB.prepare('SELECT id FROM forum_members').first().id;
 const add=(title,hidden=0)=>f.env.DB.prepare('INSERT INTO forum_topics(member_id,category_id,title,body,hidden,created_at,updated_at) VALUES(?,4,?,?,?, ?,?)').bind(member,title,'News body',hidden,'2026-10-27T12:00:00.000Z','2026-10-27T12:00:00.000Z').run().meta.last_row_id;
 const ids=Array.from({length:5},(_,i)=>add('News story '+(i+1)));
 add('Hidden announcement',1);
 let first=(await f.forum(null,null,{view:'news'})).data;
 assert.equal(first.articles.length,5);assert.equal(first.hasMore,false);assert.equal(first.page,1);
 ids.push(add('Sixth news story'));
 first=(await f.forum(null,null,{view:'news'})).data;
 const second=(await f.forum(null,null,{view:'news',page:2})).data;
 assert.equal(first.articles.length,5);assert.equal(first.hasMore,true);
 assert.equal(second.articles.length,1);assert.equal(second.hasMore,false);assert.equal(second.page,2);
 assert.deepEqual([...first.articles,...second.articles].map(t=>t.id),[...ids].reverse());
 for(let i=7;i<=11;i++)ids.push(add('News story '+i));
 const batches=await Promise.all([1,2,3].map(async page=>(await f.forum(null,null,{view:'news',page})).data));
 assert.deepEqual(batches.map(d=>d.articles.length),[5,5,1]);
 assert.deepEqual(batches.map(d=>d.hasMore),[true,true,false]);
 assert.deepEqual(batches.flatMap(d=>d.articles.map(t=>t.id)),[...ids].reverse());
 assert.equal((await f.forum(null,null,{view:'latestNews'})).data.article.id,ids.at(-1));
 assert.deepEqual((await f.forum(null,null,{view:'news',page:4})).data.articles,[]);
});

test('public deck links expose only opted-in decks and are revoked on privacy changes or deletion',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const call=async(who,data,share)=>{const r=await decksRequest(new Request('https://dragonball.test/api/decks'+(share?'?share='+encodeURIComponent(share):''),{method:data?'POST':'GET',headers:{Cookie:f.cookies[who]||'',Origin:'https://dragonball.test','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),f.env);return {status:r.status,data:await r.json()};};
 const owner=(await call('alice')).data;
 const deck={id:'share-test',name:'Public test',visibility:'private',tokui:'',personalities:[null,null,null,null,null],cards:[],senseiDeck:[],mastery:null,sensei:null};
 let version=0;const save=async decks=>{const r=await call('alice',{userId:owner.userId,version,data:{decks,active:decks[0]?.id||null}});assert.equal(r.status,200);version=r.data.version;return r.data;};
 assert.deepEqual((await save([deck])).shares,{});
 assert.equal((await call(null,null,deck.id)).status,404);
 deck.visibility='public';const id=(await save([deck])).shares[deck.id];assert.ok(id);
 const publicResult=await call(null,null,id);assert.equal(publicResult.status,200);assert.equal(publicResult.data.deck.name,deck.name);assert.deepEqual(Object.keys(publicResult.data),['deck']);
 assert.equal((await call('bob',{userId:owner.userId,version,data:{decks:[],active:null}})).status,409);
 deck.name='Updated public deck';assert.equal((await save([deck])).shares[deck.id],id);assert.equal((await call(null,null,id)).data.deck.name,deck.name);
 deck.visibility='private';await save([deck]);assert.equal((await call(null,null,id)).status,404);
 deck.visibility='public';const newId=(await save([deck])).shares[deck.id];assert.notEqual(newId,id);
 await save([]);assert.equal((await call(null,null,newId)).status,404);
});

test('restore Kaoxt login and public name once without changing credentials or ownership',async()=>{
 const f=await fixture();await f.register('kurt');const user=(await f.auth('kurt','session')).data.user;
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',user.id).run();
 const before=f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(user.id).first();
 const post=(await f.forum('kurt',topic)).data.id;
 assert.equal(migrateKaoxtIdentity(f.env.DB),'renamed');
 assert.deepEqual({...f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(user.id).first()},{...before,username:'Kaoxt'});
 const session=(await f.auth('kurt','session')).data.user;assert.equal(session.id,user.id);assert.equal(session.username,'Kaoxt');assert.equal(session.displayName,'Kaoxt');
 assert.equal((await f.forum(null,null,{view:'topic',id:post})).data.topic.author,'Kaoxt');
 assert.equal((await f.auth('new','login',{username:'Kaoxt',password:'My private password 123!'})).status,200);
 assert.equal(migrateKaoxtIdentity(f.env.DB),'completed');
});
test('Kaoxt restore never renames unrelated members or takes an occupied login',async()=>{
 const f=await fixture();await f.register('kurt');assert.equal(migrateKaoxtIdentity(f.env.DB),'not-applicable');
 const user=(await f.auth('kurt','session')).data.user;f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',user.id).run();
 await f.register('kaoxt');assert.equal(migrateKaoxtIdentity(f.env.DB),'conflict');assert.equal((await f.auth('kurt','session')).data.user.username,'kurt');
});


test('requested Kaoxt admin grant is tied to the established identity and applies only once',async()=>{
 const f=await fixture();await f.register('kaoxt');await f.register('other');
 const user=(await f.auth('kaoxt','session')).data.user;
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',user.id).run();
 assert.equal(grantKaoxtAdministrator(f.env.DB),'not-applicable');
 assert.equal(migrateKaoxtIdentity(f.env.DB),'renamed');
 const before=f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(user.id).first();
 const sessions=f.env.DB.prepare('SELECT * FROM auth_sessions WHERE user_id=?').bind(user.id).all().results;
 f.env.DB.prepare("INSERT INTO auth_settings(key,value) VALUES('owner_claimed','existing-owner')").run();
 assert.equal(grantKaoxtAdministrator(f.env.DB),'granted');
 assert.deepEqual({...f.env.DB.prepare('SELECT * FROM auth_accounts WHERE id=?').bind(user.id).first()},{...before,role:'admin'});
 assert.deepEqual(f.env.DB.prepare('SELECT * FROM auth_sessions WHERE user_id=?').bind(user.id).all().results,sessions);
 assert.equal((await f.auth('kaoxt','session')).data.user.isAdmin,true);
 assert.equal((await f.auth('other','session')).data.user.isAdmin,false);
 assert.equal((await f.forum('kaoxt',null,{view:'admin'})).status,200);
 assert.equal(f.env.DB.prepare("SELECT value FROM auth_settings WHERE key='owner_claimed'").first().value,'existing-owner');
 f.env.DB.prepare("UPDATE auth_accounts SET role='member' WHERE id=?").bind(user.id).run();
 assert.equal(grantKaoxtAdministrator(f.env.DB),'completed');
 assert.equal((await f.auth('kaoxt','session')).data.user.isAdmin,false);
});

test('Kaoxt admin grant rejects a matching username without the established member identity',async()=>{
 const f=await fixture();await f.register('kaoxt');const user=(await f.auth('kaoxt','session')).data.user;
 f.env.DB.prepare('INSERT INTO auth_settings(key,value) VALUES(?,?)').bind('2026-10-10-restore-kaoxt-identity',user.id).run();
 assert.equal(grantKaoxtAdministrator(f.env.DB),'not-applicable');
 assert.equal((await f.auth('kaoxt','session')).data.user.isAdmin,false);
 f.env.DB.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind('7bb24f5c-1f13-4bfc-af60-c153f980e9af',user.id).run();
 f.env.DB.prepare("UPDATE auth_accounts SET username='different' WHERE id=?").bind(user.id).run();
 assert.equal(grantKaoxtAdministrator(f.env.DB),'not-applicable');
 assert.equal(f.env.DB.prepare('SELECT role FROM auth_accounts WHERE id=?').bind(user.id).first().role,'member');
});


test('Jarrett admin grant requires both identifiers and respects a subsequent demotion', async () => {
 const f = await fixture();
 await f.register('jarrett');
 await f.register('other');
 const db = f.env.DB;
 const user = (await f.auth('jarrett', 'session')).data.user;
 const other = (await f.auth('other', 'session')).data.user;
 const assignMemberId = (memberId, userId) => db.prepare('UPDATE forum_members SET id=? WHERE user_id=?').bind(memberId, userId).run();
 const verifiedMember = '60196cdb-d734-40df-9ddc-43925fcf11c1';
 assignMemberId(verifiedMember, other.id);
 assert.equal(grantJarrettAdministrator(db), 'not-applicable');
 assert.equal((await f.auth('other', 'session')).data.user.isAdmin, false);
 assert.equal((await f.auth('jarrett', 'session')).data.user.isAdmin, false);
 assignMemberId(other.memberId, other.id);
 assignMemberId(verifiedMember, user.id);
 assert.equal(grantJarrettAdministrator(db), 'applied');
 const publicGroup = async memberId => (await f.forum(null, null, {view:'member', id:memberId})).data.member.member_group;
 assert.equal(await publicGroup(verifiedMember), 'Administrator');
 assert.equal(await publicGroup(other.memberId), 'Member');
 assert.equal((await f.auth('jarrett', 'session')).data.user.isAdmin, true);
 assert.equal((await f.forum('jarrett', null, {view:'admin'})).status, 200);
 assert.equal((await f.auth('other', 'session')).data.user.isAdmin, false);
 db.prepare("UPDATE auth_accounts SET role='member' WHERE id=?").bind(user.id).run();
 assert.equal(grantJarrettAdministrator(db), 'completed');
 assert.equal(await publicGroup(verifiedMember), 'Member');
 assert.equal((await f.auth('jarrett', 'session')).data.user.isAdmin, false);
});

async function imageFixture() {
 const f=await fixture(),objects=new Map();
 f.env.UPLOADS={async put(key,bytes){objects.set(key,Buffer.from(bytes));},async get(key){return objects.has(key)?{body:objects.get(key)}:null;}};
 const jpeg=Buffer.from([255,216,255,224,0,2,255,217]);
 f.upload=(who,bytes=jpeg,origin='https://dragonball.test',type='image/jpeg')=>forumImageRequest(new Request('https://dragonball.test/api/forum/images',{method:'POST',headers:{Origin:origin,Cookie:f.cookies[who]||'','Content-Type':type},body:bytes}),f.env);
 f.image=(url,who)=>forumImageRequest(new Request('https://dragonball.test'+url,{headers:{Cookie:f.cookies[who]||''}}),f.env);
 return f;
}
test('post image uploads require an active account, same origin, bounded JPEG bytes, and posting permission',async()=>{
 const f=await imageFixture();await f.register('alice');
 assert.equal((await f.upload(null)).status,401);
 assert.equal((await f.upload('alice',undefined,'https://evil.test')).status,403);
 assert.equal((await f.upload('alice',Buffer.from('<script>bad</script>'))).status,400);
 assert.equal((await f.upload('alice',undefined,undefined,'image/svg+xml')).status,415);
 assert.equal((await f.upload('alice',Buffer.alloc(FORUM_IMAGE_LIMIT+1))).status,413);
 f.env.DB.prepare('UPDATE forum_members SET banned=1').run();
 assert.equal((await f.upload('alice')).status,403);
 f.env.DB.prepare('UPDATE forum_members SET banned=0').run();
 f.env.DB.prepare('UPDATE forum_settings SET posting_open=0').run();
 assert.equal((await f.upload('alice')).status,409);
 assert.equal(f.env.DB.prepare('SELECT COUNT(*) AS n FROM forum_images').first().n,0);
});
test('image drafts are private and published images follow topic and reply visibility',async()=>{
 const f=await imageFixture();await f.register('alice');await f.register('bob');
 const uploaded=await f.upload('alice');assert.equal(uploaded.status,201);const {url}=await uploaded.json();
 assert.equal((await f.image(url)).status,404);assert.equal((await f.image(url,'bob')).status,404);
 const own=await f.image(url,'alice');assert.equal(own.status,200);assert.equal(own.headers.get('Content-Type'),'image/jpeg');assert.equal(own.headers.get('Cache-Control'),'private, no-store');
 const id=(await f.forum('alice',{...topic,body:'My deck\n![Deck]('+url+')'})).data.id;
 assert.equal((await f.image(url)).status,200);
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(id).run();
 assert.equal((await f.image(url)).status,404);
 f.env.DB.prepare('UPDATE forum_topics SET hidden=0,body=? WHERE id=?').bind('Image removed',id).run();
 assert.equal((await f.image(url)).status,404);
 const reply=await f.forum('alice',{action:'reply',id,body:'![Deck]('+url+')'});assert.equal(reply.status,201);
 assert.equal((await f.image(url)).status,200);
 f.env.DB.prepare('UPDATE forum_replies SET hidden=1 WHERE topic_id=?').bind(id).run();
 assert.equal((await f.image(url)).status,404);
 f.env.DB.prepare('UPDATE forum_replies SET hidden=0 WHERE topic_id=?').bind(id).run();
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(id).run();
 assert.equal((await f.image(url)).status,404);
});
test('failed object storage writes remove image records and repeated uploads are rate limited',async()=>{
 const f=await imageFixture();await f.register('alice');
 f.env.UPLOADS.put=async()=>{throw new Error('storage unavailable');};
 assert.equal((await f.upload('alice')).status,503);
 assert.equal(f.env.DB.prepare('SELECT COUNT(*) AS n FROM forum_images').first().n,0);
 const owner=f.env.DB.prepare('SELECT user_id FROM forum_members').first().user_id;
 f.env.DB.prepare("UPDATE forum_rate_limits SET count=20 WHERE user_id=? AND scope='image-upload'").bind(owner).run();
 assert.equal((await f.upload('alice')).status,429);
});

test('the approved news image serves the V3 asset only after normal visibility checks',async()=>{
 const f=await imageFixture();await f.register('alice');
 const imageId='58cafd4e-c156-48fc-a53d-96b3ce890d89',url='/api/forum/images/'+imageId;
 const owner=f.env.DB.prepare('SELECT user_id FROM forum_members').first().user_id;
 const original=Buffer.from([255,216,255,224,0,2,255,217]);
 await f.env.UPLOADS.put('forum-images/'+imageId,original);
 f.env.DB.prepare('INSERT INTO forum_images(id,user_id,size,created_at) VALUES(?,?,?,?)').bind(imageId,owner,original.length,new Date().toISOString()).run();
 let assetReads=0,available=true;
 f.env.ASSETS={async fetch(request){
  assetReads++;assert.equal(new URL(request.url).pathname,'/assets/news/build-your-next-deck-v3.webp');
  return available?new Response('approved-v3',{headers:{'Content-Length':'11'}}):new Response(null,{status:404});
 }};
 assert.equal((await f.image(url)).status,404);assert.equal(assetReads,0);
 const id=(await f.forum('alice',{...topic,body:'![Deck]('+url+')'})).data.id;
 const body=f.env.DB.prepare('SELECT body FROM forum_topics WHERE id=?').bind(id).first().body;
 const response=await f.image(url);
 assert.equal(response.status,200);assert.equal(await response.text(),'approved-v3');
 assert.equal(response.headers.get('Content-Type'),'image/webp');
 assert.equal(response.headers.get('Content-Length'),'11');
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.equal(f.env.DB.prepare('SELECT body FROM forum_topics WHERE id=?').bind(id).first().body,body);
 available=false;
 const fallback=await f.image(url);assert.equal(fallback.headers.get('Content-Type'),'image/jpeg');
 assert.deepEqual(Buffer.from(await fallback.arrayBuffer()),original);
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(id).run();
 const before=assetReads;assert.equal((await f.image(url)).status,404);assert.equal(assetReads,before);
});

test('forum sections migrate existing forums without changing IDs or later assignments',async()=>{
 const backing=storage(),db=database(backing);
 authSchema(db);
 db.prepare("CREATE TABLE forum_categories (id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL DEFAULT '',position INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,read_only INTEGER NOT NULL DEFAULT 0)").run();
 db.prepare("INSERT INTO forum_categories(id,name,position,archived) VALUES(25,'Existing custom forum',37,1)").run();
 await forumDb({DB:db});
 assert.equal(db.prepare('SELECT section_id FROM forum_categories WHERE id=25').first().section_id,1);
 db.prepare("UPDATE forum_sections SET name='Community' WHERE id=1").run();
 db.prepare("INSERT INTO forum_sections(id,name,position) VALUES(2,'Card Games',-10)").run();
 db.prepare('UPDATE forum_categories SET section_id=2 WHERE id=25').run();
 await forumDb({DB:database(backing)});
 assert.deepEqual({...db.prepare('SELECT id,name,position,archived,section_id FROM forum_categories WHERE id=25').first()},{id:25,name:'Existing custom forum',position:37,archived:1,section_id:2});
 assert.equal(db.prepare('SELECT name FROM forum_sections WHERE id=1').first().name,'Community');
});

test('existing feedback forums gain one bug subforum without changing existing content or later edits',async()=>{
 const backing=storage(),db=database(backing);
 authSchema(db);
 await forumDb({DB:db});
 // Recreate the earlier schema with a custom forum at 6 and Feedback in another section.
 db.prepare('DELETE FROM forum_categories WHERE parent_id IS NOT NULL').run();
 db.prepare('ALTER TABLE forum_categories DROP COLUMN parent_id').run();
 db.prepare("UPDATE forum_categories SET name='Custom forum' WHERE id=6").run();
 db.prepare("INSERT INTO forum_sections(id,name) VALUES(3,'Community')").run();
 db.prepare("INSERT INTO forum_categories(id,name,section_id) VALUES(14,'Feedback and Suggestions',3)").run();
 db.prepare("INSERT INTO forum_members(id,user_id,author,created_at) VALUES('u','u','Member','2026-12-01')").run();
 db.prepare("INSERT INTO forum_topics(member_id,category_id,title,body,created_at,updated_at) VALUES('u',14,'Existing topic','Text','2026-12-02','2026-12-02')").run();
 db.prepare("INSERT INTO forum_category_follows(category_id,member_id) VALUES(14,'u')").run();
 await forumDb({DB:database(backing)});
 const child=db.prepare('SELECT * FROM forum_categories WHERE parent_id=14').first();
 assert.equal(child.section_id,3);
 assert.equal(child.name,'Game Bugs and Issues');
 assert.equal(db.prepare('SELECT name FROM forum_categories WHERE id=6').first().name,'Custom forum');
 assert.equal(db.prepare('SELECT category_id FROM forum_topics').first().category_id,14);
 assert.equal(db.prepare('SELECT category_id FROM forum_category_follows').first().category_id,14);
 db.prepare("UPDATE forum_categories SET name='Bug reports',archived=1 WHERE id=?").bind(child.id).run();
 await forumDb({DB:database(backing)});
 assert.deepEqual(db.prepare('SELECT id,name,archived FROM forum_categories WHERE parent_id=14').all().results.map(r=>({...r})),[{id:child.id,name:'Bug reports',archived:1}]);
});

test('bug reports are separate topics and stay attached when the feedback forum moves',async()=>{
 const f=await fixture();await f.register('owner');await f.register('reader');
 await f.auth('owner','claim-owner',{code:'test-owner-code'});
 const list=async category=>(await f.forum(null,null,{view:'list',category})).data;
 const bugs=(await list(6)).categories.find(c=>c.parent_id===6);
 assert.equal(bugs.name,'Game Bugs and Issues');
 const report=await f.forum('reader',{...topic,categoryId:bugs.id,title:'Cannot leave table after match'});
 assert.equal(report.status,201);
 assert.equal((await list(6)).topics.length,0);
 assert.equal((await list(bugs.id)).topics[0].id,report.data.id);
 await f.forum('owner',{action:'section',name:'Support',position:10});
 const move={action:'category',sectionId:2,position:1,readOnly:false,archived:false};
 assert.equal((await f.forum('owner',{...move,id:bugs.id,name:bugs.name})).status,400);
 assert.equal((await f.forum('owner',{...move,id:6,name:'Feedback'})).status,200);
 const moved=(await list(bugs.id)).categories.find(c=>c.id===bugs.id);
 assert.equal(moved.parent_id,6);
 assert.equal(moved.section_id,2);
});

test('only admins can manage sections; forum moves keep topics and hierarchy intact',async()=>{
 const f=await fixture();await f.register('owner');await f.register('reader');
 await f.auth('owner','claim-owner',{code:'test-owner-code'});
 const section={action:'section',name:'Dragon Ball Z TCG',description:'Card game discussions',position:-5};
 assert.equal((await f.forum(null,section)).status,401);
 assert.equal((await f.forum('reader',section)).status,403);
 assert.equal((await f.forum('owner',section,{},'https://evil.test')).status,403);
 assert.equal((await f.forum('owner',section)).status,200);
 let admin=(await f.forum('owner',null,{view:'admin'})).data;
 const id=admin.sections.find(s=>s.name===section.name).id;
 assert.equal(admin.sections[0].id,id);
 assert.equal((await f.forum('owner',{...section,name:section.name.toLowerCase()})).status,400);
 assert.equal((await f.forum('owner',{...section,name:'',position:1})).status,400);
 assert.equal((await f.forum('owner',{...section,name:'Test',position:0.5})).status,400);
 assert.equal((await f.forum('owner',{...section,id:99999})).status,404);
 const topicId=(await f.forum('reader',topic)).data.id;
 const category={action:'category',id:1,name:'Gameplay',description:'Discuss gameplay',position:15,archived:false,readOnly:false,sectionId:id};
 assert.equal((await f.forum('reader',category)).status,403);
 assert.equal((await f.forum('owner',{...category,sectionId:99999})).status,400);
 assert.equal((await f.forum('owner',category)).status,200);
 let detail=(await f.forum(null,null,{view:'topic',id:topicId})).data;
 assert.equal(detail.topic.category_id,1);assert.equal(detail.topic.body,topic.body);
 assert.equal(detail.categories.find(c=>c.id===1).section_id,id);
 let grouped=(await f.forum(null,null,{view:'section',id})).data;
 assert.equal(grouped.section.name,section.name);assert.deepEqual(grouped.categories.map(c=>c.id),[1]);
 assert.equal(grouped.categories[0].topic_count,1);
 assert.equal((await f.forum(null,null,{view:'section',id:99999})).status,404);
 assert.equal((await f.forum(null,null,{view:'section',id:'invalid'})).status,404);
 assert.equal((await f.forum('owner',{...section,id,name:'Renamed section',position:10})).status,200);
 assert.equal((await f.forum(null,null,{view:'topic',id:topicId})).data.sections.find(s=>s.id===id).name,'Renamed section');
 // An older open admin tab must not silently move a forum back to the default group.
 const {sectionId,...legacyCategory}=category;
 assert.equal((await f.forum('owner',legacyCategory)).status,200);
 assert.equal((await f.forum(null,null,{view:'list',category:1})).data.categories.find(c=>c.id===1).section_id,id);
 assert.equal((await f.forum('owner',{...category,id:null,name:'New forum',position:30})).status,200);
 assert.equal((await f.forum('owner',{...category,id:2,name:'Decks',position:-20})).status,200);
 let ordered=(await f.forum(null,null,{view:'section',id})).data.categories;
 assert.deepEqual(ordered.map(c=>c.name),['Decks','Gameplay','New forum']);
 assert.equal((await f.forum('owner',{...category,position:-30})).status,200);
 ordered=(await f.forum(null,null,{view:'section',id})).data.categories;
 assert.deepEqual(ordered.map(c=>c.name),['Gameplay','Decks','New forum']);
 assert.deepEqual((await f.forum('owner',null,{view:'admin'})).data.sections.map(s=>s.id),[1,id]);
 assert.equal((await f.forum('owner',{...category,id:4,name:'Announcements',readOnly:false})).status,200);
 assert.equal((await f.forum('reader',{...topic,categoryId:4})).status,403);
 assert.equal((await f.forum('owner',{...category,archived:true})).status,200);
 assert.equal((await f.forum('reader',topic)).status,400);
 assert.equal((await f.forum(null,null,{view:'topic',id:topicId})).status,200);
});



test('account saves reject new Hi-Tech Allies while existing invalid decks remain repairable',async()=>{
 const {catalog}=await import('../public/cards/catalog.js');
 const {createDeck,snapshot}=await import('../public/decks/store.js');
 const f=await fixture();await f.register('alice');
 const call=async data=>{const r=await decksRequest(new Request('https://dragonball.test/api/decks',{method:data?'POST':'GET',headers:{Cookie:f.cookies.alice,Origin:'https://dragonball.test','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),f.env);return {status:r.status,data:await r.json()};};
 const owner=(await call()).data;
 const ht=catalog.find(c=>c.rarity==='Hi-Tech'),deck=createDeck();
 let version=0;
 const save=async decks=>{const r=await call({userId:owner.userId,version,data:{decks,active:decks[0]?.id||null}});if(r.status===200)version=r.data.version;return r;};
 for(const zone of ['cards','senseiDeck']){
  deck[zone]=[{id:ht.id,name:ht.name,type:'Setup',qty:1}];
  const rejected=await save([deck]);assert.equal(rejected.status,400);assert.match(rejected.data.error,/Hi-Tech.*cannot be used as Allies/);
  deck[zone]=[];
 }
 deck.personalities[1]=snapshot(ht);assert.equal((await save([deck])).status,200);
 // Simulate a deck saved before this restriction, without silently deleting cards.
 deck.cards=[{id:ht.id,name:ht.name,qty:2}];
 f.env.DB.prepare('UPDATE account_decks SET data=? WHERE user_id=?').bind(JSON.stringify({decks:[deck],active:deck.id}),owner.userId).run();
 const other=createDeck();assert.equal((await save([deck,other])).status,200);
 deck.cards.push({id:ht.id,name:ht.name,qty:1});assert.equal((await save([deck,other])).status,400);deck.cards.pop();
 deck.cards[0].qty=1;assert.equal((await save([deck,other])).status,200);
 deck.cards[0].qty=2;assert.equal((await save([deck,other])).status,400);deck.cards[0].qty=1;
 const duplicate={...structuredClone(deck),id:'copied-invalid-deck'};assert.equal((await save([deck,other,duplicate])).status,400);
 deck.cards=[];assert.equal((await save([deck,other])).status,200);
 assert.equal((await call()).data.data.decks[0].cards.length,0);
});

test('account saves enforce Deceptive Moves in both zones before publishing a deck', async () => {
 const {catalog} = await import('../public/cards/catalog.js');
 const {createDeck, snapshot} = await import('../public/decks/store.js');
 const card = catalog.find(card => card.id === 'majin-buu-p4-deceptive-moves');
 const deck = createDeck();
 deck.visibility = 'public';
 const f = await fixture();
 await f.register('alice');
 const request = async body => {
  const options = {headers:{Cookie:f.cookies.alice, Origin:'https://dragonball.test', 'Content-Type':'application/json'}};
  if (body) Object.assign(options, {method:'POST', body:JSON.stringify(body)});
  const response = await decksRequest(new Request('https://dragonball.test/api/decks', options), f.env);
  return {status:response.status, data:await response.json()};
 };
 const {data:owner} = await request();
 const save = version => request({userId:owner.userId, version, data:{decks:[deck], active:deck.id}});
 deck.tokui = 'Red';
 for (const zone of ['cards','senseiDeck']) {
  deck[zone] = [snapshot(card)];
  const rejected = await save(0);
  assert.equal(rejected.status, 400);
  assert.match(rejected.data.error, /Deceptive Moves.*Red Tokui-Waza/);
  assert.equal((await request()).data.version, 0);
  deck[zone] = [];
 }
 deck.tokui = 'Blue';
 deck.cards = [snapshot(card)];
 const allowed = await save(0);
 assert.equal(allowed.status, 200);
 assert.ok(allowed.data.shares[deck.id]);
});

test('GT Backer survives account and public saves; forged fields and invalid selections never persist',async()=>{
 const {gtFixture}=await import('./support/gt-backer-fixture.js');
 const {createBackerSystem}=await import('../public/cards/gt-backers.js');
 const f=await fixture(),gt=gtFixture(),backers=createBackerSystem(gt.catalog);await f.register('gtplayer');
 const call=async(body,share)=>{const response=await decksRequest(new Request('https://dragonball.test/api/decks'+(share?'?share='+share:''),{method:body?'POST':'GET',headers:{Cookie:share?'':f.cookies.gtplayer,Origin:'https://dragonball.test','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),f.env,{backers});return {status:response.status,data:await response.json()};};
 const owner=(await call()).data;
 gt.deck.backer={id:gt.backer.id,name:'Forged name',image:'javascript:alert(1)',gtBacker:{pur:99}};
 const payload={userId:owner.userId,version:0,data:{decks:[gt.deck],active:gt.deck.id}};
 const saved=await call(payload);assert.equal(saved.status,200,JSON.stringify(saved));
 const stored=(await call()).data.data.decks[0];assert.equal(stored.backer.name,gt.backer.name);assert.equal(stored.backer.image,gt.backer.image);assert.equal(stored.backer.gtBacker,undefined);
 const shared=await call(null,saved.data.shares[gt.deck.id]);assert.deepEqual(shared.data.deck.backer,stored.backer);
 payload.version=1;gt.deck.backer.id='unknown';assert.equal((await call(payload)).status,400);assert.equal((await call()).data.version,1);
 gt.deck.backer=null;assert.equal((await call(payload)).status,200); // Incomplete drafts remain editable.
});

test('card view is saved across sessions, scoped to the account, and independent of finish',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bob');
 const session=async who=>(await f.auth(who,'session')).data.user;
 const alice=await session('alice');assert.equal(alice.cardView,'v3');
 assert.equal((await f.auth('alice','card-view',{userId:alice.id,cardView:'classic'})).status,200);
 await f.auth('tablet','login',{username:'alice',password:'My private password 123!'});
 assert.equal((await session('tablet')).cardView,'classic');
 assert.equal((await session('bob')).cardView,'v3');
 assert.equal((await f.auth('alice','card-finish')).data.finish,'foil');
 assert.equal((await f.auth('bob','card-view',{userId:alice.id,cardView:'classic'})).status,409);
 assert.equal((await f.auth('guest','card-view',{userId:alice.id,cardView:'classic'})).status,401);
 assert.equal((await f.auth('alice','card-view',{userId:alice.id,cardView:'other'})).status,400);
 assert.equal((await f.auth('alice','card-view',{userId:alice.id,cardView:'v3'},'https://other.test')).status,403);
 await f.auth('tablet','card-view',{userId:alice.id,cardView:'v3'});
 assert.equal((await session('alice')).cardView,'v3');
});

test('account decks require exact gatefold partners and preserve older stacks for repair', async()=>{
 const {createDeck,addCard,snapshot}=await import('../public/decks/store.js');
 const {catalog}=await import('../public/cards/catalog.js');
 const byNumber=n=>catalog.find(c=>c.set==='Majin Buu Saga' && c.number===String(n));
 const f=await fixture();await f.register('alice');
 const call=async data=>decksRequest(new Request('https://dragonball.test/api/decks',{method:data?'POST':'GET',headers:{Cookie:f.cookies.alice,Origin:'https://dragonball.test','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})}),f.env);
 const owner=await (await call()).json();
 const deck=createDeck(),data={active:deck.id,decks:[deck]};
 let version=owner.version;
 const save=async()=>{const response=await call({userId:owner.userId,version,data});const json=await response.json();if(response.ok)version=json.version;return {status:response.status,json};};
 deck.personalities[0]=snapshot(byNumber(197));deck.personalities[1]=snapshot(byNumber(200));
 assert.equal((await save()).status,400);
 // A pre-rule private deck must stay readable; other decks can still sync.
 f.env.DB.prepare('INSERT INTO account_decks(user_id,data,version,updated_at) VALUES(?,?,?,?)').bind(owner.userId,JSON.stringify(data),version,new Date().toISOString()).run();
 data.decks.push(createDeck());assert.equal((await save()).status,200);
 deck.visibility='public';assert.equal((await save()).status,400);
 deck.visibility='private';deck.personalities[1]=null;assert.equal((await save()).status,200);
 addCard(deck,byNumber(198));deck.visibility='public';assert.equal((await save()).status,200);
});

test('public link previews exclude hidden topics, restrict news to announcements, and do not count a view',async()=>{
 const {publicTopic}=await import('../src/community/topic-page.js');
 const f=await fixture();await f.register('reader');
 const post=(await f.forum('reader',topic)).data;
 const db=f.env.DB;
 assert.equal(publicTopic(db,post.id,false).title,topic.title);
 assert.equal(publicTopic(db,post.id,true),null);
 assert.equal(db.prepare('SELECT view_count FROM forum_topics WHERE id=?').bind(post.id).first().view_count,0);
 db.prepare('UPDATE forum_topics SET category_id=4 WHERE id=?').bind(post.id).run();
 assert.equal(publicTopic(db,post.id,true).title,topic.title);
 db.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(post.id).run();
 assert.equal(publicTopic(db,post.id,false),null);assert.equal(publicTopic(db,post.id,true),null);
});

test('post reports are private staff alerts with an optional message and individual read state', async()=>{
 const f=await fixture();
 for(const user of ['owner','reader','helper','author'])await f.register(user);
 await f.auth('owner','claim-owner',{code:'test-owner-code'});
 const setRole=role=>f.env.DB.prepare('UPDATE auth_accounts SET role=? WHERE username=?').bind(role,'helper').run();
 setRole('moderator');
 const id=(await f.forum('author',topic)).data.id;
 const reply=(await f.forum('author',{action:'reply',id,body:'A reply'})).data.id;
 const report={action:'report',kind:'reply',id:reply,message:'Please review this reply.'};
 const before=await f.forum(null,report);assert.equal(before.status,401);
 assert.equal((await f.forum('reader',report)).status,200);
 assert.equal((await f.forum('reader',report)).status,200);
 assert.equal((await f.forum('reader',{action:'report',kind:'topic',id})).status,200);
 for(const who of ['owner','helper']){
   const alerts=await f.forum(who,null,{view:'alerts'});assert.equal(alerts.data.notifications,2);
   const list=(await f.forum(who,null,{view:'reports'})).data.reports;
   assert.equal(list.length,2);assert.equal(list[0].message,'');
   assert.equal(list[1].message,report.message);assert.equal(list[1].reporter,'reader');assert.equal(list[1].topic_id,id);assert.equal(list[1].reply_id,reply);
 }
 for(const who of ['reader','author',null])assert.equal((await f.forum(who,null,{view:'reports'})).status,403);
 const rid=(await f.forum('owner',null,{view:'reports'})).data.reports[0].id;
 assert.equal((await f.forum('reader',{action:'reportRead',id:rid})).status,403);
 assert.equal((await f.forum('owner',{action:'reportRead',id:rid})).status,200);
 assert.equal((await f.forum('owner',null,{view:'notifications'})).data.unreadReports,1);
 assert.equal((await f.forum('owner',null,{view:'notifications',summary:1})).data.unreadCount,1);
 assert.equal((await f.forum('owner',{action:'notificationsRead',all:true})).status,200);
 assert.equal((await f.forum('owner',null,{view:'alerts'})).data.notifications,0);
 assert.equal((await f.forum('helper',null,{view:'alerts'})).data.notifications,2);
 setRole('member');
 assert.equal((await f.forum('helper',null,{view:'reports'})).status,403);
 assert.equal((await f.forum('helper',null,{view:'alerts'})).data.notifications,0);
 f.env.DB.prepare('UPDATE forum_replies SET hidden=1 WHERE id=?').bind(reply).run();
 assert.equal((await f.forum('author',report)).status,404);
 assert.equal((await f.forum('owner',{action:'topicDelete',id})).status,200);
 assert.deepEqual((await f.forum('owner',null,{view:'reports'})).data.reports,[]);
});

test('forum sorting keeps pins first and uses visible posts, topic likes and the current member',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-21T12:00:00Z')});
 const f=await fixture(),db=f.env.DB;
 const members={};
 for(const name of ['alice','bob','carol']){
   await f.register(name);
   members[name]=(await f.auth(name,'session')).data.user.memberId;
 }
 const {alice,bob,carol}=members;
 const daysAgo=n=>new Date(Date.now()-n*86400000).toISOString();
 for(const [id,author,title,age,views] of [[1,carol,'Welcome',100,0],[2,alice,'Gamma',20,80],[3,bob,'Beta',1,10],[4,alice,'alpha',14,30]]){
   db.prepare('INSERT INTO forum_topics(id,member_id,category_id,title,body,created_at,updated_at,pinned,view_count) VALUES(?,?,1,?,?,?,?,?,?)')
     .bind(id,author,title,'Post',daysAgo(age),daysAgo(age),Number(id===1),views).run();
 }
 for(const [id,author,age,hidden] of [[4,alice,10,0],[4,carol,8,0],[2,bob,0.25,0],[3,alice,0,1]]){
   db.prepare('INSERT INTO forum_replies(topic_id,member_id,body,created_at,hidden) VALUES(?,?,?,?,?)').bind(id,author,'Reply',daysAgo(age),hidden).run();
   db.prepare('UPDATE forum_topics SET updated_at=? WHERE id=?').bind(daysAgo(age),id).run();
 }
 for(const [kind,id,member] of [['topic',3,alice],['topic',3,carol],['topic',2,bob],['reply',4,bob]]){
   db.prepare('INSERT INTO forum_likes(kind,post_id,member_id) VALUES(?,?,?)').bind(kind,id,member).run();
 }
 db.prepare('INSERT INTO forum_follows(topic_id,member_id) VALUES(4,?)').bind(bob).run();
 const ids=async(params,who=null)=>{
   const {status,data}=await f.forum(who,null,{view:'list',category:1,...params});
   assert.equal(status,200,data.error);
   assert.equal(data.total,data.topics.length);
   return data.topics.map(row=>row.id);
 };
 for(const [sort,expected] of Object.entries({
   updated:[1,2,3,4],title:[1,4,3,2],start:[1,3,4,2],views:[1,2,4,3],helpful:[1,3,2,4],replies:[1,4,2,3]
 }))assert.deepEqual(await ids({sort}),expected,sort);
 assert.deepEqual(await ids({sort:'title',direction:'desc'}),[1,2,3,4]);
 assert.deepEqual(await ids({sort:'views',direction:'asc',filter:'all'}),[1,3,4,2]);
 assert.deepEqual(await ids({filter:'unanswered'}),[1,3]);
 assert.deepEqual(await ids({filter:'mine'},'bob'),[3]);
 assert.deepEqual(await ids({filter:'participated'},'bob'),[2,3]);
 assert.deepEqual(await ids({filter:'participated'},'alice'),[2,4]);
 assert.deepEqual(await ids({filter:'followed'},'bob'),[4]);
 assert.deepEqual(await ids({filter:'followed'},'alice'),[]);
 db.prepare('INSERT INTO forum_category_follows(category_id,member_id) VALUES(1,?)').bind(bob).run();
 assert.deepEqual(await ids({filter:'followed',lastReply:10,sort:'views',direction:'asc'},'bob'),[3,4,2]);
 assert.deepEqual(await ids({lastReply:'today'}),[2]);
 assert.deepEqual(await ids({lastReply:'today',offset:480}),[]); // 06:00 UTC is yesterday in UTC−8.
 for(const days of [5,7,10,15,20,25,30,60,90]){
   assert.deepEqual(await ids({lastReply:days}),days<8?[2,3]:[2,3,4]);
 }
});

test('forum sorting and filtering apply to the entire category before paging in groups of 25',async()=>{
 const f=await fixture(),db=f.env.DB;
 await f.register('alice');
 const member=(await f.auth('alice','session')).data.user.memberId;
 const add=(title,views,category=1,hidden=0)=>db.prepare(`INSERT INTO forum_topics
   (member_id,category_id,title,body,created_at,updated_at,view_count,hidden) VALUES(?,?,?,'Post','2026-01-01','2026-01-01',?,?)`)
   .bind(member,category,title,views,hidden).run().meta.last_row_id;
 const list=async page=>(await f.forum(null,null,{view:'list',category:1,sort:'views',filter:'unanswered',q:'GUIDE',page})).data;
 const best=add('Guide to the game',99);
 const answered=add('Answered guide',100);
 db.prepare("INSERT INTO forum_replies(topic_id,member_id,body,created_at) VALUES(?,?,'Reply','2026-01-02')").bind(answered,member).run();
 add('Other topic',101);
 add('Hidden guide',102,1,1);
 add('Another forum guide',103,2);
 const matching=[best];
 for(let i=1;i<25;i++)matching.push(add('Guide '+i,10));
 const single=await list(2);
 assert.deepEqual([single.total,single.page,single.totalPages,single.hasMore],[25,1,1,false]);
 matching.push(add('Guide 25',10));
 const first=await list(1),second=await list(2);
 assert.deepEqual([first.total,first.totalPages,first.topics.length,second.topics.length],[26,2,25,1]);
 assert.equal(first.topics[0].id,best);
 const ids=[...first.topics,...second.topics].map(row=>row.id);
 assert.deepEqual(ids.toSorted((a,b)=>a-b),matching);
 assert.deepEqual((await list(2)).topics.map(row=>row.id),ids.slice(25));
});

test('forum list rejects invalid sort parameters and requires a session for private filters',async()=>{
 const f=await fixture();
 const status=async params=>(await f.forum(null,null,{view:'list',category:1,...params})).status;
 for(const filter of ['mine','participated','followed','unread'])assert.equal(await status({filter}),401,filter);
 assert.equal(await status({lastReply:'login'}),401);
 for(const params of [{sort:'invalid'},{direction:'sideways'},{filter:'unknown'},{lastReply:'2'},{lastReply:'today',offset:9999}]){
   assert.equal(await status(params),400,JSON.stringify(params));
 }
});

test('public directory binds one discussion per owner, counts visible replies, and revokes shares',async()=>{
 const f=await fixture();await f.register('alice');await f.register('bobby');
 const call=async(who,query='',data)=>{
  const r=await decksRequest(new Request('https://dragonball.test/api/decks'+query,{method:data?'POST':'GET',
   headers:{Cookie:f.cookies[who]||'',Origin:'https://dragonball.test','Content-Type':'application/json'},
   ...(data?{body:JSON.stringify(data)}:{})}),f.env);
  return {status:r.status,...await r.json()};
 };
 const state={alice:await call('alice'),bobby:await call('bobby')};
 const save=async(who,decks)=>{
  const {userId,version}=state[who],r=await call(who,'',{userId,version,data:{active:null,decks},listPublic:true});
  if(r.status===200)state[who].version=r.version;
  return r;
 };
 const list=async(filter='')=>(await call(null,'?list=1'+filter)).decks;
 const deck={id:'deck',name:'First player',visibility:'private',tokui:'',personalities:[{id:'saiyan-158-goku',name:'spoofed'},null,null,null,null],cards:[],senseiDeck:[]};
 assert.equal((await save('alice',[deck])).status,200);
 deck.visibility='unlisted';
 const unlisted=await save('alice',[deck]);
 assert.equal((await call(null,'?share='+unlisted.shares.deck)).deck.discussion,null);
 assert.deepEqual(await list(),[]);
 deck.visibility='public';
 const a=await save('alice',[deck]),id=a.topics.deck;
 assert.equal(typeof id,'number');
 const b=await save('bobby',[{...deck,name:'Other player'}]);
 assert.notEqual(id,b.topics.deck);
 assert.equal((await list()).length,2);
 assert.equal((await list('&q=alice'))[0].portrait,'/arena/portraits/goku.webp');
 assert.equal((await list('&style=Blue')).length,0);
 const topic=async()=>f.forum(null,null,{view:'topic',id});
 const post=(await topic()).data.topic;
 assert.equal(post.category_id,2);
 assert.equal(post.deck.personalities[0].name,'Goku');
 assert.equal(post.deck.share_id,a.shares.deck);
 assert.equal(post.deck.format,'Focused Z');
 assert.equal((await list('&q=alice'))[0].format,'Focused Z');
 assert.equal(post.can_edit,false);
 assert.equal((await f.forum('alice',{action:'topicEdit',id,title:'Hijack post',body:'Changed body'})).status,403);
 assert.equal((await f.forum('bobby',{action:'reply',id,body:'How does it play?'})).status,201);
 deck.name='Renamed by Alice';
 deck.cards=[{id:'baby-015-black-combat-defense',name:'Legacy card',qty:1}];
 const update=await save('alice',[deck]);
 assert.equal(update.topics.deck,id);
 assert.equal(update.shares.deck,a.shares.deck);
 assert.equal((await topic()).data.topic.title,deck.name);
 const rows=await list('&sort=comments');
 assert.equal(rows.length,2);
 assert.equal(rows[0].comments,1);
 assert.equal(rows[0].topic_id,id);
 assert.equal(rows[0].format,'Expanded');
 assert.equal(Object.hasOwn(rows[0],'data'),false);
 assert.equal((await topic()).data.topic.deck.format,'Expanded');
 const shared=(await call(null,'?share='+a.shares.deck)).deck;
 assert.equal(shared.discussion.comments,1);
 assert.equal(shared.discussion.format,'Expanded');
 f.env.DB.prepare('UPDATE forum_replies SET hidden=1 WHERE topic_id=?').bind(id).run();
 assert.equal((await list('&q=Renamed'))[0].comments,0);
 deck.visibility='private';
 await save('alice',[deck]);
 assert.equal((await topic()).status,404);
 assert.equal((await call(null,'?share='+a.shares.deck)).status,404);
 assert.equal((await list()).length,1);
 deck.visibility='public';
 const again=await save('alice',[deck]);
 assert.notEqual(again.shares.deck,a.shares.deck);
 assert.equal(again.topics.deck,id);
 assert.equal((await topic()).status,200);
 f.env.DB.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(id).run();
 await save('alice',[{...deck,visibility:'private'}]);await save('alice',[deck]);
 assert.equal((await topic()).status,404);
 assert.deepEqual(await list('&q=Renamed'),[]);
 await save('bobby',[]);
 assert.equal((await f.forum(null,null,{view:'topic',id:b.topics.deck})).status,404);
 assert.deepEqual(await list(),[]);
});

test('deck portrait colors follow the declared Tokui-Waza independently of the Mastery',async()=>{
 const f=await fixture();await f.register('alice');
 const request=async(query='',body)=>{
  const r=await decksRequest(new Request('https://dragonball.test/api/decks'+query,{
   method:body?'POST':'GET',headers:{Cookie:f.cookies.alice,Origin:'https://dragonball.test','Content-Type':'application/json'},
   body:JSON.stringify(body)
  }),f.env);
  assert.equal(r.status,200);return r.json();
 };
 const {userId,version}=await request();
 const deck={id:'paint',name:'Goku',visibility:'public',tokui:'Red',personalities:[{id:'saiyan-158-goku',name:'Goku'},null,null,null,null],
  mastery:{id:'cell-129-black-style-mastery',name:'Black Style Mastery'},cards:[],senseiDeck:[]};
 const save=version=>request('',{userId,version,data:{active:deck.id,decks:[deck]},listPublic:true});
 const listing=async()=>(await request('?list=1&style=Black')).decks[0];
 const first=await save(version);
 const red=await listing();
 assert.equal(red.colors[0],'#e91d27');
 deck.tokui='Saiyan';
 const next=await save(first.version);
 const green=await listing();
 assert.equal(green.portrait,'/arena/portraits/goku.webp');
 assert.equal(green.portrait,red.portrait);
 assert.equal(green.colors[0],'#30b477');
 const {deck:shared}=await request('?share='+red.share_id);
 const {data}=await f.forum(null,null,{view:'topic',id:red.topic_id});
 assert.deepEqual(shared.discussion.colors,green.colors);
 assert.deepEqual(data.topic.deck.colors,green.colors);
 deck.tokui='';
 await save(next.version);
 const {characterPalette}=await import('../public/arena-character.js');
 assert.deepEqual((await listing()).colors,characterPalette('goku'));
});

test('a deck avatar follows the canonical MP across saves, shares, the directory and forum',async()=>{
 const {portraitChoices}=await import('../public/arena-portraits.js');
 const f=await fixture();await f.register('alice');
 const request=async(query='',body)=>{
  const r=await decksRequest(new Request('https://dragonball.test/api/decks'+query,{
   method:body?'POST':'GET',headers:{Cookie:query?'':f.cookies.alice,Origin:'https://dragonball.test','Content-Type':'application/json'},
   body:JSON.stringify(body)
  }),f.env);
  assert.equal(r.status,200);return r.json();
 };
 const {userId}=await request();
 const mp={id:'saiyan-158-goku',name:'Vegeta'};
 const [base,form]=portraitChoices(mp);
 const deck={id:'portrait',name:'Hero',visibility:'public',tokui:'',personalities:[mp,null,null,null,null],
  avatarId:form.id,cards:[],senseiDeck:[]};
 const other={...deck,id:'other',avatarId:base.id,visibility:'unlisted'};
 let version=0;
 const save=async()=>{
  const saved=await request('',{userId,version,data:{active:deck.id,decks:[deck,other]},listPublic:true});
  version=saved.version;
  return saved;
 };
 const {shares,topics}=await save();
 const listed=async()=>(await request('?list=1')).decks[0];
 const saved=async()=>(await request()).data.decks;
 assert.deepEqual((await saved()).map(d=>d.avatarId),[form.id,base.id]);
 assert.equal((await request('?share='+shares.other)).deck.avatarId,base.id);
 assert.equal((await listed()).portrait,form.url);
 const {deck:shared}=await request('?share='+shares.portrait);
 assert.equal(shared.avatarId,form.id);
 assert.equal(shared.discussion.portrait,form.url);
 assert.equal(shared.discussion.hdPortrait,'/arena/portraits/hd/'+form.id+'.webp');
 const post=await f.forum(null,null,{view:'topic',id:topics.portrait});
 assert.equal(post.data.topic.deck.portrait,form.url);
 for(const bad of ['vegeta','https://example.org/portrait.webp',[form.id]]){
  deck.avatarId=bad;
  await save();
  assert.equal((await saved())[0].avatarId,undefined);
  assert.equal((await listed()).portrait,base.url);
 }
 deck.avatarId=form.id;
 deck.personalities=[{id:'unknown',type:'Main Personality',name:'Goku'},null,null,null,null];
 await save();
 assert.equal((await saved())[0].avatarId,undefined);
 assert.equal((await listed()).portrait,null);
 // A legal Kid Trunks / Trunks stack can have different portraits at levels
 // 1 and 3. Simulate an older listing whose summary cached the third card.
 deck.personalities=[{id:'kid-buu-053-kid-trunks-teenager',name:'Kid Trunks'},null,
  {id:'trunks-187-super-saiyan-trunks',name:'Trunks'},null,null];
 delete deck.avatarId;
 await save();
 f.env.DB.prepare('UPDATE deck_discussions SET personality=? WHERE topic_id=?')
  .bind(deck.personalities[2].id,topics.portrait).run();
 assert.equal((await listed()).portrait,portraitChoices(deck.personalities[0])[0].url);
});

test('legacy links remain unlisted and forum restrictions roll back failed publication',async()=>{
 const f=await fixture();await f.register('alice');
 const user=(await f.auth('alice','session')).data.user;
 const call=async data=>{
  const response=await decksRequest(new Request('https://dragonball.test/api/decks',{method:data?'POST':'GET',
    headers:{Origin:'https://dragonball.test',Cookie:f.cookies.alice,'Content-Type':'application/json'},
    ...(data?{body:JSON.stringify({userId:user.id,version:0,data,listPublic:true})}:{})}),f.env);
  return {status:response.status,...await response.json()};
 };
 await call();
 const deck={id:'deck',name:'Older link',visibility:'public',tokui:'',personalities:Array(5).fill(null),cards:[],senseiDeck:[]};
 const data={active:null,decks:[deck]};
 const db=f.env.DB;
 db.prepare('INSERT INTO account_decks VALUES(?,?,0,?)').bind(user.id,JSON.stringify(data),new Date().toISOString()).run();
 db.prepare("INSERT INTO public_decks VALUES('older',?,'deck',?)").bind(user.id,JSON.stringify(deck)).run();
 assert.equal((await call()).data.decks[0].visibility,'unlisted');
 db.prepare('UPDATE forum_settings SET posting_open=0').run();
 assert.equal((await call(data)).status,403);
 db.prepare('UPDATE forum_settings SET posting_open=1').run();
 db.prepare('UPDATE forum_members SET banned=1 WHERE user_id=?').bind(user.id).run();
 assert.equal((await call(data)).status,403);
 db.prepare('UPDATE forum_members SET banned=0 WHERE user_id=?').bind(user.id).run();
 assert.equal((await call({active:null,decks:Array.from({length:11},(_,i)=>({...deck,id:String(i)}))})).status,429);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM deck_discussions').first().n,0);
 assert.equal((await call()).version,0);
 const listed=await call(data);
 assert.equal(listed.shares.deck,'older');
 assert.ok(listed.topics.deck);
});

test('official OCG decks publish once with independent shares, PNG codes and discussions',async()=>{
 const {publishOfficialDecks}=await import('../src/community/official-decks.js');
 const {catalog}=await import('../public/cards/catalog.js');
 const {encodeDeck,decodeDeck}=await import('../public/decks/deck-code.js');
 const {exportDeck,deckSize}=await import('../public/decks/store.js');
 const {parseDeck}=await import('../public/game.js');
 const f=await fixture(),db=f.env.DB;
 const get=async params=>{
  const response=await decksRequest(new Request('https://dragonball.test/api/decks?'+params),f.env);
  assert.equal(response.status,200);
  return response.json();
 };
 db.prepare('UPDATE forum_settings SET posting_open=0').run();
 assert.throws(()=>publishOfficialDecks(db),/unavailable/);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM forum_members').first().n,0);
 db.prepare('UPDATE forum_settings SET posting_open=1').run();
 assert.equal(publishOfficialDecks(db),true);
 assert.equal(publishOfficialDecks(db),false);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM auth_accounts').first().n,0);
 const {decks}=await get('list=1');
 assert.equal(decks.length,10);
 assert.deepEqual((await get('list=1&style=Non-Tokui-Waza')).decks.map(deck=>deck.title),['Mai Non-Tokui-Waza']);
 for(const field of ['title','share_id','topic_id'])assert.equal(new Set(decks.map(d=>d[field])).size,10);
 for(const info of decks){
  assert.equal(info.author,'Dragon Ball OCG');
  assert.match(info.portrait,/^\/arena\/portraits\//);
  if(info.character==='goku')assert.equal(info.mastery.name,'Black Energetic Mastery');
  const {deck}=await get('share='+info.share_id);
  assert.equal(deck.discussion.topic_id,info.topic_id);
  assert.equal(info.format,info.title==='Saiyan Gohan'?'Focused Z':'Expanded');
  assert.equal(deck.discussion.format,info.format);
  assert.equal(deck.name,info.title);
  assert.equal(deckSize(deck),info.card_count);
  assert.deepEqual(parseDeck(exportDeck(deck)).warnings,[]);
  const imported=await decodeDeck(await encodeDeck(deck),catalog);
  assert.equal(imported.visibility,'private');
  assert.deepEqual(exportDeck(imported),exportDeck(deck));
  const {data}=await f.forum(null,null,{view:'topic',id:info.topic_id});
  assert.equal(data.topic.author,info.author);
  assert.equal(data.topic.deck.share_id,info.share_id);
  assert.equal(data.topic.deck.format,info.format);
 }
 db.prepare('UPDATE forum_topics SET hidden=1 WHERE id=?').bind(decks[0].topic_id).run();
 assert.equal(publishOfficialDecks(db),false);
 assert.deepEqual((await get('list=1')).decks,decks.slice(1));
});

test('Arena reports persist a bounded public log with server identity and admin-only access', async () => {
  const f = await fixture();
  await f.register('alice');
  await f.auth('alice','claim-owner',{code:'test-owner-code'});
  await f.register('bob');
  await f.auth('bob','profile',{displayName:'Player B'});
  arenaReportsSchema(f.env.DB);
  const origin = 'https://dragonball.test';
  const request = (who, path, body, source=origin) => arenaReportsRequest(new Request(origin + path, {
    method:body === undefined ? 'GET' : 'POST',
    headers:{Origin:source, Cookie:f.cookies[who] || '', 'Content-Type':'application/json'},
    body:JSON.stringify(body)
  }),f.env);
  const admin = '/api/admin/arena-reports', post = '/api/arena-reports';
  const player = {name:'Bob', personality:'Goku', level:1, anger:0, stages:7, handCount:2, deckCount:45};
  const event = {at:Date.now(), text:'Bob used a power.'};
  const payload = {
    mode:'multiplayer', format:'expanded', phase:'Combat', turnNumber:3, version:17,
    status:'playing', seat:1, matchId:crypto.randomUUID(), lastError:'Choose a valid target.',
    comment:'  Cannot select this ally.  ', reporter:'alice', createdAt:1, room:'private',
    players:[{...player,name:'Sam'}, {...player,hand:['private']}],
    log:[{...event,secret:'private'}, {at:event.at,text:'Bob : private chat'}]
  };
  assert.equal((await request('guest',admin)).status,401);
  assert.equal((await request('bob',post,payload,'https://evil.test')).status,403);
  assert.equal((await request('bob',post,{...payload,seat:2})).status,400);
  assert.equal((await request('bob',post,{...payload,log:Array(81).fill(event)})).status,400);
  assert.equal((await request('bob',post,{...payload,comment:'x'.repeat(2001)})).status,400);
  assert.equal((await request('bob',post,{...payload,comment:'x'.repeat(170000)})).status,413);
  const saved = await request('bob',post,payload);
  assert.equal(saved.status,201);
  const {id} = await saved.json();
  const detail = admin + '?id=' + id;
  assert.equal((await request('bob',admin)).status,403);
  assert.equal((await request('bob',detail)).status,403);
  assert.equal((await request('guest',detail)).status,401);
  assert.equal((await request('alice',admin+'?id=0')).status,400);
  assert.equal((await request('alice',admin+'?id=999')).status,404);
  arenaReportsSchema(f.env.DB);
  const opened = await request('alice',detail);
  assert.equal(opened.headers.get('Cache-Control'),'no-store');
  const {report} = await opened.json();
  assert.equal(report.reporter,'Player B');
  assert.ok(report.createdAt > 1);
  assert.equal(report.comment,'Cannot select this ally.');
  assert.equal(report.lastError,payload.lastError);
  assert.deepEqual(report.log,[event]);
  assert.deepEqual(report.players[1],player);
  assert.doesNotMatch(JSON.stringify(report),/private/);

  for (let i=0; i<20; i++) {
    const guest = await request('guest',post,{...payload,comment:'',mode:'practice'});
    assert.equal(guest.status,201);
  }
  const first = await (await request('alice',admin)).json();
  assert.equal(first.reports.length,20);
  assert.equal(first.reports[0].reporter,'Guest');
  assert.equal(first.reports[0].comment,'');
  assert.equal(first.reports[0].log,undefined);
  assert.equal(first.nextBefore,id+1);
  const last = await (await request('alice',admin+'?before='+first.nextBefore)).json();
  assert.deepEqual(last.reports.map(r=>r.id),[id]);
  assert.equal(last.nextBefore,null);
});
