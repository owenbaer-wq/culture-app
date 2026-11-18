// Progress storage (IndexedDB via Dexie) and FSRS scheduling.
// Every card the user has seen is a review item keyed by its card id.

import Dexie, { type Table } from 'dexie'
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card as FCard, type Grade } from 'ts-fsrs'
import { dayNumber, todayKey } from '../util'

export interface Item {
  id: string
  card: FCard
  created: number
  source: string
  lastCorrect?: boolean
}
export interface LogRow {
  seq?: number
  itemId: string
  ts: number
  rating: number
  state: number // state before the review
  elapsed: number // days since last review
  ms: number // answer time
  correct: boolean
  source: string
}
interface KV {
  key: string
  value: any
}

class DB extends Dexie {
  items!: Table<Item, string>
  log!: Table<LogRow, number>
  kv!: Table<KV, string>
  constructor() {
    super('culture-app')
    this.version(1).stores({ items: 'id', log: '++seq, itemId, ts', kv: 'key' })
  }
}
export const db = new DB()

export const scheduler = fsrs(generatorParameters({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: true, enable_short_term: false }))

// ---------- in-memory mirror so screens can read synchronously ----------
export const items = new Map<string, Item>()
const kv = new Map<string, any>()
let version = 0
const listeners = new Set<() => void>()
export const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const getVersion = () => version
const bump = () => {
  version++
  listeners.forEach((f) => f())
}

function revive(card: FCard): FCard {
  return { ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined }
}

export async function initStore() {
  const [all, kvs] = await Promise.all([db.items.toArray(), db.kv.toArray()])
  for (const it of all) items.set(it.id, { ...it, card: revive(it.card) })
  for (const r of kvs) kv.set(r.key, r.value)
  bump()
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    /* not supported */
  }
}

export function getKV<T>(key: string, fallback: T): T {
  return kv.has(key) ? (kv.get(key) as T) : fallback
}
export async function setKV(key: string, value: any) {
  kv.set(key, value)
  bump()
  await db.kv.put({ key, value })
}

// ---------- settings ----------
export interface Settings {
  showCheck: boolean
  newPerDay: number
  theme: 'system' | 'dark' | 'light'
  sounds: boolean
}
export const DEFAULT_SETTINGS: Settings = { showCheck: true, newPerDay: 30, theme: 'system', sounds: false }
export const getSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...getKV<Partial<Settings>>('settings', {}) })
export const saveSettings = (s: Partial<Settings>) => setKV('settings', { ...getSettings(), ...s })

// ---------- items ----------
export function hasItem(id: string) {
  return items.has(id)
}

/** Register a card as seen (becomes a review item). Returns true if it was new. */
export async function introduce(id: string, source: string, dueInMs = 4 * 3600 * 1000): Promise<boolean> {
  if (items.has(id)) return false
  // A card that has only been read is first tested a few hours later (in-session recall is handled by the feed).
  const it: Item = { id, card: createEmptyCard(new Date(Date.now() + dueInMs)), created: Date.now(), source }
  items.set(id, it)
  bumpNewCount()
  bump()
  await db.items.put(it)
  return true
}

function bumpNewCount() {
  const t = todayKey()
  const cur = getKV<{ day: string; n: number }>('newToday', { day: t, n: 0 })
  const next = cur.day === t ? { day: t, n: cur.n + 1 } : { day: t, n: 1 }
  kv.set('newToday', next)
  db.kv.put({ key: 'newToday', value: next })
}
export const newToday = () => {
  const cur = getKV<{ day: string; n: number }>('newToday', { day: '', n: 0 })
  return cur.day === todayKey() ? cur.n : 0
}

export interface Outcome {
  correct: boolean
  ms?: number
  hint?: boolean
  selfGrade?: Grade // for self-graded cards: overrides the automatic rating
  lowWeight?: boolean
}

/** research.md §1.1: map the answer automatically to an FSRS rating. */
export function autoRating(o: Outcome, reps: number): Grade {
  if (o.selfGrade) return o.selfGrade
  if (!o.correct) return Rating.Again
  const ms = o.ms ?? 4000
  if (o.hint || ms > 8000) return Rating.Hard
  if (!o.lowWeight && ms < 2500 && reps >= 1) return Rating.Easy
  return Rating.Good
}

export interface UndoToken {
  id: string
  prev: Item | null
  logSeq: number
}

