import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newGame, addPlayer, act, view} from '../public/game.js';
import {practiceDeck} from '../public/practice-deck.js';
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
    async connect() {
      const res=await worker.fetch(new Request(origin+'/api/room/'+id+'/socket',{
        headers:{Origin:origin,Upgrade:'WebSocket',Cookie:cookie}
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
