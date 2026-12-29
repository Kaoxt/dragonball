import {fetchSharedDeck,qrPanel} from './public-qr.js?v=20261228-avatars-directory';
import {cardViewImage,thumbnailLayout} from '../cards/card-view.js';
import {gtBackers} from '../cards/gt-backers.js';
import {element,link,portrait,byline,comments,deckList,previewLink} from './presentation.js?v=20261228-avatars';
import {cardPath} from '../cards/card-links.js';
import {deckSize} from './store.js?v=20261228-avatars';
import {deckAvatars} from './avatars.js?v=20261228-avatars';

const root=document.getElementById('shared-deck');
const el=(tag,text)=>element(tag,'',text);

function gallery(deck,grid){
 const stack=deck.personalities.filter(Boolean);
 const extras=[deck.mastery,deck.sensei].filter(Boolean);
 const groups=[['Main Personality',stack]];
 if(extras.length)groups.push(['Mastery and Sensei',extras]);
 groups.push(['Life Deck',deck.cards],['Sensei Deck',deck.senseiDeck]);
 for(const [title,cards] of groups){
  const section=el('section');section.className='account-card';section.append(el('h2',title+' · '+cards.reduce((n,c)=>n+(c.qty||1),0)));
  if(cards===stack){
   if(deck.backer)stack.push(deck.backer);
   else if(gtBackers.needsBacker(deck))section.append(el('p','GT Backer required · No Backer selected'));
  }
  const list=el('div');list.className='shared-card-grid';
  for(const original of cards){let card=original;try{if(deck.personalities.some(p=>p?.id===original.id))card=gtBackers.preview(original,deck);}catch{}const figure=el('figure');
   try{const url=new URL(card.image,location.origin);if(url.protocol==='https:'||url.origin===location.origin){const img=el('img');img.src=cardViewImage(url.href);img.alt=card.name;img.loading='lazy';img.referrerPolicy='no-referrer';figure.append(img);}}catch{}
   const caption=el('figcaption',original===deck.backer?'GT Backer · '+card.name+' · Excluded from total':(card.qty||1)+' × '+card.name);
   if(figure.firstChild){
    const open=link('',card.set&&card.number!=null?cardPath(card):figure.firstChild.src,'gallery-card');
    open.setAttribute('aria-label','Preview '+card.name);
    open.dataset.layout=thumbnailLayout(card);
    open.append(figure.firstChild);
    figure.append(previewLink(open,card));
   }
   figure.append(caption);list.append(figure);
  }
  section.append(cards.length?list:el('p','No cards.'));grid.append(section);
 }
}

try{
 const id=new URLSearchParams(location.search).get('id');
 if(!id)throw Error('No shared deck selected.');
 const deck=await fetchSharedDeck(id),info=deck.discussion;
 document.title=deck.name+' | Dragon Ball OCG';
 const panel=element('article','pd-surface pd-detail'),header=element('div','pd-intro');
 const title=element('div','pd-title');
 title.append(element('h2','',deck.name||'Untitled deck'));
 if(info)title.append(byline(info));
 header.append(title);
 if(info)header.append(comments(info));
 header.append(link('Open deck builder','/decks/?view=builder','pd-new'));
 const avatar=info || deckAvatars(deck).selected;
 if(avatar)header.append(portrait(avatar));
 panel.append(header);
 const size=info?.card_count??deckSize(deck);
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
