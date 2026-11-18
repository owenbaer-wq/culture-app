import { useMemo, useState } from 'react'
import { useContent } from '../app'
import { answer } from '../srs/store'
import { sample, shuffle } from '../util'
import type { TimelineEvent } from '../data/types'
import { pickIds } from './pick'

const ROUNDS = 5

function pickEvents(all: TimelineEvent[]): TimelineEvent[] {
  // 4 events at least 10 years apart (handoff.md §8), preferring ones due for review
  const order = pickIds(all.map((e) => `gen:tl:${e.id}`), 40).map((id) => all.find((e) => `gen:tl:${e.id}` === id)!)
  for (let tries = 0; tries < 50; tries++) {
    const out: TimelineEvent[] = [tries < 10 ? order[tries] : sample(all)]
    for (const e of shuffle(all)) {
      if (out.length >= 4) break
      // keep it guessable: within a few centuries of each other once past antiquity
      const span = Math.abs(e.year - out[0].year)
      if (out[0].year > -500 && span > 600) continue
      if (out.every((o) => Math.abs(o.year - e.year) >= 10)) out.push(e)
    }
    if (out.length === 4) return shuffle(out)
  }
  return shuffle(all).slice(0, 4)
}

export default function Timeline() {
  const content = useContent()
  const [round, setRound] = useState(0)
  const events = useMemo(() => pickEvents(content.timeline), [content, round])
  const [order, setOrder] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [score, setScore] = useState(0)
  const correctOrder = [...events].sort((a, b) => a.year - b.year).map((e) => e.id)

  const tap = (id: string) => {
    if (checked) return
    setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))
  }
  const check = () => {
    setChecked(true)
    let pts = 0
    for (const e of events) {
      const ok = order.indexOf(e.id) === correctOrder.indexOf(e.id)
      if (ok) pts++
      answer(`gen:tl:${e.id}`, { correct: ok, ms: 5000 }, 'game:timeline')
    }
    setScore((s) => s + pts)
  }
  const next = () => {
    setOrder([])
    setChecked(false)
    setRound((r) => r + 1)
  }

  if (round >= ROUNDS)
    return (
      <div className="center-card">
        <div className="big-emoji">⏳</div>
        <h2>
          {score} / {ROUNDS * 4}
        </h2>
        <p>Events you misplaced will come back in your reviews.</p>
        <button
          className="btn"
          onClick={() => {
            setScore(0)
            setRound(0)
          }}
        >
          Play again
        </button>
      </div>
    )

  const list = checked ? correctOrder.map((id) => events.find((e) => e.id === id)!) : events
  return (
    <div className="timeline pad">
      <div className="muted small">
        Round {round + 1} / {ROUNDS} · {score} points
      </div>
      <h2>{checked ? 'Correct order' : 'Tap from oldest to newest'}</h2>
      <div className="list">
        {list.map((e) => {
          const n = order.indexOf(e.id)
          const ok = checked && n === correctOrder.indexOf(e.id)
          return (
            <button key={e.id} className={'tl-row' + (checked ? (ok ? ' ok' : ' bad') : n >= 0 ? ' sel' : '')} onClick={() => tap(e.id)}>
              <span className="tl-n">{checked ? e.year_label : n >= 0 ? n + 1 : ''}</span>
              <span className="unit-main">
                <span className="unit-title">{e.title}</span>
                {checked && <span className="unit-sub">{e.description}</span>}
              </span>
            </button>
          )
        })}
      </div>
      <div className="row">
        {!checked ? (
          <button className="btn big" disabled={order.length < 4} onClick={check}>
            Check
          </button>
        ) : (
          <button className="btn big" onClick={next}>
            {round + 1 >= ROUNDS ? 'See score' : 'Next round'}
          </button>
        )}
      </div>
    </div>
  )
}
