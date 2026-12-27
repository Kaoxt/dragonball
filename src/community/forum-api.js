import { discussion } from './deck-discussions.js';
import { isForumStaff, reportPage, reportPost, unreadReports, readReport } from './forum-reports.js';
import { unreadMessages, messageView, sendMessage, markMessagesRead, messageOptions, messageBulk } from './forum-messages.js';
import { recordTopicView } from './topic-views.js';
import { ANNOUNCEMENTS_ID, importLegacyNews } from './forum-news.js';
import { NEWS_CATEGORIES } from '../../public/forum/format.js';
import { preparePost, newTopicNotifications, mentionInsert, syncMentionVisibility, notifications, unreadNotifications } from './forum-mentions.js';
import { limitForumWrites, forumHandle, forumInput, releaseUrl, IssueError, textField, id, page, requireAdmin, memberSelect, memberJoin, counts, selfMember, ensureMember, mayPost, validCategory } from './forum.js';
import { markForumRead, markTopicRead, topicUnreadSql } from './forum-reads.js';
import { previousLogin } from './session.js';
const canEdit=(post,member,admin)=>admin||!!member&&!member.banned&&!post.hidden&&member.id===post.member_id&&Date.now()-Date.parse(post.created_at)<86400000;
function newsCategory(value) {
  if (typeof value !== 'string' || !Object.hasOwn(NEWS_CATEGORIES,value)) throw new IssueError('Choose a valid news category.');
  return value;
}
function categoryForPost(value, categoryId, admin, previous) {
  if (value === undefined) return categoryId === ANNOUNCEMENTS_ID ? previous ?? 'site-updates' : null;
  requireAdmin(admin);
  if (categoryId !== ANNOUNCEMENTS_ID) throw new IssueError('News categories are only available for Announcements.');
  return newsCategory(value);
}
const protectCategory=c=>({...c,read_only:c.id===ANNOUNCEMENTS_ID?1:c.read_only});
const categories = async db => (await db.prepare('SELECT * FROM forum_categories ORDER BY position,id').all()).results.map(protectCategory);
const sections = async db => (await db.prepare('SELECT * FROM forum_sections ORDER BY position,id').all()).results;
const overviewFields = `
 (SELECT COUNT(*) FROM forum_topics t WHERE t.category_id=c.id AND t.hidden=0) AS topic_count,
 (SELECT COUNT(*) FROM forum_replies r JOIN forum_topics t ON t.id=r.topic_id WHERE t.category_id=c.id AND t.hidden=0 AND r.hidden=0) AS reply_count,
 (SELECT t.id FROM forum_topics t WHERE t.category_id=c.id AND t.hidden=0 ORDER BY t.updated_at DESC,t.id DESC LIMIT 1) AS latest_id,
 (SELECT t.title FROM forum_topics t WHERE t.category_id=c.id AND t.hidden=0 ORDER BY t.updated_at DESC,t.id DESC LIMIT 1) AS latest_title,
 (SELECT t.updated_at FROM forum_topics t WHERE t.category_id=c.id AND t.hidden=0 ORDER BY t.updated_at DESC,t.id DESC LIMIT 1) AS latest_at`;
const unreadSql=`(SELECT COUNT(*) FROM forum_replies ur WHERE ur.topic_id=t.id AND ur.hidden=0 AND ur.id>f.last_read_reply AND ur.member_id!=f.member_id)`;
const latestReply = `(SELECT lr.id FROM forum_replies lr WHERE lr.topic_id=t.id AND lr.hidden=0 ORDER BY lr.id DESC LIMIT 1)`;
const latestPostedAt = 'COALESCE(last_reply.created_at,t.created_at)';
const replyCount = '(SELECT COUNT(*) FROM forum_replies r WHERE r.topic_id=t.id AND r.hidden=0)';
const latestFields = `lm.id AS latest_member_id,COALESCE(NULLIF(lp.display_name,''),lm.author) AS latest_author,COALESCE(CASE WHEN la.url!='' THEN la.url WHEN la.id IS NOT NULL THEN '/api/avatars/'||la.id END,lm.avatar_url) AS latest_avatar_url,lm.avatar_color AS latest_avatar_color,${latestPostedAt} AS latest_posted_at,last_reply.id AS latest_reply_id`;
const lastReplyJoin = `LEFT JOIN forum_replies last_reply ON last_reply.id=${latestReply}`;
const latestJoins = `${lastReplyJoin} JOIN forum_members lm ON lm.id=COALESCE(last_reply.member_id,t.member_id) LEFT JOIN account_preferences lp ON lp.user_id=lm.user_id LEFT JOIN account_avatars la ON la.user_id=lm.user_id`;
const memberLikes = counts.slice(counts.indexOf('(SELECT COUNT(*) FROM forum_likes'));
const memberGroup = `CASE (SELECT role FROM auth_accounts WHERE id=m.user_id)
  WHEN 'admin' THEN 'Administrator'
  WHEN 'moderator' THEN 'Moderator'
  ELSE 'Member' END AS member_group`;
