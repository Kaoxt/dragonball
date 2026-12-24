const {api,esc,date,submit}=window.DragonForum;
const {render:rich,plainMentions}=window.DragonForumFormat;
const folders={inbox:'Inbox',new:'New',drafts:'Drafts',all:'All messages'};
const listLink=(folder,page=1,options={},member)=>{
  const query=new URLSearchParams();
  if(member)query.set('member',member);
  if(folder!=='inbox')query.set('folder',folder);
  if(page>1)query.set('page',page);
  if(options.sort&&options.sort!=='recent')query.set('sort',options.sort);
  if(options.filter&&options.filter!=='all')query.set('filter',options.filter);
  if(options.scope&&options.scope!=='all')query.set('scope',options.scope);
  if(options.q)query.set('q',options.q);
  return '#messages'+(query.size?'?'+query:'');
};
const threadLink=(id,folder='inbox',page=1,options)=>listLink(folder,page,options,id);
const profile=id=>'#member/'+encodeURIComponent(id);
const avatar=m=>window.DragonIssueMedia.avatar(m.author,m.avatar_url,m.avatar_color);
const paths={
  compose:'M11 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18 3l3 3-10 10-4 1 1-4Z',
  down:'m6 9 6 6 6-6', back:'m15 6-6 6 6 6',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2Z',
  folder:'M3 5h6l2 2h10v13H3Z', trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  bell:'M10 21h4M5 13V9a7 7 0 0 1 14 0v4l2 4H3Z',
  mute:'M3 3l18 18M9 3a7 7 0 0 1 10 6v4M5 8v5l-2 4h14M10 21h4',
  chat:'M21 11.5a8.5 8.5 0 0 1-9 8.5 10 10 0 0 1-4.5-1L3 20.5l1.4-4.3A8 8 0 0 1 3 11.5a9 9 0 0 1 18 0Z',
  settings:'M10 2h4l.5 2.5 2 .9L19 4l2 3.5-2 1.8.4 2.5L22 13l-1 4-2.8-.1-1.8 1.6.1 2.5-4 1-1.2-2.4-2.4-.4L7 21l-3-3 1.3-2.2-.9-2L2 13V9l2.7-.5L6 6.7 5.5 4 9 2.6 10 2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  sliders:'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M16 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  check:'m4 12 5 5L20 6',
  close:'M6 6l12 12M18 6 6 18'
};
const icon=name=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
function time(value,inline=false){
  const minutes=Math.floor((Date.now()-Date.parse(value))/60000);
  const label=minutes<1?(inline?'just now':'Just now'):minutes<60?minutes+' min ago':minutes<1440?Math.floor(minutes/60)+' hr ago':date(value);
  return `<time datetime="${esc(value)}" title="${esc(date(value))}">${esc(label)}</time>`;
}

const sorts={recent:'Most recent',oldest:'Oldest',replies:'Most replies',member:'Member'};
const filters={all:'All messages',unread:'Unread',read:'Read',muted:'Muted'};
const scopes={all:'Messages and members',messages:'Messages only',members:'Members only'};
const choices=(name,values,selected,disabled=false)=>
  `<select aria-label="${name}" ${disabled?'disabled':''}>${Object.entries(values).map(([key,label])=>
    `<option value="${key}" ${key===selected?'selected':''}>${label}</option>`).join('')}</select>`;

function activityTime(value){
  const minutes=Math.floor((Date.now()-Date.parse(value))/60000);
  const [size,unit]=[[525600,'yr'],[43200,'mo'],[10080,'wk'],[1440,'d'],[60,'hr'],[1,'min']].find(([size])=>minutes>=size)||[];
  return `<time datetime="${esc(value)}" title="${esc(date(value))}">${size?Math.floor(minutes/size)+' '+unit:'Now'}</time>`;
}

