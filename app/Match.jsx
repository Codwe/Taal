import { request } from './transport'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Trophy,
  Timer,
  Zap,
  Repeat2,
  SlidersHorizontal,
  MessageCircle,
  Send,
  Crown,
  EyeOff,
  Bot,
  Minus,
  Plus,
} from 'lucide-react'

export const modes = { cup: 'البطولة', speed: 'السرعة', normal: 'بالتناوب' }
const topics = {
  meaning: ['مقصد الشاعر', 'ما الذي أراده الشاعر؟', 2],
  word: ['معنى كلمة', 'كلمة واحدة من السياق', 1],
  grammar: ['الإعراب', 'أعرب كلمة من البيت', 0],
  all: ['كل الأقسام', 'مزيج من الأقسام الثلاثة', 3],
}
const details = {
  cup: [Trophy, 'تصفية كل جولتين ثم نهائي سرعة'],
  speed: [Zap, 'أول اختيار يقفل السؤال. الصح يكسب نقطة والغلط يخصم نقطتين'],
  normal: [Repeat2, 'سؤال لكل لاعب بالدور'],
}
function Numbers({ label, unit, value, set, min, max, presets }) {
  return (
    <div className="dial">
      <div className="row">
        <b>{label}</b>
        <div className="stepper" dir="ltr">
          <button type="button" aria-label={'تقليل ' + label} onClick={() => set(Math.max(min, +value - 1))}>
            <Minus size={15} />
          </button>
          <input
            type="number"
            required
            aria-label={label}
            min={min}
            max={max}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
          <button type="button" aria-label={'زيادة ' + label} onClick={() => set(Math.min(max, +value + 1))}>
            <Plus size={15} />
          </button>
        </div>
      </div>
      <div className="quick">
        {presets.map((n) => (
          <button key={n} type="button" aria-pressed={+value === n} onClick={() => set(n)}>
            {n}
          </button>
        ))}
      </div>
      <small>
        من {min} إلى {max} {unit}
      </small>
    </div>
  )
}
export function Setup({ room, busy, submit }) {
  const [topic, T] = useState(room?.topic || 'all'),
    [second, S] = useState(!!room)
  const [mode, M] = useState(room?.mode || 'normal'),
    [seconds, D] = useState(room?.seconds || 20),
    [limit, L] = useState(room?.limit || 12),
    [penalty, P] = useState(!!room?.penalty)
  const n = room?.seats.length || 0
  if (!second)
    return (
      <div className="pickTopic">
        <p>في أي قسم تحبّوا تتنافسوا؟</p>
        <div>
          {Object.entries(topics).map(([k, [title, sub, img]]) => (
            <button
              key={k}
              onClick={() => {
                T(k)
                S(true)
              }}
            >
              <img src={import.meta.env.BASE_URL + 'panel' + img + '.webp'} alt="" />
              <b>{title}</b>
              <small>{sub}</small>
              <ArrowLeft size={18} />
            </button>
          ))}
        </div>
      </div>
    )
  return (
    <form
      className="roomSetup"
      onSubmit={(e) => {
        e.preventDefault()
        submit({
          topic,
          mode,
          seconds: +seconds,
          limit: mode === 'cup' ? 12 : +limit,
          penalty: mode === 'normal' && penalty,
        })
      }}
    >
      <button type="button" className="sectionBack" onClick={() => S(false)}>
        <ArrowRight size={17} />
        {topics[topic][0]}
        <small>تغيير القسم</small>
      </button>
      <div className="modePick">
        {Object.entries(modes).map(([k, name]) => {
          const [Icon] = details[k]
          return (
            <button type="button" key={k} aria-pressed={k === mode} onClick={() => M(k)}>
              <Icon size={22} />
              {name}
            </button>
          )
        })}
      </div>
      <p>
        {details[mode][1]}
        {mode === 'cup'
          ? '، والتعادل يُحسم بسؤال إضافي.'
          : mode === 'normal'
            ? '، ونكمّل آخر دورة لتتساوى الأدوار.'
            : '.'}
      </p>
      <Numbers
        label="وقت السؤال"
        min={5}
        max={120}
        unit="ثانية"
        value={seconds}
        set={D}
        presets={[5, 10, 15, 20, 30, 45, 60, 90, 120]}
      />
      {mode !== 'cup' && (
        <>
          <Numbers
            label="عدد الأسئلة"
            min={3}
            max={200}
            unit="سؤال"
            value={limit}
            set={L}
            presets={[6, 12, 20, 24, 30, 50, 75, 100, 200]}
          />
          {mode === 'normal' && n >= 2 && +limit % n !== 0 && (
            <small>
              مع {n} لاعبين ستكتمل الأدوار عند السؤال {Math.ceil(+limit / n) * n}.
            </small>
          )}
          {mode === 'normal' && (
            <label className="penalty">
              <input type="checkbox" checked={penalty} onChange={(e) => P(e.target.checked)} />
              خصم نقطة من رصيد المباراة عند الخطأ
            </label>
          )}
        </>
      )}
      <button className="light" disabled={busy}>
        {room ? 'حفظ الإعدادات' : 'إنشاء الغرفة'} <ArrowLeft size={19} />
      </button>
    </form>
  )
}
export function Rules({ room: r, edit }) {
  const n = r.seats.length
  return (
    <div className="gameRules">
      <div className="row">
        <b>
          {topics[r.topic || 'all'][0]} · {modes[r.mode]}
        </b>
        {edit && (
          <button onClick={edit}>
            <SlidersHorizontal size={16} />
            تعديل
          </button>
        )}
      </div>
      <div className="ruleTime">
        <Timer size={16} />
        {r.seconds || 20} ثانية للسؤال <span>·</span>
        {r.mode === 'cup'
          ? 'تصفية كل جولتين'
          : (r.mode === 'normal' ? Math.ceil(r.limit / n) * n : r.limit) + ' سؤال'}
        {r.mode === 'speed' ? ' · الخطأ يخصم نقطتين' : r.penalty ? ' · الخطأ يخصم نقطة' : ''}
      </div>
      <small>
        {r.mode === 'cup'
          ? 'يخرج الأقل نقاطًا، وعند التعادل نلعب سؤالًا فاصلًا. النهائي للأسرع بإجابة صحيحة.'
          : r.mode === 'normal'
            ? 'لكل لاعب عدد متساوٍ من الأدوار، ونُكمل الدورة الأخيرة تلقائيًا.'
            : 'أول اختيار يقفل السؤال على الكل. الصح يكسب نقطة، والنتيجة بتظهر لثانيتين.'}
      </small>
    </div>
  )
}

