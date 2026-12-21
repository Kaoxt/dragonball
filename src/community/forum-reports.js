import { IssueError, textField } from './issues.js';

export const reportSchema = [
  `CREATE TABLE IF NOT EXISTS forum_reports (
    id INTEGER PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES forum_members(id),
    topic_id INTEGER NOT NULL REFERENCES forum_topics(id) ON DELETE CASCADE,
    reply_id INTEGER REFERENCES forum_replies(id) ON DELETE CASCADE, message TEXT NOT NULL, created_at TEXT NOT NULL)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS forum_reports_target ON forum_reports(reporter_id,topic_id,COALESCE(reply_id,0))',
  `CREATE TABLE IF NOT EXISTS forum_report_reads (
    report_id INTEGER NOT NULL REFERENCES forum_reports(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL, PRIMARY KEY(report_id,user_id))`,
];

export const canReviewReports = (session, member) =>
  !!session && !member?.banned && (session.role === 'admin' || session.role === 'moderator');

export async function reportPost(db, member, postId, data) {
  if (member.banned) throw new IssueError('Reporting is disabled for this account.', 403);
  if (!['topic','reply'].includes(data.kind)) throw new IssueError('Choose a post to report.');
  const message = textField(data.message ?? '', 'Report message', 0, 1000);
  const target = data.kind === 'topic'
    ? 'SELECT id AS topic_id,NULL AS reply_id FROM forum_topics WHERE id=? AND hidden=0'
    : 'SELECT t.id AS topic_id,r.id AS reply_id FROM forum_replies r JOIN forum_topics t ON t.id=r.topic_id WHERE r.id=? AND r.hidden=0 AND t.hidden=0';
  const result = await db.prepare(`INSERT INTO forum_reports(reporter_id,topic_id,reply_id,message,created_at)
    SELECT ?,topic_id,reply_id,?,? FROM (${target}) WHERE true ON CONFLICT DO NOTHING`)
    .bind(member.id, message, new Date().toISOString(), postId).run();
  if (!result.meta.changes && !await db.prepare(target).bind(postId).first()) throw new IssueError('Post not found.', 404);
}

const unread = 'NOT EXISTS(SELECT 1 FROM forum_report_reads seen WHERE seen.report_id=r.id AND seen.user_id=?)';
export async function unreadReports(db, userId) {
  return (await db.prepare(`SELECT COUNT(*) AS total FROM forum_reports r WHERE ${unread}`).bind(userId).first()).total;
}
export async function reportPage(db, userId, before) {
  const {results} = await db.prepare(`SELECT r.id,r.topic_id,r.reply_id,r.created_at,r.message,t.title,m.author AS reporter,
    ${unread} AS unread FROM forum_reports r JOIN forum_topics t ON t.id=r.topic_id JOIN forum_members m ON m.id=r.reporter_id
    ${before ? 'WHERE r.id<?' : ''} ORDER BY r.id DESC LIMIT 21`).bind(userId, ...(before ? [before] : [])).all();
  return { reports: results.slice(0,20), next: results.length > 20 ? results[19].id : null };
}
export async function readReport(db, userId, reportId) {
  await db.prepare('INSERT OR IGNORE INTO forum_report_reads(report_id,user_id) SELECT id,? FROM forum_reports WHERE id=?')
    .bind(userId, reportId).run();
}
