import { useMemo, useState } from 'react'
import { useContent, useNav, useProgress } from '../app'
import Header from '../ui/Header'
import { flagUrl } from '../data/load'
import { countryMastery, LEVEL_NAMES, unitProgress } from '../data/cards'
import { fmtMoney, fmtNum } from '../util'
import MiniMap from '../map/MiniMap'
import { LEVEL_COLORS } from './Progress'
import { Bar } from './Courses'

const STATUS: Record<string, string> = {
  un_member: 'UN member',
  un_observer_state: 'UN observer state',
  partially_recognized: 'Partially recognised state',
  disputed_territory: 'Disputed territory',
  territory: 'Territory',
  antarctic_treaty_area: 'Antarctic Treaty area',
}

export default function CountryScreen({ iso }: { iso: string }) {
  const content = useContent()
  const nav = useNav()
  const v = useProgress()
  const c = content.byIso.get(iso)
  const [more, setMore] = useState(false)
  const m = useMemo(() => countryMastery(content).get(iso), [content, iso, v])
  if (!c) return <Header title="Not found" />
  const unit = content.units.get('countries/' + iso)
  const p = unit ? unitProgress(unit) : null
  const parent = c.sovereign_state ? content.byIso.get(c.sovereign_state) : undefined
  const rel = c.religions?.find((r) => r.pct != null)
  const rows: [string, string | undefined | null][] = [
    ['Capital', c.capitals?.join(', ') + (c.capital_note ? ` (${c.capital_note})` : '')],
    ['Population', c.population ? `${fmtNum(c.population)}${c.population_as_of ? ` (${c.population_as_of})` : ''}` : null],
    ['Area', c.area_km2 ? fmtNum(c.area_km2) + ' km²' + (c.landlocked ? ', landlocked' : '') : null],
    ['GDP', c.gdp_usd ? `${fmtMoney(c.gdp_usd)}${c.gdp_as_of ? ` (${c.gdp_as_of})` : ''}` : null],
    ['GDP per person', c.gdp_per_capita_usd ? fmtMoney(c.gdp_per_capita_usd) + (c.gdp_per_capita_note ? ` (${c.gdp_per_capita_note})` : '') : null],
    ['Languages', c.languages?.join(', ')],
    ['Currency', c.currencies?.map((x) => `${x.name} (${x.code})`).join(', ')],
    ['Religion', rel ? c.religions_text : null],
    ['Government', c.government_type],
    ['Independence', c.independence?.text ? c.independence.text.slice(0, 160) : null],
    ['Region', `${c.subregion}`],
    ['Neighbours', c.borders?.map((b) => content.byIso.get(b)?.name || b).join(', ') || 'None (island or isolated)'],
    ['Member of', c.memberships?.filter((x) => x !== 'UN').join(', ')],
    ['Drives on the', c.driving_side],
    ['Highest point', c.highest_point],
    ['Anthem', c.anthem],
    ['Calling code', c.calling_code],
    ['Status', STATUS[c.status] + (parent ? ` of ${parent.name}` : '')],
  ]
  return (
    <div className="screen">
      <Header title={c.name} />
      <div className="screen-body pad">
        <div className="country-hero">
          <img className="country-flag" src={flagUrl(c)} alt={`Flag of ${c.name}`} />
          <MiniMap iso={iso} size={110} />
        </div>
        {c.official_name && c.official_name !== c.name && <div className="muted">{c.official_name}</div>}
        <div className="mastery-pill" style={{ background: LEVEL_COLORS[m?.level ?? 0] }}>
          {LEVEL_NAMES[m?.level ?? 0]}
          {m ? ` · ${m.n} items · ${Math.round(m.r * 100)}% recall` : ''}
        </div>
        <div className="row wrap">
          {unit?.reading && (
            <button className="btn" onClick={() => nav.push({ name: 'reading', key: unit.key, then: !p?.factsSeen })}>
              📖 Read the story
            </button>
          )}
          {unit && (
            <button className={'btn' + (unit.reading ? ' ghost' : '')} onClick={() => nav.push({ name: 'unit', key: unit.key })}>
              {p?.done ? 'Re-read lessons' : p && p.factsSeen ? 'Continue lessons' : 'Start lessons'}
            </button>
          )}
          <button className="btn ghost" onClick={() => nav.push({ name: 'game', id: 'country', iso })}>
            Quiz me
          </button>
        </div>
        {p && (
          <div className="small muted">
            {p.factsSeen}/{p.facts} lesson cards · {p.qsDone}/{p.qs} questions
            <Bar pct={p.pct} />
          </div>
        )}
        {c.flag_description && (
          <p className="small">
            <b>Flag:</b> {c.flag_description}
            {c.flag_meaning ? `. ${c.flag_meaning}` : ''}
          </p>
        )}
        <dl className="facts">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        {c.background && (
          <div className="bg-text">
            <div className="list-head">Background</div>
            <p>{more ? c.background : c.background.slice(0, 420) + (c.background.length > 420 ? '…' : '')}</p>
            {c.background.length > 420 && (
              <button className="link" onClick={() => setMore(!more)}>
                {more ? 'Less' : 'Read more'}
              </button>
            )}
          </div>
        )}
        <p className="muted small">Sources: {(c.sources || []).join('; ')}</p>
      </div>
    </div>
  )
}
