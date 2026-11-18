import type { Card, Content, Unit } from './types'
import { buildGenCard } from './gen'
import { getSettings, items, retrievability, type Item } from '../srs/store'
import { State } from 'ts-fsrs'

/** Look up any card (hand-written or generated) by id. */
export function getCard(content: Content, id: string): Card | null {
  if (id.startsWith('gen:')) return buildGenCard(content, id)
  return content.cards.get(id) || null
}

export const visible = (c: Card) => getSettings().showCheck || c.confidence !== 'check'

export function unitOf(content: Content, cardId: string): Unit | undefined {
  const k = content.cardUnit.get(cardId)
  return k ? content.units.get(k) : undefined
}

export function unitProgress(u: Unit) {
  const cards = u.cards.filter(visible)
  const facts = cards.filter((c) => c.type !== 'question')
  const qs = cards.filter((c) => c.type === 'question')
  const factsSeen = facts.filter((c) => items.has(c.id)).length
  const qsDone = qs.filter((c) => items.has(c.id)).length
  const total = cards.length || 1
  return { factsSeen, facts: facts.length, qsDone, qs: qs.length, pct: (factsSeen + qsDone) / total, done: factsSeen + qsDone >= cards.length }
}

// ---------- which countries does an item count towards (mastery map) ----------
const countryCache = new Map<string, string[]>()
export function itemCountries(content: Content, id: string): string[] {
  const hit = countryCache.get(id)
  if (hit) return hit
  let out: string[] = []
  if (id.startsWith('gen:')) {
    const p = id.split(':')
    const kind = p[1]
    if (kind === 'hl') out = p[3].split('-')
    else if (kind === 'city') out = [content.cities.find((c) => c.id === p.slice(2).join(':'))?.country || '']
    else if (kind === 'tl') out = content.timeline.find((e) => e.id === p.slice(2).join(':'))?.countries || []
    else if (kind === 'conn') out = buildGenCard(content, id)?.tags.filter((t) => t.startsWith('country:')).map((t) => t.slice(8)) || []
    else out = [p[2]]
  } else {
    const c = content.cards.get(id)
    out = c ? c.tags.filter((t) => t.startsWith('country:')).map((t) => t.slice(8)) : []
  }
  out = out.filter(Boolean)
  countryCache.set(id, out)
  return out
}

export type Level = 0 | 1 | 2 | 3 | 4
export const LEVEL_NAMES = ['Not seen', 'Weak', 'Shaky', 'Good', 'Mastered']

export function countryMastery(content: Content): Map<string, { level: Level; r: number; n: number }> {
  const acc = new Map<string, { r: number; s: number; n: number }>()
  const now = new Date()
  for (const it of items.values()) {
    const cs = itemCountries(content, it.id)
    if (!cs.length) continue
    const r = retrievability(it, now)
    const s = it.card.state === State.New ? 0 : it.card.stability
    for (const c of cs) {
      const a = acc.get(c) || { r: 0, s: 0, n: 0 }
      a.r += r
      a.s += s
      a.n++
      acc.set(c, a)
    }
  }
  const out = new Map<string, { level: Level; r: number; n: number }>()
  for (const [c, a] of acc) {
    const r = a.r / a.n
    const s = a.s / a.n
    const level: Level = r > 0.9 && s > 21 ? 4 : r >= 0.75 ? 3 : r >= 0.5 ? 2 : 1
    out.set(c, { level, r, n: a.n })
  }
  return out
}

export function itemMatchesFilter(content: Content, it: Item | string, filter: string | null): boolean {
  if (!filter) return true
  const id = typeof it === 'string' ? it : it.id
  if (filter.startsWith('countries:')) {
    const region = filter.slice(10)
    return itemCountries(content, id).some((c) => (content.byIso.get(c)?.region || '').toLowerCase() === region || regionMatch(content, c, region))
  }
  const k = content.cardUnit.get(id)
  return !!k && k.startsWith(filter + '/')
}
function regionMatch(content: Content, iso: string, region: string) {
  // lesson files use names like "americas" that match country.region lowercased; fall back to the lesson file
  const k = content.cardUnit.get(`lesson-${iso.toLowerCase()}-01`)
  return !!k && content.units.get(k)?.courseId === 'countries:' + region
}
