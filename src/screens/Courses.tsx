import { useCallback, useMemo, useState } from 'react'
import { useContent, useNav, useProgress } from '../app'
import { unitProgress, visible } from '../data/cards'
import type { Course } from '../data/types'
import Header from '../ui/Header'
import Pager from '../ui/Pager'
import FactView from '../ui/FactView'
import QuestionView from '../ui/QuestionView'
import { introduce } from '../srs/store'
import { flagUrl } from '../data/load'
import { readDone } from './Reading'

const TOPIC_ICON: Record<string, string> = {
  'world-history': '🌍',
  empires: '👑',
  wars: '⚔️',
  religions: '🕊️',
  philosophy: '💭',
  'art-history': '🎨',
  'music-history': '🎼',
  'science-history': '🔭',
  'international-organizations': '🏛️',
  economics: '📈',
  geopolitics: '🧭',
}
const REGION_ICON: Record<string, string> = { africa: '🌍', americas: '🌎', asia: '🌏', europe: '🏰', oceania: '🏝️' }
export const courseIcon = (c: Course) => (c.kind === 'region' ? REGION_ICON[c.id.slice(10)] : TOPIC_ICON[c.id]) || '📘'

function courseProgress(c: Course) {
  let seen = 0
  let total = 0
  for (const u of c.units) {
    const p = unitProgress(u)
    seen += p.factsSeen + p.qsDone
    total += p.facts + p.qs
  }
  return total ? seen / total : 0
}

export function Courses() {
  const content = useContent()
  const nav = useNav()
  useProgress()
  const groups: [string, Course[]][] = [
    ['Countries', content.courses.filter((c) => c.kind === 'region')],
    ['Topics', content.courses.filter((c) => c.kind === 'topic')],
  ]
  return (
    <div className="screen">
      <Header title="Courses" back={false} />
      <div className="screen-body pad">
        {groups.map(([g, cs]) => (
          <div key={g}>
            <div className="list-head">{g}</div>
            <div className="grid2">
              {cs.map((c) => {
                const p = courseProgress(c)
                return (
                  <button key={c.id} className="tile" onClick={() => nav.push({ name: 'course', id: c.id })}>
                    <div className="tile-icon">{courseIcon(c)}</div>
                    <div className="tile-title">{c.title}</div>
                    <div className="tile-sub">{c.units.length} {c.kind === 'region' ? 'countries' : 'units'}</div>
                    <Bar pct={p} />
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Bar({ pct }: { pct: number }) {
  return (
    <div className="bar">
      <div style={{ width: `${Math.round(pct * 100)}%` }} />
    </div>
  )
}

export function CourseScreen({ id }: { id: string }) {
  const content = useContent()
  const nav = useNav()
  useProgress()
  const c = content.courses.find((x) => x.id === id)
  const [q, setQ] = useState('')
  if (!c) return <Header title="Not found" />
  const units = c.units.filter((u) => !q || u.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="screen">
      <Header title={c.title} />
      <div className="screen-body pad">
        {c.description && <p className="muted">{c.description}</p>}
        {c.units.length > 12 && <input className="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />}
        <div className="list">
          {units.map((u) => {
            const p = unitProgress(u)
            const ctry = u.country ? content.byIso.get(u.country) : undefined
            return (
              <button
                key={u.key}
                className="unit-row"
                onClick={() => nav.push(u.reading && !readDone(u.key) ? { name: 'reading', key: u.key, then: true } : { name: 'unit', key: u.key })}
              >
                {ctry ? <img className="unit-flag" src={flagUrl(ctry)} alt="" loading="lazy" /> : <div className="unit-num">{u.order + 1}</div>}
                <div className="unit-main">
                  <div className="unit-title">{u.title}</div>
                  <div className="unit-sub">
                    {u.reading ? (readDone(u.key) ? '📖 Read · ' : '📖 Story · ') : ''}
                    {p.done ? 'Done ✓' : `${p.factsSeen}/${p.facts} cards · ${p.qsDone}/${p.qs} questions`}
                  </div>
                  <Bar pct={p.pct} />
                </div>
                <span className="chev">›</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function UnitPlayer({ unitKey }: { unitKey: string }) {
  const content = useContent()
  const nav = useNav()
  const u = content.units.get(unitKey)
  const cards = useMemo(() => (u ? u.cards.filter(visible) : []), [u])
  const facts = cards.filter((c) => c.type !== 'question')
  const qs = cards.filter((c) => c.type === 'question')
  const [answered, setAnswered] = useState(0)
  const [correct, setCorrect] = useState(0)
  const onIndex = useCallback(
    (i: number) => {
      const c = cards[i]
      if (c && c.type !== 'question') introduce(c.id, 'course')
    },
    [cards],
  )
  if (!u) return <Header title="Not found" />
  const count = cards.length + 1
  return (
    <div className="screen">
      <Header
        title={u.title}
        right={
          u.reading ? (
            <button className="link" onClick={() => nav.push({ name: 'reading', key: u.key })}>
              📖 Story
            </button>
          ) : u.country ? (
            <button className="link" onClick={() => nav.push({ name: 'country', iso: u.country! })}>
              Country
            </button>
          ) : undefined
        }
      />
      <div className="screen-body">
        <Pager
          count={count}
          keyFor={(i) => cards[i]?.id || 'end'}
          onIndex={onIndex}
          render={(i) => {
            const c = cards[i]
            if (!c)
              return (
                <div className="center-card">
                  <div className="big-emoji">✅</div>
                  <h2>{u.title}: done</h2>
                  {qs.length > 0 && (
                    <p>
                      {correct} of {answered} recall questions right. They're now in your reviews.
                    </p>
                  )}
                  <button className="btn" onClick={nav.pop}>
                    Back to the course
                  </button>
                </div>
              )
            if (c.type !== 'question')
              return (
                <div className="slide-inner">
                  <FactView card={c} index={i + 1} total={facts.length} storyLink={false} />
                  {i === 0 && <div className="swipe-hint">Swipe up</div>}
                </div>
              )
            return (
              <div className="slide-inner">
                {i === facts.length && <div className="section-flag">Recall questions</div>}
                <QuestionView
                  key={c.id}
                  card={c}
                  source="course"
                  mode="mcq"
                  onAnswered={(ok) => {
                    setAnswered((a) => a + 1)
                    if (ok) setCorrect((x) => x + 1)
                  }}
                />
              </div>
            )
          }}
        />
      </div>
    </div>
  )
}
