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
const profileFields=`m.id AS member_id,COALESCE(NULLIF(p.display_name,''),m.author) AS author,
 COALESCE(CASE WHEN a.url!='' THEN a.url WHEN a.id IS NOT NULL THEN '/api/avatars/'||a.id END,m.avatar_url) AS avatar_url,m.avatar_color`;
const profileJoins=`LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id`;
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
 const offset=Math.min(100000,Math.max(0,Math.floor(Number(q.get('page'))-1)||0))*50;
 const rows=(await db.prepare(`WITH mine AS (
   SELECT recipient_id AS peer_id,id,0 AS unread FROM forum_messages WHERE sender_id=?
   UNION ALL SELECT sender_id,id,read_at IS NULL FROM forum_messages WHERE recipient_id=?
 ), latest AS (
   SELECT x.peer_id,MAX(x.id) AS id,SUM(x.unread) AS unread,COALESCE(o.folder,'inbox') AS folder,COALESCE(o.muted,0) AS muted
   FROM mine x LEFT JOIN forum_message_options o ON o.member_id=? AND o.peer_id=x.peer_id
   WHERE x.id>COALESCE(o.deleted_through,0) AND (?='all' OR COALESCE(o.folder,'inbox')=?)
   GROUP BY x.peer_id ORDER BY id DESC LIMIT 51 OFFSET ?
 )
 SELECT ${profileFields},l.folder,l.muted,l.unread,x.body,x.created_at,x.id FROM latest l
 JOIN forum_messages x ON x.id=l.id JOIN forum_members m ON m.id=l.peer_id ${profileJoins}
 ORDER BY x.id DESC`).bind(me.id,me.id,me.id,folder,folder,offset).all()).results;
 return {myMemberId:me.id,conversations:rows.slice(0,50).map(row=>({...row,muted:!!row.muted})),hasMore:rows.length>50};
}

export async function markMessagesRead(db,me,peer,through) {
 await db.prepare(`UPDATE forum_messages SET read_at=? WHERE recipient_id=? AND sender_id=?
   AND id<=? AND id>${cutoff} AND read_at IS NULL`).bind(new Date().toISOString(),me.id,peer,through,me.id,peer).run();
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
