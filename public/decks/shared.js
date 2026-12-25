import {fetchSharedDeck,qrPanel} from './public-qr.js?v=20261224-tabs-qr';
import {cardViewImage} from '../cards/card-view.js';
import {gtBackers} from '../cards/gt-backers.js';
import {element,link,portrait,byline,mastery,comments,deckList,previewLink} from './presentation.js?v=20261224-lightbox';
import {cardPath} from '../cards/card-links.js';

const root=document.getElementById('shared-deck');
const el=(tag,text)=>element(tag,'',text);

function gallery(deck,grid){
 for(const [title,cards] of [['Starting lineup',[...deck.personalities,deck.mastery,deck.sensei].filter(Boolean)],['Life Deck',deck.cards],['Sensei Deck',deck.senseiDeck]]){
  const section=el('section');section.className='account-card';section.append(el('h2',title+' · '+cards.reduce((n,c)=>n+(c.qty||1),0)));
  const list=el('div');list.className='shared-card-grid';
  for(const original of cards){let card=original;try{if(deck.personalities.some(p=>p?.id===original.id))card=gtBackers.preview(original,deck);}catch{}const figure=el('figure');
   try{const url=new URL(card.image,location.origin);if(url.protocol==='https:'||url.origin===location.origin){const img=el('img');img.src=cardViewImage(url.href);img.alt=card.name;img.loading='lazy';img.referrerPolicy='no-referrer';figure.append(img);}}catch{}
   const caption=el('figcaption',(card.qty||1)+' × '+card.name);
   if(figure.firstChild){
    const open=link('',card.set&&card.number!=null?cardPath(card):figure.firstChild.src,'gallery-card');
    open.setAttribute('aria-label','Preview '+card.name);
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
 if(info)header.append(portrait(info));
 panel.append(header);
 const bar=element('div','pd-summary');
 if(info)bar.append(mastery(info),element('span','',info.card_count+' cards'));
 else bar.append(element('span','',deck.tokui||'Shared deck'));
 const copy=element('button','deck-text-link','Copy link');
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(location.href);copy.textContent='Link copied';}catch{window.prompt('Copy deck link',location.href);}};
 bar.append(copy);
 panel.append(bar);
 if(info)panel.append(deckList(info));
 const grid=element('details','pd-grid');
 grid.append(el('summary','Card gallery'));
 if(deck.backer)grid.append(el('p','Backer: '+deck.backer.name+' · applies to all GT Hi-Tech levels'));
 if(info)grid.ontoggle=()=>{if(grid.open){gallery(deck,grid);grid.ontoggle=null;}};
 else{grid.open=true;gallery(deck,grid);}
 panel.append(grid,qrPanel(id,deck));
 root.replaceChildren(link('‹ Public Decks','/decks/?view=public','pd-back'),panel);
}catch(e){root.replaceChildren(el('h2','Shared deck'),el('p',e.message),link('Public Decks','/decks/?view=public'));}
