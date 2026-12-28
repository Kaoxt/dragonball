import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {promoDirectory,GT_PROMOTIONAL_SET} from '../public/cards/promo-collections.js';
import {setDirectoryHTML,setHeader} from '../public/cards/set-directory.js';
import {renderGatefoldDetail} from '../public/cards/gatefold-detail.js';
import {cardViewImage,isLandscapeCard,thumbnailLayout} from '../public/cards/card-view.js';
import {cardTypeLabel} from '../public/cards/card-types.js';
import {catalog} from '../public/cards/catalog.js';
import {cardPath,setPath,catalogRoute,catalogSets,browserSets,PROMOTIONAL_SET,promoCategory,cardInSet,comparePromoCategories} from '../public/cards/card-links.js';

// Run the real browser module against a small DOM/history adapter, without a browser process.
const source=readFileSync(new URL('../public/cards/cards.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'');
const html=readFileSync(new URL('../public/cards/index.html',import.meta.url),'utf8');
function browser(path='/cards/',navigatorOverrides={}) {
  class Element {
    constructor(tag='div'){this.tagName=tag;this.children=[];this.options=[];this.value='';this.open=false;this.events={};this.dataset={};}
    add(option){this.options.push(option);}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;if(this.tagName==='select')this.options=children;}
    getAttribute(name){return this[name]??null;}
    setAttribute(name,value){this[name]=value;}
    addEventListener(name,fn){this.events[name]=fn;}
    showModal(){this.open=true;} close(){this.open=false;}
    focus(){this.focused=true;} select(){this.selected=true;} scrollIntoView(){}
  }
  const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1],new Element()]));
  for(const key of ['set','subset','type','style']){elements[key].tagName='select';elements[key].options=[{value:''}];}
  elements.sort.options=[{value:'number'},{value:'name'}];elements.sort.value='number';
  elements.filters.reset=()=>{for(const key of ['query','set','subset','type','style'])elements[key].value='';};
  const events={},location={origin:'https://dragonballocg.com',assign(value){this.assigned=value;}};
  const setLocation=path=>{const url=new URL(path,location.origin);location.pathname=url.pathname;location.search=url.search;};
  setLocation(path);
  const window={addEventListener:(name,fn)=>events[name]=fn};
  const entries=[{path,state:null}];let position=0,removed=0,copied='';
  const move=()=>{setLocation(entries[position].path);events.popstate?.();};
  const history={get state(){return entries[position].state;},
    pushState(state,unused,path){entries.splice(position+1);entries.push({path,state});position++;setLocation(path);},
    replaceState(state,unused,path){entries[position]={path,state};setLocation(path);},
    back(){if(position){position--;move();}},forward(){if(position<entries.length-1){position++;move();}}};
  const document={getElementById:id=>elements[id],createElement:tag=>new Element(tag),title:''};
  const context=vm.createContext({promoDirectory,renderGatefoldDetail,cardViewImage,isLandscapeCard,thumbnailLayout,cardTypeLabel,catalog,cardPath,setPath,catalogRoute,catalogSets,browserSets,PROMOTIONAL_SET,promoCategory,cardInSet,comparePromoCategories,document,window,location,history,URL,URLSearchParams,setDirectoryHTML,setHeader,
    Option:class{constructor(text,value){this.text=text;this.value=value;}},
    localStorage:{removeItem(){removed++;}},navigator:{clipboard:{writeText:async value=>{copied=value;}},...navigatorOverrides}});
  vm.runInContext(source,context);
  return {elements,location,history,events,document,removed:()=>removed,copied:()=>copied,
    click:element=>element.onclick({button:0,preventDefault(){}})};
}

const gtPromo=card=>card.game==='Dragon Ball GT'||card.subset==='GT Preview';
const grid=b=>b.elements['card-grid'].children;
const pageLink=(b,n)=>b.elements['pagination-top'].children.find(el=>el['aria-label']===`Page ${n}`);

test('initial pageshow keeps the rendered grid and a cache restore resyncs the URL',()=>{
 const b=browser('/cards/saiyan-saga/'),initial=grid(b);
 assert.ok(initial.length);
 b.events.pageshow({persisted:false});
 assert.equal(grid(b),initial);
 b.history.replaceState(null,'','/cards/trunks-saga/');
 b.events.pageshow({persisted:true});
 assert.match(grid(b)[0].href,/^\/cards\/trunks-saga\//);
});

test('card and deck pages preload their entry but wait for the session before importing it',async()=>{
 for(const [page,entry] of [['cards/index','/cards/cards.js'],['decks/index','/decks/entry.js'],['decks/shared','/decks/shared.js']]){
  const markup=readFileSync(new URL('../public/'+page+'.html',import.meta.url),'utf8');
  const scripts=[...markup.matchAll(/<script [^>]*src="([^"?]+)/g)].map(match=>match[1]);
  const nav=scripts.indexOf('/account/nav.js');
  assert.ok(nav>=0&&nav<scripts.indexOf('/account/card-page.js'),page);
  assert.ok(!scripts.includes(entry),page);
  assert.ok(markup.includes('rel="modulepreload" data-card-page href="'+entry),page);
 }
 const loader=readFileSync(new URL('../public/account/card-page.js',import.meta.url),'utf8').replace('import(','load(');
 const {promise:ready,resolve}=Promise.withResolvers();
 const imports=[];
 const run=vm.runInNewContext('(async()=>{'+loader+'})()',{
  document:{querySelector:()=>({href:'/cards/cards.js'})},
  window:{DragonSession:{ready}},load:url=>imports.push(url)
 });
 await new Promise(setImmediate);
 assert.deepEqual(imports,[]);
 resolve();
 await run;
 assert.deepEqual(imports,['/cards/cards.js']);
});

