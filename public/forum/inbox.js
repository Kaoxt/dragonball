(() => {
 const {api,esc,date}=window.DragonForum;
 async function render(root,view,params,current){
  if(view==='notifications' && params.has('reports')){
   const page=await api({view:'reports',...(params.get('before')?{before:params.get('before')}:{})});
   if(!current())return;
   const rows=page.reports.map(r=>`<article class="issue-row"><div>
    <a data-report-read="${r.id}" href="/forums/topic/${r.topic_id}${r.reply_id?'?reply='+r.reply_id:''}"><strong>${esc(r.title)}</strong></a>
    <p class="issue-note">Reported by ${esc(r.reporter)} · ${date(r.created_at)}${r.unread?' · New':''}</p>
    ${r.message?`<p class="forum-report-reason">${esc(r.message)}</p>`:''}</div></article>`).join('');
   root.innerHTML=`<section class="issue-card"><a href="#notifications">Notifications</a><h2>Reported posts</h2>
    ${rows||'<p>No reported posts.</p>'}${page.next?`<a href="#notifications?reports=1&before=${page.next}">Older reports</a>`:''}</section>`;
   root.querySelectorAll('[data-report-read]').forEach(a=>a.onclick=async e=>{
    e.preventDefault();
    try{await api({},{action:'reportRead',id:Number(a.dataset.reportRead)});location.href=a.href;}
    catch(error){document.getElementById('forum-error').textContent=error.message;}
   });
   return;
  }
  if(view==='notifications'){
   const d=await api({view,...(params.get('cursor')?{cursor:params.get('cursor')}:{})});if(!current())return;
   const reports=d.unreadReports===undefined?'':`<p><a href="#notifications?reports=1">Reported posts · ${d.unreadReports} unread</a></p>`;
   root.innerHTML='<section class="issue-card"><h2>Notifications</h2>'+reports+d.notifications.map(n=>`<article class="issue-row"><div><a data-notification="${n.id}" href="${esc(n.url)}">${esc(n.actor.author)} mentioned or quoted you in <strong>${esc(n.topicTitle)}</strong></a><p class="issue-note">${date(n.createdAt)} ${n.readAt?'':'· New'}</p></div></article>`).join('')+(d.notifications.length||d.unreadReports?'<button id="read-alerts">Mark all as read</button>':'<p>No notifications yet.</p>')+(d.hasMore?`<a href="#notifications?cursor=${d.nextCursor}">Older notifications</a>`:'')+'</section>';
   root.querySelectorAll('[data-notification]').forEach(a=>a.onclick=async e=>{e.preventDefault();try{await api({},{action:'notificationsRead',ids:[Number(a.dataset.notification)]});location.href=a.href;window.dispatchEvent(new Event('dragon:alerts'));}catch(error){document.getElementById('forum-error').textContent=error.message;}});
   root.querySelector('#read-alerts')?.addEventListener('click',async()=>{try{await api({},{action:'notificationsRead',all:true});await render(root,view,params,current);window.dispatchEvent(new Event('dragon:alerts'));}catch(e){document.getElementById('forum-error').textContent=e.message;}});return;
  }
  const member=params.get('member'),d=await api({view:'messages',...Object.fromEntries(params)});if(!current())return;
  if(!member){
   const page=Number(params.get('page'))||1;
   root.innerHTML=`<section class="issue-card"><h2>Messages</h2><form id="member-search" class="issue-form"><label>New message to<input name="q" placeholder="Search members" maxlength="80" required></label><button>Find member</button></form><div id="member-results"></div></section><section class="issue-results">${d.conversations.map(c=>`<article class="issue-row"><div><h3><a href="#messages?member=${encodeURIComponent(c.member_id)}">${esc(c.author)}</a> ${c.unread?`<span class="issue-badge">${c.unread} new</span>`:''}</h3><p style="overflow-wrap:anywhere">${esc(c.body.slice(0,120))}</p><small>${date(c.created_at)}</small></div></article>`).join('')||'<div class="issue-empty">No messages yet. Find a member above or visit their profile to start a conversation.</div>'}</section><div class="forum-toolbar">${page>1?`<a href="#messages?page=${page-1}">Previous</a>`:''}${d.hasMore?`<a href="#messages?page=${page+1}">Next</a>`:''}</div>`;
   root.querySelector('#member-search').onsubmit=async e=>{e.preventDefault();try{const r=await api({view:'mentionMembers',q:new FormData(e.target).get('q')});if(!current())return;root.querySelector('#member-results').innerHTML=r.members.map(m=>`<p><a href="#messages?member=${encodeURIComponent(m.member_id)}">${esc(m.author)}</a></p>`).join('')||'<p>No members found.</p>';}catch(error){document.getElementById('forum-error').textContent=error.message;}};return;
  }
  root.innerHTML=`<section class="issue-card"><h2>Conversation with <a href="#member/${encodeURIComponent(member)}">${esc(d.member.author)}</a></h2><p class="issue-note">Private conversation</p>${d.hasMore?`<a href="#messages?member=${encodeURIComponent(member)}&before=${d.messages[0].id}">Older messages</a>`:''}${params.has('before')?` <a href="#messages?member=${encodeURIComponent(member)}">Latest messages</a>`:''}<div id="message-thread" aria-live="polite"></div><form id="message-compose" class="issue-form"><label>Message<textarea name="body" rows="4" maxlength="5000" required ${d.member.banned?'disabled':''}></textarea></label><p data-status class="issue-error" role="status"></p><button ${d.member.banned?'disabled':''}>Send message</button></form></section>`;
  let lastMessages='';const show=rows=>{const signature=rows.map(m=>m.id).join(',');if(signature===lastMessages&&lastMessages)return;lastMessages=signature;const thread=root.querySelector('#message-thread'),atBottom=thread.scrollHeight-thread.scrollTop-thread.clientHeight<60;thread.innerHTML=rows.map(m=>`<article class="issue-row"><div style="min-width:0;width:100%"><strong>${m.sender_id===d.myMemberId?'You':esc(d.member.author)}</strong><small> · ${date(m.created_at)}</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.body)}</p></div></article>`).join('')||'<p>Start your conversation below.</p>';if(atBottom)thread.scrollTop=thread.scrollHeight;};
  const mark=async rows=>{if(rows.length){await api({},{action:'messagesRead',member,through:rows.at(-1).id});window.dispatchEvent(new Event('dragon:alerts'));}};
  show(d.messages);await mark(d.messages);if(!current())return;
  root.querySelector('#message-compose').onsubmit=e=>{e.preventDefault();window.DragonForum.submit(e.target,async()=>{await api({},{action:'messageSend',member,body:new FormData(e.target).get('body')});e.target.reset();if(params.has('before')){location.hash='messages?member='+encodeURIComponent(member);return;}const r=await api({view:'messages',member});if(current()){show(r.messages);await mark(r.messages);}});};
  const poll=async()=>{if(!current())return;try{if(!document.hidden&&!params.has('before')){const r=await api({view:'messages',member});if(current()){show(r.messages);await mark(r.messages);}}}catch{/* Retry on next poll without disturbing the draft. */}if(current())setTimeout(poll,15000);};setTimeout(poll,15000);
 }
 window.DragonInbox={render};
})();
