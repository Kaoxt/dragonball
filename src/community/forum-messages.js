import { IssueError, textField } from './issues.js';
export const messageSchema = [
 `CREATE TABLE IF NOT EXISTS forum_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id TEXT NOT NULL REFERENCES forum_members(id), recipient_id TEXT NOT NULL REFERENCES forum_members(id), body TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT)`,
 'CREATE INDEX IF NOT EXISTS forum_messages_recipient ON forum_messages(recipient_id,read_at,id)',
 'CREATE INDEX IF NOT EXISTS forum_messages_pair ON forum_messages(sender_id,recipient_id,id)',
 `CREATE TABLE IF NOT EXISTS forum_message_options (
   member_id TEXT NOT NULL REFERENCES forum_members(id), peer_id TEXT NOT NULL REFERENCES forum_members(id),
   folder TEXT NOT NULL DEFAULT 'inbox' CHECK(folder IN ('inbox','new','drafts')),
   muted INTEGER NOT NULL DEFAULT 0 CHECK(muted IN (0,1)), deleted_through INTEGER NOT NULL DEFAULT 0,
   PRIMARY KEY(member_id,peer_id))`,
];
const folders=['inbox','new','drafts'];
const displayName="COALESCE(NULLIF(p.display_name,''),m.author)";
const profileFields=`m.id AS member_id,${displayName} AS author,
 COALESCE(CASE WHEN a.url!='' THEN a.url WHEN a.id IS NOT NULL THEN '/api/avatars/'||a.id END,m.avatar_url) AS avatar_url,m.avatar_color`;
const profileJoins=`LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id`;
const sorts={
 recent:'l.id DESC',oldest:'l.id ASC',replies:'l.reply_count DESC,l.id DESC',
 member:`${displayName} COLLATE NOCASE,l.id DESC`
};
const filters={all:'1',read:'l.unread=0',unread:'l.unread>0',muted:'l.muted=1'};
// The two directions share a message history, but only the requesting member's cutoff applies.
const cutoff='COALESCE((SELECT deleted_through FROM forum_message_options WHERE member_id=? AND peer_id=?),0)';
const visiblePair=`((sender_id=? AND recipient_id=?) OR (recipient_id=? AND sender_id=?)) AND id>${cutoff}`;
const pairParams=(owner,peer)=>[owner,peer,owner,peer,owner,peer];

