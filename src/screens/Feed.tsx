import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useContent, useNav, useProgress } from '../app'
import { FeedEngine } from '../srs/feed'
import { getCard } from '../data/cards'
import { dueItems, getKV, introduce, setKV } from '../srs/store'
import Pager from '../ui/Pager'
import FactView from '../ui/FactView'
import QuestionView from '../ui/QuestionView'
import Sheet from '../ui/Sheet'

export default function Feed() {
  const content = useContent()
  const nav = useNav()
  useProgress()
  const [filter, setFilterState] = useState<string | null>(() => getKV<string | null>('feedFilter', null))
  const [showFilter, setShowFilter] = useState(false)
  const [, force] = useState(0)
  const engine = useMemo(() => {
    const e = new FeedEngine(content, filter)
    e.extend(10)
    return e
  }, [content, filter])
  const [idx, setIdx] = useState(0)
  const engineRef = useRef(engine)
  engineRef.current = engine

  const setFilter = (f: string | null) => {
    setFilterState(f)
    setKV('feedFilter', f)
    setShowFilter(false)
  }

  const onIndex = useCallback((i: number) => {
    setIdx(i)
    const e = engineRef.current
    e.viewed(i)
    const en = e.entries[i]
    if (en?.kind === 'fact' && en.cardId) introduce(en.cardId, 'feed')
  }, [])

  useEffect(() => {
    onIndex(0)
  }, [engine, onIndex])

  const onNearEnd = useCallback(() => {
    const e = engineRef.current
    if (e.hasEmpty) return
    e.extend(8)
    force((x) => x + 1)
  }, [])

  const due = dueItems().length
  const label = filter ? content.courses.find((c) => c.id === filter)?.title || 'Filtered' : 'Everything'

  return (
    <div className="feed">
      <div className="feed-top">
        <button className="pill" onClick={() => setShowFilter(true)}>
          {label} <span aria-hidden>▾</span>
        </button>
        {due > 0 && (
          <button className="pill accent" onClick={() => nav.setTab('review')}>
            {due} due
          </button>
        )}
      </div>
      <Pager
        key={filter || 'all'}
        count={engine.entries.length}
        keyFor={(i) => engine.entries[i].key}
        onIndex={onIndex}
        onNearEnd={onNearEnd}
        render={(i) => {
          const e = engine.entries[i]
          if (e.kind === 'milestone')
            return (
              <div className="center-card">
                <div className="big-emoji">🌱</div>
                <h2>{e.note}</h2>
                <p>That's your daily goal for new material. Reviewing is what makes it stick, but you can keep going as long as you like.</p>
                {due > 0 && (
                  <button className="btn" onClick={() => nav.setTab('review')}>
                    Review {due} due cards
                  </button>
                )}
                <p className="muted">Swipe up to continue</p>
              </div>
            )
          if (e.kind === 'empty')
            return (
              <div className="center-card">
                <div className="big-emoji">🏁</div>
                <h2>You've seen everything here</h2>
                <p>Every lesson in “{label}” is done and your reviews are caught up.</p>
                <button className="btn" onClick={() => setShowFilter(true)}>
                  Choose another topic
                </button>
              </div>
            )
          const card = e.cardId ? getCard(content, e.cardId) : null
          if (!card) return <div className="center-card muted">This card is no longer available.</div>
          if (e.kind === 'fact')
            return (
              <div className="slide-inner">
                <FactView card={card} />
                {i === 0 && idx === 0 && <div className="swipe-hint">Swipe up</div>}
              </div>
            )
          return (
            <div className="slide-inner">
              <QuestionView key={card.id + i} card={card} source="feed" onAnswered={(ok) => engine.answered(i, ok)} />
            </div>
          )
        }}
      />
      {showFilter && (
        <Sheet title="Show in feed" onClose={() => setShowFilter(false)}>
          <div className="list">
            <button className={'list-row' + (!filter ? ' sel' : '')} onClick={() => setFilter(null)}>
              Everything (mixed)
            </button>
            <div className="list-head">Countries by region</div>
            {content.courses
              .filter((c) => c.kind === 'region')
              .map((c) => (
                <button key={c.id} className={'list-row' + (filter === c.id ? ' sel' : '')} onClick={() => setFilter(c.id)}>
                  {c.title}
                </button>
              ))}
            <div className="list-head">Topics</div>
            {content.courses
              .filter((c) => c.kind === 'topic')
              .map((c) => (
                <button key={c.id} className={'list-row' + (filter === c.id ? ' sel' : '')} onClick={() => setFilter(c.id)}>
                  {c.title}
                </button>
              ))}
          </div>
        </Sheet>
      )}
    </div>
  )
}
