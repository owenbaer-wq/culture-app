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
  /** Fill these countries with an image (e.g. their flag) clipped to the outline. */
  imageFill?: (iso: string) => string | undefined
  /** Called when a tap was too close to several small countries and the map zoomed in instead. */
  onZoomed?: () => void
}

const W = 1000
const H = 560
const SMALL_AREA = 40 // projected px² at zoom 1 below which a country gets a circle marker

export default function WorldMap({ detail = '110m', fill, onTap, active, focus, highlight, height = '100%', markerFor, imageFill, onZoomed }: WorldMapProps) {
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

  /** Screen point -> viewBox point (the SVG is letterboxed by preserveAspectRatio="meet"). */
  const toView = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const s = Math.min(rect.width / W, rect.height / H)
    return { x: (clientX - rect.left - (rect.width - W * s) / 2) / s, y: (clientY - rect.top - (rect.height - H * s) / 2) / s, s }
  }

  const handleTap = (clientX: number, clientY: number, hitIso: string | null) => {
    if (!onTap || !svgRef.current) return
    const { x: sx, y: sy, s } = toView(clientX, clientY)
    const t = tRef.current
    const px = (n: number) => n / s // n CSS pixels in viewBox units
    // Small countries (circle markers) near the finger
    const near: { iso: string; d: number }[] = []
    for (const m of markers) {
      const d = Math.hypot(t.applyX(m.x) - sx, t.applyY(m.y) - sy)
      if (d < px(20)) near.push({ iso: m.iso, d })
    }
    near.sort((a, b) => a.d - b.d)
    let cands = near.map((n) => n.iso)
    // A tap right on a big country wins unless a marker is very close to the finger
    if (hitIso && !cands.includes(hitIso)) {
      if (!near.length || near[0].d > px(9)) cands = [hitIso]
      else cands = [hitIso, ...cands]
    }
    if (cands.length === 1) return onTap(cands[0])
    if (cands.length > 1) {
      // Several small countries under the finger: zoom in on that spot instead of guessing.
      if (t.k < 32 && zoomRef.current) {
        select(svgRef.current).transition().duration(300).call(zoomRef.current.scaleBy as any, 3, [sx, sy])
        onZoomed?.()
        return
      }
      return onTap(cands[0])
    }
    // Tapped the sea: pick the nearest country within ~30 screen px (research.md §4.3)
    let best: string | null = null
    let bestD = px(30)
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

  // Flag (or other image) fills, clipped to each country's outline. The image is placed over the
  // country's largest piece so overseas islands don't stretch it.
  const imagePatterns = useMemo(() => {
    if (!imageFill || !features) return []
    const out: { iso: string; href: string; x: number; y: number; w: number; h: number }[] = []
    const seen = new Set<string>()
    for (const { f } of drawn) {
      const iso = f.iso
      if (!iso || seen.has(iso)) continue
      const href = imageFill(iso)
      if (!href) continue
      seen.add(iso)
      let g: any = f
      if (f.geometry?.type === 'MultiPolygon') {
        let best = -1
        for (const coords of (f.geometry as any).coordinates) {
          const poly = { type: 'Polygon', coordinates: coords } as any
          const a = path.area(poly)
          if (a > best) {
            best = a
            g = poly
          }
        }
      }
      const [[x0, y0], [x1, y1]] = path.bounds(g)
      // keep the flag's 3:2 look: cover the box
      let w = x1 - x0
      let h = y1 - y0
      const cx = (x0 + x1) / 2
      const cy = (y0 + y1) / 2
      if (w / h > 1.5) h = w / 1.5
      else w = h * 1.5
      out.push({ iso, href, x: cx - w / 2, y: cy - h / 2, w, h })
    }
    return out
  }, [imageFill, features, drawn, path])
  const patternIso = new Set(imagePatterns.map((p) => p.iso))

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
          handleTap(e.clientX, e.clientY, iso && (!active || active.has(iso)) ? iso : null)
        }}
      >
        <defs>
          {imagePatterns.map((p) => (
            <pattern key={p.iso} id={'img-' + p.iso} patternUnits="userSpaceOnUse" x={p.x} y={p.y} width={p.w} height={p.h}>
              <image href={p.href} x={0} y={0} width={p.w} height={p.h} preserveAspectRatio="xMidYMid slice" />
            </pattern>
          ))}
          {imagePatterns.map((p) => (
            <pattern key={p.iso} id={'imgc-' + p.iso} patternContentUnits="objectBoundingBox" width={1} height={1}>
              <image href={p.href} x={0} y={0} width={1} height={1} preserveAspectRatio="xMidYMid slice" />
            </pattern>
          ))}
        </defs>
        <rect x={-2000} y={-2000} width={5000} height={5000} className="sea" />
        <g ref={gRef}>
          {drawn.map(({ f, d }, i) => (
            <path
              key={i}
              d={d}
              data-iso={f.iso && (!active || active.has(f.iso)) ? f.iso : undefined}
              fill={f.iso === highlight ? 'var(--accent)' : f.iso && patternIso.has(f.iso) ? `url(#img-${f.iso})` : fill(f.iso)}
              className={'land' + (active && f.iso && !active.has(f.iso) ? ' muted' : '') + (f.iso && f.iso === highlight ? ' hl' : '')}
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
              className={'marker' + (m.iso === highlight ? ' hl' : '')}
              fill={m.iso === highlight ? 'var(--accent)' : patternIso.has(m.iso) ? `url(#imgc-${m.iso})` : fill(m.iso)}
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
