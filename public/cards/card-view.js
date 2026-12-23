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
 // Old decks may reference the retired artwork for #1–50 and #158.
 const hasRestoration=number>=1&&number<=100;
 if(card.set!=='Saiyan Saga'||(!hasRestoration&&number!==158))continue;
 for(const original of [card.image,card.downloadImage]){
  if(!original)continue;
  const path=original.split('?')[0];
  const suffix=path.slice(prefix.length);
  const restored=hasRestoration?prefix+'restored/'+suffix:null;
  const pair={original,path,restored};
  images.set(path,pair);
  images.set(prefix+'classic/'+suffix,pair);
  if(restored)images.set(restored,pair);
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
 // Retain the stored account preference while replacing the artwork it selects.
 if(view==='classic'&&pair.restored)return pair.restored;
 return url.pathname===pair.path?source:pair.original;
}

if(typeof window!=='undefined')window.addEventListener('dragon:card-view-change',()=>{
 for(const element of document.querySelectorAll('img[src*="/assets/cards/"]:not([data-fixed-card-view]),a[download][href*="/assets/cards/"]')){
  const attr=element.tagName==='A'?'href':'src';
  const current=element.getAttribute(attr),next=cardViewImage(current);
  if(current!==next)element.setAttribute(attr,next);
 }
});
