import { Auth } from './auth'
import { Appearance, appearance, defaults } from './appearance'
import { useEffect, useState, useRef } from 'react'
import {
  UserRound,
  Settings,
  UsersRound,
  ChartNoAxesColumn,
  Flame,
  CalendarDays,
  Swords,
  DoorOpen,
  Feather,
  BookOpen,
  Layers,
  PenLine,
  Copy,
  X,
  Check,
  Plus,
  Clock3,
  History,
  RotateCcw,
  Trophy,
  Zap,
  ChevronLeft,
  Crown,
  UserPlus,
  Bookmark,
  NotebookPen,
  BookMarked,
} from 'lucide-react'
const cats = ['النحو', 'معاني الكلمات', 'مقصد الشاعر', 'جميع الأقسام'],
  icons = [PenLine, BookOpen, Feather, Layers]
const modes = { cup: 'البطولة', speed: 'السرعة', normal: 'بالتناوب' }
function Poem({ q }) {
  return (
    <>
      <div className="poem">
        {q.text.split(' / ').map((t) => (
          <div key={t}>{t}</div>
        ))}
      </div>
      <div className="poet">{q.poet}</div>
      <p className="ask">{q.prompt}</p>
    </>
  )
}
function Fire({ v }) {
  return (
    <span className="fire" title="أيام التحدي المتتالية">
      <Flame size={18} fill={v ? 'currentColor' : 'none'} />
      {v || 0}
    </span>
  )
}
function Reward({ n }) {
  return (
    <div className="reward" role="status">
      <span className="lightFire">
        <Flame size={106} strokeWidth={1} fill="currentColor" />
        <b>{n}</b>
      </span>
      <strong>أتممت تحدي اليوم</strong>
    </div>
  )
}
function Person({ p }) {
  return (
    <span className="person">
      <span className="avatar">{p.name[0]}</span>
      <b>{p.name}</b>
      <Fire v={p.streak} />
    </span>
  )
}
export default function Game({ refresh }) {
  const [draft, edit] = useState(null)
  const [data, set] = useState(null),
    [menu, M] = useState(''),
    [page, P] = useState(''),
    [error, E] = useState(''),
    [feedback, F] = useState(null),
    [selected, S] = useState(null),
    [now, N] = useState(0),
    [busy, B] = useState(false),
    [prefs, A] = useState({}),
    [book, K] = useState([]),
    [view, V] = useState(null)
  useEffect(() => {
    let esc = (e) => {
      if (e.key === 'Escape') {
        M('')
        edit(null)
        P((x) => (x === 'solo' ? x : ''))
      }
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  const lock = useRef(false),
    offset = useRef(0),
    toast = useRef(0),
    seq = useRef(0)
  const [guest, setGuest] = useState(false),
    [hidden, hide] = useState(false),
    [offline, down] = useState(false)
  const player = useRef(null),
    live = useRef(null),
    retry = useRef(false)
  function msg(t) {
    E(t)
    clearTimeout(toast.current)
    toast.current = setTimeout(() => E(''), 3200)
  }
  function open(x) {
    M('')
    P(x)
    F(null)
    S(null)
    if (!x || x === 'solo') window.scrollTo(0, 0)
  }
  function homePage() {
    open('')
    edit(null)
    hide(true)
  }
  async function call(op = 'sync', args = {}, done) {
    if (lock.current) {
      if (op === 'sync') retry.current = true
      return
    }
    const i = ++seq.current
    if (op !== 'sync') {
      lock.current = true
      B(true)
    }
    try {
      const start = Date.now()
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op, player: player.current, code: live.current?.code, ...args }),
        signal: AbortSignal.timeout(9000),
      })
      const d = await res.json()
      if (i !== seq.current) return
      if (res.status === 401) {
        setGuest(true)
        set(null)
        return
      }
      if (d.error) {
        msg(d.error)
        if (op !== 'sync') retry.current = true
        return
      }
      if (op === 'logout') {
        refresh()
        return
      }
      if (player.current && player.current !== d.user.id) {
        refresh()
        return
      }
      if (!player.current) {
        player.current = d.user.id
        try {
          K(JSON.parse(localStorage['taalBook.' + d.user.id] || '[]'))
        } catch {}
      }
      if (
        d.room?.code !== live.current?.code ||
        (d.room?.state !== live.current?.state &&
          d.room?.state === 'play' &&
          live.current?.state === 'lobby')
      ) {
        if (d.room?.code !== live.current?.code) hide(false)
        open('')
      }
      live.current = d.room || null
      offset.current = d.now - Date.now() + Math.min(350, (Date.now() - start) / 2)
      N(Date.now() + offset.current)
      set(d)
      down(false)
      done?.(d)
    } catch {
      if (i === seq.current) {
        down(true)
        msg('تعذّر الاتصال، جارٍ إعادة المحاولة')
      }
    } finally {
      if (op !== 'sync') {
        lock.current = false
        B(false)
        if (retry.current) {
          retry.current = false
          setTimeout(() => call(), 50)
        }
      }
    }
  }
  const r = data?.room,
    u = data?.user,
    s = data?.solo
  useEffect(() => {
    call()
    try {
      A(JSON.parse(localStorage.taalPrefs || '{}'))
    } catch {}
    return () => clearTimeout(toast.current)
  }, [])
  useEffect(() => {
    if (!u) return
    let timer
    const soon = () => {
      clearTimeout(timer)
      timer = setTimeout(() => call(), 28)
    }
    const stream = new EventSource('/events')
    stream.onopen = soon
    stream.onmessage = soon
    stream.onerror = soon
    window.addEventListener('online', soon)
    document.addEventListener('visibilitychange', soon)
    return () => {
      stream.close()
      clearTimeout(timer)
      window.removeEventListener('online', soon)
      document.removeEventListener('visibilitychange', soon)
    }
  }, [u?.id])
  useEffect(() => {
    if (guest) return
    const t = setInterval(
      () => call(),
      offline
        ? 2200
        : r
          ? r.state === 'play' || r.state === 'reveal'
            ? 2200
            : 5500
          : s?.deadline && page === 'solo'
            ? 1200
            : 12000,
    )
    const n = setInterval(() => N(Date.now() + offset.current), r?.state === 'play' ? 100 : 600)
    return () => {
      clearInterval(t)
      clearInterval(n)
    }
  }, [r?.state, page, s?.deadline, guest, offline])
  useEffect(() => {
    if (!r?.q?.waiting) return
    const t = setTimeout(() => call(), Math.max(100, r.start - Date.now() - offset.current + 90))
    return () => clearTimeout(t)
  }, [r?.q?.waiting, r?.questionKey])
  function solo(type) {
    if (r) {
      msg('غادر الغرفة أولًا لبدء تحدٍّ فردي')
      return
    }
    call('solo', { type }, () => open('solo'))
  }
  function room(op, args) {
    if (r && ['create', 'join'].includes(op)) {
      msg('غادر الغرفة الحالية أولًا')
      return
    }
    call(op, args, () => {
      hide(false)
      open('')
    })
  }
  function save(q) {
    let a = book.some((x) => x.id === q.id) ? book.filter((x) => x.id !== q.id) : [q, ...book]
    K(a)
    try {
      localStorage['taalBook.' + u.id] = JSON.stringify(a)
    } catch {}
  }
  if (guest) return <Auth refresh={refresh} />
  if (!data)
    return (
      <main className="loading">
        <h1>تعال</h1>
        {error && (
          <>
            {error}
            <button onClick={() => call()}>إعادة المحاولة</button>
          </>
        )}
      </main>
    )
  const daily = data.daily,
    done = daily.n === 3,
    me = r?.seats.find((p) => p.id === u.id),
    host = r?.host === u.id,
    final = r?.final
  function invite(t) {
    return (
      <div className="row line" key={t.code}>
        <b>دعوة من {t.name}</b>
        <button className="light" onClick={() => room('join', { code: t.code })}>
          انضمام
        </button>
        <button className="bare" onClick={() => call('dismiss', { code: t.code })}>
          رفض
        </button>
      </div>
    )
  }
  const friends = (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          call('add', { handle: e.target.h.value }, () => {
            msg('تم إرسال الطلب')
            e.target.reset()
          })
        }}
      >
        <input
          name="h"
          aria-label="اسم مستخدم صديقك"
          maxLength={19}
          placeholder="اسم مستخدم صديقك"
          required
        />
        <button title="إضافة صديق">
          <UserPlus />
        </button>
      </form>
      {data.requests.map((p) => (
        <div className="row" key={p.id}>
          {p.name}
          <button onClick={() => call('accept', { id: p.id })}>قبول</button>
          <button onClick={() => call('decline', { id: p.id })}>رفض</button>
        </div>
      ))}
      {!r && data.invites.map(invite)}
      {data.friends.map((p) => (
        <div className="row" key={p.id}>
          <button
            className="bare"
            onClick={() => {
              V(p)
              open('صديق')
            }}
          >
            <Person p={p} />
          </button>
          {r?.state === 'lobby' &&
          r.seats.length < 8 &&
          !p.busy &&
          !r.seats.some((a) => a.id === p.id) ? (
            <button
              onClick={() => call('invite', { id: p.id }, () => msg('تم إرسال الدعوة إلى ' + p.name))}
            >
              دعوة
            </button>
          ) : !r && p.room ? (
            <button onClick={() => room('join', { code: p.room })}>انضمام</button>
          ) : (
            <small>{p.busy ? 'داخل غرفة' : p.online ? 'متصل' : 'غير متصل'}</small>
          )}
        </div>
      ))}
      {!data.friends.length && (
        <p>
          شارك معرّفك <b dir="ltr">@{u.handle}</b> مع أصحابك
        </p>
      )}
    </>
  )
  const pop = (name, Icon, items) => {
    const on = menu === name
    return (
      <div className={'anchor ' + (on ? 'expanded' : '')}>
        <button
          className="icon toggle"
          title={name}
          aria-expanded={on}
          aria-label={on ? 'إغلاق ' + name : name}
          onClick={() => M(on ? '' : name)}
        >
          <Icon />
          <X />
          {!on && name === 'الأصدقاء' && data.requests.length + data.invites.length > 0 && <i />}
        </button>
        <div className="pop" aria-hidden={!on} inert={!on}>
          {name === 'الإعدادات'
            ? settings()
            : items
              ? items.map((x) => (
                  <button key={x} onClick={() => (x === 'تسجيل الخروج' ? call('logout') : open(x))}>
                    {x}
                  </button>
                ))
              : friends}
        </div>
      </div>
    )
  }
  let q = r?.q || feedback || s?.q,
    show = r ? r.state === 'reveal' : !!feedback,
    pick = r ? me?.pick : selected
  function quiz() {
    let allowed = r
      ? r.state === 'play' && r.eligible.includes(u.id) && !me.answered && now >= r.start && now < r.end
      : !feedback
    return (
      <section className="panel quiz" key={r?.index ?? s?.n}>
        <div className="row">
          <b>
            {r
              ? final
                ? 'النهائي'
                : modes[r.mode]
              : s.type === 'daily'
                ? 'تحدي اليوم'
                : s.type || 'تدريب شامل'}{' '}
            · {q.type}
          </b>
          <span>
            {r
              ? 'السؤال ' + r.index + (r.mode === 'cup' ? '' : ' / ' + r.limit)
              : 'السؤال ' +
                ((s.type === 'daily' ? daily.n : s.n) + (feedback ? 0 : 1)) +
                ' / ' +
                (s.type === 'daily' ? 3 : s.count)}
          </span>
        </div>
        {r && (
          <>
            <progress max="20000" value={Math.max(0, r.end - now)} />
            <div>
              {show
                ? r.note || 'انتهت الجولة'
                : now < r.start || q.waiting
                  ? 'استعد…'
                  : (me.out
                      ? 'مشاهدة'
                      : r.turn
                        ? 'دور ' + r.seats.find((x) => x.id === r.turn)?.name
                        : me.answered
                          ? 'تم تسجيل إجابتك'
                          : 'اختر الإجابة') +
                    ' • ' +
                    Math.max(0, Math.ceil((r.end - now) / 1000)) +
                    ' ث'}
            </div>
          </>
        )}
        {!r && s.deadline && <b>المتبقي {Math.max(0, Math.ceil((s.deadline - now) / 1000))} ثانية</b>}
        {(!r || (!q.waiting && now >= r.start)) && (
          <>
            <Poem q={q} />
            <div className="answers">
              {q.options.map((a, i) => (
                <button
                  key={i}
                  disabled={!allowed || busy}
                  className={
                    show && q.correct === i ? 'yes' : pick === i ? (show ? 'no' : 'active') : ''
                  }
                  onClick={() =>
                    call(
                      'pick',
                      {
                        room: r?.code,
                        questionKey: r?.questionKey,
                        index: r ? r.index : s.n,
                        q: q.id,
                        pick: i,
                      },
                      (d) => {
                        if (!r) {
                          if (s.deadline && d.solo.q) {
                            msg(
                              d.feedback.correct === i
                                ? 'صح ✓'
                                : 'الإجابة ' + q.options[d.feedback.correct],
                            )
                            return
                          }
                          S(i)
                          F(d.feedback)
                        }
                      },
                    )
                  }
                >
                  {a}
                </button>
              ))}
            </div>
          </>
        )}
        {show && (
          <div className="feedback">
            {q.correct === pick ? 'إجابة صحيحة' : pick != null ? 'إجابة خاطئة' : 'الإجابة الصحيحة'} •{' '}
            {q.explain}
          </div>
        )}
        {!r && feedback && (
          <div className="center">
            <button
              className="light"
              onClick={() => {
                F(null)
                S(null)
              }}
            >
              {s.q ? 'السؤال التالي' : 'عرض النتيجة'}
            </button>
            <button onClick={() => save(q)}>
              <Bookmark size={18} />
              {book.some((x) => x.id === q.id) ? 'محفوظ' : 'حفظ البيت'}
            </button>
          </div>
        )}
      </section>
    )
  }
  function lobby() {
    return (
      <section className="panel lobby">
        <div className="row">
          <h2>غرفة اللعب</h2>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(r.code)
                msg('تم نسخ الكود')
              } catch {
                msg('كود الغرفة ' + r.code)
              }
            }}
          >
            <Copy size={17} />
            <b className="code" dir="ltr">
              {r.code}
            </b>
          </button>
        </div>
        <div className="tabs">
          {Object.keys(modes).map((k) => (
            <button
              key={k}
              disabled={!host}
              className={r.mode === k ? 'active' : ''}
              onClick={() => call('config', { mode: k, limit: r.limit })}
            >
              {modes[k]}
            </button>
          ))}
        </div>
        <p>
          {r.mode === 'cup'
            ? 'كل جولتين يخرج صاحب أقل نتيجة. التعادل يُحسم بأسئلة إضافية، وفي النهائي يفوز الأسرع بإجابة صحيحة.'
            : r.mode === 'speed'
              ? 'نقطة لأول إجابة صحيحة في كل سؤال، دون إقصاء.'
              : 'لكل لاعب دور، والفائز صاحب أكبر عدد من الإجابات الصحيحة. نكمّل الدورة الأخيرة لتتساوى الأدوار.'}
        </p>
        {r.mode !== 'cup' && (
          <div className="tabs">
            {[12, 20, 24].map((n) => (
              <button
                key={n}
                disabled={!host}
                className={r.limit === n ? 'active' : ''}
                onClick={() => call('config', { mode: r.mode, limit: n })}
              >
                {n} سؤال
              </button>
            ))}
          </div>
        )}
        {r.seats.map((p) => (
          <div className="row line" key={p.id}>
            <Person p={p} />
            {r.host === p.id && <Crown size={18} />}
            <span>{!p.online ? 'انقطع الاتصال' : p.ready ? '✓ مستعد' : 'في الانتظار'}</span>
            {p.id !== u.id && host && (
              <button
                className="icon"
                aria-label={'إزالة ' + p.name}
                onClick={() => call('remove', { id: p.id })}
              >
                <X size={15} />
              </button>
            )}
          </div>
        ))}
        <div className="slots">
          {Array.from({ length: 8 - r.seats.length }, (_, i) => (
            <button className="empty" key={i} onClick={() => open('دعوة صديق')}>
              <Plus size={16} /> مكان شاغر
            </button>
          ))}
        </div>
        <div className="center">
          <button disabled={r.seats.length >= 8} onClick={() => open('دعوة صديق')}>
            <UsersRound />
            دعوة صديق
          </button>
          {host && r.seats.length < 8 && <button onClick={() => call('bot')}>إضافة بوت</button>}
          <button className="light" onClick={() => call('ready', { ready: !me.ready })}>
            {me.ready ? 'إلغاء الاستعداد' : 'مستعد'}
          </button>
          {host && (
            <button
              className="light"
              disabled={r.seats.length < 2 || !r.seats.every((p) => p.ready && p.online)}
              onClick={() => call('start')}
            >
              بدء المباراة
            </button>
          )}
        </div>
      </section>
    )
  }
  function match() {
    return (
      <>
        <div className="row">
          <h2>
            {r.state === 'done'
              ? 'النتيجة'
              : r.state === 'lobby'
                ? 'اللعب مع الأصدقاء'
                : final
                  ? 'المواجهة النهائية'
                  : modes[r.mode]}
          </h2>
          <button
            onClick={() =>
              r.state === 'done' || r.state === 'lobby' ? room('leave') : open('مغادرة المباراة')
            }
          >
            {r.state === 'done' ? 'الرئيسية' : 'مغادرة'}
          </button>
        </div>
        {r.state === 'lobby' ? (
          lobby()
        ) : (
          <>
            {r.state === 'done' ? (
              <section className="panel quiz">
                <Trophy size={45} />
                <h1>
                  {r.cancelled
                    ? 'انتهت المباراة دون نتيجة'
                    : r.winners.length > 1
                      ? 'تعادل'
                      : r.winners.includes(u.id)
                        ? 'فزت بالمباراة!'
                        : 'فاز ' + r.seats.find((p) => p.id === r.winners[0])?.name}
                </h1>
                <p>رصيدك الآن {u.points} نقطة</p>
                {host ? (
                  <button className="light" onClick={() => room('replay')}>
                    العبوا مرة أخرى
                  </button>
                ) : (
                  <p>يمكن لصاحب الغرفة بدء مباراة أخرى</p>
                )}
              </section>
            ) : (
              quiz()
            )}
            <section className="panel">
              {r.seats.map((p) => (
                <div key={p.id} className="row line">
                  <Person p={p} />
                  <small>
                    {p.out
                      ? 'خرج'
                      : r.state === 'play'
                        ? !p.online
                          ? 'انقطع الاتصال'
                          : p.answered
                            ? 'أجاب'
                            : ''
                        : r.state === 'reveal' && p.pick != null
                          ? (p.pick === q.correct ? '✓' : '×') + ' ' + (p.ms / 1000).toFixed(2) + ' ث'
                          : ''}
                  </small>
                  <b>{p.score} نقطة</b>
                </div>
              ))}
            </section>
          </>
        )}
      </>
    )
  }
  function home() {
    return (
      <>
        {r && (
          <div className="ribbon">
            <span>
              غرفة <b dir="ltr">{r.code}</b> {r.state === 'play' && ' · الوقت مستمر'}
            </span>
            <button
              className="light"
              onClick={() => {
                hide(false)
                open('')
              }}
            >
              {r.state === 'done'
                ? 'عرض النتيجة'
                : r.state === 'lobby'
                  ? 'العودة للغرفة'
                  : 'العودة للمباراة'}
            </button>
            <button
              className="bare"
              onClick={() =>
                r.state === 'lobby' || r.state === 'done' ? room('leave') : open('مغادرة المباراة')
              }
            >
              مغادرة
            </button>
          </div>
        )}

        <section className="hero">
          <div className="copy">
            <div className="eyebrow">
              <CalendarDays size={19} />
              تحدي اليوم <span className="count">3 أسئلة</span>
            </div>
            <Poem q={data.preview} />
            <button className="light daily" onClick={() => (done ? open('ترتيب اليوم') : solo('daily'))}>
              {done ? <Check /> : <Zap size={19} fill="currentColor" />}
              {done
                ? 'أكملت التحدي · ' + daily.score + '/3'
                : daily.n
                  ? 'أكمل تحدي اليوم'
                  : 'ابدأ تحدي اليوم'}
            </button>
          </div>
        </section>
        <h2>العب مع أصدقائك</h2>
        <div className="pair">
          <button className="tile" onClick={() => room('create')}>
            <span className="square">
              <Swords />
            </span>
            <span>
              إنشاء غرفة<small>اختر نمط اللعب وادعُ أصحابك</small>
            </span>
            <ChevronLeft />
          </button>
          <button className="tile" onClick={() => open('انضمام إلى غرفة')}>
            <span className="square">
              <DoorOpen />
            </span>
            <span>
              انضمام إلى غرفة<small>ادخل باستخدام كود الغرفة</small>
            </span>
            <ChevronLeft />
          </button>
        </div>
        <h2>تدريب فردي</h2>
        <div className="cats">
          {cats.map((c, i) => {
            let I = icons[i]
            return (
              <button key={c} onClick={() => solo(i === 3 ? '' : c)}>
                <I />
                {c}
              </button>
            )
          })}
        </div>
        <h2>تحديات فردية</h2>
        <div className="pair">
          <button className="tile" onClick={() => solo('بقاء')}>
            <span className="square">
              <Flame />
            </span>
            <span>
              تحدي البقاء<small>أول خطأ ينهي التحدي • أفضل نتيجة {u.best}</small>
            </span>
            <ChevronLeft />
          </button>
          <button className="tile" onClick={() => solo('دقيقة')}>
            <span className="square">
              <Clock3 />
            </span>
            <span>
              سباق الدقيقة<small>كم إجابة صحيحة في 60 ثانية؟</small>
            </span>
            <ChevronLeft />
          </button>
        </div>
        <h2>نشاطك</h2>
        <div className="cats">
          {['مراجعة الأخطاء', 'الأبيات المحفوظة', 'سجل الإجابات', 'ترتيب اليوم'].map((x, i) => {
            let I = [RotateCcw, BookMarked, History, Trophy][i]
            return (
              <button key={x} onClick={() => (i ? open(x) : solo('errors'))}>
                <I />
                {x}
              </button>
            )
          })}
        </div>
      </>
    )
  }
  function settings() {
    return (
      <>
        <button
          className="appearanceLink"
          onClick={() => {
            M('')
            edit({ ...defaults, ...data.appearance })
          }}
        >
          المظهر والثيمات
          <ChevronLeft size={19} />
        </button>
        {['تقليل الحركة', 'تكبير الأبيات', 'إخفاء زخارف الخلفية'].map((x) => (
          <label className="row line" key={x}>
            {x}
            <input
              type="checkbox"
              checked={!!prefs[x]}
              onChange={() => {
                let a = { ...prefs, [x]: !prefs[x] }
                A(a)
                localStorage.taalPrefs = JSON.stringify(a)
              }}
            />
          </label>
        ))}
      </>
    )
  }
  function modal() {
    let p = page === 'صديق' ? view : u
    if (page === 'الأصدقاء' || page === 'دعوة صديق') return friends
    if (page === 'مغادرة المباراة')
      return (
        <>
          <p>هيكمل بوت مكانك لحد نهاية المباراة.</p>
          <button onClick={() => room('leave')}>تأكيد المغادرة</button>
        </>
      )
    if (page === 'انضمام إلى غرفة')
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            room('join', {
              code: e.target.code.value.trim().replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))),
            })
          }}
        >
          <input
            autoFocus
            required
            inputMode="numeric"
            name="code"
            placeholder="كود الغرفة من 6 أرقام"
            maxLength={6}
          />
          <button className="light">انضمام</button>
        </form>
      )
    if (page === 'تعديل الملف الشخصي')
      return (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            call('profile', { name: e.target.n.value, handle: e.target.h.value }, () => open(''))
          }}
        >
          <label>
            اسم العرض
            <input name="n" defaultValue={u.name} />
          </label>
          <label>
            اسم المستخدم للدخول
            <input dir="ltr" name="h" defaultValue={u.handle} />
          </label>
          <button className="light">حفظ التعديلات</button>
        </form>
      )

    if (['إحصائياتي', 'صديق'].includes(page))
      return (
        <>
          <Person p={p} />
          <p dir="ltr">@{p.handle}</p>
          {Object.entries({
            النقاط: p.points,
            المباريات: p.games,
            الانتصارات: p.wins,
            'الإجابات الصحيحة': p.good + ' / ' + p.total,
          }).map(([k, v]) => (
            <div key={k} className="row line">
              {k}
              <b>{v}</b>
            </div>
          ))}
          {p === u && <button onClick={() => open('سجل الإجابات')}>سجل الإجابات</button>}
        </>
      )
    if (page === 'الأبيات المحفوظة' || page === 'سجل الإجابات') {
      let arr = page === 'سجل الإجابات' ? data.log : book
      return arr.length
        ? arr.map((x, i) => (
            <div className="line" key={i}>
              <Poem q={x} />
              <p>
                {x.pick !== undefined && 'إجابتك ' + (x.options[x.pick] || 'انتهى الوقت') + ' • '}الصواب{' '}
                {x.options[x.correct]}
              </p>
              <button onClick={() => save(x)}>
                {book.some((z) => z.id === x.id) ? 'إزالة من المحفوظات' : 'حفظ البيت'}
              </button>
            </div>
          ))
        : 'لا توجد عناصر بعد'
    }
    let dailyList = page === 'ترتيب اليوم',
      arr = dailyList
        ? data.board.filter((p) => p.daily != null).sort((a, b) => b.daily - a.daily)
        : page === 'إحصائيات الأصدقاء'
          ? [u, ...data.friends].sort((a, b) => b.points - a.points)
          : data.board
    return arr.length
      ? arr.map((x, i) => (
          <div className="row line" key={x.id}>
            <span>{i + 1}</span>
            <button
              className="bare"
              onClick={() => {
                V(x)
                open('صديق')
              }}
            >
              <Person p={x} />
            </button>
            <strong>{dailyList ? x.daily + '/3' : x.points}</strong>
          </div>
        ))
      : 'لم يكمل أحد التحدي بعد'
  }
  const overlay = !!draft || !!(page && page !== 'solo')
  const chosen = draft || data.appearance || defaults
  return (
    <div
      style={appearance(chosen)}
      className={
        'shell ' +
        (chosen.scene === 1 ? '' : 'illustration ') +
        (prefs['تقليل الحركة'] ? 'still ' : '') +
        (prefs['تكبير الأبيات'] ? 'big ' : '') +
        (!draft && prefs['إخفاء زخارف الخلفية'] ? 'clean' : '')
      }
      onClick={() => menu && M('')}
    >
      <header className={overlay ? 'overlayHeader' : ''} onClick={(e) => e.stopPropagation()}>
        <div inert={overlay}>
          {pop('الأصدقاء', UsersRound)}
          {pop('الإحصائيات', ChartNoAxesColumn, [
            'إحصائياتي',
            'إحصائيات الأصدقاء',
            'الترتيب العالمي',
            'ترتيب اليوم',
          ])}
        </div>
        <button className="logo" aria-label="تعال، الصفحة الرئيسية" onClick={homePage}>
          تَعَال
        </button>
        <div inert={overlay}>
          {pop('الإعدادات', Settings)}
          {pop('الملف الشخصي', UserRound, [
            'تعديل الملف الشخصي',
            'إحصائياتي',
            'الأصدقاء',
            'سجل الإجابات',
            'تسجيل الخروج',
          ])}
          <Fire v={u.streak} />
        </div>
      </header>
      <main inert={overlay} className={(r && !hidden) || page === 'solo' ? '' : 'landing'}>
        {r && !hidden ? (
          match()
        ) : page === 'solo' && s ? (
          <>
            <div className="row">
              <h2>{s.type === 'daily' ? 'تحدي اليوم' : 'تدريب فردي'}</h2>
              <button onClick={() => open('')}>الرئيسية</button>
            </div>
            {q && !(done && s.type === 'daily') ? (
              quiz()
            ) : (
              <section className="panel quiz">
                {s.type === 'daily' ? <Reward n={u.streak} /> : <Trophy />}
                <h1>
                  {s.score} / {s.type === 'daily' ? 3 : s.count}
                </h1>
                {feedback && s.type === 'daily' && (
                  <div className="feedback">
                    {selected === feedback.correct
                      ? 'إجابة صحيحة'
                      : 'الإجابة الصحيحة • ' + feedback.options[feedback.correct]}
                    <p>{feedback.explain}</p>
                  </div>
                )}
                <button onClick={() => open('')}>عودة للرئيسية</button>
              </section>
            )}
          </>
        ) : (
          home()
        )}
      </main>
      {offline && (
        <div className="disconnected" role="status">
          جارٍ استعادة الاتصال…
        </div>
      )}
      {!page && !menu && !r && !draft && data.invites.length > 0 && (
        <aside className="incoming" role="status">
          {invite(data.invites[0])}
        </aside>
      )}
      {page && page !== 'solo' && (
        <div className="shade" onClick={() => open('')}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={page}
            className="panel modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>{page}</h2>
              <button className="icon" aria-label="إغلاق" onClick={() => open('')}>
                <X />
              </button>
            </div>
            {modal()}
          </section>
        </div>
      )}
      {draft && (
        <Appearance
          a={draft}
          change={edit}
          busy={busy}
          close={() => edit(null)}
          save={() =>
            call('appearance', draft, () => {
              const next = { ...prefs, 'إخفاء زخارف الخلفية': false }
              A(next)
              edit(null)
              msg('تم حفظ المظهر')
              try {
                localStorage.taalPrefs = JSON.stringify(next)
              } catch {}
            })
          }
        />
      )}
      {error && (
        <div role="status" className="toast">
          {error}
        </div>
      )}
    </div>
  )
}
