import {cardPath} from '../cards/card-links.js';
import {isPersonality} from '../cards/card-types.js';
import {masteryCoverImage} from './gallery.js';

export function element(tag,css,text){
  const el=document.createElement(tag);
  if(css)el.className=css;
  if(text!==undefined)el.textContent=text;
  return el;
}
export function link(label,href,css='deck-text-link'){
  const a=element('a',css,label);
  a.href=href;
  return a;
}
export const deckURL=id=>'/decks/shared.html?id='+encodeURIComponent(id);
export function comments(deck){
  const a=link('', '/forums/topic/'+deck.topic_id,'pd-comments');
  a.setAttribute('aria-label',`${deck.comments} comments on ${deck.title}`);
  a.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>';
  a.append(String(deck.comments),element('span','',deck.comments===1?'Comment':'Comments'));
  return a;
}
export function byline(deck){
  const p=element('span','pd-by','by ');
  p.append(element('b','',deck.author),' · '+new Date(deck.created_at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}));
  return p;
}
export function mastery(deck){
  const span=element('span','pd-mastery'),image=masteryCoverImage(deck.mastery);
  if(image){
    const icon=element('span','pd-emblem'),img=element('img');
    img.alt='';img.src=image;icon.append(img);span.append(icon);
  }
  const label=element('span','',deck.mastery?.name || deck.style);
  if(deck.mastery?.set)label.append(element('small','',deck.mastery.set));
  span.append(label);
  return span;
}
export function portrait(deck){
  const span=element('span','pd-face');
  if(!deck.portrait){
    const fallback=element('img','pd-placeholder');
    fallback.src='/assets/default-avatar-dragonball.webp';
    fallback.alt=deck.character||'No portrait';
    span.append(fallback);
    return span;
  }
  const art=element('span','pd-art'),img=element('img');
  span.dataset.character=deck.character;
  span.style.setProperty('--character-color',deck.colors[0]);
  span.style.setProperty('--character-dark',deck.colors[1]);
  img.src=deck.portrait;img.alt=deck.character;img.decoding='async';
  art.append(img);span.append(art);
  return span;
}

// Keep a normal card URL for new tabs and when preview assets cannot load.
export function previewLink(anchor,card,deck){
  anchor.setAttribute('aria-haspopup','dialog');
  anchor.addEventListener('click',async event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    event.preventDefault();
    try{
      const {listedCard,openCardPreview}=await import('./card-preview.js?v=20261226-landscape');
      if(!anchor.isConnected)return;
      if(openCardPreview(deck?listedCard(card,deck):card,anchor))return;
    }catch{} // Fall through to the card page.
    location.assign(anchor.href);
  });
  return anchor;
}

function group(title,cards,deck){
  const section=element('section','pd-group'),heading=element('h3','',title);
  heading.append(element('span','',String(cards.reduce((n,c)=>n+c.qty,0))));
  const list=element('ul');
  for(const c of cards){
    const row=element('li'),label=c.name+(c.level?' Lv. '+c.level:'');
    row.append(element('span','',c.qty+' ×'),c.set&&c.number!=null?previewLink(link(label,cardPath(c)),c,deck):element('span','',label));
    list.append(row);
  }
  section.append(heading,list);
  return section;
}
// The selected Backer belongs to the MP stack. Any Life Deck copies are
// still listed with the ordinary cards and use the usual quantity controls.
function backerGroup(deck){
  const card=deck.backer;
  const section=element('section','pd-group pd-backer'),heading=element('h3','','GT Backer');
  heading.append(element('span','',card?'Excluded from total':'Required'));
  section.append(heading);
  if(!card)section.append(element('span','','No Backer selected'));
  else if(card.set&&card.number!=null){
    section.append(previewLink(link(card.name,cardPath(card)),card,deck),element('small','pd-by',card.set+' #'+card.number));
  }else section.append(element('span','',card.name));
  return section;
}
export function deckList(deck,needsBacker=false){
  const list=element('div','pd-list');
  const stack=deck.personalities.filter(Boolean);
  if(stack.length)list.append(group('Main Personality',stack,deck));
  if(deck.backer||needsBacker)list.append(backerGroup(deck));
  const groups=[['Mastery',[deck.masteryCard]],['Sensei',[deck.sensei]]];
  const piles=new Map([['Allies',[]],['Setups',[]],['Drills',[]],['Events',[]],['Physical Combat',[]],['Energy Combat',[]]]);
  for(const c of deck.cards){
    const type=isPersonality(c)?'Allies':({Setup:'Setups',Drill:'Drills',Event:'Events'})[c.type]||c.type||'Other';
    if(!piles.has(type))piles.set(type,[]);
    piles.get(type).push(c);
  }
  for(const [name,cards] of piles)groups.push([name,cards.sort((a,b)=>a.name.localeCompare(b.name))]);
  groups.push(['Sensei Deck',deck.senseiDeck]);
  for(const [name,items] of groups){
    const cards=items.filter(Boolean);
    if(cards.length)list.append(group(name,cards,deck));
  }
  if(!list.childElementCount)list.append(element('p','','No cards yet.'));
  return list;
}
export function forumDeck(deck){
  const post=element('div','pd-post'),head=element('div','pd-intro');
  const info=element('div','pd-title');
  info.append(element('strong','',deck.title),element('small','',deck.style+' · '+deck.card_count+' cards'));
  head.append(mastery(deck),info,link('View deck',deckURL(deck.share_id)),portrait(deck));
  post.append(head,deckList(deck));
  return post;
}