test('each set loads only its own booster header, including both promo collections',()=>{
 const early=['saiyan','frieza','trunks','androids','cell'];
 const sets=promoDirectory(catalog).sets;
 assert.equal(sets.length,17);
 for(const set of sets){
  const page=browser(set.path);
  const logo=page.elements['collection-logo'];
  const name=set.slug.replace(/-saga$/,'');
  assert.equal(logo.hidden,false,set.name);
  assert.equal(logo.alt,set.name);
  assert.equal(logo.src,`/assets/sets/${name}-booster-header.${early.includes(name)?'svg':'webp'}`);
  assert.equal(logo.className,early.includes(name)?'booster-early':'booster-cover');
  assert.equal(page.elements['collection-name'].hidden,true);
 }
 for(const path of ['/cards/','/cards/all/','/cards/not-a-set/']){
  assert.equal(browser(path).elements['collection-logo'].hidden,true);
 }
});

test('Fusion Saga shows the ready cards in printed number order under its approved banner',()=>{
 const b=browser('/cards/fusion-saga/'),el=b.elements;
 assert.equal(el.set.value,'Fusion Saga');
 assert.equal(el['card-link-error'].hidden,true);
 assert.equal(el['collection-logo'].hidden,false);
 assert.match(el['collection-logo'].src,/fusion-booster-header\.webp/);
 assert.equal(el['collection-name'].hidden,true);
 const ready=catalog.filter(card=>card.set==='Fusion Saga').sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true}));
 const links=ready.map(cardPath);
 assert.equal(el['no-results'].hidden,true);
 assert.equal(el['results-count'].textContent,`Showing 1–${Math.min(52,links.length)} of ${links.length} cards in Fusion Saga`);
 assert.equal(el['pagination-top'].hidden,links.length<=52);
 for(let page=1;page<=Math.ceil(links.length/52);page++){
  const view=page===1?b:browser('/cards/fusion-saga/?page='+page);
  assert.deepEqual(grid(view).map(card=>card.href),links.slice((page-1)*52,page*52));
 }
 b.events.pageshow({persisted:true});b.click(el.clear);
 assert.equal(b.location.pathname,'/cards/fusion-saga/');
 assert.equal(el['collection-logo'].hidden,false);
 assert.equal(browser('/cards/').elements['collection-logo'].hidden,true);
 assert.equal(browser('/cards/majin-buu-saga/').elements['collection-logo'].alt,'Majin Buu Saga');
});

test('Promotional Cards replaces the top promo panel and individual subset options',()=>{
 const root=browser();
 assert.equal(root.elements['promo-subsets-section'],undefined);
 assert.equal(root.elements['related-collections'],undefined);
 assert.equal(root.elements.set.options.filter(o=>o.value==='Promotional Cards').length,1);
 assert.ok(!root.elements.set.options.some(o=>o.value==='Movie 7: Super Android 13'));
 assert.ok(!grid(root).some(el=>el.className==='promo-category-heading'));
 root.elements.set.value='Promotional Cards';root.elements.set.onchange();
 assert.equal(root.location.assigned,'/cards/promotional-cards/');
});

test('promos render in named categories across 52-card pages without duplicates or omissions',()=>{
 const links=[],headings=[];
 const promos=catalog.filter(card=>promoCategory(card)&&!gtPromo(card));
 for(let page=1;page<=Math.ceil(promos.length/52);page++){
  const b=browser(`/cards/promotional-cards/?sort=number&page=${page}`);
  assert.equal(b.elements.set.value,'Promotional Cards');
  assert.equal(b.elements['breadcrumb-current'].textContent,'Promotional Cards');
  assert.equal(b.elements['collection-name'].textContent,'Promotional Cards');
  const children=grid(b),cards=children.filter(el=>el.className==='catalog-card');
  assert.equal(children[0].className,'promo-category-heading');
  assert.equal(cards.length,Math.min(52,promos.length-(page-1)*52));
  links.push(...cards.map(el=>el.href));
  headings.push(...children.filter(el=>el.className==='promo-category-heading').map(el=>el.textContent));
  assert.ok(cards.every(el=>el.children[1].tagName==='h3'));
 }
 assert.equal(links.length,promos.length);
 assert.deepEqual(new Set(links),new Set(promos.map(cardPath)));
 assert.equal(headings[0],'Movie 7');
 for(const category of ['Saiyan Saga Promos','Frieza Saga Promos','Trunks Saga Promos','Androids Saga Promos','Cell Saga Promos','Cell Games Saga Promos','World Games Saga Promos','Cell Games Saga Previews','World Games Saga Previews','Babidi Saga Previews','Fusion Saga Promos'])assert.ok(headings.includes(category));
 assert.deepEqual(links.slice(0,34),Array.from({length:34},(_,i)=>`/cards/movie-7-super-android-13/m${i+1}`));
 for(const card of promos.filter(c=>/^P(?:R)?\d+$/.test(c.number)))assert.ok(links.includes(cardPath(card)));
 assert.ok(!links.includes('/cards/world-games-saga/201'));
});

