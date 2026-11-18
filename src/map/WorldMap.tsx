import { useEffect, useMemo, useRef, useState } from 'react'
import { geoEqualEarth, geoMercator, geoPath, type GeoProjection } from 'd3-geo'
import { select } from 'd3-selection'
import 'd3-transition'
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import { useContent } from '../app'
import { loadMap, type CountryFeature } from './geo'

export interface WorldMapProps {
  detail?: '110m' | '50m'
  fill: (iso: string | undefined) => string
  onTap?: (iso: string) => void
  /** ISO codes that should be drawn/tappable (others are drawn muted and ignored). Default: all. */
  active?: Set<string>
  /** Fit the view to these countries (e.g. a region). */
  focus?: string[]
  highlight?: string | null
  height?: number | string
  markerFor?: (iso: string) => boolean // countries that should get a circle marker
}

const W = 1000
const H = 560
const SMALL_AREA = 40 // projected px² at zoom 1 below which a country gets a circle marker

export default function WorldMap({ detail = '110m', fill, onTap, active, focus, highlight, height = '100%', markerFor }: WorldMapProps) {
  const content = useContent()
  const [features, setFeatures] = useState<CountryFeature[] | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const gRef = useRef<SVGGElement>(null)
  const markersRef = useRef<SVGGElement>(null)
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const tRef = useRef<ZoomTransform>(zoomIdentity)

  useEffect(() => {
    let alive = true
    loadMap(content, detail).then((f) => alive && setFeatures(f))
    return () => {
      alive = false
    }
  }, [content, detail])

  const projection: GeoProjection = useMemo(() => {
    if (focus && focus.length) {
      // Fit to the countries' label points: shapes include far-away overseas parts (e.g. France, Norway).
      const pts = focus.filter((iso) => iso !== 'RU').map((iso) => content.byIso.get(iso)?.latlng).filter(Boolean).map((ll) => [ll![1], ll![0]])
      return geoMercator().fitExtent([[40, 40], [W - 40, H - 40]], { type: 'MultiPoint', coordinates: pts } as any)
    }
    const p = geoEqualEarth()
    const world = features?.filter((f) => f.iso !== 'AQ')
    if (world?.length) p.fitExtent([[8, 8], [W - 8, H - 8]], { type: 'FeatureCollection', features: world } as any)
    else p.fitSize([W, H], { type: 'Sphere' } as any)
    return p
  }, [features, focus, content])

  const path = useMemo(() => geoPath(projection), [projection])

  const drawn = useMemo(() => {
    if (!features) return []
    return features.map((f) => ({ f, d: path(f) || '', area: path.area(f) }))
  }, [features, path])

  // Countries that need a circle marker: too small to tap, or missing from the map.
  const markers = useMemo(() => {
    if (!features) return []
    const areaByIso = new Map<string, number>()
    for (const x of drawn) if (x.f.iso) areaByIso.set(x.f.iso, (areaByIso.get(x.f.iso) || 0) + x.area)
    const out: { iso: string; x: number; y: number }[] = []
    for (const c of content.countries) {
      if (active && !active.has(c.iso2)) continue
      if (!c.latlng) continue
      const a = areaByIso.get(c.iso2)
      const need = markerFor ? markerFor(c.iso2) : a == null || a < SMALL_AREA
      if (!need) continue
      const xy = projection([c.latlng[1], c.latlng[0]])
      if (!xy || xy[0] < -50 || xy[0] > W + 50 || xy[1] < -50 || xy[1] > H + 50) continue
      out.push({ iso: c.iso2, x: xy[0], y: xy[1] })
    }
    return out
  }, [features, drawn, content, active, projection, markerFor])

  const placeMarkers = (t: ZoomTransform) => {
    const g = markersRef.current
    if (!g) return
    const r = 7 / Math.sqrt(t.k) + 2
    g.querySelectorAll('circle').forEach((el) => {
      const x = Number(el.dataset.x)
      const y = Number(el.dataset.y)
      el.setAttribute('cx', String(t.applyX(x)))
      el.setAttribute('cy', String(t.applyY(y)))
      el.setAttribute('r', String(r))
    })
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 40])
      .translateExtent([[-100, -100], [W + 100, H + 100]])
      .on('zoom', (ev) => {
        tRef.current = ev.transform
        gRef.current?.setAttribute('transform', ev.transform.toString())
        placeMarkers(ev.transform)
      })
    zoomRef.current = z
    select(svg).call(z).on('dblclick.zoom', null)
    return () => {
      select(svg).on('.zoom', null)
    }
  }, [])

  useEffect(() => {
    placeMarkers(tRef.current)
  }, [markers])

  // Reset zoom when the focus changes
  useEffect(() => {
    if (svgRef.current && zoomRef.current) select(svgRef.current).call(zoomRef.current.transform, zoomIdentity)
  }, [focus?.join(',')])

  const tapAt = (clientX: number, clientY: number) => {
    if (!onTap || !svgRef.current) return
    // Tapped the sea: pick the nearest country within ~30 screen px (research.md §4.3)
    const rect = svgRef.current.getBoundingClientRect()
    const scale = rect.width / W
    const sx = (clientX - rect.left) / scale
    const sy = (clientY - rect.top) / scale
    const t = tRef.current
    let best: string | null = null
    let bestD = 30 / scale
    for (const c of content.countries) {
      if (active && !active.has(c.iso2)) continue
      if (!c.latlng) continue
      const xy = projection([c.latlng[1], c.latlng[0]])
      if (!xy) continue
      const d = Math.hypot(t.applyX(xy[0]) - sx, t.applyY(xy[1]) - sy)
      if (d < bestD) {
        bestD = d
        best = c.iso2
      }
    }
    if (best) onTap(best)
  }

  const zoomBy = (k: number) => {
    if (svgRef.current && zoomRef.current) select(svgRef.current).transition().duration(250).call(zoomRef.current.scaleBy as any, k)
  }

  return (
    <div className="worldmap" style={{ height }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onClick={(e) => {
          const el = e.target as Element
          const iso = el.getAttribute('data-iso')
          if (iso && onTap) {
            if (!active || active.has(iso)) onTap(iso)
            return
          }
          tapAt(e.clientX, e.clientY)
        }}
      >
        <rect x={-2000} y={-2000} width={5000} height={5000} className="sea" />
        <g ref={gRef}>
          {drawn.map(({ f, d }, i) => (
            <path
              key={i}
              d={d}
              data-iso={f.iso && (!active || active.has(f.iso)) ? f.iso : undefined}
              fill={f.iso === highlight ? 'var(--accent)' : fill(f.iso)}
              className={'land' + (active && f.iso && !active.has(f.iso) ? ' muted' : '')}
            />
          ))}
        </g>
        <g ref={markersRef}>
          {markers.map((m) => (
            <circle
              key={m.iso}
              data-iso={m.iso}
              data-x={m.x}
              data-y={m.y}
              cx={m.x}
              cy={m.y}
              r={9}
              className="marker"
              fill={m.iso === highlight ? 'var(--accent)' : fill(m.iso)}
            />
          ))}
        </g>
      </svg>
      {!features && <div className="map-loading">Loading map…</div>}
      <div className="map-zoom">
        <button aria-label="Zoom in" onClick={() => zoomBy(2)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => zoomBy(0.5)}>
          −
        </button>
      </div>
    </div>
  )
}
