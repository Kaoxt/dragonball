import {cardViewImage} from '../cards/card-view.js';
import {gtBackers} from '../cards/gt-backers.js';
import {element,link,portrait,byline,mastery,comments,deckList} from './presentation.js?v=20261224-public';

const root=document.getElementById('shared-deck');
const el=(tag,text)=>element(tag,'',text);

function gallery(deck,grid){
 for(const [title,cards] of [['Starting lineup',[...deck.personalities,deck.mastery,deck.sensei].filter(Boolean)],['Life Deck',deck.cards],['Sensei Deck',deck.senseiDeck]]){
  const section=el('section');section.className='account-card';section.append(el('h2',title+' · '+cards.reduce((n,c)=>n+(c.qty||1),0)));
  const list=el('div');list.className='shared-card-grid';
  for(const original of cards){let card=original;try{if(deck.personalities.some(p=>p?.id===original.id))card=gtBackers.preview(original,deck);}catch{}const figure=el('figure');
   try{const url=new URL(card.image,location.origin);if(url.protocol==='https:'||url.origin===location.origin){const img=el('img');img.src=cardViewImage(url.href);img.alt=card.name;img.loading='lazy';img.referrerPolicy='no-referrer';figure.append(img);}}catch{}
   figure.append(el('figcaption',(card.qty||1)+' × '+card.name));list.append(figure);
  }
  section.append(cards.length?list:el('p','No cards.'));grid.append(section);
 }
}

function shareImage(deck){
 const block=element('details','pd-export');
 const summary=element('summary','','Share image');
 const status=element('p','','Open the image to create a copy.');
 block.append(summary,status);
 let url;
 block.ontoggle=async function createImage(){
  if(!block.open||url)return;
  block.ontoggle=null;
  status.textContent='Creating deck image…';
  try{
   const {drawDeckImage}=await import('./deck-image.js');
   const canvas=await drawDeckImage(deck);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob)throw Error('Could not create the deck image.');
   url=URL.createObjectURL(blob);
   const download=link('Download deck image (PNG)',url,'pd-new');
   download.download=(deck.name.replace(/[^a-z0-9_-]+/gi,'-')||'deck')+'-dragonball.png';
   const img=element('img');img.src=url;img.alt='Import code for '+deck.name;
   status.replaceChildren('Download this image, then select ',link('Import deck image','/decks/?view=library&import=1'),' in My Decks to save a new private copy.');
   block.append(download,img);
   window.addEventListener('pagehide',event=>{if(!event.persisted)URL.revokeObjectURL(url);});
  }catch(error){
   status.textContent=error.message||'Unable to generate this deck image.';
   block.ontoggle=createImage;
  }
 };
 return block;
}

try{
 const id=new URLSearchParams(location.search).get('id');
 if(!id)throw Error('No shared deck selected.');
 const response=await (window.DragonNetwork?.fetch||fetch)('/api/decks?share='+encodeURIComponent(id),{cache:'no-store'});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Unable to load this deck.');
 const deck=result.deck,info=deck.discussion;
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
 panel.append(bar,shareImage(deck));
 if(info)panel.append(deckList(info));
 const grid=element('details','pd-grid');
 grid.append(el('summary','Card gallery'));
 if(deck.backer)grid.append(el('p','Backer: '+deck.backer.name+' · applies to all GT Hi-Tech levels'));
 if(info)grid.ontoggle=()=>{if(grid.open){gallery(deck,grid);grid.ontoggle=null;}};
 else{grid.open=true;gallery(deck,grid);}
 panel.append(grid);
 root.replaceChildren(link('‹ Public Decks','/decks/?view=public','pd-back'),panel);
}catch(e){root.replaceChildren(el('h2','Shared deck'),el('p',e.message),link('Public Decks','/decks/?view=public'));}
