import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {topicPage} from '../src/community/topic-page.js';

const forumShell = readFileSync(new URL('../public/forums/index.html', import.meta.url), 'utf8');
async function serveForumTopic(route, topic) {
  const response = await topicPage(new Request(route.request().url()),
    {fetch: async () => new Response(forumShell)}, async () => topic);
  return route.fulfill({contentType:'text/html',status:response.status,body:await response.text()});
}

test.describe('mobile news images',()=>{
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test('tapping a feed image opens the story, while article images stay on the page',async({page,context})=>{
    const cover='/api/forum/images/7bb505ce-46ce-4aae-a031-31e7e7767310';
    const detail='/api/forum/images/c1b18480-1471-45aa-9a3b-d53df48d8a9c';
    const topic={id:7,title:'Arena update',author:'Editor',member_id:'editor',category_id:4,
      category_name:'Announcements',created_at:'2026-12-24T11:10:00Z',
      body:`![Cover](${cover})\n\n[Discussion](/forums/topic/7)\n![Details](${detail})`};
    await page.route('**/news/7',route=>route.fulfill({path:'public/index.html'}));
    await page.route('**/forums/topic/7',route=>serveForumTopic(route,topic));
    await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
    await page.route('**/api/forum/images/*',route=>route.fulfill({path:'public/apple-touch-icon.png'}));
    await page.route('**/api/forum?*',route=>{
      const view=new URL(route.request().url()).searchParams.get('view');
      return route.fulfill({json:view==='news'?{articles:[topic]}:{topic,replies:[],sections:[],categories:[]}});
    });
    await page.goto('/');
    await page.locator(`a.latest-story[href="/news/7"] img[src="${cover}"]`).tap();
    const article=page.locator('.story-detail');
    const discussion=article.getByRole('link',{name:'Discussion'});
    for(const reload of [false,true]){
      if(reload)await page.reload();
      await expect(page).toHaveURL(/\/news\/7$/);
      await expect(article.locator('img')).toHaveCount(2);
      await expect(article.locator('a img')).toHaveCount(0);
      await article.locator(`.story-cover img[src="${cover}"]`).tap();
      await article.locator(`.story-body img[src="${detail}"]`).tap();
      await expect(discussion).toHaveAttribute('href','/forums/topic/7');
      await expect(page).toHaveURL(/\/news\/7$/);
      expect(context.pages()).toHaveLength(1);
    }
    await page.goto('/forums/topic/7');
    await expect(page.locator('#topic-7 a.forum-post-image[target="_blank"] img')).toHaveCount(2);
  });
});

