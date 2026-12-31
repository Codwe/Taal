import { ArrowLeft, BookOpen, ArrowUpLeft, Feather } from 'lucide-react'
import { useRef, useEffect } from 'react'

export function Scene({ i, title, sub, count, onClick, action = 'ابدأ' }) {
  const light = useRef(null)
  const cursor = useRef({ frame: 0 })
  useEffect(() => () => cancelAnimationFrame(cursor.current.frame), [])
  function follow({ currentTarget: el, pointerType, clientX, clientY }) {
    if (pointerType === 'touch' || !light.current) return
    const c = cursor.current
    c.x = clientX
    c.y = clientY
    if (c.frame) return
    c.frame = requestAnimationFrame(() => {
      c.frame = 0
      if (!light.current || !light.current.offsetWidth) return
      const box = el.getBoundingClientRect()
      light.current.style.transform =
        'translate3d(' + (c.x - box.left) + 'px,' + (c.y - box.top) + 'px,0)'
    })
  }
  return (
    <button
      className={'deck art' + i}
      style={{ '--i': i, '--card': 'url(/panel' + i + '.webp)' }}
      onClick={onClick}
      onPointerEnter={follow}
      onPointerMove={follow}
    >
      <span className="sceneSky" aria-hidden="true" />
      <b>{title}</b>
      <span className="deckInfo">
        <small>{count}</small>
        <strong>{sub}</strong>
        <span className="startLine">
          {action}
          <ArrowLeft size={22} strokeWidth={1.35} />
        </span>
      </span>
      <span className="spot" ref={light} aria-hidden="true" />
    </button>
  )
}
export function Verse({ line }) {
  if (!line) return null
  return (
    <article className="literature">
      <div className="stanza">
        <div className="byline">
          <span>
            <Feather size={17} /> بيت اليوم
          </span>
          <i />
          قال {line.poet}
        </div>
        <blockquote
          style={{
            '--size':
              Math.max(...[line.a, line.b].map((t) => t.replace(/[ً-ْٰ]/g, '').length)) > 34
                ? '6.2cqw'
                : '7.45cqw',
          }}
        >
          <div>{line.a}</div>
          <div>{line.b}</div>
        </blockquote>
      </div>
      <div className="reading">
        <div className="readLabel">
          <span>
            <BookOpen size={16} />
            شرح البيت
          </span>
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={'https://www.aldiwan.net/poem' + line.id + '.html'}
          >
            القصيدة في الديوان <ArrowUpLeft size={15} />
          </a>
        </div>
        <p>{line.meaning}</p>
        {line.gloss && <div className="gloss">{line.gloss}</div>}
        {line.id !== 20938 && (
          <details>
            <summary>شرح آلي قابل للخطأ</summary>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://huggingface.co/datasets/tahaalselwii/arabic-poetry-verses-and-explanations"
            >
              شروح tahaalselwii
            </a>{' '}
            بتصرّف تحت رخصة{' '}
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://creativecommons.org/licenses/by/4.0/"
            >
              CC BY 4.0
            </a>
          </details>
        )}
      </div>
    </article>
  )
}