function Tile({ p, r, index, me, active }) {
  const el = useRef(),
    old = useRef(null)
  useLayoutEffect(() => {
    const node = el.current
    const current = node.getBoundingClientRect(),
      last = old.current
    const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches || node.closest('.still')
    old.current = current
    let motion
    if (last && !reduce() && node.animate) {
      const x = last.left - current.left,
        y = last.top - current.top
      if (Math.abs(x) + Math.abs(y) > 3)
        motion = node.animate(
          [
            { transform: 'translate(' + x + 'px,' + y + 'px)' },
            {
              transform:
                'translate(' +
                x * 0.6 +
                'px,' +
                (y * 0.6 - 22) +
                'px) rotate(' +
                (active ? '-4' : '4') +
                'deg) scale(1.07)',
              offset: 0.36,
            },
            { transform: 'translate(0,0)' },
          ],
          { duration: 650, easing: 'cubic-bezier(.22,.7,.22,1)' },
        )
    }
    const measure = () => {
      if (!motion || motion.playState !== 'running') old.current = node.getBoundingClientRect()
    }
    window.addEventListener('resize', measure)
    return () => {
      motion?.cancel()
      window.removeEventListener('resize', measure)
    }
  }, [active, r.turn, r.index, r.state])
  const judged = r.state === 'reveal' && r.eligible.includes(p.id)
  const right = judged && p.pick === r.q.correct
  const note = p.out
    ? 'خرج'
    : !p.online
      ? 'غير متصل'
      : judged
        ? p.pick == null
          ? 'انتهى الوقت'
          : right
            ? 'صح'
            : 'خطأ'
        : p.answered
          ? 'أجاب'
          : active
            ? p.id === me
              ? 'دورك'
              : 'يجيب الآن'
            : p.id === me
              ? 'أنت'
              : ''
  return (
    <div
      ref={el}
      className={
        'playerTile glass ' +
        (active ? 'lifted ' : '') +
        (p.out ? 'gone ' : '') +
        (judged ? (right ? 'good' : 'miss') : '')
      }
      style={{ '--h': (index * 67 + 28) % 360 }}
    >
      <span className="tileScore" dir="ltr">
        {p.score}
      </span>
      <div className="tileFace">
        {p.bot ? <Bot size={25} /> : p.name[0]}
        {p.id === r.host && <Crown size={14} />}
      </div>
      <b title={p.name}>{p.name.replace(' (بوت)', '')}</b>
      <small>{note}</small>
      {judged && (
        <span key={r.questionKey} className="verdict" dir="ltr">
          {right ? <Check size={14} /> : <X size={14} />}
          {p.delta > 0 ? '+1' : p.delta < 0 ? '−' + Math.abs(p.delta) : ''}
        </span>
      )}
    </div>
  )
}

