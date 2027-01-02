import { run, GameError } from './api/engine'
const key = 'taal.practice.v1'
let state
function load() {
  try {
    const cached = JSON.parse(localStorage.getItem(key))
    if (cached?.users && Object.values(cached.users).length === 1) return { users: cached.users, rooms: {} }
  } catch {}
  return { users: {}, rooms: {} }
}
export function practice(b) {
  if (!['visit', 'sync', 'pick', 'appearance', 'solo'].includes(b.op) || b.room || b.code || b.questionKey)
    return Response.json({ error: 'اللعب الجماعي يحتاج خادمًا متصلًا' }, { status: 403 })
  state ??= load()
  try {
    const { dirty, data } = run(state, 'practice', b)
    if (dirty)
      try {
        localStorage.setItem(key, JSON.stringify(state))
      } catch {}
    return Response.json({
      ...data,
      user: { ...data.user, name: 'ضيف', handle: 'guest', points: 0 },
      board: [],
      guest: true,
    })
  } catch (e) {
    if (!(e instanceof GameError)) throw e
    return Response.json({ error: e.message }, { status: 400 })
  }
}
