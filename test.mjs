import hard from './app/api/daily.js'
import { run, daily, allQuestions } from './app/api/engine.js'
import { questions } from './app/api/bank.js'
import assert from 'node:assert/strict'
for (const q of allQuestions) {
  assert.equal(q[5].length, 4)
  assert.equal(new Set(q[5]).size, 4)
  assert(q[5][q[6]])
}
for (let mode of ['cup', 'speed', 'normal']) {
  let db = { users: {}, rooms: {} },
    now = Date.now(),
    users = ['a', 'b', 'c', 'd']
  let go = (k, op, args = {}) => run(db, k, { op, ...args }, now).data
  let a = go('a', 'create'),
    code = a.room.code,
    b = go('b')
  go('a', 'add', { handle: b.user.handle })
  go('b', 'accept', { id: a.user.id })
  go('a', 'invite', { id: b.user.id })
  assert.equal(go('b').invites[0].code, code)
  for (let p of users.slice(1)) go(p, 'join', { code })
  go('a', 'config', { mode, limit: 12 })
  for (let p of users) go(p, 'ready')
  go('a', 'start')
  let r = db.rooms[code],
    turns = 0
  while (r.state === 'play' && turns++ < 30) {
    now = r.start + 1000
    let x = r.q.opts.indexOf(allQuestions[r.q.i][6])
    for (let [i, p] of users.entries()) {
      let id = go(p).user.id
      if (r.state === 'play' && r.eligible.includes(id)) {
        now += 20
        go(p, 'pick', {
          room: code,
          questionKey: r.questionKey,
          index: r.index,
          pick:
            mode === 'cup' && (turns === 2 || (turns === 3 && i === 3) || (turns === 5 && i === 2))
              ? (x + 1) % 4
              : x,
        })
      }
    }
    assert.equal(r.state, 'reveal')
    if (mode === 'cup' && turns === 2) assert.equal(r.seats.filter((p) => p.out).length, 0)
    now = r.next
    go('a')
  }
  assert.equal(r.state, 'done')
  assert(r.winners.includes(a.user.id))
  console.log(mode, turns, r.winners)
  for (let p of users) go(p, 'leave')
  for (let [n, v] of [
    [0, 1],
    [1, 2],
    [3, 1],
  ]) {
    now = Date.parse('2026-03-01T10:00:00Z') + n * 86400000
    let d = go('a', 'solo', { type: 'daily' })
    for (let i = 0; i < 3; i++) d = go('a', 'pick', { q: d.solo.q.id, index: i, pick: 0 })
    assert.equal(d.user.streak, v)
    assert.equal(go('b').friends[0].streak, v)
  }
  console.log('daily ok')
}
let db = { users: {}, rooms: {} },
  now = Date.now(),
  go = (op, args = {}) => run(db, 'first', { op, ...args }, now).data
for (let type of ['بقاء', 'دقيقة', 'النحو', 'معاني الكلمات', 'مقصد الشاعر', '']) {
  let d = go('solo', { type })
  assert(d.solo.q)
  let o = Object.values(db.users)[0].solo.deck[0]
  let x = o.opts.indexOf(questions[o.i][6])
  d = go('pick', { index: 0, pick: (x + 1) % 4, q: o.i })
  if (type === 'بقاء') assert(!d.solo.q)
  if (type === 'دقيقة') {
    now += 62000
    assert(!go().solo.q)
  }
}
go('create')
go('bot')
go('ready')
go('start')
now += 23000
assert.equal(go().room.state, 'reveal')
console.log('practice, timer, bot PASS')

for (let n = 20000; n < 20730; n++) {
  let set = daily(n).map((i) => hard[i - questions.length])
  assert.equal(new Set(set.map((x) => x[2])).size, 3)
  assert.equal(new Set(set.map((x) => x[1])).size, 3)
}
let play = (op, args = {}) => run(db, 'other', { op, ...args }, now).data
let t = play('solo', { type: 'daily' })
for (let n = 0; n < 3; n++) {
  let o = Object.values(db.users).find((p) => p.key === 'other').solo.deck[0]
  t = play('pick', { index: 0, q: t.solo.q.id, pick: o.opts.indexOf(0) })
  assert.equal(t.daily.score, n + 1)
  assert.equal(t.user.streak, Number(n === 2))
  if (n < 2) t = play('solo', { type: 'daily' })
}
assert.throws(() => play('solo', { type: 'daily' }))
assert(!t.solo.q)
console.log('daily resume, 730 dates, one reward PASS')
let themesDb = { users: {}, rooms: {} }
for (let scene = 0; scene < 6; scene++)
  for (let palette = 0; palette < 10; palette++) {
    const a = { scene, palette, opacity: scene * 20, carving: palette * 10 }
    assert(run(themesDb, 'demo', { op: 'appearance', ...a }).dirty)
    themesDb = JSON.parse(JSON.stringify(themesDb))
    assert.deepEqual(run(themesDb, 'demo', {}).data.appearance, a)
    assert(!run(themesDb, 'other', {}).data.appearance)
  }
