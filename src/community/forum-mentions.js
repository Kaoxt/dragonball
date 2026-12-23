import { IssueError } from './issues.js';
import { MENTION, escapedAt } from '../../public/forum/format.js';

export const notificationSchema = [
  `CREATE TABLE IF NOT EXISTS forum_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, recipient_id TEXT NOT NULL REFERENCES forum_members(id), actor_id TEXT NOT NULL REFERENCES forum_members(id), kind TEXT NOT NULL CHECK(kind IN ('topic','reply')), post_id INTEGER NOT NULL, topic_id INTEGER NOT NULL REFERENCES forum_topics(id), reply_id INTEGER REFERENCES forum_replies(id), created_at TEXT NOT NULL, read_at TEXT, active INTEGER NOT NULL DEFAULT 1, followed_category_id INTEGER REFERENCES forum_categories(id), reason TEXT, UNIQUE(recipient_id,kind,post_id))`,
  'CREATE INDEX IF NOT EXISTS forum_notifications_inbox ON forum_notifications(recipient_id,active,id DESC)',
  'CREATE INDEX IF NOT EXISTS forum_notifications_unread ON forum_notifications(recipient_id,read_at,active)',
  'CREATE INDEX IF NOT EXISTS forum_notifications_topic ON forum_notifications(topic_id)',
  'CREATE INDEX IF NOT EXISTS forum_notifications_post ON forum_notifications(kind,post_id)',
];

