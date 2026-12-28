import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newGame, addPlayer, act, view, log, cardImage} from '../public/game.js';
import {gtPracticeDeck, practiceDeck} from '../public/practice-deck.js';
import {database} from '../src/community/database.js';
import {arenaLobbySchema, setArenaTable, listArenaTables} from '../src/community/arena-lobby.js';
import {API_SECURITY_HEADERS} from '../src/community/security.js';

function lobby() {
  const sql = new DatabaseSync(':memory:');
  const db = database({sql:{exec(query,...args) {
    const rows = sql.prepare(query).all(...args);
    return {toArray:() => rows};
  }}});
  arenaLobbySchema(db);
  return db;
}

test('Arena listings expose three public fields and expire two minutes after the last heartbeat', () => {
  const db=lobby(), a='a'.repeat(32), b='b'.repeat(32), host={host:'Alice',format:'expanded'};
  arenaLobbySchema(db);
  setArenaTable(db,a,{...host,token:'secret',deck:'private'},0);
  setArenaTable(db,b,{host:'Bob',format:'gt'},1000);
  setArenaTable(db,a,host,90000);
  assert.deepEqual(listArenaTables(db,120000).map(row=>({...row})),[{id:b,host:'Bob',format:'gt'},{id:a,...host}]);
  assert.equal(listArenaTables(db,121000).length,1);
  assert.equal(listArenaTables(db,210000).length,0);
  assert.throws(()=>setArenaTable(db,'invalid',host));
  assert.throws(()=>setArenaTable(db,a,{host:'Missing format'}));
  setArenaTable(db,b,host,210000);
  setArenaTable(db,b,null,210000);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM arena_lobby').first().n,0);
});

// As in arena-resume, supply the Cloudflare runtime but exercise the actual
// Worker routes, authenticated WebSocket handler and game reducer together.
class Socket {
  readyState=1;
  messages=[];
  serializeAttachment(info) {this.info=structuredClone(info);}
  deserializeAttachment() {return structuredClone(this.info);}
  send(message) {this.messages.push(JSON.parse(message));}
  close() {this.readyState=3;}
}
const source = readFileSync(new URL('../src/worker.js',import.meta.url),'utf8')
  .replace(/^export \{ Community \}[^\n]*\n/m,'').replace(/^import [^\n]*\n/gm,'')
  .replace('export default {','const worker = {').replace('export class GameRoom','class GameRoom');
const context=vm.createContext({
  crypto,TextEncoder,Request,URL,structuredClone,newGame,addPlayer,act,view,API_SECURITY_HEADERS,
  Response:class extends Response {
    constructor(body,init) {if(init?.status===101)return init;super(body,init);}
  },
  DurableObject:class {constructor(ctx){this.ctx=ctx;}},
  WebSocketPair:class {constructor(){return [new Socket(),new Socket()];}},
  WebSocketRequestResponsePair:class {}
});
vm.runInContext(source+'\nglobalThis.handlers={worker,GameRoom};',context);
const {worker,GameRoom}=context.handlers;
const origin='https://arena.test';
const load=JSON.stringify({type:'load',deck:practiceDeck()});

async function fixture(options={}) {
  const db=lobby(), sockets=[], updates=[];
  const community={
    fetch:async()=>Response.json({user:null}),
    setArenaTable(id,table) {updates.push(table);setArenaTable(db,id,table);},
    listArenaTables:()=>listArenaTables(db)
  };
  let ready,room;
  const ctx={
    storage:{get:async()=>null,put:async()=>{},setAlarm:async()=>{},deleteAll:async()=>{}},
    blockConcurrencyWhile(fn){ready=fn();}, setWebSocketAutoResponse(){},
    getWebSockets:()=>sockets.filter(ws=>ws.readyState===1),
    acceptWebSocket:ws=>sockets.push(ws)
  };
  const env={
    COMMUNITY:{getByName(name){assert.equal(name,'dragonball-community-v1');return community;}},
    ROOMS:{getByName:()=>room}
  };
  room=new GameRoom(ctx,env);
  await ready;
  const post=(path,body)=>worker.fetch(new Request(origin+path,{
    method:'POST',headers:{Origin:origin},body:JSON.stringify(body)
  }),env);
  const created=await post('/api/rooms',{name:'Host',...options});
  assert.equal(created.status,200);
  const cookie=created.headers.get('Set-Cookie').split(';')[0];
  const {id,format}=await created.json();
  return {room,id,format,updates,community,env,
    async connect(session=cookie) {
      const res=await worker.fetch(new Request(origin+'/api/room/'+id+'/socket',{
        headers:{Origin:origin,Upgrade:'WebSocket',Cookie:session}
      }),env);
      assert.equal(res.status,101);
      return sockets.at(-1);
    },
    join:()=>post('/api/room/'+id+'/join',{name:'Guest',visibility:'public'}),
    list:(headers={})=>worker.fetch(new Request(origin+'/api/rooms',{headers}),env)
  };
}