// Serve both detail routes from their normal shells with one shared topic.
test('an article and its forum topic read and write the same replies',async({page})=>{
  const author={author:'Reader',member_id:'reader',created_at:'2026-10-08T12:00:00Z'};
  const topic={...author,id:4,title:'Saiyan Saga',body:'A new look.',category_id:4,category_name:'Announcements'};
  const imagePath='/api/forum/images/7bb505ce-46ce-4aae-a031-31e7e7767310';
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGNUUNFigAEmBiSAmwMAFnYAdlMKo1IAAAAASUVORK5CYII=','base64');
  const replies=[], reports=[];
  let signedIn=false,following=false;
  await page.route('**/news/4*',route=>route.fulfill({path:'public/index.html'}));
  await page.route('**/forums/topic/4*',route=>serveForumTopic(route,topic));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum**',route=>{
    const request=route.request();
    const url=new URL(request.url()),query=url.searchParams;
    if(url.pathname==='/api/forum/images'&&request.method()==='POST')return route.fulfill({status:201,json:{url:imagePath}});
    if(url.pathname===imagePath)return route.fulfill({contentType:'image/png',body:png});
    if(request.method()==='POST'){
      const post=request.postDataJSON();
      if(post.action==='report'){reports.push(post);return route.fulfill({json:{ok:true}});}
      if(post.action==='follow'){
        following=post.following;
        return route.fulfill({json:{following,follower_count:Number(following)}});
      }
      expect(post).toMatchObject({action:'reply',id:topic.id});
      const id=replies.length+1;
      replies.push({...author,id,body:post.body});
      return route.fulfill({status:201,json:{id}});
    }
    const view=query.get('view');
    if(view==='news')return route.fulfill({json:{articles:[{...topic,reply_count:replies.length}]}});
    expect(view).toBe(new URL(page.url()).pathname.startsWith('/news/')?'newsTopic':'topic');
    expect(query.get('id')).toBe(String(topic.id));
    return route.fulfill({json:{
      authenticated:signedIn,canPost:signedIn,postingOpen:true,sections:[],categories:[],
      replyAuthor:signedIn?author:null,
      topic:{...topic,reply_count:replies.length,following,follower_count:Number(following)},hasMore:false,
      replies:replies.filter(r=>r.id>Number(query.get('after')))
    }});
  });

  await page.setViewportSize({width:390,height:844});
  await page.goto('/news/4');
  const comments=page.locator('.story-discussion');
  const quoteTools=page.locator('[data-quote],[data-multiquote],.forum-multiquote-tray,.forum-quoted-posts,button[aria-label="Quote"]');
  await expect(comments.getByRole('link',{name:'Sign in'})).toBeVisible();
  await expect(comments.locator('textarea')).toHaveCount(0);

  signedIn=true;
  await page.goto('/forums/topic/4');
  await expect(page.locator('#reply-form')).toBeVisible();
  await expect(page.locator('#discussion-heading')).toBeHidden();
  await expect(page.getByText('No replies yet.')).toHaveCount(0);
  const original=page.locator('#topic-4');
  for (const selector of ['[data-quote]','[data-multiquote]']) {
    const control=original.locator(selector);
    await expect(control).toHaveCSS('min-height','44px');
    await expect(control).toHaveCSS('border-top-width','0px');
    await expect(control).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }
  await expect(original.locator('[data-multiquote] svg')).toBeVisible();
  await original.locator('summary').click();
  await original.getByRole('button',{name:'Report',exact:true}).click();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Submit Report'})).toHaveCSS('background-color','rgb(189, 18, 55)');
  await page.getByRole('dialog').press('Escape');
  await expect(original.locator('summary')).toBeFocused();
  await page.goto('/');
  await page.locator('a.latest-story[href="/news/4"]').click();
  const follow=page.getByRole('switch',{name:'Follow topic'});
  const body=comments.getByRole('textbox',{name:'Add a comment'});
  const field=comments.locator('.forum-reply-field');
  await expect(comments.locator('.forum-reply-avatar')).toBeVisible();
  await expect(body).toHaveAttribute('placeholder','Reply to this topic…');
  expect((await body.boundingBox()).height).toBeLessThanOrEqual(60);
  await expect(follow).toBeHidden();
  await expect(comments.getByRole('button',{name:'Post Comment'})).toBeHidden();
  await expect(comments.getByRole('button',{name:'Bold',exact:true})).toBeHidden();
  const idleBorder=await field.evaluate(el=>getComputedStyle(el).borderTopColor);
  await body.click();
  await expect(body).toBeFocused();
  const focusedBorder='rgb(202, 16, 51)';
  expect(idleBorder).not.toBe(focusedBorder);
  await expect(field).toHaveCSS('border-top-color',focusedBorder);
  await expect(comments.getByRole('button',{name:'Bold',exact:true})).toBeVisible();
  await expect(comments.getByRole('button',{name:/choose files/i})).toBeVisible();
  await expect(quoteTools).toHaveCount(0);
  await expect(comments.getByRole('button',{name:'Post Comment'})).toBeDisabled();
  await follow.check();
  await expect(follow).toBeEnabled();
  await body.fill('Posted from News');
  await comments.getByRole('heading',{name:/Comments/}).click();
  await expect(field).toHaveCSS('border-top-color',idleBorder);
  await expect(body).toHaveValue('Posted from News');
  await body.focus();
  await expect(field).toHaveCSS('border-top-color',focusedBorder);
  await body.evaluate(input=>input.select());
  const choosing=page.waitForEvent('filechooser');
  await comments.getByRole('button',{name:/choose files/i}).click();
  await (await choosing).setFiles({name:'card.png',mimeType:'image/png',buffer:png});
  await expect(body).toHaveValue('Posted from News\n![card]('+imagePath+')\n');
  await comments.getByRole('button',{name:'Post Comment'}).click();
  await expect(comments.locator('#forum-replies')).toContainText('Posted from News');
  await expect(follow).toBeChecked();
  await expect(comments.getByRole('button',{name:'Post Comment'})).toBeDisabled();
  await expect(comments.getByRole('link',{name:'View in Forums'})).toHaveCount(0);
  await expect(comments.locator('.news-comment-info time')).toHaveCSS('color','rgb(189, 189, 189)');
  await expect(comments.locator('.forum-post-author,.forum-post-footer,.forum-author-stats')).toHaveCount(0);
  await expect(quoteTools).toHaveCount(0);
  await comments.locator('.news-comment summary').click();
  await expect(comments.getByRole('button',{name:'Share this post',exact:true})).toBeVisible();
  await page.goto('/forums/topic/4?comments=1');
  await expect(page.locator('#forum-replies .forum-post-meta')).toHaveCSS('color','rgb(189, 189, 189)');
  await expect(page.locator('#forum-replies .forum-post-author')).toBeVisible();
  await expect(page.locator('#forum-replies')).toContainText('Posted from News');
  await expect(page.locator('#follow-topic')).toHaveAttribute('aria-pressed','true');
  await expect(follow).toBeHidden();
  const shortcut=page.getByRole('button',{name:'Reply to this topic',exact:true});
  await shortcut.focus();
  await shortcut.press('Enter');
  await expect(page.locator('#reply-body')).toBeFocused();
  await follow.uncheck();
  await expect(page.locator('#follow-topic')).toHaveAttribute('aria-pressed','false');
  await page.locator('#reply-form textarea').fill('Posted from Forums');
  await page.locator('#reply-form button[type=submit]').click();
  await expect(page.locator('#forum-replies')).toContainText('Posted from Forums');

  await page.goto('/news/4');
  await expect(comments.locator('.news-comment')).toHaveCount(2);
  await expect(comments.locator('.news-comment').last()).toContainText('Posted from Forums');
  await expect(comments.locator('#discussion-heading .issue-badge')).toHaveText('2');
  await page.goto('/');
  const countLink=page.getByRole('link',{name:'2 Comments on Saiyan Saga'});
  const heading=page.locator('.latest-feature h3'), date=page.locator('.latest-story-meta time');
  expect(Math.abs((await heading.boundingBox()).x - (await date.boundingBox()).x)).toBeLessThan(1);
  await countLink.click();
  await expect(page).toHaveURL(/\/news\/4\?comments=1$/);
  await expect(page.locator('#discussion-heading')).toBeFocused();
  expect(await comments.evaluate(el=>getComputedStyle(el).backgroundImage)).toBe(await page.locator('.story-detail').evaluate(el=>getComputedStyle(el).backgroundImage));
  const firstComment=comments.locator('.news-comment').first();
  await expect(quoteTools).toHaveCount(0);
  await body.fill('My response');
  await firstComment.locator('summary').click();
  await firstComment.getByRole('button',{name:'Report',exact:true}).click();
  const report=page.getByRole('dialog',{name:'Report',exact:true});
  await expect(report.getByRole('textbox')).toHaveAttribute('placeholder','Optionally enter a message with your report.');
  await report.getByRole('textbox').fill('Please review this post.');
  await report.getByRole('button',{name:'Submit report'}).click();
  await expect(report.getByRole('status')).toContainText('Your report was sent');
  await report.getByRole('button',{name:'Done'}).click();
  expect(reports).toEqual([{action:'report',kind:'reply',id:'1',message:'Please review this post.'}]);
  await expect(body).toHaveValue('My response');
  await comments.getByRole('button',{name:'Post Comment'}).click();
  const sent=comments.locator('.news-comment').last();
  await expect(sent).toContainText('My response');
  await expect(sent.locator('blockquote')).toHaveCount(0);
  await expect(quoteTools).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('a.latest-story[href="/news/4"] img')).toBeVisible();
  expect(replies).toHaveLength(3);

  await page.goto('/forums/topic/4');
  const firstPost=page.locator('#reply-1');
  const secondPost=page.locator('#reply-2');
  const reply=page.getByRole('textbox',{name:'Add a reply'});
  const choose=post=>post.getByRole('button',{name:/Select post by/});
  await choose(firstPost).click();
  await choose(secondPost).click();
  await expect(choose(firstPost)).toHaveAttribute('aria-pressed','true');
  await expect(reply).toHaveAttribute('placeholder','Reply to this topic…');
  await page.getByRole('button',{name:'Quote 2 posts',exact:true}).click();
  await expect(reply).toBeFocused();
  const quotes=page.locator('.forum-quoted-post');
  await expect(quotes).toHaveCount(2);
  await expect(quotes.first()).toContainText('Posted from News');
  await expect(quotes.last()).toContainText('Posted from Forums');
  await expect(quotes.first().getByRole('link',{name:/wrote:/})).toHaveAttribute('href','/forums/topic/4?reply=1');
  await expect(page.locator('.forum-reply-field')).toHaveCSS('border-top-color',focusedBorder);
  await reply.fill('Quoted from Forums');
  await quotes.first().getByRole('button',{name:'Remove quote'}).click();
  await expect(quotes).toHaveCount(1);
  await firstPost.getByRole('button',{name:'Quote',exact:true}).click();
  await expect(quotes).toHaveCount(2);
  await expect(reply).toHaveValue('Quoted from Forums');
  await expect(page.locator('.forum-editor-tools').getByRole('button',{name:'Quote',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Submit Reply'}).click();
  const forumReply=page.locator('#reply-4');
  await expect(forumReply).toContainText('Quoted from Forums');
  await expect(forumReply.locator('blockquote')).toHaveCount(2);
  await expect(forumReply.locator('blockquote').first()).toContainText('Posted from Forums');
  await expect(quotes).toHaveCount(0);
});

test('the home carousel scrolls through only the five newest stories and More News keeps older stories',async({page})=>{
  const articles=Array.from({length:6},(_,i)=>({id:10-i,title:'Story '+(10-i),author:'Editor',body:'New post'}));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum?*',route=>route.fulfill({json:{articles,page:1,hasMore:false}}));
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:844});
    await page.goto('/');
    const track=page.locator('.latest-track');
    await expect(track.locator('a.latest-story h3')).toHaveText(articles.slice(0,5).map(t=>t.title));
    const next=page.getByRole('button',{name:'Next story'});
    await expect(next).toBeEnabled();
    await expect(page.getByRole('button',{name:'Previous story'})).toBeDisabled();
    for(let i=0;i<(width===390?4:2);i++){
      const left=await track.evaluate(el=>el.scrollLeft);
      await next.click();
      await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(left);
    }
    await expect(next).toBeDisabled();
    await expect(track.locator('.latest-feature').last()).toBeInViewport({ratio:0.95});
    await page.getByRole('link',{name:'More News'}).click();
    await expect(page.locator('.latest-archive-grid h3')).toHaveText(articles.map(t=>t.title));
    const tabs=page.locator('.archive-tabs'),active=tabs.locator('[aria-selected=true]');
    await active.hover();
    await expect(tabs).toHaveCSS('background-color','rgb(0, 0, 0)');
    await expect(active).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(active).toHaveCSS('color','rgb(255, 75, 100)');
    await expect(active).toHaveCSS('box-shadow',/inset.*-4px|-4px.*inset/);
  }
});

