// Checks every content file in public/data before a build.
// Fatal problems (broken JSON, duplicate card ids) stop the build so a bad file never goes live.
// Smaller problems are printed as warnings; the app skips anything it can't use.
import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve('public/data')
let fatal = 0
let warn = 0
const err = (m) => (fatal++, console.error('ERROR  ' + m))
const w = (m) => (warn++, console.warn('warn   ' + m))
const read = (p) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, p), 'utf8'))
  } catch (e) {
    err(`${p}: not valid JSON (${e.message})`)
    return null
  }
}
const list = (sub) => (fs.existsSync(path.join(dir, sub)) ? fs.readdirSync(path.join(dir, sub)).filter((f) => f.endsWith('.json')).map((f) => `${sub}/${f}`) : [])

const ids = new Map()
const checkCard = (c, file) => {
  if (!c || !c.id) return err(`${file}: a card has no id`)
  if (ids.has(c.id)) err(`${file}: duplicate card id ${c.id} (also in ${ids.get(c.id)})`)
  ids.set(c.id, file)
  if (c.type === 'question') {
    if (!c.question) w(`${file}: ${c.id} is a question with no question text`)
    if (!Array.isArray(c.options) || c.options.length < 2) w(`${file}: ${c.id} has fewer than 2 options`)
    else if (!c.options.includes(c.answer)) w(`${file}: ${c.id} answer "${c.answer}" is not one of its options`)
  } else if (!c.title && !c.body) w(`${file}: ${c.id} has no title or body`)
}

const countries = read('countries.json') || []
const isos = new Set(countries.map((c) => c.iso2))
for (const c of countries) {
  if (!c.iso2 || !c.name) err(`countries.json: entry without iso2/name`)
  if (c.flag_file && !fs.existsSync(path.join(dir, c.flag_file))) w(`countries.json: ${c.iso2} flag file ${c.flag_file} missing`)
}
let nCards = 0
for (const f of list('country_lessons')) {
  const d = read(f)
  if (!d) continue
  if (!Array.isArray(d.countries)) err(`${f}: expected a "countries" list`)
  for (const s of d.countries || []) {
    if (!isos.has(s.country)) w(`${f}: country ${s.country} not in countries.json`)
    for (const c of s.cards || []) (checkCard(c, f), nCards++)
  }
}
for (const f of list('topics')) {
  const d = read(f)
  if (!d) continue
  if (!Array.isArray(d.units)) err(`${f}: expected a "units" list`)
  for (const u of d.units || []) for (const c of u.cards || []) (checkCard(c, f), nCards++)
}
const cities = read('cities.json') || []
const tl = read('timeline.json')
const conn = read('connections.json')
for (const p of conn?.puzzles || []) if (p.groups?.length !== 4 || p.groups.some((g) => g.items?.length !== 4)) w(`connections.json: ${p.id} is not 4 groups of 4 (it will be skipped)`)
for (const m of ['maps/countries-110m.json', 'maps/countries-50m.json']) read(m)

console.log(`\nData check: ${countries.length} countries, ${cities.length} cities, ${nCards} cards, ${tl?.events?.length ?? 0} timeline events, ${conn?.puzzles?.length ?? 0} puzzles.`)
console.log(`${fatal} errors, ${warn} warnings.`)
process.exit(fatal ? 1 : 0)
