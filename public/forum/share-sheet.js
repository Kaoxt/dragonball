// Local artwork only. A service receives the link when its shortcut is followed.
const icons={
  copy:'M8 2h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm0 2v12h11V4ZM2 7h2v13h12v2H4a2 2 0 0 1-2-2Z',
  x:'M2 2h6.1l5.2 7.1L19.6 2h2.1l-7.4 8.4L22 22h-6.1l-5.7-8.1L3.1 22H1l8.2-9.4ZM5 3.6l11.7 16.8H19L7.3 3.6Z',
  facebook:'M22.6 12A10.6 10.6 0 1 0 10.1 22.4V15H7.4v-3h2.7V9.7c0-2.7 1.6-4.2 4-4.2 1.2 0 2.4.2 2.4.2v2.6h-1.4c-1.3 0-1.7.8-1.7 1.7v2h3l-.5 3h-2.5v7.5A10.6 10.6 0 0 0 22.6 12Z',
  reddit:'M11.5 8.2 13 2l4.7 1a1.9 1.9 0 1 1-.3 1.2L14 3.5l-1 4.7c2.1.1 4.1.7 5.5 1.7a2.7 2.7 0 1 1 2.4 4.5v.4c0 3.6-4 6.3-8.9 6.3s-8.9-2.7-8.9-6.3v-.4a2.7 2.7 0 1 1 2.4-4.5c1.5-1 3.7-1.6 6-1.7ZM7 14a1.6 1.6 0 1 0 3.2 0A1.6 1.6 0 0 0 7 14Zm6.8 0a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 0 0-3.2 0ZM8 17.7q4 3.3 8 0l-.8-.9q-3.2 2.5-6.4 0Z',
  email:'M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2l-10 7ZM2 8l10 7 10-7v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z',
  pinterest:'M12 1.3a10.7 10.7 0 0 0-4 20.6c0-1 .1-2.3.3-3.2l1.4-5.8s-.4-.8-.4-1.9c0-1.7 1-2.9 2.2-2.9 1 0 1.5.8 1.5 1.6 0 1.1-.7 2.6-1 4.1-.3 1.2.6 2.2 1.8 2.2 2.1 0 3.5-2.7 3.5-5.9 0-2.5-1.7-4.4-4.8-4.4-3.5 0-5.7 2.6-5.7 5.5 0 1 .3 2 1 2.6l.1.4-.3 1.3c0 .3-.3.4-.6.3-1.5-.7-2.3-2.7-2.3-4.8 0-3.6 3-7.1 8-7.1 4.1 0 7.1 2.9 7.1 6.5 0 4.4-2.4 7.7-5.9 7.7-1.2 0-2.4-.7-2.8-1.5l-.8 3c-.2.9-.7 2-1.2 2.7A10.7 10.7 0 1 0 12 1.3Z'
};

function icon(name){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',icons[name]);
  path.setAttribute('fill','currentColor');
  path.setAttribute('fill-rule','evenodd');
  svg.append(path);
  return svg;
}

function shortcut(label,href,brand){
  const link=document.createElement('a');
  link.href=href;
  if(!href.startsWith('mailto:')){
    link.target='_blank';
    link.rel='noopener noreferrer nofollow';
  }
  if(brand){
    link.dataset.brand=brand;
    link.setAttribute('aria-label',label);
    link.title=label;
    link.append(icon(brand));
  }else link.textContent=label;
  return link;
}