// Conversations are one per member. Use the first visible line for the
// subject and skip quoted material when previewing the latest reply.
function excerpt(value){
  const text=plainMentions(value).trim();
  return (text.replace(/^>.*$/gm,'').trim()||text).replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/gi,'$1')
    .replace(/(\*\*|\+\+|\*|`)([^\n]+?)\1/g,'$2');
}
function inbox(data,folder,page,options){
  const {sort,filter,scope,q}=options;
  const disabled=!data.conversations.length;
  const entries=data.conversations.map(c=>{
    const opening=excerpt(c.first_body).split('\n')[0],body=excerpt(c.body);
    const replies=c.reply_count??0;
    const title=opening&&replies?opening:'Conversation with '+c.author;
    const match=q&&scope!=='members'?body.toLowerCase().indexOf(q.toLowerCase()):-1;
    const start=Math.max(0,match-36);
    const preview=(start?'…':'')+body.slice(start,start+250);
    return `<div class="pm-row${c.unread?' pm-unread':''}">
      <a class="pm-entry" href="${esc(threadLink(c.member_id,folder,page,options))}">
        ${avatar(c)}
        <span class="pm-summary">
          <strong>${esc(title)}</strong>
          <span class="pm-preview">${esc(preview)}</span>
          <span class="pm-activity">
            ${activityTime(c.created_at)} · <span>You and ${esc(c.author)}</span>
            ${c.muted?`<span class="pm-muted" title="Notifications off" aria-label="Notifications off" role="img">${icon('mute')}</span>`:''}
            ${c.unread?`<b>${c.unread} new</b>`:''}
            <span class="pm-replies" role="img" aria-label="${replies} ${replies===1?'reply':'replies'}">${icon('chat')}${replies}</span>
          </span>
        </span>
      </a>
      <label class="pm-check"><input type="checkbox" aria-label="Select conversation with ${esc(c.author)}"></label>
    </div>`;
  }).join('');
  return `<section class="pm-list" aria-label="Conversations">
    <div class="pm-toolbar">
      <div class="pm-pick" data-sort>${sort==='recent'?'Sort by':sorts[sort]}${icon('down')}${choices('Sort by',sorts,sort)}</div>
      <div class="pm-pick" data-filter>${filter==='all'?'Filter by':filters[filter]}${icon('down')}${choices('Filter by',filters,filter)}</div>
      <button class="pm-settings" aria-label="Message list options" title="Message list options" aria-haspopup="dialog" aria-expanded="false" ${disabled?'disabled':''}>
        ${icon('settings')}${icon('down')}<span></span>
      </button>
      <div class="pm-select">
        <label class="pm-check"><input type="checkbox" aria-label="Select all conversations on this page" ${disabled?'disabled':''}></label>
        <div class="pm-pick" data-select>${icon('down')}${choices('Select conversations',{all:'All on this page',unread:'Unread',read:'Read',none:'None'},'',disabled)}</div>
      </div>
    </div>
    <form role="search" class="pm-search">
      <button aria-label="Search">${icon('search')}</button>
      <input type="search" maxlength="120" enterkeyhint="search" autocomplete="off" aria-label="Search messages in this folder" placeholder="Search messages in this folder…" value="${esc(q)}">
      <div class="pm-pick" data-scope title="${scopes[scope]}">${icon('sliders')}${choices('Search in',scopes,scope)}</div>
    </form>
    <div class="pm-notice" role="status"></div>
    ${entries||(q||filter!=='all'?`<p class="pm-empty">No matching conversations. <a href="${listLink(folder)}">Clear filters</a></p>`:
      '<p class="pm-empty">No messages in this folder.</p>')}
    ${page>1||data.hasMore?`<div class="pm-pages">
      ${page>1?`<a href="${esc(listLink(folder,page-1,options))}">Previous</a>`:''}
      ${data.hasMore?`<a href="${esc(listLink(folder,page+1,options))}">Next</a>`:''}
    </div>`:''}
  </section>`;
}

function bindInbox(root,data,folder,options,current,refresh){
  const search=root.querySelector('.pm-search'),input=search.querySelector('input');
  const scope=search.querySelector('select');
  const navigate=change=>{location.hash=listLink(folder,1,{...options,scope:scope.value,q:input.value.trim(),...change});};
  search.onsubmit=e=>{e.preventDefault();navigate();};
  input.oninput=e=>{if(!input.value&&options.q&&!e.inputType)navigate();};
  scope.onchange=()=>{
    scope.parentElement.title=scopes[scope.value];
    // Keep the field in place while the user refines the search.
    input.focus();
    input.select();
  };
  root.querySelector('[data-sort] select').onchange=e=>navigate({sort:e.target.value});
  root.querySelector('[data-filter] select').onchange=e=>navigate({filter:e.target.value});

  const rows=data.conversations,checks=[...root.querySelectorAll('.pm-row input')];
  const all=root.querySelector('.pm-select input'),picker=root.querySelector('[data-select] select');
  const toggle=root.querySelector('.pm-settings'),dialog=root.querySelector('#pm-options');
  const selected=()=>rows.filter((_,i)=>checks[i].checked);
  function update(){
    const count=selected().length;
    all.indeterminate=count>0&&count<rows.length;
    all.checked=count>0&&count===rows.length;
    toggle.querySelector('span').textContent=count||'';
    toggle.title=count?count+' selected':'Message list options';
    picker.selectedIndex=-1;
  }
  function select(which){
    checks.forEach((box,i)=>{box.checked=which==='all'||(which==='unread'&&rows[i].unread>0)||(which==='read'&&!rows[i].unread);});
    update();
  }
  picker.onchange=()=>select(picker.value);
  all.onchange=()=>select(all.checked?'all':'none');
  for(const box of checks)box.onchange=update;
  update();
  dialog.onclose=()=>toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{
    const picked=selected();
    dialog.innerHTML=`<div class="pm-heading"><h3>${picked.length?picked.length+' selected':'Message list options'}</h3>
      <button type="button" data-close aria-label="Close">${icon('close')}</button></div>
      <form>
        ${picked.length?`
          ${picked.some(c=>c.unread)?`<button type="button" data-op="read">${icon('check')}Mark as read</button>`:''}
          ${picked.some(c=>!c.muted)?`<button type="button" data-op="mute">${icon('mute')}Turn notifications off</button>`:''}
          ${picked.some(c=>c.muted)?`<button type="button" data-op="unmute">${icon('bell')}Turn notifications on</button>`:''}
          <hr>
          ${Object.entries(folders).filter(([key])=>key!=='all'&&picked.some(c=>c.folder!==key)).map(([key,label])=>
            `<button type="button" data-op="move" data-folder="${key}">${icon('folder')}Move to ${label}</button>`).join('')}
          <hr><button type="button" data-pick="none">${icon('close')}Clear selection</button>`:`
          <button type="button" data-pick="all">${icon('check')}Select all on this page</button>
          ${rows.some(c=>c.unread)?`<button type="button" data-pick="unread">${icon('chat')}Select unread</button>`:''}`}
        <p data-status role="alert" tabindex="-1"></p>
      </form>`;
    const form=dialog.querySelector('form');
    form.onclick=e=>{
      const button=e.target.closest('button');
      if(!button)return;
      const {op,pick,folder}=button.dataset;
      if(pick){select(pick);dialog.close();return;}
      submit(form,async()=>{
        const conversations=picked.map(c=>({member:c.member_id,through:c.id}));
        await api({},{action:'messageBulk',expectedMemberId:data.myMemberId,operation:op,conversations,folder});
        window.dispatchEvent(new Event('dragon:alerts'));
        if(!current())return;
        await refresh();
        if(!current())return;
        root.querySelector('.pm-notice').textContent=op==='move'?'Moved to '+folders[folder]+'.':
          op==='read'?'Marked as read.':'Notifications turned '+(op==='mute'?'off.':'on.');
        root.querySelector('.pm-settings').focus({preventScroll:true});
      });
    };
    toggle.setAttribute('aria-expanded','true');
    dialog.showModal();
  };
}

function conversation(data,back){
  const peer=data.member;
  return `<section class="pm-overview">
    <div class="pm-tools">
      <a class="pm-action pm-back" href="${back}">${icon('back')}Message List</a>
      <button type="button" class="pm-action pm-options" aria-haspopup="dialog" aria-expanded="false" ${data.latestId?'':'disabled'}>Options ${icon('down')}</button>
    </div>
    <h2>Conversation with <a href="${profile(peer.member_id)}">${esc(peer.author)}</a></h2>
    <div class="pm-count">${icon('person')}2 members in this conversation (including you)</div>
    <div class="pm-members"></div>
    <div class="pm-feedback" role="status"></div>
  </section>
  <div id="message-thread" aria-label="Private messages" role="log" aria-live="polite"></div>
  ${peer.banned?'<p class="pm-empty">This member cannot receive messages.</p>':`
  <form id="reply-form" data-private-message class="issue-form forum-reply-form is-compact" aria-label="Private reply">
    <div class="forum-reply-field">
      <span class="forum-reply-icon">${icon('chat')}</span>
      <div class="forum-quoted-posts forum-rich"></div>
      <textarea name="body" aria-label="Reply to this conversation" placeholder="Reply to this conversation…" minlength="1" maxlength="5000" rows="5" required></textarea>
    </div>
    <div class="forum-multiquote-tray" hidden><button type="button" data-insert-quotes>Quote selected messages</button><button type="button" data-clear-quotes aria-label="Clear quote selection">×</button></div>
    <p data-status class="issue-error" role="status"></p>
    <div class="forum-reply-actions"><button type="submit" class="forum-reply-submit" disabled>Send message</button></div>
  </form>`}`;
}

function bindSearch(root,myId,current){
  const dialog=root.querySelector('#pm-compose'), form=dialog.querySelector('form');
  const results=dialog.querySelector('#member-results');
  root.querySelector('.pm-top .pm-compose').onclick=()=>dialog.showModal();
  form.onsubmit=async event=>{
    event.preventDefault();
    const q=form.elements.q.value.trim();
    if(!q)return;
    results.textContent='Searching…';
    await submit(form,async()=>{
      const {members}=await api({view:'mentionMembers',q});
      if(!current()||!dialog.open)return;
      results.innerHTML=members.filter(m=>m.member_id!==myId).map(m=>
        `<a href="${threadLink(m.member_id)}">${avatar(m)}${esc(m.author)}</a>`
      ).join('')||'No members found.';
    });
  };
  results.onclick=e=>{if(e.target.closest('a'))dialog.close();};
  dialog.onclose=()=>{form.reset();results.textContent='';form.querySelector('[data-status]').textContent='';};
}

export async function renderMessenger(root,params,current,quotes){
  const member=params.get('member'), page=Math.max(1,parseInt(params.get('page'),10)||1);
  const requested=params.get('folder');
  const folder=Object.hasOwn(folders,requested)?requested:'inbox';
  const before=params.get('before');
  const options={
    sort:params.get('sort')||'recent',filter:params.get('filter')||'all',
    scope:params.get('scope')||'all',q:(params.get('q')||'').trim().slice(0,120)
  };
  const data=await api(member?{view:'messages',member,...(before?{before}:{})}:{view:'messages',folder,page,...options});
  if(!current())return;
  if(!member&&page>1&&!data.conversations.length){
    location.replace(listLink(folder,1,options));
    return;
  }
  const selected=member?data.folder:folder;
  const back=listLink(requested?folder:selected,page,options);
  document.title='Messages | Dragon Ball OCG';
  root.innerHTML=`<div id="messenger" data-owner="${esc(data.myMemberId)}">
    <div class="pm-top">
      <div class="pm-folder">
        ${member?'<span data-folder-label>'+folders[selected]+'</span>':'<h2>'+folders[selected]+'</h2>'}
        ${icon('down')}
        ${choices('Message folder',folders,selected)}
      </div>
      <button type="button" class="pm-action pm-compose" aria-haspopup="dialog">${icon('compose')}Compose New</button>
    </div>
    ${member?conversation(data,esc(back)):inbox(data,folder,page,options)}
    <dialog class="pm-dialog" id="pm-compose" aria-labelledby="pm-compose-title">
      <div class="pm-heading"><h3 id="pm-compose-title">Compose New</h3><button type="button" data-close aria-label="Close">${icon('close')}</button></div>
      <form id="member-search">
        <label>New message to<input name="q" type="search" placeholder="Search members" maxlength="80" required autofocus></label>
        <button class="pm-action pm-compose">Find member</button>
        <p data-status role="alert"></p>
      </form>
      <div id="member-results" aria-live="polite"></div>
    </dialog>
    <dialog id="pm-options" class="pm-dialog" aria-label="${member?'Conversation':'Message list'} options"></dialog>
  </div>`;
  root.querySelector('.pm-folder select').onchange=e=>{location.hash=listLink(e.target.value);};
  for(const dialog of root.querySelectorAll('.pm-dialog')){
    dialog.addEventListener('click',e=>{
      if(e.target.closest('[data-close]'))dialog.close();
      if(e.target!==dialog)return;
      const rect=dialog.getBoundingClientRect();
      if(e.clientY<rect.top||e.clientY>rect.bottom||e.clientX<rect.left||e.clientX>rect.right)dialog.close();
    });
  }
  bindSearch(root,data.myMemberId,current);
  if(member)bindConversation(root,member,data,before,current,quotes,threadLink(member,folder,page,options));
  else bindInbox(root,data,folder,options,current,()=>renderMessenger(root,params,current,quotes));
}


// Capture the last message at open time. A new reply arriving under the
// confirmation sheet must not be included in the deletion.
function bindOptions(root,data,current,write){
  const dialog=root.querySelector('#pm-options'), toggle=root.querySelector('.pm-options');
  const folder=root.querySelector('.pm-folder select');
  const close='<button type="button" data-close aria-label="Close">'+icon('close')+'</button>';
  dialog.onclose=()=>toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{
    const through=data.latestId;
    dialog.innerHTML=`<div class="pm-heading"><h3>Move to…</h3>${close}</div>
      <form>
        ${Object.entries(folders).filter(([key])=>key!==data.folder&&key!=='all').map(([key,label])=>
          `<button type="button" data-move="${key}">${icon('folder')}${label}</button>`).join('')}
        <hr>
        <button type="button" data-mute>${icon(data.muted?'bell':'mute')}Turn notifications ${data.muted?'on':'off'}</button>
        <button type="button" data-delete>${icon('trash')}Delete conversation</button>
        <p data-status role="alert"></p>
      </form>`;
    const form=dialog.querySelector('form');
    const apply=change=>submit(form,async()=>{
      await write({action:'messageOptions',...change});
      if(!current())return;
      dialog.close();
      window.dispatchEvent(new Event('dragon:alerts'));
      if(change.deleteThrough){location.hash=listLink(data.folder);return;}
      Object.assign(data,change);
      folder.value=data.folder;
      root.querySelector('[data-folder-label]').textContent=folders[data.folder];
      if(change.folder)root.querySelector('.pm-back').href=listLink(data.folder);
      root.querySelector('.pm-feedback').textContent=change.folder?'Moved to '+folders[data.folder]+'.':
        'Notifications turned '+(data.muted?'off.':'on.');
    });
    for(const button of form.querySelectorAll('[data-move]')){
      button.onclick=()=>apply({folder:button.dataset.move});
    }
    form.querySelector('[data-mute]').onclick=()=>apply({muted:!data.muted});
    form.querySelector('[data-delete]').onclick=()=>{
      dialog.querySelector('h3').textContent='Delete conversation?';
      form.innerHTML=`<p>This removes the conversation from your messages only. The other member keeps their copy.</p>
        <div class="pm-confirm"><button type="button" data-close>Cancel</button>
        <button type="button" class="pm-delete">Delete conversation</button></div>
        <p data-status role="alert"></p>`;
      form.querySelector('[data-close]').focus();
      form.querySelector('.pm-delete').onclick=()=>apply({deleteThrough:through});
    };
    toggle.setAttribute('aria-expanded','true');
    dialog.showModal();
  };
}

function participants(data){
  return [data.me,data.member].map(person=>{
    const last=data.messages.findLast(row=>row.sender_id!==person.member_id);
    const receipt=last?.read_at?'Read '+time(last.read_at,true):last?'Not read yet':
      person.member_id===data.myMemberId?'You':'Member';
    return `<a class="pm-person" href="${profile(person.member_id)}">${avatar(person)}
      <span><strong>${esc(person.author)}</strong><small>${receipt}</small></span></a>`;
  }).join('');
}

function bindConversation(root,member,data,before,current,{bindQuoting,quoteControls},link){
  const write=change=>api({},{member,expectedMemberId:data.myMemberId,...change});
  const thread=root.querySelector('#message-thread'), form=root.querySelector('#reply-form');
  const input=form?.elements.body, send=form?.querySelector('[type=submit]');
  const quotes={replies:[]};
  const quoting=form&&bindQuoting(form,quotes,validate);
  function validate(){
    const body=quoting.message();
    input.setCustomValidity(body.length>input.maxLength?'Shorten your reply or remove a quote.':'');
    send.disabled=!!form.dataset.busy||!body.trim()||!input.validity.valid;
  }
  bindOptions(root,data,current,write);
  const people=root.querySelector('.pm-members');
  let lastIds,version=0;
  function show(result){
    data.messages=result.messages;
    data.latestId=result.latestId;
    root.querySelector('.pm-options').disabled=!data.latestId;
    people.innerHTML=participants(data);
    const ids=data.messages.map(m=>m.id).join(',');
    if(ids===lastIds)return;
    const atBottom=lastIds===undefined||thread.scrollHeight-thread.scrollTop-thread.clientHeight<60;
    lastIds=ids;
    const pages=(result.hasMore?`<a href="${link}&before=${data.messages[0].id}">Older messages</a>`:'')+
      (before?`<a href="${link}">Latest messages</a>`:'');
    quotes.replies=data.messages.map(row=>({...row,author:(row.sender_id===data.myMemberId?data.me:data.member).author}));
    const messages=quotes.replies.map(row=>{
      const sender=row.sender_id===data.myMemberId?data.me:data.member;
      return `<article class="pm-message">
        <div class="pm-byline">
          <a class="pm-person" href="${profile(sender.member_id)}">${avatar(sender)}
            <span><strong>${esc(sender.author)}</strong><small>${time(row.created_at)}</small></span></a>
          <details class="forum-post-actions"><summary aria-label="Message actions"><span class="forum-action-icon" aria-hidden="true"></span></summary>
            <div class="forum-action-menu"><button type="button" data-copy="${row.id}">Copy message</button></div>
          </details>
        </div>
        <div class="forum-rich">${rich(row.body)}</div>
        ${form?quoteControls(row,'message'):''}
      </article>`;
    }).join('');
    thread.innerHTML=(pages?'<div class="pm-pages">'+pages+'</div>':'')+(messages||'<p class="pm-empty">Start your conversation below.</p>');
    quoting?.bindButtons();
    if(atBottom)thread.scrollTop=thread.scrollHeight;
  }
  thread.onclick=async e=>{
    const button=e.target.closest('[data-copy]');
    if(!button)return;
    const row=data.messages.find(m=>String(m.id)===button.dataset.copy);
    const feedback=root.querySelector('.pm-feedback');
    try{await navigator.clipboard.writeText(row.body);feedback.textContent='Message copied.';}
    catch{feedback.textContent='Select the message text to copy it.';}
  };
  // There can be unread messages before the 50 visible rows.
  let markedThrough=0;
  async function mark(){
    const rows=data.messages,through=rows.at(-1)?.id;
    if(!through||through<=markedThrough)return;
    await write({action:'messagesRead',through});
    markedThrough=Math.max(markedThrough,through);
    if(!current())return;
    if(rows===data.messages){
      for(const m of rows)if(m.sender_id===member&&!m.read_at)m.read_at=new Date().toISOString();
      people.innerHTML=participants(data);
    }
    window.dispatchEvent(new Event('dragon:alerts'));
  }
  async function refresh(){
    const request=++version;
    const result=await api({view:'messages',member});
    if(!current()||request!==version)return;
    if(result.myMemberId!==data.myMemberId){root.replaceChildren();location.reload();return;}
    show(result);
    await mark();
  }
  if(form){
    form.addEventListener('input',validate);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled)return;
      await submit(form,async()=>{
        input.readOnly=true;
        try{await write({action:'messageSend',body:quoting.message()});}
        finally{input.readOnly=false;}
        if(!current())return;
        form.reset();
        input.dispatchEvent(new Event('input',{bubbles:true}));
        if(before){location.hash=link;return;}
        try{
          await refresh();
          thread.scrollTop=thread.scrollHeight;
        }catch{form.querySelector('[data-status]').textContent='Message sent. Reload to see the latest replies.';}
      });
      validate();
    };
  }
  show(data);
  mark().catch(()=>{}); // Failed read receipts are retried on refresh.
  async function poll(){
    if(!current())return;
    if(!document.hidden&&!form?.dataset.busy){
      try{await refresh();}catch{/* Keep the draft intact and retry on the next poll. */}
    }
    if(current())setTimeout(poll,15000);
  }
  if(!before)setTimeout(poll,15000);
}
