(() => {
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icon=path=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
 const chevron=icon('m6 9 6 6 6-6'),message=icon('M21 11a8 8 0 0 1-8 8H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z'),bell=icon('M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4');
 const mobileMenu=window.matchMedia('(max-width:899px), (max-width:1200px) and (orientation:portrait)');
 const isMobileMenu=()=>mobileMenu.matches;
 const syncAccountMode=()=>{const menu=document.querySelector('.account-dropdown');if(menu)menu.open=isMobileMenu();};
 mobileMenu.addEventListener('change',syncAccountMode);
 const cacheKey='dragon:nav-preview';
 let identity='', authVersion=0, sessionKnown=false, away=false;
 let sessionPending=false, sessionQueued=false, alertsPending=false, alertsQueued=false;
 const cachePreview=value=>{try{if(value)sessionStorage.setItem(cacheKey,JSON.stringify(value));else sessionStorage.removeItem(cacheKey);}catch{}};
 const safeAvatar=value=>{if(/^\/api\/avatars\/[0-9a-f-]{36}$/.test(value||''))return value;try{const url=new URL(value);if(url.protocol==='https:')return url.href;}catch{}return '/assets/default-avatar-dragonball.webp?v=20261103-card-back';};
 // Share the first account check with card pages. A superseded request must
 // never unblock them with the previous account's artwork.
 let ready,profile=null;
 window.DragonSession={
  ready:new Promise(resolve=>{ready=resolve;}),
  get profile(){return profile;}
 };
 function preview(){
  try{return JSON.parse(sessionStorage.getItem(cacheKey));}catch{return null;}
 }
 function showCardView(view){
  ready();
  clearTimeout(fallbackTimer);
  const design=view==='classic'?'classic':'v3';
  if(document.documentElement.dataset.cardView===design)return;
  document.documentElement.dataset.cardView=design;
  window.dispatchEvent(new Event('dragon:card-view-change'));
 }
 // Keep public pages usable on a stalled connection. Only use a tab's
 // preview on failure, never in place of a successful session response.
 function fallback(){
  if(!document.documentElement.dataset.cardView)showCardView(preview()?.cardView);
 }
 const fallbackTimer=setTimeout(fallback,6000);
 window.addEventListener('dragon:card-view-saved',event=>{
  authVersion++;
  showCardView(event.detail);
  const cached=preview();
  if(cached?.name)cachePreview({...cached,cardView:event.detail});
  refreshSession(true);
 });
 function initialPreview(){
  const cached=preview();
  if(typeof cached?.name!=='string'||!cached.name.trim())return '<a id="account-nav" class="account-nav-link" href="/account/">Log In</a>';
  const name=cached.name.slice(0,100);
  return '<a class="account-loading-preview" href="/account/" aria-label="Checking account" aria-busy="true"><img src="'+esc(safeAvatar(cached?.avatar))+'" width="30" height="30" alt="" referrerpolicy="no-referrer"><span>'+esc(name)+'</span>'+chevron+'</a>';
 }
 async function refreshSession(changed=false){
  const nav=document.getElementById('site-navigation');if(!nav){fallback();return;}if(sessionPending){if(changed)sessionQueued=true;return;}sessionPending=true;const version=authVersion;
  let actions=document.getElementById('account-nav-actions');
  if(!actions){actions=document.createElement('div');actions.id='account-nav-actions';actions.className='account-nav-actions';actions.innerHTML=initialPreview();nav.append(actions);}
  try{
   const response=await (window.DragonNetwork?.fetch || fetch)('/api/auth/session',{credentials:'same-origin',cache:'no-store'});if(version!==authVersion)return;if(!response.ok)return;
   const {user}=await response.json();if(version!==authVersion)return;
   sessionKnown=true;
   profile=user?{username:user.username,displayName:user.displayName,avatarUrl:user.avatarUrl}:null;
   window.dispatchEvent(new CustomEvent('dragon:session-member',{detail:user?.memberId??null}));
   showCardView(user?.cardView);
   if(!user){showSignedOut(actions);return;}
   actions.classList.add('is-signed-in');
   const raw=user.username||user.displayName||'',name=raw.charAt(0).toUpperCase()+raw.slice(1);
   cachePreview({name,avatar:safeAvatar(user.avatarUrl),cardView:user.cardView});
   const key=JSON.stringify([user.id,user.username,user.displayName,user.avatarUrl,user.isAdmin]);
   if(identity!==key){
    identity=key;
    let avatar='/assets/default-avatar-dragonball.webp?v=20261103-card-back';
    if(/^\/api\/avatars\/[0-9a-f-]{36}$/.test(user.avatarUrl||''))avatar=user.avatarUrl;
    else {try{const url=new URL(user.avatarUrl);if(url.protocol==='https:')avatar=url.href;}catch{}}
    actions.innerHTML='<details class="account-dropdown"><summary id="account-nav" aria-label="Account: '+esc(name)+'"><img class="account-trigger-avatar" src="'+esc(avatar)+'" width="30" height="30" alt="" referrerpolicy="no-referrer"><span class="account-trigger-name">'+esc(name)+'</span>'+chevron+'</summary><div class="account-dropdown-panel"><a class="account-menu-profile" href="/account/"><img src="'+esc(avatar)+'" width="48" height="48" alt="" referrerpolicy="no-referrer"><span><strong>'+esc(name)+'</strong></span>'+icon('m9 5 7 7-7 7')+'</a><div id="community-nav-alerts"></div><div class="account-menu-footer">'+(user.isAdmin?'<a class="account-menu-admin" href="/admin/">Admin</a>':'')+'<button type="button" id="nav-logout">Log Out</button></div><p id="account-menu-error" role="alert" hidden></p></div></details>';
    syncAccountMode();
    renderAlerts({});
    actions.querySelectorAll('img').forEach(image=>{image.onerror=()=>{image.onerror=null;image.src='/assets/default-avatar-dragonball.webp?v=20261103-card-back';};});
    document.getElementById('nav-logout').onclick=async e=>{
     const button=e.currentTarget;button.disabled=true;const error=document.getElementById('account-menu-error');
     try{const r=await (window.DragonNetwork?.fetch || fetch)('/api/auth/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Unable to log out. Please try again.');window.dispatchEvent(new Event('dragon:auth-signed-out'));}
     catch(e){error.hidden=false;error.textContent=e.message;button.disabled=false;}
    };
   }
   refreshAlerts();
  }catch{/* Keep the last usable account menu during a temporary failure. */}
  finally{
   sessionPending=false;
   if(version===authVersion)fallback();
   const preview=actions.querySelector('.account-loading-preview');
   if(preview){preview.removeAttribute('aria-busy');preview.setAttribute('aria-label','Account');}
   if(sessionQueued){sessionQueued=false;queueMicrotask(()=>refreshSession());}
  }
 }
 function renderAlerts(counts){
   const count=n=>Math.max(0,Math.floor(Number(n)||0));
   const badge=n=>count(n)?'<span class="account-badge">'+count(n)+'</span>':'';
   const markup='<a href="/forums/#messages">'+message+'<span>Messages</span>'+badge(counts.messages)+'</a><a href="/forums/#notifications">'+bell+'<span>Notifications</span>'+badge(counts.notifications)+'</a>';
   document.getElementById('community-nav-alerts').innerHTML=markup+'<a href="/mail/">'+icon('M3 5h18v14H3ZM3 5l9 7 9-7')+'<span>Mailbox</span></a>';
   const fa=document.getElementById('forum-alerts');if(fa){fa.hidden=false;fa.innerHTML=markup;}
   const toggle=document.getElementById('nav-toggle'),total=count(counts.messages)+count(counts.notifications);
   let mobile=document.getElementById('mobile-alert-count');if(toggle&&total){if(!mobile){mobile=document.createElement('span');mobile.id='mobile-alert-count';mobile.className='account-badge';toggle.append(mobile);}mobile.textContent=String(total);}else mobile?.remove();
 }
 async function refreshAlerts(){
  if(!identity || document.hidden)return;
  if(alertsPending){alertsQueued=true;return;}
  alertsPending=true;
  const version=authVersion,owner=identity;
  try{
   const response=await (window.DragonNetwork?.fetch || fetch)('/api/forum?view=alerts',{credentials:'same-origin',cache:'no-store'});
   if(version!==authVersion || owner!==identity)return;
   if(response.status===401){refreshSession();return;}
   if(!response.ok)return;
   const counts=await response.json();
   if(version===authVersion && owner===identity)renderAlerts(counts);
  }catch{/* Keep the last known counts on a temporary error. */}
  finally{
   alertsPending=false;
   if(alertsQueued){alertsQueued=false;queueMicrotask(refreshAlerts);}
  }
 }
 function showSignedOut(actions){
  identity='';
  profile=null;
  cachePreview(null);
  showCardView('v3');
  if(actions){
   actions.classList.remove('is-signed-in');
   actions.innerHTML='<a id="account-nav" class="account-nav-link" href="/account/">Log In</a>';
  }
  document.getElementById('mobile-alert-count')?.remove();
  const alerts=document.getElementById('forum-alerts');
  if(alerts){alerts.hidden=true;alerts.replaceChildren();}
 }
 document.addEventListener('click',e=>{
  // Forum inbox links can change only the hash, leaving the open menu over the inbox.
  const alert=e.target.closest('#community-nav-alerts a');
  if(isMobileMenu()){
   if(alert)document.querySelector('#nav-toggle[aria-expanded="true"]')?.click();
  }else if(alert||!e.target.closest('.account-dropdown')){
   document.querySelector('.account-dropdown')?.removeAttribute('open');
  }
 });
 document.addEventListener('keydown',e=>{const menu=document.querySelector('.account-dropdown[open]');if(e.key==='Escape'&&menu&&!isMobileMenu()){e.stopImmediatePropagation();menu.open=false;menu.querySelector('summary').focus();}},true);
 window.addEventListener('dragon:alerts',refreshAlerts);
 window.addEventListener('dragon:auth-signed-in',()=>{authVersion++;cachePreview(null);refreshSession(true);});
 window.addEventListener('dragon:auth-signed-out',()=>{
  authVersion++;
  showSignedOut(document.getElementById('account-nav-actions'));
  refreshSession(true);
 });
 function resume(){
  if(document.hidden || !away)return;
  away=false;
  refreshSession();
 }
 window.addEventListener('blur',()=>{away=true;});
 window.addEventListener('focus',resume);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)away=true;else resume();});
 window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  // Back/forward can restore a frozen page from before a preference change.
  const cached=preview();
  if(cached?.cardView)showCardView(cached.cardView);
  away=true;
  resume();
 });
 setInterval(()=>{
  if(document.hidden)return;
  if(!sessionKnown)refreshSession();
  else refreshAlerts();
 },30000);
 refreshSession();
})();
