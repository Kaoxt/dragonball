import { IssueError } from './issues.js';

// Bind the account and optional forum member IDs. Preserve reads recorded by
// existing topic follows and never flag someone's own posts as new to them.
export const topicUnreadSql = `EXISTS (
  SELECT 1 FROM (SELECT ? AS user_id, ? AS member_id) viewer
  LEFT JOIN forum_topic_reads seen ON seen.topic_id=t.id AND seen.user_id=viewer.user_id
  LEFT JOIN forum_follows followed ON followed.topic_id=t.id AND followed.member_id=viewer.member_id
  WHERE t.hidden=0 AND (
    (seen.topic_id IS NULL AND followed.topic_id IS NULL AND t.member_id!=viewer.member_id)
    OR EXISTS (SELECT 1 FROM forum_replies r WHERE r.topic_id=t.id AND r.hidden=0
      AND r.id>MAX(COALESCE(seen.last_read_reply,0),COALESCE(followed.last_read_reply,0))
      AND r.member_id!=viewer.member_id)
  )
)`;

// A row with reply ID zero records a read of the opening post. Reopening
// an earlier page must never move a reader's position backwards.
const advanceRead = `ON CONFLICT(topic_id,user_id) DO UPDATE SET last_read_reply=excluded.last_read_reply
  WHERE forum_topic_reads.last_read_reply<excluded.last_read_reply`;

export async function markTopicRead(db, userId, topicId, through, followerId) {
  const writes = [db.prepare(`INSERT INTO forum_topic_reads(topic_id,user_id,last_read_reply)
    SELECT id,?,? FROM forum_topics WHERE id=? AND hidden=0 ${advanceRead}`).bind(userId,through,topicId)];
  if (followerId && through) {
    writes.push(db.prepare(`UPDATE forum_follows SET last_read_reply=?
      WHERE topic_id=? AND member_id=? AND last_read_reply<?`).bind(through,topicId,followerId,through));
  }
  await db.batch(writes);
}

export async function markForumRead(db, userId, categoryId) {
  if (!await db.prepare('SELECT id FROM forum_categories WHERE id=?').bind(categoryId).first()) {
    throw new IssueError('Forum not found.',404);
  }
  // Snapshot only currently visible topics and replies, including other list
  // pages. New replies and topics subsequently moved into this forum stay new.
  await db.batch([
    db.prepare(`INSERT INTO forum_topic_reads(topic_id,user_id,last_read_reply)
      SELECT t.id,?,COALESCE((SELECT MAX(r.id) FROM forum_replies r WHERE r.topic_id=t.id AND r.hidden=0),0)
      FROM forum_topics t WHERE t.category_id=? AND t.hidden=0 ${advanceRead}`).bind(userId,categoryId),
    db.prepare(`UPDATE forum_follows AS f SET last_read_reply=seen.last_read_reply
      FROM forum_topic_reads seen JOIN forum_topics t ON t.id=seen.topic_id
      JOIN forum_members m ON m.user_id=seen.user_id
      WHERE seen.user_id=? AND t.category_id=? AND t.hidden=0 AND f.topic_id=t.id
        AND f.member_id=m.id AND f.last_read_reply<seen.last_read_reply`).bind(userId,categoryId),
  ]);
}
