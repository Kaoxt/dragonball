import { esc, render, topicPreview } from '../../public/forum/format.js';
import { ANNOUNCEMENTS_ID } from './forum-news.js';

// Link previews must use only public fields, even when a signed-in moderator opens the link.
export function publicTopic(db, id, news) {
  const query = 'SELECT id,title,body,category_id FROM forum_topics WHERE hidden=0 AND id=?';
  return news
    ? db.prepare(query+' AND category_id=?').bind(id, ANNOUNCEMENTS_ID).first()
    : db.prepare(query).bind(id).first();
}

export async function topicPage(request, assets, lookup) {
  const url = new URL(request.url);
  const match = /^\/(news|forums\/topic)\/([1-9]\d{0,14})(\/?)$/.exec(url.pathname);
  if (!match) return new Response('Page not found.', {status:404});
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed.', {status:405, headers:{Allow:'GET, HEAD'}});
  }
  if (match[3]) {
    url.pathname = url.pathname.slice(0,-1);
    return Response.redirect(url.href, 308);
  }
  const news = match[1] === 'news';
  const [shell, topic] = await Promise.all([
    assets.fetch(new Request(new URL(news ? '/' : '/forums/',url))),
    lookup(Number(match[2]),news)
  ]);
  if (!shell.ok) return shell;

  const section = news ? 'News' : 'Forums';
  const title = topic ? topic.title+' | '+section+' | Dragon Ball OCG' : 'Discussion unavailable | Dragon Ball OCG';
  let meta = '<meta name="robots" content="noindex">';
  let intro = '<p data-topic-intro>This discussion is unavailable.</p>';
  if (topic) {
    const {description,head} = topicPreview(topic,url.origin,url.pathname);
    meta = head;
    if (news) {
      intro = `<article data-topic-intro class="story-detail"><h1 class="story-headline">${esc(topic.title)}</h1><p>${esc(description)}</p></article>`;
    } else {
      const retry = '/forums/#topic/'+match[2]+url.search;
      intro = `<article data-topic-intro class="forum-topic-heading">
        <div class="forum-topic-title"><h2 class="forum-topic-name">${esc(topic.title)}</h2></div>
        <div class="forum-rich forum-topic-intro-body">${render(topic.body)}</div>
        <div class="forum-topic-details"><span role="status">Loading discussion…</span><a data-topic-retry href="${esc(retry)}">Retry loading</a></div>
      </article>`;
    }
  }
  let html = (await shell.text()).replace(/<title>[^<]*<\/title>/,()=>`<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/,'').replace('</head>',()=>meta+'</head>');
  html = news ? html.replace('<div id="news-home">',()=>intro+'<div id="news-home" hidden>')
    : html.replace('<p>Loading forums…</p>',()=>intro);
  const headers = new Headers(shell.headers);
  for (const name of ['content-length','content-encoding','etag','last-modified']) headers.delete(name);
  headers.set('Content-Type','text/html; charset=utf-8');
  headers.set('Cache-Control','no-store');
  return new Response(request.method==='HEAD'?null:html,{status:topic?200:404,headers});
}
