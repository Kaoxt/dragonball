// This directory is transient. Room credentials, decks and game state never
// leave the GameRoom, and only an internal RPC can publish a table.
const lifetime = 120_000;

export function arenaLobbySchema(db) {
  db.prepare(`CREATE TABLE IF NOT EXISTS arena_lobby (
    id TEXT PRIMARY KEY, host TEXT NOT NULL, format TEXT NOT NULL,
    opened_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
  )`).run();
  db.prepare('CREATE INDEX IF NOT EXISTS arena_lobby_expiry ON arena_lobby(expires_at)').run();
}

export function setArenaTable(db, id, table, now = Date.now()) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid Arena room ID.');
  if (!table) {
    db.prepare('DELETE FROM arena_lobby WHERE id=?').bind(id).run();
    return;
  }
  if (!['z','expanded','gt'].includes(table.format) || typeof table.host !== 'string' || !table.host.trim())
    throw new Error('Invalid Arena table.');
  // Prune on writes so abandoned entries never accumulate, even without a reader.
  db.prepare('DELETE FROM arena_lobby WHERE expires_at <= ?').bind(now).run();
  db.prepare(`INSERT INTO arena_lobby(id, host, format, opened_at, expires_at) VALUES(?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET host=excluded.host, format=excluded.format, expires_at=excluded.expires_at`)
    .bind(id, table.host.trim().slice(0,24), table.format, now, now + lifetime).run();
}

export function listArenaTables(db, now = Date.now()) {
  return db.prepare(`SELECT id, host, format FROM arena_lobby WHERE expires_at > ?
    ORDER BY opened_at DESC, id LIMIT 100`).bind(now).all().results;
}