test('promo subset, filters, pagination, card close and browser history retain the collection',()=>{
 const b=browser('/cards/promotional-cards/?sort=number');
 b.elements.subset.value='Movie 7';b.elements.subset.onchange();
 assert.equal(grid(b).filter(el=>el.className==='catalog-card').length,34);
 assert.equal(b.elements['pagination-top'].hidden,true);
 b.elements.type.value='Main Personality';b.elements.type.onchange();
 const filtered=grid(b).filter(el=>el.className==='catalog-card');
 assert.ok(filtered.length>0&&filtered.length<34);
 const returnPath=b.location.pathname+b.location.search;
 b.click(filtered[0]);assert.equal(b.elements['card-detail'].open,true);
 b.elements['close-detail'].onclick();
 assert.equal(b.location.pathname+b.location.search,returnPath);
 assert.equal(b.elements.subset.value,'Movie 7');assert.equal(b.elements.type.value,'Main Personality');
 assert.equal(grid(b)[0].textContent,'Movie 7');
 b.elements.clear.onclick();
 assert.equal(b.location.pathname,'/cards/promotional-cards/');
 b.click(pageLink(b,2));assert.equal(b.location.search,'?page=2');
 b.history.back();assert.equal(b.location.search,'');
 b.elements.query.value='no such promotional card';b.elements.query.oninput();
 assert.equal(grid(b).length,0);assert.equal(b.elements['no-results'].hidden,false);
});

test('Subset chooser filters promotional categories and preserves selections through card history and refresh',()=>{
 const b=browser('/cards/promotional-cards/?page=3&sort=number');
 assert.equal(b.elements['subset-field'].hidden,false);
 assert.equal(b.elements.subset.disabled,false);
 assert.deepEqual(new Set(b.elements.subset.options.map(option=>option.value)),new Set(['',...catalog.filter(c=>!gtPromo(c)).map(promoCategory)]));
 assert.equal(b.elements.subset.options[1].text,'Movie 7');
 b.elements.subset.value='Movie 7';b.elements.subset.onchange();
 assert.equal(b.elements['results-count'].textContent,'Showing 1–34 of 34 cards in Promotional Cards');
 assert.equal(b.elements['pagination-top'].hidden,true);
 assert.equal(grid(b)[0].textContent,'Movie 7');
 assert.ok(grid(b).slice(1).every(el=>el.href.startsWith('/cards/movie-7-super-android-13/')));
 const url=b.location.pathname+b.location.search;
 assert.equal(new URL(url,'https://dragonballocg.com').searchParams.get('subset'),'Movie 7');
 assert.ok(!b.location.search.includes('page='));
 const refreshed=browser(url);
 assert.equal(refreshed.elements.subset.value,'Movie 7');
 assert.deepEqual(grid(refreshed).slice(1).map(el=>el.href),grid(b).slice(1).map(el=>el.href));
 b.click(grid(b)[1]);b.elements['close-detail'].onclick();
 assert.equal(b.elements.subset.value,'Movie 7');
 assert.equal(b.location.pathname+b.location.search,url);
 b.elements.type.value='Main Personality';b.elements.type.onchange();
 assert.ok(grid(b).length>1&&grid(b).length<35);
 assert.ok(grid(b).slice(1).every(el=>el.children[2].textContent.endsWith(' · Personality')));
 b.elements.clear.onclick();
 assert.equal(b.elements.subset.value,'');
 assert.equal(b.location.pathname,'/cards/promotional-cards/');
 assert.equal(b.location.search,'');
 assert.equal(grid(b).filter(el=>el.className==='catalog-card').length,52);
});

