import { readSession, assertSameOrigin, isAdminUser } from './session.js';
import { API_SECURITY_HEADERS } from './security.js';
import { IssueError, textField } from './issues.js';

const reply = (data, status=200) => Response.json(data, {
  status, headers: {...API_SECURITY_HEADERS, 'Cache-Control':'no-store'}
});
const pageSize = 20;
const summary = 'id, created_at AS createdAt, reporter, comment, mode, format, turn_number AS turnNumber, phase';

export function arenaReportsSchema(db) {
  db.prepare(`CREATE TABLE IF NOT EXISTS arena_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL, reporter TEXT NOT NULL, comment TEXT NOT NULL,
    mode TEXT NOT NULL, format TEXT NOT NULL, turn_number INTEGER NOT NULL,
    phase TEXT NOT NULL, details TEXT NOT NULL
  )`).run();
}

async function readSubmission(request) {
  if (!assertSameOrigin(request)) throw new IssueError('Invalid request origin.',403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new IssueError('Send JSON.',415);
  const reader = request.body?.getReader();
  if (!reader) throw new IssueError('Missing report.');
  let size = 0;
  const chunks = [];
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 160 * 1024) {
      await reader.cancel();
      throw new IssueError('Report is too large.',413);
    }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new IssueError('Invalid report.'); }
}

function check(ok) {
  if (!ok) throw new IssueError('Invalid Arena report.');
}
function count(n) {
  check(Number.isSafeInteger(n) && n >= 0);
  return n;
}
function field(value, max, min=0) {
  return textField(value,'Report field',min,max).replace(/\b[a-f0-9]{32,}\b/gi,'[redacted]');
}

// Treat all game data as user submitted. Only persist public counters and battle events.
function saveReport(db, user, data) {
  check(data && ['practice','multiplayer'].includes(data.mode) && ['z','gt','expanded','legacy'].includes(data.format));
  check(['waiting','setup','playing','finished'].includes(data.status));
  check(Array.isArray(data.players) && [1,2].includes(data.players.length) && count(data.seat) < data.players.length);
  check(Array.isArray(data.log) && data.log.length <= 80);
  const players = data.players.map(p => ({
    name:field(p?.name,48,1), personality:field(p.personality,160),
    level:count(p.level), anger:count(p.anger), stages:count(p.stages),
    handCount:count(p.handCount), deckCount:count(p.deckCount)
  }));
  const log = data.log.map(e => ({
    text:field(e?.text,500,1), at:count(e.at)
  })).filter(e => !e.text.includes(' : ') && !e.text.startsWith(': '));
  const details = {
    matchId:field(data.matchId || '',64), version:count(data.version), status:data.status,
    seat:data.seat, players, log, lastError:field(data.lastError ?? '',500)
  };
  const reporter = user?.display_name || user?.username || 'Guest';
  const result = db.prepare(`INSERT INTO arena_reports
    (created_at,reporter,comment,mode,format,turn_number,phase,details) VALUES(?,?,?,?,?,?,?,?)`)
    .bind(Date.now(), reporter, field(data.comment ?? '',2000), data.mode, data.format,
      count(data.turnNumber), field(data.phase,64,1), JSON.stringify(details)).run();
  return reply({id:result.meta.last_row_id},201);
}

function readReports(db, params) {
  const id = Number(params.get('id') ?? params.get('before'));
  if (params.has('id') || params.has('before')) check(Number.isSafeInteger(id) && id > 0);
  if (params.has('id')) {
    const row = db.prepare('SELECT ' + summary + ', details FROM arena_reports WHERE id=?').bind(id).first();
    if (!row) throw new IssueError('Report not found.',404);
    const {details, ...report} = row;
    return reply({report:{...report, ...JSON.parse(details)}});
  }
  const rows = db.prepare('SELECT ' + summary + ' FROM arena_reports WHERE id < ? ORDER BY id DESC LIMIT ?')
    .bind(id || Number.MAX_SAFE_INTEGER, pageSize + 1).all().results;
  const reports = rows.slice(0,pageSize);
  return reply({reports, nextBefore:rows.length > pageSize ? reports.at(-1).id : null});
}

export async function arenaReportsRequest(request, env) {
  const {pathname,searchParams} = new URL(request.url);
  try {
    if (pathname === '/api/arena-reports' && request.method === 'POST') {
      const data = await readSubmission(request);
      return saveReport(env.DB, await readSession(request,env), data);
    }
    if (pathname === '/api/admin/arena-reports' && request.method === 'GET') {
      const user = await readSession(request,env);
      if (!isAdminUser(user)) throw new IssueError('Administrator access required.',user ? 403 : 401);
      return readReports(env.DB,searchParams);
    }
    return reply({error:'Method not allowed.'},405);
  } catch (error) {
    if (error instanceof IssueError) return reply({error:error.message},error.status);
    return reply({error:'Arena reports are temporarily unavailable. Please try again.'},503);
  }
}
