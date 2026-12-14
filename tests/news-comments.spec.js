import {test, expect} from '@playwright/test';

// Serve both detail routes from their normal shells with one shared topic.
test('an article and its forum topic read and write the same replies',async({page})=>{
  const author={author:'Reader',member_id:'reader',created_at:'2026-10-08T12:00:00Z'};
  const topic={...author,id:4,title:'Saiyan Saga',body:'A new look.',category_id:4,category_name:'Announcements'};
  const replies=[];
  let signedIn=false;
  await page.route('**/news/4',route=>route.fulfill({path:'public/index.html'}));
  await page.route('**/forums/topic/4*',route=>route.fulfill({path:'public/forums/index.html'}));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.route('**/api/forum**',route=>{
    const request=route.request();
    const query=new URL(request.url()).searchParams;
    if(request.method()==='POST'){
      const post=request.postDataJSON();
      expect(post).toMatchObject({action:'reply',id:topic.id});
      const id=replies.length+1;
      replies.push({...author,id,body:post.body});
      return route.fulfill({status:201,json:{id}});
    }
    const view=query.get('view');
    if(view==='news')return route.fulfill({json:{articles:[topic]}});
    expect(view).toBe(new URL(page.url()).pathname.startsWith('/news/')?'newsTopic':'topic');
    expect(query.get('id')).toBe(String(topic.id));
    return route.fulfill({json:{
      authenticated:signedIn,canPost:signedIn,postingOpen:true,sections:[],categories:[],
      topic:{...topic,reply_count:replies.length},hasMore:false,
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
  await comments.getByLabel('Add a comment').fill('Posted from News');
  await comments.getByRole('button',{name:'Post Comment'}).click();
  await expect(comments.locator('#forum-replies')).toContainText('Posted from News');
  await comments.getByRole('link',{name:'View in Forums'}).click();
  await expect(page.locator('#forum-replies')).toContainText('Posted from News');
  await page.locator('#reply-form textarea').fill('Posted from Forums');
  await page.locator('#reply-form button[type=submit]').click();
  await expect(page.locator('#forum-replies')).toContainText('Posted from Forums');

  await page.goto('/news/4');
  await expect(comments.locator('.forum-post')).toHaveCount(2);
  await expect(comments.locator('.forum-post').last()).toContainText('Posted from Forums');
  await expect(comments.locator('#discussion-heading .issue-badge')).toHaveText('2');
  expect(replies).toHaveLength(2);
});
