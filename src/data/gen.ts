// Auto-generated questions from countries.json, cities.json, timeline.json and connections.json.
// Every generated question has a deterministic id (e.g. "gen:capital:FR") so progress survives
// data updates. The question text and distractors are rebuilt from the data each time.

import type { Card, Content, Country } from './types'
import { flagUrl } from './load'
import { fmtNum, fmtMoney, shuffle, sample, uniq } from '../util'

export const SOVEREIGN = new Set(['un_member', 'un_observer_state', 'partially_recognized'])
export const isSovereign = (c: Country) => SOVEREIGN.has(c.status)

export const FLAG_LOOKALIKES: string[][] = [
  ['TD', 'RO', 'AD', 'MD'],
  ['ID', 'MC', 'PL'],
  ['IE', 'CI', 'IT'],
  ['NL', 'LU', 'PY', 'HR'],
  ['AU', 'NZ'],
  ['SN', 'ML', 'GN', 'CM'],
  ['CO', 'EC', 'VE'],
  ['NO', 'IS', 'DK', 'FI', 'SE'],
  ['SI', 'SK', 'RU', 'RS'],
  ['HT', 'LI'],
  ['JO', 'PS', 'SD'],
  ['EG', 'SY', 'IQ', 'YE'],
  ['HN', 'NI', 'SV'],
  ['BE', 'DE'],
  ['QA', 'BH'],
  ['NE', 'IN'],
  ['GH', 'BO'],
  ['AT', 'LV', 'LB'],
]
const lookalikeMap = new Map<string, string[]>()
for (const g of FLAG_LOOKALIKES) for (const c of g) lookalikeMap.set(c, g.filter((x) => x !== c))
export const flagLookalikes = (iso: string) => lookalikeMap.get(iso) || []

// Countries whose flag is ambiguous or disputed are left out of flag questions.
export const FLAG_EXCLUDE = new Set(['AF'])

const regionTag = (c: Country) => 'region:' + (c.region || '').toLowerCase()
const countryTags = (c: Country) => [`country:${c.iso2}`, regionTag(c)]

export function quizPool(content: Content, region?: string): Country[] {
  return content.countries.filter((c) => isSovereign(c) && (!region || c.region === region))
}

function pickDistractors(content: Content, target: Country, n: number, value: (c: Country) => string | undefined, prefer: Country[] = []): string[] {
  const correct = value(target)
  const out: string[] = []
  const tryAdd = (c: Country) => {
    const v = value(c)
    if (!v || v === correct || out.includes(v)) return
    out.push(v)
  }
  for (const c of shuffle(prefer)) {
    if (out.length >= n) break
    tryAdd(c)
  }
  const sameSub = shuffle(content.countries.filter((c) => isSovereign(c) && c.subregion === target.subregion && c !== target))
  for (const c of sameSub) {
    if (out.length >= n) break
    tryAdd(c)
  }
  const sameRegion = shuffle(content.countries.filter((c) => isSovereign(c) && c.region === target.region && c !== target))
  for (const c of sameRegion) {
    if (out.length >= n) break
    tryAdd(c)
  }
  for (const c of shuffle(content.countries.filter(isSovereign))) {
    if (out.length >= n) break
    tryAdd(c)
  }
  return out
}

function base(id: string, partial: Partial<Card>): Card {
  return {
    id,
    topic: 'generated',
    unit: '',
    order: 0,
    type: 'question',
    title: '',
    body: '',
    question: '',
    options: [],
    answer: '',
    explanation: '',
    difficulty: 1,
    tags: [],
    source: 'Generated from the app data',
    confidence: 'high',
    ...partial,
  }
}

function capitalCard(content: Content, c: Country): Card | null {
  if (!c.capitals?.length) return null
  const ans = c.capitals[0]
  const trap = c.largest_cities?.[0]?.name
  const prefer: Country[] = []
  const options = new Set<string>([ans])
  if (trap && !c.capitals.includes(trap)) options.add(trap)
  for (const d of pickDistractors(content, c, 4, (x) => x.capitals?.[0], prefer)) {
    if (options.size >= 4) break
    if (!c.capitals.includes(d)) options.add(d)
  }
  const extra = c.capitals.length > 1 ? `${c.name} has more than one capital: ${c.capitals.join(', ')}. ` : ''
  return base(`gen:capital:${c.iso2}`, {
    title: 'Capital',
    question: `What is the capital of ${c.name}?`,
    options: shuffle([...options]),
    answer: ans,
    accept: c.capitals,
    explanation: (extra + (c.capital_note || '')).trim() || `${ans} is the capital of ${c.name}.`,
    tags: [...countryTags(c), 'gen:capital'],
    typedPool: 'capitals',
    countryLink: c.iso2,
  })
}

