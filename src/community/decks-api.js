import {gatefoldPair,gatefoldStackError} from '../../public/cards/gatefolds.js';
import {gtBackers} from '../../public/cards/gt-backers.js';
import {assertNoHiTechAllyAdditions, assertNoBannedCards, assertTokuiRestrictions} from '../../public/decks/eligibility.js';
import {readSession,assertSameOrigin} from './session.js';
import {IssueError} from './issues.js';
import {directoryPage, discussion, normalizeDeckAvatar, ownerTopics, syncDiscussions} from './deck-discussions.js';
import {API_SECURITY_HEADERS} from './security.js';
export async function decksRequest(request,env,{backers=gtBackers}={}){
 const db=env.DB,reply=(data,status=200)=>Response.json(data,{status,headers:{...API_SECURITY_HEADERS,'Cache-Control':'no-store'}});
 try{
  const params=new URL(request.url).searchParams,share=params.get('share');
  if(request.method==='GET'&&params.has('list'))return reply(directoryPage(db,params));
  if(request.method==='GET'&&share){
   const row=db.prepare('SELECT data FROM public_decks WHERE share_id=?').bind(share).first();
   if(!row)throw new IssueError('This deck is private or no longer available.',404);
   return reply({deck:{...normalizeDeckAvatar(JSON.parse(row.data)),discussion:discussion(db,{share})}});
  }
  const sharesFor=id=>Object.fromEntries(db.prepare('SELECT deck_id,share_id FROM public_decks WHERE user_id=?').bind(id).all().results.map(r=>[r.deck_id,r.share_id]));
  const user=await readSession(request,env);if(!user)throw new IssueError('Log in to create and save decks.',401);
  db.prepare("CREATE TABLE IF NOT EXISTS account_decks(user_id TEXT PRIMARY KEY,data TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL)").run();
  if(request.method==='GET'){
   const row=db.prepare('SELECT data,version FROM account_decks WHERE user_id=?').bind(user.id).first();
   const data=row?JSON.parse(row.data):{decks:[],active:null},topics=ownerTopics(db,user.id);
   // Before the directory, share links were the only audience promised.
   for(const deck of data.decks){
    normalizeDeckAvatar(deck);
    if(deck.visibility==='public'&&!Object.hasOwn(topics,deck.id))deck.visibility='unlisted';
   }
   return reply({shares:sharesFor(user.id),topics,userId:user.id,version:row?.version||0,data});
  }
  if(request.method!=='POST')throw new IssueError('Method not allowed.',405);
  if(!assertSameOrigin(request))throw new IssueError('Invalid request origin.',403);
  if(!request.headers.get('Content-Type')?.includes('application/json'))throw new IssueError('Send JSON.',415);
  const reader=request.body?.getReader();if(!reader)throw new IssueError('Missing deck data.');
  let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024*1024){await reader.cancel();throw new IssueError('Deck collection exceeds 1 MB.',413);}chunks.push(value);}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{throw new IssueError('Invalid deck data.');}
  if(body.userId!==user.id)throw new IssueError('Your account changed. Reload before editing decks.',409);
  if(!Number.isSafeInteger(body.version)||body.version<0)throw new IssueError('Invalid deck version.');
  const data=body.data;
  if(!data||!Array.isArray(data.decks)||data.decks.length>100)throw new IssueError('Save up to 100 decks.');
  const ids=new Set();
  for(const d of data.decks){
   if(!d||typeof d.id!=='string'||d.id.length>80||ids.has(d.id)||typeof d.name!=='string'||d.name.length>70||typeof d.tokui!=='string'||d.tokui.length>30||!Array.isArray(d.personalities)||![5,6].includes(d.personalities.length)||!Array.isArray(d.cards)||!Array.isArray(d.senseiDeck)||d.cards.length>200||d.senseiDeck.length>200)throw new IssueError('Invalid deck.');
   if(d.cards.some(c=>!c)||d.senseiDeck.some(c=>!c))throw new IssueError('Invalid card.');
   if(d.advancement!==undefined&&!['anger','discard'].includes(d.advancement))throw new IssueError('Invalid advancement method.');
   if(d.visibility!==undefined&&!['private','unlisted','public'].includes(d.visibility))throw new IssueError('Invalid deck visibility.');
   d.visibility=d.visibility||'private';
   normalizeDeckAvatar(d);
   try {
    if(d.personalities.length===6&&!backers.supportsSixthLevel(d))throw new Error('Six levels require a GT Main Personality stack.');
    const backer=backers.validateDeck(d);
    // Save only canonical backer identity. Never retain caller-supplied mechanics or image markup.
    d.backer=backer?{id:backer.id,name:backer.name,image:backer.image,type:backer.type,number:backer.number,set:backer.set}:null;
   } catch(e) { throw new IssueError(e.message); }
   ids.add(d.id);
   for(const c of [...d.cards,...d.senseiDeck,...d.personalities,d.mastery,d.sensei,d.backer].filter(Boolean)){
    if(typeof c.id!=='string'||c.id.length>160||typeof c.name!=='string'||c.name.length>200||c.qty!==undefined&&(!Number.isInteger(c.qty)||c.qty<1||c.qty>90))throw new IssueError('Invalid card.');
   }
  }
  if(data.active!==null&&!ids.has(data.active))throw new IssueError('Invalid active deck.');
  const version=db.transaction(()=>{
   const row=db.prepare('SELECT data,version FROM account_decks WHERE user_id=?').bind(user.id).first();
   if((row?.version||0)!==body.version)throw new IssueError('Decks changed on another device. Export your changes, then reload.',409);
   const previous=new Map((row?JSON.parse(row.data).decks:[]).map(deck=>[deck.id,deck]));
   try{
    for(const deck of data.decks){
     const error=gatefoldStackError(deck.personalities);
     if(error){
       const prior=previous.get(deck.id);
       // Save unrelated edits to legacy drafts while their owners repair the stack.
       const priorFaces=(prior?.personalities || []).filter(gatefoldPair).map(card=>card.id);
       const newFace=deck.personalities.filter(gatefoldPair).some(card=>{
         const index=priorFaces.indexOf(card.id);
         if(index<0)return true;
         priorFaces.splice(index,1);
         return false;
       });
       if(!gatefoldStackError(prior?.personalities) || newFace || (deck.visibility==='public' && prior.visibility!=='public'))throw new Error(error);
     }
     assertNoBannedCards(deck);
     assertTokuiRestrictions(deck);
     assertNoHiTechAllyAdditions(deck,previous.get(deck.id));
    }
   }
   catch(e){throw new IssueError(e.message);}
   // Older open browser tabs may send legacy link-only decks back unchanged.
   const topics=ownerTopics(db,user.id);
   for(const deck of data.decks)if(deck.visibility==='public'&&previous.get(deck.id)?.visibility==='public'&&!Object.hasOwn(topics,deck.id)&&body.listPublic!==true)deck.visibility='unlisted';
   syncDiscussions(db,user,data.decks,previous);
   const next=body.version+1;
   db.prepare('INSERT INTO account_decks(user_id,data,version,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,version=excluded.version,updated_at=excluded.updated_at').bind(user.id,JSON.stringify(data),next,new Date().toISOString()).run();
   // Rebuild only this owner's public projection in the same transaction.
   const oldShares=sharesFor(user.id);
   db.prepare('DELETE FROM public_decks WHERE user_id=?').bind(user.id).run();
   for(const deck of data.decks.filter(d=>d.visibility!=='private')){
    db.prepare('INSERT INTO public_decks(share_id,user_id,deck_id,data) VALUES(?,?,?,?)').bind((Object.hasOwn(oldShares,deck.id)&&!(deck.visibility==='unlisted'&&Object.hasOwn(topics,deck.id))?oldShares[deck.id]:crypto.randomUUID()),user.id,deck.id,JSON.stringify(deck)).run();
   }
   return next;
  });
  return reply({version,shares:sharesFor(user.id),topics:ownerTopics(db,user.id)});
 }catch(e){return reply({error:e instanceof IssueError?e.message:'Unable to sync decks. Please try again.'},e instanceof IssueError?e.status:500);}
}
