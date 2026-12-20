import {test, expect} from '@playwright/test';

// Serve both detail routes from their normal shells with one shared topic.
test('an article and its forum topic read and write the same replies',async({page})=>{
  const author={author:'Reader',member_id:'reader',created_at:'2026-10-08T12:00:00Z'};
  const topic={...author,id:4,title:'Saiyan Saga',body:'A new look.',category_id:4,category_name:'Announcements'};
  const imagePath='/api/forum/images/7bb505ce-46ce-4aae-a031-31e7e7767310';
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGNUUNFigAEmBiSAmwMAFnYAdlMKo1IAAAAASUVORK5CYII=','base64');
  const replies=[];
  let signedIn=false,following=false;
  await page.route('**/news/4*',route=>route.fulfill({path:'public/index.html'}));
  await page.route('**/forums/topic/4*',route=>route.fulfill({path:'public/forums/index.html'}));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum**',route=>{
    const request=route.request();
    const url=new URL(request.url()),query=url.searchParams;
    if(url.pathname==='/api/forum/images'&&request.method()==='POST')return route.fulfill({status:201,json:{url:imagePath}});
    if(url.pathname===imagePath)return route.fulfill({contentType:'image/png',body:png});
    if(request.method()==='POST'){
      const post=request.postDataJSON();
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
  await expect(comments.getByRole('link',{name:'Sign in'})).toBeVisible();
  await expect(comments.locator('textarea')).toHaveCount(0);

  signedIn=true;
  await page.goto('/');
  await page.locator('a.latest-story[href="/news/4"]').click();
  const follow=page.getByRole('switch',{name:'Follow topic'});
  await expect(comments.getByRole('button',{name:'Bold',exact:true})).toBeVisible();
  await expect(comments.getByRole('button',{name:/choose files/i})).toBeVisible();
  await expect(comments.getByRole('button',{name:'Post Comment'})).toBeDisabled();
  await follow.check();
  await expect(follow).toBeEnabled();
  const body=comments.getByLabel('Add a comment');
  await body.fill('Posted from News');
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
  await comments.locator('.news-comment summary').click();
  await expect(comments.getByRole('button',{name:'Share',exact:true})).toBeVisible();
  await page.goto('/forums/topic/4?comments=1');
  await expect(page.locator('#forum-replies .forum-post-meta')).toHaveCSS('color','rgb(189, 189, 189)');
  await expect(page.locator('#forum-replies .forum-post-author')).toBeVisible();
  await expect(page.locator('#forum-replies')).toContainText('Posted from News');
  await expect(page.locator('#follow-topic')).toHaveAttribute('aria-pressed','true');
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
  await page.goBack();
  await expect(page.locator('a.latest-story[href="/news/4"] img')).toBeVisible();
  expect(replies).toHaveLength(2);
});