function capitalReverseCard(content: Content, c: Country): Card | null {
  if (!c.capitals?.length) return null
  const ds = pickDistractors(content, c, 3, (x) => x.name)
  return base(`gen:capital-rev:${c.iso2}`, {
    title: 'Capital',
    question: `${c.capitals[0]} is the capital of…`,
    options: shuffle([c.name, ...ds]),
    answer: c.name,
    explanation: c.capital_note || `${c.capitals[0]} is the capital of ${c.name}.`,
    tags: [...countryTags(c), 'gen:capital'],
    typedPool: 'countries',
    countryLink: c.iso2,
  })
}

// Flag games can turn look-alike flags off: wrong answers are then random flags from the game's
// own pool (never a look-alike or a neighbour), so the options don't hint at the region.
let flagOpts: { similar: boolean; pool: Country[] | null } = { similar: true, pool: null }
export function setFlagOptions(similar: boolean, pool: Country[] | null = null) {
  flagOpts = { similar, pool }
}

function flagDistractors(content: Content, c: Country): string[] {
  const ok = (x: Country) => !FLAG_EXCLUDE.has(x.iso2) && x !== c
  if (!flagOpts.similar) {
    const look = new Set(flagLookalikes(c.iso2))
    let pool = (flagOpts.pool || []).filter((x) => ok(x) && !look.has(x.iso2))
    if (pool.length < 3) pool = content.countries.filter((x) => isSovereign(x) && ok(x) && !look.has(x.iso2))
    return shuffle(pool).slice(0, 3).map((x) => x.name)
  }
  const look = flagLookalikes(c.iso2).map((i) => content.byIso.get(i)!).filter(Boolean)
  return pickDistractors(content, c, 3, (x) => (FLAG_EXCLUDE.has(x.iso2) ? undefined : x.name), look)
}

function flagCard(content: Content, c: Country, id = `gen:flag:${c.iso2}`): Card | null {
  if (FLAG_EXCLUDE.has(c.iso2)) return null
  const ds = flagDistractors(content, c)
  return base(id, {
    title: 'Flag',
    question: 'Whose flag is this?',
    image: flagUrl(c),
    options: shuffle([c.name, ...ds]),
    answer: c.name,
    explanation: flagExplain(content, c),
    tags: [...countryTags(c), 'gen:flag'],
    typedPool: 'countries',
    countryLink: c.iso2,
  })
}

