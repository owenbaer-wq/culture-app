import { feature } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { dataUrl } from '../data/load'
import type { Content } from '../data/types'

export type CountryFeature = Feature<Geometry, { name: string }> & { iso?: string }

const cache = new Map<string, Promise<CountryFeature[]>>()

// Features without an ISO numeric id (see handoff.md §4)
const SPECIAL: Record<string, string> = { XK: 'XK', SOL: 'SO', CYN: 'CY' }

export function loadMap(content: Content, detail: '110m' | '50m'): Promise<CountryFeature[]> {
  const key = detail
  if (!cache.has(key)) {
    const p = fetch(dataUrl(`maps/countries-${detail}.json`))
      .then((r) => r.json())
      .then((topo) => {
        const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry, { name: string }>
        const byCcn = new Map<string, string>()
        for (const c of content.countries) if (c.ccn3) byCcn.set(String(c.ccn3).padStart(3, '0'), c.iso2)
        return fc.features.map((f) => {
          const id = String(f.id ?? '')
          const iso = SPECIAL[id] || byCcn.get(id.padStart(3, '0'))
          return Object.assign(f, { iso }) as CountryFeature
        })
      })
    cache.set(key, p)
  }
  return cache.get(key)!
}