export async function unreadMessages(db, me) {
 if(!me || me.banned)return 0;
 return (await db.prepare(`SELECT COUNT(*) AS n FROM forum_messages x
   LEFT JOIN forum_message_options o ON o.member_id=x.recipient_id AND o.peer_id=x.sender_id
   WHERE x.recipient_id=? AND x.read_at IS NULL AND x.id>COALESCE(o.deleted_through,0) AND COALESCE(o.muted,0)=0`).bind(me.id).first()).n;
}
export async function messageView(db, me, q) {
 if(!me || me.banned)throw new IssueError('Sign in with an active account to view messages.',403);
 const peer=q.get('member');
 if(peer){
  if(peer===me.id)throw new IssueError('Member not found.',404);
  const before=q.has('before')?Number(q.get('before')):Number.MAX_SAFE_INTEGER;
  if(!Number.isSafeInteger(before)||before<1)throw new IssueError('Invalid message cursor.');
  const pair=pairParams(me.id,peer);
  const [self,conversation,history]=await db.batch([
   db.prepare(`SELECT ${profileFields} FROM forum_members m ${profileJoins} WHERE m.id=?`).bind(me.id),
   db.prepare(`SELECT ${profileFields},m.banned,COALESCE(o.folder,'inbox') AS folder,COALESCE(o.muted,0) AS muted,
     (SELECT MAX(id) FROM forum_messages WHERE ${visiblePair}) AS latestId
     FROM forum_members m ${profileJoins}
     LEFT JOIN forum_message_options o ON o.member_id=? AND o.peer_id=m.id WHERE m.id=?`).bind(...pair,me.id,peer),
   db.prepare(`SELECT id,sender_id,body,created_at,read_at FROM forum_messages
     WHERE ${visiblePair} AND id<? ORDER BY id DESC LIMIT 51`).bind(...pair,before)
  ]);
  if(!conversation.results.length)throw new IssueError('Member not found.',404);
  const {folder,muted,latestId,...member}=conversation.results[0],rows=history.results;
  return {member,me:self.results[0],folder,muted:!!muted,latestId,messages:rows.slice(0,50).reverse(),hasMore:rows.length>50,myMemberId:me.id};
 }
 const folder=q.get('folder')??'inbox';
 if(folder!=='all'&&!folders.includes(folder))throw new IssueError('Invalid message folder.');
 const sort=q.get('sort')??'recent',filter=q.get('filter')??'all',scope=q.get('scope')??'all';
 if(!Object.hasOwn(sorts,sort))throw new IssueError('Invalid message sort.');
 if(!Object.hasOwn(filters,filter))throw new IssueError('Invalid message filter.');
 if(!['all','members','messages'].includes(scope))throw new IssueError('Invalid message search scope.');
 const query=(q.get('q')||'').trim().slice(0,120);
 const inBodies=query&&scope!=='members',inNames=query&&scope!=='messages';
 const matches=[];
 if(inBodies)matches.push('l.match_id IS NOT NULL');
 if(inNames)matches.push(`instr(lower(${displayName}),lower(?))>0`);
 const offset=Math.min(100000,Math.max(0,Math.floor(Number(q.get('page'))-1)||0))*50;
 // Search within visible history without shrinking reply or unread counts.
 // A matching older message changes the preview, never the latest ID used for actions.
 const rows=(await db.prepare(`WITH mine AS (
   SELECT recipient_id AS peer_id,id,0 AS unread FROM forum_messages WHERE sender_id=?
   UNION ALL SELECT sender_id,id,read_at IS NULL FROM forum_messages WHERE recipient_id=?
 ), latest AS (
   SELECT x.peer_id,MIN(x.id) AS first_id,MAX(x.id) AS id,COUNT(*)-1 AS reply_count,
     SUM(x.unread) AS unread,COALESCE(o.folder,'inbox') AS folder,COALESCE(o.muted,0) AS muted,
     ${inBodies?'MAX(CASE WHEN instr(lower(msg.body),lower(?))>0 THEN x.id END)':'NULL'} AS match_id
   FROM mine x LEFT JOIN forum_message_options o ON o.member_id=? AND o.peer_id=x.peer_id
   ${inBodies?'JOIN forum_messages msg ON msg.id=x.id':''}
   WHERE x.id>COALESCE(o.deleted_through,0) AND (?='all' OR COALESCE(o.folder,'inbox')=?)
   GROUP BY x.peer_id
 )
 SELECT ${profileFields},l.folder,l.muted,l.unread,l.reply_count,substr(first.body,1,160) AS first_body,
   COALESCE(hit.body,x.body) AS body,x.created_at,x.id FROM latest l
 JOIN forum_messages x ON x.id=l.id JOIN forum_messages first ON first.id=l.first_id
 LEFT JOIN forum_messages hit ON hit.id=l.match_id
 JOIN forum_members m ON m.id=l.peer_id ${profileJoins}
 WHERE ${filters[filter]}${matches.length?' AND ('+matches.join(' OR ')+')':''}
 ORDER BY ${sorts[sort]} LIMIT 51 OFFSET ?`)
   .bind(me.id,me.id,...(inBodies?[query]:[]),me.id,folder,folder,...(inNames?[query]:[]),offset).all()).results;
 return {myMemberId:me.id,conversations:rows.slice(0,50).map(row=>({...row,muted:!!row.muted})),hasMore:rows.length>50};
}

export async function markMessagesRead(db,me,peer,through) {
 await db.prepare(`UPDATE forum_messages SET read_at=? WHERE recipient_id=? AND sender_id=?
   AND id<=? AND id>${cutoff} AND read_at IS NULL`).bind(new Date().toISOString(),me.id,peer,through,me.id,peer).run();
}

