import { useCallback, useEffect, useId, useMemo, useRef } from 'react'
import { geoPath, select, zoomIdentity, easeCubicInOut, type ZoomTransform } from 'd3'
import { feature, mesh } from 'topojson-client'
import type { Feature, Geometry } from 'geojson'
import type { GeometryCollection } from 'topojson-specification'
import type { Topo } from '../lib/data'
import { MISSING_FILL } from '../lib/scales'
import { motion, tok } from '../styles/active'

const W = 975
const H = 610

export interface UsMapProps {
  topo: Topo
  /** fill colour per county id; missing → hatch */
  fill: (id: string) => string
  selectedId?: string | null
  /** extra ids drawn with an outline (compare / hover from another chart) */
  highlightIds?: string[]
  /** also circle each highlighted county, so a small one can be found on the whole-US map */
  ringHighlights?: boolean
  focusState?: string | null
  onHover?: (id: string | null, pos: { x: number; y: number } | null) => void
  onSelect?: (id: string) => void
  ariaLabel: string
  /** small locator maps: no interaction, no transitions */
  compact?: boolean
  /** 'state': a layer of whole-state shapes (filled via fill(stateFips)) fades in over the counties */
  level?: 'county' | 'state'
}

type CountyFeature = Feature<Geometry, { name: string; state: string; stateName: string }> & { id: string }

export function useCountyFeatures(topo: Topo) {
  return useMemo(() => {
    const counties = (feature(topo, topo.objects.counties as GeometryCollection) as unknown as { features: CountyFeature[] }).features
    const states = (feature(topo, topo.objects.states as GeometryCollection) as unknown as { features: (Feature & { id: string })[] }).features
    const path = geoPath()
    return {
      counties: counties.map((f) => ({ id: String(f.id), d: path(f) ?? '', f })),
      states: states.map((f) => ({ id: String(f.id), d: path(f) ?? '', f, bounds: path.bounds(f) })),
      stateMesh: path(mesh(topo, topo.objects.states as GeometryCollection, (a, b) => a !== b)) ?? '',
      nation: path(mesh(topo, topo.objects.states as GeometryCollection, (a, b) => a === b)) ?? '',
      path,
    }
  }, [topo])
}

export function UsMap({ topo, fill, selectedId, highlightIds = [], ringHighlights, focusState, onHover, onSelect, ariaLabel, compact, level = 'county' }: UsMapProps) {
  const geo = useCountyFeatures(topo)
  const svgRef = useRef<SVGSVGElement>(null)
  const gRef = useRef<SVGGElement>(null)
  const firstPaint = useRef(true)
  const kRef = useRef(1)
  const patternId = `hatch-${useId().replace(/:/g, '')}`
  const mapFill = useCallback((id: string) => {
    const f = fill(id)
    return f === MISSING_FILL ? `url(#${patternId})` : f
  }, [fill, patternId])

  // Fill colours: d3 transition so measure switches ease over 400 ms.
  useEffect(() => {
    const g = select(gRef.current)
    const paths = g.selectAll<SVGPathElement, unknown>('path.county, path.state-fill')
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (firstPaint.current || compact || reduce) {
      paths.attr('fill', function () {
        return mapFill(this.dataset.id!)
      })
      firstPaint.current = false
    } else {
      paths
        .transition()
        .duration(motion(400))
        .attr('fill', function () {
          return mapFill(this.dataset.id!)
        })
    }
  }, [mapFill, compact, geo])

  // Zoom to a state (or back out) with an animated transform.
  useEffect(() => {
    const g = gRef.current
    if (!g) return
    let t: ZoomTransform = zoomIdentity
    if (focusState) {
      const s = geo.states.find((x) => x.id === focusState)
      if (s) {
        const [[x0, y0], [x1, y1]] = s.bounds
        const k = Math.min(10, 0.88 / Math.max((x1 - x0) / W, (y1 - y0) / H))
        t = zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
      }
    }
    kRef.current = t.k
    svgRef.current?.querySelector(`#${patternId}`)?.setAttribute('patternTransform', `rotate(45) scale(${1 / t.k})`)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    select(g)
      .transition()
      .duration(compact || reduce ? 0 : motion(750))
      .ease(easeCubicInOut)
      .attr('transform', t.toString())
  }, [focusState, geo, compact, patternId])

  const idFromEvent = (e: React.PointerEvent | React.MouseEvent) => (e.target as SVGElement).dataset?.id ?? null
  const posFromEvent = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const selected = selectedId ? geo.counties.find((c) => c.id === selectedId) : null
  const highlights = geo.counties.filter((c) => highlightIds.includes(c.id) && c.id !== selectedId)

  return (
    <svg
      ref={svgRef}
      className={`us-map${compact ? ' compact' : ''}`}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={ariaLabel}
      onPointerMove={
        compact || !onHover
          ? undefined
          : (e) => {
              if (e.pointerType === 'touch') return
              const id = idFromEvent(e)
              onHover(id, id ? posFromEvent(e) : null)
            }
      }
      onPointerLeave={compact || !onHover ? undefined : () => onHover(null, null)}
      onClick={
        compact || !onSelect
          ? undefined
          : (e) => {
              const id = idFromEvent(e)
              if (id) {
                onSelect(id)
                onHover?.(id, posFromEvent(e))
              }
            }
      }
    >
      <defs>
        {/* map-local hatch so it can be counter-scaled when zoomed */}
        <pattern id={patternId} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
          <rect width="5" height="5" fill={tok('--missing-bg')} />
          <line x1="0" y1="0" x2="0" y2="5" stroke={tok('--missing-line')} strokeWidth="1.6" />
        </pattern>
      </defs>
      <g ref={gRef}>
        <g className="counties">
          {geo.counties.map((c) => (
            <path key={c.id} className="county" data-id={c.id} d={c.d} fill={`url(#${patternId})`} />
          ))}
        </g>
        {!compact && (
          <g className={`state-fills${level === 'state' ? ' on' : ''}`} aria-hidden={level !== 'state'}>
            {geo.states.map((s) => (
              <path key={s.id} className="state-fill" data-id={s.id} d={s.d} fill={`url(#${patternId})`} />
            ))}
          </g>
        )}
        <path className="state-borders" d={geo.stateMesh} />
        <path className="nation-border" d={geo.nation} />
        {highlights.map((c) => (
          <path key={c.id} className="county-highlight" d={c.d} />
        ))}
        {ringHighlights &&
          highlights.map((c) => {
            const [cx, cy] = geo.path.centroid(c.f)
            return (
              <g key={`ring-${c.id}`} className="highlight-ring" aria-hidden="true">
                <circle className="halo" cx={cx} cy={cy} r={16} />
                <circle className="line" cx={cx} cy={cy} r={16} />
              </g>
            )
          })}
        {selected && (
          <g className="county-selected" aria-hidden="true">
            <path className="halo" d={selected.d} />
            <path className="line" d={selected.d} />
            {compact && (() => {
              const [cx, cy] = geo.path.centroid(selected.f)
              return <circle className="locator-pin" cx={cx} cy={cy} r={14} />
            })()}
          </g>
        )}
      </g>
    </svg>
  )
}
