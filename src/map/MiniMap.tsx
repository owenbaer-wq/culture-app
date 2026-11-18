import { useEffect, useMemo, useState } from 'react'
import { geoOrthographic, geoPath, geoGraticule10 } from 'd3-geo'
import { useContent } from '../app'
import { loadMap, type CountryFeature } from './geo'

/** A small globe centred on a country, with the country highlighted. */
export default function MiniMap({ iso, size = 120, ring = true }: { iso: string; size?: number; ring?: boolean }) {
  const content = useContent()
  const [features, setFeatures] = useState<CountryFeature[] | null>(null)
  useEffect(() => {
    let alive = true
    loadMap(content, '110m').then((f) => alive && setFeatures(f))
    return () => {
      alive = false
    }
  }, [content])
  const c = content.byIso.get(iso)

  const { paths, target, point, sphere, grat } = useMemo(() => {
    const ll = c?.latlng || [0, 0]
    const proj = geoOrthographic()
      .rotate([-ll[1], -ll[0]])
      .translate([size / 2, size / 2])
      .scale(size / 2 - 2)
      .clipAngle(90)
    const path = geoPath(proj)
    const ps: { d: string; hit: boolean }[] = []
    let area = 0
    for (const f of features || []) {
      const d = path(f)
      if (!d) continue
      const hit = f.iso === iso
      if (hit) area += path.area(f)
      ps.push({ d, hit })
    }
    const pt = proj([ll[1], ll[0]])
    return { paths: ps, target: area, point: pt, sphere: path({ type: 'Sphere' } as any) || '', grat: path(geoGraticule10()) || '' }
  }, [features, iso, size, c])

  return (
    <svg className="minimap" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={c ? `${c.name} on a globe` : ''}>
      <path d={sphere} className="mm-sea" />
      <path d={grat} className="mm-grat" />
      {paths.map((p, i) => (
        <path key={i} d={p.d} className={p.hit ? 'mm-hit' : 'mm-land'} />
      ))}
      {ring && point && target < 60 && <circle cx={point[0]} cy={point[1]} r={7} className="mm-ring" />}
      {point && target < 60 && <circle cx={point[0]} cy={point[1]} r={2.5} className="mm-dot" />}
    </svg>
  )
}