test('every promo subset is selectable, and stale subset parameters cannot hide ordinary set cards',()=>{
 const expected={'Movie 7':34,'Androids Saga Promos':11,'Babidi Saga Previews':7,'Babidi Saga Promos':10,'Majin Buu Saga Promos':10,'Majin Buu Saga Previews':8,'Cell Games Saga Previews':6,'Cell Games Saga Promos':10,'Cell Saga Promos':10,'Frieza Saga Promos':11,'Fusion Saga Promos':10,'Saiyan Saga Promos':7,'Trunks Saga Promos':10,'World Games Saga Previews':7,'World Games Saga Promos':10,
  'Burger King':7,'Cell Games Redemptions':4,'Cell Saga Wrapper Redemptions':4,'X Promos':6,'Trunks Saga Previews':6,'Androids Saga Previews':6,'Cell Saga Previews':6,'Fusion Saga Previews':6,'Kid Buu Saga Previews':6,'Kid Buu Saga Promos':10,'GT Previews':6,'Lost Episodes League Redemption':5,
  'Judge Promos':8,'Androids Redemption':15,'Capsule Corp Power Pack 1':15,
  'Capsule Corp Power Pack 2':28,'Collectors Club':9,'Collectors Tin':4,'Colossal Redemption':11,
  'FUNimation Video Promos':6,'Frieza Redemption':6,'Grand Kai Invitational':1,'Irwin Toys':38,
  'Kraft':10,'Miscellaneous Z Promos':5,'Scoring Zone':6,'Spring 2002 Redemption':3,'Tapkar Redemption':3};
 for(const [category,count] of Object.entries(expected)){
  const b=browser('/cards/promotional-cards/?subset='+encodeURIComponent(category));
  assert.equal(b.elements.subset.value,category);
  assert.equal(grid(b)[0].textContent,category);
  assert.equal(grid(b).length,count+1);
 }
 const bookmarked=browser('/cards/promotional-cards/?subset=Android+Saga+Promos');
 assert.equal(bookmarked.elements.subset.value,'Androids Saga Promos');
 assert.equal(grid(bookmarked).length,12);
 assert.equal(new URLSearchParams(bookmarked.location.search).get('subset'),'Androids Saga Promos');
 const invalid=browser('/cards/promotional-cards/?subset=Missing');
 assert.equal(invalid.elements.subset.value,'');
 assert.equal(invalid.location.search,'');
 for(const path of ['/cards/all/','/cards/saiyan-saga/']){
  const b=browser(path+'?subset=Movie+7');
  assert.equal(b.elements['subset-field'].hidden,true);
  assert.equal(b.elements.subset.disabled,true);
  assert.equal(b.elements.subset.value,'');
  assert.equal(b.location.search,'');
  assert.equal(grid(b).length,52);
 }
});

test('existing Movie 7 set, card, and download links remain usable',()=>{
 const movie=browser('/cards/movie-7-super-android-13/?sort=number');
 assert.equal(movie.elements.set.value,'Promotional Cards');
 assert.equal(grid(movie).length,34);
 assert.ok(grid(movie).some(el=>el.href.endsWith('/m16')));
 const m16=browser('/cards/movie-7-super-android-13/m16');
 assert.equal(m16.elements['card-detail'].open,true);
 assert.equal(m16.elements['detail-name'].textContent,'Super Saiyan Goku');
 assert.equal(m16.elements.download.href,catalog.find(c=>c.id==='movie7-m16-super-saiyan-goku').downloadImage);
});

test('Personality labels appear in filters, result cards and details while legacy filter URLs work',()=>{
 const b=browser('/cards/?type=Main+Personality');
 assert.equal(b.elements.type.options.find(o=>o.value==='Main Personality').text,'Personality');
 assert.ok(grid(b).length>0);
 assert.ok(grid(b).every(c=>c.children[2].textContent.endsWith(' · Personality')));
 b.click(grid(b)[0]);
 const fields=b.elements['detail-meta'].children;
 assert.equal(fields[fields.findIndex(c=>c.textContent==='Type')+1].textContent,'Personality');
});

test('Cell Games Saga exposes 142 reviewed cards across three pages and resolves every detail and download',()=>{
 const cards=catalog.filter(c=>c.set==='Cell Games Saga'),b=browser('/cards/cell-games-saga/?sort=number');
 assert.equal(cards.length,142);assert.equal(grid(b).length,52);
 assert.equal(b.elements['results-count'].textContent,'Showing 1–52 of 142 cards in Cell Games Saga');
 assert.equal(b.elements['collection-name'].hidden,true);
 assert.equal(b.elements['collection-logo'].hidden,false);
 assert.equal(b.elements['collection-logo'].alt,'Cell Games Saga');
 assert.match(b.elements['collection-logo'].src,/cell-games-booster-header\.webp/);
 assert.equal(b.elements['collection-name'].textContent,'Cell Games Saga');
 assert.equal(b.elements['pagination-top'].hidden,false);
 assert.deepEqual(grid(b).map(c=>c.href),Array.from({length:52},(_,i)=>`/cards/cell-games-saga/${String(i+1).padStart(3,'0')}`));
 const second=browser('/cards/cell-games-saga/?sort=number&page=2');
 const remaining=Array.from({length:52},(_,i)=>i+53);
 assert.equal(second.elements['results-count'].textContent,'Showing 53–104 of 142 cards in Cell Games Saga');
 assert.deepEqual(grid(second).map(c=>c.href),remaining.map(n=>`/cards/cell-games-saga/${String(n).padStart(3,'0')}`));
 const third=browser('/cards/cell-games-saga/?sort=number&page=3');
 assert.equal(third.elements['results-count'].textContent,'Showing 105–142 of 142 cards in Cell Games Saga');
 const finalNumbers=[...Array.from({length:21},(_,i)=>String(i+105)),...['P1','P2','P3','P4','P5','P6','P7','P8','P9','P10'],...Array.from({length:7},(_,i)=>`PR${i+1}`)];
 assert.deepEqual(grid(third).map(c=>c.href),finalNumbers.map(n=>`/cards/cell-games-saga/${n.toLowerCase()}`));
 for(const card of cards){
  const direct=browser(cardPath(card));assert.equal(direct.elements['card-detail'].open,true);
  assert.equal(direct.elements['download'].href,card.downloadImage);
  assert.equal(catalogRoute(cardPath(card),catalog).card.id,card.id);
 }
});

