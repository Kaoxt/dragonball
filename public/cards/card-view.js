import {catalog} from './catalog.js';

const prefix='/assets/cards/';
const images=new Map();
for(const card of catalog){
 const number=Number(card.number);
 if(card.set!=='Saiyan Saga'||!(number>=1&&number<=50||number===158))continue;
 for(const original of [card.image,card.downloadImage]){
  if(!original)continue;
  const path=original.split('?')[0];
  const classic=prefix+'classic/'+path.slice(prefix.length);
  images.set(path,{original,classic});
  images.set(classic,{original,classic});
 }
}

export function cardViewImage(source,view=globalThis.document?.documentElement?.dataset?.cardView,origin=globalThis.location?.origin){
 if(!source||!source.includes(prefix))return source;
 let url;
 try{url=new URL(source,origin);if(url.origin!==origin)return source;}catch{return source;}
 const canonicalPath=url.pathname.replace(/\.jpg$/,'.webp');
 const pair=images.get(canonicalPath);
 if(!pair)return source;
 if(view==='classic')return pair.classic;
 return canonicalPath!==url.pathname||url.pathname.startsWith(prefix+'classic/')?pair.original:source;
}

if(typeof window!=='undefined')window.addEventListener('dragon:card-view-change',()=>{
 for(const element of document.querySelectorAll('img[src*="/assets/cards/"]:not([data-fixed-card-view]),a[download][href*="/assets/cards/"]')){
  const attr=element.tagName==='A'?'href':'src';
  const current=element.getAttribute(attr),next=cardViewImage(current);
  if(current!==next)element.setAttribute(attr,next);
 }
});
