import {renderGatefoldDetail, renderPersonalityRules} from '../cards/gatefold-detail.js';
import {gatefoldPair, gatefoldLabel, gatefoldStackError} from '../cards/gatefolds.js';
import {cardViewImage,isLandscapeCard,thumbnailLayout} from '../cards/card-view.js';
import {gtBackers} from '../cards/gt-backers.js';
import {cardTypeLabel} from '../cards/card-types.js';
import {personalityStackError, samePersonalityCharacter} from '../cards/personality-identity.js';
import {deckAdditionError, hiTechAllies, isHiTechPersonality, startsInSenseiDeck, assertDeckEligible, assertTokuiRestrictions} from './eligibility.js';
import {openCardPreview} from './card-preview.js?v=20261226-landscape';
import {setupDeckImages} from './deck-image.js?v=20261228-avatars';
import {catalog} from '../cards/catalog.js';
import {sortedDecks} from './gallery.js?v=20261228-avatars';
import {deckFormatLabel} from './format.js';
import {deckAvatars} from './avatars.js?v=20261228-avatars';
import {portrait} from './presentation.js?v=20261228-avatars';
import {parseDeck} from '../game.js?v=20261228-avatars';
import {STORAGE_KEY, createDeck, readDecks, snapshot, count, exportDeck, addCard, selectBacker, removePersonality, removalTarget, deckSize, deckLimit, refreshPersonalityMetadata} from './store.js?v=20261228-avatars';
import {backerOptions, moveToBacker} from './backer-options.js';
const catalogById = new Map(catalog.map(card => [card.id, card]));
const $ = id => document.getElementById(id);
const node = (tag, text, className) => { const el=document.createElement(tag); if(text!==undefined)el.textContent=text;if(className)el.className=className;return el; };
const button = (text, label, action, className='') => {const b=node('button',text,className);b.type='button';b.setAttribute('aria-label',label);b.onclick=action;return b;};
const normalize = s => String(s || '').toLowerCase().replace(/[’']/g,'');
const gate=$('deck-access'),workspace=$('deck-workspace');
function showAccess(message,login=false){
 workspace.hidden=true;workspace.inert=true;gate.hidden=false;
 gate.replaceChildren(node('h1',login?'Log in to create decks':'Deck builder'),node('p',message));
 if(login){
  for(const [label,mode] of [['Log in','login'],['Create account','register']]){const link=node('a',label);link.href='/account/?mode='+mode+'&next='+encodeURIComponent(location.pathname+location.search);gate.append(link,node('span',' '));}
 }else gate.append(button('Try again','Reload deck builder',()=>location.reload()));
}
async function initialize(){
let data, storageBroken=false, visible=48, previewCard, messageTimer, destinationType='';
try { data=readDecks(); } catch {data={decks:[],active:null};storageBroken=true;}
const browserData=structuredClone(data);
let shares={},topics={};
let syncUser=null,syncVersion=0,syncBusy=false,syncDirty=false,syncBlocked=false,syncTimer;
function lockBuilder(){syncBlocked=true;syncDirty=false;clearTimeout(syncTimer);for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();showAccess('Log in or create an account to build and save your decks.',true);}
window.addEventListener('dragon:auth-signed-out',lockBuilder);
const response=await (window.DragonNetwork?.fetch || fetch)('/api/decks',{credentials:'same-origin',cache:'no-store'});
if(response.status===401){
 lockBuilder();return;
}
if(syncBlocked)return;
const result=await response.json();
if(!response.ok)throw Error(result.error||'Unable to load account decks.');
if(!result.userId)throw Error('Unable to verify your account.');
shares=result.shares||{};topics=result.topics||{};syncUser=result.userId;syncVersion=result.version;data=result.data;storageBroken=false;
for(const saved of data.decks){
 refreshPersonalityMetadata(saved);
 // Older single copies may omit qty. Normalize them before any +/- action.
 for(const pile of [saved.cards,saved.senseiDeck])for(const card of pile)card.qty??=1;
}
const requestedDeck=new URLSearchParams(location.search).get('deck');
let deck=data.decks.find(d=>d.id===(requestedDeck||data.active))||data.decks[0]||createDeck();
function message(text){$('builder-message').textContent=text;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('builder-message').textContent='',4500);}
async function syncDecks(){
 if(!syncUser||syncBusy||syncBlocked||!syncDirty)return;
 syncBusy=true;syncDirty=false;$('save-status').textContent='Saving to account…';
 renderSharing();
 let succeeded=false,retry=true;
 try{const response=await (window.DragonNetwork?.fetch || fetch)('/api/decks',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:syncUser,version:syncVersion,data,listPublic:true})});const result=await response.json();if(response.status===401){lockBuilder();return;}if(!response.ok){retry=response.status>=500;if([400,401,409,413].includes(response.status))syncBlocked=true;throw Error(result.error||'Unable to sync decks.');}syncVersion=result.version;shares=result.shares||{};topics=result.topics||{};succeeded=true;renderSharing();$('save-status').textContent=syncDirty?'Saving to account…':'Saved to your account';}
 catch(e){syncDirty=true;$('save-status').textContent=e.message+' Your edits remain here; export a backup.';message(e.message+' Your edits remain here; open Builder to export a backup.');}
 finally{syncBusy=false;renderSharing();if(syncDirty&&!syncBlocked&&retry)syncTimer=setTimeout(syncDecks,succeeded?0:5000);}
}
function save(touch=true){
 if(!syncUser||workspace.inert)return;
 data.active=data.decks.some(d=>d.id===deck.id)?deck.id:null;syncDirty=true;
 if(touch&&data.active){const now=new Date().toISOString();deck.createdAt||=now;deck.updatedAt=now;}
 $('save-status').textContent=syncBlocked?'Sync paused — export changes and reload':'Saving to account…';
 renderSharing();
 clearTimeout(syncTimer);syncTimer=setTimeout(syncDecks,400);
}
function coverArt(avatar){
 const art=node('span',undefined,'deck-cover');
 art.append(portrait(avatar || {}));
 if(avatar)art.title=avatar.label;
 return art;
}
function library(focusAvatarId){
 let focusButton;
 $('gallery-count').textContent=`${data.decks.length} deck${data.decks.length===1?'':'s'}`;
 $('empty-library').hidden=data.decks.length>0;
 $('deck-tiles').replaceChildren(...sortedDecks(data.decks,$('deck-sort').value).map(d=>{
  const tile=node('article',undefined,'deck-tile'),open=node('a',undefined,'deck-tile-open');
  open.href='/decks/?view=builder&deck='+encodeURIComponent(d.id);
  open.setAttribute('aria-label',`Open ${d.name||'Untitled deck'}`);
  open.onclick=event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();selectDeck(d);showView('builder');};
  const {selected,choices}=deckAvatars(d);
  const copy=node('span',undefined,'deck-tile-copy');copy.append(node('strong',d.name||'Untitled deck'));
  const stamp=Date.parse(d.updatedAt||d.createdAt||'');
  if(Number.isFinite(stamp))copy.append(node('span',new Date(stamp).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),'deck-date'));
  const size=deckSize(d),visibility=d.visibility==='public'?'Public':d.visibility==='unlisted'?'Unlisted':'Private';
  const meta=[size+(size===1?' card':' cards'),deckFormatLabel(d),visibility];
  copy.append(node('span',meta.filter(Boolean).join(' · '),'deck-tile-meta'));
  if(d.backer)copy.append(node('span','GT Backer · '+d.backer.name,'deck-tile-meta'));
  open.append(coverArt(selected),copy);
  tile.append(open);
  if(choices.length>1){
   const edit=button('',`Change avatar for ${d.name||'Untitled deck'}`,()=>{selectDeck(d);openCover();},'avatar-edit');
   edit.title='Change avatar';
   edit.setAttribute('aria-haspopup','dialog');
   edit.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5ZM14 6l4 4"/></svg>';
   tile.append(edit);
   if(focusAvatarId===d.id)focusButton=edit;
  }
  const options=button('⋮',`Options for ${d.name||'Untitled deck'}`,()=>{selectDeck(d);$('tile-actions-title').textContent=d.name||'Untitled deck';$('tile-actions-dialog').showModal();},'deck-tile-options');
  tile.append(options);return tile;
 }));
 focusButton?.focus();
}
function closeMenus(){for(const id of ['share-menu','tools-menu'])$(id).open=false;}
function showView(view,updateURL=true){
 if(view==='builder'&&!data.decks.some(d=>d.id===deck.id)){
  if(data.decks.length>=100){message('You have reached 100 decks. Remove a deck before creating another.');return;}
  data.decks.push(deck);save();
 }
 closeMenus();
 $('deck-gallery').hidden=view!=='library';$('builder-view').hidden=view!=='builder';
 for(const name of ['public','library','builder'])$(name+'-tab').setAttribute('aria-current',name===view?'page':'false');
 document.title=(view==='library'?'My Decks':deck.name||'Untitled deck')+' | Dragon Ball OCG';
 if(updateURL){const url=view==='library'?'/decks/?view=library':'/decks/?view=builder&deck='+encodeURIComponent(deck.id);history.pushState(null,'',url);window.scrollTo(0,0);}
 if(view==='library')library();
}
function selectDeck(next){deck=next;renderDeck();renderCounts();}
function openCover(){
 closeMenus();
 const {choices,selected}=deckAvatars(deck);
 $('cover-title').textContent=choices.length===1?'Deck avatar':'Choose avatar';
 $('cover-empty').hidden=choices.length>0;
 $('cover-note').hidden=!choices.length;
 $('cover-options').replaceChildren(...choices.map(avatar=>{
  const choice=button('',`Use ${avatar.label} as deck avatar`,()=>{
   $('cover-dialog').close();
   if(avatar.id===selected.id)return;
   deck.avatarId=avatar.id;
   delete deck.coverCardId;
   changed();
   if(!$('deck-gallery').hidden)library(deck.id);
  },'cover-choice');
  choice.setAttribute('aria-pressed',String(avatar.id===selected.id));
  choice.append(coverArt(avatar),node('strong',avatar.label));
  return choice;
 }));
 $('cover-dialog').showModal();
}
function changed(){
 if(deck.backer){try{gtBackers.validateDeck(deck);}catch{deck.backer=null;message('The Backer was cleared because it no longer matches this Main Personality or style.');}}
 if(!gtBackers.needsBacker(deck)&&deck.personalities.length===6&&!deck.personalities[5])deck.personalities.length=5;
 if(deck.avatarId && deckAvatars(deck).selected?.id!==deck.avatarId)delete deck.avatarId;
 save();renderDeck();renderCounts();
}
function senseiWarning(){
 const capacity=catalogById.get(deck.sensei?.id)?.senseiDeckSize,side=count(deck.senseiDeck);
 return Number.isInteger(capacity)&&side>capacity?`${deck.sensei.name} allows ${capacity} Sensei Deck cards. You have ${side}.`:'';
}
// A shared copy limit can block a new card while permitting a transfer.
// Check both piles together before changing either one in the saved deck.
function senseiTransfer(card){
 const index=deck.cards.findIndex(c=>c.id===card.id);
 if(index<0)return null;
 const draft=structuredClone(deck);
 const copy=draft.cards[index];
 if(copy.qty>1)copy.qty--;
 else draft.cards.splice(index,1);
 try{addCard(draft,card,'senseiDeck');}catch{return null;}
 return {cards:draft.cards,senseiDeck:draft.senseiDeck};
}
function add(c,destination=$('destination').value,move=false){
 try{
  if(move){
   const transfer=senseiTransfer(c);
   if(!transfer)throw new Error('This copy cannot be moved to the Sensei Deck.');
   Object.assign(deck,transfer);
  }else addCard(deck,c,destination);
  changed();
  const pair=gatefoldPair(c);
  const toSensei=destination==='senseiDeck'||(destination==='auto'&&startsInSenseiDeck(c));
  const status=pair?'Added '+gatefoldLabel(pair)+' · Levels 1 and 2':(move?'Moved ':'Added ')+c.name+(toSensei?' to Sensei Deck':'');
  message(status);
  if($('card-preview').open){
   const warning=toSensei&&senseiWarning();
   updatePreviewEligibility(warning?status+'. '+warning:status);
  }
 }catch(e){message(e.message);$('preview-status').textContent=e.message;}
}
function previewFace(card){
 if(deck.personalities.some(p=>p?.id===card.id)){
  try{return gtBackers.preview(card,deck);}catch(e){message(e.message);}
 }
 return card;
}
function openPreview(c){previewCard=c;const shown=previewFace(c);$('card-preview').dataset.layout=isLandscapeCard(shown)?'landscape':'portrait';$('preview-image').src=cardViewImage(shown.image);$('preview-image').alt=c.name;$('preview-name').textContent=c.name;$('preview-meta').textContent=[c.set,c.number&&`#${c.number}`].filter(Boolean).join(' · ');$('preview-type').textContent=[cardTypeLabel(c.type),c.style,c.level&&`Level ${c.level}`].filter(Boolean).join(' · ');renderPersonalityRules($('preview-rules'),shown,document);renderGatefoldDetail($('preview-gatefold'),c,document);$('download-composite').hidden=!shown.backerId;$('download-composite').href=shown.backerId?shown.downloadImage:'#';$('download-composite').download=c.id+'-with-backer.svg';updatePreviewEligibility();$('card-preview').showModal();}
function updatePreviewEligibility(status=''){
 const destination=$('destination').value;
 const senseiOnly=destination==='senseiDeck'||(destination==='auto'&&startsInSenseiDeck(previewCard));
 const startingOnly=['Mastery','Sensei'].includes(previewCard.type)||isHiTechPersonality(previewCard)||
  previewCard.canBeAlly===false||deck.personalities.some(p=>samePersonalityCharacter(p,previewCard));
 const error=senseiOnly?'':deckAdditionError(previewCard,destination,deck.tokui,deck);
 const senseiError=startingOnly?'':deckAdditionError(previewCard,'senseiDeck',deck.tokui,deck);
 const pair=gatefoldPair(previewCard);
 $('preview-add').hidden=senseiOnly;
 $('preview-add').textContent=pair && ['auto','personalities'].includes(destination)?'Add Both Levels':'Add card';
 $('preview-add').disabled=Boolean(error) || !!pair?.every(face=>deck.personalities[face.level-1]?.id===face.id);
 const sensei=$('preview-add-sensei'),move=Boolean(senseiError&&senseiTransfer(previewCard));
 sensei.hidden=startingOnly;
 sensei.disabled=Boolean(senseiError)&&!move;
 sensei.textContent=move?'Move to Sensei Deck':'Add to Sensei Deck';
 sensei.onclick=()=>add(previewCard,'senseiDeck',move);
 const reason=move?'Copy limit reached. You can move one copy from your Life Deck.':error||senseiError;
 $('preview-status').textContent=status||reason||(senseiOnly&&startingOnly?'This card cannot go in the Sensei Deck.':'');
}
function totalFor(id){return [...deck.cards,...deck.senseiDeck,...deck.personalities.filter(Boolean),deck.mastery,deck.sensei].filter(c=>c?.id===id).reduce((n,c)=>n+(c.qty||1),0);}
function removeFromBrowser(c){const target=removalTarget(deck,c,$('destination').value);if(!target)return;remove(target.zone,target.card,target.index);}
function renderCounts(){
 const destination=$('destination').value;
 document.querySelectorAll('.remove-card').forEach(b=>{b.disabled=!removalTarget(deck,{id:b.dataset.id},destination);});
 document.querySelectorAll('.add-card').forEach(button=>{
  const card=catalogById.get(button.dataset.id);
  const error=deckAdditionError(card,destination,deck.tokui,deck);
  const copies=totalFor(card.id);
  button.disabled=Boolean(error);
  button.title=error;
  const pair=gatefoldPair(card);
  if (!error && pair && ['auto','personalities'].includes(destination)) {
    const complete=pair.every(face=>deck.personalities[face.level-1]?.id===face.id);
    button.disabled=complete;
    button.textContent=complete?'Pair Added':'+ Add Pair';
    button.title='Add both matching Hi-Tech levels';
    return;
  }
  button.textContent=card.banned?'Banned':error?'Unavailable':copies?`+ Add · ${copies} in deck`:'+ Add';
 });
}
function chooseDestination(destination, reveal=false){
 $('destination').value=destination;
 const label={personalities:'Personality',mastery:'Mastery',sensei:'Sensei'}[destination];
 const type=label?[...$('type').options].find(option=>cardTypeLabel(option.value)===label)?.value:'';
 if(type)$('type').value=type;
 else if(destinationType&&$('type').value===destinationType)$('type').value='';
 destinationType=type||'';
 visible=48;browse();
 if(previewCard)updatePreviewEligibility();
 if(reveal){$('cards-tab').click();$('type').focus({preventScroll:true});$('browse-panel').scrollIntoView({block:'start'});}
}
function browse(){
 const q=normalize($('query').value.trim());
 const cards=catalog.filter(c=>normalize(`${c.name} ${c.number} ${c.rules||''}`).includes(q)&&['set','style','type'].every(k=>!$(k).value||$(k).value===c[k])).sort((a,b)=>a.name.localeCompare(b.name)||String(a.number).localeCompare(String(b.number),undefined,{numeric:true}));
 $('results').textContent=`${cards.length} card${cards.length===1?'':'s'}`;$('empty-results').hidden=cards.length>0;$('more-cards').hidden=cards.length<=visible;
 $('card-grid').replaceChildren(...cards.slice(0,visible).map(c=>{
  const article=node('article',undefined,'browse-card'),art=button('',`Preview ${c.name}, ${c.set} #${c.number}`,()=>openPreview(c),'card-art');
  const img=node('img');art.dataset.layout=thumbnailLayout(c);
  img.src=cardViewImage(c.image);img.alt=c.name;img.loading='lazy';img.width=1070;img.height=1470;art.append(img);
  const addButton=button('+ Add',`Add ${c.name}, ${c.set} #${c.number}`,()=>add(c),'add-card');addButton.dataset.id=c.id;
  const removeButton=button('− Remove',`Remove one ${c.name}, ${c.set} #${c.number}`,()=>removeFromBrowser(c),'remove-card');removeButton.dataset.id=c.id;
  const actions=node('div',undefined,'browse-card-actions');actions.append(removeButton,addButton);
  article.append(art,node('h2',c.name),node('p',`#${c.number} · ${cardTypeLabel(c.type)}${c.level?' · L'+c.level:''}`),actions);return article;
 }));renderCounts();
}
function remove(zone,c,index){
 if(zone==='personalities')removePersonality(deck,index);
 else if(zone==='backer')selectBacker(deck,null);
 else if(['mastery','sensei'].includes(zone))deck[zone]=null;
 else{c.qty--;if(c.qty<=0)deck[zone]=deck[zone].filter(x=>x.id!==c.id);}
 changed();
 const pair=zone==='personalities'&&gatefoldPair(c);
 message(zone==='backer'?'Cleared the GT Backer.':pair?'Removed '+gatefoldLabel(pair):'Removed one '+c.name);
}
function row(c,zone,index){
 const card=catalogById.get(c.id)||c;
 const el=node('div',undefined,'deck-row');
 const title=button('',`Preview ${c.name}`,event=>openCardPreview(previewFace(card),event.currentTarget),'row-name');
 title.setAttribute('aria-haspopup','dialog');
 title.title=[c.name,card.set,card.number&&`#${card.number}`].filter(Boolean).join(' · ');
 if(card.image){
  const img=node('img',undefined,'row-thumbnail');
  img.alt='';img.loading='lazy';img.decoding='async';
  img.onerror=()=>img.remove();
  title.dataset.layout=thumbnailLayout(card);
  img.src=cardViewImage(zone==='personalities'?previewFace(card).image:card.image);title.append(img);
 }
 title.append(node('span',c.name,'row-title'));el.append(title);
 const controls=node('div',undefined,'quantity');
 if(zone==='cards'||zone==='senseiDeck'){
 controls.append(button('−',`Remove one ${c.name}`,()=>remove(zone,c,index),'small-control'),node('span',c.qty||1,'copies'),button('+',`Add one ${c.name}`,()=>{try{addCard(deck,c,zone);changed();}catch(e){message(e.message);}},'small-control'));
 }else controls.append(button('×',zone==='backer'?'Clear GT Backer':`Remove ${c.name}`,()=>remove(zone,c,index),'small-control'));
 el.append(controls);return el;
}
function renderGroups(zone,container,empty){
 const categories=new Map();
 for(const card of deck[zone]){
  const type=cardTypeLabel(catalogById.get(card.id)?.type||card.type);
  const label=type==='Personality'?'Allies':type||'Other';
  if(!categories.has(label))categories.set(label,[]);
  categories.get(label).push(card);
 }
 const groups=[...categories.keys()].sort().map(label=>{
  const cards=categories.get(label).sort((a,b)=>a.name.localeCompare(b.name));
  const section=node('section',undefined,'deck-category');
  const rows=node('div',undefined,'category-cards');
  rows.append(...cards.map(c=>row(c,zone)));
  section.append(node('h3',`${label} (${count(cards)})`),rows);
  return section;
 });
 container.replaceChildren(...(groups.length?groups:[node('p',empty,'list-empty')]));
}
function renderSharing(){
 $('deck-visibility').value=deck.visibility||'private';$('deck-visibility').disabled=!syncUser;
 const ready=!!syncUser&&['public','unlisted'].includes(deck.visibility)&&!syncDirty&&!syncBusy&&!!shares[deck.id];
 $('share-deck').disabled=!ready;$('native-share').disabled=!ready;
 $('native-share').hidden=typeof navigator.share!=='function';
 const topic=topics[deck.id];
 $('published-deck').hidden=!ready;
 $('deck-comments').hidden=!ready||!topic;
 if(ready)$('published-deck').href=shareURL();
 if(ready&&topic)$('deck-comments').href='/forums/topic/'+topic;
 $('share-note').textContent=deck.visibility==='public'?
   (ready&&!topic?'Discussion unavailable. Your share link still works.':'Public decks appear in Decks and Forums. Anyone can download a copy.'):
   deck.visibility==='unlisted'?'Anyone with the link can view and download this deck.':'Only you can see this deck. Public lists it in Decks and Forums.';
 $('save-deck').disabled=syncBusy||syncBlocked;
}
function renderBacker(){
 const panel=$('gt-backer-panel');panel.hidden=!gtBackers.needsBacker(deck);
 if(panel.hidden)return;
 const options=backerOptions(deck),select=$('gt-backer');
 select.replaceChildren(new Option('Choose a Backer',''),...options.map(o=>new Option(o.label,o.value)));
 select.value=deck.backer?.id||'';
 select.onchange=()=>{
  const choice=options.find(o=>o.value===select.value);
  try{
   if(choice?.source)moveToBacker(deck,choice.card,choice.source);
   else selectBacker(deck,choice?.card||null);
   changed();
   if(choice?.source)message('Moved '+deck.backer.name+' to Main Personality as the GT Backer.');
  }catch(e){message(e.message);renderBacker();}
 };
 // Older saves may include both the Backer and an ordinary copy. Let the
 // player resolve that ambiguity without silently rewriting their decks.
 const moves=$('backer-moves');
 moves.replaceChildren();
 for(const [zone,label] of [['senseiDeck','Sensei Deck'],['cards','Life Deck']]){
  const copy=deck[zone].find(c=>c.id===deck.backer?.id);
  if(!copy)continue;
  const text='Remove one extra copy from '+label;
  moves.append(button(text,text,()=>remove(zone,copy),'quiet-button'));
 }
 $('gt-backer-note').textContent=deck.backer?'This Backer uses no Life or Sensei Deck slot. Extra copies count normally.':options.length?'Choose one Backer for all GT Hi-Tech levels. It uses no Life or Sensei Deck slot.':'No Backers match this Main Personality and Tokui-Waza.';
}
function renderDeck(){
 const {choices,selected}=deckAvatars(deck);
 const action=choices.length===1?'View avatar':'Change avatar';
 $('builder-cover').replaceChildren(coverArt(selected));
 $('choose-cover').setAttribute('aria-label',selected?action+', '+selected.label:'Choose deck avatar');
 $('tools-cover').textContent=$('tile-cover').textContent=action;
 renderBacker();
 renderSharing();
 $('deck-name').value=deck.name;$('tokui').value=deck.tokui;
 const advancement=$('deck-advancement');
 advancement.options[1].textContent=deck.sensei?.id==='shadow-dragon-234-vegeta-sensei'?'6 or 10 discards (GT)':'10 discards (GT)';
 advancement.value=deck.advancement ?? 'anger';
 const total=deckSize(deck),life=count(deck.cards),starting=total-life;
 $('deck-total').textContent=`${total} ${total===1?'card':'cards'}`;
 $('life-count').textContent=life;
 $('starting-count').textContent=starting;
 const side=count(deck.senseiDeck);
 const senseiSection=$('sensei-section');
 if(senseiSection.dataset.deck!==deck.id||!Number($('sensei-count').textContent))senseiSection.open=side>0;
 senseiSection.dataset.deck=deck.id;
 $('sensei-count').textContent=side;
 $('personalities').replaceChildren(...deck.personalities.map((c,i)=>{const slot=node('div',undefined,'mp-slot');slot.append(node('span',i+1,'level-number'));slot.append(c?row(c,'personalities',i):button('Choose a personality',`Choose a level ${i+1} personality`,()=>chooseDestination('personalities',true),'row-name empty-slot'));return slot;}));
 if(deck.backer){
  const slot=node('div',undefined,'mp-slot mp-backer');
  slot.append(node('span','Backer','backer-label'),row(deck.backer,'backer'));
  $('personalities').append(slot);
 }
 const extras=[['mastery','Mastery'],['sensei','Sensei']];
 $('starting-extras').replaceChildren(...extras.map(([key,label])=>{
  const el=node('div',undefined,'extra-row');
  el.append(node('span',label,'extra-label'),deck[key]?row(deck[key],key):button(`Choose a ${key}`,`Choose a ${label}`,()=>chooseDestination(key,true),'row-name empty-slot'));
  return el;
 }));
 renderGroups('cards',$('life-list'),'Add cards from Search to start your Life Deck.');
 renderGroups('senseiDeck',$('sensei-list'),'Open a card in Search and choose “Add to Sensei Deck”.');
 const checks=hiTechAllies(deck).map(({card,zone})=>`${card.name}: remove this Hi-Tech Personality from the ${zone==='cards'?'Life Deck':'Sensei Deck'}; it cannot be an Ally.`);
 try{gtBackers.validateDeck(deck,{required:true});}catch(e){checks.push(e.message);}
 const gatefoldError=gatefoldStackError(deck.personalities);if(gatefoldError)checks.push(gatefoldError);
 const stack=deck.personalities.filter(Boolean);
 if(new Set(stack.map(c=>c.id)).size!==stack.length)checks.push('Remove duplicate Main Personality cards: use each card only once.');
 const stackError=personalityStackError(stack);if(stackError)checks.push(stackError);
 if(total<50||total>deckLimit(deck))checks.push(`Deck size: ${total} of 50–${deckLimit(deck)} cards (${life} Life Deck + ${starting} starting cards).`);
 const warning=senseiWarning();
 if(warning)checks.push(warning);
 const last=deck.personalities.findLastIndex(Boolean);
 if(last<2||deck.personalities.slice(0,last+1).some(c=>!c))checks.push('Choose consecutive Main Personality levels starting at level 1 (at least three).');
 if(deck.personalities.some((c,i)=>c?.level&&c.level!==i+1))checks.push('One or more personalities are in the wrong level slot.');
 if(!checks.length){try{checks.push(...parseDeck(exportDeck(deck)).warnings);}catch(e){checks.push(e.message);}}
 else{if(!deck.cards.length)checks.push('Add cards to your Life Deck.');if(deck.senseiDeck.length&&!deck.sensei)checks.push('Choose a Sensei for your Sensei Deck.');}
 $('checks-summary').textContent=`Deck checks${checks.length?' · '+checks.length+' to review':''}`;
 $('checks').replaceChildren(...(checks.length?checks:['Basic tabletop checks passed. Review card-specific restrictions.']).map(t=>node('li',t)));
}
for(const key of ['set','style','type']){for(const value of [...new Set(catalog.map(c=>c[key]).filter(Boolean))].sort())$(key).add(new Option(key==='type'?cardTypeLabel(value):value,value));$(key).onchange=()=>{if(key==='type')destinationType='';visible=48;browse();};}
$('destination').onchange=()=>chooseDestination($('destination').value);
$('filters').onsubmit=e=>e.preventDefault();$('query').oninput=()=>{visible=48;browse();};$('reset-filters').onclick=()=>{const destination=$('destination').value;$('filters').reset();$('destination').value=destination;destinationType='';visible=48;browse();};$('more-cards').onclick=()=>{visible+=48;browse();};
$('deck-name').oninput=()=>{deck.name=$('deck-name').value.slice(0,70);save();library();};$('deck-name').onblur=()=>{if(!deck.name.trim()){deck.name='Untitled deck';save();library();renderDeck();}};
$('deck-visibility').onchange=()=>{
 const visibility=$('deck-visibility').value;
 const error=visibility==='public' && gatefoldStackError(deck.personalities);
 if(error){$('deck-visibility').value=deck.visibility||'private';message(error);return;}
 deck.visibility=visibility;changed();
};
const shareURL=()=>location.origin+'/decks/shared.html?id='+encodeURIComponent(shares[deck.id]);
$('share-deck').onclick=async()=>{if($('share-deck').disabled)return;try{await navigator.clipboard.writeText(shareURL());message('Share link copied');}catch{window.prompt('Copy your public deck link',shareURL());}closeMenus();};
$('native-share').onclick=async()=>{if($('native-share').disabled)return;try{await navigator.share({title:deck.name,url:shareURL()});}catch(e){if(e.name!=='AbortError')message('Unable to share. Use Copy share link instead.');}closeMenus();};
$('export-deck').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(exportDeck(deck),null,2)],{type:'application/json'}));const link=node('a');link.href=url;link.download=(deck.name.replace(/[^a-z0-9_-]+/gi,'-')||'deck')+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);closeMenus();};
$('deck-advancement').onchange=()=>{
 deck.advancement=$('deck-advancement').value;
 changed();
};
$('tokui').onchange=()=>{
 const next=$('tokui').value;
 try { assertTokuiRestrictions(deck,next); }
 catch(error) { $('tokui').value=deck.tokui;message(error.message);return; }
 deck.tokui=next;changed();
};
$('new-deck').onclick=()=>{if(data.decks.length>=100){message('You have reached 100 decks. Remove a deck before creating another.');return;}deck=createDeck();data.decks.push(deck);changed();library();showView('builder');$('deck-tab').click();$('deck-name').focus();message('New deck created');};
$('duplicate-deck').onclick=()=>{if(data.decks.length>=100){message('You have reached 100 decks. Remove a deck before duplicating another.');return;}try{assertDeckEligible(deck);}catch(e){message(e.message);return;}deck=structuredClone(deck);deck.id=crypto.randomUUID();deck.visibility='private';deck.createdAt=new Date().toISOString();deck.name=(deck.name+' copy').slice(0,70);data.decks.push(deck);changed();library();showView('builder');message('Deck duplicated');};
$('delete-deck').onclick=()=>{$('delete-name').textContent=`“${deck.name||'Untitled deck'}” will be removed from ${syncUser?'your account':'this browser'}.`;$('delete-dialog').showModal();};$('cancel-delete').onclick=()=>$('delete-dialog').close();
$('confirm-delete').onclick=()=>{data.decks=data.decks.filter(d=>d.id!==deck.id);deck=data.decks[0]||createDeck();save(false);renderDeck();renderCounts();library();$('delete-dialog').close();showView('library');message('Deck deleted');};
$('close-preview').onclick=()=>$('card-preview').close();$('preview-add').onclick=()=>add(previewCard);
function setDeckLayout(layout){
 $('deck-panel').dataset.layout=layout;
 for(const name of ['grid','list'])$('builder-'+name).setAttribute('aria-pressed',String(layout===name));
}
const layoutKey='dragon-deck-layout';
try{if(localStorage.getItem(layoutKey)==='grid')setDeckLayout('grid');}catch{ /* Storage may be disabled. */ }
for(const layout of ['grid','list'])$('builder-'+layout).onclick=()=>{
 setDeckLayout(layout);
 try{localStorage.setItem(layoutKey,layout);}catch{ /* Keep the choice for this page. */ }
};
for(const view of ['cards','deck'])$(view+'-tab').onclick=()=>{document.querySelector('.builder-layout').dataset.view=view;for(const v of ['cards','deck'])$(v+'-tab').setAttribute('aria-pressed',String(v===view));};
$('library-tab').onclick=e=>{e.preventDefault();showView('library');};
$('builder-tab').onclick=e=>{e.preventDefault();showView('builder');};
$('empty-new-deck').onclick=$('builder-new-deck').onclick=()=>$('new-deck').click();
$('gallery-import').onclick=()=>$('import-deck-image').click();
if(new URLSearchParams(location.search).get('import')==='1'){
 $('gallery-import').classList.add('deck-action');
 $('gallery-import').querySelector('span').textContent='Import image';
 $('gallery-import').setAttribute('aria-label','Import deck image');
}
$('save-deck').onclick=()=>{save(false);clearTimeout(syncTimer);syncDecks();};
$('choose-cover').onclick=$('tools-cover').onclick=openCover;
$('close-cover').onclick=()=>$('cover-dialog').close();
$('close-tile-actions').onclick=()=>$('tile-actions-dialog').close();
for(const action of ['edit','cover','share','qr','duplicate','delete'])$('tile-'+action).onclick=()=>{
 $('tile-actions-dialog').close();
 if(action==='edit')showView('builder');
 else if(action==='cover')openCover();
 else if(action==='qr')$('export-deck-image').click();
 else if(action==='share'){showView('builder');$('share-menu').open=true;$('share-menu').querySelector('summary').focus();}
 else $(action+'-deck').click();
};
$('deck-sort').onchange=library;
for(const layout of ['grid','list'])$('gallery-'+layout).onclick=()=>{$('deck-tiles').dataset.layout=layout;for(const name of ['grid','list'])$('gallery-'+name).setAttribute('aria-pressed',String(name===layout));};
for(const id of ['share-menu','tools-menu']){
 const menu=$(id);
 menu.ontoggle=()=>{if(menu.open)for(const other of ['share-menu','tools-menu'])if(other!==id)$(other).open=false;};
 menu.addEventListener('click',event=>{if(event.target.closest('button'))menu.open=false;});
}
document.addEventListener('click',event=>{for(const id of ['share-menu','tools-menu'])if(!$(id).contains(event.target))$(id).open=false;});
document.addEventListener('keydown',event=>{if(event.key==='Escape')for(const id of ['share-menu','tools-menu'])if($(id).open){$(id).open=false;$(id).querySelector('summary').focus();}});
window.addEventListener('popstate',()=>{const params=new URLSearchParams(location.search),next=data.decks.find(d=>d.id===params.get('deck'));if(next)selectDeck(next);showView(params.get('view')==='builder'||next?'builder':'library',false);});
window.addEventListener('storage',e=>{if(!syncUser&&e.key===STORAGE_KEY){storageBroken=true;$('save-status').textContent='Decks changed in another tab — reload before editing';message('Reload to use the latest saved decks.');}});
const syncNote=document.querySelector('.storage-note');
syncNote.textContent='Autosaved to your account across devices. Export a deck image to download a backup.';
if(syncUser&&browserData.decks.some(d=>d.cards.length||d.personalities.some(Boolean)||d.mastery||d.sensei)){
 const importButton=button('Import browser decks','Import decks saved in this browser',()=>{try{for(const d of browserData.decks.filter(d=>!data.decks.some(x=>x.id===d.id)))assertDeckEligible(d);}catch(e){message(e.message);return;}let added=0;for(const d of browserData.decks){if(!data.decks.some(x=>x.id===d.id)){data.decks.push({...structuredClone(d),visibility:'private'});added++;}}if(added){deck=data.decks.at(-1);changed();library();}message(added?`Imported ${added} browser decks`:'These browser decks are already in your account.');});
 syncNote.after(importButton);
}
window.addEventListener('beforeunload',event=>{if(syncUser&&(syncDirty||syncBusy)){event.preventDefault();event.returnValue='';}});
workspace.hidden=false;workspace.inert=false;gate.hidden=true;
library();browse();renderDeck();
if(new URLSearchParams(location.search).get('new')==='1'){
 history.replaceState(null,'','/decks/?view=library');
 showView('library',false);
 $('new-deck').click();
}
else showView(requestedDeck||new URLSearchParams(location.search).get('view')==='builder'?'builder':'library',false);


const images=setupDeckImages({catalog,getDeck:()=>deck,onImport:imported=>{if(syncBlocked)throw Error('Account sync is paused. Export your changes and reload before importing.');if(data.decks.length>=100)throw Error('You have reached 100 decks. Remove a deck before importing another.');assertDeckEligible(imported);data.decks.push(imported);deck=imported;changed();library();showView('builder');$('deck-tab').click();message('Imported as a new private deck');}});

const params=new URLSearchParams(location.search);
if(params.get('view')==='library'&&params.get('copy')){
 const id=params.get('copy');
 history.replaceState(null,'','/decks/?view=library');
 await images.previewSharedCopy(id);
}
}
await initialize().catch(()=>showAccess('Unable to load your account decks. Please try again.'));


