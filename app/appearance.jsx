import { Check, X, RotateCcw } from 'lucide-react'
const themes = [
  ['rider', 'النقش'],
  ['clouds', 'السحاب'],
  ['desert', 'ليل الصحراء'],
  ['arches', 'الأندلس'],
]
const palettes = [
  ['الرمل', '#6F5849', '#A78B71', '#E5BF89', '#F6EBCE'],
  ['الزيتون', '#1E3B2F', '#7F8C6A', '#C8B48A', '#F5F0E6'],
  ['المريمية', '#778873', '#A1BC98', '#DCCFC0', '#FDF6ED'],
  ['الضباب', '#203545', '#537389', '#AECDE3', '#ECF5FF'],
  ['البنفسج', '#362940', '#79638A', '#C3ACD6', '#FAF1FF'],
  ['الطين', '#4C2B28', '#996051', '#E8A189', '#FFF2DE'],
]
export const defaults = { scene: 1, palette: 3, opacity: 65, carving: 10 }
export function appearance(a) {
  const [name, base, tone, highlight, paper] = palettes[a.palette]
  return {
    '--base': base,
    '--tone': tone,
    '--iv': highlight,
    '--paper': paper,
    '--artwork': 'url(/' + themes[a.scene][0] + '.webp)',
    '--strength': a.opacity / 100,
    '--etched': a.carving / 100,
  }
}
export function Appearance({ a, change, save, close, busy }) {
  return (
    <div className="appearanceBackdrop" onClick={close}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="المظهر"
        className="appearance"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row">
          <h2>المظهر</h2>
          <button className="icon" aria-label="إغلاق المظهر" onClick={close}>
            <X />
          </button>
        </div>
        <h3>الثيم</h3>
        <div className="scenes">
          {themes.map(([file, name], scene) => (
            <button key={file} aria-pressed={a.scene === scene} onClick={() => change({ ...a, scene })}>
              <span style={{ backgroundImage: 'url(/' + file + '.webp)' }} />
              {name}
              {a.scene === scene && <Check />}
            </button>
          ))}
        </div>
        <h3>ألوان الموقع</h3>
        <div className="palettes">
          {palettes.map(([name, ...swatches], palette) => (
            <button
              key={name}
              aria-pressed={a.palette === palette}
              onClick={() => change({ ...a, palette })}
            >
              {name}
              {a.palette === palette && <Check />}
              <span>
                {swatches.map((color) => (
                  <i key={color} style={{ background: color }} />
                ))}
              </span>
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
        <div className="row actions">
          <button className="light" disabled={busy} onClick={save}>
            حفظ التغييرات
          </button>
          <button className="bare" onClick={() => change(defaults)}>
            <RotateCcw size={16} />
            استعادة الافتراضي
          </button>
        </div>
      </section>
    </div>
  )
}
