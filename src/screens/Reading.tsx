import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { useContent, useNav } from '../app'
import Header from '../ui/Header'
import { getKV, setKV } from '../srs/store'
import { flagUrl } from '../data/load'
import type { Reading } from '../data/types'

export const readDone = (key: string) => !!getKV<number>('read:' + key, 0)
const markRead = (key: string) => {
  if (!readDone(key)) setKV('read:' + key, Date.now())
}

export function readingMinutes(r: Reading) {
  const words = r.blocks.reduce((n, b) => n + ('p' in b ? b.p.split(/\s+/).length : 0), 0)
  return Math.max(1, Math.round(words / 220))
}

/** "**bold**" marks a fact that also has its own card. */
function rich(text: string): ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return parts.map((t, i) => (i % 2 ? <strong key={i} className="keyfact">{t}</strong> : <Fragment key={i}>{t}</Fragment>))
}

/** The written lesson for a unit: read it first, then the cards help you remember it. */
export default function ReadingScreen({ unitKey, then }: { unitKey: string; then?: boolean }) {
  const content = useContent()
  const nav = useNav()
  const u = content.units.get(unitKey)
  const r = u?.reading
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = endRef.current
    if (!el) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && markRead(unitKey))
    io.observe(el)
    return () => io.disconnect()
  }, [unitKey])

  if (!u || !r) return <Header title="Not found" />
  const country = u.country ? content.byIso.get(u.country) : undefined
  const course = content.courses.find((c) => c.id === u.courseId)
  const nCards = u.cards.filter((c) => c.type !== 'question').length
  return (
    <div className="screen">
      <Header title={u.title} />
      <div className="screen-body">
        <article className="reading">
          <div className="reading-meta">
            {course?.title} · {readingMinutes(r)} min read
          </div>
          <div className="reading-head">
            {country && <img className="reading-flag" src={flagUrl(country)} alt={`Flag of ${country.name}`} />}
            <h1>{r.title || u.title}</h1>
          </div>
          <p className="reading-tip">Read it through once. The highlighted facts become cards next, and remembering them pulls the rest of the story back with them.</p>
          {r.blocks.map((b, i) => {
            if ('h' in b) return <h2 key={i}>{b.h}</h2>
            if ('p' in b) return <p key={i}>{rich(b.p)}</p>
            return (
              <figure key={i}>
                <img src={b.img} alt={b.caption || ''} loading="lazy" />
                {(b.caption || b.credit) && (
                  <figcaption>
                    {b.caption && rich(b.caption)}
                    {b.credit && (
                      <span className="credit">
                        {' '}
                        {b.link ? (
                          <a href={b.link} target="_blank" rel="noreferrer">
                            {b.credit}
                          </a>
                        ) : (
                          b.credit
                        )}
                      </span>
                    )}
                  </figcaption>
                )}
              </figure>
            )
          })}
          {r.sources && r.sources.length > 0 && (
            <div className="reading-sources">
              Sources:{' '}
              {r.sources.map((s, i) => (
                <Fragment key={s}>
                  {i > 0 && ' · '}
                  <a href={s} target="_blank" rel="noreferrer">
                    {decodeURIComponent(s.replace(/^https?:\/\/(en\.)?/, '').replace(/^wikipedia\.org\/wiki\//, 'Wikipedia: ').replace(/_/g, ' '))}
                  </a>
                </Fragment>
              ))}
            </div>
          )}
          <div ref={endRef} className="reading-end">
            {then ? (
              <button
                className="btn wide"
                onClick={() => {
                  markRead(unitKey)
                  nav.replace({ name: 'unit', key: unitKey })
                }}
              >
                Now the {nCards} cards ›
              </button>
            ) : (
              <button
                className="btn wide"
                onClick={() => {
                  markRead(unitKey)
                  nav.pop()
                }}
              >
                Done reading
              </button>
            )}
          </div>
        </article>
      </div>
    </div>
  )
}
