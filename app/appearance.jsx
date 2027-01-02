import { localOnly } from './transport'
import { useState, useEffect, useRef } from 'react'
import {
  Check,
  X,
  RotateCcw,
  Sun,
  Moon,
  Palette,
  SlidersHorizontal,
  CircleHelp,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Swords,
  Flame,
  Feather,
  Sparkles,
  Clock3,
} from 'lucide-react'
const themes = [
  ['rider', 'النقش', 0],
  ['clouds', 'السحاب', 3],
  ['desert', 'ليل الصحراء', 1],
  ['arches', 'الأندلس', 4],
  ['sand', 'ورق الرمل', 6],
  ['black', 'حبر الليل', 7],
]
const palettes = [
  ['الرمل', '#E5BF89', '#83471e'],
  ['الزيتون', '#c9cf97', '#555f2b'],
  ['المريمية', '#b6d2b1', '#446049'],
  ['الضباب', '#aecde3', '#235477'],
  ['البنفسج', '#c3acd6', '#603a78'],
  ['الطين', '#e8a189', '#963f26'],
  ['العنبر', '#efbc6a', '#7f411b'],
  ['العاج', '#f1dab6', '#543523'],
  ['الفيروز', '#83d5c9', '#106357'],
  ['الرمان', '#ec9a9d', '#912740'],
]
export const preset = (scene) => ({
  scene,
  palette: themes[scene][2],
  opacity: scene >= 4 ? 100 : 75,
  carving: scene >= 4 ? 0 : 10,
})
export const defaults = preset(matchMedia('(prefers-color-scheme: dark)').matches ? 5 : 4)
export function appearance(a) {
  const [, dark, light] = palettes[a.palette]
  const day = a.scene === 4
  return {
    '--accent': day ? light : dark,
    '--strength': a.opacity / 100,
    '--etched': a.carving / 100,
    '--art': 'url(' + import.meta.env.BASE_URL + themes[a.scene][0] + '.webp)',
    '--tint': palettes[themes[a.scene][2]][1],
  }
}
function Samples({ a, change, all = false }) {
  return (
    <div className={'samples ' + (all ? 'all' : '')}>
      {(all ? [4, 5, 0, 1, 2, 3] : [4, 5]).map((scene) => {
        const [file, name] = themes[scene],
          Icon = scene === 4 ? Sun : Moon
        return (
          <button key={file} aria-pressed={a.scene === scene} onClick={() => change(preset(scene))}>
            <span
              className={'swatch s' + scene}
              style={{ backgroundImage: 'url(' + import.meta.env.BASE_URL + file + '.webp)' }}
            >
              <b>تَعَال</b>
              {a.scene === scene && <Check size={19} />}
            </span>
            <span>
              {scene >= 4 && <Icon size={16} />}
              {name}
              {scene >= 4 ? ' · ' + (scene === 4 ? 'فاتح' : 'داكن') : ''}
            </span>
          </button>
        )
      })}
    </div>
  )
}
export function FocusPanel({ title, children, close, className }) {
  const ref = useRef(null)
  useEffect(() => {
    const prev = document.activeElement,
      el = ref.current
    el.focus({ preventScroll: true })
    function keys(e) {
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll('button:enabled,input:enabled')],
        first = items[0],
        last = items.at(-1)
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
        e.preventDefault()
        last?.focus()
      }
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    el.addEventListener('keydown', keys)
    return () => {
      el.removeEventListener('keydown', keys)
      prev?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div className="veil" onClick={close}>
      <section
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={className}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </section>
    </div>
  )
}
export function Appearance({ a, change, save, close, busy, prefs, onPref, replay }) {
  const [section, tab] = useState(0)
  return (
    <FocusPanel title="الإعدادات" className="appearance" close={close}>
      <aside>
        <div className="row">
          <h2>الإعدادات</h2>
          <button className="icon" aria-label="إغلاق الإعدادات" onClick={close}>
            <X />
          </button>
        </div>
        <nav>
          <button aria-pressed={section === 0} onClick={() => tab(0)}>
            <Palette />
            شكل الموقع
          </button>
          <button aria-pressed={section === 1} onClick={() => tab(1)}>
            <SlidersHorizontal />
            القراءة والحركة
          </button>
          <button onClick={replay}>
            <CircleHelp />
            دليل الموقع
          </button>
        </nav>
      </aside>
      <div className="editor">
        <div key={section} className="editorBody">
          {section === 0 ? (
            <>
              <h2>شكل الموقع</h2>
              <p>جرّب الخلفيات واختر لون الأزرار اللي يناسبك.</p>
              <Samples a={a} change={change} all />
              <h3>اللون</h3>
              <div className="dots">
                {[6, 7, 8, 9, 0, 1, 2, 3, 4, 5].map((i) => (
                  <button
                    key={i}
                    title={palettes[i][0]}
                    aria-label={palettes[i][0]}
                    aria-pressed={a.palette === i}
                    style={{ background: palettes[i][a.scene === 4 ? 2 : 1] }}
                    onClick={() => change({ ...a, palette: i })}
                  >
                    {i === a.palette && <Check size={16} />}
                  </button>
                ))}
              </div>
              {['opacity', 'carving'].map((key, i) => (
                <label key={key} className="level">
                  <span>{i ? 'وضوح النقوش' : 'وضوح الخلفية'}</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={a[key]}
                    onChange={(e) => change({ ...a, [key]: Number(e.target.value) })}
                  />
                  <b dir="ltr">{a[key]}%</b>
                </label>
              ))}
            </>
          ) : (
            <>
              <h2>القراءة والحركة</h2>
              <p>الخيارات دي بتتطبّق فورًا على الجهاز ده.</p>
              {['تقليل الحركة', 'تكبير الأبيات', 'إخفاء زخارف الخلفية'].map((x) => (
                <label key={x} className="row line">
                  {x}
                  <input type="checkbox" checked={!!prefs[x]} onChange={() => onPref(x)} />
                </label>
              ))}
              <div className="poem sampleText">على قَدْرِ أهلِ العَزْمِ تأتي العزائِمُ</div>
            </>
          )}
        </div>
        <div className="row actions">
          <button className="light" disabled={busy} onClick={save}>
            حفظ المظهر
          </button>
          <button className="bare" onClick={() => change(defaults)}>
            <RotateCcw size={16} />
            استعادة الافتراضي
          </button>
        </div>
      </div>
    </FocusPanel>
  )
}
const steps = [
  ['أهلًا بك في تَعَال', 'اختار شكل الموقع. تقدر تغيّره في أي وقت من الإعدادات.'],
  ['ابدأ ببيت شعر', 'مع كل زيارة هتلاقي بيت جديد وشرحه. كمّل 3 أسئلة كل يوم عشان تحافظ على شعلتك.'],
  ['العب بطريقتك', 'تقدر تتدرّب لوحدك كضيف. عشان تتنافس مع أصحابك، سجّل باسم مستخدم وكلمة مرور.'],
]
export function Guide({ a, change, finish, busy, guest }) {
  const [step, move] = useState(0)
  return (
    <FocusPanel title="دليل تعال" close={() => finish('skip')} className="guide">
      <div className="row topGuide">
        <span className="stepDots">
          {steps.map((s, i) => (
            <i key={i} className={step === i ? 'on' : ''} />
          ))}
        </span>
        <button className="bare" disabled={busy} onClick={() => finish('skip')}>
          تخطّي الدليل <X size={16} />
        </button>
      </div>
      <div key={step} className="guideFrame">
        <div className="ornament">{step === 0 ? <Sparkles /> : step === 1 ? <Flame /> : <Feather />}</div>
        <h2>{steps[step][0]}</h2>
        <p>
          {step === 2 && localOnly ? 'التدريب الفردي متاح على جهازك. الغرف والحسابات تحتاج اتصالًا بخادم اللعبة.' : step === 2 && !guest
            ? 'اختار تدريب فردي أو اعمل غرفة وابعث لأصحابك دعوة أو كود الغرفة.'
            : steps[step][1]}
        </p>
        {step === 0 ? (
          <Samples a={a} change={change} />
        ) : step === 1 ? (
          <div className="guideDemo">
            <div className="poem">إذا غامرتَ في شرفٍ مَرُومِ</div>
            <div className="miniSteps">
              <span>النحو</span>
              <span>المعاني</span>
              <span>مقصد الشاعر</span>
            </div>
          </div>
        ) : (
          <div className="guideDemo split">
            <span>
              <BookOpen />
              تدريب فردي
            </span>
            <span>
              <Clock3 />
              سباق الدقيقة
            </span>
            <span>
              <Swords />
              غرف الأصدقاء
            </span>
          </div>
        )}
      </div>
      <div className="guideBottom">
        {step > 0 && (
          <button className="icon" aria-label="السابق" onClick={() => move(step - 1)}>
            <ArrowRight />
          </button>
        )}
        <button
          disabled={busy}
          className="light"
          onClick={() => (step === 2 ? finish('play') : move(step + 1))}
        >
          {step !== 2 ? 'التالي' : guest ? 'متابعة كضيف' : 'ابدأ اللعب'}
          <ArrowLeft size={18} />
        </button>
        {step === 2 && guest && !localOnly && (
          <button className="bare" disabled={busy} onClick={() => finish('auth')}>
            تسجيل الدخول
          </button>
        )}
      </div>
    </FocusPanel>
  )
}
