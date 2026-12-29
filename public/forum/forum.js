(() => {
  const {esc,api,date,author,flags,rows,submit,stat,readRoute}=window.DragonForum,$=id=>document.getElementById(id),root=$('forum-content');
  const newsPage=root.dataset.news==='true';
  const newsHome = newsPage ? $('news-home') : null;
  const forumURL = document.currentScript?.src;
  const pageKey = forumURL ? new URL(forumURL).searchParams.get('v') : null;
  const newsModule = './alternate-news.js?v=' + encodeURIComponent(pageKey || '20261210-saiyan-news-banner');
  const forumPage=newsPage?null:root.closest('.secondary-page');
  const pageActions=$('forum-page-actions');
  const pagePath=newsPage?'/':'/forums/';
  let version=0;
  let alternateView;
  let refreshDiscussion;
  let lastRoute;
  function normalizeURL(url) {
    if (!url.hash) return url;
    const {view,key,params} = readRoute(url);
    if (view === 'topic' && /^[1-9]\d{0,14}$/.test(key)) {
      url.pathname = (newsPage ? '/news/' : '/forums/topic/') + key;
      url.hash = '';
      url.searchParams.delete('reply');
      url.searchParams.delete('comments');
      for (const [name,value] of params) url.searchParams.set(name,value);
    } else if (url.pathname !== pagePath) {
      url.pathname = pagePath;
      url.searchParams.delete('reply');
      url.searchParams.delete('comments');
    }
    return url;
  }
  function locationChanged() {
    const url = normalizeURL(new URL(location.href));
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    if (lastRoute === url.href) return;
    lastRoute = url.href;
    load();
  }
  // Keep the decoded news artwork when opening a story and leave modified clicks native.
  root.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest('a[href]');
    if(!link||link.target||link.hasAttribute('download')||link.hasAttribute('data-topic-retry'))return;
    const url=new URL(link.href,location.href),current=new URL(location.href);
    const detail=newsPage ? /^\/news\/[1-9]\d{0,14}\/?$/ : /^\/forums\/topic\/[1-9]\d{0,14}\/?$/;
    if(url.origin!==current.origin || (url.pathname!==pagePath && !detail.test(url.pathname)))return;
    if([...url.searchParams.keys()].some(name=>!['design','reply','comments'].includes(name)))return;
    if(!url.searchParams.has('design') && current.searchParams.has('design'))url.searchParams.set('design',current.searchParams.get('design'));
    normalizeURL(url);
    event.preventDefault();
    if(url.href!==current.href){
      // An article opened from the archive should lead back to the same category.
      let state=null;
      if(newsPage&&current.hash==='#all-news'&&detail.test(url.pathname))state={fromNewsCategory:history.state?.newsCategory||'latest'};
      if(newsPage&&url.hash==='#all-news'&&history.state?.fromNewsCategory)state={newsCategory:history.state.fromNewsCategory};
      history.pushState(state,'',url);
    }
    locationChanged();
  });
  const backIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7M5 12h14"/></svg>';
  const back=(href=pagePath,label=newsPage?'All news':'All forums')=>`<a class="forum-back" href="${href}">${backIcon}<span>${esc(label)}</span></a>`;
  const releaseField=(value='')=>`<label>GitHub release URL (optional)<input name="releaseUrl" type="url" maxlength="2048" placeholder="https://github.com/owner/repo/releases/tag/v1.0" value="${esc(value)}"></label>`;
  const releaseLink=post=>post.category_id===4&&post.github_release_url?`<a class="news-github-link" href="${esc(post.github_release_url)}" target="_blank" rel="noopener noreferrer">Open on GitHub <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/></svg></a>`:'';
  const articleLink=post=>{
    const match=post.body.match(/\[([^\]]+)\]\(https:\/\/dragonballocg\.com(\/(?:decks|cards|rulebook)\/)\)/);
    return match?`<a href="${esc(match[2])}">${esc(match[1])} <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/></svg></a>`:'';
  };
  const {render:rich, plainMentions, topicPreview, NEWS_CATEGORIES}=window.DragonForumFormat;
  const newsField=(value='site-updates')=>`<label>News category<select name="newsCategory" required>
    ${Object.entries(NEWS_CATEGORIES).map(([key,label])=>`<option value="${key}"${key===value?' selected':''}>${esc(label)}</option>`).join('')}
  </select></label>`;
  function updatePreview(topic) {
    if (!document.head) return;
    const head=document.head;
    if (!topic && !head.querySelector('link[rel="canonical"],meta[name="robots"]')) return;
    for (const tag of head.querySelectorAll('link[rel="canonical"],meta[property^="og:"],meta[name="twitter:card"],meta[name="description"],meta[name="robots"]')) tag.remove();
    if (topic?.hidden) head.insertAdjacentHTML('beforeend','<meta name="robots" content="noindex">');
    else if (topic) {
      const path=(newsPage?'/news/':'/forums/topic/')+topic.id;
      head.insertAdjacentHTML('beforeend',topicPreview(topic,location.origin,path).head);
    } else if (newsPage) head.insertAdjacentHTML('beforeend','<meta name="description" content="News from Dragon Ball OCG.">');
  }
  let editorLoading;
  function openEditor(form) {
    if (!form) return;
    if (window.DragonForumEditor) { window.DragonForumEditor.attach(form); return; }
    if (!editorLoading) {
      editorLoading = new Promise((resolve,reject) => {
        const script=document.createElement('script');
        script.src='/forum/editor.js?v='+encodeURIComponent(new URL(forumURL).searchParams.get('v') || 'community');
        script.onload=resolve;
        script.onerror=()=>{ script.remove(); reject(new Error('Formatting tools could not load.')); };
        document.head.append(script);
      }).finally(()=>{ editorLoading=null; });
    }
    editorLoading.then(()=>{
      if (form.isConnected) window.DragonForumEditor.attach(form);
    }).catch(()=>{
      const status=form.querySelector('[data-status]');
      if (!form.isConnected || !status || status.querySelector('button')) return;
      status.textContent='Formatting tools could not load. ';
      const retry=document.createElement('button');
      retry.type='button'; retry.textContent='Try again';
      retry.onclick=()=>{status.textContent='';openEditor(form);};
      status.append(retry);
    });
  }
  root.addEventListener('focusin',event=>{
    const input=event.target;
    if(!input.matches('textarea[name="body"]'))return;
    if(input.form?.classList.contains('is-compact')){
      input.form.classList.remove('is-compact');
      input.removeAttribute('placeholder');
    }
    openEditor(input.form);
  });
  const removable=(post,d)=>d.isAdmin;
  const deleteButton=(post,d,kind)=>removable(post,d)?`<button type="button" class="forum-delete" data-delete="${kind}" data-id="${post.id}">Delete</button>`:'';
  const postActions=(post,d,kind)=>{
    if(newsPage && kind==='topic')return '';
    const report=d.canPost&&!d.topic.hidden&&!post.hidden?`<button type="button" data-report="${kind}" data-id="${post.id}">Report</button>`:'';
    const edit=post.can_edit?`<button type="button" data-edit="${kind}" data-id="${post.id}">Edit post</button>`:'';
    let manage='';
    if(d.isAdmin){
      manage=kind==='topic'?'<button type="button" id="manage-topic-toggle" aria-expanded="false" aria-controls="topic-management">Manage</button>':
        `<button type="button" data-reply="${post.id}" data-hidden="${post.hidden?0:1}">${post.hidden?'Restore':'Hide'}</button>`;
      manage+=deleteButton(post,d,kind);
    }
    return `<details class="forum-post-actions"><summary aria-label="Post actions" title="Post actions"><span class="forum-action-icon" aria-hidden="true"></span></summary>
      <div class="forum-action-menu" role="group" aria-label="Post actions">${report}<button type="button" data-share="${kind}" data-id="${post.id}">Share this post</button>${edit}${manage}</div></details>`;
  };
  const menuSelector='.forum-post-actions, .forum-sort';
  function closeMenus(except=null){root.querySelectorAll(menuSelector).forEach(menu=>{if(menu.open&&menu!==except)menu.open=false;});}
  document.addEventListener('click',event=>{
    const menu=event.target.closest(menuSelector);
    closeMenus(menu);
    if(menu&&event.target.closest('button')){menu.open=false;if(menu.contains(document.activeElement))menu.querySelector('summary').focus();}
  });
  root.addEventListener('keydown',event=>{
    const menu=event.target.closest(menuSelector);
    if(menu&&event.key==='Escape'){event.preventDefault();menu.open=false;menu.querySelector('summary').focus();}
  });
  document.addEventListener('focusin',event=>closeMenus(event.target.closest(menuSelector)));
  const focusPostActions=button=>button.closest('.forum-post-actions').querySelector('summary').focus();
  const editedNote=(post,kind)=>post.edited_at&&!post.edit_hidden&&!(kind==='topic'&&post.category_id===4)?`<p class="forum-edited-note">Edited <time datetime="${esc(post.edited_at)}">${esc(new Date(post.edited_at).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}))}</time></p>`:'';
  const badgeWidths = {Administrator: 1079, Moderator: 815, Member: 584};
  function roleBadge(member,{staffOnly=false}={}) {
    const name = Object.hasOwn(badgeWidths, member.member_group) ? member.member_group : 'Member';
    if(staffOnly && name==='Member')return '';
    const revision = name === 'Administrator' ? '20261229-teko' : '20261221-clean';
    return `<img class="forum-role-badge" src="/assets/news/forum-badges/${name.toLowerCase()}.webp?v=${revision}" alt="${name}" width="${badgeWidths[name]}" height="138">`;
  }
  const postHtml=(post,d,kind)=>`<article class="forum-post" id="${kind}-${post.id}"><header class="forum-post-bar"><a class="forum-post-bar-author" href="/forums/#member/${encodeURIComponent(post.member_id)}">${esc(post.author)}</a><div class="forum-post-meta"><span class="forum-post-date">${topicDate(post.created_at,'Posted ')}</span>${kind==='reply'&&post.hidden?'<span class="issue-badge">Hidden</span>':''}${postActions(post,d,kind)}</div></header><aside class="forum-post-author">${author(post,{avatarOnly:true})}<div class="forum-author-stats" data-author-stats="${esc(post.member_id)}">${stat('posts',post.post_count,'posts')}<span data-author-likes>${stat('likes',post.likes_received,'likes received')}</span></div>${roleBadge(post,{staffOnly:true})}</aside><div class="forum-post-main">${kind==='topic'?`${d.isAdmin?`<section id="topic-management" class="forum-management" hidden><h3>Manage discussion</h3><form id="moderate-topic" class="issue-form"><label>Category<select name="categoryId">${options(d.categories,post.category_id)}</select></label><div class="forum-controls">${['pinned','locked','hidden'].map(k=>`<label><input type="checkbox" name="${k}" ${post[k]?'checked':''}>${k[0].toUpperCase()+k.slice(1)}</label>`).join('')}</div>${status}<button class="forum-management-save">Save changes</button></form></section>`:''}`:''}<div class="forum-rich">${rich(post.body)}</div>${kind==='topic'?`<div data-release-link>${releaseLink(post)}</div>`:''}<div data-edited-note>${editedNote(post,kind)}</div>${socialFooter(post,d,kind)}</div></article>`;
  const postUrl=(kind,id,topicId)=>location.origin+'/forums/topic/'+topicId+(kind==='reply'?'?reply='+id:'');
  const quoteControls=(post,kind)=>`<div class="forum-quote-controls">
    <button type="button" data-multiquote="${kind}" data-id="${post.id}" aria-label="Select post by ${esc(post.author)} to quote" aria-pressed="false"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path class="quote-plus" d="M10 3v14M3 10h14"/><path class="quote-check" d="m3 10 4.5 4.5L17 5"/></g></svg></button>
    <button type="button" data-quote="${kind}" data-id="${post.id}"><svg viewBox="0 0 20 16" width="15" height="12" fill="currentColor" aria-hidden="true"><path d="M8 1C3.6 2.6 1 5.7 1 10v4h7V7H5c.3-1.9 1.6-3.3 3.8-4.2Zm10 0c-4.4 1.6-7 4.7-7 9v4h7V7h-3c.3-1.9 1.6-3.3 3.8-4.2Z"/></svg> Quote</button></div>`;
  const likeButton=(post,d,kind)=>`<button type="button" class="forum-like" data-like="${kind}" data-id="${post.id}" aria-pressed="${!!post.liked}" ${!d.canPost||d.myMemberId===post.member_id?'disabled':''} title="${!d.authenticated?'Sign in to like posts':d.myMemberId===post.member_id?'Likes received on your post':'Like this post'}"><svg class="forum-like-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 10v10H3V10h4Zm0 0 4-8a3 3 0 0 1 3 3v4h5a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 20H7"/></svg> <span data-like-label>${post.liked?'Liked':'Like'}</span> <span data-like-count>${post.like_count||0}</span></button>`;
  const socialFooter=(post,d,kind)=>`<footer class="forum-post-footer">${!newsPage&&canReply(d)?quoteControls(post,kind):''}${likeButton(post,d,kind)}</footer>`;
  function bindSocial(d){
    const find=(kind,id)=>kind==='topic'?d.topic:d.replies.find(r=>String(r.id)===String(id));
    root.querySelectorAll('[data-like]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const post=find(b.dataset.like,b.dataset.id),r=await api({},{action:'like',kind:b.dataset.like,id:post.id,liked:!post.liked});Object.assign(post,r);b.setAttribute('aria-pressed',String(r.liked));b.querySelector('[data-like-label]').textContent=r.liked?'Liked':'Like';b.querySelector('[data-like-count]').textContent=r.like_count;root.querySelectorAll('[data-author-stats]').forEach(stats=>{if(stats.dataset.authorStats===post.member_id)stats.querySelector('[data-author-likes]').innerHTML=stat('likes',r.likes_received,'likes received');});}catch(e){$('forum-error').textContent=e.message;}finally{b.disabled=false;}});
    root.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>openReport(b));
    root.querySelectorAll('[data-share]').forEach(button=>button.onclick=async()=>{
      const kind=button.dataset.share;
      const url=newsPage&&kind==='topic'?location.origin+'/news/'+d.topic.id:postUrl(kind,button.dataset.id,d.topic.id);
      const title=d.topic.title;
      if(!newsPage&&matchMedia('(max-width:700px)').matches){
        try{
          const {openShareSheet}=await import('./share-sheet.js?v='+encodeURIComponent(pageKey||'20261224-mobile-topics'));
          if(button.isConnected)openShareSheet({url,title,trigger:button});
          return;
        }catch{} // Keep native sharing usable when the mobile sheet cannot load.
      }
      try{
        if(navigator.share)await navigator.share({title,url});
        else if(navigator.clipboard){await navigator.clipboard.writeText(url);button.textContent='Link copied';}
        else window.prompt('Copy this post link',url);
      }catch(e){if(e.name!=='AbortError')window.prompt('Copy this post link',url);}
    });
  }
  function openReport(button){
    const trigger=button.closest('details').querySelector('summary');
    const dialog=document.createElement('dialog');
    dialog.className='forum-dialog forum-report-dialog';
    dialog.setAttribute('aria-labelledby','report-title');
    dialog.innerHTML=`<form>
      <header><h2 id="report-title">Report</h2><button type="button" data-close aria-label="Close report">×</button></header>
      <div class="forum-report-fields"><div class="forum-report-input">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.8 8.3 10 10 0 0 1-4-.9L3 21l1.6-4.5A7.6 7.6 0 0 1 3 11.5a9 8.3 0 0 1 18 0Z"/></svg>
        <textarea aria-label="Report message (optional)" name="message" rows="2" maxlength="1000" placeholder="Optionally enter a message with your report."></textarea></div>
        <p data-status class="issue-error" role="alert" tabindex="-1"></p></div>
      <footer><button type="submit">Submit Report</button></footer></form>`;
    root.append(dialog);
    const form=dialog.querySelector('form');
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.onclose=()=>{dialog.remove();if(trigger.isConnected)trigger.focus();};
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    bindPost(form,f=>({action:'report',kind:button.dataset.report,id:button.dataset.id,message:f.message}),()=>{
      dialog.querySelector('.forum-report-fields').innerHTML='<p role="status">Your report was sent to the moderation team.</p>';
      const done=document.createElement('button');
      done.type='button';done.textContent='Done';done.onclick=()=>dialog.close();
      form.querySelector('footer').replaceChildren(done);done.focus();
    });
    dialog.showModal();
  }
  function bindDeletes(d){root.querySelectorAll('[data-delete]').forEach(button=>button.onclick=async()=>{
    const kind=button.dataset.delete;
    if(!confirm(kind==='topic'?'Delete this discussion and all its replies? This cannot be undone.':'Delete this reply? This cannot be undone.'))return;
    button.disabled=true;
    try{await api({},{action:kind+'Delete',id:button.dataset.id});if(kind==='topic')location.assign(newsPage?'/':'/forums/#list?category='+d.topic.category_id);else await load();}catch(e){$('forum-error').textContent=e.message;$('forum-error').focus();button.disabled=false;}
  });}
  function bindEdits(d){root.querySelectorAll('[data-edit]').forEach(button=>button.onclick=()=>{
    const kind=button.dataset.edit,post=kind==='topic'?d.topic:d.replies.find(r=>String(r.id)===button.dataset.id);
    if(!post)return;
    const panel=button.closest('article').querySelector('.forum-post-main,.news-comment-body');if(panel.querySelector('.forum-edit-form'))return;
    const body=panel.querySelector('.forum-rich');body.hidden=true;button.hidden=true;
    const form=document.createElement('form');form.className='issue-form forum-edit-form';
    form.innerHTML=`${kind==='topic'?`<label class="forum-title-field">Title<input name="title" minlength="5" maxlength="160" required value="${esc(post.title)}"></label>`:''}<label>Message<textarea name="body" minlength="2" maxlength="10000" rows="8" required>${esc(post.body)}</textarea></label>${kind==='topic'&&d.isAdmin&&post.category_id===4?newsField(post.news_category ?? 'site-updates')+releaseField(post.github_release_url):''}${d.isStaff&&!(kind==='topic'&&post.category_id===4)?'<label class="forum-hide-edit"><input type="checkbox" name="hideEdit">Hide the “Edited” note for this change</label>':''}${status}<div class="issue-form-actions"><button type="button" data-cancel-edit>Cancel</button><button class="issue-primary">Save changes</button></div>`;
    body.after(form);openEditor(form);form.querySelector('[name=body]').focus();
    form.querySelector('[data-cancel-edit]').onclick=()=>{form.remove();body.hidden=false;button.hidden=false;focusPostActions(button);};
    bindPost(form,f=>({...f,hideEdit:f.hideEdit==='on',action:kind+'Edit',id:post.id}),async result=>{
      Object.assign(post,Object.fromEntries(new FormData(form)),{edited_at:result.edited_at,edit_hidden:result.edit_hidden});
      if(result.body!==undefined)post.body=result.body;
      panel.querySelector('[data-edited-note]').innerHTML=editedNote(post,kind);
      if(kind==='topic'&&d.isAdmin&&post.category_id===4){post.news_category=post.newsCategory;post.github_release_url=post.releaseUrl;panel.querySelector('[data-release-link]').innerHTML=releaseLink(post);}
      body.innerHTML=rich(post.body);body.hidden=false;form.remove();button.hidden=false;
      if(kind==='topic'){updatePreview(post);root.querySelector('.forum-topic-name').textContent=post.title;if(!newsPage)root.querySelector('.forum-breadcrumbs [aria-current=page]').textContent=post.title;document.title=post.title+(newsPage?' | News':' | Forums')+' | Dragon Ball OCG';}
      const saved=document.createElement('p');saved.className='issue-note';saved.setAttribute('role','status');saved.textContent='Changes saved.';panel.querySelector('[data-edit-saved]')?.remove();saved.dataset.editSaved='1';body.after(saved);focusPostActions(button);
    });
  });}
  const searchIcon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
  function forumNavigation(d,category=null,title='',section=d.section){
    const forum=category&&(d.categories||[]).find(c=>c.id===category.id)||category;
    section=section||(d.sections||[]).find(s=>s.id===forum?.section_id);
    const crumbs=[{name:'Home',href:'/forums/'}];
    if(section)crumbs.push({name:section.name,href:'/forums/#section/'+section.id});
    const parent=forum?.parent_id&&d.categories.find(c=>c.id===forum.parent_id);
    if(parent)crumbs.push({name:parent.name,href:'/forums/#list?category='+parent.id});
    if(forum)crumbs.push({name:forum.name,href:'/forums/#list?category='+forum.id});
    if(title)crumbs.push({name:title});
    return `${!d.authenticated?`<p class="issue-note forum-sign-in-note">${note(d)}</p>`:''}<div class="forum-navigation-row"><nav class="forum-breadcrumbs" aria-label="Forum breadcrumb">${crumbs.map((c,i)=>`${i?'<span aria-hidden="true">&gt;</span>':''}${i===crumbs.length-1?`<span aria-current="page">${esc(c.name)}</span>`:`<a href="${c.href}">${esc(c.name)}</a>`}`).join('')}</nav><button type="button" class="forum-search-toggle" aria-label="Search forums" aria-haspopup="dialog">${searchIcon}</button></div>`;
  }
  function bindForumSearch(d,categoryId=''){
    root.querySelector('.forum-search-toggle')?.addEventListener('click',()=>{
      document.getElementById('forum-search-dialog')?.remove();
      const dialog=document.createElement('dialog');dialog.id='forum-search-dialog';
      const {params}=readRoute(location);
      dialog.innerHTML=`<form class="forum-popup-search"><div class="forum-search-heading"><h2>Search forums</h2><button type="button" data-close-search class="site-close" aria-label="Close search"><svg class="site-close-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m4 4 16 16M20 4 4 20"/></svg></button></div><div class="forum-search-fields"><label><span class="forum-sr-only">Search titles</span><input name="q" type="search" maxlength="100" placeholder="Search titles…" value="${esc(params.get('q'))}"></label><label><span class="forum-sr-only">Forum</span><select name="category"><option value="">All forums</option>${options(d.categories||[],categoryId)}</select></label><button type="submit" aria-label="Search">${searchIcon}</button></div></form>`;
      document.body.append(dialog);const opener=root.querySelector('.forum-search-toggle');
      dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus();});
      dialog.querySelector('[data-close-search]').onclick=()=>dialog.close();
      dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
      dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const query=new URLSearchParams(new FormData(e.currentTarget));if(!query.get('category'))query.delete('category');dialog.close();location.hash='list?'+query;};
      dialog.showModal();dialog.querySelector('input').focus();
    });
  }
  function newTopicButton(d,category){
    return `<button id="new-topic" class="forum-start-topic" ${!d.authenticated?'hidden':''} ${canWrite(d)&&(!category||!category.archived&&(!category.read_only||d.isAdmin))?'':'disabled'}>Start New Topic</button>`;
  }
  const forumName=(c,childActivity=false)=>esc(c.name)+(c.has_new||childActivity?'&nbsp;<span class="latest-new">New</span>':'');
  function subforums(categories,parentId){
    const children=categories.filter(c=>c.parent_id===parentId);
    if(!children.length)return '';
    return `<nav class="issue-results forum-subforums" aria-label="Subforums">${children.map(c=>`
      <a class="issue-row forum-subforum" href="#list?category=${c.id}">
        <img src="/favicon.svg?v=20261029-optical-star" width="34" height="34" alt="">
        <span class="issue-row-main"><strong>${forumName(c)}</strong>${c.archived?' <span class="issue-badge">Archived</span>':''}
          ${c.description?`<span class="issue-note">${esc(c.description)}</span>`:''}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
      </a>`).join('')}</nav>`;
  }
  function forumHeader(d,category,title,description){
    const newTopic=newTopicButton(d,category);
    const followCategory=category?`<button type="button" id="follow-category" aria-pressed="${!!d.categoryFollow?.following}" ${!d.canPost?'disabled':''} title="Follow this forum to get notifications for new topics">${followIcon}<span data-follow-label>${d.categoryFollow?.following?'Following':'Follow'}</span><span class="forum-follow-count">${d.categoryFollow?.follower_count||0}</span></button>`:'';
    return `<header class="issue-card forum-list-heading"><div class="forum-list-title-row"><h2>${esc(title)}</h2>${category?followCategory:newTopic}</div>${description?`<p>${esc(description)}</p>`:''}${category?`${subforums(d.categories,category.id)}<div class="forum-category-follow-row">${newTopic}</div>`:''}</header>`;
  }
  const memberStatistics=d=>`<section class="issue-results forum-member-statistics" aria-labelledby="member-statistics-heading"><div class="forum-section-title"><h2 id="member-statistics-heading">Member Statistics</h2></div><div class="forum-member-statistics-body"><dl class="forum-community-totals">${[['members','Total Members'],['topics','Topics'],['posts','Posts']].map(([key,label])=>`<div><dt>${label}</dt><dd>${(Number(d.stats?.[key])||0).toLocaleString()}</dd></div>`).join('')}</dl><div class="forum-newest-member">${d.newestMember?`<a class="forum-newest-avatar" href="#member/${encodeURIComponent(d.newestMember.member_id)}" aria-label="${esc(d.newestMember.author)}">${window.DragonIssueMedia.avatar(d.newestMember.author,d.newestMember.avatar_url,d.newestMember.avatar_color)}</a><div><p class="forum-newest-label">Newest Member</p><a class="forum-newest-name" href="#member/${encodeURIComponent(d.newestMember.member_id)}">${esc(d.newestMember.author)}</a><p class="issue-note">Joined <time datetime="${esc(d.newestMember.created_at)}">${date(d.newestMember.created_at)}</time></p></div>`:'<p class="issue-note">No members yet.</p>'}</div></div></section>`;
  const categoryRow=(c,childActivity)=>`<article class="forum-category"><div class="forum-category-icon" aria-hidden="true"><img src="/favicon.svg?v=20261029-optical-star" width="36" height="36" alt=""></div><div class="forum-category-main"><h3><a href="#list?category=${c.id}">${forumName(c,childActivity)}</a>${c.archived?' <span class="issue-badge">Archived</span>':''}</h3><p>${esc(c.description)}</p></div><div class="forum-category-count"><strong>${c.topic_count+c.reply_count}</strong><span>posts</span></div>${c.latest_id?`<div class="forum-latest forum-category-activity"><a href="/forums/topic/${c.latest_id}" title="${esc(c.latest_title)}">${esc(c.latest_title)}</a><span>${date(c.latest_at)}</span></div>`:'<span class="issue-note forum-category-activity">No discussions yet</span>'}</article>`;
  function categoriesView(d){
    const activeParents=new Set(d.categories.filter(c=>c.parent_id&&c.has_new).map(c=>c.parent_id));
    const groups=d.section?[d.section]:(d.sections||[{id:1,name:'Dragon Ball OCG'}]);
    if(d.section)document.title=d.section.name+' | Forums | Dragon Ball OCG';
    const heading=d.section||!pageActions?forumHeader(d,null,d.section?.name||'Forums',d.section?.description):'';
    if(!d.section&&pageActions)pageActions.innerHTML=newTopicButton(d);
    root.innerHTML=`${forumNavigation(d)}${heading}${d.authenticated&&note(d)?`<p class="issue-note">${note(d)}</p>`:''}<div id="forum-list" class="forum-sections">${groups.map(section=>{
      const forums=d.categories.filter(c=>!c.parent_id&&(c.section_id||1)===section.id);
      return `<section class="issue-results forum-group" aria-label="${esc(section.name)}">${d.section?'':`<div class="forum-section-title"><h2><a class="forum-section-link" href="#section/${section.id}">${esc(section.name)}</a></h2>${section.description?`<p class="forum-section-description">${esc(section.description)}</p>`:''}</div>`}${forums.map(c=>categoryRow(c,activeParents.has(c.id))).join('')||'<p class="forum-section-empty issue-note">No forums in this section yet.</p>'}</section>`;
    }).join('')}</div>${d.section?'':memberStatistics(d)}`;
    $('new-topic').onclick=()=>newTopic(d);bindForumSearch(d);
  }
  const options=(cats,value,filter=false,admin=false)=>cats.filter(c=>!filter||(!c.archived&&(c.id!==4&&!c.read_only||admin))).map(c=>`<option value="${c.id}" ${Number(value)===c.id?'selected':''}>${esc(c.name)}${c.archived?' (archived)':''}</option>`).join('');
  const pager=(data,link)=>{
    if(!data.totalPages)return `<nav class="issue-pagination" aria-label="Discussion pages">${data.page>1?`<a href="${link(data.page-1)}">← Previous</a>`:''}<span>Page ${data.page}</span>${data.hasMore?`<a href="${link(data.page+1)}">Next →</a>`:''}</nav>`;
    if(data.totalPages<=1)return '';
    const current=data.page,total=data.totalPages,start=Math.max(1,Math.min(current-2,total-5));
    const mobileStart=Math.max(1,Math.min(current-1,total-2));
    const pageLink=(p,label,description,style='')=>`<a href="${esc(link(p))}" aria-label="${description}"${style?` class="${style}"`:''}${p===current?' aria-current="page"':''}>${label}</a>`;
    const numbers=Array.from({length:Math.min(6,total)},(_,i)=>{
      const p=start+i;
      return pageLink(p,p,'Page '+p,p<mobileStart||p>mobileStart+2?'forum-page-extra':'');
    });
    const previous=current>1?pageLink(1,'«','First page','forum-page-end')+pageLink(current-1,'<span>Previous</span>','Previous page','forum-page-prev'):'';
    const next=current<total?pageLink(current+1,'<span>Next</span>','Next page','forum-page-next')+pageLink(total,'»','Last page','forum-page-end'):'';
    return `<nav class="forum-pagination" aria-label="Topic pages">
      <div class="forum-page-links">${previous}${numbers.join('')}${next}</div>
      <label class="forum-page-select"><span>Page ${current} of ${total}</span><select aria-label="Go to topic page">${Array.from({length:total},(_,i)=>`<option value="${esc(link(i+1))}" ${i+1===current?'selected':''}>Page ${i+1} of ${total}</option>`).join('')}</select></label>
    </nav>`;
  };
  root.addEventListener('change',event=>{if(event.target.matches('.forum-page-select select'))location.hash=event.target.value;});
  const status='<p data-status class="issue-error" role="alert" tabindex="-1"></p>';
  const canWrite=d=>d.canPost&&(d.postingOpen||d.isAdmin);
  const note=d=>!d.authenticated?`<a href="/account/?next=${encodeURIComponent(location.pathname+location.search+location.hash)}">Sign in</a> to join the conversation.`:!d.canPost?'Posting is disabled for your account.':!d.postingOpen?'The forum is temporarily read-only.':'';
  function bindPost(form,data,success,settled){
    form?.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!form.reportValidity()||form.dataset.busy)return;
      await submit(form,async()=>{
        const result=await api({},data(Object.fromEntries(new FormData(form))));
        await success(result);
      });
      settled?.();
    });
  }
  function newTopic(d){
    if($('new-topic-form'))return;
    const categoryId=newsPage?d.announcementsCategoryId:d.selectedCategory;
    if(!categoryId){
      if($('choose-topic-category'))return;
      const chooser=document.createElement('section');chooser.id='choose-topic-category';chooser.className='issue-card';chooser.innerHTML='<h2>Choose a category</h2><div class="forum-category-choices">'+d.categories.filter(c=>!c.archived&&(!c.read_only||d.isAdmin)).map(c=>`<a href="#list?category=${c.id}&new=1">${esc(c.name)}</a>`).join('')+'</div>';$('forum-list').before(chooser);return;
    }

    const section=document.createElement('section');section.className='issue-card';section.innerHTML=`<form id="new-topic-form" class="issue-form"><h2>${newsPage?'Publish news':'New discussion'}</h2><input type="hidden" name="categoryId" value="${categoryId}"><label class="forum-title-field">Title<input name="title" minlength="5" maxlength="160" required placeholder="What would you like to discuss?"></label><label>Message<textarea name="body" minlength="2" maxlength="10000" rows="6" required></textarea></label>${d.isAdmin&&Number(categoryId)===4?newsField()+releaseField():''}<p class="issue-note">${Number(categoryId)===4?'Announcements are visible to everyone. Only administrators can start topics here.':'Posts are public; keep passwords and API keys private.'}</p>${status}<div class="issue-form-actions"><button type="button" id="cancel-topic">Cancel</button><button class="issue-primary">Submit Post</button></div></form>`;
    $('forum-list').before(section);$('cancel-topic').onclick=()=>section.remove();openEditor($('new-topic-form'));section.querySelector('[name=title]').focus();
    bindPost($('new-topic-form'),f=>({...f,action:newsPage?'news':'topic'}),r=>{location.hash='topic/'+r.id;});
  }
  const topicSorts=[
    ['updated','Recently Updated','Last post date'],['title','Title','Title'],
    ['start','Start Date','Start date'],['views','Most Viewed','Views'],
    ['helpful','Most Helpful','Topic likes'],['replies','Most Replies','Replies']
  ];
  const customSort=params=>['direction','filter','lastReply'].some(key=>params.has(key));
  function sortLink(params,settings){
    const query=new URLSearchParams(params);
    for(const key of ['page','new','sort','direction','filter','lastReply'])query.delete(key);
    for(const [key,value] of Object.entries(settings))query.set(key,value);
    return '#list?'+query;
  }
  function topicToolbar(d,category,params,pages){
    const selected=customSort(params)?'custom':params.get('sort')||'updated';
    const check='<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 4.5 4.5L17 5"/></svg>';
    const label=check+'<span aria-live="polite">Mark forum as read</span>';
    const mark=d.authenticated
      ? `<button type="button" class="forum-mark-read" title="Mark every topic in this forum as read">${label}</button>`
      : `<a class="forum-mark-read" href="/account/?next=${encodeURIComponent(location.pathname+location.search+location.hash)}" title="Sign in to mark this forum as read">${label}</a>`;
    const choices=[...topicSorts,['custom','Custom']].map(([value,name])=>`
      <button type="button" data-sort="${value}" aria-pressed="${value===selected}"${value==='custom'?' aria-haspopup="dialog"':''}>
        ${value===selected?check:'<span aria-hidden="true"></span>'}${name}
      </button>`).join('');
    return `<div class="forum-topic-toolbar">
      ${pages}
      <div class="forum-topic-tools">
        ${category?mark:''}
        <details class="forum-sort"><summary>Sort By</summary>
          <div class="forum-sort-options" role="group" aria-label="Sort topics">${choices}</div>
        </details>
      </div>
    </div>`;
  }
  function openCustomSort(d,params,trigger){
    const dialog=document.createElement('dialog');
    dialog.className='forum-dialog forum-sort-dialog';
    dialog.setAttribute('aria-labelledby','forum-sort-title');
    const field=(label,key,choices)=>`<label>${label}<select name="${key}">${choices.map(([value,name,disabled])=>
      `<option value="${value}"${disabled?' disabled':''}${params.get(key)===value?' selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
    const filters=[['all','All'],['unanswered','Topics with no replies']];
    if(d.authenticated)filters.push(['unread','Unread topics'],['mine','Topics I started'],['participated','Topics I posted in'],['followed','Topics I follow']);
    const ranges=[['any','Anytime'],['today','Today'],...[5,7,10,15,20,25,30,60,90].map(n=>[String(n),'Last '+n+' Days'])];
    if(d.authenticated)ranges.push(['login',d.lastLogin?'My Last Login ('+date(d.lastLogin)+')':'My Last Login',!d.lastLogin]);
    dialog.innerHTML=`<form>
      <header><h2 id="forum-sort-title">Custom Sort</h2><button type="button" data-close aria-label="Close custom sort">×</button></header>
      ${field('Filter','filter',filters)}
      ${field('Sort By','sort',topicSorts.map(([key,,name])=>[key,name]))}
      ${field('Sort Direction','direction',[['desc','Descending'],['asc','Ascending']])}
      ${field('Last Reply','lastReply',ranges)}
      <footer><button type="submit">Search</button></footer>
    </form>`;
    const form=dialog.querySelector('form'),{sort,direction}=form.elements;
    function updateDirection(){
      const [down,up]=sort.value==='title'?['Z to A','A to Z']:
        ['updated','start'].includes(sort.value)?['newest first','oldest first']:['highest first','lowest first'];
      direction.options[0].textContent='Descending ('+down+')';
      direction.options[1].textContent='Ascending ('+up+')';
    }
    if(!params.has('direction')&&sort.value==='title')direction.value='asc';
    sort.onchange=updateDirection;
    updateDirection();
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.onclick=event=>{if(event.target===dialog)dialog.close();};
    dialog.onclose=()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
    form.onsubmit=event=>{
      event.preventDefault();
      dialog.close();
      location.hash=sortLink(params,Object.fromEntries(new FormData(form)));
    };
    root.append(dialog);
    dialog.showModal();
  }
  function bindTopicToolbar(d,category,params){
    const menu=root.querySelector('.forum-sort');
    if(!menu)return;
    menu.ontoggle=()=>{
      if(menu.open)menu.querySelector('.forum-sort-options').scrollIntoView({block:'nearest'});
    };
    menu.querySelector('.forum-sort-options').onclick=event=>{
      const choice=event.target.closest('[data-sort]');
      if(!choice)return;
      const sort=choice.dataset.sort;
      if(sort==='custom')openCustomSort(d,params,menu.querySelector('summary'));
      else location.hash=sortLink(params,{sort});
    };
    const mark=root.querySelector('button.forum-mark-read');
    if(mark)mark.onclick=async()=>{
      mark.disabled=true;
      const current=version;
      try{
        await api({},{action:'markForumRead',id:category.id});
        if(current!==version)return;
        if(params.get('filter')==='unread'){
          await load();
          if(version!==current+1)return;
        }
        else root.querySelectorAll('.forum-unread').forEach(dot=>dot.remove());
        const button=root.querySelector('button.forum-mark-read');
        if(button){
          button.querySelector('span').textContent='Forum marked as read';
          button.removeAttribute('title');
          button.disabled=true;
        }
      }catch(e){
        if(mark.isConnected){mark.disabled=false;$('forum-error').textContent=e.message;$('forum-error').focus();}
      }
    };
  }
  function listView(d,params){
    const category=d.categories.find(c=>c.id===Number(params.get('category')));d.selectedCategory=category?.id;
    const previousToolbar=root.querySelector('.forum-topic-toolbar');
    const fromBottom=previousToolbar&&previousToolbar.getBoundingClientRect().bottom<0;
    const pageParams=new URLSearchParams(params);
    pageParams.delete('new');
    const link=p=>(d.followingView?'#followed?':'#list?')+new URLSearchParams({...Object.fromEntries(pageParams),page:p});
    const pages=d.totalPages>1?pager(d,link):'';
    const title=d.followingView?'Followed topics':category?.name||'All topics';
    const toolbar=d.followingView?'':topicToolbar(d,category,params,pages);
    const topics=!d.topics.length&&customSort(params)
      ?`<div class="issue-empty">No topics match these filters. <a href="${esc(sortLink(params,{sort:'updated'}))}">Clear filters</a></div>`
      :rows(d.topics);
    root.innerHTML=`${forumNavigation(d,category,category?'':title)}${forumHeader(d,category,title,d.followingView?'Topics you follow, including topics in followed forums.':category?.description||'The latest conversations from every category.')}${d.authenticated&&note(d)?`<p class="issue-note">${note(d)}</p>`:''}${params.get('q')?`<p class="issue-note">Search results for “${esc(params.get('q'))}”</p>`:''}
      <div id="forum-list" class="issue-results forum-topic-list">${toolbar}${topics}</div>${pages}`;
    if(toolbar){
      bindTopicToolbar(d,category,params);
      if(fromBottom)root.querySelector('.forum-topic-toolbar').scrollIntoView({block:'start'});
    }
    bindForumSearch(d,category?.id||'');$('new-topic').onclick=()=>newTopic(d);if(params.get('new')==='1'&&canWrite(d)&&(!category||!category.archived&&(!category.read_only||d.isAdmin)))newTopic(d);
    if(category)$('follow-category').onclick=async()=>{
      const b=$('follow-category');
      b.disabled=true;
      try{
        const result=await api({},{action:'categoryFollow',id:category.id,following:!d.categoryFollow?.following});
        if(!b.isConnected)return;
        if(params.get('filter')==='followed')return load();
        d.categoryFollow=result;
        b.setAttribute('aria-pressed',String(result.following));
        b.querySelector('[data-follow-label]').textContent=result.following?'Following':'Follow';
        b.querySelector('.forum-follow-count').textContent=result.follower_count;
      }catch(e){if(b.isConnected)$('forum-error').textContent=e.message;}
      finally{b.disabled=false;}
    };

  }
  function replyHtml(r,d){
    if(!newsPage)return postHtml(r,d,'reply');
    return `<article class="news-comment" id="reply-${r.id}">
      ${window.DragonIssueMedia.avatar(r.author,r.avatar_url,r.avatar_color)}
      <div class="news-comment-info">
        <a href="/forums/#member/${encodeURIComponent(r.member_id)}">${esc(r.author)}</a>
        <time datetime="${esc(r.created_at)}">${date(r.created_at)}</time>
        ${r.hidden?'<span class="issue-badge">Hidden</span>':''}
      </div>
      <div class="news-comment-actions">
        ${likeButton(r,d,'reply')}
        ${postActions(r,d,'reply')}
      </div>
      <div class="news-comment-body">
        <div class="forum-rich">${rich(r.body)}</div>
        <div data-edited-note>${editedNote(r,'reply')}</div>
      </div>
    </article>`;
  }
  function bindModeration(){root.querySelectorAll('[data-reply]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api({},{action:'replyModerate',id:b.dataset.reply,hidden:b.dataset.hidden==='1'});await load();}catch(e){$('forum-error').textContent=e.message;b.disabled=false;}});}
  const canReply=d=>canWrite(d)&&(!d.topic.locked||d.isAdmin)&&!d.topic.hidden;
  function discussionHtml(d,params){
    const t=d.topic;
    const heading=newsPage?`<h2 id="discussion-heading">Comments <span class="issue-badge">${t.reply_count}</span></h2>`:'';
    let composer='';
    if(canReply(d)){
      const label=newsPage?'Add a comment':'Add a reply';
      composer=`<form id="reply-form" class="issue-form forum-reply-form is-compact" aria-label="${newsPage?'Comment editor':'Reply editor'}">
        <div class="forum-reply-avatar" aria-hidden="true">${window.DragonIssueMedia.avatar(d.replyAuthor?.author,d.replyAuthor?.avatar_url)}</div>
        <div class="forum-reply-field">
          <svg class="forum-reply-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-9 8.5 10 10 0 0 1-4.5-1L3 20.5l1.4-4.3A8 8 0 0 1 3 11.5a9 9 0 0 1 18 0Z"/></svg>
          ${newsPage?'':'<div class="forum-quoted-posts forum-rich"></div>'}
          <textarea id="reply-body" placeholder="Reply to this topic…" aria-label="${label}" name="body" minlength="2" maxlength="10000" rows="8" required></textarea>
        </div>
        ${status}
        ${newsPage?'':`<div class="forum-multiquote-tray" hidden>
          <button type="button" data-insert-quotes>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 3C4.6 3 1 5.9 1 9.5c0 1.8.9 3.4 2.4 4.6L2 18l5-2.2 2 .2c4.4 0 8-2.9 8-6.5S13.4 3 9 3Z"/><path d="M18.6 9.1c.4 4.9-4.3 8.5-9.5 8.5A8.6 8.6 0 0 0 15 20l2.2-.2L22 22l-1.4-3.9c4-3.2 2.7-7.3-2-9Z"/></svg>
            <span data-quote-count aria-live="polite">Quote selected posts</span>
          </button>
          <button type="button" data-clear-quotes aria-label="Clear quote selection">
            <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </div>`}
        <div class="forum-reply-actions">
          <label class="forum-reply-follow"><input type="checkbox" role="switch" id="reply-follow" ${t.following?'checked':''}>Follow topic</label>
          <button type="submit" class="forum-reply-submit" disabled>${newsPage?'Post Comment':'Submit Reply'}</button>
        </div>
      </form>`;
    }else if(t.hidden||t.locked||d.authenticated||newsPage||params.has('comments')){
      composer=`<p class="issue-note">${t.hidden?'This discussion is hidden.':t.locked?'This discussion is locked.':note(d)}</p>`;
    }
    return `${heading}
      <div id="forum-replies">${d.replies.map(r=>replyHtml(r,d)).join('')||(newsPage?'<p class="discussion-empty">No comments yet.</p>':'')}</div>
      <button type="button" id="more-replies" ${d.hasMore?'':'hidden'}>${newsPage?'Load more comments':'Load more replies'}</button>
      ${composer}`;
  }
  const topicIcon=path=>`<svg class="topic-action-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const shareIcon=topicIcon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-3.8m-6 6.8 6 3.8"/>');
  const followIcon=topicIcon('<path d="M12 2v2m6 6a6 6 0 0 0-12 0c0 4-1 6-2 7h16c-1-1-2-3-2-7ZM10 20q2 3 4 0"/>');
  function topicDate(value,prefix=''){
    const full=date(value);
    if(newsPage)return `<time datetime="${esc(value)}">${prefix}${full}</time>`;
    const posted=new Date(value);
    const short=posted.toLocaleDateString(undefined,{month:'short',day:'numeric',
      year:posted.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
    return `<time datetime="${esc(value)}" title="${full}"><span class="topic-full-date">${prefix}${full}</span><span class="mobile-topic-only">${short}</span></time>`;
  }
  function topicView(d,params){
    const t=d.topic;document.title=t.title+(newsPage?' | News':' | Forums')+' | Dragon Ball OCG';
    const replyLabel=newsPage?'Reply':'Reply to this topic';
    const signIn='/account/?next='+encodeURIComponent(location.pathname+location.search+location.hash);
    const guestReply=!newsPage&&!d.authenticated&&!t.hidden&&!t.locked&&d.postingOpen;
    const share=newsPage?'':`<button type="button" class="mobile-topic-only" data-share="topic" data-id="${t.id}" aria-haspopup="dialog">${shareIcon}Share</button>`;
    root.innerHTML=`${newsPage?`<nav class="forum-breadcrumbs" aria-label="Discussion navigation">${back()}<span aria-hidden="true">/</span><a href="${newsPage?'/forums/topic/'+t.id:'#list?category='+t.category_id}">${newsPage?'View in Announcements':esc(t.category_name)}</a></nav>`:forumNavigation(d,{id:t.category_id,name:t.category_name},t.title)}<div class="topic-header-wrap"><header class="forum-topic-heading"><div class="forum-topic-title"><h2 class="forum-topic-name">${esc(t.title)}</h2><div class="issue-meta">${flags(t)}</div></div><div class="forum-topic-details"><div class="forum-topic-byline">${window.DragonIssueMedia.avatar(t.author,t.avatar_url,t.avatar_color)}<div class="forum-topic-author-info"><span class="forum-topic-author-line"><a href="/forums/#member/${encodeURIComponent(t.member_id)}">${esc(t.author)}</a></span><span class="forum-topic-date">${topicDate(t.created_at)} in <a href="/forums/#list?category=${t.category_id}">${esc(t.category_name)}</a></span></div></div></div></header>
      <div class="forum-topic-reply-row">
        <div class="forum-topic-shortcuts">${share}<button type="button" id="follow-topic" aria-pressed="${!!t.following}" ${!d.canPost||t.hidden?'disabled':''} title="${d.authenticated?'See new replies in your followed topics':'Sign in to follow this topic'}">${newsPage?'':followIcon}<span data-follow-label>${t.following?'Following':'Follow'}</span><span class="forum-follow-count">${t.follower_count||0}</span></button></div>
        ${canReply(d)?`<button type="button" class="forum-reply-shortcut" id="jump-to-reply">${replyLabel}</button>`:guestReply?`<a href="${signIn}" class="forum-reply-shortcut mobile-topic-only">Sign in to reply</a>`:''}
      </div></div>
      ${postHtml(t,d,'topic')}${discussionHtml(d,params)}`;
    if(t.deck&&!newsPage){
      const body=$('topic-'+t.id).querySelector('.forum-rich');
      const view=document.createElement('a');
      view.href='/decks/shared.html?id='+encodeURIComponent(t.deck.share_id);
      view.textContent='View deck';
      view.className='deck-text-link';
      if(t.deck.format)body.append(' · '+t.deck.format);
      body.append(' · ',view);
      import('/decks/presentation.js?v=20261228-formats').then(async({forumDeck})=>{
        await window.DragonSession?.ready;
        if(body.isConnected)body.replaceChildren(forumDeck(t.deck));
      }).catch(()=>{}); // The plain link still works if the enhanced list cannot load.
    }
    if(!newsPage)bindForumSearch(d,t.category_id);
    if($('manage-topic-toggle'))$('manage-topic-toggle').onclick=()=>{const panel=$('topic-management');panel.hidden=!panel.hidden;$('manage-topic-toggle').setAttribute('aria-expanded',String(!panel.hidden));};
    if($('jump-to-reply'))$('jump-to-reply').onclick=e=>{e.preventDefault();$('reply-form').scrollIntoView({block:'center',behavior:'smooth'});$('reply-form').querySelector('textarea').focus();};
    bindPost($('moderate-topic'),f=>({action:'topicModerate',id:t.id,categoryId:f.categoryId,pinned:f.pinned==='on',locked:f.locked==='on',hidden:f.hidden==='on'}),load);
    bindDiscussion(d,params);
  }
  function bindTopicFollow(topic){
    const top=$('follow-topic'),toggle=$('reply-follow');
    async function setFollowing(following){
      if(top)top.disabled=true;
      if(toggle)toggle.disabled=true;
      try{
        const result=await api({},{action:'follow',id:topic.id,following});
        Object.assign(topic,result);
        if(top){
          top.setAttribute('aria-pressed',String(result.following));
          top.querySelector('[data-follow-label]').textContent=result.following?'Following':'Follow';
          top.querySelector('.forum-follow-count').textContent=result.follower_count;
        }
      }catch(error){
        if(top?.isConnected||toggle?.isConnected)$('forum-error').textContent=error.message;
      }finally{
        if(top)top.disabled=false;
        if(toggle){
          toggle.defaultChecked=toggle.checked=!!topic.following;
          toggle.disabled=false;
        }
      }
    }
    if(top)top.onclick=()=>setFollowing(!topic.following);
    if(toggle)toggle.onchange=()=>setFollowing(toggle.checked);
  }
  function bindQuoting(form,d,updateSubmit){
    const selected=new Map(), included=new Map();
    const input=form.elements.body, tray=form.querySelector('.forum-multiquote-tray');
    const insert=tray.querySelector('[data-insert-quotes]'), cards=form.querySelector('.forum-quoted-posts');
    const countLabel=insert.querySelector('[data-quote-count]')||insert;
    const status=form.querySelector('[data-status]');
    const minLength=input.minLength;
    const message=(draft=input.value)=>[...included.values(),draft].filter(Boolean).join('\n\n');
    function updateSelection(){
      tray.hidden=!selected.size;
      countLabel.textContent='Quote '+selected.size+' '+(selected.size===1?'post':'posts');
      root.querySelectorAll('[data-multiquote]').forEach(b=>{
        const active=selected.has(b.dataset.multiquote+'-'+b.dataset.id);
        b.setAttribute('aria-pressed',String(active));
      });
    }
    function paintCards(){
      cards.innerHTML=[...included].map(([key,source])=>`<div class="forum-quoted-post">${rich(source)}
        <button type="button" data-remove-quote="${key}" aria-label="Remove quote">×</button></div>`).join('');
      input.required=!included.size;input.minLength=included.size?0:minLength;
      updateSubmit();
    }
    function add(posts){
      if(input.readOnly||form.dataset.busy)return;
      const additions=new Map();
      for(const [key,{post,kind}] of posts){
        if(included.has(key))continue;
        const name=post.author.replace(/[\[\]\r\n]/g,' ');
        const attribution='On '+date(post.created_at)+', '+name+' wrote:';
        const header=kind==='message'?'> '+attribution:
          '> ['+attribution+']('+postUrl(kind,post.id,d.topic.id).slice(location.origin.length)+')';
        additions.set(key,header+'\n'+post.body.split(/\r\n?|\n/).map(line=>'> '+line).join('\n'));
      }
      const combined=[...included.values(),...additions.values(),input.value].filter(Boolean).join('\n\n');
      if(included.size+additions.size>10 || combined.length>input.maxLength){
        const alert=$('forum-error');
        alert.textContent=included.size+additions.size>10?'Quote up to 10 posts per reply.':'These quotes exceed the reply length limit. Select fewer posts or shorten your draft.';
        alert.focus();return;
      }
      for(const [key,source] of additions)included.set(key,source);
      for(const key of posts.keys())selected.delete(key);
      $('forum-error').textContent='';status.textContent='';
      updateSelection();paintCards();input.focus();input.scrollIntoView({block:'center'});
    }
    function bindButtons(){
      root.querySelectorAll('[data-quote],[data-multiquote]').forEach(b=>b.onclick=()=>{
        const kind=b.dataset.quote||b.dataset.multiquote;
        const post=kind==='topic'?d.topic:d.replies.find(r=>String(r.id)===b.dataset.id);
        const key=kind+'-'+post.id;
        if(b.hasAttribute('data-quote')){add(new Map([[key,{post,kind}]]));return;}
        if(selected.has(key))selected.delete(key);else selected.set(key,{post,kind});
        updateSelection();
      });
      updateSelection();
    }
    insert.onclick=()=>add(selected);
    tray.querySelector('[data-clear-quotes]').onclick=()=>{
      const first=root.querySelector('[data-multiquote][aria-pressed=true]');
      selected.clear();updateSelection();first?.focus({preventScroll:true});
    };
    cards.onclick=e=>{
      const b=e.target.closest('[data-remove-quote]');if(!b||form.dataset.busy)return;
      included.delete(b.dataset.removeQuote);paintCards();input.focus();
    };
    form.addEventListener('reset',()=>{selected.clear();included.clear();updateSelection();paintCards();});
    return {message,bindButtons};
  }
  function bindDiscussion(d,params){
    const t=d.topic,route=version;
    const form=$('reply-form');
    const more=$('more-replies');
    const replies=$('forum-replies');
    bindTopicFollow(t);
    const body=form?.elements.body;
    const send=form?.querySelector('[type="submit"]');
    let quoting;
    const updateSubmit=()=>{
      if(!send)return;
      const message=quoting?.message()??body.value;
      body.setCustomValidity(quoting&&message.length>body.maxLength?'Shorten your reply or remove a quote.':'');
      send.disabled=body.readOnly||!!form.dataset.busy||message.trim().length<2||!body.validity.valid;
    };
    if(form){
      if(!newsPage)quoting=bindQuoting(form,d,updateSubmit);
      form.addEventListener('input',updateSubmit);
      updateSubmit();
    }
    function bindActions(){
      bindModeration();bindDeletes(d);bindEdits(d);bindSocial(d);quoting?.bindButtons();
    }
    bindActions();
    async function appendReplies(){
      const after=d.replies.at(-1)?.id||0;
      const page=await api({view:newsPage?'newsTopic':'topic',id:t.id,after});
      if(route!==version)return;
      if(page.replies.length){
        replies.querySelector('.discussion-empty')?.remove();
        replies.insertAdjacentHTML('beforeend',page.replies.map(r=>replyHtml(r,page)).join(''));
        d.replies.push(...page.replies);
        bindActions();
      }
      d.hasMore=page.hasMore;
      more.hidden=!page.hasMore;
      if(newsPage)$('discussion-heading').querySelector('.issue-badge').textContent=page.topic.reply_count;
    }
    // A tab may have been away while someone posted on the other surface.
    // Append only unseen replies so an in-progress draft stays intact.
    let pending;
    function readNext(){
      if(!pending){
        more.disabled=true;
        pending=appendReplies().finally(()=>{pending=null;more.disabled=false;});
      }
      return pending;
    }
    refreshDiscussion=()=>{
      if(!d.hasMore&&!form?.dataset.busy)readNext().catch(()=>{}); // Retry on the next visit.
    };
    more.onclick=async()=>{
      try{await readNext();}
      catch(e){
        if(route===version){$('forum-error').textContent=e.message;$('forum-error').focus();}
      }
    };
    bindPost(form,f=>({...f,body:quoting?.message(f.body)??f.body,action:'reply',id:t.id}),async result=>{
      if(route!==version)return;
      const message=document.createElement('p');
      message.className='issue-note';message.setAttribute('role','status');
      message.textContent=newsPage?'Your comment was posted.':'Your reply was posted.';
      if(!newsPage){
        await load();
        $('reply-form')?.before(message);
        return;
      }
      // The write succeeded. Keep the article and already loaded pages in place.
      form.reset();
      form.querySelector('textarea').dispatchEvent(new Event('input',{bubbles:true}));
      try{
        if(pending)await pending;
        if(route===version&&!$('reply-'+result.id))await readNext();
      }catch{ /* A successful post still has a permanent link if the read fails. */ }
      if(route!==version)return;
      const posted=$('reply-'+result.id);
      if(!posted){
        const link=document.createElement('a');
        link.href=postUrl('reply',result.id,t.id);
        link.textContent='View your comment';
        message.append(' ',link);
      }
      $('comment-confirmation')?.remove();
      message.id='comment-confirmation';
      form.before(message);
      (posted||message).scrollIntoView({block:'center'});
    },updateSubmit);
    const target=params.get('reply');
    if(target)$('reply-'+target)?.scrollIntoView({block:'center'});
    else if(params.has('comments')){
      const heading=newsPage?$('discussion-heading'):(replies.firstElementChild||form||replies);
      heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});
    }
  }
  function memberView(d,params){const m=d.member;document.title=m.author+' | Dragon Ball OCG';root.innerHTML=`<div class="forum-toolbar">${back()}${d.authenticated&&d.myMemberId!==m.member_id?`<a href="#messages?member=${encodeURIComponent(m.member_id)}">Message member</a>`:''}${d.myMemberId===m.member_id?'<a href="/account/#community-profile">Edit profile</a>':''}</div><article class="issue-card"><div class="forum-profile-head">${window.DragonIssueMedia.avatar(m.author,m.avatar_url,m.avatar_color)}<div><h2>${esc(m.author)}</h2><p class="issue-note">Joined ${date(m.created_at)}</p>${roleBadge(m)}</div></div><dl class="forum-stats"><div><dt>Posts</dt><dd>${m.topic_count+m.reply_count}</dd></div><div><dt>Topics</dt><dd>${m.topic_count}</dd></div><div><dt>Replies</dt><dd>${m.reply_count}</dd></div><div><dt>Likes received</dt><dd>${m.likes_received||0}</dd></div></dl><h2>About me</h2><p class="issue-body">${esc(m.about||'Nothing shared yet.')}</p></article><h2>Topics started</h2><div class="issue-results">${rows(d.topics)}</div>${pager(d,p=>'#member/'+m.member_id+'?page='+p)}`;}

  const newsArticle=t=>{
      const fullBody=rich(t.body);
      // Use only an image already accepted and escaped by the shared renderer.
      const leadImage=fullBody.match(/<a class="forum-post-image"[^>]*><img[^>]*><\/a>/)?.[0]||'';
      const articleBody=leadImage?fullBody.replace(leadImage,'<span class="news-image-slot" data-news-image-slot></span>'):fullBody;
      const readable=plainMentions(t.body);
      const plain=readable.replace(/!\[([^\]\n]*)\]\(\/api\/forum\/images\/[0-9a-f-]{36}\)/gi,'').replace(/\[([^\]]+)\]\(https?:[^)]+\)/g,'$1').replace(/[*+`>#]/g,'').trim();
      const excerpt=plain.replace(/\s+/g,' ').trim();
      const preview=excerpt.length>640?excerpt.slice(0,640).replace(/\s+\S*$/,'')+'…':excerpt;
      return `<article class="release news-article news-post" id="news-${t.id}"><div class="news-entry-content"><div class="release-tag">Dragon Ball Online</div><h2><a href="/news/${t.id}">${esc(t.title)}</a></h2><div class="release-meta">${date(t.created_at)} · <span class="latest-category">${esc(NEWS_CATEGORIES[t.news_category] || NEWS_CATEGORIES['site-updates'])}</span></div><div class="news-preview" data-summary>${leadImage?`<div class="forum-rich news-preview-image">${leadImage}</div>`:''}${plain?`<p class="release-summary">${esc(preview)}</p>`:''}</div><div class="forum-rich news-full" id="news-body-${t.id}" hidden>${articleBody}</div></div><div class="release-actions post-actions"><button type="button" class="read-more" data-expand aria-expanded="false" aria-controls="news-body-${t.id}"><span data-expand-label>Show More</span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m7 10 5 5 5-5"/></svg></button>${articleLink(t)}${releaseLink(t)}<a class="news-comment-link" href="/forums/topic/${t.id}?comments=1" aria-label="${t.reply_count} ${t.reply_count===1?'comment':'comments'} on ${esc(t.title)}" title="View comments"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/></svg><span aria-hidden="true">${t.reply_count}</span></a></div></article>`;
  };
  function newsView(d){
    root.innerHTML=`<div id="forum-list">${d.articles.map(newsArticle).join('')||'<p>No news posts yet.</p>'}</div>${d.hasMore?'<div class="news-load-more-wrap"><button type="button" id="more-news" class="news-load-more" aria-controls="forum-list">Load More</button></div><p id="news-load-status" class="sr-only" role="status"></p>':''}`;
    if($('post-news')){$('post-news').hidden=!d.isAdmin;$('post-news').onclick=()=>newTopic(d);}
    bindNewsExpand();
    let page=d.page;const route=version,seen=new Set(d.articles.map(t=>t.id));
    const moreButton=$('more-news');
    if(moreButton)moreButton.onclick=async()=>{
      if(moreButton.disabled)return;
      moreButton.disabled=true;moreButton.textContent='Loading…';$('forum-error').textContent='';
      try{
        const more=await api({view:'news',page:page+1});
        if(route!==version)return;
        const articles=more.articles.filter(t=>!seen.has(t.id));
        $('forum-list').insertAdjacentHTML('beforeend',articles.map(newsArticle).join(''));
        articles.forEach(t=>seen.add(t.id));page=more.page;
        moreButton.hidden=!more.hasMore;moreButton.parentElement.hidden=!more.hasMore;
        $('news-load-status').textContent=articles.length+' more '+(articles.length===1?'story':'stories')+' loaded.';
        bindNewsExpand();
        if(articles.length)$('news-'+articles[0].id).querySelector('h2 a').focus({preventScroll:true});
      }catch(e){if(route===version)$('forum-error').textContent=e.message;}
      finally{moreButton.disabled=false;moreButton.textContent='Load More';}
    };
  }
  function bindNewsExpand(){
    root.querySelectorAll('[data-expand]').forEach(button=>button.onclick=()=>{
      const article=button.closest('article'),full=article.querySelector('.news-full'),preview=article.querySelector('[data-summary]'),show=full.hidden;
      const cover=article.querySelector('.news-preview-image'),slot=full.querySelector('[data-news-image-slot]');
      // Keep the already-decoded image node in both states, in its original article position.
      if(cover&&slot){
        const image=(show?cover:slot).querySelector('.forum-post-image');
        if(image)(show?slot:cover).append(image);
      }
      full.hidden=!show;preview.hidden=show;
      button.querySelector('[data-expand-label]').textContent=show?'Show Less':'Show More';
      button.setAttribute('aria-expanded',String(show));
    });
  }
  async function load(){
    document.getElementById('forum-search-dialog')?.close();
    if(pageActions)pageActions.textContent='';
    if($('post-news'))$('post-news').hidden=true;
    alternateView?.abort();
    refreshDiscussion=undefined;
    const current=++version;
    if(!newsPage)document.querySelectorAll?.('#forum-share-sheet[open],#deck-card-lightbox[open]').forEach(dialog=>dialog.close());
    $('forum-error').textContent='';
    const {view,key,params}=readRoute(location);
    if(view!=='topic' && view!=='archive')updatePreview(null);
    const busyRegion=newsHome && !view && newsHome.isConnected ? newsHome.querySelector('.latest-track') : root;
    root.removeAttribute('aria-busy');
    busyRegion.setAttribute('aria-busy','true');
    const applyLayout=()=>{
      forumPage?.classList.toggle('forum-topic-page',view==='topic');
      forumPage?.classList.toggle('forum-list-page',view==='list'||view==='followed');
      if(newsPage)document.body.classList.toggle('news-detail-page',view==='topic'||view==='archive');
    };
    try{
      if(!newsPage&&['messages','notifications'].includes(view)){
        await import('./inbox.js?v='+encodeURIComponent(pageKey || 'community'));
        if(current!==version)return;
        applyLayout();await window.DragonInbox.render(root,view,params,()=>current===version,{bindQuoting,quoteControls});return;
      }
      // The public feed already contains the complete article. Show it while
      // the topic request checks for edits, deletion or a visibility change.
      let displayedArticle;
      if(newsHome && view==='topic' && !params.has('reply') && root.querySelector('a.latest-story')){
        const {articleInFeed,renderNewsArticle}=await import(newsModule);
        if(current!==version)return;
        const cached=articleInFeed(root,key);
        if(cached?.article){
          displayedArticle=cached.article;
          applyLayout();
          renderNewsArticle(root,displayedArticle,{rich,date,esc,back,releaseLink},cached.thumbnail);
        }
      }
      const requestParams=Object.fromEntries(params);
      if(view==='list'&&params.get('lastReply')==='today'){
        const midnight=new Date();
        midnight.setHours(0,0,0,0);
        requestParams.offset=midnight.getTimezoneOffset();
      }
      const data=await api({...requestParams,view:newsPage?(view==='topic'?'newsTopic':view==='archive'?'newsLegacy':'news'):(view==='topic'||view==='member'||view==='followed'||view==='section'?view:!view?'categories':'list'),...(key?{id:key}:{})},undefined,{reuse:current===1||view!=='topic'&&view!=='archive'});
      if(current!==version)return;
      if (data.topic) updatePreview(data.topic);
      // Keep the old layout stable until the new route is ready to paint.
      applyLayout();document.title=(newsPage?'News':'Forums')+' | Dragon Ball OCG';
      if(newsPage){
        if(document.documentElement?.dataset.siteVariant==='v3'){
          const {renderAlternateNews,renderNewsArticle}=await import(newsModule);
          if(current!==version)return;
          if(view==='topic'||view==='archive'){
            if(params.has('reply')){
              location.replace('/forums/topic/'+data.topic.id+'?reply='+encodeURIComponent(params.get('reply')));
              return;
            }
            const fields=['title','body','author','member_id','created_at','category_id','news_category','github_release_url'];
            if(!displayedArticle || fields.some(field=>displayedArticle[field]!==data.topic[field])){
              renderNewsArticle(root,data.topic,{rich,date,esc,back,releaseLink});
            }else document.title=data.topic.title+' | News | Dragon Ball OCG';
            root.insertAdjacentHTML('beforeend',`<section class="story-discussion" aria-labelledby="discussion-heading">${discussionHtml(data,params)}</section>`);
            bindDiscussion(data,params);
            return;
          }
          alternateView=new AbortController();
          renderAlternateNews(root,data,{home:newsHome,archive:view==='all-news',rich,date,api,signal:alternateView.signal});
          if($('post-news')){$('post-news').hidden=!data.isAdmin;$('post-news').onclick=()=>newTopic(data);}
        }else if(view==='topic'||view==='archive')topicView(data,params);
        else newsView(data);
      }
      else if(view==='topic')topicView(data,params);
      else if(view==='member')memberView(data,params);
      else if(!view||view==='section')categoriesView(data);
      else listView(data,params);
    }catch(e){
      if(current!==version)return;
      if(view==='topic'||view==='archive')updatePreview({hidden:true});
      $('forum-error').textContent=e.message;
      if(newsHome && !view){
        applyLayout();
        newsHome.hidden=false;
        if(root.firstElementChild!==newsHome || newsHome.nextElementSibling)root.replaceChildren(newsHome);
        const retry=document.createElement('button');
        retry.type='button';retry.textContent='Try again';retry.onclick=load;
        newsHome.querySelector('.latest-track').replaceChildren(retry);
        for(const control of newsHome.querySelectorAll('.latest-prev,.latest-next'))control.hidden=true;
      }else{
        const reset=view==='list'&&(customSort(params)||params.has('sort'))
          ?`<a href="${esc(sortLink(params,{sort:'updated'}))}">Clear filters</a>`:'';
        root.innerHTML=back()+'<p><button id="retry-forum">Try again</button> '+reset+'</p>';
        $('retry-forum').onclick=load;
      }
    }finally{if(current===version)busyRegion.removeAttribute('aria-busy');}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDiscussion?.();});
  window.addEventListener('pageshow',event=>{if(event.persisted)refreshDiscussion?.();});
  window.addEventListener('hashchange',locationChanged);window.addEventListener('popstate',locationChanged);
  function accountChanged(){
    $('messenger')?.remove();
    load();
  }
  window.addEventListener('dragon:session-member',event=>{
    const messenger=$('messenger');
    if(messenger&&messenger.dataset.owner!==event.detail)accountChanged();
  });
  window.addEventListener('dragon:auth-signed-out',accountChanged);window.addEventListener('dragon:auth-signed-in',accountChanged);locationChanged();
})();