test('forum and account notifications distinguish new topics from mentions and mark the opened topic read',async({page})=>{
  const user={id:'user',memberId:'reader',username:'reader',displayName:'Reader'};
  const notice={id:9,actor:{author:'Alice'},followedForum:'Bugs & Issues',topicTitle:'Check <test> cards',createdAt:'2026-12-23T12:00:00Z',url:'/forums/topic/4'};
  const mention={...notice,id:10,followedForum:null,topicTitle:'Strategy',url:'/forums/topic/5'};
  const reads=[];
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user}}));
  await page.route('**/api/forum**',route=>{
    const req=route.request(),view=new URL(req.url()).searchParams.get('view');
    if(req.method()==='POST'){reads.push(req.postDataJSON());return route.fulfill({json:{unreadCount:1}});}
    if(view==='alerts')return route.fulfill({json:{notifications:2,messages:0}});
    if(view==='categories')return route.fulfill({json:{categories:[],sections:[],topics:[]}});
    return route.fulfill({json:{notifications:[notice,mention],unreadCount:2}});
  });
  await page.route('**/forums/topic/4',route=>route.fulfill({body:'Topic',contentType:'text/html'}));
  await page.setViewportSize({width:390,height:844});
  for(const path of ['/forums/','/account/#notifications']){
    await page.goto(path);
    const notifications=page.locator('#community-nav-alerts a[href$="#notifications"]');
    await expect(notifications.locator('.account-badge')).toHaveText('2');
    if(path==='/forums/'){
      await page.locator('#nav-toggle').click();
      await notifications.click();
      await expect(page.locator('#nav-toggle')).toHaveAttribute('aria-expanded','false');
    }
    await expect(page.locator('[data-notification="10"]')).toHaveText('Alice mentioned or quoted you in Strategy');
    const link=page.locator('[data-notification="9"]');
    await expect(link).toHaveText('Alice started a new topic in Bugs & Issues · Check <test> cards');
    await link.click();
    await expect(page).toHaveURL(/\/forums\/topic\/4$/);
    expect(reads.splice(0)).toEqual([{action:'notificationsRead',ids:[9]}]);
  }
});

