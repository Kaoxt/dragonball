import { mailSchema, mailRequest } from './mail.js';
import { uploadSchema, uploadRequest } from './uploads.js';
import { arenaReportsSchema, arenaReportsRequest } from './arena-reports.js';
import { arenaLobbySchema, setArenaTable, listArenaTables } from './arena-lobby.js';
import { decksRequest } from './decks-api.js';
import { publishOfficialDecks } from './official-decks.js';
import { avatarRequest } from './avatar-upload.js';
import { DurableObject } from 'cloudflare:workers';
import { database } from './database.js';
import { authSchema, authRequest } from './auth.js';
import { forumDb } from './forum.js';
import { publicTopic } from './topic-page.js';
import { migrateKurtUsername, migrateKaoxtIdentity, grantKaoxtAdministrator, grantJarrettAdministrator } from './account-migrations.js';
import { onRequestGet, onRequestPost } from './forum-api.js';
import { forumImageRequest } from './forum-images.js';
import { API_SECURITY_HEADERS } from './security.js';
export class Community extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.db=database(ctx.storage);this.communityEnv={...env,DB:this.db};ctx.blockConcurrencyWhile(async()=>{authSchema(this.db);uploadSchema(this.db);await forumDb(this.communityEnv);if(migrateKurtUsername(this.db)==='conflict')console.warn('Requested account rename could not run: username already in use.');if(migrateKaoxtIdentity(this.db)==='conflict')console.warn('Requested Kaoxt identity restore could not run: username already in use.');grantKaoxtAdministrator(this.db);
  if (grantJarrettAdministrator(this.db) === 'applied') console.info('Applied the requested Jarrett administrator grant.');
  // A failed collection import must never take the community service offline.
  try { publishOfficialDecks(this.db); } catch (error) { console.error('Official deck publication rolled back', error); }
  arenaReportsSchema(this.db);
  arenaLobbySchema(this.db);
  mailSchema(this.db);});}
 getPublicTopic(id, news){return publicTopic(this.db,id,news);}
 setArenaTable(id, table){setArenaTable(this.db,id,table);}
 listArenaTables(){return listArenaTables(this.db);}
 async fetch(request){
  const u=new URL(request.url);
  if(u.pathname==='/api/mail'||u.pathname.startsWith('/api/mail/')||u.pathname==='/api/admin/mailboxes')return mailRequest(request,this.communityEnv);
  if(u.pathname.startsWith('/api/admin/uploads')||u.pathname.startsWith('/api/files/'))return uploadRequest(request,this.communityEnv);
  if(u.pathname.startsWith('/api/avatars/')||['/api/auth/avatar','/api/auth/avatar-remove'].includes(u.pathname))return avatarRequest(request,this.communityEnv);
  if(u.pathname.startsWith('/api/auth/'))return authRequest(request,this.communityEnv);
  if(u.pathname==='/api/arena-reports'||u.pathname==='/api/admin/arena-reports')return arenaReportsRequest(request,this.communityEnv);
  if(u.pathname==='/api/decks')return decksRequest(request,this.communityEnv);
  const context={request,env:this.communityEnv};
  if(u.pathname==='/api/forum/images'||u.pathname.startsWith('/api/forum/images/'))return forumImageRequest(request,this.communityEnv);
  if(u.pathname==='/api/forum'&&request.method==='GET')return onRequestGet(context);
  if(u.pathname==='/api/forum'&&request.method==='POST')return onRequestPost(context);
  return Response.json({error:'Not found.'},{status:404,headers:{...API_SECURITY_HEADERS,'Cache-Control':'no-store'}});
 }
}
