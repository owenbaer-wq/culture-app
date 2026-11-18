import { useMemo, useState } from 'react'
import { useContent } from '../app'
import { METRICS, quizPool, type MetricKey } from '../data/gen'
import { answer } from '../srs/store'
import { flagUrl } from '../data/load'
import { sample } from '../util'
import type { Country } from '../data/types'

/** Higher or lower: is B's value higher or lower than A's? Pairs always differ by more than 1.3×. */
export default function HigherLower() {
  const content = useContent()
  const [metric, setMetric] = useState<MetricKey>('pop')
  const m = METRICS[metric]
  const pool = useMemo(() => quizPool(content).filter((c) => (c[m.key] as number | null)), [content, m])
  const val = (c: Country) => c[m.key] as number
  const pickNext = (a: Country): Country => {
    for (let k = 0; k < 200; k++) {
      const b = sample(pool)
      const r = val(a) / val(b)
      if (b !== a && (r > 1.3 || r < 1 / 1.3) && r < 30 && r > 1 / 30) return b
    }
    return sample(pool.filter((b) => b !== a))
  }
  const [a, setA] = useState<Country>(() => sample(pool))
  const [b, setB] = useState<Country>(() => pickNext(a))
  const [res, setRes] = useState<boolean | null>(null)
  const [streak, setStreak] = useState(0)
  const best = Number(localStorageGet('hl-best-' + metric) || 0)

  const reset = (mk: MetricKey) => {
    setMetric(mk)
    const mm = METRICS[mk]
    const p = quizPool(content).filter((c) => c[mm.key] as number | null)
    const na = sample(p)
    setA(na)
    let nb = sample(p)
    while (nb === na) nb = sample(p)
    setB(nb)
    setRes(null)
    setStreak(0)
  }

  const guess = (higher: boolean) => {
    if (res !== null) return
    const ok = higher === val(b) > val(a)
    setRes(ok)
    // the same pair id regardless of order, so it is one review item
    const [x, y] = [a.iso2, b.iso2].sort()
    answer(`gen:hl:${metric}:${x}-${y}`, { correct: ok, lowWeight: true, ms: 4000 }, 'game:higherlower')
    if (ok) {
      const s = streak + 1
      setStreak(s)
      if (s > best) localStorageSet('hl-best-' + metric, String(s))
    }
  }
  const next = () => {
    if (res) {
      setA(b)
      setB(pickNext(b))
    } else {
      const na = sample(pool)
      setA(na)
      setB(pickNext(na))
      setStreak(0)
    }
    setRes(null)
  }
  const asOf = (c: Country) => m.asOf(c)

  return (
    <div className="hl">
      <div className="seg">
        {(Object.keys(METRICS) as MetricKey[]).map((k) => (
          <button key={k} className={k === metric ? 'on' : ''} onClick={() => reset(k)}>
            {METRICS[k].label === 'GDP' ? 'GDP' : METRICS[k].label[0].toUpperCase() + METRICS[k].label.slice(1)}
          </button>
        ))}
      </div>
      <div className="hl-score">
        Streak {streak} · Best {Math.max(best, streak)}
      </div>
      <div className="hl-card">
        <img src={flagUrl(a)} alt="" />
        <div className="hl-name">{a.name}</div>
        <div className="hl-val">{m.fmt(a)}</div>
        {asOf(a) && <div className="asof">{asOf(a)}</div>}
      </div>
      <div className="hl-vs">Is the {m.label} of {b.name} higher or lower?</div>
      <div className={'hl-card' + (res === null ? '' : res ? ' ok' : ' bad')}>
        <img src={flagUrl(b)} alt="" />
        <div className="hl-name">{b.name}</div>
        <div className="hl-val">{res === null ? '?' : m.fmt(b)}</div>
      </div>
      {res === null ? (
        <div className="row">
          <button className="btn big" onClick={() => guess(true)}>
            ▲ Higher
          </button>
          <button className="btn big" onClick={() => guess(false)}>
            ▼ Lower
          </button>
        </div>
      ) : (
        <div className="row">
          <span className={res ? 'ok-text' : 'bad-text'}>{res ? 'Right!' : 'Not quite.'}</span>
          <button className="btn" onClick={next}>
            {res ? 'Next' : 'Start again'}
          </button>
        </div>
      )}
    </div>
  )
}

function localStorageGet(k: string) {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function localStorageSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* ignore */
  }
}