test('Androids Saga includes 125 numbered cards, P1–P11 and Cell previews C1–C6 across three pages',()=>{
 const android=catalog.filter(c=>c.set==='Androids Saga');
 assert.equal(android.length,142);
 assert.equal(new Set(android.map(c=>c.number)).size,142);
 for(const n of [...Array.from({length:125},(_,i)=>String(i+1)),...Array.from({length:11},(_,i)=>`P${i+1}`),...Array.from({length:6},(_,i)=>`C${i+1}`)])
  assert.ok(android.some(c=>c.number===n),`Missing Android ${n}`);
 const b=browser('/cards/android-saga/?page=3');
 const expected=[...android].sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true})).slice(104).map(cardPath);
 assert.deepEqual(grid(b).map(c=>c.href),expected);
 assert.equal(b.elements['results-count'].textContent,'Showing 105–142 of 142 cards in Androids Saga');
 assert.equal(android.find(c=>c.number==='P10').width,1484);
 assert.equal(android.find(c=>c.number==='P10').type,'Location');
 for(const c of android.filter(c=>Number(c.number)>=114 && Number(c.number)<=123)){
  assert.equal(c.type,'Main Personality');assert.equal(c.powerStages.length,11);
  assert.equal(c.powerStages.at(-1),0);assert.ok(c.downloadImage);
 }
});

test('Battleground and Location thumbnails are sideways while their details open wide',()=>{
 const b=browser('/cards/androids-saga/');
 const open=(number,layout)=>{
  const tile=grid(b).find(item=>item.href==='/cards/androids-saga/'+number);
  assert.equal(tile.children[0].dataset.layout,layout==='landscape'?'sideways':'portrait');
  b.click(tile);
  assert.equal(b.elements['card-detail'].dataset.layout,layout);
  b.click(b.elements['close-detail']);
 };
 open('007','landscape');
 open('001','portrait');
 open('008','landscape');
 for(const card of catalog.filter(c=>['Battleground','Location'].includes(c.type))){
  assert.equal(thumbnailLayout({id:card.id}),'sideways',card.id);
  assert.equal(isLandscapeCard(card),true,card.id);
 }
});

test('Cards opens the set directory without fetching a card results grid',()=>{
 const b=browser();
 assert.equal(grid(b).length,0);
 assert.equal(b.elements['set-directory'].hidden,false);
 assert.equal(b.elements['card-browser'].hidden,true);
 assert.equal(b.location.pathname,'/cards/');
 assert.equal(b.document.title,'Card sets | Dragon Ball OCG');
 const markup=b.elements['set-grid'].innerHTML;
 for(const set of browserSets(catalog))assert.equal(markup.includes(`href="${set.path}"`),set.directoryReady !== false,set.name);
 for(const slug of ['saiyan-saga','frieza-saga','trunks-saga'])assert.ok(markup.includes(`${slug}-cover.webp`));
 assert.equal(b.removed(),1);
 b.events.pageshow({persisted:true});assert.equal(grid(b).length,0);
});

test('Find a card matches text anywhere in the displayed name only',()=>{
 const b=browser('/cards/majin-buu-saga/?type=Main+Personality');
 const query=b.elements.query;
 query.value='  bUu  ';query.oninput();
 const personalities=catalog.filter(c=>c.set==='Majin Buu Saga'&&c.type==='Main Personality');
 const expected=personalities.filter(c=>c.name.toLowerCase().includes('buu'));
 assert.ok(expected.some(c=>c.name==='Majin Buu, the Rotund'));
 assert.deepEqual(grid(b).map(c=>c.href).sort(),expected.map(cardPath).sort());
 for(const term of ['114','majin-buu-041-bee']){
  query.value=term;query.oninput();
  assert.equal(grid(b).length,0);
 }
 const promos=browser('/cards/promotional-cards/?query=Movie+7');
 assert.equal(grid(promos).filter(c=>c.className==='catalog-card').length,0);
});

test('global card search finds matches across every set and keeps the search on refresh',()=>{
 const b=browser('/cards/all/?query=goku'),el=b.elements;
 assert.equal(el['set-directory'].hidden,true);
 assert.equal(el['card-browser'].hidden,false);
 assert.equal(el['search-options'].open,true);
 assert.equal(el.set.value,'');
 assert.ok(grid(b).length>0);
 const matching=catalog.filter(c=>c.name.toLowerCase().includes('goku'));
 assert.ok(new Set(matching.map(c=>c.set)).size>1);
 assert.deepEqual(grid(b).map(c=>c.href),matching.sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true})).slice(0,52).map(cardPath));
 b.events.pageshow({persisted:true});assert.equal(el.query.value,'goku');
 b.click(grid(b)[0]);b.click(el['close-detail']);
 assert.equal(b.location.pathname,'/cards/all/');assert.equal(el.query.value,'goku');
});

