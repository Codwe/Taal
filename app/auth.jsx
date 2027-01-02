import { request, apiOrigin, localOnly } from './transport'
import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react'
import { FocusPanel } from './appearance'
export function Auth({ refresh, theme, close, reason }) {
  const [create, setCreate] = useState(false),
    [show, Show] = useState(false),
    [message, report] = useState(''),
    [sending, send] = useState(false)
  if (localOnly)
    return (
      <FocusPanel className="welcome" title="التدريب الفردي" close={close}>
        <p>تقدّمك في التدريب محفوظ على هذا الجهاز فقط. الحسابات والغرف والترتيب تحتاج اتصالًا بخادم اللعبة.</p>
        {apiOrigin && (
          <a style={{ color: 'inherit' }} href={apiOrigin}>
            افتح موقع اللعب مباشرة
          </a>
        )}
        <button className="light" onClick={close}>
          رجوع
        </button>
      </FocusPanel>
    )
  async function submit(e) {
    e.preventDefault()
    if (sending) return
    const form = new FormData(e.currentTarget)
    send(true)
    report('')
    try {
      const r = await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: create ? 'register' : 'login',
          theme,
          username: form.get('username'),
          password: form.get('password'),
        }),
        signal: AbortSignal.timeout(15000),
      })
      const d = await r.json()
      if (r.ok) {
        if (apiOrigin) {
          const check = await request({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ op: 'sync' }),
            signal: AbortSignal.timeout(9000),
          })
          if (!check.ok) return report('تعذّر حفظ الجلسة. افتح موقع اللعب مباشرة.')
        }
        refresh()
        return
      }
      report(d.error)
    } catch {
      report('تعذّر الاتصال بالسيرفر، حاول من جديد')
    } finally {
      send(false)
    }
  }
  return (
    <FocusPanel className="welcome" title="حساب تعال" close={close}>
      {apiOrigin && (
        <a style={{ color: 'inherit' }} href={apiOrigin}>
          افتح موقع اللعب مباشرة
        </a>
      )}
      <button className="icon exitAuth" aria-label="إغلاق" onClick={close}>
        ×
      </button>
      <div className="brand">تَعَال</div>
      <p>
        {reason === 'حسابي'
          ? 'سجّل دخولك أو أنشئ حسابًا جديدًا'
          : 'سجّل الدخول عشان تقدر تشارك في المنافسات وتلعب مع أصحابك.'}
      </p>
      <div className="switch">
        {['تسجيل الدخول', 'إنشاء حساب'].map((label, i) => (
          <button
            key={label}
            aria-pressed={create === !!i}
            disabled={sending}
            onClick={() => {
              report('')
              setCreate(!!i)
              Show(false)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit}>
        <label htmlFor="username">اسم المستخدم</label>
        <div className="field">
          <UserRound />
          <input
            id="username"
            name="username"
            autoComplete="username"
            dir="auto"
            required
            minLength={3}
            maxLength={18}
            placeholder="اكتب اسم المستخدم"
          />
        </div>
        {create && <small>من 3 إلى 18 حرفًا عربيًا أو إنجليزيًا أو رقمًا أو _</small>}
        <label htmlFor="password">كلمة المرور</label>
        <div className="field">
          <LockKeyhole />
          <input
            type={show ? 'text' : 'password'}
            id="password"
            dir="auto"
            name="password"
            minLength={8}
            maxLength={128}
            autoComplete={create ? 'new-password' : 'current-password'}
            required
            placeholder={create ? '8 أحرف على الأقل' : 'اكتب كلمة المرور'}
          />
          <button
            type="button"
            className="icon"
            aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            onClick={() => Show(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </div>
        {message && <div role="alert">{message}</div>}
        <button className="light" type="submit" disabled={sending}>
          {sending ? 'لحظة من فضلك…' : create ? 'إنشاء حساب واللعب' : 'دخول'}
          <ArrowLeft size={21} />
        </button>
      </form>
      <button className="bare" onClick={close}>
        متابعة كضيف
      </button>
    </FocusPanel>
  )
}