export async function answer(id: string, o: Outcome, source: string): Promise<{ rating: Grade; undo: UndoToken }> {
  const now = new Date()
  const prev = items.get(id) || null
  const card = prev ? prev.card : createEmptyCard(now)
  const rating = autoRating(o, card.reps)
  const rec = scheduler.next(card, now, rating)
  const it: Item = { id, card: rec.card, created: prev?.created ?? Date.now(), source: prev?.source ?? source, lastCorrect: o.correct }
  items.set(id, it)
  if (!prev) bumpNewCount()
  const row: LogRow = {
    itemId: id,
    ts: now.getTime(),
    rating,
    state: card.state,
    elapsed: card.last_review ? (now.getTime() - new Date(card.last_review).getTime()) / 86400000 : 0,
    ms: o.ms ?? 0,
    correct: o.correct,
    source,
  }
  recordActivity(o.correct, card.state !== State.New)
  bump()
  const [, seq] = await Promise.all([db.items.put(it), db.log.add(row)])
  return { rating, undo: { id, prev, logSeq: seq as number } }
}

export async function undoAnswer(t: UndoToken) {
  if (t.prev) {
    items.set(t.id, t.prev)
    await db.items.put(t.prev)
  } else {
    items.delete(t.id)
    await db.items.delete(t.id)
  }
  await db.log.delete(t.logSeq)
  const day = todayKey()
  const act = getKV<Record<string, [number, number, number, number]>>('activity', {})
  if (act[day]) act[day][0] = Math.max(0, act[day][0] - 1)
  await setKV('activity', act)
}

// activity[day] = [answers, correct, reviewsOfLearnedItems, correctOfThose]
function recordActivity(correct: boolean, wasReview: boolean) {
  const day = todayKey()
  const act = { ...getKV<Record<string, number[]>>('activity', {}) }
  const a = (act[day] || [0, 0, 0, 0]).slice()
  a[0]++
  if (correct) a[1]++
  if (wasReview) {
    a[2]++
    if (correct) a[3]++
  }
  act[day] = a
  kv.set('activity', act)
  db.kv.put({ key: 'activity', value: act })
}

export function isDue(it: Item, now = Date.now()) {
  return it.card.due.getTime() <= now
}
export function dueItems(now = Date.now(), filter?: (id: string) => boolean): Item[] {
  const out: Item[] = []
  for (const it of items.values()) if (isDue(it, now) && (!filter || filter(it.id))) out.push(it)
  // most overdue first, relative to their interval
  return out.sort((a, b) => a.card.due.getTime() - b.card.due.getTime())
}
export function retrievability(it: Item, now = new Date()): number {
  if (it.card.state === State.New) return 0
  try {
    return scheduler.get_retrievability(it.card, now, false)
  } catch {
    return 0
  }
}

// ---------- streak ----------
export function streakInfo(): { streak: number; doneToday: boolean; best: number } {
  const act = getKV<Record<string, number[]>>('activity', {})
  const active = new Set(Object.keys(act).filter((d) => act[d][0] > 0).map((d) => dayNumber(new Date(d + 'T12:00:00'))))
  const today = dayNumber()
  const doneToday = active.has(today)
  // Count back from today (or yesterday). One missed day per 7 days is forgiven (a "freeze").
  let d = doneToday ? today : today - 1
  let streak = 0
  let lastFreeze = -999
  while (true) {
    if (active.has(d)) {
      streak++
      d--
    } else if (streak > 0 && active.has(d - 1) && d - lastFreeze > 7) {
      lastFreeze = d
      d--
    } else break
  }
  const best = Math.max(streak, getKV<number>('bestStreak', 0))
  if (best > getKV<number>('bestStreak', 0)) setKV('bestStreak', best)
  return { streak, doneToday, best }
}

// ---------- backup ----------
export async function exportProgress(): Promise<Blob> {
  const [it, log, kvs] = await Promise.all([db.items.toArray(), db.log.toArray(), db.kv.toArray()])
  const data = { app: 'culture-app', format: 1, exported: new Date().toISOString(), items: it, log, kv: kvs }
  await setKV('lastBackup', Date.now())
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export async function importProgress(text: string) {
  const data = JSON.parse(text)
  if (data.app !== 'culture-app' || !Array.isArray(data.items)) throw new Error('This file is not a Culture backup.')
  await db.transaction('rw', db.items, db.log, db.kv, async () => {
    await Promise.all([db.items.clear(), db.log.clear(), db.kv.clear()])
    await db.items.bulkPut(data.items)
    await db.log.bulkPut(data.log || [])
    await db.kv.bulkPut(data.kv || [])
  })
  items.clear()
  kv.clear()
  await initStore()
}

export async function resetProgress() {
  await Promise.all([db.items.clear(), db.log.clear()])
  const keep = getKV('settings', {})
  await db.kv.clear()
  items.clear()
  kv.clear()
  await setKV('settings', keep)
  bump()
}

export async function recentLog(days: number): Promise<LogRow[]> {
  return db.log.where('ts').above(Date.now() - days * 86400000).toArray()
}
