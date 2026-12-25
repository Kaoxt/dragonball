import {element,link} from './presentation.js?v=20261224-public';

export async function fetchSharedDeck(id){
  const response=await (window.DragonNetwork?.fetch||fetch)('/api/decks?share='+encodeURIComponent(id),{cache:'no-store'});
  const result=await response.json();
  if(!response.ok||!result.deck)throw Error(result.error||'Unable to load this deck.');
  return result.deck;
}

function closeButton(modal){
  const close=element('button','site-close');
  close.type='button';
  close.setAttribute('aria-label','Close QR code');
  close.innerHTML='<svg class="site-close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m4 4 16 16M20 4 4 20"/></svg>';
  close.onclick=()=>modal.close();
  return close;
}

// Keep a full-size view available for scanning dense decks on small screens.
function qrPreview(image,grid){
  const preview=element('button','pd-qr-preview');
  preview.type='button';
  preview.setAttribute('aria-haspopup','dialog');
  preview.setAttribute('aria-label','Enlarge '+image.alt);
  preview.append(image);
  preview.onclick=()=>{
    const zoom=element('dialog','pd-qr-zoom');
    zoom.setAttribute('aria-label',image.alt);
    zoom.style.setProperty('--qr-grid',grid+'px');
    zoom.append(closeButton(zoom),image.cloneNode());
    zoom.onclick=event=>{if(event.target===zoom||event.target.tagName==='IMG')zoom.close();};
    zoom.onclose=()=>zoom.remove();
    document.body.append(zoom);
    zoom.showModal();
  };
  return preview;
}

// Fetch just the chosen share. Never put the entire public collection in the browser.
export function qrPanel(id,deck){
  const panel=element('section','pd-export');
  const status=element('p','pd-qr-status','Creating QR code…');
  status.setAttribute('role','status');
  const actions=element('div','pd-qr-actions');
  const add=link('Add to My Decks','/decks/?view=library&copy='+encodeURIComponent(id),'pd-qr-add');
  const tip=element('p','pd-qr-tip');
  tip.append('Have a PNG? ',link('Import deck image','/decks/?view=library&import=1'));
  const info=element('div','pd-qr-info');
  info.append(element('h3','','Deck QR code'),status,actions,tip);
  panel.append(info);
  async function render(){
    status.replaceChildren('Creating QR code…');
    try{
      const [{drawDeckQR},source]=await Promise.all([import('./deck-image.js?v=20261225-dragon-qr'),deck||fetchSharedDeck(id)]);
      const canvas=await drawDeckQR(source);
      const img=element('img','pd-qr-image');
      img.src=canvas.toDataURL('image/png');
      img.alt='Deck QR code for '+source.name;
      const download=link('Download QR code',img.src,'pd-qr-download');
      download.download=(source.name.replace(/[^a-z0-9_-]+/gi,'-')||'deck')+'-qr.png';
      panel.prepend(qrPreview(img,canvas.dataset.qrGrid));
      status.textContent='Tap to enlarge or download the code to share this deck.';
      actions.append(download,add);
    }catch(error){
      const retry=element('button','deck-text-link','Try again');
      retry.type='button';
      retry.onclick=render;
      status.replaceChildren(error.message||'Unable to create the QR code.',' ',retry);
    }
  }
  render();
  return panel;
}

export function qrButton(deck){
  const button=element('button','pd-qr-open');
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-label','QR code for '+deck.title);
  button.innerHTML='<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M1 1h8v8H1zM3 3v4h4V3zm8-2h8v8h-8zm2 2v4h4V3zM1 11h8v8H1zm2 2v4h4v-4z"/><path d="M4 4h2v2H4zm10 0h2v2h-2zM4 14h2v2H4zm7-3h4v4h-2v-2h-2zm6 0h2v4h-2zm-6 6h2v2h-2zm4-2h2v2h2v2h-4z"/></svg>QR code';
  button.onclick=()=>{
    const modal=element('dialog','pd-qr-dialog');
    modal.setAttribute('aria-labelledby','pd-qr-title');
    const name=element('h2','',deck.title);
    name.id='pd-qr-title';
    const close=closeButton(modal);
    modal.onclose=()=>modal.remove();
    modal.append(element('div','pd-qr-label','Share deck'),name,qrPanel(deck.share_id),close);
    document.body.append(modal);
    modal.showModal();
  };
  return button;
}
