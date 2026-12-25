import {catalog} from './catalog.js';

const prefix='/assets/cards/';
// Packaging fills this set with verified R2 additions beyond the original 200.
const extraRestorations=new Set(["saiyan-0P1-goku-silver-variant","saiyan-0P2-piccolo-silver-variant","saiyan-0P3-vegeta-silver-variant","saiyan-0P4-raditz-silver-variant","saiyan-0P5-gohan-silver-variant","saiyan-0P6-krillin-silver-variant","saiyan-0P7-nappa-silver-variant","saiyan-201-the-tail-grows-back","saiyan-202-gokus-lucky-break","saiyan-203-saiyan-truce-card","saiyan-204-battle-pausing","saiyan-205-grabbing-the-tail","saiyan-206-nappas-blinding-stare","saiyan-207-power-gifting","saiyan-208-terrible-wounds","saiyan-209-broken-scouter","saiyan-210-raditz-flying-kick","saiyan-211-tien-mind-reading-trick","saiyan-212-piccolos-flight","saiyan-213-plant-two-saibaimen","saiyan-214-gohans-father-save","saiyan-215-krillins-drill","saiyan-216-krillins-energy-disk","saiyan-217-ribs-broken","saiyan-218-unexpected-allies","saiyan-219-raditz-energy-burst","saiyan-220-vegetas-stance","saiyan-221-vegetas-quickness-drill","saiyan-222-bulma-finds-a-dragon-ball","saiyan-223-bulma-finds-a-drill","saiyan-224-baba-witch-viewing-drill","saiyan-225-babas-energy-blast","saiyan-226-t-rex-defense","saiyan-227-t-rex-offense","saiyan-228-vegetas-plans","saiyan-229-ally-wins","saiyan-230-chiaotzus-drill","saiyan-231-gokus-mixing-drill","saiyan-232-red-life-attack-drill","saiyan-233-blue-life-defense-drill","saiyan-234-orange-focusing-drill","saiyan-235-black-shadow-drill","saiyan-236-saiyan-power-drill","saiyan-237-gokus-capturing-drill","saiyan-238-king-kais-calming","saiyan-239-roshis-calming","saiyan-240-vegetas-trick","saiyan-241-vegetas-dragonball-capture","saiyan-242-dream-machine-battle","saiyan-243-saibaimen","saiyan-244-saibaimen","saiyan-245-saibaimen","saiyan-246-saibaimen","saiyan-247-gokus-truce","saiyan-248-gokus-plan","saiyan-249-medic-kit","saiyan-250-chiaotzus-physical-defense"]);
const images=new Map();
for(const card of catalog){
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