const topicFieldsFrom = `t.*,${memberLikes},${latestFields},c.name AS category_name,${memberSelect},((SELECT COUNT(*) FROM forum_topics ft WHERE ft.member_id=m.id AND ft.hidden=0)+(SELECT COUNT(*) FROM forum_replies fr JOIN forum_topics ft ON ft.id=fr.topic_id WHERE fr.member_id=m.id AND fr.hidden=0 AND ft.hidden=0)) AS post_count,${replyCount} AS reply_count FROM forum_topics t JOIN forum_categories c ON c.id=t.category_id ${memberJoin} ${latestJoins}`;
const topicSelect = `SELECT ${topicFieldsFrom}`;
// Use the same read positions as the topic list. Guests get the News
// seven-day window, measured from visible posts rather than moderation updates.
async function categoryOverview(db,session,me,parentId=null){
  const now=Date.now();
  const values=session?[session.id,me?.id||'']:[new Date(now-7*86400000).toISOString(),new Date(now).toISOString()];
  const activity=`EXISTS (SELECT 1 FROM forum_topics t ${session?'':lastReplyJoin}
    WHERE t.category_id=c.id AND t.hidden=0 AND ${session?topicUnreadSql:`${latestPostedAt}>? AND ${latestPostedAt}<=?`})`;
  // Topic lists show only their subforums, but still need every category
  // name for navigation. Skip counts and unrelated activity checks there.
  const fields=parentId?`CASE WHEN c.parent_id=? THEN ${activity} ELSE 0 END`:`${overviewFields}, ${activity}`;
  if(parentId)values.unshift(parentId);
  const rows=await db.prepare(`SELECT c.*, ${fields} AS has_new FROM forum_categories c ORDER BY c.position,c.id`).bind(...values).all();
  return rows.results.map(protectCategory);
}
const topicPages=async(db,from,values,current)=>{
  const {total}=await db.prepare(`SELECT COUNT(*) AS total ${from}`).bind(...values).first();
  const totalPages=Math.max(1,Math.ceil(total/25)),selected=Math.min(current,totalPages);
  return {total,totalPages,page:selected,pageSize:25,hasMore:selected<totalPages};
};
// Only these expressions and literal directions can enter ORDER BY. The
// latest visible post can differ from updated_at after moderating a reply.
const topicSorts={
  updated:latestPostedAt,title:'t.title COLLATE NOCASE',start:'t.created_at',
  views:'t.view_count',replies:replyCount,
  helpful:"(SELECT COUNT(*) FROM forum_likes l WHERE l.kind='topic' AND l.post_id=t.id)"
};
function lastReplyCutoff(q,lastLogin){
  const range=q.get('lastReply')||'any';
  if(range==='any')return null;
  if(range==='login'){
    if(!lastLogin)throw new IssueError('A previous sign-in is required for this filter.',401);
    return lastLogin;
  }
  if(range==='today'){
    const offset=Number(q.get('offset'))*60000;
    if(!Number.isInteger(offset)||Math.abs(offset)>14*3600000)throw new IssueError('Invalid time zone.');
    const day=new Date(Date.now()-offset);
    return new Date(day.setUTCHours(0,0,0,0)+offset).toISOString();
  }
  if(!['5','7','10','15','20','25','30','60','90'].includes(range))throw new IssueError('Invalid last reply range.');
  return new Date(Date.now()-Number(range)*86400000).toISOString();
}
function listQuery(q,session,me,admin,lastLogin){
  const sort=q.get('sort')||'updated',direction=q.get('direction')||(sort==='title'?'asc':'desc');
  if(!Object.hasOwn(topicSorts,sort)||!['asc','desc'].includes(direction))throw new IssueError('Invalid topic sort.');
  const order=direction==='asc'?'ASC':'DESC';
  const filters=[],values=[],member=me?.id||'';
  if(q.get('moderation')==='1')requireAdmin(admin);
  else filters.push('t.hidden=0');
  if(q.get('category')){filters.push('t.category_id=?');values.push(id(q.get('category')));}
  const search=(q.get('q')||'').trim().slice(0,100);
  if(search){filters.push('instr(lower(t.title),lower(?))>0');values.push(search);}
  const filter=q.get('filter')||'all';
  if(!session&&['mine','participated','followed','unread'].includes(filter))throw new IssueError('Sign in to use this filter.',401);
  switch(filter){
    case 'all':break;
    case 'mine':filters.push('t.member_id=?');values.push(member);break;
    case 'participated':
      filters.push('(t.member_id=? OR EXISTS (SELECT 1 FROM forum_replies r WHERE r.topic_id=t.id AND r.hidden=0 AND r.member_id=?))');
      values.push(member,member);break;
    case 'followed':
      filters.push(`(EXISTS (SELECT 1 FROM forum_follows f WHERE f.topic_id=t.id AND f.member_id=?)
        OR EXISTS (SELECT 1 FROM forum_category_follows f WHERE f.category_id=t.category_id AND f.member_id=?))`);
      values.push(member,member);break;
    case 'unanswered':
      filters.push('NOT EXISTS (SELECT 1 FROM forum_replies r WHERE r.topic_id=t.id AND r.hidden=0)');break;
    case 'unread':filters.push(topicUnreadSql);values.push(session.id,member);break;
    default:throw new IssueError('Invalid topic filter.');
  }
  const since=lastReplyCutoff(q,lastLogin);
  if(since){filters.push(latestPostedAt+'>=?');values.push(since);}
  const where=filters.length?'WHERE '+filters.join(' AND '):'';
  return {
    where,values,countJoin:since?lastReplyJoin:'',pageJoin:since||sort==='updated'?lastReplyJoin:'',
    sortKey:topicSorts[sort],orderBy:`t.pinned DESC,sort_key ${order},t.id ${order}`
  };
}
export const onRequestGet = context => forumHandle(context,false,async({db,session,admin,reply})=>{
  const q=new URL(context.request.url).searchParams,view=q.get('view')||'list',current=page(q.get('page')),offset=(current-1)*20;
  // Only the public news surfaces need to run the idempotent historical import.
  const isNews=['news','latestNews','newsTopic','newsLegacy'].includes(view);
  const legacyId=isNews?await importLegacyNews(db):null;
  const me=await selfMember(db,session);
  if(view==='messages'){if(!session)throw new IssueError('Sign in to view messages.',401);return reply(await messageView(db,me,q));}
  const staff=isForumStaff(session,me);
  if(view==='reports'){
    if(!staff)throw new IssueError('Staff access required.',403);
    return reply(await reportPage(db,session.id,q.has('before')?id(q.get('before')):null));
  }
  if(view==='alerts'){if(!session)throw new IssueError('Sign in to view alerts.',401);return reply({messages:await unreadMessages(db,me),notifications:(await unreadNotifications(db,me))+(staff?await unreadReports(db,session.id):0)});}
  if(view==='mentionMembers'){
    if(!session)throw new IssueError('Sign in to mention a member.',401);
    const query=(q.get('q')||'').trim().slice(0,80);
    const members=(await db.prepare(`SELECT * FROM (
      SELECT ${memberSelect} FROM forum_members m LEFT JOIN account_preferences p ON p.user_id=m.user_id
      LEFT JOIN account_avatars a ON a.user_id=m.user_id WHERE m.banned=0
    ) WHERE instr(lower(author),lower(?))>0
    ORDER BY author=? COLLATE NOCASE DESC, instr(lower(author),lower(?))=1 DESC, lower(author),member_id LIMIT 8`)
      .bind(query,query,query).all()).results;
    return reply({members});
  }
  if(view==='notifications'){
    if(!session)throw new IssueError('Sign in to view your notifications.',401);
    if(q.get('summary')==='1')return reply({unreadCount:(await unreadNotifications(db,me))+(staff?await unreadReports(db,session.id):0)});
    const inbox=await notifications(db,me,q.has('cursor')?id(q.get('cursor')):null);
    if(staff){
      inbox.unreadReports=await unreadReports(db,session.id);
      inbox.unreadCount+=inbox.unreadReports;
    }
    return reply(inbox);
  }
  const common={authenticated:!!session,isAdmin:admin,myMemberId:me?.id||null,canPost:!!session&&(!me?.banned||admin),announcementsCategoryId:ANNOUNCEMENTS_ID,postingOpen:!!(await db.prepare('SELECT posting_open FROM forum_settings WHERE id=1').first()).posting_open,sections:await sections(db)};
  if(view==='news'||view==='latestNews'){
    const newsPageSize=5,limit=view==='latestNews'?1:newsPageSize+1;
    const filter=view==='news'&&q.has('newsCategory') ? [newsCategory(q.get('newsCategory'))] : [];
    const articles=(await db.prepare(`${topicSelect} WHERE t.category_id=? AND t.hidden=0
      ${filter.length?'AND t.news_category=?':''} ORDER BY t.created_at DESC,t.id DESC LIMIT ? OFFSET ?`)
      .bind(ANNOUNCEMENTS_ID,...filter,limit,view==='latestNews'?0:(current-1)*newsPageSize).all()).results;
    if(view==='latestNews')return reply({article:articles[0]?{id:articles[0].id,title:articles[0].title,created_at:articles[0].created_at}:null});
    return reply({...common,categories:await categories(db),articles:articles.slice(0,newsPageSize),hasMore:articles.length>newsPageSize,page:current});
  }
  if(view==='section'){
    const section=common.sections.find(s=>s.id===id(q.get('id')));
    if(!section)throw new IssueError('Section not found.',404);
    return reply({...common,section,categories:(await categoryOverview(db,session,me)).filter(c=>c.section_id===section.id)});
  }
  if(view==='categories'){
    const stats=await db.prepare(`SELECT (SELECT COUNT(*) FROM forum_members) AS members,(SELECT COUNT(*) FROM forum_topics WHERE hidden=0) AS topics,((SELECT COUNT(*) FROM forum_topics WHERE hidden=0)+(SELECT COUNT(*) FROM forum_replies r JOIN forum_topics t ON t.id=r.topic_id WHERE r.hidden=0 AND t.hidden=0)) AS posts`).first();
    const newestMember=await db.prepare(`SELECT ${memberSelect},m.created_at FROM forum_members m LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id WHERE m.banned=0 ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1`).first();
    return reply({...common,categories:await categoryOverview(db,session,me),stats,newestMember});
  }
  if(view==='self'){const stats=me?await db.prepare(`SELECT ${counts} FROM forum_members m WHERE m.id=?`).bind(me.id).first():{topic_count:0,reply_count:0,likes_received:0};const follows=me?await db.prepare(`SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN ${unreadSql}>0 THEN 1 ELSE 0 END),0) AS unread FROM forum_topics t LEFT JOIN forum_follows f ON f.topic_id=t.id AND f.member_id=? LEFT JOIN forum_category_follows cf ON cf.category_id=t.category_id AND cf.member_id=? WHERE (f.member_id IS NOT NULL OR cf.member_id IS NOT NULL) AND t.hidden=0`).bind(me.id,me.id).first():{total:0,unread:0};return reply({...common,about:me?.about||'',stats,follows});}
  if(view==='member'){
    const member=await db.prepare(`SELECT ${memberSelect},m.about,m.created_at,${counts},${memberGroup}
     FROM forum_members m LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id WHERE m.id=?`).bind(q.get('id')||'').first();
    if(!member)throw new IssueError('Member not found.',404);
    const pagination=await topicPages(db,'FROM forum_topics t WHERE t.member_id=? AND t.hidden=0',[member.member_id],current);
    const rows=(await db.prepare(`${topicSelect} WHERE t.member_id=? AND t.hidden=0 ORDER BY t.id DESC LIMIT 25 OFFSET ?`).bind(member.member_id,(pagination.page-1)*25).all()).results;
    return reply({...common,member,topics:rows,...pagination});
  }
  if(view==='topic'||view==='newsTopic'||view==='newsLegacy'){
    const topic=await db.prepare(`SELECT ${memberGroup},${topicFieldsFrom} WHERE t.id=? ${admin?'':'AND t.hidden=0'} ${isNews?'AND t.category_id='+ANNOUNCEMENTS_ID:''}`).bind(view==='newsLegacy'?legacyId:id(q.get('id'))).first();
    if(!topic)throw new IssueError('Discussion not found.',404);
    const generated=!!db.prepare('SELECT 1 FROM deck_discussions WHERE topic_id=?').bind(topic.id).first();
    if(generated&&!q.has('after'))topic.deck=discussion(db,{topic:topic.id});
    if(!topic.hidden&&!q.has('after'))topic.view_count=recordTopicView(db,context.request,session,topic.id);
    const after=q.get('reply')?id(q.get('reply'))-1:Math.max(0,Number(q.get('after'))||0);
    const rows=(await db.prepare(`SELECT t.id,t.body,t.created_at,t.edited_at,t.edit_hidden,t.hidden,${memberSelect},${memberGroup},${memberLikes},((SELECT COUNT(*) FROM forum_topics ft WHERE ft.member_id=m.id AND ft.hidden=0)+(SELECT COUNT(*) FROM forum_replies fr JOIN forum_topics ft ON ft.id=fr.topic_id WHERE fr.member_id=m.id AND fr.hidden=0 AND ft.hidden=0)) AS post_count FROM forum_replies t ${memberJoin} WHERE t.topic_id=? AND t.id>? ${admin?'':'AND t.hidden=0'} ORDER BY t.id LIMIT 21`).bind(topic.id,after).all()).results;
    const visible=rows.slice(0,20);
    const follow=await db.prepare('SELECT COUNT(*) AS follower_count,COALESCE(MAX(CASE WHEN member_id=? THEN 1 ELSE 0 END),0) AS following FROM forum_follows WHERE topic_id=?').bind(me?.id||'',topic.id).first();
    if(session&&!topic.hidden&&(!q.has('after')||visible.length)){
      const through=visible.filter(r=>!r.hidden).at(-1)?.id||0;
      await markTopicRead(db,session.id,topic.id,through,follow.following?me?.id:null);
    }

    const likes=(await db.prepare(`SELECT kind,post_id,COUNT(*) AS n,MAX(CASE WHEN member_id=? THEN 1 ELSE 0 END) AS liked FROM forum_likes WHERE (kind='topic' AND post_id=?) OR (kind='reply' AND post_id IN (${visible.length?visible.map(()=>'?').join(','):'NULL'})) GROUP BY kind,post_id`).bind(me?.id||'',topic.id,...visible.map(r=>r.id)).all()).results;
    const reaction=(p,kind)=>{const l=likes.find(l=>l.kind===kind&&l.post_id===p.id);return {...p,like_count:l?.n||0,liked:!!l?.liked};};
    const replyAuthor=session ? {
      author:session.display_name||me?.author||session.username,
      avatar_url:session.avatar_url||me?.avatar_url||''
    } : null;
    return reply({...common,isStaff:staff,replyAuthor,topic:{...reaction(topic,'topic'),...follow,can_edit:!generated&&canEdit(topic,me,admin)},replies:visible.map(r=>({...reaction(r,'reply'),can_edit:!topic.hidden&&canEdit(r,me,admin)||admin})),hasMore:rows.length>20,categories:await categories(db)});
  }
  if(view==='admin'){
    requireAdmin(admin);
    const members=(await db.prepare(`SELECT ${memberSelect},m.about,m.banned,m.created_at,${counts} FROM forum_members m LEFT JOIN account_preferences p ON p.user_id=m.user_id LEFT JOIN account_avatars a ON a.user_id=m.user_id WHERE instr(lower(COALESCE(NULLIF(p.display_name,''),m.author)),lower(?))>0 ORDER BY m.created_at DESC LIMIT 21 OFFSET ?`).bind((q.get('q')||'').slice(0,80),offset).all()).results;
    const stats=await db.prepare(`SELECT (SELECT COUNT(*) FROM forum_topics WHERE hidden=0) AS topics,(SELECT COUNT(*) FROM forum_replies r JOIN forum_topics t ON t.id=r.topic_id WHERE r.hidden=0 AND t.hidden=0) AS replies,(SELECT COUNT(*) FROM forum_members) AS members`).first();
    return reply({...common,stats,categories:await categories(db),members:members.slice(0,20),hasMore:members.length>20,page:current});
  }
  if(view==='followed'){
    if(!session)throw new IssueError('Sign in to view followed topics.',401);
    const joins='LEFT JOIN forum_follows f ON f.topic_id=t.id AND f.member_id=? LEFT JOIN forum_category_follows cf ON cf.category_id=t.category_id AND cf.member_id=?';
    const where='WHERE (f.member_id IS NOT NULL OR cf.member_id IS NOT NULL) AND t.hidden=0';
    const values=[me?.id||'',me?.id||''];
    const pagination=await topicPages(db,`FROM forum_topics t ${joins} ${where}`,values,current);
    const rows=(await db.prepare(`${topicSelect} ${joins} ${where} ORDER BY t.updated_at DESC,t.id DESC LIMIT 25 OFFSET ?`).bind(...values,(pagination.page-1)*25).all()).results;
    const unread=rows.length?(await db.prepare(`SELECT t.id,${unreadSql} AS unread_count,(SELECT MIN(ur.id) FROM forum_replies ur WHERE ur.topic_id=t.id AND ur.hidden=0 AND ur.id>f.last_read_reply AND ur.member_id!=f.member_id) AS first_unread FROM forum_follows f JOIN forum_topics t ON t.id=f.topic_id WHERE f.member_id=? AND t.id IN (${rows.map(()=>'?').join(',')})`).bind(me?.id||'',...rows.map(t=>t.id)).all()).results:[];
    return reply({...common,followingView:true,categories:await categories(db),topics:rows.map(({body,...t})=>({...t,...unread.find(r=>r.id===t.id)})),...pagination});
  }
  if(view!=='list')throw new IssueError('Not found.',404);
  const lastLogin=await previousLogin(db,session);
  const {where,values,countJoin,pageJoin,sortKey,orderBy}=listQuery(q,session,me,admin,lastLogin);
  const pagination=await topicPages(db,`FROM forum_topics t ${countJoin} ${where}`,values,current);
  const viewer=session?[session.id,me?.id||'']:[];
  // Rank lightweight IDs first so deep pages only load author statistics
  // and read positions for the selected topics.
  const rows=(await db.prepare(`WITH topic_page AS (
    SELECT t.id,${sortKey} AS sort_key FROM forum_topics t ${pageJoin}
    ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?
  )
  SELECT ${session?topicUnreadSql:'0'} AS unread,${topicFieldsFrom}
  JOIN topic_page ON topic_page.id=t.id ORDER BY ${orderBy}`)
    .bind(...values,pagination.pageSize,(pagination.page-1)*pagination.pageSize,...viewer).all()).results;
  const categoryId=q.get('category')?id(q.get('category')):null;
  const categoryFollow=categoryId?await db.prepare('SELECT COUNT(*) AS follower_count,COALESCE(MAX(CASE WHEN member_id=? THEN 1 ELSE 0 END),0) AS following FROM forum_category_follows WHERE category_id=?').bind(me?.id||'',categoryId).first():null;
  const forums=categoryId?await categoryOverview(db,session,me,categoryId):await categories(db);
  // Bodies are not needed on list pages.
  return reply({...common,categoryFollow,lastLogin,categories:forums,topics:rows.map(({body,...t})=>t),...pagination});
});
export const onRequestPost = context => forumHandle(context,true,async({db,session,admin,reply})=>{
  const data=await forumInput(context.request);
  if(data.action==='news'){requireAdmin(admin);data.categoryId=ANNOUNCEMENTS_ID;}
  const action=data.action==='news'?'topic':data.action;
  if(!admin){
    await limitForumWrites(db,session.id,'writes',120,60);
    if(action==='topicEdit'||action==='replyEdit')await limitForumWrites(db,session.id,'edits',20,600);
  }
  if(action==='report'){
    const member=await ensureMember(db,session,context.env);
    await limitForumWrites(db,session.id,'reports',20,3600);
    await reportPost(db,member,id(data.id),data);
    return reply({ok:true});
  }
  if(action==='reportRead'){
    if(!isForumStaff(session,await selfMember(db,session)))throw new IssueError('Staff access required.',403);
    await readReport(db,session.id,id(data.id));
    return reply({ok:true});
  }
  if(action==='messageSend'||action==='messagesRead'||action==='messageOptions'||action==='messageBulk'){
    const member=await ensureMember(db,session,context.env,data.profileId);
    if(member.banned)throw new IssueError('Messaging is disabled for this account.',403);
    if((action==='messageBulk'||data.expectedMemberId!==undefined)&&data.expectedMemberId!==member.id)throw new IssueError('Account changed. Reload your messages.',409);
    if(action==='messageSend'){await limitForumWrites(db,session.id,'messages',20,60);return reply(await sendMessage(db,member,data),201);}
    if(action==='messageBulk')messageBulk(db,member,data);
    else if(action==='messageOptions')await messageOptions(db,member,data);
    else await markMessagesRead(db,member,String(data.member||''),id(data.through));
    return reply({ok:true});
  }
  if(action==='notificationsRead'){
    const all=data.all===true;
    if(!all&&(!Array.isArray(data.ids)||!data.ids.length||data.ids.length>100))throw new IssueError('Choose up to 100 notifications to mark as read.');
    const ids=all?[]:[...new Set(data.ids.map(value=>id(value)))];
    const member=await selfMember(db,session);
    const writes=[];
    if(member){
      const now=new Date().toISOString(),chunks=all?[[]]:[ids.slice(0,90),ids.slice(90)].filter(chunk=>chunk.length);
      // D1 permits 100 bound parameters per statement, including timestamp/owner.
      for(const chunk of chunks)writes.push(db.prepare(`UPDATE forum_notifications SET read_at=? WHERE recipient_id=? AND read_at IS NULL ${all?'':`AND id IN (${chunk.map(()=>'?').join(',')})`}`).bind(now,member.id,...chunk));
    }
    if(all&&isForumStaff(session,member)){
      writes.push(db.prepare('INSERT OR IGNORE INTO forum_report_reads(report_id,user_id) SELECT id,? FROM forum_reports').bind(session.id));
    }
    if(writes.length)await db.batch(writes);
    return reply({unreadCount:(await unreadNotifications(db,member))+(isForumStaff(session,member)?await unreadReports(db,session.id):0)});
  }

  if(action==='markForumRead'){
    await markForumRead(db,session.id,id(data.id));
    return reply({ok:true});
  }
  if(action==='categoryFollow'){
    if(typeof data.following!=='boolean')throw new IssueError('Invalid follow setting.');
    const categoryId=id(data.id),target=await db.prepare('SELECT id FROM forum_categories WHERE id=?').bind(categoryId).first();
    if(!target)throw new IssueError('Forum not found.',404);
    const member=await ensureMember(db,session,context.env,data.profileId);
    if(member.banned&&!admin)throw new IssueError('Posting is disabled for this account.',403);
    if(data.following)await db.prepare('INSERT OR IGNORE INTO forum_category_follows(category_id,member_id) VALUES(?,?)').bind(categoryId,member.id).run();
    else await db.prepare('DELETE FROM forum_category_follows WHERE category_id=? AND member_id=?').bind(categoryId,member.id).run();
    const count=await db.prepare('SELECT COUNT(*) AS n FROM forum_category_follows WHERE category_id=?').bind(categoryId).first();
    return reply({following:data.following,follower_count:count.n});
  }
  if(action==='follow'){
    if(typeof data.following!=='boolean')throw new IssueError('Invalid follow setting.');
    const topicId=id(data.id),target=await db.prepare('SELECT hidden FROM forum_topics WHERE id=?').bind(topicId).first();
    if(!target||target.hidden)throw new IssueError('Discussion not found.',404);
    const member=await ensureMember(db,session,context.env,data.profileId);
    if(member.banned&&!admin)throw new IssueError('Posting is disabled for this account.',403);
    if(data.following)await db.prepare('INSERT OR IGNORE INTO forum_follows(topic_id,member_id,last_read_reply) SELECT ?,?,COALESCE(MAX(id),0) FROM forum_replies WHERE topic_id=?').bind(topicId,member.id,topicId).run();
    else await db.prepare('DELETE FROM forum_follows WHERE topic_id=? AND member_id=?').bind(topicId,member.id).run();
    const count=await db.prepare('SELECT COUNT(*) AS n FROM forum_follows WHERE topic_id=?').bind(topicId).first();
    return reply({following:data.following,follower_count:count.n});
  }
  if(action==='like'){
    if(!['topic','reply'].includes(data.kind)||typeof data.liked!=='boolean')throw new IssueError('Invalid like.');
    const postId=id(data.id),target=await db.prepare(data.kind==='topic'?'SELECT member_id,hidden FROM forum_topics WHERE id=?':'SELECT r.member_id,MAX(r.hidden,t.hidden) AS hidden FROM forum_replies r JOIN forum_topics t ON t.id=r.topic_id WHERE r.id=?').bind(postId).first();
    if(!target||target.hidden)throw new IssueError('Post not found.',404);
    const member=await ensureMember(db,session,context.env,data.profileId);
    if(member.banned&&!admin)throw new IssueError('Posting is disabled for this account.',403);
    if(target.member_id===member.id)throw new IssueError('You cannot like your own post.',403);
    if(data.liked)await db.prepare('INSERT OR IGNORE INTO forum_likes(kind,post_id,member_id) VALUES(?,?,?)').bind(data.kind,postId,member.id).run();
    else await db.prepare('DELETE FROM forum_likes WHERE kind=? AND post_id=? AND member_id=?').bind(data.kind,postId,member.id).run();
    const count=await db.prepare('SELECT COUNT(*) AS n FROM forum_likes WHERE kind=? AND post_id=?').bind(data.kind,postId).first();
    const stats=await db.prepare(`SELECT ${memberLikes} FROM forum_members m WHERE m.id=?`).bind(target.member_id).first();
    return reply({liked:data.liked,like_count:count.n,likes_received:stats.likes_received});
  }
  if(action==='topicEdit'||action==='replyEdit'){
    const targetId=id(data.id),isTopic=action==='topicEdit';
    const target=await db.prepare(isTopic?'SELECT * FROM forum_topics WHERE id=?':'SELECT * FROM forum_replies WHERE id=?').bind(targetId).first();
    if(!target)throw new IssueError(isTopic?'Discussion not found.':'Reply not found.',404);
    const member=await selfMember(db,session);
    if(data.hideEdit!==undefined&&typeof data.hideEdit!=='boolean')throw new IssueError('Invalid edit note setting.');
    if(data.hideEdit&&!isForumStaff(session,member))throw new IssueError('Staff access required.',403);
    if(isTopic&&db.prepare('SELECT 1 FROM deck_discussions WHERE topic_id=?').bind(targetId).first())throw new IssueError('Edit this deck in the deck builder.',403);
    if(!canEdit(target,member,admin))throw new IssueError('You can edit your own visible posts within 24 hours.',403);
    if(!isTopic&&!admin){const parent=await db.prepare('SELECT hidden FROM forum_topics WHERE id=?').bind(target.topic_id).first();if(!parent||parent.hidden)throw new IssueError('Discussion not found.',404);}
    const {body,recipients,quoted}=await preparePost(db,textField(data.body,'Message',2,10000));
    const previous=new Set((await preparePost(db,target.body,false)).recipients);
    const added=recipients.filter(recipient=>!previous.has(recipient));
    const editedAt=new Date().toISOString();
    const editHidden=data.hideEdit===true||(isTopic&&target.category_id===ANNOUNCEMENTS_ID);
    const statements=[];
    // Keep the original publication/activity dates: edits never reorder News.
    if(isTopic){
      const title=textField(data.title,'Title',5,160);
      const url=data.releaseUrl===undefined?target.github_release_url:releaseUrl(data.releaseUrl);
      if(data.releaseUrl!==undefined&&!admin)requireAdmin(admin);
      if(url&&target.category_id!==ANNOUNCEMENTS_ID)throw new IssueError('GitHub release links are only available for Announcements.');
      const label=categoryForPost(data.newsCategory,target.category_id,admin,target.news_category);
      statements.push(db.prepare('UPDATE forum_topics SET title=?,body=?,github_release_url=?,news_category=?,edited_at=?,edit_hidden=? WHERE id=?').bind(title,body,url,label,editedAt,+editHidden,targetId));
    }
    else statements.push(db.prepare('UPDATE forum_replies SET body=?,edited_at=?,edit_hidden=? WHERE id=?').bind(body,editedAt,+editHidden,targetId));
    const kind=isTopic?'topic':'reply';
    statements.push(syncMentionVisibility(db,kind,targetId,recipients,quoted));
    if(added.length){
      const actor=member||await ensureMember(db,session,context.env,data.profileId);
      statements.push(mentionInsert(db,{kind,postId:targetId,actorId:actor.id,recipients:added,quoted,createdAt:new Date().toISOString()}));
    }
    await db.batch(statements);
    return reply({ok:true,body,edited_at:editedAt,edit_hidden:+editHidden});
  }
  if(action==='topicDelete'||action==='replyDelete'){
    requireAdmin(admin);
    const targetId=id(data.id),isTopic=action==='topicDelete';
    const target=await db.prepare(isTopic?'SELECT * FROM forum_topics WHERE id=?':'SELECT * FROM forum_replies WHERE id=?').bind(targetId).first();
    if(!target)throw new IssueError(isTopic?'Discussion not found.':'Reply not found.',404);
    if(isTopic){
      await db.batch([db.prepare('DELETE FROM forum_notifications WHERE topic_id=?').bind(targetId),db.prepare("DELETE FROM forum_follows WHERE topic_id=?").bind(targetId),db.prepare("DELETE FROM forum_likes WHERE (kind='topic' AND post_id=?) OR (kind='reply' AND post_id IN (SELECT id FROM forum_replies WHERE topic_id=?))").bind(targetId,targetId),db.prepare('DELETE FROM forum_replies WHERE topic_id=?').bind(targetId),db.prepare('DELETE FROM forum_topics WHERE id=?').bind(targetId)]);
    }else{
      await db.batch([db.prepare("DELETE FROM forum_notifications WHERE kind='reply' AND post_id=?").bind(targetId),db.prepare("DELETE FROM forum_likes WHERE kind='reply' AND post_id=?").bind(targetId),db.prepare('DELETE FROM forum_replies WHERE id=?').bind(targetId),db.prepare('UPDATE forum_topics SET updated_at=MAX(created_at,COALESCE((SELECT MAX(created_at) FROM forum_replies WHERE topic_id=? AND hidden=0),created_at)) WHERE id=?').bind(target.topic_id,target.topic_id)]);
    }
    return reply({ok:true});
  }
  if(['section','category','topicModerate','replyModerate','memberModerate','settings'].includes(action)){
    requireAdmin(admin);
    if(action==='settings'){
      if(typeof data.postingOpen!=='boolean')throw new IssueError('Choose a valid posting setting.');
      await db.prepare('UPDATE forum_settings SET posting_open=? WHERE id=1').bind(+data.postingOpen).run();
    } else if(action==='section'){
      const name=textField(data.name,'Section name',1,60),description=textField(data.description??'','Description',0,240);
      if(!Number.isInteger(data.position)||Math.abs(data.position)>9999)throw new IssueError('Invalid section order.');
      const existing=data.id?id(data.id):null;
      if(existing&&!await db.prepare('SELECT id FROM forum_sections WHERE id=?').bind(existing).first())throw new IssueError('Section not found.',404);
      if(await db.prepare('SELECT id FROM forum_sections WHERE name=? AND id!=?').bind(name,existing||0).first())throw new IssueError('A section with this name already exists.');
      if(existing)await db.prepare('UPDATE forum_sections SET name=?,description=?,position=? WHERE id=?').bind(name,description,data.position,existing).run();
      else{
        const result=await db.prepare('INSERT INTO forum_sections(name,description,position) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM forum_sections)<100').bind(name,description,data.position).run();
        if(!result.meta.changes)throw new IssueError('You can create up to 100 sections.');
      }
    } else if(action==='category'){
      const name=textField(data.name,'Category name',1,60),description=textField(data.description??'','Description',0,240);
      if(!Number.isInteger(data.position)||Math.abs(data.position)>9999||typeof data.archived!=='boolean'||typeof data.readOnly!=='boolean')throw new IssueError('Invalid category settings.');
      const existing=data.id?id(data.id):null;
      const previous=existing?await db.prepare('SELECT id,section_id,parent_id FROM forum_categories WHERE id=?').bind(existing).first():null;
      if(existing&&!previous)throw new IssueError('Forum not found.',404);
      const sectionId=data.sectionId===undefined?(previous?.section_id||1):id(data.sectionId);
      if(previous?.parent_id && sectionId!==previous.section_id)throw new IssueError('A subforum belongs to the section of its parent forum.');
      if(!await db.prepare('SELECT id FROM forum_sections WHERE id=?').bind(sectionId).first())throw new IssueError('Choose an existing section.');
      if(await db.prepare('SELECT id FROM forum_categories WHERE name=? AND id!=?').bind(name,existing||0).first())throw new IssueError('A category with this name already exists.');
      if(existing)await db.batch([
        db.prepare('UPDATE forum_categories SET name=?,description=?,position=?,archived=?,read_only=?,section_id=? WHERE id=?').bind(name,description,data.position,+data.archived,existing===ANNOUNCEMENTS_ID?1:+data.readOnly,sectionId,existing),
        db.prepare('UPDATE forum_categories SET section_id=? WHERE parent_id=?').bind(sectionId,existing),
      ]);
      else {
        const result=await db.prepare('INSERT INTO forum_categories(name,description,position,archived,read_only,section_id) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM forum_categories)<100').bind(name,description,data.position,+data.archived,+data.readOnly,sectionId).run();
        if(!result.meta.changes)throw new IssueError('You can create up to 100 categories.');
      }
    } else if(action==='topicModerate'){
      for(const key of ['pinned','locked','hidden'])if(typeof data[key]!=='boolean')throw new IssueError('Invalid topic settings.');
      const category=id(data.categoryId);if(!await db.prepare('SELECT id FROM forum_categories WHERE id=?').bind(category).first())throw new IssueError('Category not found.');
      const linked=db.prepare('SELECT listed FROM deck_discussions WHERE topic_id=?').bind(id(data.id)).first();
      if(linked&&(!linked.listed||category!==2))throw new IssueError('Only published deck discussions can be moderated, in the Decks forum.');
      const r=await db.prepare(`UPDATE forum_topics SET pinned=?,locked=?,hidden=?,category_id=?,
        github_release_url=CASE WHEN ?=4 THEN github_release_url ELSE '' END,
        news_category=CASE WHEN ?=4 THEN COALESCE(news_category,'site-updates') END WHERE id=?`)
        .bind(+data.pinned,+data.locked,+data.hidden,category,category,category,id(data.id)).run();
      if(!r.meta.changes)throw new IssueError('Discussion not found.',404);
    } else if(action==='replyModerate'){
      if(typeof data.hidden!=='boolean')throw new IssueError('Invalid visibility.');
      const r=await db.prepare('UPDATE forum_replies SET hidden=? WHERE id=?').bind(+data.hidden,id(data.id)).run();if(!r.meta.changes)throw new IssueError('Reply not found.',404);
    } else {
      if(typeof data.banned!=='boolean'||typeof data.clearAbout!=='boolean')throw new IssueError('Invalid member settings.');
      const target=await db.prepare('SELECT user_id FROM forum_members WHERE id=?').bind(String(data.id||'')).first();
      if(!target)throw new IssueError('Member not found.',404);
      if(target.user_id===session.id&&data.banned)throw new IssueError('You cannot restrict your own account.');
      await db.prepare("UPDATE forum_members SET banned=?,about=CASE WHEN ?=1 THEN '' ELSE about END WHERE id=?").bind(+data.banned,+data.clearAbout,data.id).run();
    }
    return reply({ok:true});
  }
  if(!['profile','topic','reply'].includes(action))throw new IssueError('Unknown action.');
  // Validate before creating a member or looking up profile data.
  const {body,recipients,quoted}=action==='profile'?{body:textField(data.about??'','About me',0,1000)}:
    await preparePost(db,textField(data.body,'Message',2,10000));
  const title=action==='topic'?textField(data.title,'Title',5,160):'';
  const githubUrl=action==='topic'?releaseUrl(data.releaseUrl):'';
  if(githubUrl&&!admin)requireAdmin(admin);
  const member=await ensureMember(db,session,context.env,data.profileId);
  if(member.banned&&!admin)throw new IssueError('Posting is disabled for this account.',403);
  if(action==='profile'){
    await db.prepare('UPDATE forum_members SET about=? WHERE id=?').bind(body,member.id).run();return reply({memberId:member.id});
  }
  await mayPost(db,member,admin);
  const now=new Date().toISOString(),since=new Date(Date.now()-86400000).toISOString();
  if(action==='topic'){
    const category=await validCategory(db,data.categoryId,admin);
    if(githubUrl&&category!==ANNOUNCEMENTS_ID)throw new IssueError('GitHub release links are only available for Announcements.');
    const label=categoryForPost(data.newsCategory,category,admin);
    const insert=db.prepare(`INSERT INTO forum_topics(member_id,category_id,title,body,created_at,updated_at,github_release_url,news_category) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM forum_topics WHERE member_id=? AND created_at>?)<10 AND EXISTS(SELECT 1 FROM forum_members WHERE id=? AND (banned=0 OR ?=1)) AND EXISTS(SELECT 1 FROM forum_settings WHERE posting_open=1 OR ?=1) AND EXISTS(SELECT 1 FROM forum_categories WHERE id=? AND archived=0 AND ((read_only=0 AND id!=4) OR ?=1))`).bind(member.id,category,title,body,now,now,githubUrl,label,member.id,since,member.id,+admin,+admin,category,+admin);
    const [result]=await db.batch([insert,newTopicNotifications(db,recipients,quoted)]);
    if(!result.meta.changes)throw new IssueError('Unable to post: the forum settings changed or you reached the limit of 10 topics per day.',429);
    return reply({id:result.meta.last_row_id},201);
  }
  const topicId=id(data.id),topic=await db.prepare('SELECT * FROM forum_topics WHERE id=?').bind(topicId).first();
  if(!topic||topic.hidden)throw new IssueError('Discussion not found.',404);
  if(topic.locked&&!admin)throw new IssueError('This discussion is locked.',409);
  const insert=db.prepare(`INSERT INTO forum_replies(topic_id,member_id,body,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM forum_replies WHERE member_id=? AND created_at>?)<50 AND EXISTS(SELECT 1 FROM forum_topics WHERE id=? AND hidden=0 AND (locked=0 OR ?=1)) AND EXISTS(SELECT 1 FROM forum_members WHERE id=? AND (banned=0 OR ?=1)) AND EXISTS(SELECT 1 FROM forum_settings WHERE posting_open=1 OR ?=1)`).bind(topicId,member.id,body,now,member.id,since,topicId,+admin,member.id,+admin,+admin);
  const notification=mentionInsert(db,{kind:'reply',actorId:member.id,recipients,quoted,createdAt:now,newPost:true});
  const [result]=await db.batch([insert,...(notification?[notification]:[]),db.prepare('UPDATE forum_topics SET updated_at=(SELECT MAX(created_at) FROM forum_replies WHERE topic_id=? AND hidden=0) WHERE id=? AND updated_at<(SELECT MAX(created_at) FROM forum_replies WHERE topic_id=? AND hidden=0)').bind(topicId,topicId,topicId)]);
  if(!result.meta.changes)throw new IssueError('Unable to reply: the discussion settings changed or you reached the limit of 50 replies per day.',429);
  return reply({id:result.meta.last_row_id},201);
});

