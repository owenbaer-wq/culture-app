import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useContent } from '../app'
import { getCard, visible } from '../data/cards'
import QuestionView from './QuestionView'
import type { Card } from '../data/types'

/**
 * A run of questions one at a time. Wrong answers are re-asked a few cards later
 * (once per session) and the explanation is shown.
 */
export default function Session({
  ids,
  source,
  onFinish,
  finish,
  mode,
}: {
  ids: string[]
  source: string
  onFinish?: (r: { correct: number; total: number; results: boolean[] }) => void
  finish?: (r: { correct: number; total: number; results: boolean[] }) => ReactNode
  mode?: 'mcq'
}) {
  const content = useContent()
  const initial = useMemo(() => ids.map((id) => getCard(content, id)).filter((c): c is Card => !!c && visible(c)), [ids, content])
  const [queue, setQueue] = useState<Card[]>(initial)
  const [pos, setPos] = useState(0)
  const [results, setResults] = useState<boolean[]>([])
  const [reasked] = useState(() => new Set<string>())
  const [lastOk, setLastOk] = useState<boolean | null>(null)

  const card = queue[pos]
  const done = pos >= queue.length
  const firstTry = results.filter((_, i) => i < initial.length)
  const summary = { correct: firstTry.filter(Boolean).length, total: initial.length, results: firstTry }

  const finished = useRef(false)
  useEffect(() => {
    if (done && !finished.current) {
      finished.current = true
      onFinish?.(summary)
    }
  })

  if (done) {
    return <div className="session-done">{finish ? finish(summary) : <DefaultFinish {...summary} />}</div>
  }

  const next = () => {
    if (lastOk === false && !reasked.has(card.id)) {
      reasked.add(card.id)
      const q = queue.slice()
      const at = Math.min(q.length, pos + 1 + 3 + Math.floor(Math.random() * 3))
      // rebuild generated questions so the options are reshuffled
      q.splice(at, 0, getCard(content, card.id) || card)
      setQueue(q)
    }
    setLastOk(null)
    setPos(pos + 1)
  }

  return (
    <div className="session">
      <div className="progress-bar">
        <div style={{ width: `${(pos / queue.length) * 100}%` }} />
      </div>
      <div className="session-count">
        {Math.min(pos + 1, queue.length)} / {queue.length}
      </div>
      <QuestionView
        key={card.id + ':' + pos}
        card={card}
        source={source}
        mode={mode}
        onAnswered={(ok) => {
          setLastOk(ok)
          if (pos < initial.length) setResults((r) => [...r, ok])
        }}
        onUndo={() => {
          setLastOk(null)
          if (pos < initial.length) setResults((r) => r.slice(0, -1))
        }}
        onNext={next}
        nextLabel={pos + 1 >= queue.length && lastOk !== false ? 'Finish' : 'Next'}
      />
    </div>
  )
}

function DefaultFinish({ correct, total }: { correct: number; total: number }) {
  return (
    <div className="center-card">
      <div className="big-emoji">{total && correct / total >= 0.8 ? '🎉' : '💪'}</div>
      <h2>
        {correct} / {total} right
      </h2>
      <p>Everything you answered is scheduled for its next review.</p>
    </div>
  )
}