test('every page contains its 52-card slice without omissions or duplicates',()=>{
 const expected=[...catalog].sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true})).map(cardPath),seen=[];
 const b=browser('/cards/all/');
 for(let n=1;n<=Math.ceil(catalog.length/52);n++){
  if(n>1)b.click(pageLink(b,n));
  assert.deepEqual(grid(b).map(c=>c.href),expected.slice((n-1)*52,n*52));
  assert.equal(pageLink(b,n)['aria-current'],'page');
  seen.push(...grid(b).map(c=>c.href));
 }
 assert.deepEqual(seen,expected);
 assert.equal(b.elements['pagination-top'].children.at(-1)['aria-disabled'],'true');
 b.history.back();assert.equal(b.location.search,`?page=${Math.ceil(catalog.length/52)-1}`);
 b.history.forward();assert.equal(b.location.search,`?page=${Math.ceil(catalog.length/52)}`);
});

test('page and filter URLs survive refresh and invalid pages are corrected',()=>{
 const b=browser('/cards/?page=2');const expected=grid(b).map(c=>c.href);
 b.events.pageshow({persisted:true});assert.deepEqual(grid(b).map(c=>c.href),expected);
 assert.deepEqual(grid(browser('/cards/?page=2')).map(c=>c.href),expected);
 for(const page of ['0','-2','NaN','1.5','Infinity','9007199254740992']){
  const invalid=browser('/cards/?page='+page);assert.equal(invalid.location.search,'');assert.equal(grid(invalid).length,52);
 }
 const last=browser('/cards/?page=999');assert.equal(last.location.search,`?page=${Math.ceil(catalog.length/52)}`);
 const filtered=browser('/cards/saiyan-saga/?query=goku&type=Main+Personality&sort=name&page=2');
 assert.equal(filtered.elements.query.value,'goku');assert.equal(filtered.elements.type.value,'Main Personality');
 assert.ok(grid(filtered).every(c=>c.children[1].textContent.toLowerCase().includes('goku')));
 assert.equal(filtered.elements.sort.value,'name');
 const names=grid(filtered).map(c=>c.children[1].textContent);
 assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b)));
});

test('search, type, style, sort and Reset return to page one; empty results hide pagination',()=>{
 for(const key of ['query','type','style','sort']){
  const b=browser('/cards/?page=3'),el=b.elements;
  el[key].value={query:'goku',type:'Physical Combat',style:'Orange',sort:'name'}[key];
  (key==='query'?el[key].oninput:el[key].onchange)();
  assert.ok(!b.location.search.includes('page='));assert.ok(grid(b).length<=52);
 }
 const b=browser('/cards/?page=3'),el=b.elements;
 el.query.value='no-such-card-ever';el.query.oninput();
 assert.equal(grid(b).length,0);assert.equal(el['no-results'].hidden,false);assert.equal(el['pagination-top'].hidden,true);
 b.click(el.clear);assert.equal(grid(b).length,52);assert.equal(b.location.search,'');
});

test('set pages and Reset stay within their set; small sets hide pagination',()=>{
 const b=browser('/cards/frieza-saga/'),el=b.elements;
 const count=catalog.filter(c=>c.set==='Frieza Saga').length;
 assert.equal(el.set.value,'Frieza Saga');assert.equal(el.sort.value,'number');
 const expected=catalog.filter(c=>c.set==='Frieza Saga').sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true})).slice(0,52).map(cardPath);
 assert.deepEqual(grid(b).map(c=>c.href),expected);
 assert.equal(grid(b).length,Math.min(52,count));assert.equal(el['pagination-top'].hidden,count<=52);
 el.query.value='suspension';el.query.oninput();assert.equal(grid(b).length,1);
 b.events.pageshow({persisted:true});assert.equal(el.query.value,'suspension');
 el.sort.value='name';el.sort.onchange();
 assert.equal(new URLSearchParams(b.location.search).get('sort'),'name');
 b.events.pageshow({persisted:true});assert.equal(el.sort.value,'name');
 b.click(el.clear);assert.equal(el.set.value,'Frieza Saga');assert.equal(el.sort.value,'number');
 assert.equal(b.location.search,'');assert.deepEqual(grid(b).map(c=>c.href),expected);
 el.set.value='Saiyan Saga';el.set.onchange();assert.equal(b.location.assigned,'/cards/saiyan-saga/');
 el.set.value='';el.set.onchange();assert.equal(b.location.assigned,'/cards/all/');
});

test('card modal preserves page, set and filters through Close, Back and Forward',async()=>{
 const b=browser('/cards/?sort=name&page=3'),el=b.elements;
 const before=grid(b).map(c=>c.href);b.click(grid(b)[0]);
 assert.equal(el['card-detail'].open,true);
 await el['share-card'].onclick();assert.equal(b.copied(),'https://dragonballocg.com'+before[0]);
 b.history.back();assert.equal(el['card-detail'].open,false);assert.equal(b.location.search,'?sort=name&page=3');
 assert.deepEqual(grid(b).map(c=>c.href),before);
 b.history.forward();assert.equal(el['card-detail'].open,true);b.click(el['close-detail']);
 assert.deepEqual(grid(b).map(c=>c.href),before);assert.equal(b.location.search,'?sort=name&page=3');
 const filtered=browser('/cards/frieza-saga/?query=rapid+deflection');
 filtered.click(grid(filtered)[0]);filtered.history.back();assert.equal(filtered.elements.query.value,'rapid deflection');
 const direct=browser('/cards/frieza-saga/011');direct.click(direct.elements['close-detail']);
 assert.equal(direct.location.pathname,'/cards/frieza-saga/');assert.equal(direct.elements['card-detail'].open,false);
});