export function openShareSheet({url,title,trigger=document.activeElement}){
  const previous=document.getElementById('forum-share-sheet');
  if(previous?.open)return previous;
  previous?.remove();
  const opener=trigger?.closest('.forum-post-actions')?.querySelector('summary')||trigger;
  const sheet=document.createElement('dialog');
  sheet.id='forum-share-sheet';
  sheet.setAttribute('aria-label','Share');
  sheet.innerHTML=`
    <button type="button" class="share-handle" aria-label="Close share options"></button>
    <div class="share-panel">
      <button type="button" class="share-copy" aria-label="Copy link" autofocus><span role="status"></span></button>
      <div class="share-channels" role="group" aria-label="Share options"></div>
      <button type="button" class="share-more">More sharing options…</button>
      <div class="share-extra" id="forum-share-extra" hidden>
        <input aria-label="Share link" readonly>
        <div class="share-links"></div>
      </div>
    </div>`;
  const handle=sheet.querySelector('.share-handle');
  const copy=sheet.querySelector('.share-copy'),status=copy.querySelector('span');
  const more=sheet.querySelector('.share-more'),extra=sheet.querySelector('.share-extra');
  const field=extra.querySelector('input');
  const link=encodeURIComponent(url),name=encodeURIComponent(title.replace(/[\r\n]+/g,' '));
  copy.prepend(icon('copy'));
  status.textContent=field.value=url;
  sheet.querySelector('.share-channels').append(
    shortcut('Share on X','https://twitter.com/intent/tweet?url='+link+'&text='+name,'x'),
    shortcut('Share on Facebook','https://www.facebook.com/sharer/sharer.php?u='+link,'facebook'),
    shortcut('Share on Reddit','https://www.reddit.com/submit?url='+link+'&title='+name,'reddit'),
    shortcut('Share by email','mailto:?subject='+name+'&body='+link,'email'),
    shortcut('Share on Pinterest','https://www.pinterest.com/pin/create/button/?url='+link+'&description='+name,'pinterest')
  );
  extra.querySelector('.share-links').append(
    shortcut('WhatsApp','https://wa.me/?text='+name+'%20'+link),
    shortcut('Telegram','https://t.me/share/url?url='+link+'&text='+name),
    shortcut('Bluesky','https://bsky.app/intent/compose?text='+name+'%20'+link)
  );

  // Keep a selectable link available if clipboard or system sharing is restricted.
  function showExtra(show){
    extra.hidden=!show;
    more.setAttribute('aria-controls',extra.id);
    more.setAttribute('aria-expanded',String(show));
    if(show){field.focus();field.select();}
  }
  if(!navigator.share)showExtra(false);
  field.onclick=()=>field.select();
  let feedback;
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(url);
      clearTimeout(feedback);
      status.textContent='Link copied';
      feedback=setTimeout(()=>{status.textContent=url;},2000);
    }catch{showExtra(true);}
  };
  more.onclick=async()=>{
    if(!navigator.share||!extra.hidden)return showExtra(extra.hidden);
    try{await navigator.share({title,url});dismiss();}
    catch(error){if(error.name!=='AbortError')showExtra(true);}
  };

  function dismiss(){
    if(!sheet.open||sheet.classList.contains('closing'))return;
    sheet.classList.add('closing');
    const exit=sheet.getAnimations().find(animation=>animation.transitionProperty==='transform');
    if(exit)exit.finished.then(()=>sheet.close(),()=>sheet.close());
    else sheet.close();
  }
  sheet.oncancel=event=>{event.preventDefault();dismiss();};
  sheet.onclick=event=>{if(event.target===sheet)dismiss();};
  sheet.onclose=()=>{
    clearTimeout(feedback);
    if(!sheet.isConnected)return;
    sheet.remove();
    if(opener?.isConnected)opener.focus({preventScroll:true});
  };

  // A tap on the handle dismisses it too. A short drag snaps back into place.
  let startY,offset=0;
  handle.onpointerdown=event=>{
    if(!event.isPrimary||event.button!==0)return;
    startY=event.clientY;
    offset=0;
    handle.setPointerCapture(event.pointerId);
    sheet.classList.add('dragging');
  };
  handle.onpointermove=event=>{
    if(!handle.hasPointerCapture(event.pointerId))return;
    offset=Math.max(0,event.clientY-startY);
    sheet.style.setProperty('--share-drag',offset+'px');
  };
  handle.onpointercancel=()=>{offset=0;};
  handle.onlostpointercapture=()=>{
    sheet.classList.remove('dragging');
    sheet.style.removeProperty('--share-drag');
    if(offset>=52)dismiss();
  };
  handle.onclick=event=>{if(!event.detail||offset<6)dismiss();};
  document.body.append(sheet);
  sheet.showModal();
  return sheet;
}
