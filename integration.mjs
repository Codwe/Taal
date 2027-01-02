// Start a disposable server with its own database and test the same HTTP endpoints used by the browser.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
const target = process.env.TEST_DATABASE_URL || ''
if (target && !/^postgres:\/\/postgres@127\.0\.0\.1:\d+\/taal_test$/.test(target))
  throw Error('Disposable local database only')
const dir = mkdtempSync(join(tmpdir(), 'taal-test-'))
let child, url
async function start(database = target) {
  child = spawn(process.execPath, ['server.mjs'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...process.env,
      DATABASE_URL: database,
      TAAL_STORAGE: 'sqlite',
      TAAL_IMPORT_SQLITE: '',
      PORT: '0',
      HOST: '127.0.0.1',
      PUBLIC_ORIGIN: '',
      PAGES_ORIGIN: '',
      DATA_DIR: dir,
    },
  })
  const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(6000) })
  url = 'http://127.0.0.1:' + line.toString().match(/port (\d+)/)[1]
}
async function stop() {
  if (child?.exitCode === null && !child.killed) {
    child.kill()
    await once(child, 'exit')
  }
}
const client = () => {
  let cookie = ''
  return {
    get cookie() {
      return cookie
    },
    async go(op = 'sync', args = {}, expected = 200) {
      const res = await fetch(url + '/api', {
        method: 'POST',
        headers: { cookie, 'Content-Type': 'application/json', origin: url },
        body: JSON.stringify({ op, ...args }),
        signal: AbortSignal.timeout(5000),
      })
      const d = await res.json()
      if (Array.isArray(expected)) {
        assert(expected.includes(res.status), op + ' ' + res.status)
        return res.status
      }
      assert.equal(res.status, expected, op + ' ' + (d.error || ''))
      const value = res.headers.get('set-cookie')
      if (value) {
        assert.match(value, /HttpOnly/)
        cookie = value.split(';')[0]
      }
      return d
    },
  }
}
try {
  await start(process.env.TEST_MIGRATE === '1' ? '' : target)
  // Guest sessions cannot mutate accounts, reach the arena or appear on the board.
  const visitor = client()
  const welcome = await visitor.go('visit')
  assert(welcome.guest)
  assert.deepEqual(welcome.board, [])
  const g = (op, args = {}, status = 200) =>
    visitor.go(op, { guest: true, player: welcome.user.id, ...args }, status)
  for (const op of ['add', 'accept', 'invite', 'create', 'join', 'ready', 'start', 'profile', 'replay'])
    await g(op, { code: '123456' }, 403)
  await g('pick', { room: '123456', pick: 1 }, 403)
  await visitor.go('join', { code: '123456' }, 401)
  const themeGuest = { scene: 5, palette: 7, opacity: 80, carving: 0 }
  await g('appearance', themeGuest)
  for (const type of ['النحو', 'معاني الكلمات', 'مقصد الشاعر', 'بقاء', 'دقيقة', '']) {
    const training = await g('solo', { type })
    assert.equal(training.solo.q.options.length, 4)
  }
  let day = await g('solo', { type: 'daily' })
  for (let i = 0; i < 3; i++) day = await g('pick', { index: i, q: day.solo.q.id, pick: 0 })
  assert.equal(day.user.streak, 1)
  await g('solo', { type: 'daily' }, 400)
  const again = await visitor.go('visit')
  assert(welcome.verse?.a && again.verse?.meaning && welcome.verse.id !== again.verse.id)
  assert.deepEqual(again.appearance, themeGuest)
  assert.equal(again.log.length, 3)
  assert.equal(again.user.streak, 1)
  assert.equal((await client().go('visit')).daily.n, 0)
  console.log('Guest solo, themes, daily streak, isolated history and competition restrictions PASS')
  const a = client(),
    b = client(),
    c = client(),
    password = 'example-private-456'
  const A = { username: 'شاعر', password },
    B = { username: 'player_2', password }
  const home = await fetch(url + '/')
  assert.equal(home.status, 200)
  assert.match(await home.text(), /property="og:image" content="https:\/\/taal.skyhost.tech\/og-cover.jpg\?v=black-1"/)
  const cover = await fetch(url + '/og-cover.jpg')
  assert.equal(cover.status, 200)
  assert.equal(cover.headers.get('content-type'), 'image/jpeg')
  assert.equal(Buffer.from(await cover.arrayBuffer()).readUInt16BE(), 0xffd8)
  assert.equal((await fetch(url + '/data/taal.sqlite')).status, 404)
  assert.equal((await fetch(url + '/app/api/bank.js')).status, 404)
  await a.go('sync', {}, 401)
  await Promise.all([a.go('register', A), b.go('register', B)])
  await c.go('register', { ...B, username: 'Player_2' }, 409)
  await c.go('login', { ...B, password: 'wrongsecret' }, 401)
  assert.equal((await a.go()).board.length, 2)
  const uid = (await a.go()).user.id,
    bid = (await b.go()).user.id
  await a.go('add', { handle: B.username })
  assert.equal((await b.go()).requests[0].id, uid)
  await b.go('accept', { id: uid })
  const code = (await a.go('create')).room.code
  const controller = new AbortController()
  const stream = await fetch(url + '/events', {
    headers: { cookie: b.cookie },
    signal: controller.signal,
  })
  const reader = stream.body.getReader()
  await reader.read()
  await a.go('invite', { code, id: bid })
  const packet = await Promise.race([reader.read(), pause(2000).then(() => ({}))])
  assert.match(new TextDecoder().decode(packet.value), /data: sync/)
  controller.abort()
  assert.equal((await b.go()).invites[0].code, code)
  await b.go('dismiss', { code })
  assert.equal((await b.go()).invites.length, 0)
  await a.go('invite', { code, id: bid })
  await b.go('join', { code })
  await b.go('join', { code }, 400)
  await b.go('config', { code, mode: 'normal', limit: 12 }, 400)
  await visitor.go('chat', { guest: true, code, text: 'ignored' }, 403)
  await a.go('chat', { code, player: bid, text: 'ignored' }, 403)
  await a.go('chat', { code, player: uid, text: 'x'.repeat(181) }, 400)
  const chatCtl = new AbortController()
  const chat = await fetch(url + '/events?live=1', { headers: { cookie: b.cookie }, signal: chatCtl.signal })
  const streamReader = chat.body.getReader()
  await streamReader.read()
  const reply = await a.go('chat', { player: uid, code, text: '  أهلاً  ', name: 'admin' })
  assert.equal(reply.item.name, A.username)
  assert.equal(reply.item.text, 'أهلاً')
  const chunk = await Promise.race([streamReader.read(), pause(2000).then(() => ({}))])
  assert.match(new TextDecoder().decode(chunk.value), /event: chat/)
  chatCtl.abort()
  assert.deepEqual((await b.go('chatHistory', { player: bid, code })).items, [reply.item])
  await a.go('config', { code, mode: 'cup', topic: 'word', seconds: 37, penalty: true })
  assert.equal((await b.go()).room.penalty, false)
  await a.go('start', { code }, 400)
  await Promise.all([a, b].map((p) => p.go('ready', { code, ready: true })))
  const r = (await a.go('start', { code })).room
  assert.equal(r.end - r.start, 37000)
  assert.equal(r.q.type, 'معاني الكلمات')
  assert(r.q.waiting)
  assert(!r.q.text)
  const pick = { room: code, index: r.index, questionKey: r.questionKey, pick: 0 }
  await a.go('pick', pick, 400)
  await pause(1280)
  const q = (await a.go()).room.q
  assert.equal(q.options.length, 4)
  assert.equal(q.correct, undefined)
  // An authenticated room stream carries the state itself, without requiring sync.
  const liveController = new AbortController()
  const liveResponse = await fetch(url + '/events?live=1', {
    headers: { cookie: b.cookie },
    signal: liveController.signal,
  })
  const liveReader = liveResponse.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const waitRoom = async (predicate) => {
    for (;;) {
      const idx = buffer.indexOf('\n\n')
      if (idx >= 0) {
        const packet = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        if (!packet.startsWith('event: room\n')) continue
        const update = JSON.parse(packet.slice(packet.indexOf('data: ') + 6))
        if (predicate(update)) return update
      } else {
        const part = await Promise.race([
          liveReader.read(),
          pause(2500).then(() => {
            throw Error('live room frame timeout')
          }),
        ])
        assert(!part.done)
        buffer += decoder.decode(part.value, { stream: true })
      }
    }
  }
  try {
    assert.equal((await fetch(url + '/events?live=1')).status, 401)
    await visitor.go('roomSync', { guest: true }, 403)
    const before = await b.go('roomSync', { player: bid })
    const t = performance.now()
    const received = waitRoom((frame) => frame.room.seats.find((p) => p.id === uid)?.answered)
    await a.go('pick', pick)
    const frame = await received
    assert.equal(frame.room.seats.find((p) => p.id === uid).pick, undefined)
    assert.equal(frame.room.seats.find((p) => p.id === uid).ms, undefined)
    assert.equal(frame.room.q.correct, undefined)
    assert.equal(frame.room.deck, undefined)
    assert.equal(frame.user.id, bid)
    assert(!('board' in frame) && !('log' in frame))
    assert(frame.wire.revision > before.wire.revision)
    console.log('Direct private room frame, local answer-to-event:', Math.round(performance.now() - t), 'ms')
    await a.go('pick', pick, 400)
    const sync = await b.go('roomSync', { player: bid })
    assert.equal(sync.room.seats.find((p) => p.id === uid).pick, undefined)
    assert.equal(sync.room.seats.find((p) => p.id === uid).answered, true)
    assert(sync.wire.revision > frame.wire.revision)
    await b.go('pick', pick)
    const reveal = await waitRoom((f) => f.room.state === 'reveal')
    assert(reveal.wire.revision > frame.wire.revision)
    assert(Number.isInteger(reveal.room.q.correct))
    assert.equal((await a.go()).room.state, 'reveal')
  } finally {
    liveController.abort()
  }
  const theme = { scene: 2, palette: 4, opacity: 80, carving: 8 }
  await a.go('appearance', theme)
  await stop()
  if (!target || process.env.TEST_MIGRATE === '1') {
    const db = new DatabaseSync(join(dir, 'taal.sqlite'), { readOnly: true })
    const rows = db.prepare('SELECT * FROM accounts').all()
    assert.notEqual(rows[0].salt, rows[1].salt)
    assert.notEqual(rows[0].hash, rows[1].hash)
    assert(!JSON.stringify(rows).includes(password))
    db.close()
  }
  await start()
  assert.deepEqual((await a.go()).appearance, theme)
  assert.equal((await b.go()).room.code, code)
  await a.go('leave', { code })
  await a.go('chatHistory', { code, player: uid }, 403)
  await b.go('leave', { code })
  await b.go('profile', { name: 'لاعب', handle: 'changed' })
  await b.go('logout')
  await b.go('sync', {}, 401)
  await b.go('login', B, 401)
  await b.go('login', { ...B, username: 'changed' })
  assert.equal((await b.go()).user.id, bid)
  await stop()
  await start()
  assert.equal((await b.go()).user.id, bid)
  assert.equal((await b.go()).user.handle, 'changed')
  assert.equal((await visitor.go('visit')).user.streak, 1)
  const group = [a, b, ...Array.from({ length: 7 }, () => client())]
  for (const [i, p] of group.slice(2).entries()) await p.go('register', { username: 'extra' + i, password })
  const room = (await a.go('create')).room
  await Promise.all(group.slice(1, 8).map((p) => p.go('join', { code: room.code })))
  await group[8].go('join', { code: room.code }, 400)
  await Promise.all(group.slice(0, 8).map((p) => p.go('ready', { code: room.code, ready: true })))
  assert.equal((await a.go()).room.seats.filter((p) => p.ready).length, 8)
  await a.go('config', { code: room.code, mode: 'speed', limit: 3 })
  await Promise.all(group.slice(0, 8).map((p) => p.go('ready', { code: room.code, ready: true })))
  const race = (await a.go('start', { code: room.code })).room
  await pause(1280)
  const results = await Promise.all(
    group.slice(0, 8).map((p, i) =>
      p.go(
        'pick',
        {
          room: room.code,
          questionKey: race.questionKey,
          index: race.index,
          pick: i % 4,
        },
        [200, 409],
      ),
    ),
  )
  assert.equal(results.filter((x) => x === 200).length, 1)
  assert.equal(results.filter((x) => x === 409).length, 7)
  const revealRace = (await b.go()).room
  assert.equal(revealRace.state, 'reveal')
  const firstAnswer = revealRace.seats.find((p) => p.answered)
  assert.equal(firstAnswer.score, firstAnswer.pick === revealRace.q.correct ? 1 : -2)
  assert(revealRace.seats.filter((p) => !p.answered).every((p) => p.score === 0))
  await pause(1050)
  assert.equal((await b.go()).room.state, 'reveal')
  await pause(Math.max(0, revealRace.next - Date.now() + 150))
  const next = (await b.go()).room
  assert.equal(next.index, 2)
  assert.equal(next.state, 'play')
  assert(!next.q.waiting)
  assert(!next.seats.some((p) => p.answered))
  console.log('8 simultaneous picks: one accepted, seven rejected, next question open PASS')
  await a.go('leave', { code: room.code })
  assert.notEqual((await b.go()).room.host, uid)
  console.log(
    'HTTP registration/login, invite stream, private picks, restart, 8-seat concurrency and host handoff PASS',
  )
} finally {
  await stop()
  rmSync(dir, { recursive: true, force: true })
}