export function Arena({ room: r, id, children }) {
  const [masked, mask] = useState(document.hidden)
  useEffect(() => {
    const check = () => mask(document.hidden)
    const hide = () => mask(true)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('blur', hide)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('blur', hide)
      window.removeEventListener('focus', check)
    }
  }, [])
  const block = (e) => e.preventDefault()
  const [mounted, enter] = useState(false)
  const card = useRef(),
    priorTop = useRef(null)
  useEffect(() => {
    const t = requestAnimationFrame(() => enter(true))
    return () => cancelAnimationFrame(t)
  }, [])
  const onTurn = mounted && r.turn && r.state === 'play'
  useLayoutEffect(() => {
    const el = card.current
    const y = el.offsetTop
    const shift = priorTop.current == null ? 0 : priorTop.current - y
    priorTop.current = y
    if (
      shift &&
      el.animate &&
      !el.closest('.still') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const motion = el.animate([{ transform: 'translateY(' + shift + 'px)' }, { transform: 'none' }], {
        duration: 520,
        easing: 'cubic-bezier(.2,.72,.22,1)',
      })
      return () => motion.cancel()
    }
  }, [onTurn, r.seats.length])
  return (
    <div className={'arena ' + (onTurn ? 'hasTurn ' : '') + (r.seats.length >= 6 ? 'many' : '')}>
      <div className="rail" aria-label="اللاعبون">
        {r.seats.map((p, i) => (
          <Tile key={p.id} p={p} index={i} r={r} active={!!onTurn && r.turn === p.id} me={id} />
        ))}
      </div>
      <div
        ref={card}
        className={'protected ' + (masked ? 'masked' : '')}
        onCopy={block}
        onCut={block}
        onDragStart={block}
        onContextMenu={block}
      >
        {children}
        {masked && (
          <button onClick={() => mask(false)}>
            <EyeOff size={20} />
            عودة للسؤال
          </button>
        )}
      </div>
    </div>
  )
}

export function Chat({ code, id, report, chatId }) {
  const [expanded, toggle] = useState(false),
    [items, set] = useState([]),
    [unread, count] = useState(0),
    [sending, send] = useState(false)
  const input = useRef(),
    log = useRef(),
    shown = useRef(false)
  const post = async (op, text) => {
    const response = await request({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, text, code, player: id }),
      signal: AbortSignal.timeout(6000),
    })
    const result = await response.json()
    if (!response.ok) throw Error(result.error || 'تعذّر إرسال الرسالة')
    return result
  }
  function merge(messages) {
    set((prev) =>
      [...new Map([...messages, ...prev].map((m) => [m.id, m])).values()]
        .sort((a, b) => a.at - b.at)
        .slice(-40),
    )
  }
  useEffect(() => {
    let mounted = true
    const receive = (e) => {
      if (e.detail.code === code && e.detail.chatId === chatId) {
        merge([e.detail])
        if (!shown.current && e.detail.author !== id) count((n) => n + 1)
      }
    }
    const sync = () =>
      post('chatHistory')
        .then((d) => {
          if (mounted) merge(d.items)
        })
        .catch(() => {})
    window.addEventListener('taal-chat', receive)
    window.addEventListener('taal-connected', sync)
    sync()
    const timer = setInterval(() => {
      if (shown.current && !document.hidden) sync()
    }, 12000)
    return () => {
      mounted = false
      clearInterval(timer)
      window.removeEventListener('taal-chat', receive)
      window.removeEventListener('taal-connected', sync)
    }
  }, [code, id, chatId])
  useEffect(() => {
    if (expanded && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [items, expanded])
  const open = (v) => {
    shown.current = v
    toggle(v)
    count(0)
  }
  return (
    <div className="chatDock">
      <button
        className="chatButton"
        aria-label="دردشة المباراة"
        aria-expanded={expanded}
        onClick={() => open(!expanded)}
      >
        <MessageCircle size={19} />
        <span>الدردشة</span>
        {unread > 0 && <b>{unread}</b>}
      </button>
      {expanded && (
        <section
          className="chatBox"
          onKeyDown={(e) => {
            if (e.key === 'Escape') open(false)
          }}
        >
          <div className="row">
            <b>دردشة المباراة</b>
            <button className="icon" aria-label="إغلاق الدردشة" onClick={() => open(false)}>
              <X />
            </button>
          </div>
          <div className="chatLog" role="log" ref={log}>
            {!items.length && <small>هنا رسائل لاعبي الغرفة. تختفي بعد المباراة.</small>}
            {items.map((m) => (
              <div key={m.id} className={m.author === id ? 'mine' : ''}>
                <b>{m.author === id ? 'أنت' : m.name}</b>
                <div dir="auto">{m.text}</div>
              </div>
            ))}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const box = input.current,
                text = box.value.trim()
              if (sending || !text) return
              send(true)
              try {
                const d = await post('chat', text)
                merge([d.item])
                if (box.value.trim() === text) box.value = ''
                box.focus()
              } catch (err) {
                report(err.name === 'Error' ? err.message : 'تعذّر إرسال الرسالة')
              } finally {
                send(false)
              }
            }}
          >
            <input
              maxLength={180}
              ref={input}
              aria-label="رسالتك"
              placeholder="اكتب رسالة…"
              autoComplete="off"
              dir="auto"
            />
            <button className="light" aria-label="إرسال" disabled={sending}>
              <Send size={18} />
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