test('staff can open an unread post report from Notifications',async({page})=>{
  const report={id:18,topic_id:4,reply_id:3,reporter:'Reader',title:'Tournament rules',message:'Please check the reply.',created_at:'2026-10-08T12:00:00Z',unread:1};
  const reads=[];
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum**',route=>{
    const req=route.request(),view=new URL(req.url()).searchParams.get('view');
    if(req.method()==='POST'){reads.push(req.postDataJSON());return route.fulfill({json:{ok:true}});}
    if(view==='notifications')return route.fulfill({json:{notifications:[],unreadCount:1,unreadReports:1}});
    if(view==='reports')return route.fulfill({json:{reports:[report],next:null}});
    return route.fulfill({json:{categories:[],sections:[],topics:[]}});
  });
  await page.route('**/forums/topic/4?reply=3',route=>route.fulfill({body:'Reported reply',contentType:'text/html'}));
  await page.goto('/forums/#notifications');
  await page.getByRole('link',{name:'Reported posts · 1 unread'}).click();
  await expect(page.getByText('Please check the reply.')).toBeVisible();
  await page.getByRole('link',{name:'Tournament rules'}).click();
  await expect(page).toHaveURL(/\/forums\/topic\/4\?reply=3$/);
  expect(reads).toEqual([{action:'reportRead',id:18}]);
});

