import {test, expect} from '@playwright/test';

test.use({viewport:{width:390,height:844}});
const forumRed='rgb(202, 16, 51)';

async function mockMessenger(page) {
  const me={member_id:'reader',author:'Reader',avatar_url:null};
  const member={member_id:'peer',author:'Shine',avatar_url:null};
  const created_at='2026-12-23T12:00:00Z';
  const messages=[{id:17,sender_id:'peer',body:'Play a match tonight?',created_at,read_at:null}];
  const options={folder:'inbox',muted:false};
  const posts=[];
  await page.route('**/api/auth/session',route=>route.fulfill({json:{
    user:{id:'user',memberId:me.member_id,username:'reader',displayName:me.author}
  }}));
  await page.route('**/api/forum**',route=>{
    const req=route.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='POST'){
      const post=req.postDataJSON();
      expect(post.member).toBe(member.member_id);
      expect(post.expectedMemberId).toBe(me.member_id);
      posts.push(post);
      if(post.action==='messagesRead')messages[0].read_at=created_at;
      else if(post.action==='messageSend'){
        messages.push({id:18,sender_id:me.member_id,body:post.body,created_at,read_at:null});
        return route.fulfill({status:201,json:{id:18}});
      }else{
        expect(post.action).toBe('messageOptions');
        if(post.folder)options.folder=post.folder;
        if('muted' in post)options.muted=post.muted;
        if(post.deleteThrough)messages.length=0;
      }
      return route.fulfill({json:{ok:true}});
    }
    const view=query.get('view');
    if(view==='alerts')return route.fulfill({json:{notifications:0,messages:0}});
    if(view==='mentionMembers'){
      expect(query.get('q')).toBe('Shine');
      return route.fulfill({json:{members:[member]}});
    }
    expect(view).toBe('messages');
    const data={myMemberId:me.member_id,hasMore:false};
    if(query.has('member')){
      expect(query.get('member')).toBe(member.member_id);
      return route.fulfill({json:{...data,member,me,...options,latestId:messages.at(-1)?.id,messages}});
    }
    const folder=query.get('folder')||'inbox';
    const visible=messages.length&&(folder==='all'||folder===options.folder);
    const conversations=visible?[{...member,...options,created_at,id:messages.at(-1).id,body:messages.at(-1).body,unread:messages[0].read_at?0:1}]:[];
    return route.fulfill({json:{...data,conversations}});
  });
  return posts;
}