for (let invalid of [{ scene: 6 }, { palette: 10 }, { opacity: -1 }, { carving: 101 }, { scene: 1.2 }])
  assert.throws(
    () =>
      run(themesDb, 'demo', {
        op: 'appearance',
        scene: 0,
        palette: 1,
        opacity: 65,
        carving: 10,
        ...invalid,
      }),
    /اختيار غير صالح/,
  )
console.log('60 theme pairs, validation, persistence and account isolation PASS')
// The final score screen must retain the winner even after they leave.
{
  const w = { users: {}, rooms: {} }
  let clock = Date.now()
  const act = (key, op = 'sync', args = {}) => run(w, key, { op, ...args }, clock).data
  const a = act('a', 'create'),
    code = a.room.code
  act('b', 'join', { code })
  act('a', 'ready')
  act('b', 'ready')
  act('a', 'start')
  const match = w.rooms[code]
  clock = match.start + 100
  const pick = match.q.opts.indexOf(allQuestions[match.q.i][6])
  const answer = { room: code, index: 1, questionKey: match.questionKey, pick }
  act('a', 'pick', answer)
  clock += 10
  act('b', 'pick', answer)
  const points = act('a').user.points
  assert.equal(points, 1025)
  act('a', 'leave')
  clock = match.next
  const result = act('b').room
  assert.equal(result.state, 'done')
  assert.equal(result.seats.find((s) => s.id === result.winners[0]).name, a.user.name)
  assert.equal(act('a').user.points, points)
  const again = act('b', 'replay').room
  assert.equal(again.state, 'lobby')
  assert.equal(again.seats.length, 1)
  assert.equal(again.seats[0].ready, false)
  console.log('Winner retention, one points award, host transfer and rematch PASS')
}

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import selections from './app/api/verses.json' with { type: 'json' }
{
  const raw = JSON.parse(gunzipSync(readFileSync('app/api/poems.json.gz')))
  const index = new Map(raw.map((r) => [Number(r.poem_id), r]))
  const normalized = (t) =>
    t
      .replace(/[^ء-غف-ي]/g, '')
      .replace(/[إأآ]/g, 'ا')
      .replace(/ؤ/g, 'و')
      .replace(/[ئى]/g, 'ي')
  assert.equal(index.size, 1000)
  assert.equal(new Set(selections.map((v) => v.id)).size, 1000)
  for (const v of selections) {
    const r = index.get(v.id)
    assert(r && r.source_url === 'https://www.aldiwan.net/poem' + v.id + '.html')
    assert(r.full_text.split('\n').some((line) => normalized(line) === normalized(v.a + v.b)))
    assert(v.meaning.length > 40)
  }
  const db = { users: {}, rooms: {} }
  const today = Date.now()
  const go = (key, op = 'visit', now = today) => run(db, key, { op }, now).data
  const draws = new Set()
  for (let n = 0; n < 40; n++) {
    const k = 'reader' + n
    const first = go(k)
    const profile = db.users[first.user.id]
    const original = profile.dayPack.ids.slice()
    draws.add(original.join('-'))
    assert(!first.dayPack && !first.daily.ids && !first.preview)
    assert.notEqual(first.verse.id, go(k).verse.id)
    assert(!go(k, 'sync').verse)
    assert.deepEqual(original, profile.dayPack.ids)
    let before = []
    for (let d = 0; d < 30; d++) {
      go(k, 'sync', today + d * 86400000)
      const pack = profile.dayPack.ids.map((i) => hard[i - questions.length])
      assert.equal(new Set(pack.map((q) => q[1])).size, 3)
      assert.equal(new Set(pack.map((q) => q[2])).size, 3)
      for (const q of pack) assert(!before.includes(q[2]))
      before = pack.map((q) => q[2])
    }
  }
  assert(draws.size > 1)
  const verses = Array.from({ length: 51 }, () => go('reader').verse.id)
  assert.equal(new Set(verses).size, 51)
  console.log(
    '1,000 distinct source poems verified, 50-visit exclusion window, 40 independent profiles x 30 days PASS',
  )
}