test('private is the default and the invite works even without the host online',async()=>{
  const f=await fixture();
  assert.equal(f.format,'expanded');
  const ws=await f.connect();
  await f.room.webSocketMessage(ws,load);
  await f.room.webSocketMessage(ws,'listing');
  await f.room.webSocketClose(ws,1000);
  assert.equal((await f.join()).status,200);
  assert.deepEqual(await (await f.list()).json(),{tables:[]});
  assert.equal(f.updates.length,0);
});

test('public rooms require a connected host and a loaded deck, throttle refreshes, and delist on join',async()=>{
  const f=await fixture({visibility:'public',format:'z'});
  assert.equal((await f.join()).status,409);
  const ws=await f.connect();
  assert.equal((await f.join()).status,409);
  assert.deepEqual(await (await f.list()).json(),{tables:[]});
  await f.room.webSocketMessage(ws,load);
  const response=await f.list();
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await response.json(),{tables:[{id:f.id,host:'Host',format:'z'}]});
  const version=f.room.game.version;
  for(let i=0;i<4;i++)await f.room.webSocketMessage(ws,'listing');
  assert.equal(f.updates.length,2);
  assert.equal(f.room.game.version,version);
  assert.equal((await f.join()).status,200);
  assert.deepEqual(await (await f.list()).json(),{tables:[]});
  assert.equal((await f.join()).status,409);
  assert.equal(f.room.game.players.length,2);
});

test('lobby seats receive only their own submitted decklist through setup, swaps and reconnect',async()=>{
  const f=await fixture({visibility:'public'});
  const host=await f.connect();
  const custom={id:'saiyan-057-red-round-kick',name:'Personal card',image:'https://example.org/art.webp'};
  const base=practiceDeck();
  const deck={...base, cards:[custom, ...base.cards, {...custom,qty:2}],
    senseiDeck:[{id:'saiyan-056-red-side-kick'}, {id:'saiyan-054-red-knee-strike',qty:2}]};
  await f.room.webSocketMessage(host,JSON.stringify({type:'load',deck}));
  const submitted=host.messages.at(-1).game.players[0].decklist;
  const single=({id})=>({id,qty:1});
  assert.deepEqual(submitted,{
    personalities:deck.personalities.map(single), mastery:single(deck.mastery), sensei:single(deck.sensei),
    backer:null, tokui:'',
    cards:[...base.cards.map(({id,qty=1})=>({id,qty})), {...custom,qty:3}].sort((a,b)=>a.id.localeCompare(b.id)),
    senseiDeck:[{id:'saiyan-054-red-knee-strike',qty:2},{id:'saiyan-056-red-side-kick',qty:1}]
  });
  const joined=await f.join();
  const guest=await f.connect(joined.headers.get('Set-Cookie').split(';')[0]);
  await f.room.webSocketMessage(guest,load);
  assert.equal(host.messages.at(-1).game.players[1].decklist,undefined);
  assert.equal(guest.messages.at(-1).game.players[0].decklist,undefined);
  assert.doesNotMatch(JSON.stringify(guest.messages),/saiyan-057-red-round-kick|Personal card|art\.webp|saiyan-056-red-side-kick|saiyan-054-red-knee-strike/);
  await f.room.webSocketMessage(host,JSON.stringify({type:'start'}));
  const uid=f.room.game.players[0].zones.senseiDeck[0].uid;
  await f.room.webSocketMessage(host,JSON.stringify({type:'senseiSwap',uids:[uid]}));
  assert.equal(f.room.game.players[0].senseiSwapped,true);
  await f.room.webSocketMessage(guest,JSON.stringify({type:'chat',text:'Hi',chatSeat:0}));
  const resumed=await f.connect();
  const state=resumed.messages.at(-1).game;
  assert.deepEqual(state.players[0].decklist,submitted);
  assert.equal(state.players[1].decklist,undefined);
  assert.equal(state.chat[0].chatSeat,1);
  assert.deepEqual(state.chat[0],state.log.at(-1));
  assert.deepEqual(state.chat,guest.messages.at(-1).game.chat);
});