test('reloading a direct topic renders the discussion while the account menu is stalled',async({page})=>{
  const topic={id:2,author:'Kaoxt',member_id:'member',created_at:'2026-10-09T12:00:00Z',
    title:'Test for forum view',body:'Testing',category_id:1,category_name:'General Discussion'};
  await page.route('**/forums/topic/2*',route=>serveForumTopic(route,topic));
  await page.route('**/api/forum?*',route=>route.fulfill({json:{topic,replies:[],categories:[],sections:[],postingOpen:true}}));
  let resume;
  const held=new Promise(resolve=>{resume=resolve;});
  await page.route('**/account/nav.js*',async route=>{await held;await route.abort().catch(()=>{});});
  try {
    await page.goto('/forums/topic/2',{waitUntil:'commit'});
    await expect(page.locator('#topic-2')).toContainText('Testing');
    await page.reload({waitUntil:'commit'});
    await expect(page.locator('#topic-2')).toContainText('Testing');
    await expect(page.locator('.forum-topic-name')).toHaveCSS('text-transform','none');
    await expect(page.locator('[data-topic-intro]')).toHaveCount(0);
  } finally {resume();}
});

test('a direct topic keeps its regular title and retry link if the forum script fails to arrive',async({page})=>{
  const topic={id:2,title:'Test for forum view',body:'Opening post',category_id:1,
    category_name:'General Discussion',author:'Kaoxt',member_id:'member',created_at:'2026-10-09T12:00:00Z'};
  await page.route('**/forums/topic/2*',route=>serveForumTopic(route,topic));
  await page.route('**/forum/boot.js*',route=>route.abort());
  await page.route('**/api/forum?*',route=>route.fulfill({json:{topic,replies:[],categories:[],sections:[]}}));
  await page.goto('/forums/topic/2?comments=1');
  await expect(page.locator('[data-topic-intro] .forum-topic-name')).toHaveCSS('text-transform','none');
  await expect(page.locator('.forum-topic-intro-body')).toHaveText('Opening post');
  await page.unroute('**/forum/boot.js*');
  await page.getByRole('link',{name:'Retry loading'}).click();
  await expect(page.locator('#topic-2')).toContainText('Opening post');
  await expect(page).toHaveURL(/\/forums\/topic\/2\?comments=1$/);
});

