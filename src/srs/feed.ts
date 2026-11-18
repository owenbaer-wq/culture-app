// Builds the endless feed: lesson cards from 2–3 interleaved units, with a recall card
// every 3–5 lessons (research.md §1.3–1.4).

import type { Content, Unit } from '../data/types'
import { getCard, itemMatchesFilter, visible } from '../data/cards'
import { countryGenIds } from '../data/gen'
import { dueItems, getKV, getSettings, items, newToday, setKV } from './store'
import { sample, shuffle } from '../util'

export interface FeedEntry {
  key: string
  kind: 'fact' | 'recall' | 'milestone' | 'empty'
  cardId?: string
  unitKey?: string
  note?: string
}

const rand = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1))

export class FeedEngine {
  entries: FeedEntry[] = []
  private content: Content
  private filter: string | null
  private active: string[]
  private chunkLeft = 0
  private sinceRecall = 0
  private gap = rand(3, 4)
  private queuedIds = new Set<string>()
  private asked = new Set<string>()
  private reask: { id: string; at: number }[] = []
  private seenAt = new Map<string, number>() // card id -> feed position of its lesson card this session
  private milestoneShown = false
  private recentCountries: string[] = []

  constructor(content: Content, filter: string | null) {
    this.content = content
    this.filter = filter
    this.active = getKV<string[]>('active:' + (filter || 'all'), []).filter((k) => content.units.has(k))
  }

  private eligibleUnits(): Unit[] {
    const out: Unit[] = []
    for (const c of this.content.courses) {
      if (this.filter && c.id !== this.filter) continue
      for (const u of c.units) out.push(u)
    }
    return out
  }

  private nextFact(u: Unit) {
    return u.cards.find((c) => c.type !== 'question' && visible(c) && !items.has(c.id) && !this.queuedIds.has(c.id))
  }

  private refillActive() {
    this.active = this.active.filter((k) => {
      const u = this.content.units.get(k)
      return u && this.nextFact(u)
    })
    let guard = 0
    while (this.active.length < 3 && guard++ < 40) {
      const all = this.eligibleUnits().filter((u) => !this.active.includes(u.key) && this.nextFact(u))
      if (!all.length) break
      // Prefer units already started, then mix countries and topics evenly.
      const started = all.filter((u) => u.cards.some((c) => items.has(c.id)))
      let pick: Unit | undefined
      if (started.length && Math.random() < 0.7) pick = sample(started)
      else {
        const activeCourses = new Set(this.active.map((k) => this.content.units.get(k)!.courseId))
        const fresh = all.filter((u) => !activeCourses.has(u.courseId))
        const pool = fresh.length ? fresh : all
        const nC = this.active.filter((k) => k.startsWith('countries/')).length
        const nT = this.active.length - nC
        const wantCountry = !this.filter && (nC < nT ? true : nC > nT ? false : Math.random() < 0.5)
        const sub = this.filter ? pool : pool.filter((u) => u.courseId.startsWith('countries:') === wantCountry)
        const from = sub.length ? sub : pool
        // within topic courses go in unit order; countries in random order
        const course = sample(from).courseId
        const inCourse = from.filter((u) => u.courseId === course)
        pick = course.startsWith('countries:') ? sample(inCourse) : inCourse.sort((a, b) => a.order - b.order)[0]
      }
      if (pick) this.active.push(pick.key)
    }
    setKV('active:' + (this.filter || 'all'), this.active)
  }

