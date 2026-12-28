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
      const {drawDeckQR}=await import('./deck-image.js?v=20261225-dragon-qr');
      const canvas=await drawDeckQR(deck);
      const img=element('img','pd-qr-image');
      img.src=canvas.toDataURL('image/png');
      img.alt='Deck QR code for '+deck.name;
      const download=link('Download QR code',img.src,'pd-qr-download');
      download.download=(deck.name.replace(/[^a-z0-9_-]+/gi,'-')||'deck')+'-qr.png';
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
