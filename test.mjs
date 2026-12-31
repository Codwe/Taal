import hard from './app/api/daily.js'
import { run, daily } from './app/api/engine.js'
import { questions } from './app/api/bank.js'
import assert from 'node:assert/strict'
for (const q of questions.concat(hard)) {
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
    let x = r.q.opts.indexOf(questions[r.q.i][6])
    for (let [i, p] of users.entries()) {
      let id = go(p).user.id
      if (r.eligible.includes(id)) {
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
for (let scene = 0; scene < 4; scene++)
  for (let palette = 0; palette < 6; palette++) {
    const a = { scene, palette, opacity: scene * 30, carving: palette * 20 }
    assert(run(themesDb, 'demo', { op: 'appearance', ...a }).dirty)
    themesDb = JSON.parse(JSON.stringify(themesDb))
    assert.deepEqual(run(themesDb, 'demo', {}).data.appearance, a)
    assert(!run(themesDb, 'other', {}).data.appearance)
  }
for (let invalid of [{ scene: 4 }, { palette: 6 }, { opacity: -1 }, { carving: 101 }, { scene: 1.2 }])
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
console.log('24 theme pairs, validation, persistence and account isolation PASS')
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
  const pick = match.q.opts.indexOf(questions[match.q.i][6])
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
