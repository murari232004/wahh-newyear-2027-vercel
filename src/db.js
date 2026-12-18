// Database adapter: PostgreSQL when DATABASE_URL is set (production),
// otherwise a local SQLite file (development / single-server hosting).
const path = require('path');
const fs = require('fs');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS banners (id TEXT PRIMARY KEY, image_id TEXT NOT NULL, title TEXT, sort_order INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sponsors (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'sponsor', image_id TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, name TEXT NOT NULL, mobile TEXT NOT NULL, participants INTEGER NOT NULL, message TEXT, status TEXT NOT NULL DEFAULT 'Pending', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
`;

// Columns added in v2 (smart booking). Added in place: existing rows are kept untouched.
const BOOKING_COLUMNS = [
  ['category', 'TEXT'], ['males', 'INTEGER'], ['females', 'INTEGER'], ['couples', 'INTEGER'],
  ['amount', 'INTEGER'], ['breakdown', 'TEXT'], ['ref', 'TEXT'],
];

async function createDb() {
  if (process.env.VERCEL && !process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required on Vercel. Connect a hosted PostgreSQL database before deploying.');
  }
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      keepAlive: true,
    });
    // Handle idle PostgreSQL connection drops without crashing the whole web process.
    pool.on('error', (err) => {
      console.error('PostgreSQL idle client error; the pool will replace the connection:', err.message);
    });
    const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => '$' + (++i)); };
    for (const stmt of SCHEMA.replace(/BLOB/g, 'BYTEA').split(';').map(s => s.trim()).filter(Boolean)) {
      await pool.query(stmt);
    }
    for (const [col, type] of BOOKING_COLUMNS) await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ${col} ${type}`);
    return {
      kind: 'postgres',
      all: async (sql, p = []) => (await pool.query(toPg(sql), p)).rows,
      get: async (sql, p = []) => (await pool.query(toPg(sql), p)).rows[0],
      run: async (sql, p = []) => { const r = await pool.query(toPg(sql), p); return { changes: r.rowCount }; },
    };
  }
  const { DatabaseSync } = require('node:sqlite');
  const file = process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'site.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  const have = new Set(db.prepare('PRAGMA table_info(bookings)').all().map(r => r.name));
  for (const [col, type] of BOOKING_COLUMNS) if (!have.has(col)) db.exec(`ALTER TABLE bookings ADD COLUMN ${col} ${type}`);
  const norm = (p) => p.map(v => (Buffer.isBuffer(v) ? new Uint8Array(v) : v === undefined ? null : v));
  return {
    kind: 'sqlite',
    all: async (sql, p = []) => db.prepare(sql).all(...norm(p)),
    get: async (sql, p = []) => db.prepare(sql).get(...norm(p)),
    run: async (sql, p = []) => { const r = db.prepare(sql).run(...norm(p)); return { changes: Number(r.changes) }; },
  };
}

module.exports = { createDb };
