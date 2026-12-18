import type { Content, Country } from '../data/types'
import { buildGenCard, FLAG_EXCLUDE, flagLookalikes, quizPool } from '../data/gen'
import { items, isDue } from '../srs/store'
import { seeded, seededShuffle, shuffle, dayNumber } from '../util'

/** Pick n question ids for a quiz: due ones first, then unseen, then the rest (weakest first). */
export function pickIds(ids: string[], n: number): string[] {
  const now = Date.now()
  const due: string[] = []
  const unseen: string[] = []
  const rest: string[] = []
  for (const id of shuffle(ids)) {
    const it = items.get(id)
    if (!it) unseen.push(id)
    else if (isDue(it, now)) due.push(id)
    else rest.push(id)
  }
  rest.sort((a, b) => items.get(a)!.card.stability - items.get(b)!.card.stability)
  // mix: up to half due, then unseen, then the rest
  const out = [...due.slice(0, Math.ceil(n / 2)), ...unseen, ...due.slice(Math.ceil(n / 2)), ...rest].slice(0, n)
  return shuffle(out)
}

/** n = 0 means every country in the pool. */
export function flagQuizIds(content: Content, pool: Country[], n = 10, similar = true): string[] {
  const ids = pool
    .filter((c) => !FLAG_EXCLUDE.has(c.iso2))
    .map((c) => (Math.random() < 0.7 ? `gen:flag:${c.iso2}` : `gen:flagpick:${c.iso2}`))
  const picked = pickIds(ids, n || ids.length)
  if (!similar || !n) return picked
  // Interleave look-alikes (research.md §1.2): put a confusable flag right after one of the picks.
  const isos = new Set(pool.map((c) => c.iso2))
  for (let i = 0; i < picked.length; i++) {
    const iso = picked[i].split(':')[2]
    const look = flagLookalikes(iso).filter((x) => isos.has(x) && !picked.some((p) => p.endsWith(':' + x)))
    if (look.length && picked.length > 3) {
      picked.splice(i + 1, 1, `gen:flag:${look[0]}`)
      break
    }
  }
  return picked
}

export function capitalQuizIds(content: Content, pool: Country[], n = 10): string[] {
  const ids = pool.filter((c) => c.capitals?.length).map((c) => (Math.random() < 0.75 ? `gen:capital:${c.iso2}` : `gen:capital-rev:${c.iso2}`))
  return pickIds(ids.filter((id) => buildGenCard(content, id)), n || ids.length)
}

export function cityQuizIds(content: Content, pool: Country[], n = 10): string[] {
  const isos = new Set(pool.map((c) => c.iso2))
  // Big or notable cities only: top 3 in each country, or a world city / curated fact
  const cities = content.cities.filter((c) => isos.has(c.country) && (c.rank_in_country <= 3 || c.fact_type === 'curated'))
  return pickIds(cities.map((c) => `gen:city:${c.id}`), n || cities.length)
}

export function dailyIds(content: Content, day = dayNumber()): string[] {
  const rnd = seeded(day * 7919)
  const pool = quizPool(content)
  const sh = seededShuffle(pool, rnd)
  const cities = seededShuffle(content.cities.filter((c) => c.rank_in_country <= 2 && pool.some((p) => p.iso2 === c.country)), rnd)
  const events = seededShuffle(content.timeline, rnd)
  const ids = [
    `gen:flag:${sh[0].iso2}`,
    `gen:capital:${sh[1].iso2}`,
    `gen:city:${cities[0]?.id}`,
    `gen:map:${sh[2].iso2}`,
    `gen:flagpick:${sh[3].iso2}`,
    `gen:clues:${sh[4].iso2}`,
    `gen:capital:${sh[5].iso2}`,
    `gen:tl:${events[0]?.id}`,
    `gen:flag:${sh[6].iso2}`,
    `gen:city:${cities[1]?.id}`,
  ]
  return ids.filter((id) => buildGenCard(content, id))
}
