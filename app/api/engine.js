import verses from './verses.json' with { type: 'json' }
import { randomInt, randomUUID } from 'node:crypto'
import hard from './daily.js'
import { questions as base } from './bank.js'
import { additions } from './rounds.js'
// Preserve legacy IDs, including the daily questions stored between sessions.
export const allQuestions = base.concat(hard, additions)
const Q = allQuestions
const topics = { word: 'معاني الكلمات', meaning: 'مقصد الشاعر', grammar: 'النحو' }
function settings(b, previous = {}) {
  const {
    mode = previous.mode ?? 'cup',
    limit = previous.limit ?? 12,
    topic = previous.topic ?? 'all',
    seconds = previous.seconds ?? 20,
    penalty = previous.penalty ?? false,
  } = b
  check(
    ['normal', 'speed', 'cup'].includes(mode) && ['all', ...Object.keys(topics)].includes(topic),
    'اختر قسمًا ونمطًا متاحين',
  )
  check(Number.isInteger(seconds) && seconds >= 5 && seconds <= 120, 'وقت السؤال من 5 إلى 120 ثانية')
  check(Number.isInteger(limit) && limit >= 3 && limit <= 200, 'اختر من 3 إلى 200 سؤال')
  check(typeof penalty === 'boolean')
  return { mode, limit, topic, seconds, penalty: mode === 'normal' && penalty }
}
const competitive = Q.map((_, i) => i).filter((i) => {
  if (i >= base.length && i < base.length + hard.length) return false
  const [, kind, , , prompt] = Q[i]
  if (kind === topics.grammar) return prompt.includes('إعراب')
  if (kind === topics.word) return !prompt.includes('من صداقته') && !prompt.includes('بيض الهند')
  return kind === topics.meaning
})
function drawDeck(r) {
  const groups = Object.entries(topics)
    .filter(([key]) => !r.topic || r.topic === 'all' || key === r.topic)
    .map(([, type]) => mix(competitive.filter((i) => Q[i][1] === type)))
  const deck = []
  while (groups.some((g) => g.length)) {
    for (const group of mix(groups)) if (group.length) deck.push(group.pop())
  }
  deck.reverse() // begin() takes the next card from the end.
  if (deck.at(-1) === r.q?.i) deck.push(deck.shift())
  return deck
}
const random = (n) => randomInt(n)
function mix(a) {
  a = [...a]
  for (let i = a.length - 1; i > 0; i--) {
    let j = random(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const ids = base.map((_, i) => i)
function ask(i) {
  return { i, opts: mix([0, 1, 2, 3]) }
}
function detail(o, show = false) {
  let q = Q[o.i]
  return {
    id: o.i,
    text: q[2],
    poet: q[3],
    type: q[1],
    prompt: q[4],
    options: o.opts.map((i) => q[5][i]),
    correct: show ? o.opts.indexOf(q[6]) : undefined,
    explain: show ? q[7] : undefined,
  }
}
// Draw one of each kind. Saved server-side, independently of client reloads.
function dayDraw(previous = []) {
  const used = new Set(previous.map((i) => Q[i]?.[2]))
  return mix([0, 1, 2]).map((group) => {
    const choices = mix(Array.from({ length: 8 }, (_, n) => base.length + 8 * group + n))
    const id = choices.find((i) => !used.has(Q[i][2]))
    used.add(Q[id][2])
    return id
  })
}
// Legacy turn order for someone partway through a challenge during the upgrade.
export function daily(d) {
  let result = [],
    used = new Set()
  for (let k = 0; k < 3; k++) {
    let start = ((k + d) % 3) * 8
    let offset = (d * 5 + k * 3 + Math.floor(d / 8) * (k + 1)) % 8
    for (let n = 0; n < 8; n++) {
      const index = start + ((offset + n) % 8),
        verse = hard[index][2]
      if (!used.has(verse)) {
        result.push(base.length + index)
        used.add(verse)
        break
      }
    }
  }
  return result
}
export function validHandle(h) {
  return /^[a-z0-9_\u0621-\u063a\u0641-\u064a\u0660-\u0669]{3,18}$/u.test(h)
}
export class GameError extends Error {}
function check(ok, msg = 'الإجراء غير متاح الآن') {
  if (!ok) throw new GameError(msg)
}
const active = (r) => r.seats.filter((s) => !s.out)
function begin(r, now) {
  r.questionKey = randomUUID()
  r.index++
  r.state = 'play'
  r.start = now + (r.mode === 'speed' && r.index > 1 ? 0 : 1200)
  r.end = r.start + (r.seconds || 20) * 1000
  if (!r.deck?.length) r.deck = drawDeck(r)
  r.q = ask(r.deck.pop())
  r.turn = r.mode === 'normal' ? r.seats[(r.index - 1) % r.seats.length].id : null
  r.final = r.mode === 'cup' && active(r).length === 2
  r.eligible = active(r)
    .filter((p) => !r.turn || r.turn === p.id)
    .map((p) => p.id)
  for (let p of r.seats) {
    delete p.delta
    delete p.pick
    delete p.ms
    if (p.bot) {
      p.delay = Math.min(2500 + random(6000), r.end - r.start - 300 - random(900))
      p.smart = Math.random() < 0.66
    }
  }
}
export function tick(r, U, now) {
  if (r.state === 'reveal' && now >= r.next) {
    if (r.winners) r.state = 'done'
    else begin(r, now)
    return true
  }
  if (r.state !== 'play') return false
  let a = r.seats.filter((p) => r.eligible.includes(p.id)),
    correct = detail(r.q, true).correct,
    dirty = false
  // One input closes a speed question, including a miss. Only the first seat is graded.
  const speed = r.mode === 'speed'
  if (speed) {
    const first = a
      .filter((p) => p.pick != null || (p.bot && p.delay < r.end - r.start && now >= r.start + p.delay))
      .sort((x, y) => (x.ms ?? x.delay) - (y.ms ?? y.delay))[0]
    if (!first && now < r.end) return false
    if (first) {
      a = [first]
      r.eligible = [first.id]
    }
  }
  for (let p of a)
    if (p.bot && p.pick == null && now >= r.start + p.delay && (!speed || p.delay < r.end - r.start)) {
      p.pick = p.smart ? correct : (correct + 1) % 4
      p.ms = p.delay
      dirty = true
    }
  if (now < r.end && a.some((p) => p.pick == null)) return dirty
  let right = a.filter((p) => p.pick === correct).sort((a, b) => a.ms - b.ms)
  r.idle = a.some((p) => !p.bot && p.pick != null) ? 0 : (r.idle || 0) + 1
  r.note = ''
  r.state = 'reveal'
  r.next = now + (speed ? 2000 : 4500)
  for (let p of a) {
    let u = U[p.id]
    if (u) {
      u.total++
      if (p.pick === correct) u.good++
      u.log = [{ i: r.q.i, pick: r.q.opts[p.pick] ?? -1 }, ...u.log].slice(0, 30)
    }
    p.delta = 0
    if (p.pick === correct) p.hit++
    else if (p.pick != null && (speed || (r.mode === 'normal' && r.penalty))) {
      p.delta = speed ? -2 : -1
      p.score += p.delta
    }
  }
  if (r.mode === 'speed' || r.final) {
    if (right.length > 1 && right[0].ms === right[1].ms) r.note = 'تعادل في السرعة'
    else if (right.length) {
      right[0].score++
      right[0].delta = 1
      r.note = 'الأسرع • ' + right[0].name + ' في ' + (right[0].ms / 1000).toFixed(2) + ' ث'
      if (r.final) r.winners = [right[0].id]
    } else if (speed) {
      r.note = a[0]?.pick != null ? 'أجاب ' + a[0].name + ' أولًا • إجابة خاطئة' : 'انتهى الوقت'
    } else r.note = 'لا إجابات صحيحة'
  } else
    for (let p of right) {
      p.score++
      p.delta = 1
    }
  if (r.mode === 'cup' && !r.final) {
    r.round++
    if (r.round >= 2) {
      let low = a.filter((p) => p.score === Math.min(...a.map((s) => s.score)))
      if (low.length === 1) {
        low[0].out = true
        r.note = 'خرج من البطولة • ' + low[0].name
        r.round = 0
        for (let p of active(r)) p.score = 0
      } else r.note = 'تعادل في أقل نتيجة • سؤال فاصل'
    }
  }
  if (r.mode !== 'cup' && r.index >= r.limit)
    r.winners = r.seats.filter((p) => p.score === Math.max(...r.seats.map((s) => s.score))).map((p) => p.id)
  if (!r.winners && r.mode === 'cup' && r.idle >= 5 && !active(r).some((p) => p.bot)) {
    r.cancelled = true
    r.note = 'توقفت المباراة لعدم النشاط'
    r.winners = []
  }
  if (r.winners && !r.cancelled)
    for (let p of r.seats) {
      let u = U[p.id]
      if (u) {
        u.games++
        if (r.winners.includes(p.id)) {
          u.points += r.winners.length > 1 ? 5 : 25
          u.wins += Number(r.winners.length === 1)
        }
      }
    }
  return true
}
const cairoDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Cairo' })
function dayNumber(now) {
  return Math.floor(Date.parse(cairoDate.format(now)) / 86400000)
}
export function publicPlayer(x, now, day = dayNumber(now)) {
  return {
    id: x.id,
    name: x.name,
    handle: x.handle,
    points: x.points,
    best: x.best || 0,
    streak: x.completed >= day - 1 ? x.streak : 0,
    good: x.good,
    total: x.total,
    wins: x.wins,
    games: x.games,
    online: now - x.last < 45000,
    daily: x.daily?.day === day && x.daily.trio && x.daily.n === 3 ? x.daily.score : null,
  }
}
export function roomView(r, U, id, now, day = dayNumber(now)) {
  return (
    r && {
      ...r,
      uid: undefined,
      chatId: r.chatId,
      deck: undefined,
      q:
        r.q &&
        (r.state === 'play' && now < r.start
          ? { type: Q[r.q.i][1], waiting: true }
          : detail(r.q, r.state !== 'play')),
      seats: r.seats.map((p) => ({
        ...p,
        online: !p.departed && (p.bot || now - U[p.id]?.last < 35000),
        delay: undefined,
        smart: undefined,
        streak: U[p.id] ? publicPlayer(U[p.id], now, day).streak : 0,
        answered: p.pick != null,
        pick: p.id === id || r.state !== 'play' ? p.pick : undefined,
        ms: p.id === id || r.state !== 'play' ? p.ms : undefined,
      })),
    }
  )
}
export function run(db, key, b, now = Date.now()) {
  let { users: U, rooms: R } = db,
    op = b.op || 'sync',
    day = dayNumber(now)
  let u = Object.values(U).find((x) => x.key === key),
    dirty = op !== 'sync'
  if (!u) {
    let id
    do {
      id = 'u' + (100000 + random(900000))
    } while (U[id])
    u = U[id] = {
      key,
      id,
      name: 'لاعب ' + id.slice(-4),
      handle: id,
      points: 1000,
      streak: 0,
      total: 0,
      good: 0,
      games: 0,
      wins: 0,
      friends: [],
      requests: [],
      invites: [],
      log: [],
    }
    dirty = true
  }
  let id = u.id,
    r = R[u.room],
    me = r?.seats.find((p) => p.id === id)
  if (r && tick(r, U, now)) dirty = true
  if (now - (u.last || 0) > 20000) {
    u.last = now
    dirty = true
  }
  if (!u.daily || u.daily.day !== day) {
    u.daily = { day, n: 0, score: 0 }
    dirty = true
  }
  if (!u.daily.trio) {
    const completed = u.completed === day
    u.daily = {
      day,
      trio: true,
      n: completed ? 3 : 0,
      score: completed ? Math.round((u.daily.score * 3) / 10) : 0,
    }
    if (u.solo?.type === 'daily') delete u.solo
    dirty = true
  }
  if (u.dayPack?.day !== day) {
    const resume = u.daily.n > 0 || (u.solo?.type === 'daily' && u.solo.day === day)
    u.dayPack = { day, ids: resume ? daily(day) : dayDraw(u.dayPack?.ids) }
    dirty = true
  }
  let verse
  if (op === 'visit') {
    const recent = u.recentVerses || []
    const blocked = new Set(recent)
    do {
      verse = verses[random(verses.length)]
    } while (blocked.has(verse.id))
    u.recentVerses = [verse.id, ...recent.slice(0, 49)]
  }
  let d = u.daily,
    friend = typeof b.id === 'string' ? U[b.id] : null
  function seat(pid = id) {
    return { id: pid, name: U[pid].name, ready: false, score: 0, hit: 0 }
  }
  function leave() {
    if (r) {
      if (r.state === 'done' || r.winners) {
        me.departed = true
        if (r.host === id) r.host = r.seats.find((p) => !p.bot && !p.departed)?.id
      } else if (r.state === 'lobby') {
        r.seats = r.seats.filter((p) => p.id !== id)
        if (r.host === id) r.host = r.seats.find((p) => !p.bot)?.id
        if (!r.host) delete R[r.code]
      } else {
        me.bot = true
        me.name += ' (بديل)'
        me.delay = 4000
        me.smart = false
        me.id = 'bot' + id
        if (r.host === id) r.host = r.seats.find((p) => !p.bot)?.id
        if (r.turn === id) r.turn = me.id
        r.eligible = r.eligible.map((i) => (i === id ? me.id : i))
      }
    }
    if (r && !r.seats.some((p) => !p.bot && !p.departed)) delete R[r.code]
    if (r && !['done', 'lobby'].includes(r.state) && !r.winners && !active(r).some((p) => !p.bot)) {
      r.cancelled = true
      r.state = 'done'
      r.winners = []
    }
    delete u.room
    r = null
  }
  if (op === 'appearance') {
    const { scene, palette, opacity, carving } = b
    for (let [value, max] of [
      [scene, 5],
      [palette, 9],
      [opacity, 100],
      [carving, 100],
    ])
      check(Number.isInteger(value) && value >= 0 && value <= max, 'اختيار غير صالح')
    u.appearance = { scene, palette, opacity, carving }
  }
  if (op === 'profile') {
    let h = b.handle.trim().toLowerCase(),
      n = b.name.trim()
    check(
      validHandle(h) && n.length >= 2 && n.length <= 22 && !/[\p{Cc}\p{Cf}]/u.test(n),
      'راجع اسم العرض واسم المستخدم',
    )
    check(!Object.values(U).some((x) => x.id !== id && x.handle === h), 'المعرّف مستخدم')
    u.handle = h
    u.name = n
    if (me) me.name = n
  }
  if (op === 'add') {
    let f = Object.values(U).find((x) => x.handle === b.handle.trim().toLowerCase().replace(/^@/, ''))
    check(f && f !== u && !u.friends.includes(f.id), 'راجع المعرّف أو قائمة أصدقائك')
    if (!f.requests.includes(id)) f.requests.push(id)
  }
  if (op === 'accept' || op === 'decline') {
    check(u.requests.includes(b.id))
    u.requests = u.requests.filter((x) => x !== b.id)
    if (op === 'accept') {
      for (let [x, y] of [
        [u, friend],
        [friend, u],
      ]) {
        x.requests = x.requests.filter((i) => i !== y.id)
        if (!x.friends.includes(y.id)) x.friends.push(y.id)
      }
    }
  }
  if (op === 'create') {
    check(!r, 'غادر الغرفة الحالية أولًا')
    let code
    do {
      code = String(100000 + random(900000))
    } while (R[code])
    const setup = settings(b)
    u.room = code
    r = R[code] = {
      uid: randomUUID(),
      chatId: randomUUID(),
      code,
      host: id,
      seats: [seat()],
      state: 'lobby',
      ...setup,
      index: 0,
      round: 0,
    }
  }
  if (op === 'leave') leave()
  if (op === 'dismiss') {
    u.invites = u.invites.filter((c) => c.code !== b.code)
  }
  if (op === 'replay') {
    check(r?.state === 'done' && r.host === id)
    r = R[r.code] = {
      uid: randomUUID(),
      chatId: randomUUID(),
      code: r.code,
      host: id,
      seats: r.seats
        .filter((p) => !p.departed && (!p.bot || !p.id.startsWith('bot')))
        .map((p) =>
          p.bot ? { id: p.id, name: p.name, bot: true, ready: true, score: 0, hit: 0 } : seat(p.id),
        ),
      state: 'lobby',
      ...settings({ limit: r.originalLimit || 12 }, r),
      index: 0,
      round: 0,
    }
  }

  if (op === 'invite') {
    check(r?.state === 'lobby' && u.friends.includes(b.id))
    check(!friend.room && r.seats.length < 8, 'صديقك في غرفة أو الغرفة ممتلئة')
    friend.invites = [
      ...friend.invites.filter((c) => c.code !== r.code),
      { code: r.code, from: id, at: now, game: r.uid },
    ].slice(-8)
  }
  if (op === 'join') {
    let t = R[b.code]
    check(!r && t?.state === 'lobby' && t.seats.length < 8, 'الكود غير صحيح أو الغرفة غير متاحة')
    t.seats.push(seat())
    r = t
    u.room = t.code
    u.invites = u.invites.filter((c) => c.code !== t.code)
  }
  if (op === 'ready') {
    check(r?.state === 'lobby')
    me.ready = typeof b.ready === 'boolean' ? b.ready : !me.ready
  }
  if (['bot', 'remove', 'start', 'config'].includes(op)) {
    check(r?.host === id && r.state === 'lobby')
    if (op === 'bot') {
      check(r.seats.length < 8)
      let j = 1
      while (r.seats.some((p) => p.id === 'b' + j)) j++
      r.seats.push({
        id: 'b' + j,
        name: ['', 'عمر', 'أنس', 'حازم', 'فارس', 'زيد', 'مالك', 'يحيى'][j] + ' (بوت)',
        bot: true,
        ready: true,
        score: 0,
        hit: 0,
      })
    }
    if (op === 'remove') {
      const target = r.seats.find((p) => p.id === b.id)
      check(target && target.id !== id)
      if (!target.bot) delete U[target.id].room
      r.seats = r.seats.filter((p) => p !== target)
    }
    if (op === 'config') {
      Object.assign(r, settings(b, r))
      r.seats.forEach((p) => (p.ready = !!p.bot))
    }
    if (op === 'start') {
      r.originalLimit = r.limit
      check(r.seats.length >= 2 && r.seats.every((p) => p.ready), 'انتظر استعداد الجميع')
      if (r.mode === 'normal') r.limit = Math.ceil(r.limit / r.seats.length) * r.seats.length
      begin(r, now)
    }
  }
  if (op === 'solo') {
    check(!r, 'غادر الغرفة أولًا لبدء التدريب')
    let pool = ids.filter((i) => !b.type || b.type === 'daily' || Q[i][1] === b.type)
    if (['بقاء', 'دقيقة'].includes(b.type)) pool = ids
    if (b.type === 'errors') pool = [...new Set(u.log.filter((x) => x.pick !== Q[x.i][6]).map((x) => x.i))]
    check(pool.length, 'لا توجد أخطاء للمراجعة')
    if (b.type === 'daily') {
      check(d.n < 3 && u.completed !== day, 'أنهيت تحدي اليوم بالفعل')
      pool = u.dayPack.ids.slice(d.n)
    } else pool = mix(pool).slice(0, ['بقاء', 'دقيقة'].includes(b.type) ? 75 : 10)
    u.solo = {
      deadline: b.type === 'دقيقة' ? now + 60000 : null,
      type: b.type,
      day,
      deck: pool.map(ask),
      n: 0,
      score: b.type === 'daily' ? d.score : 0,
    }
  }
  let s = u.solo,
    feedback
  if (s?.type === 'daily' && s.day !== day) {
    delete u.solo
    s = null
    dirty = true
  }
  if (s?.deadline && s.deadline <= now && s.deck.length > s.n) {
    s.deck.length = s.n
    dirty = true
  }
  if (op === 'pick') {
    check(Number.isInteger(b.pick) && b.pick >= 0 && b.pick < 4)
    if (b.room) {
      check(
        r?.state === 'play' &&
          r.code === b.room &&
          r.index === b.index &&
          r.questionKey === b.questionKey &&
          r.eligible.includes(id) &&
          me.pick == null &&
          now >= r.start &&
          now < r.end,
        'انتهى وقت الإجابة',
      )
      me.pick = b.pick
      me.ms = now - r.start
      tick(r, U, now)
    } else {
      check(
        !r &&
          s &&
          (s.type !== 'daily' || d.n < 3) &&
          s.n === b.index &&
          s.day === day &&
          s.deck[s.n]?.i === b.q,
        'ابدأ التدريب من جديد',
      )
      let o = s.deck[s.n++]
      feedback = detail(o, true)
      u.total++
      u.log = [{ i: o.i, pick: o.opts[b.pick] }, ...u.log].slice(0, 30)
      if (feedback.correct === b.pick) {
        s.score++
        u.good++
      }
      if (s.type === 'بقاء' && feedback.correct !== b.pick) s.deck.length = s.n
      if (s.type === 'بقاء') u.best = Math.max(s.score, u.best || 0)
      if (s.type === 'daily') {
        d.n++
        d.score = s.score
        if (d.n === 3) {
          u.streak = u.completed === day - 1 ? u.streak + 1 : 1
          u.completed = day
        }
      }
    }
  }
  const pub = (x) => publicPlayer(x, now, day)
  const view = roomView(r, U, id, now, day)
  return {
    dirty,
    data: {
      now,
      appearance: u.appearance,
      user: pub(u),
      daily: d,
      verse,
      friends: u.friends.map((i) => ({
        ...pub(U[i]),
        busy: !!U[i].room,
        room: R[U[i].room]?.state === 'lobby' ? U[i].room : null,
      })),
      requests: u.requests.map((i) => pub(U[i])),
      invites: u.invites
        .filter(
          (c) =>
            now - c.at < 600000 &&
            R[c.code]?.state === 'lobby' &&
            R[c.code].uid === c.game &&
            R[c.code].seats.length < 8 &&
            U[c.from]?.room === c.code &&
            c.code !== u.room,
        )
        .map((c) => ({ code: c.code, name: U[c.from].name })),
      board: Object.values(U)
        .map(pub)
        .sort((a, b) => b.points - a.points)
        .slice(0, 100),
      log: u.log.map((x) => ({ ...detail({ i: x.i, opts: [0, 1, 2, 3] }, true), pick: x.pick })),
      room: view,
      solo: s && {
        deadline: s.deadline,
        type: s.type,
        n: s.n,
        count: s.deck.length,
        q: s.deck[s.n] && detail(s.deck[s.n]),
        score: s.score,
      },
      feedback,
    },
  }
}