export function messageBulk(db,me,{operation,conversations,folder}) {
 if(!['read','mute','unmute','move'].includes(operation))throw new IssueError('Invalid conversation action.');
 if(operation==='move'?!folders.includes(folder):folder!==undefined)throw new IssueError('Invalid message folder.');
 if(!Array.isArray(conversations)||!conversations.length||conversations.length>50)throw new IssueError('Select 1 to 50 conversations.');
 const peers=new Set();
 const selection=JSON.stringify(conversations.map(item=>{
  const member=textField(item?.member,'Member',1,128),through=item.through;
  if(member===me.id||member.includes('\0')||peers.has(member)||!Number.isSafeInteger(through)||through<1)
   throw new IssueError('Invalid conversation selection.');
  peers.add(member);
  return {member,through};
 }));
 // A single JSON binding keeps a full page of 50 selections below the SQL parameter limit.
 const selected=`WITH selected AS (
   SELECT ? AS owner,json_extract(value,'$.member') AS peer,json_extract(value,'$.through') AS through_id
   FROM json_each(?)
 ), visible AS (
   SELECT s.*,COALESCE(o.deleted_through,0) AS cutoff FROM selected s
   LEFT JOIN forum_message_options o ON o.member_id=s.owner AND o.peer_id=s.peer
   WHERE s.through_id>COALESCE(o.deleted_through,0)
 )`;
 // Validate all snapshots and apply the change in the same SQLite transaction.
 db.transaction(()=>{
  const count=db.prepare(`${selected} SELECT COUNT(*) AS n FROM visible v
    JOIN forum_messages x ON x.id=v.through_id
    WHERE (x.sender_id=v.owner AND x.recipient_id=v.peer) OR (x.recipient_id=v.owner AND x.sender_id=v.peer)`)
    .bind(me.id,selection).first('n');
  if(count!==conversations.length)throw new IssueError('One or more conversations are no longer available.',404);
  if(operation==='read'){
   db.prepare(`${selected} UPDATE forum_messages AS x SET read_at=? FROM visible v
     WHERE x.recipient_id=v.owner AND x.sender_id=v.peer AND x.read_at IS NULL
       AND x.id>v.cutoff AND x.id<=v.through_id`).bind(me.id,selection,new Date().toISOString()).run();
  }else{
   const column=operation==='move'?'folder':'muted',value=operation==='move'?folder:+(operation==='mute');
   db.prepare(`${selected} INSERT INTO forum_message_options(member_id,peer_id,${column})
     SELECT owner,peer,? FROM visible WHERE 1
     ON CONFLICT(member_id,peer_id) DO UPDATE SET ${column}=excluded.${column}`).bind(me.id,selection,value).run();
  }
 });
}

export async function messageOptions(db,me,data) {
 const peer=textField(data.member,'Member',1,128);
 if(peer===me.id)throw new IssueError('Choose another member.');
 const keys=['folder','muted','deleteThrough'].filter(key=>Object.hasOwn(data,key));
 if(keys.length!==1)throw new IssueError('Choose one conversation option.');
 const key=keys[0],remove=key==='deleteThrough';
 if(key==='folder'&&!folders.includes(data.folder))throw new IssueError('Invalid message folder.');
 if(key==='muted'&&typeof data.muted!=='boolean')throw new IssueError('Choose whether to mute this conversation.');
 if(remove&&(!Number.isSafeInteger(data.deleteThrough)||data.deleteThrough<1))throw new IssueError('Invalid message ID.');
 const column=remove?'deleted_through':key,value=key==='muted'?+data.muted:data[key];
 // Validate and change the owner's options in one statement. A stale deletion
 // must never reveal older history or hide a reply that arrived after the click.
 const result=await db.prepare(`INSERT INTO forum_message_options(member_id,peer_id,${column})
   SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM forum_messages WHERE ${visiblePair}${remove?' AND id=?':''})
   ON CONFLICT(member_id,peer_id) DO UPDATE SET ${column}=excluded.${column}${remove?",folder='inbox',muted=0":''}`)
   .bind(me.id,peer,value,...pairParams(me.id,peer),...(remove?[value]:[])).run();
 if(!result.meta.changes)throw new IssueError('Conversation not found.',404);
}
export async function sendMessage(db, me, data) {
 if(me.banned)throw new IssueError('Messaging is disabled for this account.',403);
 const peer=String(data.member||''),body=textField(data.body,'Message',1,5000);
 if(peer===me.id)throw new IssueError('Choose another member.');
 const recipient=await db.prepare('SELECT id FROM forum_members WHERE id=? AND banned=0').bind(peer).first();
 if(!recipient)throw new IssueError('This member cannot receive messages.',404);
 const result=await db.prepare(`INSERT INTO forum_messages(sender_id,recipient_id,body,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM forum_messages WHERE sender_id=? AND created_at>?)<100`).bind(me.id,peer,body,new Date().toISOString(),me.id,new Date(Date.now()-86400000).toISOString()).run();
 if(!result.meta.changes)throw new IssueError('You can send up to 100 messages per day.',429);
 return {id:result.meta.last_row_id};
}
