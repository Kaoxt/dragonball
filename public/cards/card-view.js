import {catalog} from './catalog.js';

const prefix='/assets/cards/';
// Packaging fills this set with verified R2 additions beyond the original 200.
const extraRestorations=new Set(["frieza-001-orange-planet-destruction","frieza-002-orange-kamehameha-attack","frieza-003-orange-taunting-attack","frieza-004-red-energy-suspension","frieza-005-red-energy-disk","frieza-006-red-energy-disk-blasting","frieza-007-blue-energy-flight","frieza-008-recoome-boom","frieza-009-saiyan-rapture","frieza-010-saiyan-concussion-punch","frieza-011-saiyan-rapid-deflection","frieza-012-saiyan-energy-focus","frieza-013-empowerment","frieza-014-gokus-righteous-force","frieza-015-gohans-temper","frieza-016-tiens-jolting-aura","frieza-017-vegetas-jolting-slash","frieza-018-saiyan-concentration","frieza-019-powerful-followers","frieza-020-straining-floating-attack-move","frieza-021-straining-blasting-move","frieza-022-straining-energy-move","frieza-023-straining-defense-move","frieza-024-straining-blocking-move","frieza-025-straining-focusing-move","frieza-026-a-hospital-stay","frieza-027-orange-thumbs-up","frieza-028-orange-fist-detonation","frieza-029-gokus-sudden-outburst","frieza-030-time-is-a-warriors-tool","frieza-031-dodoria-energy-attack","frieza-032-dodoria-flames-of-fury","frieza-033-jeice-flash-attack","frieza-034-saiyan-planet-explosion","frieza-035-saiyan-focusing-power","frieza-036-alien-anger","frieza-037-jeice","frieza-038-dodoria","frieza-039-tien","frieza-040-yamcha","frieza-041-chi-chi","frieza-042-bulma","frieza-043-chiaotzu","frieza-044-yajirobe-the-hero","frieza-045-guldo","frieza-046-guldo","frieza-047-guldo","frieza-048-dende-the-unlikely-hero","frieza-049-frieza-smiles","frieza-050-captain-ginyu-realization","frieza-051-jeice-shouts","frieza-052-jeice-comet-attack","frieza-053-dodoria-boom","frieza-054-gokus-energy-absorption","frieza-055-guldos-time-freeze-drill","frieza-056-gohans-anger-blast","frieza-057-krillins-anger-blast","frieza-058-tiens-power-burst","frieza-059-yamchas-skillful-defense","frieza-060-vegetas-gallic-gun","frieza-061-vegetas-powering-up","frieza-062-captain-ginyus-visionary-attack","frieza-063-yajirobes-gifting-drill","frieza-064-chiaotzus-glaring-power","frieza-065-red-energy-defense-drill","frieza-066-blue-mental-drill","frieza-067-orange-destruction-drill","frieza-068-black-zarbon-transformation-drill","frieza-069-red-phasing-drill","frieza-070-blue-allies-drill","frieza-071-orange-leg-drill","frieza-072-black-energy-stamina-drill","frieza-073-red-implosion-drill","frieza-074-captain-ginyu-reversal-drill","frieza-075-jeices-style-drill","frieza-076-vegetas-getting-bashed-drill","frieza-077-dende-healing-drill","frieza-078-gohan-anger-drill","frieza-079-friezas-influencing-drill","frieza-080-black-erasing-drill","frieza-081-krillin-s-power-block","frieza-082-black-standing-position","frieza-083-black-right-cross","frieza-084-black-driving-leg-thrust","frieza-085-straining-outburst-move","frieza-086-straining-neck-move","frieza-087-krillin-s-concentration","frieza-088-hero-enraged","frieza-089-vegeta-on-namek","frieza-090-krillin-on-namek","frieza-091-nappa-restored","frieza-092-raditz-restored","frieza-093-goku-on-namek","frieza-094-piccolo","frieza-095-gohan","frieza-096-nail-the-namekian","frieza-097-straining-force-positioning-move","frieza-098-blue-stance","frieza-099-blue-energy-outburst","frieza-100-kami-as-your-ally","frieza-101-hero-teamwork-drill","frieza-102-villain-s-teamwork-drill","frieza-103-human-technology","frieza-104-power","frieza-105-dende-s-help","frieza-106-goku-s-super-saiyan-blast","frieza-107-piccolo-s-wisdom","frieza-108-yamcha-s-good-wishes","frieza-109-captain-ginyu-s-sacrifice","frieza-110-nail-the-namekian-hero","frieza-111-krillin-s-power-tap","frieza-112-black-swift-elbow-strike","frieza-113-kami-fades","frieza-114-gohan-s-stomp","frieza-115-piccolo-s-stomp","frieza-116-goku-s-quickness","frieza-117-nail-inspired","frieza-118-the-plan","frieza-119-mommy-s-coming-dear","frieza-120-bulma-s-scouter","frieza-121-this-too-shall-pass","frieza-122-focusing-is-everything","frieza-123-red-foot-jolt","frieza-124-frieza-the-master","frieza-125-super-saiyan-goku","frieza-p1-it-s-just-not-worth-it","frieza-p10-orange-forceful-kick","frieza-p11-vegeta-s-lunge","frieza-p2-captain-ginyu-transformed","frieza-p3-calming-sanctuary","frieza-p4-dragon-s-glare","frieza-p5-frieza-s-force-bubble","frieza-p6-the-last-wish","frieza-p7-friends-help-friends","frieza-p8-goku-s-good-swift-kick","frieza-p9-red-blocking-hand","saiyan-0P1-goku-silver-variant","saiyan-0P2-piccolo-silver-variant","saiyan-0P3-vegeta-silver-variant","saiyan-0P4-raditz-silver-variant","saiyan-0P5-gohan-silver-variant","saiyan-0P6-krillin-silver-variant","saiyan-0P7-nappa-silver-variant","saiyan-201-the-tail-grows-back","saiyan-202-gokus-lucky-break","saiyan-203-saiyan-truce-card","saiyan-204-battle-pausing","saiyan-205-grabbing-the-tail","saiyan-206-nappas-blinding-stare","saiyan-207-power-gifting","saiyan-208-terrible-wounds","saiyan-209-broken-scouter","saiyan-210-raditz-flying-kick","saiyan-211-tien-mind-reading-trick","saiyan-212-piccolos-flight","saiyan-213-plant-two-saibaimen","saiyan-214-gohans-father-save","saiyan-215-krillins-drill","saiyan-216-krillins-energy-disk","saiyan-217-ribs-broken","saiyan-218-unexpected-allies","saiyan-219-raditz-energy-burst","saiyan-220-vegetas-stance","saiyan-221-vegetas-quickness-drill","saiyan-222-bulma-finds-a-dragon-ball","saiyan-223-bulma-finds-a-drill","saiyan-224-baba-witch-viewing-drill","saiyan-225-babas-energy-blast","saiyan-226-t-rex-defense","saiyan-227-t-rex-offense","saiyan-228-vegetas-plans","saiyan-229-ally-wins","saiyan-230-chiaotzus-drill","saiyan-231-gokus-mixing-drill","saiyan-232-red-life-attack-drill","saiyan-233-blue-life-defense-drill","saiyan-234-orange-focusing-drill","saiyan-235-black-shadow-drill","saiyan-236-saiyan-power-drill","saiyan-237-gokus-capturing-drill","saiyan-238-king-kais-calming","saiyan-239-roshis-calming","saiyan-240-vegetas-trick","saiyan-241-vegetas-dragonball-capture","saiyan-242-dream-machine-battle","saiyan-243-saibaimen","saiyan-244-saibaimen","saiyan-245-saibaimen","saiyan-246-saibaimen","saiyan-247-gokus-truce","saiyan-248-gokus-plan","saiyan-249-medic-kit","saiyan-250-chiaotzus-physical-defense","trunks-saga-previews-01-the-talking-ends-here","trunks-saga-previews-02-just-kidding","trunks-saga-previews-03-no-really-drill","trunks-saga-previews-04-good-advice","trunks-saga-previews-05-the-luck-of-trunks","trunks-saga-previews-06-trunks-makes-himself-clear"]);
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