async function fitsScreen(page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('compose opens a private conversation with forum typography and supports quoting a reply',async({page})=>{
  const posts=await mockMessenger(page);
  await page.goto('/forums/#messages');
  const compose=page.getByRole('button',{name:'Compose New'});
  await expect(compose).toHaveCSS('background-color',forumRed);
  await expect(page.locator('.pm-activity b')).toHaveCSS('background-color',forumRed);
  await compose.click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('New message to').fill('Shine');
  await dialog.getByRole('button',{name:'Find member'}).click();
  await dialog.getByRole('link',{name:'Shine'}).click();
  await expect(page).toHaveURL(/#messages\?member=peer$/);
  await expect(dialog).toBeHidden();
  const heading=page.locator('#forum-content h2').filter({hasText:'Shine'});
  const name=heading.getByRole('link',{name:'Shine',exact:true});
  const font=await page.locator('.forum-shell').evaluate(el=>getComputedStyle(el).fontFamily);
  for(const el of [heading,name]){
    await expect(el).toHaveCSS('font-family',font);
    await expect(el).toHaveCSS('text-transform','none');
    await expect(el).toHaveCSS('transform','none');
  }
  await expect(name).toHaveText('Shine');
  await expect.poll(()=>posts).toContainEqual({action:'messagesRead',member:'peer',expectedMemberId:'reader',through:17});
  const message=page.locator('article').filter({hasText:'Play a match tonight?'});
  await expect(message).toHaveCSS('background-image',/repeating-linear-gradient/);
  await expect(page.getByRole('link',{name:'Message List'})).toHaveCSS('background-image','none');
  await message.getByRole('button',{name:'Quote',exact:true}).click();
  const editor=page.locator('[data-private-message]');
  await expect(editor.locator('.forum-quoted-post')).toContainText('Play a match tonight?');
  await expect(editor.locator('.forum-quoted-post a')).toHaveCount(0);
  await expect(editor.getByRole('button',{name:'Bold'})).toBeVisible();
  await expect(editor.locator('input[type=file]')).toHaveCount(0);
  await editor.locator('textarea').fill('See you at eight.');
  await fitsScreen(page);
  const send=editor.getByRole('button',{name:/send|submit reply/i});
  await expect(send).toHaveCSS('background-color',forumRed);
  await send.click();
  await expect(page.locator('article').filter({hasText:'See you at eight.'}).locator('blockquote')).toContainText('Play a match tonight?');
  expect(posts.find(p=>p.action==='messageSend').body).toContain('See you at eight.');
  await expect(editor.locator('textarea')).toHaveValue('');
  await fitsScreen(page);
});

test('mobile options update notifications and folders, and require confirmation to delete',async({page})=>{
  const posts=await mockMessenger(page);
  await page.goto('/forums/#messages?member=peer');
  const dialog=page.getByRole('dialog');
  const options=page.getByRole('button',{name:'Options',exact:true});
  const action=name=>dialog.getByRole('button',{name,exact:true});
  const updates=()=>posts.filter(p=>p.action==='messageOptions');
  for(const [label,change] of [['Turn notifications off',{muted:true}],['Turn notifications on',{muted:false}],['New',{folder:'new'}],['Drafts',{folder:'drafts'}]]){
    await options.click();
    await expect(action(label)).toBeVisible();
    await expect(dialog).toHaveCSS('background-image',/repeating-linear-gradient/);
    await expect.poll(()=>dialog.evaluate(el=>innerHeight-el.getBoundingClientRect().bottom)).toBeLessThan(44);
    await fitsScreen(page);
    await action(label).click();
    await expect(dialog).toBeHidden();
    await expect.poll(()=>updates().at(-1)).toEqual({action:'messageOptions',member:'peer',expectedMemberId:'reader',...change});
  }
  await page.getByRole('link',{name:'Message List'}).click();
  const folder=page.getByRole('combobox',{name:'Message folder'});
  await expect(folder).toHaveValue('drafts');
  const peer=page.locator('#forum-content a[href*="messages?member=peer"]');
  await expect(peer).toBeVisible();
  await folder.selectOption('new');
  await expect(peer).toBeHidden();
  await folder.selectOption('drafts');
  await peer.click();
  await options.click();
  await action('Delete conversation').click();
  await action('Cancel').click();
  await expect(dialog).toBeHidden();
  expect(updates()).toHaveLength(4);
  await options.click();
  await action('Delete conversation').click();
  await action('Delete conversation').click();
  await expect(folder).toBeVisible();
  await expect(peer).toHaveCount(0);
  expect(updates().at(-1)).toEqual({action:'messageOptions',member:'peer',expectedMemberId:'reader',deleteThrough:17});
  await fitsScreen(page);
});

test('a private draft survives new arrivals and is cleared when accounts change',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  await page.clock.install();
  await mockMessenger(page);
  await page.goto('/forums/#messages?member=peer');
  const input=page.getByRole('textbox',{name:'Reply to this conversation'});
  await input.fill('Unsent draft');
  await page.route('**/api/forum?*view=messages',async route=>{
    const member={member_id:'peer',author:'Shine'};
    const me={member_id:'reader',author:'Reader'};
    await route.fulfill({json:{member,me,myMemberId:'reader',folder:'inbox',latestId:18,messages:[
      {id:18,sender_id:'peer',body:'New message',created_at:new Date().toISOString(),read_at:null}
    ]}});
  });
  await page.clock.fastForward(15100);
  await expect(page.locator('#message-thread')).toContainText('New message');
  await expect(input).toHaveValue('Unsent draft');
  await page.route('**/api/forum?*view=messages',route=>route.fulfill({status:401,json:{error:'Sign in to view messages.'}}));
  await page.route('**/api/auth/session',route=>route.fulfill({json:{user:null}}));
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.locator('#forum-error')).toHaveText('Sign in to view messages.');
  await expect(page.locator('#messenger')).toHaveCount(0);
});
