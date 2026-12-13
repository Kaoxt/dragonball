import {catalog} from './catalog.js';

const prefix='/assets/cards/';
const images=new Map();
const updatedHiTechImages=new Map();
for(const card of catalog){
 if(card.rarity==='Hi-Tech' || /(?:^|-)ht(?:-|$)/i.test(card.id)){
  for(const current of [card.image,card.downloadImage]){
   let path=current?.split('?')[0];
   if(!/-(?:powers|opened|paint)\.webp$/.test(path))continue;
   while(/-(?:opened|powers|art-review|no-silhouette|paint)\.webp$/.test(path)){
    path=path.replace(/-(?:opened|powers|art-review|no-silhouette|paint)\.webp$/,'.webp');
    updatedHiTechImages.set(path,current);
   }
  }
 }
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
 if(updatedHiTechImages.has(canonicalPath))return updatedHiTechImages.get(canonicalPath);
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
