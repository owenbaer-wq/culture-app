// Which countries a game uses: the whole world, a continent, a region, islands, etc.
// A scope is a short string id so it can live in a route and in saved settings.

import type { Content, Country } from '../data/types'
import { isSovereign } from '../data/gen'

export const CONTINENTS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania']

// Sovereign states that lie entirely on islands (including ones that share an island).
const ISLAND_STATES = new Set([
  'AG', 'BS', 'BH', 'BB', 'CV', 'KM', 'CU', 'CY', 'DM', 'DO', 'FJ', 'GD', 'HT', 'IS', 'ID', 'IE', 'JM', 'JP', 'KI', 'LK', 'MG', 'MV',
  'MT', 'MH', 'MU', 'FM', 'NR', 'NZ', 'PW', 'PG', 'PH', 'KN', 'LC', 'VC', 'WS', 'SC', 'SG', 'SB', 'ST', 'TW', 'TL', 'TO', 'TT', 'TV',
  'VU', 'GB',
])
// Territories that are not islands
const MAINLAND_TERRITORIES = new Set(['GF', 'GI', 'HK', 'MO', 'EH'])
const SMALL_KM2 = 25000

export interface Scope {
  id: string
  label: string
  /** pick countries; territories are added separately */
  test: (c: Country) => boolean
}

export function scopes(content: Content): { group: string; items: Scope[] }[] {
  const subs = (cont: string) =>
    [...new Set(content.countries.filter((c) => c.region === cont && isSovereign(c)).map((c) => c.subregion))].sort()
  return [
    {
      group: 'Everything',
      items: [{ id: 'world', label: 'All countries', test: () => true }],
    },
    {
      group: 'Continents',
      items: CONTINENTS.map((r) => ({ id: 'region:' + r, label: r, test: (c: Country) => c.region === r })),
    },
    ...CONTINENTS.map((r) => ({
      group: r + ' by region',
      items: subs(r).map((s) => ({ id: 'sub:' + s, label: s, test: (c: Country) => c.subregion === s })),
    })),
    {
      group: 'Special',
      items: [
        { id: 'islands', label: 'Islands only', test: (c: Country) => (isSovereign(c) ? ISLAND_STATES.has(c.iso2) : !MAINLAND_TERRITORIES.has(c.iso2)) },
        { id: 'landlocked', label: 'Landlocked', test: (c: Country) => !!c.landlocked },
        { id: 'small', label: 'Small countries', test: (c: Country) => (c.area_km2 ?? 0) < SMALL_KM2 },
      ],
    },
  ]
}

export function findScope(content: Content, id?: string): Scope {
  // old routes used a bare continent name
  if (id && !id.includes(':') && CONTINENTS.includes(id)) id = 'region:' + id
  for (const g of scopes(content)) for (const s of g.items) if (s.id === id) return s
  return scopes(content)[0].items[0]
}

/** Countries in a scope. Territories (Greenland, Puerto Rico, ...) only when asked for. */
export function scopePool(content: Content, scopeId?: string, territories = false): Country[] {
  const s = findScope(content, scopeId)
  return content.countries.filter(
    (c) =>
      c.status !== 'antarctic_treaty_area' &&
      (isSovereign(c) || (territories && c.status === 'territory' && !!c.flag_file && !!c.latlng)) &&
      s.test(c),
  )
}

export function scopeLabel(content: Content, scopeId?: string) {
  return findScope(content, scopeId).label
}

// ---------- game options remembered between plays ----------
export interface GameOpts {
  scope: string
  territories: boolean
  length: number // 0 = all
  similar: boolean // flag games: mix in look-alike flags
}
export const DEFAULT_OPTS: GameOpts = { scope: 'world', territories: false, length: 10, similar: true }
