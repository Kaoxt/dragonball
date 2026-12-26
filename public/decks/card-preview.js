import {setupCardMotion} from '../card-motion.js?v=20261226-landscape';
import {cardViewImage,needsLandscapeRotation} from '../cards/card-view.js';
import {cardFromPath,cardPath} from '../cards/card-links.js';
import {catalog} from '../cards/catalog.js';
import {gtBackers} from '../cards/gt-backers.js';

// A discussion only carries printed set/number metadata. Resolve it locally
// so no saved image URL or additional account read is needed for the list.
export function listedCard(entry,deck){
  const current=card=>cardFromPath(cardPath(card),catalog);
  const card=current(entry);
  if(card?.gtHiTech&&deck.backer?.set&&deck.personalities.includes(entry)){
    try{return gtBackers.preview(card,{backer:current(deck.backer),tokui:deck.style});}
    catch{} // An outdated composite can still display its printed front.
  }
  return card;
}

// Reuse one motion controller and its observers across all cards on the page.
let viewer;
function createViewer(){
  const dialog=document.createElement('dialog');
  dialog.id='deck-card-lightbox';
  dialog.innerHTML=`<button type="button" class="site-close card-view-close" aria-label="Close card" autofocus></button>
    <div class="card-motion-stage" data-card-motion tabindex="0" role="group" aria-label="Tilt card with the pointer or arrow keys">
      <img id="deck-card-image" referrerpolicy="no-referrer" alt="">
    </div><p role="status" hidden>Card image unavailable.</p>`;
  document.body.append(dialog);
  const stage=dialog.querySelector('.card-motion-stage'),image=stage.querySelector('img');
  const status=dialog.querySelector('[role=status]');
  const motion=setupCardMotion(stage);
  let previous;
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    image.removeAttribute('src');
    if(previous?.isConnected)previous.focus({preventScroll:true});
    previous=null;
  });
  image.onload=()=>{
    const ratio=image.naturalWidth/image.naturalHeight;
    dialog.style.setProperty('--preview-ratio',String(needsLandscapeRotation(image.src)?1/ratio:ratio));
  };
  image.onerror=()=>{
    if(!dialog.open||!image.hasAttribute('src'))return;
    stage.hidden=true;status.hidden=false;
  };
  return (card,trigger)=>{
    previous=trigger;
    stage.hidden=false;status.hidden=true;
    dialog.setAttribute('aria-label',card.name);
    dialog.style.setProperty('--preview-ratio',String(card.width/card.height||5/7));
    image.alt=card.name;
    image.src=cardViewImage(card.image);
    motion.reset();
    dialog.showModal();
  };
}

export function openCardPreview(card,trigger){
  if(!card?.image)return false;
  viewer??=createViewer();
  viewer(card,trigger);
  return true;
}
