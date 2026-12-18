import { useEffect, useMemo, useState } from 'react'
import { useContent, useNav, useProgress } from '../app'
import Header from '../ui/Header'
import Session from '../ui/Session'
import { capitalQuizIds, cityQuizIds, dailyIds, flagQuizIds } from '../games/pick'
import MapQuiz from '../games/MapQuiz'
import HigherLower from '../games/HigherLower'
import Clues from '../games/Clues'
import Timeline from '../games/Timeline'
import Connections from '../games/Connections'
import { getKV, setKV } from '../srs/store'
import { todayKey } from '../util'
import { countryGenIds, setFlagOptions } from '../data/gen'
import { CONTINENTS, DEFAULT_OPTS, scopeLabel, scopePool, scopes, type GameOpts } from '../games/scope'
import { shareText } from '../ui/share'

export const GAMES = [
  { id: 'daily', icon: '📅', title: 'Daily challenge', sub: '10 mixed questions, new every day' },
  { id: 'flags', icon: '🏳️', title: 'Flag quiz', sub: 'Name the flag', setup: true },
  { id: 'flagmap', icon: '📍', title: 'Flag on the map', sub: 'See a flag, tap its country', setup: true },
  { id: 'map', icon: '🗺️', title: 'Tap the map', sub: 'Find the country by name', setup: true },
  { id: 'capitals', icon: '🏛️', title: 'Capital quiz', sub: 'Capitals both ways', setup: true },
  { id: 'cities', icon: '🏙️', title: 'City → country', sub: 'Where is this city?', setup: true },
  { id: 'higherlower', icon: '⚖️', title: 'Higher or lower', sub: 'Population, area, GDP' },
  { id: 'clues', icon: '🕵️', title: 'Guess the country', sub: 'From progressive clues' },
  { id: 'timeline', icon: '⏳', title: 'Timeline', sub: 'Put events in order' },
  { id: 'connections', icon: '🧩', title: 'Connections', sub: 'Find four groups of four' },
]

export const REGIONS = CONTINENTS

const optsKey = (id: string) => 'gameopts:' + id
export const savedOpts = (id: string): GameOpts => ({ ...DEFAULT_OPTS, ...getKV<Partial<GameOpts>>(optsKey(id), {}) })

export function Games() {
  const nav = useNav()
  const content = useContent()
  useProgress()
  const daily = getKV<Record<string, any>>('daily', {})[todayKey()]
  return (
    <div className="screen">
      <Header title="Games" back={false} />
      <div className="screen-body pad">
        <div className="list">
          {GAMES.map((g) => {
            const o = g.setup ? savedOpts(g.id) : null
            return (
              <button key={g.id} className="game-row" onClick={() => nav.push(g.setup ? { name: 'gamesetup', id: g.id } : { name: 'game', id: g.id })}>
                <span className="game-icon">{g.icon}</span>
                <span className="unit-main">
                  <span className="unit-title">{g.title}</span>
                  <span className="unit-sub">
                    {g.id === 'daily' && daily ? `Done today: ${daily.correct}/${daily.total}` : g.sub}
                    {o && o.scope !== 'world' ? ` · last: ${scopeLabel(content, o.scope)}` : ''}
                  </span>
                </span>
                <span className="chev">›</span>
              </button>
            )
          })}
        </div>
        <p className="muted small">Every game feeds the same review schedule and mastery map.</p>
      </div>
    </div>
  )
}