function flagExplain(content: Content, c: Country): string {
  const look = flagLookalikes(c.iso2).map((i) => content.byIso.get(i)?.name).filter(Boolean)
  let s = c.flag_description ? cap(c.flag_description) + '.' : ''
  if (look.length) s += ` Often confused with ${look.join(', ')}.`
  return s.trim()
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function flagPickCard(content: Content, c: Country): Card | null {
  if (FLAG_EXCLUDE.has(c.iso2)) return null
  const ds = flagDistractors(content, c)
  const opts = shuffle([c.name, ...ds])
  return base(`gen:flagpick:${c.iso2}`, {
    title: 'Flag',
    question: `Which is the flag of ${c.name}?`,
    options: opts,
    optionImages: opts.map((n) => flagUrl(content.byIso.get(content.nameToIso.get(n.toLowerCase()) || ''))),
    answer: c.name,
    explanation: c.flag_description ? cap(c.flag_description) + '.' : '',
    tags: [...countryTags(c), 'gen:flag'],
    countryLink: c.iso2,
  })
}

function cityCard(content: Content, cityId: string): Card | null {
  const city = content.cities.find((x) => x.id === cityId)
  const c = city && content.byIso.get(city.country)
  if (!city || !c) return null
  const neighbours = (c.borders || []).map((b) => content.byIso.get(b)!).filter(Boolean)
  const ds = pickDistractors(content, c, 3, (x) => x.name, neighbours)
  const role = city.capital === 'national' ? `It is the capital of ${c.name}.` : city.rank_in_country === 1 ? `It is the largest city in ${c.name}.` : ''
  return base(`gen:city:${city.id}`, {
    title: 'City',
    question: `Which country is ${city.name} in?`,
    options: shuffle([c.name, ...ds]),
    answer: c.name,
    explanation: [role, city.fact].filter(Boolean).join(' '),
    tags: [...countryTags(c), 'gen:city'],
    typedPool: 'countries',
    countryLink: c.iso2,
  })
}

function largestCityCard(content: Content, c: Country): Card | null {
  const lc = c.largest_cities || []
  if (lc.length < 3) return null
  const ans = lc[0].name
  if (c.capitals?.includes(ans)) return null // only interesting when the capital isn't the largest city
  const opts = uniq([ans, c.capitals[0], ...lc.slice(1).map((x) => x.name)]).slice(0, 4)
  if (opts.length < 3) return null
  return base(`gen:largest:${c.iso2}`, {
    title: 'Largest city',
    question: `Which is the largest city in ${c.name}?`,
    options: shuffle(opts),
    answer: ans,
    explanation: `${ans} is bigger than the capital, ${c.capitals[0]}.`,
    tags: [...countryTags(c), 'gen:city'],
    countryLink: c.iso2,
  })
}

function bordersCard(content: Content, c: Country): Card | null {
  const b = (c.borders || []).map((x) => content.byIso.get(x)!).filter((x) => x && isSovereign(x))
  if (!b.length) return null
  const ans = sample(b)
  const non = shuffle(content.countries.filter((x) => isSovereign(x) && x.region === c.region && x !== c && !c.borders.includes(x.iso2)))
  if (non.length < 3) return null
  return base(`gen:borders:${c.iso2}`, {
    title: 'Neighbours',
    question: `Which of these borders ${c.name}?`,
    options: shuffle([ans.name, ...non.slice(0, 3).map((x) => x.name)]),
    answer: ans.name,
    accept: b.map((x) => x.name),
    explanation: `${c.name} borders ${b.map((x) => x.name).join(', ')}.`,
    tags: [...countryTags(c), 'gen:borders'],
    countryLink: c.iso2,
  })
}

function currencyCard(content: Content, c: Country): Card | null {
  const cur = c.currencies?.[0]
  if (!cur) return null
  const ds = pickDistractors(content, c, 3, (x) => (x.currencies?.[0] && x.currencies[0].name !== cur.name ? x.currencies[0].name : undefined))
  if (ds.length < 3) return null
  return base(`gen:currency:${c.iso2}`, {
    title: 'Currency',
    question: `What is the currency of ${c.name}?`,
    options: shuffle([cur.name, ...ds]),
    answer: cur.name,
    explanation: `${c.name} uses the ${cur.name} (${cur.code}).`,
    tags: [...countryTags(c), 'gen:currency'],
    countryLink: c.iso2,
  })
}

function mapCard(content: Content, c: Country): Card | null {
  if (!c.latlng) return null
  const neighbours = (c.borders || []).map((b) => content.byIso.get(b)!).filter(Boolean)
  const ds = pickDistractors(content, c, 3, (x) => x.name, neighbours)
  return base(`gen:map:${c.iso2}`, {
    title: 'Map',
    question: 'Which country is highlighted?',
    options: shuffle([c.name, ...ds]),
    answer: c.name,
    explanation: `${c.name} is in ${c.subregion}.`,
    tags: [...countryTags(c), 'gen:map'],
    typedPool: 'countries',
    countryLink: c.iso2,
    image: 'map:' + c.iso2,
  })
}

export const METRICS = {
  pop: { label: 'population', key: 'population' as const, fmt: (c: Country) => fmtNum(c.population), asOf: (c: Country) => c.population_as_of },
  area: { label: 'area', key: 'area_km2' as const, fmt: (c: Country) => fmtNum(c.area_km2) + ' km²', asOf: () => '' },
  gdp: { label: 'GDP', key: 'gdp_usd' as const, fmt: (c: Country) => fmtMoney(c.gdp_usd), asOf: (c: Country) => c.gdp_as_of },
}
export type MetricKey = keyof typeof METRICS

function hlCard(content: Content, metric: MetricKey, a: Country, b: Country): Card | null {
  const m = METRICS[metric]
  const va = a[m.key] as number | null
  const vb = b[m.key] as number | null
  if (!va || !vb) return null
  const big = va > vb ? a : b
  const asOf = m.asOf(big)
  return base(`gen:hl:${metric}:${a.iso2}-${b.iso2}`, {
    title: 'Higher or lower',
    question: `Which has the larger ${m.label}?`,
    options: [a.name, b.name],
    answer: big.name,
    explanation: `${a.name}: ${m.fmt(a)}. ${b.name}: ${m.fmt(b)}.${asOf ? ` (${asOf})` : ''}`,
    tags: [`country:${a.iso2}`, `country:${b.iso2}`, 'gen:hl'],
    lowWeight: true,
  })
}

function cluesCard(content: Content, c: Country): Card | null {
  const clues = countryClues(c)
  if (clues.length < 3) return null
  const ds = pickDistractors(content, c, 3, (x) => x.name)
  return base(`gen:clues:${c.iso2}`, {
    title: 'Guess the country',
    question: 'Which country is this?\n\n' + clues.slice(0, 3).map((x) => '• ' + x).join('\n'),
    options: shuffle([c.name, ...ds]),
    answer: c.name,
    explanation: clues.slice(3).join(' '),
    tags: [...countryTags(c), 'gen:clues'],
    typedPool: 'countries',
    countryLink: c.iso2,
  })
}

/** Clues ordered from hardest to easiest. */
export function countryClues(c: Country): string[] {
  const out: string[] = []
  if (c.population) out.push(`Population about ${fmtNum(c.population)}`)
  if (c.area_km2) out.push(`Area ${fmtNum(c.area_km2)} km²${c.landlocked ? ', landlocked' : ''}`)
  if (c.languages?.length) out.push(`Main language${c.languages.length > 1 ? 's' : ''}: ${c.languages.slice(0, 3).join(', ')}`)
  if (c.currencies?.length) out.push(`Currency: ${c.currencies[0].name}`)
  if (c.national_colors) out.push(`Flag colours: ${c.national_colors}`)
  if (c.subregion) out.push(`Located in ${c.subregion}`)
  if (c.capitals?.length) out.push(`Capital: ${c.capitals[0]}`)
  return out
}

function timelineCard(content: Content, evId: string): Card | null {
  const ev = content.timeline.find((e) => e.id === evId)
  if (!ev) return null
  const near = content.timeline
    .filter((e) => e.id !== ev.id && Math.abs(e.year - ev.year) >= 10 && e.year_label !== ev.year_label)
    .sort((x, y) => Math.abs(x.year - ev.year) - Math.abs(y.year - ev.year))
    .slice(0, 12)
  const labels = uniq(shuffle(near).map((e) => e.year_label)).slice(0, 3)
  return base(`gen:tl:${ev.id}`, {
    title: 'When?',
    question: `When did this happen?\n\n${ev.title}`,
    options: shuffle([ev.year_label, ...labels]),
    answer: ev.year_label,
    explanation: ev.description,
    tags: [...ev.countries.map((c) => `country:${c}`), ...ev.topics.map((t) => `topic:${t}`), `era:${ev.era}`, 'gen:timeline'],
  })
}

function connectionsCard(content: Content, puzzleId: string, gi: number): Card | null {
  const p = content.connections.find((x) => x.id === puzzleId)
  const g = p?.groups[gi]
  if (!p || !g) return null
  const countries = g.items.map((n) => content.nameToIso.get(n.toLowerCase())).filter(Boolean) as string[]
  return base(`gen:conn:${puzzleId}:${gi}`, {
    title: 'Connection',
    question: `What links these four?\n\n${g.items.join(' · ')}`,
    options: shuffle(p.groups.map((x) => x.label)),
    answer: g.label,
    explanation: '',
    tags: [...countries.map((c) => `country:${c}`), 'gen:connections'],
  })
}

/** Rebuild a generated question from its id. Returns null if the data no longer supports it. */
export function buildGenCard(content: Content, id: string): Card | null {
  const parts = id.split(':')
  const kind = parts[1]
  const c = content.byIso.get(parts[2])
  try {
    switch (kind) {
      case 'capital':
        return c ? capitalCard(content, c) : null
      case 'capital-rev':
        return c ? capitalReverseCard(content, c) : null
      case 'flag':
        return c ? flagCard(content, c) : null
      case 'flagmap': // "find this flag on the map": reviewed as a flag question
        return c ? flagCard(content, c, id) : null
      case 'flagpick':
        return c ? flagPickCard(content, c) : null
      case 'city':
        return cityCard(content, parts.slice(2).join(':'))
      case 'largest':
        return c ? largestCityCard(content, c) : null
      case 'borders':
        return c ? bordersCard(content, c) : null
      case 'currency':
        return c ? currencyCard(content, c) : null
      case 'map':
        return c ? mapCard(content, c) : null
      case 'clues':
        return c ? cluesCard(content, c) : null
      case 'hl': {
        const [a, b] = parts[3].split('-').map((x) => content.byIso.get(x))
        return a && b ? hlCard(content, parts[2] as MetricKey, a, b) : null
      }
      case 'tl':
        return timelineCard(content, parts.slice(2).join(':'))
      case 'conn':
        return connectionsCard(content, parts.slice(2, -1).join(':'), Number(parts[parts.length - 1]))
    }
  } catch (e) {
    console.warn('gen failed', id, e)
  }
  return null
}

/** Generated questions that make sense for one country (country page quiz, feed extras). */
export function countryGenIds(content: Content, iso: string): string[] {
  const c = content.byIso.get(iso)
  if (!c) return []
  const ids = [`gen:capital:${iso}`, `gen:flag:${iso}`, `gen:map:${iso}`, `gen:borders:${iso}`, `gen:currency:${iso}`, `gen:largest:${iso}`, `gen:flagpick:${iso}`]
  return ids.filter((id) => buildGenCard(content, id))
}
