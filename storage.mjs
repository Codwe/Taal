import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

const schema = `
CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,key TEXT NOT NULL,expires BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS visitors(token TEXT PRIMARY KEY,expires BIGINT NOT NULL,state TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS visitor_expiry ON visitors(expires);
CREATE TABLE IF NOT EXISTS arena(id INTEGER PRIMARY KEY,state TEXT NOT NULL);`

// Only execute in the server's serialized writer queue, including ticker and cleanup.
export async function openStorage(dir) {
  const url = process.env.DATABASE_URL
  const file = join(dir, 'taal.sqlite')
  if (!url) {
    if (process.env.TAAL_STORAGE !== 'sqlite') throw Error('Missing DATABASE_URL')
    mkdirSync(dir, { recursive: true })
    const local = new DatabaseSync(file)
    local.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;' + schema)
    console.error('Storage: local SQLite')
    return local
  }
  const u = new URL(url)
  if (!['postgresql:', 'postgres:'].includes(u.protocol) || !u.username || !u.hostname || u.port === '6543')
    throw Error('Use Session pooler')
  const ca = process.env.DATABASE_CA?.replaceAll('\\n', '\n')
  const pool = new pg.Pool({
    host: u.hostname,
    port: Number(u.port || 5432),
    database: decodeURIComponent(u.pathname.slice(1) || 'postgres'),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    ssl: u.hostname === '127.0.0.1' ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    connectionTimeoutMillis: 10000,
    max: 1,
    idleTimeoutMillis: 60000,
    onConnect: async (c) => {
      await c.query(
        'SET search_path TO taal_private,pg_catalog; SET statement_timeout=15000; SET idle_in_transaction_session_timeout=30000',
      )
    },
  })
  pool.on('error', (e) => console.error('Database connection lost', e.code))
  let tx
  const db = {
    async exec(sql) {
      if (sql === 'BEGIN IMMEDIATE') {
        tx = await pool.connect()
        try {
          await tx.query('BEGIN')
        } catch (e) {
          tx.release(true)
          tx = null
          throw e
        }
      } else if (sql === 'COMMIT' || sql === 'ROLLBACK') {
        if (!tx) return
        const c = tx
        tx = null
        try {
          await c.query(sql)
        } catch (e) {
          c.release(true)
          throw e
        }
        c.release()
      } else return (tx || pool).query(sql)
    },
    prepare(sql) {
      let i = 0
      const query = sql.replaceAll('?', () => '$' + ++i)
      const run = (...params) => (tx || pool).query(query, params)
      return { run, get: async (...args) => (await run(...args)).rows[0] }
    },
  }
  await db.exec('BEGIN IMMEDIATE')
  try {
    await db.exec(
      'SELECT pg_advisory_xact_lock(74032312); CREATE SCHEMA IF NOT EXISTS taal_private; SET LOCAL search_path TO taal_private,pg_catalog; REVOKE ALL ON SCHEMA taal_private FROM PUBLIC;' +
        schema +
        'ALTER TABLE arena ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 0; REVOKE ALL ON ALL TABLES IN SCHEMA taal_private FROM PUBLIC;',
    )
    const row = await db.prepare('SELECT id FROM arena WHERE id=1').get()
    if (!row) {
      const from = process.env.TAAL_IMPORT_SQLITE || (existsSync(file) ? file : null)
      if (from) await migrate(db, from)
      else await db.prepare('INSERT INTO arena(id,state) VALUES(1,?)').run('{"users":{},"rooms":{}}')
    } else if (process.env.TAAL_IMPORT_SQLITE)
      throw Object.assign(Error('Target already initialized'), { code: 'IMPORT_TARGET_NOT_EMPTY' })
    await db.exec('COMMIT')
  } catch (e) {
    await db.exec('ROLLBACK')
    throw e
  }
  console.error('Storage: PostgreSQL / taal_private')
  let revision
  db.readWorld = async () => {
    const row = await db.prepare('SELECT state,revision FROM arena WHERE id=1').get()
    const state = JSON.parse(row.state)
    revision = row.revision
    return state
  }
  db.saveWorld = async (state) => {
    const row = await db
      .prepare('UPDATE arena SET state=?,revision=revision+1 WHERE id=1 AND revision=? RETURNING revision')
      .get(state, revision)
    if (!row) throw Object.assign(Error('Concurrent server detected'), { code: 'STALE_WORLD' })
    revision = row.revision
  }
  return db
}

async function migrate(db, file) {
  const src = new DatabaseSync(file, { readOnly: true })
  try {
    src.exec('BEGIN')
    if (src.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw Error('Invalid snapshot')
    const accounts = src.prepare('SELECT key,username,salt,hash FROM accounts').all()
    const state = src.prepare('SELECT state FROM arena WHERE id=1').get()?.state || '{"users":{},"rooms":{}}'
    const users = Object.values(JSON.parse(state).users)
    const keys = new Set(users.map((u) => u.key))
    if (users.length !== accounts.length || accounts.some((a) => !keys.has(a.key)))
      throw Error('Incomplete snapshot')
    const now = Date.now()
    for (const a of accounts)
      await db
        .prepare('INSERT INTO accounts(key,username,salt,hash) VALUES(?,?,?,?)')
        .run(a.key, a.username, a.salt, a.hash)
    for (const s of src.prepare('SELECT * FROM sessions WHERE expires>?').all(now))
      await db.prepare('INSERT INTO sessions(token,key,expires) VALUES(?,?,?)').run(s.token, s.key, s.expires)
    if (src.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='visitors'").get())
      for (const v of src.prepare('SELECT * FROM visitors WHERE expires>?').all(now))
        await db
          .prepare('INSERT INTO visitors(token,expires,state) VALUES(?,?,?)')
          .run(v.token, v.expires, v.state)
    await db.prepare('INSERT INTO arena(id,state) VALUES(1,?)').run(state)
    console.error('SQLite snapshot staged, accounts:', accounts.length)
  } finally {
    src.close()
  }
}
