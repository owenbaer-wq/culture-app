import { useMemo, useRef, useState } from 'react'
import { useContent } from '../app'
import WorldMap from '../map/WorldMap'
import { quizPool } from '../data/gen'
import { pickIds } from './pick'
import { answer } from '../srs/store'

const ROUNDS = 10
const SMALL_KM2 = 25000

export default function MapQuiz({ region }: { region?: string }) {
  const content = useContent()
  const pool = useMemo(() => quizPool(content, region).filter((c) => c.latlng), [content, region])
  const active = useMemo(() => new Set(pool.map((c) => c.iso2)), [pool])
  const focus = useMemo(() => (region ? pool.map((c) => c.iso2) : undefined), [pool, region])
  const [game, setGame] = useState(0)
  const targets = useMemo(() => pickIds(pool.map((c) => `gen:map:${c.iso2}`), ROUNDS).map((id) => id.split(':')[2]), [pool, game])
  const [i, setI] = useState(0)
  const [pending, setPending] = useState<string | null>(null) // small-country confirm step
  const [result, setResult] = useState<{ tapped: string; ok: boolean } | null>(null)
  const [score, setScore] = useState(0)
  const [colors, setColors] = useState<Record<string, string>>({})
  const start = useRef(Date.now())

  const target = targets[i]
  const tc = content.byIso.get(target)

  const commit = (iso: string) => {
    const ok = iso === target
    setPending(null)
    setResult({ tapped: iso, ok })
    if (ok) setScore((s) => s + 1)
    setColors((c) => ({ ...c, [target]: ok ? 'var(--good)' : 'var(--bad)' }))
    const ms = Date.now() - start.current
    answer(`gen:map:${target}`, { correct: ok, ms: ms - 1500 }, 'game:map') // allow time to pan/zoom
  }

  const onTap = (iso: string) => {
    if (result || !tc) return
    const c = content.byIso.get(iso)
    if (c && (c.area_km2 ?? 0) < SMALL_KM2 && pending !== iso) {
      setPending(iso)
      return
    }
    commit(iso)
  }

  const next = () => {
    setResult(null)
    setI((x) => x + 1)
    start.current = Date.now()
  }

  if (!tc || i >= targets.length)
    return (
      <div className="center-card">
        <div className="big-emoji">🗺️</div>
        <h2>
          {score} / {targets.length}
        </h2>
        <p>Missed countries will come back in your reviews.</p>
        <button
          className="btn"
          onClick={() => {
            setI(0)
            setScore(0)
            setColors({})
            setGame((g) => g + 1)
          }}
        >
          Play again
        </button>
      </div>
    )

  const tappedName = result ? content.byIso.get(result.tapped)?.name : ''
  return (
    <div className="mapquiz">
      <div className="mq-prompt">
        <span className="muted small">
          {i + 1} / {targets.length}
        </span>
        <div className="mq-target">Tap {tc.name}</div>
      </div>
      <WorldMap
        detail="50m"
        active={active}
        focus={focus}
        highlight={result && !result.ok ? target : pending}
        fill={(iso) => (iso && colors[iso]) || (iso && result && iso === result.tapped && !result.ok ? 'var(--bad)' : 'var(--land)')}
        onTap={onTap}
      />
      <div className="mq-bar">
        {pending && !result && (
          <div className="row">
            <span>{content.byIso.get(pending)?.name}?</span>
            <button className="btn" onClick={() => commit(pending)}>
              Confirm
            </button>
            <button className="btn ghost" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        )}
        {!pending && !result && <span className="muted small">Pinch or use + to zoom. Small countries have circles.</span>}
        {result && (
          <div className="row">
            <span className={result.ok ? 'ok-text' : 'bad-text'}>{result.ok ? 'Correct!' : `That's ${tappedName}. ${tc.name} is highlighted.`}</span>
            <button className="btn" onClick={next}>
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