test('a compact GT decklist retains the original Hi-Tech Backer and style',()=>{
  const game=newGame('gt');
  addPlayer(game,'a','Alice');
  const deck={personalities:['baby-278-baby','baby-279-baby','baby-280-baby'].map(id=>({id})),
    backer:{id:'super-17-092-red-essence-eruption-drill'},tokui:'Red',cards:gtPracticeDeck().cards};
  act(game,0,{type:'load',deck});
  const list=view(game,0).players[0].decklist;
  assert.deepEqual(list.backer,{id:deck.backer.id,qty:1});
  assert.equal(list.tokui,'Red');
  assert.equal(cardImage({...list.personalities[0],backerId:list.backer.id,backerTokui:list.tokui}),
    game.players[0].personalities[0].image);
  assert.throws(()=>act(game,0,{type:'load',deck:practiceDeck()}),/not eligible/);
  assert.deepEqual(view(game,0).players[0].decklist,list);
});

test('chat is bounded, distinguishes identical names, and survives a busy battle log and Undo',()=>{
  const g=newGame();
  for (const seat of [0,1]) {
    addPlayer(g,'token-'+seat,'Player');
    act(g,seat,{type:'load',deck:practiceDeck(!!seat)});
  }
  const submitted=view(g,0).players[0].decklist;
  act(g,0,{type:'start'});
  for (let i=0;i<51;i++) act(g,i%2,{type:'chat',text:'Message '+i});
  assert.equal(view(g,0).chat.length,50);
  assert.equal(g.chat[0].text,'Player : Message 1');
  assert.equal(g.chat[0].chatSeat,1);
  assert.equal(g.chat[1].chatSeat,0);
  for (let i=0;i<80;i++) log(g,'Action '+i);
  assert.equal(g.log.some(entry=>entry.chatSeat!==undefined),false);
  act(g,0,{type:'counter',counter:'stages',delta:-1});
  assert.equal(g.undo.state.chat,undefined);
  assert.equal(g.undo.state.decklists,undefined);
  act(g,1,{type:'chat',text:'Still here'});
  const restored=JSON.parse(JSON.stringify(g));
  act(restored,0,{type:'undo'});
  assert.deepEqual(view(restored,1).chat,g.chat);
  assert.equal(view(restored,0).chat.at(-1).text,'Player : Still here');
  assert.deepEqual(view(restored,0).players[0].decklist,submitted);
});

test('older rooms retain chat from the shared log and do not reconstruct private piles',()=>{
  const g=newGame();
  addPlayer(g,'a','Alice');
  delete g.chat;
  log(g,'Alice : Hello');
  assert.deepEqual(view(g,0).chat,[g.log.at(-1)]);
  assert.equal(view(g,0).players[0].decklist,undefined);
  act(g,0,{type:'chat',text:'Again'});
  assert.deepEqual(view(g,0).chat.map(entry=>entry.text),['Alice : Hello','Alice : Again']);
});

test('replacement sockets stay listed, disconnects delist, reconnects restore, and room expiry clears listings',async()=>{
  const f=await fixture({visibility:'public'});
  const first=await f.connect();
  await f.room.webSocketMessage(first,load);
  const second=await f.connect();
  await f.room.webSocketClose(first,4001);
  assert.equal((await (await f.list()).json()).tables.length,1);
  await f.room.webSocketError(second);
  assert.equal((await (await f.list()).json()).tables.length,0);
  assert.equal((await f.join()).status,409);
  const third=await f.connect();
  assert.equal((await (await f.list()).json()).tables.length,1);
  await f.room.webSocketClose(third,1000);
  assert.equal((await (await f.list()).json()).tables.length,0);
  await f.connect();
  await f.room.alarm();
  assert.equal((await (await f.list()).json()).tables.length,0);
  assert.equal(f.room.game,null);
});

test('public join checks the host again after the guest profile lookup',async()=>{
  const f=await fixture({visibility:'public'});
  const ws=await f.connect();
  await f.room.webSocketMessage(ws,load);
  f.community.fetch=async()=>{
    await f.room.webSocketClose(ws,1000);
    return Response.json({user:null});
  };
  assert.equal((await f.join()).status,409);
  assert.equal(f.room.game.players.length,1);
});

test('lobby outages do not block seats or game actions, and list reads have a separate rate limit',async()=>{
  const f=await fixture({visibility:'public'});
  f.community.setArenaTable=f.community.listArenaTables=async()=>{throw new Error('Unavailable');};
  const ws=await f.connect();
  await f.room.webSocketMessage(ws,load);
  assert.equal(f.room.game.players[0].loaded,true);
  assert.equal((await f.join()).status,200);
  assert.ok(ws.messages.every(message=>message.type==='state'));
  assert.equal((await f.list()).status,503);
  assert.equal((await f.list({Origin:'https://other.test'})).status,403);
  f.env.ROOM_LIMITER={limit:async({key})=>({success:key!=='arena-lobby:local'})};
  assert.equal((await f.list()).status,429);
});
