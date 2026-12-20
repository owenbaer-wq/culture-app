import type { Card, City, ConnectionsPuzzle, Content, Country, Course, Reading, TimelineEvent, Unit } from './types'

const BASE = import.meta.env.BASE_URL + 'data/'

export const dataUrl = (p: string) => BASE + p
export const flagUrl = (c: Country | undefined) => (c ? BASE + (c.flag_file || `flags/${c.iso2.toLowerCase()}.svg`) : '')

async function getJson<T>(p: string): Promise<T> {
  const r = await fetch(BASE + p)
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`)
  return r.json() as Promise<T>
}

const REGION_TITLES: Record<string, string> = {
  africa: 'Africa',
  americas: 'The Americas',
  asia: 'Asia',
  europe: 'Europe',
  oceania: 'Oceania',
}

function normCard(c: Partial<Card>, unit: string, unitTitle: string, topic: string, i: number): Card | null {
  if (!c || !c.id) return null
  const card: Card = {
    id: String(c.id),
    topic: c.topic || topic,
    unit: c.unit || unit,
    unit_title: c.unit_title || unitTitle,
    order: typeof c.order === 'number' ? c.order : i + 1,
    type: c.type || 'fact',
    title: c.title || '',
    body: c.body || '',
    question: c.question || '',
    options: Array.isArray(c.options) ? c.options.map(String) : [],
    answer: c.answer != null ? String(c.answer) : '',
    explanation: c.explanation || '',
    difficulty: c.difficulty || 1,
    tags: Array.isArray(c.tags) ? c.tags : [],
    source: c.source || '',
    confidence: c.confidence || 'high',
    category: c.category,
    as_of: c.as_of,
    image: typeof c.image === 'string' && /^https?:/.test(c.image) ? c.image : undefined,
    image_credit: c.image_credit,
  }
  // A question needs a usable answer among its options; otherwise show it as a self-graded card.
  if (card.type === 'question' && !card.question) card.type = 'fact'
  return card
}

export const errors: string[] = []

export async function loadContent(onProgress?: (p: number) => void): Promise<Content> {
  const index = await getJson<any>('index.json')
  let done = 0
  const readingList: string[] = index.readings || []
  const files = 4 + index.lessons.length + index.topics.length + readingList.length
  const tick = () => onProgress?.(++done / files)
  const safe = async <T,>(p: string, fallback: T): Promise<T> => {
    try {
      const v = await getJson<T>(p)
      tick()
      return v
    } catch (e) {
      errors.push(String(e))
      tick()
      return fallback
    }
  }

  const [countries, cities, timelineRaw, connRaw, lessonFiles, topicFiles, readingFiles] = await Promise.all([
    safe<Country[]>(index.countries, []),
    safe<City[]>(index.cities, []),
    safe<any>(index.timeline, { events: [] }),
    safe<any>(index.connections, { puzzles: [] }),
    Promise.all((index.lessons as string[]).map((f) => safe<any>(f, null))),
    Promise.all((index.topics as string[]).map((f) => safe<any>(f, null))),
    Promise.all(readingList.map((f) => safe<any>(f, null))),
  ])

  const byIso = new Map<string, Country>()
  const nameToIso = new Map<string, string>()
  for (const c of countries) {
    byIso.set(c.iso2, c)
    nameToIso.set(c.name.toLowerCase(), c.iso2)
    for (const a of c.alt_names || []) if (!nameToIso.has(a.toLowerCase())) nameToIso.set(a.toLowerCase(), c.iso2)
  }

  const courses: Course[] = []
  const units = new Map<string, Unit>()
  const cards = new Map<string, Card>()
  const cardUnit = new Map<string, string>()

  const addUnit = (u: Unit) => {
    units.set(u.key, u)
    for (const c of u.cards) {
      if (cards.has(c.id)) continue // duplicate ids are ignored (first one wins)
      cards.set(c.id, c)
      cardUnit.set(c.id, u.key)
    }
  }

  lessonFiles.forEach((f, fi) => {
    if (!f || !Array.isArray(f.countries)) return
    const region = String(f.region || index.lessons[fi].replace(/.*\/|\.json$/g, ''))
    const course: Course = {
      id: 'countries:' + region,
      title: REGION_TITLES[region] || region[0].toUpperCase() + region.slice(1),
      description: `Country by country: history, culture and surprises`,
      kind: 'region',
      units: [],
    }
    f.countries.forEach((cs: any, i: number) => {
      const iso = cs.country
      const name = cs.name || byIso.get(iso)?.name || iso
      const cardsList = (cs.cards || [])
        .map((c: any, j: number) => normCard(c, iso, name, 'countries', j))
        .filter(Boolean)
        .sort((a: Card, b: Card) => (a.type === b.type ? a.order - b.order : a.type === 'fact' ? -1 : 1)) as Card[]
      const u: Unit = { key: `countries/${iso}`, courseId: course.id, id: iso, title: name, order: i, cards: cardsList, country: iso }
      course.units.push(u)
      addUnit(u)
    })
    course.units.sort((a, b) => a.title.localeCompare(b.title))
    courses.push(course)
  })

  topicFiles.forEach((f, fi) => {
    if (!f || !Array.isArray(f.units)) return
    const id = String(f.id || index.topics[fi].replace(/.*\/|\.json$/g, ''))
    const course: Course = { id, title: f.title || id, description: f.description || '', kind: 'topic', units: [] }
    f.units.forEach((un: any, i: number) => {
      const cardsList = (un.cards || [])
        .map((c: any, j: number) => normCard(c, un.id, un.title, id, j))
        .filter(Boolean)
        .sort((a: Card, b: Card) => (a.type === b.type ? a.order - b.order : a.type === 'fact' ? -1 : 1)) as Card[]
      const u: Unit = { key: `${id}/${un.id}`, courseId: id, id: un.id, title: un.title || un.id, order: un.order ?? i, cards: cardsList }
      course.units.push(u)
      addUnit(u)
    })
    course.units.sort((a, b) => a.order - b.order)
    courses.push(course)
  })

  for (const f of readingFiles) {
    for (const r of (f?.readings || []) as Reading[]) {
      const u = r && Array.isArray(r.blocks) ? units.get(r.unit) : undefined
      if (u) u.reading = r
    }
  }

  const timeline: TimelineEvent[] = (timelineRaw.events || timelineRaw || []).filter((e: any) => e && e.id && typeof e.year === 'number')
  const connections: ConnectionsPuzzle[] = (connRaw.puzzles || connRaw || []).filter(
    (p: any) => p && p.id && Array.isArray(p.groups) && p.groups.length === 4 && p.groups.every((g: any) => g.items?.length === 4),
  )

  return {
    version: index.version || 'dev',
    countries,
    byIso,
    cities: cities.filter((c) => c && c.id && c.country),
    timeline,
    connections,
    courses,
    units,
    cards,
    cardUnit,
    nameToIso,
  }
}
