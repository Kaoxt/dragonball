import { deckSchema } from './deck-discussions.js';
import { avatarDb } from './account-avatar.js';
import { API_SECURITY_HEADERS } from './security.js';
import { IssueError, profileIdentity, textField } from './issues.js';
import { assertSameOrigin, isAdminUser, readSession, refreshSessionIfNeeded } from './session.js';
import { messageSchema } from './forum-messages.js';
import { reportSchema } from './forum-reports.js';
import { notificationSchema } from './forum-mentions.js';
const schemas = new WeakMap();

async function addColumns(db,table,definitions) {
  const columns=(await db.prepare(`PRAGMA table_info(${table})`).all()).results;
  for(const [name,type] of Object.entries(definitions)){
    if(columns.some(c=>c.name===name))continue;
    try{await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`).run();}
    catch(e){if(!(await db.prepare(`PRAGMA table_info(${table})`).all()).results.some(c=>c.name===name))throw e;}
  }
}

async function migrateSubforums(db) {
  if((await db.prepare('PRAGMA table_info(forum_categories)').all()).results.some(c=>c.name==='parent_id'))return;
  // Seed once in the same transaction as the column. Respect existing forum
  // IDs and section assignments, and keep later admin renames and archives.
  await db.batch([
    db.prepare('ALTER TABLE forum_categories ADD COLUMN parent_id INTEGER REFERENCES forum_categories(id)'),
    db.prepare(`INSERT OR IGNORE INTO forum_categories(id,name,description,position,section_id)
      SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM forum_categories WHERE id=6) THEN 6 END,
        'Feedback and Suggestions','Share feedback and suggestions about the website.',40,
        COALESCE((SELECT id FROM forum_sections WHERE name='Community'),1)
      WHERE NOT EXISTS(SELECT 1 FROM forum_categories WHERE name='Feedback and Suggestions')`),
    db.prepare(`INSERT INTO forum_categories(name,description,position,section_id,parent_id)
      SELECT 'Game Bugs and Issues','Report gameplay bugs and card issues. Include what happened and how to reproduce it.',10,section_id,id
      FROM forum_categories WHERE name='Feedback and Suggestions'
      ON CONFLICT(name) DO UPDATE SET parent_id=excluded.parent_id,section_id=excluded.section_id
        WHERE forum_categories.id!=4`),
  ]);
}

export async function forumDb(env) {
  const db = await avatarDb(env);
  if (!schemas.has(db)) schemas.set(db, Promise.resolve(db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_members (id TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL, author TEXT NOT NULL, avatar_url TEXT NOT NULL DEFAULT '', avatar_color TEXT NOT NULL DEFAULT '#6568e8', about TEXT NOT NULL DEFAULT '', banned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, read_only INTEGER NOT NULL DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_sections (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0)`),
    db.prepare("INSERT OR IGNORE INTO forum_sections(id,name,position) VALUES(1,'Dragon Ball OCG',0)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_topics (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id TEXT NOT NULL REFERENCES forum_members(id), category_id INTEGER NOT NULL REFERENCES forum_categories(id), title TEXT NOT NULL, body TEXT NOT NULL, github_release_url TEXT NOT NULL DEFAULT '', pinned INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id INTEGER NOT NULL REFERENCES forum_topics(id), member_id TEXT NOT NULL REFERENCES forum_members(id), body TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`),
    db.prepare("CREATE TABLE IF NOT EXISTS forum_follows (topic_id INTEGER NOT NULL REFERENCES forum_topics(id),member_id TEXT NOT NULL REFERENCES forum_members(id),last_read_reply INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(topic_id,member_id))"),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_topic_reads (
      topic_id INTEGER NOT NULL REFERENCES forum_topics(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL, last_read_reply INTEGER NOT NULL, PRIMARY KEY(topic_id,user_id))`),
    db.prepare("CREATE TABLE IF NOT EXISTS forum_category_follows (category_id INTEGER NOT NULL REFERENCES forum_categories(id),member_id TEXT NOT NULL REFERENCES forum_members(id),PRIMARY KEY(category_id,member_id))"),
    db.prepare("CREATE INDEX IF NOT EXISTS forum_category_follows_member ON forum_category_follows(member_id,category_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS forum_follows_member ON forum_follows(member_id,topic_id)"),
    db.prepare("CREATE TABLE IF NOT EXISTS forum_likes (kind TEXT NOT NULL CHECK(kind IN ('topic','reply')),post_id INTEGER NOT NULL,member_id TEXT NOT NULL REFERENCES forum_members(id),PRIMARY KEY(kind,post_id,member_id))"),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_topics_list ON forum_topics(hidden, pinned DESC, updated_at DESC, id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_topics_category ON forum_topics(category_id, hidden, pinned DESC, updated_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_topics_news ON forum_topics(category_id,hidden,created_at DESC,id DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_topics_member ON forum_topics(member_id, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_replies_topic ON forum_replies(topic_id, hidden, id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_replies_member ON forum_replies(member_id, created_at DESC)'),
    db.prepare('CREATE TABLE IF NOT EXISTS forum_topic_views (topic_id INTEGER NOT NULL,viewer_hash TEXT NOT NULL,last_viewed_at INTEGER NOT NULL,PRIMARY KEY(topic_id,viewer_hash))'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_topic_views_expiry ON forum_topic_views(last_viewed_at)'),
    ...deckSchema.map(sql=>db.prepare(sql)),
    ...messageSchema.map(sql => db.prepare(sql)),
    ...reportSchema.map(sql => db.prepare(sql)),
    ...notificationSchema.map(sql => db.prepare(sql)),
    db.prepare('CREATE TABLE IF NOT EXISTS forum_rate_limits (user_id TEXT NOT NULL,scope TEXT NOT NULL,window_start INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(user_id,scope))'),
    db.prepare('CREATE TABLE IF NOT EXISTS forum_images (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,size INTEGER NOT NULL,created_at TEXT NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS forum_images_owner ON forum_images(user_id)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS forum_settings (id INTEGER PRIMARY KEY CHECK(id=1), posting_open INTEGER NOT NULL DEFAULT 1)`),
    db.prepare('INSERT OR IGNORE INTO forum_settings(id) VALUES(1)'),
    // Seed only once; category edits and archives survive future deployments.
    db.prepare(`INSERT OR IGNORE INTO forum_categories(id,name,description,position,read_only) VALUES (1,'General','Talk Dragon Ball and meet other players.',10,0),(2,'Decks & Strategies','Share decks, combos, and matchups.',20,0),(3,'Rules & Rulings','Ask about card interactions and the Score rules.',30,0),(4,'Announcements','Site updates and community news.',0,1)`),
    // Normalize the original labels without changing custom category names.
    db.prepare("UPDATE forum_categories SET name='Decks & Strategies' WHERE id=2 AND name COLLATE BINARY='Decks & strategies'"),
    db.prepare("UPDATE forum_categories SET name='Rules & Rulings' WHERE id=3 AND name COLLATE BINARY='Rules & rulings'"),
  ])).then(async()=>{
    // Existing forums retain their IDs, discussions and order in the original section.
    await addColumns(db,'forum_categories',{section_id:'INTEGER NOT NULL DEFAULT 1'});
    await migrateSubforums(db);
    await addColumns(db,'forum_notifications',{followed_category_id:'INTEGER REFERENCES forum_categories(id)',reason:'TEXT'});
    await db.prepare('CREATE INDEX IF NOT EXISTS forum_categories_section ON forum_categories(section_id,position,id)').run();
    const columns=await db.prepare('PRAGMA table_info(forum_topics)').all();
    if(!columns.results.some(c=>c.name==='news_category')){
      // Classify existing Announcements once. Leave forum topics and any later
      // editorial changes alone, including when the worker starts again.
      await db.batch([
        db.prepare('ALTER TABLE forum_topics ADD COLUMN news_category TEXT'),
        db.prepare(`UPDATE forum_topics SET news_category=CASE
          WHEN lower(title) IN ('saiyan saga, a new look','saiyan saga, a new look.','dragon ball z and gt sets are now complete!')
          THEN 'game-design' ELSE 'site-updates' END WHERE category_id=4`)
      ]);
    }
    await db.prepare('CREATE INDEX IF NOT EXISTS forum_topics_news_category ON forum_topics(category_id,hidden,news_category,created_at DESC,id DESC)').run();
    if(!columns.results.some(c=>c.name==='view_count'))await db.prepare('ALTER TABLE forum_topics ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0').run();
    if(!columns.results.some(c=>c.name==='github_release_url'))await addColumns(db,'forum_topics',{github_release_url:"TEXT NOT NULL DEFAULT ''"});
    for(const table of ['forum_topics','forum_replies']){
      await addColumns(db,table,{edited_at:'TEXT',edit_hidden:'INTEGER NOT NULL DEFAULT 0'});
    }
  }).catch(e => { schemas.delete(db); throw e; }));
  await schemas.get(db); return db;
}
export async function forumHandle(context, write, run) {
  let cookie;
  const reply = (data, status=200) => Response.json(data,{status,headers:{...API_SECURITY_HEADERS,'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
  try {
    if(write && !assertSameOrigin(context.request)) throw new IssueError('Invalid request origin.',403);
    const auth=await refreshSessionIfNeeded(await readSession(context.request,context.env),context.env); cookie=auth.cookie;
    if(write && !auth.session) throw new IssueError('Sign in to continue.',401);
    return await run({session:auth.session,admin:isAdminUser(auth.session,context.env),reply,db:await forumDb(context.env)});
  } catch(e) {
    if(!(e instanceof IssueError)) console.error('Forum request failed',e);
    return reply({error:e instanceof IssueError?e.message:'Could not load or save this discussion. Please try again.'},e instanceof IssueError?e.status:503);
  }
}
export async function forumInput(request) {
  if(!request.headers.get('content-type')?.includes('application/json')) throw new IssueError('Send JSON.',415);
  // Limit the stream as well as the declared size; text-only forum requests stay small.
  if(Number(request.headers.get('content-length'))>32000) throw new IssueError('Post is too large.',413);
  const reader=request.body?.getReader(); let size=0,parts=[];
  if(!reader) throw new IssueError('Missing request.');
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32000){await reader.cancel();throw new IssueError('Post is too large.',413);}parts.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  try {const data=JSON.parse(new TextDecoder().decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;} catch{throw new IssueError('Invalid JSON.');}
}
export function id(value){if(!/^[1-9]\d{0,14}$/.test(String(value)))throw new IssueError('Not found.',404);return Number(value);}
export function page(value){return Math.max(1,Math.min(10000,parseInt(value,10)||1));}
export function requireAdmin(admin){if(!admin)throw new IssueError('Administrator access required.',403);}
export const memberSelect = `m.id AS member_id, COALESCE(NULLIF(p.display_name,''),m.author) AS author, COALESCE(CASE WHEN a.url!='' THEN a.url WHEN a.id IS NOT NULL THEN '/api/avatars/'||a.id END,m.avatar_url) AS avatar_url, m.avatar_color`;
export const memberJoin = `JOIN forum_members m ON m.id=t.member_id LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id`;
export const counts = `(SELECT COUNT(*) FROM forum_topics ft WHERE ft.member_id=m.id AND ft.hidden=0) AS topic_count, (SELECT COUNT(*) FROM forum_replies fr JOIN forum_topics ft ON ft.id=fr.topic_id WHERE fr.member_id=m.id AND fr.hidden=0 AND ft.hidden=0) AS reply_count, (SELECT COUNT(*) FROM forum_likes l LEFT JOIN forum_topics lt ON l.kind='topic' AND lt.id=l.post_id LEFT JOIN forum_replies lr ON l.kind='reply' AND lr.id=l.post_id LEFT JOIN forum_topics lp ON lp.id=lr.topic_id WHERE (lt.member_id=m.id AND lt.hidden=0) OR (lr.member_id=m.id AND lr.hidden=0 AND lp.hidden=0)) AS likes_received`;
export async function selfMember(db,session){return session?db.prepare('SELECT * FROM forum_members WHERE user_id=?').bind(session.id).first():null;}
export async function ensureMember(db,session,env,profileId){
  let member=await selfMember(db,session);if(member)return member;
  const identity=await profileIdentity(profileId,session,env);
  await db.prepare('INSERT OR IGNORE INTO forum_members(id,user_id,author,avatar_url,avatar_color,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),session.id,identity.author,identity.avatar_url,identity.avatar_color,new Date().toISOString()).run();
  return selfMember(db,session);
}
export async function mayPost(db,member,admin){
  if(member.banned && !admin)throw new IssueError('Posting is disabled for this account.',403);
  if(!admin && !(await db.prepare('SELECT posting_open FROM forum_settings WHERE id=1').first()).posting_open)throw new IssueError('The forum is temporarily read-only.',409);
}
export async function validCategory(db,value,admin){
  const c=await db.prepare('SELECT * FROM forum_categories WHERE id=?').bind(id(value)).first();
  if(!c||c.archived)throw new IssueError('Choose an active category.');
  if((c.id===4||c.read_only)&&!admin)throw new IssueError('Only administrators can start topics in this category.',403);
  return c.id;
}
export { IssueError, textField };

export function releaseUrl(value){
  const text=textField(value??'','GitHub release URL',0,2048);
  if(!text)return '';
  try{const url=new URL(text);if(url.protocol==='https:'&&url.hostname==='github.com'&&!url.username&&!url.password&&!url.port&&/^\/[^/]+\/[^/]+\/releases(?:\/latest\/?|\/tag\/[^\s]+|\/?)$/.test(url.pathname))return url.href;}catch{}
  throw new IssueError('Enter a GitHub release URL such as https://github.com/owner/repo/releases/tag/v1.0.');
}

// Durable counters are updated atomically, including concurrent requests.
export async function limitForumWrites(db,userId,scope,limit,seconds){
  const now=Math.floor(Date.now()/1000),windowStart=Math.floor(now/seconds)*seconds;
  const result=await db.prepare(`INSERT INTO forum_rate_limits(user_id,scope,window_start,count) VALUES(?,?,?,1)
    ON CONFLICT(user_id,scope) DO UPDATE SET window_start=excluded.window_start,
    count=CASE WHEN forum_rate_limits.window_start=excluded.window_start THEN forum_rate_limits.count+1 ELSE 1 END
    WHERE forum_rate_limits.window_start!=excluded.window_start OR forum_rate_limits.count<?`).bind(userId,scope,windowStart,limit).run();
  if(!result.meta.changes)throw new IssueError('Too many changes. Please wait a few minutes before trying again.',429);
}