test('all-cards links keep their own route and pagination',()=>{
 const b=browser('/cards/all/?page=2');assert.equal(grid(b).length,52);
 assert.equal(b.location.pathname,'/cards/all/');assert.equal(b.location.search,'?page=2');
});

test('Trunks Saga shows all 216 cards across five pages, with its wordmark and working detail links',()=>{
 const b=browser('/cards/trunks-saga/?sort=number'),el=b.elements;
 assert.equal(grid(b).length,52);
 assert.equal(el['collection-logo'].hidden,false);
 assert.equal(el['collection-logo'].src,'/assets/sets/trunks-booster-header.svg');
 assert.equal(el['collection-logo'].alt,'Trunks Saga');
 assert.equal(el['pagination-top'].hidden,false);
 assert.deepEqual(grid(b).map(c=>c.href),Array.from({length:52},(_,i)=>`/cards/trunks-saga/${String(i+1).padStart(3,'0')}`));
 b.click(grid(b)[2]);
 assert.equal(el['card-detail'].open,true);
 assert.equal(b.location.pathname,'/cards/trunks-saga/003');
 b.click(el['close-detail']);
 b.click(pageLink(b,2));
 assert.equal(grid(b).length,52);
 assert.deepEqual(grid(b).map(c=>c.href),Array.from({length:52},(_,i)=>`/cards/trunks-saga/${String(i+53).padStart(3,'0')}`));
 b.click(grid(b)[19]);
 assert.equal(el['card-detail'].open,true);
 assert.equal(b.location.pathname,'/cards/trunks-saga/072');
 b.click(el['close-detail']);
 b.click(pageLink(b,3));
 assert.equal(grid(b).length,52);
 assert.deepEqual(grid(b).map(c=>c.href),Array.from({length:52},(_,i)=>`/cards/trunks-saga/${String(i+105).padStart(3,'0')}`));
 b.click(grid(b)[51]);
 assert.equal(el['card-detail'].open,true);
 assert.equal(b.location.pathname,'/cards/trunks-saga/156');
 b.click(el['close-detail']);
 b.click(pageLink(b,4));
 assert.equal(grid(b).length,52);
 assert.deepEqual(grid(b).map(c=>c.href),[...Array.from({length:44},(_,i)=>`/cards/trunks-saga/${157+i}`),...Array.from({length:8},(_,i)=>`/cards/trunks-saga/p${i+1}`)]);
 b.click(pageLink(b,5));
 assert.equal(grid(b).length,8);
 assert.deepEqual(grid(b).map(c=>c.href),['p9','p10','pre1','pre2','pre3','pre4','pre5','pre6'].map(n=>'/cards/trunks-saga/'+n));
 b.click(grid(b)[1]);
 assert.equal(el['card-detail'].open,true);
 assert.equal(b.location.pathname,'/cards/trunks-saga/p10');
});


test('Android set shows its banner through refresh and hides it outside that set',()=>{
 const b=browser('/cards/android-saga/'),el=b.elements;
 assert.equal(el.set.value,'Androids Saga');
 assert.equal(el['collection-logo'].hidden,false);
 assert.equal(el['collection-logo'].src,'/assets/sets/androids-booster-header.svg');
 assert.equal(el['collection-name'].hidden,true);
 assert.equal(el['collection-logo'].alt,'Androids Saga');
 const expected=catalog.filter(c=>c.set==='Androids Saga').sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true})).slice(0,52).map(cardPath);
 assert.ok(expected.length>0);assert.deepEqual(grid(b).map(c=>c.href),expected);
 b.events.pageshow({persisted:true});assert.equal(el['collection-logo'].hidden,false);
 assert.equal(browser('/cards/').elements['collection-logo'].hidden,true);
 assert.equal(browser('/cards/trunks-saga/').elements['collection-logo'].alt,'Trunks Saga');
});


test('Cell Saga promos appear in type filters and expose exact display and download images',()=>{
 const promos=catalog.filter(c=>c.set==='Cell Saga'&&/^P\d+$/.test(c.number));
 assert.equal(promos.length,10);
 const set=browser('/cards/cell-saga/');
 assert.equal(set.elements['results-count'].textContent,'Showing 1–52 of 216 cards in Cell Saga');
 for(const card of promos){
  const filtered=browser('/cards/cell-saga/?query='+encodeURIComponent(card.name)+'&type='+encodeURIComponent(card.type));
  assert.ok(grid(filtered).some(el=>el.href===cardPath(card)),card.name);
  const direct=browser('/cards/cell-saga/'+card.number);
  assert.equal(direct.elements['card-detail'].open,true);
  assert.equal(direct.elements['detail-image'].src,card.image);
  assert.equal(direct.elements.download.href,card.downloadImage);
 }
});