/** Choose which countries, how many, and (for flags) whether look-alike flags are mixed in. */
export function GameSetup({ id }: { id: string }) {
  const content = useContent()
  const nav = useNav()
  const g = GAMES.find((x) => x.id === id)
  const [o, setO] = useState<GameOpts>(() => savedOpts(id))
  const set = (p: Partial<GameOpts>) => setO((x) => ({ ...x, ...p }))
  const pool = useMemo(() => scopePool(content, o.scope, o.territories), [content, o.scope, o.territories])
  const isFlag = id === 'flags' || id === 'flagmap'
  const lengths = [10, 25, 50].filter((n) => n < pool.length)
  const start = () => {
    setKV(optsKey(id), o)
    nav.push({ name: 'game', id, opts: o })
  }
  return (
    <div className="screen">
      <Header title={g?.title || 'Game'} />
      <div className="screen-body pad setup">
        {scopes(content).map((grp) => (
          <div key={grp.group}>
            <div className="list-head">{grp.group}</div>
            <div className="chips">
              {grp.items.map((s) => (
                <button key={s.id} className={'chip-btn' + (o.scope === s.id ? ' on' : '')} onClick={() => set({ scope: s.id })}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <label className="set-row">
          <span>
            Include territories
            <small>Greenland, Puerto Rico, Hong Kong, Réunion and other non-independent places</small>
          </span>
          <input type="checkbox" className="toggle" checked={o.territories} onChange={(e) => set({ territories: e.target.checked })} />
        </label>
        {isFlag && (
          <label className="set-row">
            <span>
              Look-alike flags
              <small>
                {o.similar
                  ? 'On: wrong answers are flags that look alike or come from nearby countries.'
                  : "Off: wrong answers are random flags, so the options don't hint at the region."}
              </small>
            </span>
            <input type="checkbox" className="toggle" checked={o.similar} onChange={(e) => set({ similar: e.target.checked })} />
          </label>
        )}
        <div className="list-head">How many</div>
        <div className="chips">
          {lengths.map((n) => (
            <button key={n} className={'chip-btn' + (o.length === n ? ' on' : '')} onClick={() => set({ length: n })}>
              {n}
            </button>
          ))}
          <button className={'chip-btn' + (!o.length || o.length >= pool.length ? ' on' : '')} onClick={() => set({ length: 0 })}>
            All {pool.length}
          </button>
        </div>
        <div className="setup-go">
          <button className="btn wide" disabled={!pool.length} onClick={start}>
            Start · {scopeLabel(content, o.scope)}
          </button>
        </div>
      </div>
    </div>
  )
}

export function GameScreen({ id, region, iso, opts }: { id: string; region?: string; iso?: string; opts?: GameOpts }) {
  const content = useContent()
  const nav = useNav()
  const [round, setRound] = useState(0)
  const g = GAMES.find((x) => x.id === id)
  const o: GameOpts = opts || { ...DEFAULT_OPTS, scope: region ? 'region:' + region : 'world' }
  const pool = useMemo(() => scopePool(content, o.scope, o.territories), [content, o.scope, o.territories])
  const title = iso ? `${content.byIso.get(iso)?.name} quiz` : (g?.title || 'Game') + (g?.setup && o.scope !== 'world' ? ` · ${scopeLabel(content, o.scope)}` : '')

  // Flag questions read this while they're built; put it back to normal when the game closes.
  useMemo(() => setFlagOptions(id === 'flags' ? o.similar : true, pool), [id, o.similar, pool])
  useEffect(() => () => setFlagOptions(true), [])

  const ids = useMemo(() => {
    if (iso) {
      const u = content.units.get('countries/' + iso)
      const lessonQs = u ? u.cards.filter((c) => c.type === 'question').map((c) => c.id) : []
      return [...countryGenIds(content, iso), ...lessonQs]
    }
    if (id === 'flags') return flagQuizIds(content, pool, o.length, o.similar)
    if (id === 'capitals') return capitalQuizIds(content, pool, o.length)
    if (id === 'cities') return cityQuizIds(content, pool, o.length)
    if (id === 'daily') return dailyIds(content)
    return []
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, iso, round, content, pool, o.length, o.similar])

  const fit = new Set(pool.map((c) => c.region)).size === 1
  let body
  if (id === 'map') body = <MapQuiz pool={pool} length={o.length} fitToPool={fit} />
  else if (id === 'flagmap') body = <MapQuiz pool={pool} length={o.length} mode="flag" fitToPool={fit} />
  else if (id === "higherlower") body = <HigherLower />
  else if (id === 'clues') body = <Clues />
  else if (id === 'timeline') body = <Timeline />
  else if (id === 'connections') body = <Connections />
  else if (id === 'daily') body = <Daily ids={ids} />
  else
    body = (
      <Session
        key={round}
        ids={ids}
        source={'game:' + id}
        mode="mcq"
        finish={(r) => (
          <div className="center-card">
            <div className="big-emoji">{r.correct / Math.max(1, r.total) >= 0.8 ? '🎉' : '💪'}</div>
            <h2>
              {r.correct} / {r.total}
            </h2>
            <p>Missed ones will come back sooner in your reviews.</p>
            <div className="row">
              <button className="btn" onClick={() => setRound((x) => x + 1)}>
                Play again
              </button>
              <button className="btn ghost" onClick={nav.pop}>
                Done
              </button>
            </div>
          </div>
        )}
      />
    )
  return (
    <div className="screen">
      <Header title={title} />
      <div className="screen-body">{body}</div>
    </div>
  )
}

function Daily({ ids }: { ids: string[] }) {
  const nav = useNav()
  const day = todayKey()
  const prev = getKV<Record<string, any>>('daily', {})[day]
  const [result, setResult] = useState<{ correct: number; total: number; results: boolean[] } | null>(prev || null)
  const save = (r: { correct: number; total: number; results: boolean[] }) => {
    const all = { ...getKV<Record<string, any>>('daily', {}) }
    if (!all[day]) {
      all[day] = r
      setKV('daily', all)
    }
    setResult(r)
  }
  const grid = (r: { results: boolean[] }) => r.results.map((x) => (x ? '🟩' : '🟥')).join('')
  if (result)
    return (
      <div className="center-card">
        <div className="big-emoji">📅</div>
        <h2>
          Today: {result.correct} / {result.total}
        </h2>
        <div className="emoji-grid">{grid(result)}</div>
        <p className="muted">A new challenge appears tomorrow.</p>
        <div className="row">
          <button className="btn" onClick={() => shareText(`Culture daily ${day}: ${result.correct}/${result.total}\n${grid(result)}`)}>
            Share result
          </button>
          <button className="btn ghost" onClick={nav.pop}>
            Done
          </button>
        </div>
      </div>
    )
  return <Session ids={ids} source="game:daily" mode="mcq" onFinish={save} finish={() => null} />
}
