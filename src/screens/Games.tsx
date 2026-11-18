import { useMemo, useState } from 'react'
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
import { countryGenIds } from '../data/gen'
import { shareText } from '../ui/share'

export const GAMES = [
  { id: 'daily', icon: '📅', title: 'Daily challenge', sub: '10 mixed questions, new every day' },
  { id: 'flags', icon: '🏳️', title: 'Flag quiz', sub: 'Look-alikes mixed in', region: true },
  { id: 'capitals', icon: '🏛️', title: 'Capital quiz', sub: 'Capitals both ways', region: true },
  { id: 'cities', icon: '🏙️', title: 'City → country', sub: 'Where is this city?', region: true },
  { id: 'map', icon: '🗺️', title: 'Tap the map', sub: 'Find the country', region: true },
  { id: 'higherlower', icon: '⚖️', title: 'Higher or lower', sub: 'Population, area, GDP' },
  { id: 'clues', icon: '🕵️', title: 'Guess the country', sub: 'From progressive clues' },
  { id: 'timeline', icon: '⏳', title: 'Timeline', sub: 'Put events in order' },
  { id: 'connections', icon: '🧩', title: 'Connections', sub: 'Find four groups of four' },
]

export const REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania']

export function Games() {
  const nav = useNav()
  useProgress()
  const [regionFor, setRegionFor] = useState<string | null>(null)
  const daily = getKV<Record<string, any>>('daily', {})[todayKey()]
  return (
    <div className="screen">
      <Header title="Games" back={false} />
      <div className="screen-body pad">
        <div className="list">
          {GAMES.map((g) => (
            <div key={g.id}>
              <button
                className="game-row"
                onClick={() => (g.region ? setRegionFor(regionFor === g.id ? null : g.id) : nav.push({ name: 'game', id: g.id }))}
              >
                <span className="game-icon">{g.icon}</span>
                <span className="unit-main">
                  <span className="unit-title">{g.title}</span>
                  <span className="unit-sub">{g.id === 'daily' && daily ? `Done today: ${daily.correct}/${daily.total}` : g.sub}</span>
                </span>
                <span className="chev">{g.region ? (regionFor === g.id ? '▴' : '▾') : '›'}</span>
              </button>
              {regionFor === g.id && (
                <div className="chips">
                  <button className="chip-btn" onClick={() => nav.push({ name: 'game', id: g.id })}>
                    World
                  </button>
                  {REGIONS.map((r) => (
                    <button key={r} className="chip-btn" onClick={() => nav.push({ name: 'game', id: g.id, region: r })}>
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="muted small">Every game feeds the same review schedule and mastery map.</p>
      </div>
    </div>
  )
}

export function GameScreen({ id, region, iso }: { id: string; region?: string; iso?: string }) {
  const content = useContent()
  const nav = useNav()
  const [round, setRound] = useState(0)
  const g = GAMES.find((x) => x.id === id)
  const title = iso ? `${content.byIso.get(iso)?.name} quiz` : (g?.title || 'Game') + (region ? ` · ${region}` : '')

  const ids = useMemo(() => {
    if (iso) {
      const u = content.units.get('countries/' + iso)
      const lessonQs = u ? u.cards.filter((c) => c.type === 'question').map((c) => c.id) : []
      return [...countryGenIds(content, iso), ...lessonQs]
    }
    if (id === 'flags') return flagQuizIds(content, region)
    if (id === 'capitals') return capitalQuizIds(content, region)
    if (id === 'cities') return cityQuizIds(content, region)
    if (id === 'daily') return dailyIds(content)
    return []
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, region, iso, round, content])

  let body
  if (id === 'map') body = <MapQuiz region={region} />
  else if (id === 'higherlower') body = <HigherLower />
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
