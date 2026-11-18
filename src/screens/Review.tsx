import { useMemo, useState } from 'react'
import { useClock, useContent, useNav, useProgress } from '../app'
import { dueItems, items } from '../srs/store'
import { getCard, visible } from '../data/cards'
import Session from '../ui/Session'

export default function Review() {
  const content = useContent()
  const nav = useNav()
  useProgress()
  const now = useClock()
  const [running, setRunning] = useState<string[] | null>(null)
  const due = useMemo(
    () => dueItems(now).filter((it) => {
      const c = getCard(content, it.id)
      return c && visible(c)
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now, content, items.size, running],
  )

  if (running)
    return (
      <div className="screen">
        <header className="hdr">
          <div className="hdr-l">
            <button className="back" onClick={() => setRunning(null)}>
              ‹ Done
            </button>
          </div>
          <h1 className="hdr-t">Review</h1>
          <div className="hdr-r" />
        </header>
        <div className="screen-body">
          <Session ids={running} source="review" />
        </div>
      </div>
    )

  const nextDue = [...items.values()].map((i) => i.card.due.getTime()).filter((t) => t > now).sort((a, b) => a - b)[0]
  return (
    <div className="screen">
      <header className="hdr">
        <div className="hdr-l" />
        <h1 className="hdr-t">Review</h1>
        <div className="hdr-r" />
      </header>
      <div className="screen-body pad">
        <div className="hero-card">
          <div className="hero-num">{due.length}</div>
          <div className="hero-label">{due.length === 1 ? 'card due' : 'cards due'}</div>
          {due.length > 0 ? (
            <>
              <button className="btn big" onClick={() => setRunning(due.map((d) => d.id))}>
                Start review
              </button>
              {due.length > 25 && (
                <button className="btn ghost" onClick={() => setRunning(due.slice(0, 20).map((d) => d.id))}>
                  Just 20 for now
                </button>
              )}
            </>
          ) : (
            <p className="muted">
              {items.size === 0
                ? 'Cards you see in the feed, courses and games will show up here when they are due.'
                : `You're all caught up.${nextDue ? ' Next card due ' + relTime(nextDue - now) + '.' : ''}`}
            </p>
          )}
        </div>
        <p className="muted small">
          Reviews are scheduled with FSRS: each card comes back just before you're likely to forget it. Wrong answers come back sooner.
        </p>
        {items.size === 0 && (
          <button className="btn ghost" onClick={() => nav.setTab('feed')}>
            Go to the feed
          </button>
        )}
      </div>
    </div>
  )
}

export function relTime(ms: number) {
  const m = Math.round(ms / 60000)
  if (m < 60) return `in ${Math.max(1, m)} min`
  const h = Math.round(m / 60)
  if (h < 36) return `in ${h} h`
  return `in ${Math.round(h / 24)} days`
}
