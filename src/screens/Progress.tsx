import { useMemo, useState } from 'react'
import { useClock, useContent, useNav, useProgress } from '../app'
import WorldMap from '../map/WorldMap'
import { countryMastery, LEVEL_NAMES } from '../data/cards'
import { dueItems, getKV, items, newToday, streakInfo } from '../srs/store'
import Header from '../ui/Header'
import { REGIONS } from './Games'
import { dayNumber, todayKey } from '../util'
import { State } from 'ts-fsrs'

export const LEVEL_COLORS = ['var(--land)', 'var(--m1)', 'var(--m2)', 'var(--m3)', 'var(--m4)']

export default function Progress() {
  const content = useContent()
  const nav = useNav()
  const v = useProgress()
  const now = useClock()
  const [region, setRegion] = useState<string | null>(null)
  const mastery = useMemo(() => countryMastery(content), [content, v, now])
  const focus = useMemo(() => (region ? content.countries.filter((c) => c.region === region && c.latlng).map((c) => c.iso2) : undefined), [region, content])
  const counts = [0, 0, 0, 0, 0]
  const sovereign = content.countries.filter((c) => c.status !== 'territory' && c.status !== 'antarctic_treaty_area')
  for (const c of sovereign) counts[mastery.get(c.iso2)?.level ?? 0]++

  return (
    <div className="screen">
      <Header title="Progress" back={false} right={<button className="icon-btn" aria-label="Settings" onClick={() => nav.push({ name: 'settings' })}>⚙︎</button>} />
      <div className="screen-body pad">
        <Stats now={now} />
        <div className="list-head">Mastery map</div>
        <div className="chips">
          <button className={'chip-btn' + (!region ? ' on' : '')} onClick={() => setRegion(null)}>
            World
          </button>
          {REGIONS.map((r) => (
            <button key={r} className={'chip-btn' + (region === r ? ' on' : '')} onClick={() => setRegion(r)}>
              {r}
            </button>
          ))}
        </div>
        <div className="map-card">
          <WorldMap
            detail={region ? '50m' : '110m'}
            focus={focus}
            height={region ? 320 : 230}
            fill={(iso) => LEVEL_COLORS[(iso && mastery.get(iso)?.level) || 0]}
            onTap={(iso) => nav.push({ name: 'country', iso })}
          />
        </div>
        <div className="legend">
          {LEVEL_NAMES.map((n, i) => (
            <span key={n}>
              <i style={{ background: LEVEL_COLORS[i] }} /> {n} <b>{counts[i]}</b>
            </span>
          ))}
        </div>
        <p className="muted small">Tap a country to open its page. Colour = how likely you are to remember what you've learned about it right now.</p>
      </div>
    </div>
  )
}

function Stats({ now }: { now: number }) {
  const s = streakInfo()
  const act = getKV<Record<string, number[]>>('activity', {})
  const today = act[todayKey()] || [0, 0, 0, 0]
  let rev = 0
  let revOk = 0
  const d0 = dayNumber()
  for (const [d, a] of Object.entries(act)) {
    if (d0 - dayNumber(new Date(d + 'T12:00:00')) < 30) {
      rev += a[2]
      revOk += a[3]
    }
  }
  const due = dueItems(now).length
  const learned = [...items.values()].filter((i) => i.card.state !== State.New).length
  // next 7 days forecast
  const forecast = Array.from({ length: 7 }, (_, k) => {
    const end = new Date()
    end.setHours(24 * (k + 1), 0, 0, 0)
    const start = new Date()
    start.setHours(24 * k, 0, 0, 0)
    let n = 0
    for (const it of items.values()) {
      const t = it.card.due.getTime()
      if (k === 0 ? t < end.getTime() : t >= start.getTime() && t < end.getTime()) n++
    }
    return n
  })
  const maxF = Math.max(1, ...forecast)
  const days = ['Today', ...Array.from({ length: 6 }, (_, k) => new Date(Date.now() + (k + 1) * 86400000).toLocaleDateString('en', { weekday: 'short' }))]

  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-n">
            {s.streak}
            <span>{s.doneToday ? ' 🔥' : ''}</span>
          </div>
          <div className="stat-l">day streak{s.best > s.streak ? ` · best ${s.best}` : ''}</div>
        </div>
        <div className="stat">
          <div className="stat-n">{items.size}</div>
          <div className="stat-l">cards seen</div>
        </div>
        <div className="stat">
          <div className="stat-n">{rev ? Math.round((revOk / rev) * 100) + '%' : '—'}</div>
          <div className="stat-l">retention (30 days)</div>
        </div>
        <div className="stat">
          <div className="stat-n">{due}</div>
          <div className="stat-l">due now</div>
        </div>
      </div>
      <div className="small muted">
        Today: {newToday()} new · {today[0]} answers ({today[0] ? Math.round((today[1] / today[0]) * 100) : 0}% right) · {learned} cards in review
        {!s.doneToday && s.streak > 0 ? ' · answer one card to keep your streak' : ''}
      </div>
      <div className="list-head">Due in the next 7 days</div>
      <div className="forecast">
        {forecast.map((n, k) => (
          <div key={k} className="fc-col">
            <div className="fc-n">{n || ''}</div>
            <div className="fc-bar" style={{ height: `${(n / maxF) * 60}px` }} />
            <div className="fc-d">{days[k]}</div>
          </div>
        ))}
      </div>
    </>
  )
}
