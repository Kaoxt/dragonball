import { renderMessenger } from './messenger.js?v=20261224-message-list';
import { notificationLink, bindNotificationLinks } from './notification-links.js?v=20261223-quote-tags';

(() => {
 const {api,esc,date}=window.DragonForum;
 async function render(root,view,params,current,quotes){
  if(view==='notifications')document.title='Notifications | Dragon Ball OCG';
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
   root.innerHTML='<section class="issue-card"><h2>Notifications</h2>'+reports+d.notifications.map(n=>`<article class="issue-row"><div>${notificationLink(n,esc)}<p class="issue-note">${date(n.createdAt)} ${n.readAt?'':'· New'}</p></div></article>`).join('')+(d.notifications.length||d.unreadReports?'<button id="read-alerts">Mark all as read</button>':'<p>No notifications yet.</p>')+(d.hasMore?`<a href="#notifications?cursor=${d.nextCursor}">Older notifications</a>`:'')+'</section>';
   bindNotificationLinks(root,id=>api({},{action:'notificationsRead',ids:[id]}),error=>{document.getElementById('forum-error').textContent=error.message;});
   root.querySelector('#read-alerts')?.addEventListener('click',async()=>{try{await api({},{action:'notificationsRead',all:true});await render(root,view,params,current);window.dispatchEvent(new Event('dragon:alerts'));}catch(e){document.getElementById('forum-error').textContent=e.message;}});return;
  }
  await renderMessenger(root,params,current,quotes);
 }
 window.DragonInbox={render};
})();