  private pickRecall(pos: number): string | null {
    // 1. Wrong answers come back 5–10 cards later
    const ri = this.reask.findIndex((r) => r.at <= pos)
    if (ri >= 0) return this.reask.splice(ri, 1)[0].id

    const ok = (id: string) => !this.asked.has(id) && (this.seenAt.get(id) ?? -99) < pos - 3
    const fits = (id: string) => itemMatchesFilter(this.content, id, this.filter)
    const usable = (id: string) => {
      const c = getCard(this.content, id)
      return !!c && visible(c)
    }

    // 2. Due reviews, most overdue first
    for (const it of dueItems(Date.now())) {
      if (ok(it.id) && fits(it.id) && usable(it.id)) return it.id
    }
    // 3. Recall questions of units whose facts were seen at least 3 cards ago
    const cands: string[] = []
    for (const k of new Set([...this.active, ...this.recentUnits()])) {
      const u = this.content.units.get(k)
      if (!u) continue
      const facts = u.cards.filter((c) => c.type !== 'question' && visible(c))
      const factsSeen = facts.filter((c) => items.has(c.id) || this.seenAt.has(c.id))
      if (!factsSeen.length) continue
      const lastPos = Math.max(...factsSeen.map((c) => this.seenAt.get(c.id) ?? -99))
      if (lastPos > pos - 3) continue
      const allSeen = factsSeen.length === facts.length
      for (const q of u.cards) if (q.type === 'question' && visible(q) && !items.has(q.id) && ok(q.id) && (allSeen || Math.random() < 0.3)) cands.push(q.id)
    }
    if (cands.length) return sample(cands)
    // 4. Same-session lag: a card read 3–15 cards ago
    const lag = [...this.seenAt].filter(([id, p]) => p <= pos - 3 && p >= pos - 15 && ok(id)).map(([id]) => id)
    if (lag.length) return sample(lag)
    // 5. Generated questions about countries met recently (flags, capitals, maps)
    for (const iso of shuffle(this.recentCountries)) {
      const gid = shuffle(countryGenIds(this.content, iso).slice(0, 3)).find((g) => !items.has(g) && ok(g))
      if (gid) return gid
    }
    return null
  }

  private recentUnits(): string[] {
    const ks: string[] = []
    for (const id of this.seenAt.keys()) {
      const k = this.content.cardUnit.get(id)
      if (k && !ks.includes(k)) ks.push(k)
    }
    return ks.slice(-6)
  }

  private push(e: Omit<FeedEntry, 'key'>) {
    const key = `${this.entries.length}:${e.cardId || e.kind}`
    this.entries.push({ ...e, key })
    if (e.cardId) this.queuedIds.add(e.cardId)
    if (e.kind === 'recall' && e.cardId) this.asked.add(e.cardId)
    if (e.kind === 'fact' && e.cardId) this.seenAt.set(e.cardId, this.entries.length - 1)
  }

  /** Append n more entries. */
  extend(n = 8) {
    for (let k = 0; k < n; k++) {
      const pos = this.entries.length
      if (this.sinceRecall >= this.gap) {
        const id = this.pickRecall(pos)
        this.sinceRecall = 0
        const due = dueItems().length
        this.gap = due > 30 ? 2 : due === 0 ? rand(4, 5) : rand(3, 5)
        if (id) {
          this.push({ kind: 'recall', cardId: id })
          continue
        }
      }
      const cap = getSettings().newPerDay
      if (!this.milestoneShown && cap > 0 && newToday() + this.queuedNew() >= cap) {
        this.milestoneShown = true
        this.push({ kind: 'milestone', note: `${cap} new cards today` })
        continue
      }
      if (this.chunkLeft <= 0 || !this.active.length) {
        this.refillActive()
        if (this.active.length > 1) this.active.push(this.active.shift()!)
        this.chunkLeft = rand(2, 3)
      }
      const u = this.content.units.get(this.active[0] || '')
      const card = u && this.nextFact(u)
      if (!u || !card) {
        this.chunkLeft = 0
        this.refillActive()
        if (!this.active.length) {
          // Nothing new left in this filter: keep going with reviews only.
          const id = this.pickRecall(pos + 100)
          if (id) this.push({ kind: 'recall', cardId: id })
          else {
            this.push({ kind: 'empty' })
            return
          }
        }
        continue
      }
      this.chunkLeft--
      this.sinceRecall++
      this.push({ kind: 'fact', cardId: card.id, unitKey: u.key })
    }
  }

  private queuedNew() {
    return this.entries.filter((e) => e.kind === 'fact' && e.cardId && !items.has(e.cardId)).length
  }

  /** Called when an entry scrolls into view. */
  viewed(i: number) {
    const e = this.entries[i]
    if (!e?.cardId) return
    if (e.kind === 'fact') {
      const iso = e.unitKey?.startsWith('countries/') ? e.unitKey.slice(10) : null
      if (iso && !this.recentCountries.includes(iso)) this.recentCountries = [...this.recentCountries.slice(-5), iso]
    }
  }

  answered(i: number, correct: boolean) {
    const e = this.entries[i]
    if (!e?.cardId) return
    this.seenAt.delete(e.cardId)
    if (!correct) {
      this.reask.push({ id: e.cardId, at: i + rand(5, 10) })
      this.queuedIds.delete(e.cardId)
      this.asked.delete(e.cardId)
    }
  }

  get hasEmpty() {
    return this.entries.some((e) => e.kind === 'empty')
  }
}