// Preserve offsets into the original post so only resolved handles are rewritten.
function scanPost(body, enforceLimit) {
  let fence;
  const prose = String(body).replace(/[^\r\n]+/g, line => {
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
    } else if (marker) fence = marker[1];
    // A backtick inside a copied quote cannot close code in the author's prose.
    else return /^\s*>/.test(line) ? line.replace(/`/g, ' ') : line;
    return ' '.repeat(line.length);
  });

  // Treat links and selected display labels as opaque, even if they contain @ or backticks.
  const pattern = new RegExp([
    /^[^\S\r\n]*>[^\r\n]*/.source, '`+', MENTION,
    /!?\[[^\[\]\r\n]*\]\([^\s<>]+\)|(?:https?:\/\/|www\.|mailto:)[^\s<>]+/.source,
    /@([a-z0-9_]{1,40})(?![\p{L}\p{M}\p{N}_@/]|[.-][\p{L}\p{N}_])/.source
  ].join('|'), 'gimu');
  const ids = new Set(), handles = [], refs = [];
  let match;
  while ((match = pattern.exec(prose))) {
    const [text, label, id, handle] = match;
    if (escapedAt(prose, match.index)) continue;
    if (text[0] === '`') {
      // Like the renderer, match inline spans across lines by backtick run length.
      const ticks = /`+/g;
      ticks.lastIndex = pattern.lastIndex;
      let closing;
      while ((closing = ticks.exec(prose)) && closing[0].length !== text.length) {}
      if (closing) pattern.lastIndex = ticks.lastIndex;
    } else if (id && label.length <= 160) {
      ids.add(id.toLowerCase());
      if (enforceLimit && ids.size > 10) throw new IssueError('Mention up to 10 different members in one post.');
    } else if (handle && /^[A-Za-z0-9_]+$/.test(handle) && (!match.index || /[\s([{,:;!?]/.test(prose[match.index-1]))) {
      handles.push({index:match.index, handle});
    } else if (text.startsWith('> ')) {
      const ref = /^> \[[^\]\r\n]+ wrote:\]\(\/forums\/#?topic\/([1-9]\d{0,14})(?:\?reply=([1-9]\d{0,14}))?\)$/.exec(text);
      if (ref) refs.push([Number(ref[1]), ref[2] ? Number(ref[2]) : null]);
    }
  }
  return {ids, handles, refs};
}

export function mentionedMembers(body, enforceLimit = true) {
  return [...scanPost(body, enforceLimit).ids];
}

// Give each recipient one reason, even when also following the forum.
// A quote takes precedence over a direct tag in the same post.
function directTargets(recipients, quoted) {
  return {
    sql: recipients.length ? 'VALUES ' + recipients.map(() => '(?,?)').join(',') : 'SELECT NULL,NULL WHERE 0',
    values: recipients.flatMap(id => [id, quoted.includes(id) ? 'quote' : 'mention']),
  };
}

// Run immediately after the topic INSERT. Keep the original forum even if a
// moderator later moves the topic or the member stops following that forum.
export function newTopicNotifications(db, recipients, quoted) {
  const targets = directTargets(recipients, quoted);
  return db.prepare(`WITH posted AS MATERIALIZED (
      SELECT id,category_id,member_id,created_at FROM forum_topics
      WHERE id=last_insert_rowid() AND changes()>0 AND hidden=0
    ), direct(member_id,reason) AS (${targets.sql}), recipients AS (
      SELECT f.member_id,f.category_id,NULL AS reason FROM posted t JOIN forum_category_follows f ON f.category_id=t.category_id
      UNION ALL SELECT member_id,NULL,reason FROM direct
    )
    INSERT INTO forum_notifications(recipient_id,actor_id,kind,post_id,topic_id,created_at,followed_category_id,reason)
    SELECT r.member_id,t.member_id,'topic',t.id,t.id,t.created_at,MAX(r.category_id),MAX(r.reason)
    FROM posted t CROSS JOIN recipients r JOIN forum_members m ON m.id=r.member_id
    WHERE m.banned=0 AND m.id!=t.member_id
    GROUP BY r.member_id`).bind(...targets.values);
}

export function mentionInsert(db, { kind, postId, actorId, recipients, quoted, createdAt, newPost = false }) {
  if (!recipients.length) return null;
  const targets = directTargets(recipients, quoted);
  const isReply = kind === 'reply', source = isReply ? 'r' : 't';
  // For creation this immediately follows the post INSERT in the same D1 batch.
  // One INSERT handles every recipient; its row IDs cannot affect post lookup.
  return db.prepare(`WITH direct(member_id,reason) AS (${targets.sql})
    INSERT OR IGNORE INTO forum_notifications(recipient_id,actor_id,kind,post_id,topic_id,reply_id,created_at,reason)
    SELECT recipient.id,?,'${kind}',${source}.id,t.id,${isReply ? 'r.id' : 'NULL'},?,direct.reason
    FROM ${isReply ? 'forum_replies r JOIN forum_topics t ON t.id=r.topic_id' : 'forum_topics t'}
    CROSS JOIN direct JOIN forum_members recipient ON recipient.id=direct.member_id
    WHERE ${source}.id=${newPost ? 'last_insert_rowid()' : '?'} AND t.hidden=0 ${isReply ? 'AND r.hidden=0' : ''}
    AND recipient.banned=0 AND recipient.id!=? ${newPost ? 'AND changes()>0' : ''}`)
    .bind(...targets.values, actorId, createdAt, ...(newPost ? [] : [postId]), actorId);
}

export function syncMentionVisibility(db, kind, postId, recipients, quoted) {
  const targets = directTargets(recipients, quoted);
  return db.prepare(`WITH direct(member_id,reason) AS (${targets.sql})
    UPDATE forum_notifications SET
      active=(followed_category_id IS NOT NULL OR recipient_id IN (SELECT member_id FROM direct)),
      reason=(SELECT reason FROM direct WHERE member_id=recipient_id)
    WHERE kind=? AND post_id=?`).bind(...targets.values, kind, postId);
}

const visibleJoins = `FROM forum_notifications n
  JOIN forum_topics t ON t.id=n.topic_id AND t.hidden=0
  JOIN forum_members m ON m.id=n.actor_id AND m.banned=0
  LEFT JOIN forum_replies r ON n.kind='reply' AND r.id=n.reply_id AND r.topic_id=t.id`;
const visibleWhere = `n.recipient_id=? AND n.active=1 AND ((n.kind='topic' AND n.post_id=t.id) OR (n.kind='reply' AND r.id=n.post_id AND r.hidden=0))`;

export async function unreadNotifications(db, member) {
  if (!member || member.banned) return 0;
  return (await db.prepare(`SELECT COUNT(*) AS n ${visibleJoins} WHERE ${visibleWhere} AND n.read_at IS NULL`).bind(member.id).first()).n;
}

export async function notifications(db, member, cursor) {
  const unreadCount = await unreadNotifications(db, member);
  if (!member || member.banned) return { notifications: [], unreadCount, hasMore: false, nextCursor: null };
  const rows = (await db.prepare(`SELECT n.id,n.topic_id,n.reply_id,n.created_at,n.read_at,n.reason,t.title AS topic_title,c.name AS followed_forum,
    m.id AS member_id,COALESCE(NULLIF(p.display_name,''),m.author) AS author,
    COALESCE(CASE WHEN a.url!='' THEN a.url WHEN a.id IS NOT NULL THEN '/api/avatars/'||a.id END,m.avatar_url) AS avatar_url,m.avatar_color
    ${visibleJoins} LEFT JOIN forum_categories c ON c.id=n.followed_category_id
    LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id
    WHERE ${visibleWhere} ${cursor ? 'AND n.id<?' : ''} ORDER BY n.id DESC LIMIT 21`)
    .bind(member.id, ...(cursor ? [cursor] : [])).all()).results;
  const page = rows.slice(0, 20);
  return {
    notifications: page.map(row => ({ id: row.id, reason: row.reason, actor: { member_id: row.member_id, author: row.author, avatar_url: row.avatar_url, avatar_color: row.avatar_color }, topicId: row.topic_id, replyId: row.reply_id, topicTitle: row.topic_title, followedForum: row.followed_forum, createdAt: row.created_at, readAt: row.read_at, url: `/forums/topic/${row.topic_id}${row.reply_id ? '?reply=' + row.reply_id : ''}` })),
    unreadCount, hasMore: rows.length > 20, nextCursor: rows.length > 20 ? page.at(-1).id : null,
  };
}


// Resolve all handles in one lookup, using the same public name as the member
// picker. A private login or an ambiguous display name must never select someone.
async function resolveHandles(db, body, handles, ids) {
  const names = new Set(handles.map(tag => tag.handle.toLowerCase()));
  const {results} = await db.prepare(`SELECT lower(COALESCE(NULLIF(p.display_name,''),m.author)) AS handle, MIN(m.id) AS id
    FROM forum_members m LEFT JOIN account_preferences p ON p.user_id=m.user_id
    WHERE handle IN (SELECT value FROM json_each(?))
    GROUP BY handle HAVING COUNT(*)=1 AND MAX(m.banned)=0`).bind(JSON.stringify([...names])).all();
  const members = new Map(results.map(row => [row.handle,row.id]));
  let cursor = 0, expanded = '';
  for (const {index,handle} of handles) {
    const id = members.get(handle.toLowerCase());
    if (!id) continue;
    ids.add(id);
    expanded += body.slice(cursor,index) + '@[' + handle + '](member:' + id + ')';
    cursor = index + handle.length + 1;
  }
  expanded += body.slice(cursor);
  if (expanded.length > 10000) throw new IssueError('Your post exceeds 10,000 characters with member tags. Shorten it or remove some tags.');
  return expanded;
}

export async function preparePost(db, body, enforceLimit = true) {
  const {ids, handles, refs} = scanPost(body,enforceLimit);
  if (enforceLimit && refs.length > 10) throw new IssueError('Quote up to 10 posts in one message.');
  if (ids.size) {
    const {results} = await db.prepare('SELECT id FROM forum_members WHERE banned=0 AND id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify([...ids])).all();
    ids.clear();
    for (const {id} of results) ids.add(id);
  }
  // Prior stored posts already contain resolved tags. Never reinterpret old
  // plain text against today's display names when computing an edit's changes.
  if (enforceLimit && handles.length) body = await resolveHandles(db,body,handles,ids);
  const quoted = new Set();
  if (refs.length) {
    const links = refs.slice(0,10);
    const {results} = await db.prepare(`WITH links(topic_id,reply_id) AS (VALUES ${links.map(() => '(?,?)').join(',')})
      SELECT DISTINCT m.id FROM links l
      JOIN forum_topics t ON t.id=l.topic_id AND t.hidden=0
      LEFT JOIN forum_replies r ON r.id=l.reply_id AND r.topic_id=t.id AND r.hidden=0
      JOIN forum_members m ON m.id=COALESCE(r.member_id,t.member_id) AND m.banned=0
      WHERE l.reply_id IS NULL OR r.id IS NOT NULL`).bind(...links.flat()).all();
    for (const {id} of results) { ids.add(id); quoted.add(id); }
  }
  if (enforceLimit && ids.size > 10) throw new IssueError('Notify up to 10 members in one post.');
  const recipients = [...ids];
  return {body, recipients, quoted:[...quoted]};
}
