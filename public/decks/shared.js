import {fetchSharedDeck,qrPanel} from './public-qr.js?v=20261228-avatars-directory';
import {gallery} from './card-gallery.js';
import {gtBackers} from '../cards/gt-backers.js';
import {element,link,portrait,byline,comments,deckList,deckSummary} from './presentation.js?v=20261228-formats';
import {deckFormatLabel} from './format.js';
import {deckSize} from './store.js?v=20261228-avatars';
import {deckAvatars} from './avatars.js?v=20261228-avatars';

const root=document.getElementById('shared-deck');
const el=(tag,text)=>element(tag,'',text);

try{
 const id=new URLSearchParams(location.search).get('id');
 if(!id)throw Error('No shared deck selected.');
 const deck=await fetchSharedDeck(id),info=deck.discussion;
 document.title=deck.name+' | Dragon Ball OCG';
 const panel=element('article','pd-surface pd-detail'),header=element('div','pd-intro');
 const title=element('div','pd-title');
 title.append(element('h2','',deck.name||'Untitled deck'));
 if(info)title.append(byline(info));
 const size=info?.card_count??deckSize(deck);
 const format=info?.format??deckFormatLabel(deck);
 if(format)title.append(deckSummary(info?.style||deck.tokui,size,format));
 header.append(title);
 if(info)header.append(comments(info));
 header.append(link('Open deck builder','/decks/?view=builder','pd-new'));
 const avatar=info || deckAvatars(deck).selected;
 if(avatar)header.append(portrait(avatar));
 panel.append(header);
 const total=element('div','pd-total','Total ');
 total.append(el('strong',size+(size===1?' card':' cards')));
 const grid=element('details','pd-grid');
 grid.append(el('summary','Card gallery'));
 if(info){
  grid.ontoggle=()=>{if(grid.open){gallery(deck,grid);grid.ontoggle=null;}};
  panel.append(deckList({...info,backer:deck.backer??info.backer,style:deck.tokui??info.style},gtBackers.needsBacker(deck)),total,grid);
 }else{
  grid.open=true;gallery(deck,grid);
  panel.append(grid,total);
 }
 panel.append(qrPanel(id,deck));
 root.replaceChildren(link('‹ Public Decks','/decks/?view=public','pd-back'),panel);
}catch(e){root.replaceChildren(el('h2','Shared deck'),el('p',e.message),link('Public Decks','/decks/?view=public'));}
