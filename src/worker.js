export { Community } from './community/worker.js';
import { API_SECURITY_HEADERS } from './community/security.js';
import { DurableObject } from 'cloudflare:workers';
import { newGame, addPlayer, act, view } from '../public/game.js';
import {gtCompositeRequest} from './gt-composite.js';
import { cardPage } from './card-pages.js';
import { topicPage } from './community/topic-page.js';
import { cardAsset } from './card-assets.js';
import cardAssets from './card-assets-manifest.json';
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { ...API_SECURITY_HEADERS, 'Cache-Control': 'no-store', ...headers } });
const token = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
const digest = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
function cookie(req) { return /(?:^|;\s*)score_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.get('Cookie') || '')?.[1]; }
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/forums/topic/') || (u.pathname.startsWith('/news/') && u.pathname!=='/news/')) {
      if (env.COMMUNITY_LIMITER && !(await env.COMMUNITY_LIMITER.limit({key:req.headers.get('CF-Connecting-IP')||'local'})).success) return json({error:'Too many requests. Please try again shortly.'},429,{'Retry-After':'60'});
      return topicPage(req,env.ASSETS,(id,news)=>env.COMMUNITY.getByName('dragonball-community-v1').getPublicTopic(id,news));
    }
    if (u.pathname === '/api/cards/gt-composite') {
      return gtCompositeRequest(req,{context:ctx,cache:globalThis.caches?.default,loadAsset:assetRequest =>
        env.CARD_ASSETS ? cardAsset(assetRequest,env.CARD_ASSETS,cardAssets,ctx,globalThis.caches?.default) : env.ASSETS.fetch(assetRequest)});
    }
    if (u.pathname.startsWith('/assets/cards/') && env.CARD_ASSETS) {
      return cardAsset(req, env.CARD_ASSETS, cardAssets, ctx, globalThis.caches?.default);
    }
    if (u.pathname.startsWith('/cards/')) {
      const page = await cardPage(req, env.ASSETS);
      if (page) return page;
    }
    if (u.pathname === '/api/mail' || u.pathname.startsWith('/api/mail/') || u.pathname === '/api/admin/mailboxes') return env.COMMUNITY.getByName('dragonball-community-v1').fetch(req);
    if (u.pathname === '/admin/mail' || u.pathname === '/admin/mail/') return Response.redirect(u.origin + '/mail/', 302);
    if (u.pathname.startsWith('/api/admin/uploads') || u.pathname.startsWith('/api/files/')) return env.COMMUNITY.getByName('dragonball-community-v1').fetch(req);
    const arenaReport = u.pathname === '/api/arena-reports';
    const communityRoute = arenaReport || u.pathname === '/api/admin/arena-reports' ||
      u.pathname === '/api/decks' || u.pathname === '/api/forum' || u.pathname.startsWith('/api/forum/images') || u.pathname.startsWith('/api/auth/') || u.pathname.startsWith('/api/avatars/');
    if (communityRoute) {
      if (!['GET','POST'].includes(req.method)) return json({error:'Method not allowed.'},405);
      if (req.method === 'POST' && req.headers.get('Origin') !== u.origin) return json({error:'Same-origin requests only.'},403);
      const ip = req.headers.get('CF-Connecting-IP') || 'local';
      if (env.COMMUNITY_LIMITER && !(await env.COMMUNITY_LIMITER.limit({key:ip})).success) return json({error:'Too many requests. Please try again shortly.'},429,{'Retry-After':'60'});
      if (u.pathname.startsWith('/api/auth/') && req.method === 'POST' && env.AUTH_LIMITER && !(await env.AUTH_LIMITER.limit({key:ip})).success) return json({error:'Too many requests. Please try again shortly.'},429,{'Retry-After':'60'});
      if (arenaReport && req.method === 'POST' && env.ROOM_LIMITER && !(await env.ROOM_LIMITER.limit({key:'arena-report:'+ip})).success) return json({error:'Too many reports. Try again in a minute.'},429,{'Retry-After':'60'});
      return env.COMMUNITY.getByName('dragonball-community-v1').fetch(req);
    }
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    // Same-origin GET requests do not necessarily include an Origin header.
    if (u.pathname === '/api/rooms' && req.method === 'GET') {
      if (req.headers.has('Origin') && req.headers.get('Origin') !== u.origin) return json({error:'Same-origin requests only.'},403);
      const ip = req.headers.get('CF-Connecting-IP') || 'local';
      if (env.ROOM_LIMITER && !(await env.ROOM_LIMITER.limit({key:'arena-lobby:'+ip})).success)
        return json({error:'Too many lobby requests. Try again in a minute.'},429,{'Retry-After':'60'});
      try {
        const tables = await env.COMMUNITY.getByName('dragonball-community-v1').listArenaTables();
        return json({tables});
      } catch {
        return json({error:'Public tables are temporarily unavailable.'},503);
      }
    }
    if (req.headers.get('Origin') !== u.origin) return json({ error: 'Same-origin requests only.' }, 403);
    if (u.pathname === '/api/rooms' && req.method === 'POST') {
      const ip = req.headers.get('CF-Connecting-IP') || 'local';
      if (env.ROOM_LIMITER && !(await env.ROOM_LIMITER.limit({ key: ip })).success) return json({ error: 'Too many room requests. Try again in a minute.' }, 429);
      const id = token().slice(0, 32);
      return env.ROOMS.getByName(`score-${id}`).fetch(new Request(`${u.origin}/api/room/${id}/create`, req));
    }
    const m = /^\/api\/room\/([a-f0-9]{32})\/(join|resume|socket)$/.exec(u.pathname);
    if (m) {
      if (m[2] === 'join' && env.ROOM_LIMITER && !(await env.ROOM_LIMITER.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' })).success) return json({ error: 'Too many join requests.' }, 429);
      return env.ROOMS.getByName(`score-${m[1]}`).fetch(req);
    }
    return json({ error: 'Not found.' }, 404);
  }
};
export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.arenaEnv = env; this.game = null;
    ctx.blockConcurrencyWhile(async () => { this.game = await ctx.storage.get('game') || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async save() { await this.ctx.storage.put('game', this.game); await this.ctx.storage.setAlarm(Date.now() + 7 * 86400000); }
  publicSeatAvailable(exclude) {
    const game = this.game;
    return !!game?.publicRoomId && game.status === 'waiting' && game.players.length === 1 && game.players[0].loaded &&
      this.ctx.getWebSockets().some(ws => ws !== exclude && ws.readyState === 1 && ws.deserializeAttachment()?.seat === 0);
  }
  async syncListing(exclude, id = this.game?.publicRoomId) {
    const game = this.game;
    if (!id) return;
    const table = this.publicSeatAvailable(exclude) ? {host:game.players[0].name, format:game.format} : null;
    // Serialize across asynchronous RPCs so a delayed refresh can't restore a
    // table after the guest joined or the host left.
    this.listingUpdate = (this.listingUpdate || Promise.resolve()).then(() =>
      this.arenaEnv.COMMUNITY.getByName('dragonball-community-v1').setArenaTable(id, table)
    ).catch(() => { /* Gameplay continues. The next heartbeat retries, and stale rows expire. */ });
    await this.listingUpdate;
  }
  async fetch(req) {
    const u = new URL(req.url), id = u.pathname.split('/')[3], action = u.pathname.split('/')[4];
    let secret = cookie(req), hash = secret ? await digest(secret) : null;
    const secure = u.protocol === 'https:' ? '; Secure' : '';
    if (action === 'socket') {
      const seat = this.game?.players.findIndex(p => p.token === hash) ?? -1;
      if (seat < 0) return json({ error: 'Join this room first.' }, 401);
      if (req.method !== 'GET' || req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket required.' }, 426);
      // One active connection per seat prevents duplicate commands across tabs.
      for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.seat === seat) ws.close(4001, 'Opened in another tab');
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server); server.serializeAttachment({ seat, window: Date.now(), count: 0 });
      server.send(JSON.stringify({ type: 'state', seat, game: view(this.game, seat) }));
      if (seat === 0 && this.publicSeatAvailable()) await this.syncListing();
      return new Response(null, { status: 101, webSocket: client });
    }
    if (req.method !== 'POST') return json({ error: 'POST required.' }, 405);
    // Resume only an existing authenticated seat. Opening an invite must not claim a seat.
    if (action === 'resume') {
      if (!this.game) return json({ error: 'Room not found or expired.' }, 404);
      const seat = hash ? this.game.players.findIndex(p => p.token === hash) : -1;
      if (seat < 0) return json({ error: 'Join this room first.' }, 401);
      return json({ id, seat });
    }
    try {
      const text = await req.text(); if (text.length > 2048) return json({ error: 'Request too large.' }, 413);
      const body = JSON.parse(text);
      if (action === 'create') {
        if (this.game) return json({ error: 'Room exists.' }, 409);
        this.game = newGame(body.format ?? 'expanded');
        if (body.visibility === 'public') this.game.publicRoomId = id;
      } else if (!this.game) return json({ error: 'Room not found or expired.' }, 404);
      let seat = this.game.players.findIndex(p => p.token === hash);
      if (seat < 0) {
        // Resolve profile identity from the authenticated site session, never from the join body.
        let user = null;
        if (this.arenaEnv.COMMUNITY) {
          const profile = await this.arenaEnv.COMMUNITY.getByName('dragonball-community-v1').fetch(new Request(u.origin + '/api/auth/session', {headers: {Cookie: req.headers.get('Cookie') || ''}}));
          if (!profile.ok) throw new Error('Unable to load your profile. Please try joining again.');
          user = (await profile.json()).user;
        }
        secret = token(); hash = await digest(secret);
        // Recheck after the profile lookup. The host can disconnect or another
        // guest can take the seat while that request is in flight.
        if (action === 'join' && this.game?.publicRoomId && !this.publicSeatAvailable())
          return json({error:'This public table is no longer available.'},409);
        seat = addPlayer(this.game, hash, user?.displayName || user?.username || body.name, user?.avatarUrl);
      }
      await this.save(); this.broadcast();
      if (seat === 1 && this.game.publicRoomId) await this.syncListing();
      return json({ id, seat, format:this.game.format }, 200, { 'Set-Cookie': `score_session=${secret}; Path=/api/room/${id}/; HttpOnly; SameSite=Strict; Max-Age=604800${secure}` });
    } catch (e) { return json({ error: e.message || 'Unable to join.' }, 400); }
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== 'string' || message.length > 48000) throw new Error('Message too large.');
      const info = ws.deserializeAttachment(), now = Date.now();
      if (now - info.window > 10000) { info.window = now; info.count = 0; }
      info.count++; ws.serializeAttachment(info);
      if (info.count > 35) throw new Error('Slow down for a moment.');
      if (message === 'listing') {
        if (info.seat === 0 && this.publicSeatAvailable() && (!info.listedAt || now - info.listedAt >= 20000)) {
          info.listedAt = now; ws.serializeAttachment(info);
          await this.syncListing();
        }
        return;
      }
      const next = structuredClone(this.game); act(next, info.seat, JSON.parse(message));
      const hostLoaded = info.seat === 0 && !this.game.players[0].loaded && next.players[0].loaded;
      this.game = next; await this.save(); this.broadcast();
      if (hostLoaded && this.publicSeatAvailable()) await this.syncListing();
    } catch (e) { ws.send(JSON.stringify({ type: 'error', error: e.message || 'Action failed.' })); }
  }
  broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      try { const seat = ws.deserializeAttachment().seat; ws.send(JSON.stringify({ type: 'state', seat, game: view(this.game, seat) })); } catch { /* closed connection */ }
    }
  }
  async webSocketClose(ws, code) {
    ws.close(code === 1005 || code === 1006 ? 1000 : code);
    if (ws.deserializeAttachment()?.seat === 0 && this.game?.players.length === 1) await this.syncListing(ws);
  }
  async webSocketError(ws) {
    ws.close(1011, 'Connection error');
    if (ws.deserializeAttachment()?.seat === 0 && this.game?.players.length === 1) await this.syncListing(ws);
  }
  async alarm() {
    const id = this.game?.publicRoomId;
    for (const ws of this.ctx.getWebSockets()) ws.close(4000, 'Room expired');
    this.game = null;
    await this.ctx.storage.deleteAll();
    await this.syncListing(null, id);
  }
}