test('mobile topic shortcuts, post links and share sheet stay on the current discussion',async({page})=>{
  const topic={id:8,title:'A mobile topic',author:'Player',member_id:'a',created_at:'2026-12-24T11:10:00Z',
    body:'This is the opening post.',category_id:1,category_name:'General',reply_count:1};
  const replies=[{...topic,id:12,body:'First reply'}];
  const writes=[];
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copiedLink=url;}}});
    Object.defineProperty(navigator,'share',{value:async data=>{window.shareRequest=data;}});
  });
  await page.route('**/forums/topic/8*',route=>serveForumTopic(route,topic));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum?*',route=>{
    if(route.request().method()!=='GET')writes.push(route.request().method());
    return route.fulfill({json:{topic,replies,sections:[],categories:[],authenticated:true,canPost:true,postingOpen:true}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/forums/topic/8?comments=1');
  const share=page.locator('.forum-topic-shortcuts [data-share]'),sheet=page.locator('#forum-share-sheet');
  await expect(share).toBeVisible();
  const follow=await page.locator('#follow-topic').boundingBox();
  expect((await share.boundingBox()).y).toBeCloseTo(follow.y,0);
  expect((await page.locator('#jump-to-reply').boundingBox()).width).toBeGreaterThan(340);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await share.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.share-channels a')).toHaveCount(5);
  await sheet.getByRole('button',{name:'Copy link'}).click();
  const url=new URL('/forums/topic/8',page.url()).href;
  expect(await page.evaluate(()=>window.copiedLink)).toBe(url);
  await sheet.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(share).toBeFocused();
  const menu=page.locator('#reply-12 .forum-post-actions');
  await menu.locator('summary').click();
  await menu.getByText('Share this post').click();
  await expect(sheet.locator('.share-copy')).toContainText(url+'?reply=12');
  await sheet.locator('.share-more').click();
  await expect(sheet).toHaveCount(0);
  expect(await page.evaluate(()=>window.shareRequest.url)).toBe(url+'?reply=12');
  await expect(page.locator('.topic-nav,#topic-more,#jump-to-reply svg')).toHaveCount(0);
  const select=page.locator('[data-multiquote]'),tray=page.locator('.forum-multiquote-tray');
  const clear=tray.getByRole('button',{name:'Clear quote selection'});
  await select.first().click();
  await expect(tray.locator('[data-insert-quotes]')).toHaveText('Quote 1 post');
  await select.last().click();
  await expect(tray.locator('[data-insert-quotes]')).toHaveText('Quote 2 posts');
  await expect(tray).toHaveCSS('position','fixed');
  await expect(clear.locator('svg')).toBeVisible();
  const closeBox=await clear.boundingBox();
  expect(closeBox.width).toBeGreaterThanOrEqual(44);
  expect(closeBox.height).toBe(closeBox.width);
  await clear.click();
  await expect(tray).toBeHidden();
  await expect(page.locator('[data-multiquote][aria-pressed=true]')).toHaveCount(0);
  await select.first().click();
  await select.last().click();
  await tray.locator('[data-insert-quotes]').click();
  await expect(tray).toBeHidden();
  await expect(page.locator('#reply-form .forum-quoted-post')).toHaveCount(2);
  await page.locator('#jump-to-reply').click();
  await expect(page.locator('#reply-body')).toBeFocused();
  await page.setViewportSize({width:1280,height:800});
  await expect(share).toBeHidden();
  await expect(page.locator('#follow-topic')).toBeVisible();
  expect(writes).toEqual([]);
});