test('Share opens native sharing for the active card and leaves the clipboard untouched',async()=>{
 const shared=[];
 const b=browser('/cards/android-saga/p3',{share:async data=>shared.push(data)});
 await b.elements['share-card'].onclick();
 assert.equal(shared.length,1);
 assert.equal(shared[0].title,'A Burst of Energy');
 assert.equal(shared[0].url,'https://dragonballocg.com/cards/androids-saga/p3');
 assert.equal(b.copied(),'');
 assert.equal(b.elements['share-status'].textContent,'');
 b.elements['close-detail'].onclick();b.click(grid(b)[0]);
 await b.elements['share-card'].onclick();
 assert.equal(shared[1].url,'https://dragonballocg.com'+b.location.pathname);
});

test('cancelling native Share does not copy a link or show an error',async()=>{
 const b=browser('/cards/android-saga/p3',{share:async()=>{throw Object.assign(new Error('Cancelled'),{name:'AbortError'});}});
 await b.elements['share-card'].onclick();
 assert.equal(b.copied(),'');assert.equal(b.elements['share-status'].textContent,'');
});

test('unavailable sharing falls back to copying, then a selectable URL when clipboard is blocked',async()=>{
 const share=async()=>{throw Object.assign(new Error('Blocked'),{name:'NotAllowedError'});};
 const b=browser('/cards/android-saga/p3',{share});
 await b.elements['share-card'].onclick();
 assert.equal(b.copied(),'https://dragonballocg.com/cards/androids-saga/p3');
 assert.equal(b.elements['share-status'].textContent,'Link copied.');
 const blocked=browser('/cards/android-saga/p3',{clipboard:undefined});
 await blocked.elements['share-card'].onclick();
 assert.equal(blocked.elements['share-status'].textContent,'Copy this link: https://dragonballocg.com/cards/androids-saga/p3');
});

test('expanded Hi-Tech details group both printed levels and mark each separate power',()=>{
 for(const [number,types] of [[159,['constant','attack']],[164,['attack','constant']],[169,['attack','attack']],[174,['attack','constant']],[187,['constant','constant']],[192,['block','constant']],[197,['constant','power','constant','block']],[199,['constant','attack','attack','attack']]]){
  for(const selected of [number,number+1]){
   const {elements}=browser('/cards/majin-buu-saga/'+selected);
   const detail=elements['detail-gatefold'].children[0];
   assert.deepEqual(detail.children.filter(c=>c.tagName==='img').map(c=>c.src),[number,number+1].map(n=>'/assets/gatefolds/buu-'+n+'.jpg'));
   const headings=detail.children.filter(c=>c.tagName==='h3').map(c=>c.textContent);
   assert.deepEqual(headings,['Level 1 · #'+number,'Level 2 · #'+(number+1)]);
   const rows=detail.children.filter(c=>c.tagName==='p');
   assert.deepEqual(rows.map(row=>row.children[0]?.className?.split(' ')[1]?.replace('gatefold-','')||'power'),types);
   assert.ok(rows.every(row=>typeof row.children.at(-1)==='string' && row.children.at(-1).length>10));
   assert.deepEqual(rows.filter(row=>row.className.includes('gatefold-separate-attack')).map(row=>row.children.at(-1)),number===199?['Energy attack costing 2 stages. DAMAGE: 5 life cards.']:[]);
  }
 }
 assert.equal(browser('/cards/majin-buu-saga/179').elements['detail-gatefold'].hidden,true);
});

test('GT Promotional Cards lists only GT releases across pages and preserves card and subset links',()=>{
 const expected=catalog.filter(c=>promoCategory(c)&&gtPromo(c));
 const links=[];
 for(let page=1;page<=Math.ceil(expected.length/52);page++){
  const b=browser('/cards/gt-promotional-cards/?page='+page);
  assert.equal(b.elements.set.value,GT_PROMOTIONAL_SET);
  assert.equal(b.elements['collection-logo'].hidden,false);
  assert.equal(b.elements['subset-field'].hidden,false);
  assert.deepEqual(new Set(b.elements.subset.options.map(o=>o.value)),new Set(['',...expected.map(promoCategory)]));
  links.push(...grid(b).filter(el=>el.className==='catalog-card').map(el=>el.href));
 }
 assert.equal(links.length,expected.length);
 assert.deepEqual(new Set(links),new Set(expected.map(cardPath)));
 const preview=browser('/cards/promotional-cards/?subset=GT+Previews');
 assert.equal(preview.location.pathname,'/cards/gt-promotional-cards/');
 assert.equal(preview.elements.subset.value,'GT Previews');
 const card=grid(preview)[1];
 assert.match(card.href,/^\/cards\/kid-buu-saga\/pre/);
 preview.click(card);preview.elements['close-detail'].onclick();
 assert.equal(preview.elements.set.value,GT_PROMOTIONAL_SET);
 assert.equal(preview.elements.subset.value,'GT Previews');
});
