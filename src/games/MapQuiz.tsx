import { useCallback, useMemo, useRef, useState } from 'react'
import { useContent } from '../app'
import WorldMap from '../map/WorldMap'
import { FLAG_EXCLUDE } from '../data/gen'
import { flagUrl } from '../data/load'
import type { Country } from '../data/types'
import { pickIds } from './pick'
import { answer } from '../srs/store'

const SMALL_KM2 = 25000

/**
 * "Tap the map": find a country by its name (mode "name") or by its flag (mode "flag").
 * The map has no labels. Small countries need a second tap (or Confirm) so a slip of the finger
 * doesn't count, and nothing names the country you selected until you've answered.
 */
export default function MapQuiz({ pool, length, mode = 'name', fitToPool }: { pool: Country[]; length: number; mode?: 'name' | 'flag'; fitToPool: boolean }) {
  const content = useContent()
  const usable = useMemo(() => pool.filter((c) => c.latlng && (mode === 'name' || !FLAG_EXCLUDE.has(c.iso2))), [pool, mode])
  const active = useMemo(() => new Set(usable.map((c) => c.iso2)), [usable])
  const focus = useMemo(() => (fitToPool ? usable.map((c) => c.iso2) : undefined), [usable, fitToPool])
  const kind = mode === 'flag' ? 'flagmap' : 'map'
  const [game, setGame] = useState(0)
  const targets = useMemo(
    () => pickIds(usable.map((c) => `gen:${kind}:${c.iso2}`), length || usable.length).map((id) => id.split(':')[2]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usable, game, length, kind],
  )
  const [i, setI] = useState(0)
  const [pending, setPending] = useState<string | null>(null) // selected small country waiting for confirm
  const [result, setResult] = useState<{ tapped: string; ok: boolean } | null>(null)
  const [score, setScore] = useState(0)
  const [found, setFound] = useState<Record<string, boolean>>({}) // iso -> answered right
  const [zoomNote, setZoomNote] = useState(false)
  const start = useRef(Date.now())

  const target = targets[i]
  const tc = content.byIso.get(target)

  const commit = (iso: string) => {
    const ok = iso === target
    setPending(null)
    setResult({ tapped: iso, ok })
    if (ok) setScore((s) => s + 1)
    setFound((f) => ({ ...f, [target]: ok }))
    const ms = Date.now() - start.current
    answer(`gen:${kind}:${target}`, { correct: ok, ms: ms - 1500 }, 'game:' + kind) // allow time to pan/zoom
  }

  const onTap = (iso: string) => {
    if (result || !tc) return
    setZoomNote(false)
    const c = content.byIso.get(iso)
    if (c && (c.area_km2 ?? 0) < SMALL_KM2 && pending !== iso) {
      setPending(iso)
      return
    }
    commit(iso)
  }

  const next = () => {
    setResult(null)
    setPending(null)
    setI((x) => x + 1)
    start.current = Date.now()
  }

  // In the flag game, countries you found are painted with their flag.
  const imageFill = useCallback(
    (iso: string) => (mode === 'flag' && (found[iso] || (result && iso === target)) ? flagUrl(content.byIso.get(iso)) : undefined),
    [mode, found, result, target, content],
  )
  const fill = (iso: string | undefined) => {
    if (!iso) return 'var(--land)'
    if (result && iso === result.tapped && !result.ok) return 'var(--bad)'
    if (iso in found) return found[iso] ? 'var(--good)' : 'var(--bad)'
    return 'var(--land)'
  }

  if (!tc || i >= targets.length)
    return (
      <div className="center-card">
        <div className="big-emoji">{mode === 'flag' ? '🏳️' : '🗺️'}</div>
        <h2>
          {score} / {targets.length}
        </h2>
        <p>Missed countries will come back in your reviews.</p>
        <button
          className="btn"
          onClick={() => {
            setI(0)
            setScore(0)
            setFound({})
            setResult(null)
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
      <div className={'mq-prompt' + (mode === 'flag' ? ' flag' : '')}>
        <span className="muted small">
          {i + 1} / {targets.length} · {score} right
        </span>
        {mode === 'flag' ? (
          <img key={tc.iso2} className="mq-flag" src={flagUrl(tc)} alt="Flag to find" />
        ) : (
          <div className="mq-target">Tap {tc.name}</div>
        )}
      </div>
      <WorldMap
        detail="50m"
        active={active}
        focus={focus}
        highlight={result && !result.ok ? target : pending}
        fill={fill}
        imageFill={mode === 'flag' ? imageFill : undefined}
        onTap={onTap}
        onZoomed={() => setZoomNote(true)}
      />
      <div className="mq-bar">
        {pending && !result && (
          <div className="row">
            <span>Selected. Tap it again or</span>
            <button className="btn" onClick={() => commit(pending)}>
              Confirm
            </button>
            <button className="btn ghost" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        )}
        {!pending && !result && (
          <span className="muted small">
            {zoomNote ? 'Several small countries there, so the map zoomed in. Tap again.' : 'Pinch or use + to zoom. Small countries have circles.'}
          </span>
        )}
        {result && (
          <div className="row">
            <span className={result.ok ? 'ok-text' : 'bad-text'}>
              {result.ok ? `Correct! ${tc.name}.` : `That's ${tappedName}. ${tc.name} is highlighted.`}
            </span>
            <button className="btn" onClick={next}>
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