test('mobile forum lists put topic creation above sorting and center the page picker',async({page})=>{
  const category={id:1,name:'General Discussion',description:'Talk about the game.',section_id:1};
  const topic={id:8,category_id:1,title:'Test topic',author:'Player',member_id:'a',created_at:'2026-12-24T11:10:00Z'};
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum?*',route=>{
    const query=new URL(route.request().url()).searchParams;
    return route.fulfill({json:{authenticated:true,canPost:true,postingOpen:true,
      sections:[{id:1,name:'Dragon Ball OCG'}],categories:[category],topics:[topic],
      totalPages:46,page:Number(query.get('page'))||1}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/forums/#list?category=1');
  const create=page.locator('#new-topic'),sort=page.locator('.forum-sort summary');
  const pager=page.locator('.forum-topic-toolbar .forum-pagination'),picker=pager.locator('.forum-page-select');
  await expect(picker.locator('span')).toHaveText('Page 1 of 46');
  const button=await create.boundingBox(),sortBox=await sort.boundingBox(),pageBox=await picker.boundingBox();
  expect(button.width).toBeGreaterThan(340);
  expect(button.y+button.height).toBeLessThanOrEqual(sortBox.y);
  expect(sortBox.y+sortBox.height).toBeLessThanOrEqual(pageBox.y);
  for(const box of [sortBox,pageBox])expect(box.x+box.width/2).toBeCloseTo(195,0);
  await sort.click();
  await page.locator('[data-sort="title"]').click();
  await expect(page.locator('[data-sort="title"]')).toHaveAttribute('aria-pressed','true');
  await pager.getByRole('link',{name:'Next page'}).click();
  await expect(picker.locator('span')).toHaveText('Page 2 of 46');
  await page.setViewportSize({width:320,height:640});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await picker.locator('select').selectOption({label:'Page 46 of 46'});
  await expect(picker.locator('span')).toHaveText('Page 46 of 46');
  await expect(pager.locator('.forum-page-next')).toHaveCount(0);
  await pager.getByRole('link',{name:'Previous page'}).click();
  await expect(picker.locator('span')).toHaveText('Page 45 of 46');
  await expect(page).toHaveURL(/sort=title/);
});
