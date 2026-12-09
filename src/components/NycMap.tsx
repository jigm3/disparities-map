import { useCallback, useEffect, useId, useMemo, useRef } from 'react'
import { geoMercator, geoPath, select, zoomIdentity, easeCubicInOut } from 'd3'
import { feature } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection } from 'topojson-specification'
import type { Topo } from '../lib/data'
import { MISSING_FILL } from '../lib/scales'
import { motion, tok } from '../styles/active'

export const NYC_W = 800
export const NYC_H = 760

export type NycFeature = Feature<Geometry, { name: string; borough: string; residential?: boolean }> & { id: string }

export type NycLayer = 'nta' | 'uhf' | 'tract'

export function useNycFeatures(topo: Topo, layer: NycLayer, layerTopo?: Topo) {
  return useMemo(() => {
    const src = layerTopo ?? topo
    const fc = feature(src, src.objects[layer] as GeometryCollection) as unknown as FeatureCollection<Geometry, NycFeature['properties']>
    const all = feature(topo, topo.objects.nta as GeometryCollection) as unknown as FeatureCollection
    // One projection for both layers, fitted to the whole city, so switching layers keeps the frame.
    const projection = geoMercator().fitExtent(
      [
        [12, 12],
        [NYC_W - 12, NYC_H - 12],
      ],
      all,
    )
    const path = geoPath(projection)
    const features = (fc.features as NycFeature[]).map((f) => ({ id: String(f.id), f, d: path(f) ?? '', bounds: path.bounds(f) }))
    return { features, path }
  }, [topo, layer, layerTopo])
}

interface Props {
  topo: Topo
  layer: NycLayer
  /** topology holding the layer when it isn't in `topo` (Queens tracts); projected in `topo`'s frame */
  layerTopo?: Topo
  fill: (id: string) => string
  selectedId?: string | null
  /** borough name to zoom to, or null for all five */
  focusBorough: string | null
  onHover?: (id: string | null, pos: { x: number; y: number } | null) => void
  onSelect?: (id: string) => void
  ariaLabel: string
}

export function NycMap({ topo, layer, layerTopo, fill, selectedId, focusBorough, onHover, onSelect, ariaLabel }: Props) {
  const { features } = useNycFeatures(topo, layer, layerTopo)
  const svgRef = useRef<SVGSVGElement>(null)
  const gRef = useRef<SVGGElement>(null)
  const first = useRef(true)
  const patternId = `nyc-hatch-${useId().replace(/:/g, '')}`

  const mapFill = useCallback(
    (id: string) => {
      const f = fill(id)
      return f === MISSING_FILL ? `url(#${patternId})` : f
    },
    [fill, patternId],
  )

  useEffect(() => {
    const paths = select(gRef.current).selectAll<SVGPathElement, unknown>('path.area')
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (first.current || reduce) {
      paths.attr('fill', function () {
        return mapFill(this.dataset.id!)
      })
      first.current = false
    } else {
      paths
        .transition()
        .duration(motion(400))
        .attr('fill', function () {
          return mapFill(this.dataset.id!)
        })
    }
  }, [mapFill, features])

  useEffect(() => {
    let t = zoomIdentity
    if (focusBorough) {
      const fs = features.filter((f) => f.f.properties.borough === focusBorough)
      if (fs.length) {
        const x0 = Math.min(...fs.map((f) => f.bounds[0][0]))
        const y0 = Math.min(...fs.map((f) => f.bounds[0][1]))
        const x1 = Math.max(...fs.map((f) => f.bounds[1][0]))
        const y1 = Math.max(...fs.map((f) => f.bounds[1][1]))
        const k = Math.min(4, 0.94 / Math.max((x1 - x0) / NYC_W, (y1 - y0) / NYC_H))
        t = zoomIdentity.translate(NYC_W / 2, NYC_H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
      }
    }
    svgRef.current?.querySelector(`#${patternId}`)?.setAttribute('patternTransform', `rotate(45) scale(${1 / t.k})`)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    select(gRef.current).transition().duration(reduce ? 0 : motion(700)).ease(easeCubicInOut).attr('transform', t.toString())
  }, [focusBorough, features, patternId])

  const idOf = (e: React.PointerEvent | React.MouseEvent) => (e.target as SVGElement).dataset?.id ?? null
  const posOf = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const selected = features.find((f) => f.id === selectedId)

  return (
    <svg
      ref={svgRef}
      className="nyc-map"
      viewBox={`0 0 ${NYC_W} ${NYC_H}`}
      role="img"
      aria-label={ariaLabel}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch' || !onHover) return
        const id = idOf(e)
        onHover(id, id ? posOf(e) : null)
      }}
      onPointerLeave={() => onHover?.(null, null)}
      onClick={(e) => {
        const id = idOf(e)
        if (id && onSelect) {
          onSelect(id)
          onHover?.(id, posOf(e))
        }
      }}
    >
      <defs>
        <pattern id={patternId} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
          <rect width="5" height="5" fill={tok('--missing-bg')} />
          <line x1="0" y1="0" x2="0" y2="5" stroke={tok('--missing-line')} strokeWidth="1.6" />
        </pattern>
      </defs>
      <g ref={gRef}>
        {features.map((f) => (
          <path key={f.id} className={`area${f.f.properties.residential === false ? ' nonres' : ''}${focusBorough && f.f.properties.borough !== focusBorough ? ' out' : ''}`} data-id={f.id} d={f.d} fill={`url(#${patternId})`} />
        ))}
        {selected && (
          <g className="area-selected" aria-hidden="true">
            <path className="halo" d={selected.d} />
            <path className="line" d={selected.d} />
          </g>
        )}
      </g>
    </svg>
  )
}