// Production deck and clock with simulated time. Keep this test independent of browser timing.
for (const topic of ['grammar', 'word', 'meaning', 'all']) {
  const db = { users: {}, rooms: {} }
  let now = Date.now()
  const act = (who, op, args = {}) => run(db, who, { op, ...args }, now).data
  assert.throws(() => act('a', 'create', { topic: 'unknown' }))
  const a = act('a', 'create', { topic, mode: 'normal', seconds: 7, limit: 199, penalty: true })
  const code = a.room.code
  const b = act('b', 'join', { code })
  const room = db.rooms[code]
  for (const opt of [
    { seconds: 0 },
    { seconds: 121 },
    { seconds: 6.5 },
    { limit: 201 },
    { limit: 2 },
    { limit: '4' },
    { penalty: 'false' },
  ])
    assert.throws(() => act('a', 'config', opt))
  act('a', 'ready')
  act('b', 'ready')
  act('a', 'start')
  assert.equal(room.limit, 200)
  const types = new Set(),
    seen = new Set()
  for (let j = 0; j < 200; j++) {
    assert.equal(room.end - room.start, 7000)
    const turn = j % 2 ? 'b' : 'a'
    assert.equal(room.turn, turn === 'a' ? a.user.id : b.user.id)
    now = room.start + 10
    const item = act(turn, 'sync').room.q
    assert.equal(item.correct, undefined)
    types.add(item.type)
    if (j === 2 && topic === 'all') assert.equal(types.size, 3)
    if (j < 60) {
      assert(!seen.has(item.id))
      seen.add(item.id)
    }
    if (topic === 'word') assert(!/«[^»]* [^»]*»/.test(item.prompt))
    const good = room.q.opts.indexOf(allQuestions[room.q.i][6])
    const answer = {
      room: code,
      index: room.index,
      questionKey: room.questionKey,
      pick: turn === 'a' ? good : (good + 1) % 4,
    }
    if (!j) assert.throws(() => act('b', 'pick', answer))
    const reveal = act(turn, 'pick', answer).room
    assert.equal(reveal.state, 'reveal')
    assert.equal(reveal.seats[j % 2].delta, j % 2 ? -1 : 1)
    now = room.next
    act('a', 'sync')
  }
  assert.equal(room.state, 'done')
  assert.deepEqual(
    room.seats.map((x) => x.score),
    [100, -100],
  )
  if (topic === 'all') assert.equal(types.size, 3)
  else
    assert.deepEqual([...types], [{ grammar: 'النحو', word: 'معاني الكلمات', meaning: 'مقصد الشاعر' }[topic]])
  const replay = act('a', 'replay').room
  assert.equal(replay.topic, topic)
  assert.equal(replay.limit, 199)
  assert.equal(replay.seconds, 7)
}
console.log('Topic filtering, turn gating, 800 questions, penalty, timers and replay PASS')

// Speed accepts exactly one answer, tracks only that player's attempt and leaves cup finals alone.
for (const penalty of [false, true]) {
  const db = { users: {}, rooms: {} }
  let now = Date.now()
  const go = (key, op = 'sync', args = {}) => run(db, key, { op, ...args }, now).data
  const {
    room: { code },
    user: { id },
  } = go('a', 'create', { mode: 'speed', limit: 3, penalty })
  const second = go('b', 'join', { code }).user.id
  go('a', 'ready')
  go('b', 'ready')
  go('a', 'start')
  const r = db.rooms[code]
  const answer = () => ({
    room: code,
    questionKey: r.questionKey,
    index: r.index,
    pick: r.q.opts.indexOf(allQuestions[r.q.i][6]),
  })
  now = r.start + 10
  const first = answer()
  go('a', 'pick', { ...first, pick: (first.pick + 1) % 4 })
  assert.equal(r.state, 'reveal')
  assert.deepEqual(r.eligible, [id])
  assert.equal(r.seats[0].score, -2)
  assert.equal(r.seats[0].delta, -2)
  assert.equal(r.seats[1].score, 0)
  assert.equal(db.users[id].points, 1000)
  assert.throws(() => go('b', 'pick', first))
  assert.equal(db.users[second].total, 0)
  assert.equal(db.users[second].log.length, 0)
  assert.equal(r.next - now, 2000)
  now = r.next - 1
  assert.equal(go('b').room.state, 'reveal')
  now = r.next
  assert.equal(go('b').room.index, 2)
  assert.equal(r.start, now)
  assert.throws(() => go('b', 'pick', first))
  const good = answer()
  go('b', 'pick', good)
  assert.throws(() => go('a', 'pick', good))
  assert.equal(r.seats[1].score, 1)
  assert.equal(r.seats[1].delta, 1)
  assert.equal(r.next - now, 2000)
  now = r.next
  go('a')
  now = r.end
  assert.equal(go('a').room.state, 'reveal')
  assert.deepEqual(
    r.seats.map((p) => p.score),
    [-2, 1],
  )
  now = r.next
  assert.deepEqual(go('a').room.winners, [second])
}
{
  const db = { users: {}, rooms: {} }
  let now = Date.now()
  const go = (op, args = {}) => run(db, 'a', { op, ...args }, now).data
  const code = go('create', { mode: 'speed' }).room.code
  go('bot')
  go('bot')
  go('ready')
  go('start')
  const r = db.rooms[code]
  r.seats[1].delay = 2050
  r.seats[2].delay = 2000
  now = r.start + 2100
  assert.equal(go('sync').room.state, 'reveal')
  assert.deepEqual(r.eligible, [r.seats[2].id])
  assert.equal(r.seats[1].pick, undefined)
}
console.log('First choice closes speed on hits and misses, late clicks, timeout and bot race PASS')
