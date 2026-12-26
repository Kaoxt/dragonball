import {catalog} from './catalog.js';

const prefix='/assets/cards/';
// Packaging fills this set with verified R2 additions beyond the original 200.
const extraRestorations=new Set([]);
const images=new Map();
const landscapeIds=new Set(),landscapeSources=new Set();
for(const card of catalog){
 if(card.width>card.height){
  landscapeIds.add(card.id);
  for(const path of [card.image,card.downloadImage])if(path)landscapeSources.add(path.split('?')[0]);
  for(const folder of ['','downloads/'])landscapeSources.add(prefix+'restored/'+folder+card.id+'.webp');
 }
 const number=Number(card.number);
 const hasRestoration=(card.set==='Saiyan Saga'&&number>=1&&number<=200)||extraRestorations.has(card.id);
 const hiTech=card.rarity==='Hi-Tech'||/(?:^|-)ht(?:-|$)/i.test(card.id);
 if(!hasRestoration&&!hiTech)continue;
 for(const [original,folder] of [[card.image,''],[card.downloadImage,'downloads/']]){
  if(!original)continue;
  const path=original.split('?')[0];
  const pair={original,path};
  if(hasRestoration){
   // Restorations use the stable card ID, independent of V3 artwork revisions.
   const suffix=folder+card.id+'.webp';
   pair.restored=prefix+'restored/'+suffix;
   images.set(path,pair);
   images.set(prefix+'classic/'+suffix,pair);
   images.set(pair.restored,pair);
  }
  // Saved Hi-Tech URLs must follow the selected view at either resolution.
  if(hiTech&&(hasRestoration||/-(?:powers|opened|paint)\.webp$/.test(path))){
   let previous=path;
   while(/-(?:opened|powers|art-review|no-silhouette|paint)\.webp$/.test(previous)){
    previous=previous.replace(/-(?:opened|powers|art-review|no-silhouette|paint)\.webp$/,'.webp');
    images.set(previous,pair);
   }
  }
 }
}

// Layout belongs to the printed card. The native V3 file is already wide,
// while Score Original exports retain the print's portrait storage dimensions.
export function isLandscapeCard(card){
 if(!card)return false;
 if(typeof card!=='string')return landscapeIds.has(card.id)||isLandscapeCard(card.image);
 if(landscapeIds.has(card))return true;
 if(!card.includes(prefix))return false;
 try{
  const origin=globalThis.location?.origin||'https://dragonballocg.com';
  const url=new URL(card,origin);
  return url.origin===origin&&landscapeSources.has(url.pathname.replace(/\.jpg$/,'.webp'));
 }catch{return false;}
}

export function needsLandscapeRotation(source){
 return isLandscapeCard(source)&&typeof source==='string'&&source.includes(prefix+'restored/');
}

export function cardViewImage(source,view=globalThis.document?.documentElement?.dataset?.cardView,origin=globalThis.location?.origin){
 if(!source||!source.includes(prefix))return source;
 let url;
 try{url=new URL(source,origin);if(url.origin!==origin)return source;}catch{return source;}
 const canonicalPath=url.pathname.replace(/\.jpg$/,'.webp');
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
