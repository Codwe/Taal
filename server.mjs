import http from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { run, tick, validHandle, GameError, roomView, publicPlayer } from './app/api/engine.js'
import { gzipSync } from 'node:zlib'

process.umask(0o077)
const dir = resolve(process.env.DATA_DIR || join(import.meta.dirname, 'data'))
mkdirSync(dir, { recursive: true })
const db = new DatabaseSync(join(dir, 'taal.sqlite'))
db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,key TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS arena(id INTEGER PRIMARY KEY,state TEXT NOT NULL);`)
const read = () =>
  JSON.parse(db.prepare('SELECT state FROM arena WHERE id=1').get()?.state || '{"users":{},"rooms":{}}')
let world = read()
const save = db.prepare('INSERT OR REPLACE INTO arena VALUES (1,?)')
const lookup = db.prepare('SELECT * FROM accounts WHERE username=?')
const session = db.prepare('SELECT key,expires FROM sessions WHERE token=? AND expires>?')
const drop = db.prepare('DELETE FROM sessions WHERE token=?')
const sha = (s) => createHash('sha256').update(s).digest('hex')
const kdf = promisify(scrypt)
const derive = (password, salt) =>
  kdf(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
const origin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null
const secure = origin?.startsWith('https://')
const cookie = secure ? '__Host-taal' : 'taal'
const age = 14 * 86400,
  streams = new Map(),
  limits = new Map()
const userFor = (key) => Object.values(world.users).find((x) => x.key === key)
function denied(message, status = 400) {
  const e = new GameError(message)
  e.status = status
  throw e
}
function limit(key, n, duration) {
  const now = Date.now()
  let item = limits.get(key)
  if (!item || item.end <= now) {
    item = { n: 0, end: now + duration }
    limits.set(key, item)
  }
  if (++item.n > n) denied('محاولات كثيرة، انتظر قليلًا ثم أعد المحاولة', 429)
}
function send(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}
function identify(req) {
  const token = sha(
    (req.headers.cookie || '')
      .split(/; */)
      .find((v) => v.startsWith(cookie + '='))
      ?.slice(cookie.length + 1) || '',
  )
  return { ...session.get(token, Date.now()), token }
}
function issue(res, token = '') {
  res.setHeader(
    'Set-Cookie',
    cookie +
      '=' +
      token +
      '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
      (token ? age : 0) +
      (secure ? '; Secure' : ''),
  )
}
// An unranked session has its own tiny arena. It cannot reach the shared rooms or rankings.
db.exec(
  'CREATE TABLE IF NOT EXISTS visitors (token TEXT PRIMARY KEY, expires INTEGER NOT NULL, state TEXT NOT NULL); CREATE INDEX IF NOT EXISTS visitor_expiry ON visitors(expires)',
)
const readVisitor = db.prepare('SELECT state FROM visitors WHERE token=? AND expires>?')
const writeVisitor = db.prepare('INSERT OR REPLACE INTO visitors VALUES(?,?,?)')
const pruneVisitors = db.prepare('DELETE FROM visitors WHERE expires<=?')
pruneVisitors.run(Date.now())
setInterval(() => pruneVisitors.run(Date.now()), 3600000).unref()
const visitorCookie = cookie + '-practice'
function visitor(req, res, b) {
  const ip = (process.env.TRUST_PROXY === '1' && req.headers['x-real-ip']) || req.socket.remoteAddress
  if (
    !['visit', 'sync', 'pick', 'solo', 'appearance'].includes(b.op) ||
    b.room ||
    b.code ||
    b.questionKey
  )
    denied('سجّل الدخول للعب مع الأصدقاء', 403)
  if (
    b.op === 'solo' &&
    !['', 'daily', 'بقاء', 'دقيقة', 'النحو', 'معاني الكلمات', 'مقصد الشاعر', 'errors'].includes(b.type)
  )
    denied('نوع التدريب غير متاح')
  const previous = (req.headers.cookie || '')
    .split(/; */)
    .find((k) => k.startsWith(visitorCookie + '='))
    ?.slice(visitorCookie.length + 1)
  const now = Date.now(),
    saved = previous && readVisitor.get(sha(previous), now)
  if (!saved && b.op !== 'visit') denied('انتهت جلسة الضيف', 401)
  if (!saved) limit('visits:' + ip, 100, 60000)
  const token = saved ? previous : randomBytes(32).toString('hex')
  const id = sha(token)
  limit('guest:' + id, 100, 10000)
  const solo = saved ? JSON.parse(saved.state) : { users: {}, rooms: {} }
  const { dirty, data } = run(solo, 'practice', b, now)
  if (b.player && data.user.id !== b.player) denied('تغيّرت الجلسة', 401)
  if (dirty || b.op === 'visit') {
    const lifetime = 30 * 86400
    writeVisitor.run(id, now + lifetime * 1000, JSON.stringify(solo))
    if (b.op === 'visit')
      res.setHeader(
        'Set-Cookie',
        visitorCookie +
          '=' +
          token +
          '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
          lifetime +
          (secure ? '; Secure' : ''),
      )
  }
  data.user.name = 'ضيف'
  data.user.points = 0
  data.user.handle = 'guest'
  data.board = []
  return send(res, { ...data, guest: true })
}

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = fn()
    db.exec('COMMIT')
    return value
  } catch (err) {
    db.exec('ROLLBACK')
    world = read()
    throw err
  }
}
let deriving = 0
async function auth(b, res, ip, old) {
  limit('auth:' + ip, 40, 60000)
  if (b.op === 'register') limit('signup:' + ip, 20, 3600000)
  const name = typeof b.username === 'string' ? b.username.trim().toLowerCase() : ''
  if (
    !validHandle(name) ||
    typeof b.password !== 'string' ||
    b.password.length < 8 ||
    b.password.length > 128
  )
    denied('اسم المستخدم من 3 إلى 18 حرفًا عربيًا أو إنجليزيًا أو رقمًا أو _ وكلمة المرور من 8 إلى 128 حرفًا')
  if (deriving >= 4) denied('السيرفر مشغول، جرّب بعد لحظات', 503)
  const account = lookup.get(name),
    salt = account?.salt || randomBytes(16).toString('hex')
  let derived
  deriving++
  try {
    derived = await derive(b.password, salt)
  } finally {
    deriving--
  }
  const token = randomBytes(32).toString('hex')
  transaction(() => {
    let key
    if (b.op === 'register') {
      if (lookup.get(name)) denied('اسم المستخدم محجوز', 409)
      key = randomUUID()
      db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(key, name, salt, derived.toString('hex'))
      run(world, key, {})
      const u = userFor(key)
      u.name = name
      u.handle = name
      if (b.theme && typeof b.theme === 'object') {
        const { scene, palette, opacity, carving } = b.theme
        run(world, key, { op: 'appearance', scene, palette, opacity, carving })
      }
      save.run(JSON.stringify(world))
    } else {
      if (
        !account ||
        !timingSafeEqual(Buffer.from(account.hash, 'hex'), derived) ||
        lookup.get(name)?.key !== account.key
      )
        denied('اسم المستخدم أو كلمة المرور غير صحيحة', 401)
      key = account.key
    }
    if (old.key) drop.run(old.token)
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), key, Date.now() + age * 1000)
  })
  if (old.key) closeStreams(old.token)
  issue(res, token)
  send(res, { ok: true })
}
function closeStreams(token) {
  for (const list of streams.values()) for (const c of list) if (c.token === token) c.res.end()
}
// Full API responses and live room updates share an ordering within this server process.
const epoch = randomUUID()
let revision = 0
function wire() {
  return { epoch, revision: ++revision }
}
function roomFrame(u, version = wire(), now = Date.now()) {
  return {
    wire: version,
    now,
    user: publicPlayer(u, now),
    room: roomView(world.rooms[u.room], world.users, u.id, now) || null,
  }
}
function events(res, who, live = false) {
  const list = streams.get(who.key) || new Set()
  if (list.size >= 10) denied('عدد النوافذ المفتوحة كبير', 429)
  streams.set(who.key, list)
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  })
  res.socket?.setNoDelay(true)
  res.flushHeaders()
  res.write('retry: 1000\n\n')
  const client = { ...who, res, live, playerId: userFor(who.key)?.id }
  list.add(client)
  res.on('close', () => {
    list.delete(client)
    if (!list.size) streams.delete(who.key)
  })
}
function notify(ids, direct = false) {
  const version = wire()
  for (const id of new Set(ids)) {
    const u = world.users[id]
    const list = streams.get(u?.key)
    if (!list) continue
    let frame
    for (const c of list) {
      if (c.res.writableEnded || c.res.destroyed) continue
      if (c.expires <= Date.now() || c.res.writableLength > 65536) {
        c.res.destroy()
        continue
      }
      if ((direct === true || direct?.has?.(id)) && c.live && u.room && world.rooms[u.room]) {
        frame ||= 'event: room\ndata: ' + JSON.stringify(roomFrame(u, version)) + '\n\n'
        c.res.write(frame)
      } else c.res.write('data: sync\n\n')
    }
  }
}
function players(r) {
  return (r?.seats || []).filter((p) => !p.bot && !p.departed).map((p) => p.id)
}
const ops = new Set(
  'visit sync add accept decline create leave invite dismiss join ready bot remove config start solo pick appearance profile replay'.split(
    ' ',
  ),
)
function game(who, b) {
  const op = b.op
  if (!ops.has(op)) denied('طلب غير معروف')
  if (
    (['add', 'profile'].includes(op) && typeof b.handle !== 'string') ||
    (op === 'profile' && typeof b.name !== 'string') ||
    (['accept', 'decline', 'invite', 'remove'].includes(op) && typeof b.id !== 'string') ||
    (op === 'solo' && typeof b.type !== 'string')
  )
    denied('بيانات ناقصة')
  if (['join', 'dismiss'].includes(op) && !(typeof b.code === 'string' && /^\d{6}$/.test(b.code)))
    denied('اكتب الكود المكون من 6 أرقام')
  limit('ops:' + who.key, 150, 10000)
  if (['join', 'invite', 'add'].includes(op)) limit(op + who.key, 30, 60000)
  const u = userFor(who.key)
  if (!u) denied('سجّل الدخول من جديد', 401)
  if (b.player && u.id !== b.player) denied('تغيّر الحساب، حدّث الصفحة', 401)
  const prior = world.rooms[u.room],
    before = players(prior),
    stamp = prior && JSON.stringify(prior)
  const changed = op !== 'sync' && op !== 'visit'
  if (
    ['invite', 'leave', 'ready', 'bot', 'remove', 'config', 'start', 'replay'].includes(op) &&
    (!prior || b.code !== prior.code)
  )
    denied('تغيّرت الغرفة، حدّث الصفحة')
  if (op === 'start' && prior.seats.some((p) => !p.bot && Date.now() - world.users[p.id].last > 35000))
    denied('انتظر عودة اللاعبين غير المتصلين')
  const execute = () => {
    const result = run(world, who.key, b)
    const after = world.rooms[u.room],
      roomChanged = stamp !== (after && JSON.stringify(after))
    if (op === 'profile') db.prepare('UPDATE accounts SET username=? WHERE key=?').run(u.handle, who.key)
    if (changed || roomChanged || result.dirty) save.run(JSON.stringify(world))
    return { data: result.data, roomChanged, after }
  }
  let value
  try {
    value = changed ? transaction(execute) : execute()
  } catch (err) {
    if (!changed) world = read()
    throw err
  }
  if (value.roomChanged || changed) {
    const ids = [u.id, ...before, ...players(value.after)]
    if (['invite', 'accept', 'decline', 'remove'].includes(op)) ids.push(b.id)
    if (op === 'add')
      ids.push(
        Object.values(world.users).find(
          (p) => p.handle === b.handle.trim().toLowerCase().replace(/^@/, ''),
        )?.id,
      )
    if (['join', 'create', 'leave', 'start', 'profile', 'replay'].includes(op)) ids.push(...u.friends)
    if (value.roomChanged) {
      for (const person of Object.values(world.users)) {
        if (person.invites.some((c) => c.code === prior?.code || c.code === value.after?.code))
          ids.push(person.id)
      }
    }
    const roomOnly =
      value.roomChanged &&
      ((op === 'pick' && b.room) ||
        ['ready', 'start', 'config', 'bot', 'remove', 'leave', 'replay', 'join'].includes(op))
    notify(ids, roomOnly ? new Set(players(value.after)) : false)
  }
  return { ...value.data, wire: wire() }
}
// One authoritative clock per room. No browser drives the match.
const opened = new Map()
setInterval(() => {
  const now = Date.now(),
    updates = new Set()
  let dirty = false
  try {
    for (const r of Object.values(world.rooms)) {
      const ids = players(r)
      if (['lobby', 'done'].includes(r.state)) {
        for (const id of ids) {
          const u = world.users[id]
          if (now - u.last > 90000) {
            const last = u.last
            run(world, u.key, { op: 'leave' }, now)
            u.last = last
            dirty = true
            ids.forEach((i) => updates.add(i))
          }
        }
        opened.delete(r.code)
        continue
      }
      if (r.state === 'play' && now >= r.start && opened.get(r.code) !== r.questionKey) {
        opened.set(r.code, r.questionKey)
        ids.forEach((i) => updates.add(i))
      }
      if (tick(r, world.users, now)) {
        dirty = true
        ids.forEach((i) => updates.add(i))
      }
    }
    if (dirty) save.run(JSON.stringify(world))
    if (updates.size) notify(updates, true)
  } catch (e) {
    console.error('clock:', e.message)
    world = read()
  }
}, 100).unref()
setInterval(() => {
  for (const list of streams.values()) {
    const client = list.values().next().value
    const r = world.rooms[world.users[client?.playerId]?.room]
    if (!r || r.state === 'done') continue
    for (const c of list) {
      if (!c.live || c.res.writableEnded || c.res.destroyed) continue
      if (c.res.writableLength > 65536) c.res.destroy()
      else c.res.write('event: pulse\ndata: alive\n\n')
    }
  }
}, 1000).unref()
setInterval(() => {
  const now = Date.now()
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
  for (const [k, v] of limits) if (v.end <= now) limits.delete(k)
  for (const list of streams.values())
    for (const c of list)
      if (c.expires <= now) c.res.end()
      else c.res.write(': ping\n\n')
}, 15000).unref()

const files = new Map()
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
}
const dist = join(import.meta.dirname, 'dist')
for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || !mime[extname(file.name)]) continue
  const path = join(file.parentPath, file.name),
    body = readFileSync(path)
  files.set(path.slice(dist.length).replaceAll('\\', '/'), {
    body,
    type: mime[extname(path)],
    gzip: /\.(js|css|html|svg)$/.test(path) ? gzipSync(body) : null,
  })
}
async function body(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4096) denied('الطلب كبير', 413)
    chunks.push(chunk)
  }
  try {
    const b = JSON.parse(Buffer.concat(chunks))
    if (b && typeof b.op === 'string') return b
  } catch {}
  denied('طلب غير صالح')
}
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  )
  try {
    const path = req.url.split('?')[0]
    if (path === '/healthz') return send(res, { ok: true })
    if (path === '/api' || path === '/events') {
      if (
        req.headers['sec-fetch-site'] === 'cross-site' ||
        (req.headers.origin && req.headers.origin !== (origin || 'http://' + req.headers.host))
      )
        denied('مصدر الطلب غير صحيح', 403)
      const who = identify(req)
      if (path === '/events' && req.method === 'GET') {
        if (!who.key) denied('سجّل الدخول', 401)
        return events(res, who, new URL(req.url, 'http://local').searchParams.get('live') === '1')
      }
      if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json')
        denied('طلب غير صالح', 415)
      const b = await body(req)
      if (['login', 'register'].includes(b.op))
        return await auth(
          b,
          res,
          (process.env.TRUST_PROXY === '1' && req.headers['x-real-ip']) || req.socket.remoteAddress,
          who,
        )
      if (!who.key && (b.op === 'visit' || b.guest === true)) return visitor(req, res, b)
      if (!who.key || b.guest === true) denied('سجّل الدخول', 401)
      if (b.op === 'logout') {
        drop.run(who.token)
        closeStreams(who.token)
        issue(res)
        return send(res, { ok: true })
      }
      if (!session.get(who.token, Date.now())) denied('سجّل الدخول', 401)
      if (b.op === 'roomSync') {
        limit('room-sync:' + who.key, 100, 10000)
        const u = userFor(who.key)
        if (!u || (b.player && u.id !== b.player)) denied('سجّل الدخول من جديد', 401)
        return send(res, roomFrame(u))
      }
      return send(res, game(who, b))
    }
    const f = files.get(path === '/' ? '/index.html' : path)
    if (!f || !['GET', 'HEAD'].includes(req.method)) return send(res, { error: 'غير موجود' }, 404)
    res.setHeader('Content-Type', f.type)
    res.setHeader(
      'Cache-Control',
      path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    )
    res.setHeader('Vary', 'Accept-Encoding')
    if (f.gzip && req.headers['accept-encoding']?.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip')
      res.end(f.gzip)
    } else res.end(f.body)
  } catch (e) {
    if (!(e instanceof GameError)) console.error(e.message)
    if (!res.headersSent)
      send(
        res,
        { error: e instanceof GameError ? e.message : 'حدث خطأ في الخادم' },
        e.status || (e instanceof GameError ? 400 : 500),
      )
    else res.end()
  }
})
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
  console.log('Taal ready on port ' + server.address().port),
)
