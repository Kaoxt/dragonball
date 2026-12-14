import {promoDirectory} from './promo-collections.js?v=20261214-gt-promos';
import {renderGatefoldDetail} from './gatefold-detail.js';
import {cardViewImage} from './card-view.js';
import {cardTypeLabel} from './card-types.js';
import {catalog} from './catalog.js';
import {cardPath,setPath,promoCategory,comparePromoCategories} from './card-links.js?v=20261213-ffd443f5';
import {setDirectoryHTML} from './set-directory.js?v=20261214-gt-promos';
const $=id=>document.getElementById(id);
const normalize=value=>value.toLocaleLowerCase().replace(/[’']/g,'');
const promos=promoDirectory(catalog);
const collections=promos.sets;
for(const set of collections) if(![...$('set').options].some(option=>option.value===set.name))$('set').add(new Option(set.name,set.name));
const setOptions=new Map([...$('set').options].map(option=>[option.value,option]));
for(const series of [...new Set(collections.map(set=>set.series))]){
 const group=document.createElement('optgroup');group.label=series;
 group.append(...collections.filter(set=>set.series===series).map(set=>setOptions.get(set.name)));
 $('set').append(group);
}
for(const key of ['type','style']) for(const value of [...new Set(catalog.map(c=>c[key]))].sort()) if(![...$(key).options].some(option=>option.value===value))$(key).add(new Option(key==='type'?cardTypeLabel(value):value,value));
// The URL selects the set; older browser-saved searches never override it.
try{localStorage.removeItem('dbocg:cards:filters:v1');}catch{}
const PAGE_SIZE=52;
const DEFAULT_SORT='number';
let activeSet='';
let currentPage=1;
let currentCard=null;
function resetFilters(){
 $('filters').reset();$('set').value=activeSet&&![...$('set').options].some(option=>option.value===activeSet)?promos.parentOf(activeSet):activeSet;$('subset').value='';$('sort').value=DEFAULT_SORT;
 currentPage=1;
}
function browserURL(page=currentPage){
 const url=new URL(activeSet?setPath(activeSet):'/cards/all/',location.origin);
 for(const key of ['query','type','style'])if($(key).value)url.searchParams.set(key,$(key).value);
 if(promos.categories.has(activeSet)&&$('subset').value)url.searchParams.set('subset',$('subset').value);
 if($('sort').value!==DEFAULT_SORT)url.searchParams.set('sort',$('sort').value);
 if(page>1)url.searchParams.set('page',page);
 return url.pathname+url.search;
}
function renderPagination(pageCount){
 for(const id of ['pagination-top','pagination-bottom']){
  const nav=$(id);nav.hidden=pageCount<=1;nav.replaceChildren();
  if(pageCount<=1)continue;
  const addLink=(label,page,ariaLabel)=>{
   const link=document.createElement('a');link.textContent=label;link.href=browserURL(page);
   if(ariaLabel)link.setAttribute('aria-label',ariaLabel);
   if(page===currentPage)link.setAttribute('aria-current','page');
   link.onclick=e=>{
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();history.pushState(null,'',link.href);syncRoute();
    $('card-browser').scrollIntoView({block:'start'});$('results-count').focus({preventScroll:true});
   };
   nav.append(link);
  };
  const addDisabled=label=>{const span=document.createElement('span');span.textContent=label;span.setAttribute('aria-disabled','true');nav.append(span);};
  if(currentPage>1)addLink('Previous',currentPage-1,'Previous page');else addDisabled('Previous');
  const pages=[...new Set([1,pageCount,currentPage-1,currentPage,currentPage+1,...(currentPage<=2?[2,3]:[]),...(currentPage>=pageCount-1?[pageCount-2,pageCount-1]:[])])].filter(p=>p>=1&&p<=pageCount).sort((a,b)=>a-b);
  let previous=0;
  for(const page of pages){
   if(previous&&page>previous+1){const gap=document.createElement('span');gap.className='pagination-gap';gap.textContent='…';gap.setAttribute('aria-hidden','true');nav.append(gap);}
   addLink(String(page),page,`Page ${page}`);previous=page;
  }
  if(currentPage<pageCount)addLink('Next',currentPage+1,'Next page');else addDisabled('Next');
 }
}
// Show each set's wordmark only when that set is selected.
const collectionBranding = {
 'kid buu saga': {image:'/assets/sets/kid-buu-saga-logo.png?v=20261205-approved-banner', name:'Kid Buu Saga', element:'collection-logo-kid-buu'},
 'fusion saga': {image:'/assets/sets/fusion-saga-logo.png?v=20261204-approved-emblem', name:'Fusion Saga', element:'collection-logo-fusion'},
 'majin buu saga': {image:'/assets/sets/majin-buu-saga-logo.png?v=6bd22b7168af', name:'Majin Buu Saga', element:'collection-logo-majin-buu'},
 'saiyan saga': {image:'/assets/sets/saiyan-saga-logo-brushed-blue.webp?v=20261026-set-banners', name:'Saiyan Saga', element:'collection-logo'},
 'frieza saga': {image:'/assets/sets/frieza-saga-logo-brushed-green.webp?v=20261026-set-banners', name:'Frieza Saga', element:'collection-logo-frieza'},
 'trunks saga': {image:'/assets/sets/trunks-saga-logo-brushed-purple.webp?v=20261026-set-banners', name:'Trunks Saga', element:'collection-logo-trunks'},
 'androids saga': {image:'/assets/sets/androids-saga-logo-brushed-crimson.webp?v=20261205-androids', name:'Androids Saga', element:'collection-logo-android'},
 'cell saga': {image:'/assets/sets/cell-saga-logo-brushed-blue.png?v=20261028-cell-banner', name:'Cell Saga', element:'collection-logo-cell'},
 'cell games saga': {image:'/assets/sets/cell-games-saga-logo-brushed-green.webp?v=20261104-cell-games-banner', name:'Cell Games Saga', element:'collection-logo-cell-games'},
 'world games saga': {image:'/assets/sets/world-games-saga-logo-brushed-blue-spaced.svg?v=20261107-world-games-spaced', name:'World Games Saga', element:'collection-logo-world-games'},
 'babidi saga': {image:'/assets/sets/babidi-saga-logo-brushed-gold.png?v=20261125-shadow-border', name:'Babidi Saga', element:'collection-logo-babidi'}
};
function renderCollectionBrand(){
 const selected=activeSet;
 let visibleBrands=0;
 for(const [key,brand] of Object.entries(collectionBranding)){
  const logo=$(brand.element);
  logo.hidden=!selected || selected.toLowerCase()!==key;
  if(!logo.hidden){logo.src=brand.image;logo.alt=brand.name;visibleBrands++;}
 }
 const gtBanner=collections.find(set=>set.name===selected)?.gtBanner;
 const gtLogo=$('collection-logo-gt');
 gtLogo.hidden=!gtBanner;
 if(gtBanner){gtLogo.src=gtBanner;gtLogo.alt=selected;}
 const title=$('collection-name');
 title.hidden=!selected || visibleBrands>0 || !!gtBanner;
 title.textContent=selected;
}
function render(){
 renderCollectionBrand();
 const promotional=promos.categories.has(activeSet);
 $('subset-field').hidden=!promotional;$('subset').disabled=!promotional;
 $('filters').setAttribute('data-promotional',String(promotional));
 const query=normalize($('query').value.trim());
 const comingSoon=collections.some(set=>set.name===activeSet&&set.comingSoon);
 const setCards=catalog.filter(c=>promos.includes(c,activeSet)&&(!promotional||!$('subset').value||promoCategory(c)===$('subset').value));
 const cards=setCards.filter(card=>
  normalize(card.name).includes(query)&&
  ['type','style'].every(key=>!$(key).value||card[key]===$(key).value)
 );
 cards.sort((a,b)=>(promotional?comparePromoCategories(a,b):0)||($('sort').value==='number'?a.number.localeCompare(b.number,undefined,{numeric:true}):a.name.localeCompare(b.name)));
 const pageCount=Math.max(1,Math.ceil(cards.length/PAGE_SIZE));
 currentPage=Math.min(currentPage,pageCount);
 const start=(currentPage-1)*PAGE_SIZE;
 const matching=cards.length<setCards.length?' matching':'';
 $('results-count').textContent=comingSoon?'Coming soon':cards.length?`Showing ${start+1}–${Math.min(start+PAGE_SIZE,cards.length)} of ${cards.length}${matching} cards${activeSet?' in '+activeSet:''}`:'0 matching cards';
 renderPagination(pageCount);
 $('no-results').hidden=!!cards.length;
 $('no-results').textContent=comingSoon?`${activeSet} cards are coming soon.`:'No cards match your filters. Try another name or reset the filters.';
 let category='';
 $('card-grid').replaceChildren(...cards.slice(start,start+PAGE_SIZE).flatMap(c=>{
  const children=[];
  if(promotional&&promoCategory(c)!==category){
   category=promoCategory(c);
   const heading=document.createElement('h2');heading.className='promo-category-heading';heading.textContent=category;children.push(heading);
  }
  const button=document.createElement('a');button.className='catalog-card';button.href=cardPath(c);button.setAttribute('aria-label',`View ${c.name}, card ${c.number}`);
  const img=document.createElement('img');img.src=cardViewImage(c.image);img.alt=c.name;img.loading='lazy';img.width=c.width||1070;img.height=c.height||1470;
  const art=document.createElement('span');art.className='catalog-card-art'+(['Battleground','Location'].includes(c.type)?' catalog-card-art-sideways':'');art.append(img);
  const title=document.createElement(promotional?'h3':'h2');title.textContent=c.name;
  const meta=document.createElement('p');meta.textContent=`#${c.number} · ${cardTypeLabel(c.type)}`;
  button.append(art,title,meta);
  if(c.status==='Preview'){const badge=document.createElement('span');badge.className='preview-tag';badge.textContent='SAIYAN SAGA PREVIEW';button.append(badge);}
  button.onclick=e=>{
   if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();history.pushState({dbocgCard:true,cardReturnPath:location.pathname+location.search},'',cardPath(c));openCard(c);
  };return [...children,button];
 }));
}
function openCard(c){
 currentCard=c;
 renderGatefoldDetail($('detail-gatefold'),c,document);
 document.title=`${c.name} · ${c.set} #${c.number} | Dragon Ball OCG`;
 $('detail-image').src=cardViewImage(c.image);$('detail-image').alt=c.name;$('detail-name').textContent=c.name;$('detail-status').textContent=[c.status==='Preview'?'DESIGN PREVIEW':'',c.banned?'BANNED FROM DECKS':''].filter(Boolean).join(' · ');
 $('detail-status').hidden=!$('detail-status').textContent;
 $('detail-meta').replaceChildren(...[['Number',c.number],['Type',cardTypeLabel(c.type)],['Style',c.style],['Set',c.set]].flatMap(([name,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;return[dt,dd];}));
 $('download').href=cardViewImage(c.downloadImage||c.image);$('download').download=c.id+'.webp';
 $('share-status').textContent='';
 $('preview-note').hidden=c.status!=='Preview';if(!$('card-detail').open)$('card-detail').showModal();
}
function syncRoute(){
 const route=promos.route(location.pathname,location.search)||{kind:'missing'};
 let base=route;
 let url=new URL(location.pathname+location.search,location.origin);
 if(route.kind==='card'&&history.state?.dbocgCard){
  const previousURL=new URL(history.state.cardReturnPath||'/cards/all/',location.origin);
  const previous=promos.route(previousURL.pathname,previousURL.search);
  if(previous&&['set','all'].includes(previous.kind)){base=previous;url=previousURL;}
 }
 activeSet=base.set||'';
 const subsets=promos.categories.get(activeSet)||[];
 $('subset').replaceChildren(new Option('All subsets',''),...Array.from(subsets,category=>new Option(category,category)));
 resetFilters();
 for(const key of ['query','type','style','sort']){
  const value=url.searchParams.get(key);
  if(value!==null&&(key==='query'||[...$(key).options].some(option=>option.value===value)))$(key).value=value;
 }
 const savedSubset=url.searchParams.get('subset');
 const subset=savedSubset==='Android Saga Promos'?'Androids Saga Promos':savedSubset;
 if(promos.categories.has(activeSet)&&[...$('subset').options].some(option=>option.value===subset))$('subset').value=subset;
 const page=Number(url.searchParams.get('page'));
 currentPage=Number.isSafeInteger(page)&&page>0?page:1;
 $('card-link-error').hidden=route.kind!=='missing';
 const directory=route.kind==='directory';
 $('set-directory').hidden=!directory;
 $('card-browser').hidden=directory;
 $('cards-breadcrumbs').hidden=directory;
 $('breadcrumb-current').textContent=activeSet||'All cards';
 if(directory){
  $('set-grid').innerHTML=setDirectoryHTML(collections);
  $('card-grid').replaceChildren();
  renderCollectionBrand();
  if($('card-detail').open)$('card-detail').close();
  document.title='Card sets | Dragon Ball OCG';
  return;
 }
 render();
 if(route.kind==='card'){openCard(route.card);return;}
 if($('card-detail').open)$('card-detail').close();
 if(route.kind!=='missing')history.replaceState(null,'',browserURL());
 document.title=`${activeSet||'All cards'} | Dragon Ball OCG`;
}
function closeCard(){
 if(history.state?.dbocgCard){history.back();return;}
 const route=promos.route(location.pathname);
 history.replaceState(null,'',route?.set?setPath(route.set):'/cards/');syncRoute();
}
function changeFilters(){
 currentPage=1;render();history.replaceState(null,'',browserURL());
}
$('filters').onsubmit=e=>e.preventDefault();$('query').oninput=changeFilters;
$('set').onchange=()=>location.assign($('set').value?setPath($('set').value):'/cards/all/');
for(const key of ['subset','type','style','sort'])$(key).onchange=changeFilters;
$('clear').onclick=()=>{
 resetFilters();changeFilters();$('query').focus();
};
$('share-card').onclick=async()=>{
 if(!currentCard)return;
 const card=currentCard,url=new URL(cardPath(card),location.origin).href;
 const status=message=>{if(currentCard===card)$('share-status').textContent=message;};
 status('');
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:card.name,url});return;}
  catch(error){if(error.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(url);status('Link copied.');}
 catch{status('Copy this link: '+url);}
};
$('close-detail').onclick=closeCard;
$('card-detail').addEventListener('cancel',e=>{e.preventDefault();closeCard();});
$('card-detail').addEventListener('click',e=>{if(e.target===$('card-detail')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeCard();}});
window.addEventListener('popstate',()=>syncRoute());
window.addEventListener('pageshow',()=>syncRoute());
if(new URLSearchParams(location.search).has('query'))$('search-options').open=true;
syncRoute();




