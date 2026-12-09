import { useCallback, useMemo, useRef, useState } from 'react'
import { scaleLinear, Delaunay, extent } from 'd3'
import type { County, CountyData, Topo } from '../lib/data'
import { useQuery, hrefFor } from '../lib/url'
import { fmt, fmtAxis, lowerFirst, sourceLine } from '../lib/format'
import { regression, describeR } from '../lib/insights'
import { UsMap } from '../components/UsMap'
import { MeasurePicker, Tooltip, SourceNote, Skeleton, ErrorState, useWidth, CountySearch } from '../components/ui'
import { useCountyData } from './MapPage'
import { tok } from '../styles/active'

export default function ScatterPage() {
  const { data, error, loading } = useCountyData()
  if (error) return <ErrorState error={error} />
  if (loading || !data)
    return (
      <div className="page">
        <div className="skeleton-line wide" />
        <Skeleton height={560} label="Loading counties…" />
      </div>
    )
  return <ScatterView data={data[0]} topo={data[1]} />
}

const M = { top: 16, right: 18, bottom: 52, left: 62 }

function ScatterView({ data, topo }: { data: CountyData; topo: Topo }) {
  const [q, setQ] = useQuery()
  const has = (id: string | null) => !!id && data.measures.some((m) => m.id === id)
  const xid = has(q.get('x')) ? q.get('x')! : 'poverty'
  const yid = has(q.get('y')) ? q.get('y')! : 'diabetes'
  const xi = data.measures.findIndex((m) => m.id === xid)
  const yi = data.measures.findIndex((m) => m.id === yid)
  const xm = data.measures[xi]
  const ym = data.measures[yi]
  const selectedId = q.get('c')
  const compareIds = [q.get('a'), q.get('b')].filter((x): x is string => !!x)

  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const w = Math.max(280, width)
  const h = Math.round(Math.min(560, Math.max(320, w * 0.68)))

  const pts = useMemo(
    () =>
      data.counties
        .filter((c) => c.values[xi] !== null && c.values[yi] !== null)
        .map((c) => ({ c, x: c.values[xi]!, y: c.values[yi]! })),
    [data, xi, yi],
  )
  const missing = data.counties.length - pts.length

  const xs = useMemo(() => scaleLinear().domain(extent(pts, (p) => p.x) as [number, number]).nice().range([M.left, w - M.right]), [pts, w])
  const ys = useMemo(() => scaleLinear().domain(extent(pts, (p) => p.y) as [number, number]).nice().range([h - M.bottom, M.top]), [pts, h])
  const fit = useMemo(() => regression(pts.map((p) => p.x), pts.map((p) => p.y)), [pts])
  const delaunay = useMemo(() => Delaunay.from(pts, (p) => xs(p.x), (p) => ys(p.y)), [pts, xs, ys])

  const [hover, setHover] = useState<{ c: County; px: number; py: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const onMove = useCallback(
    (e: React.PointerEvent) => {
      const r = svgRef.current!.getBoundingClientRect()
      const mx = ((e.clientX - r.left) / r.width) * w
      const my = ((e.clientY - r.top) / r.height) * h
      const i = delaunay.find(mx, my)
      const p = pts[i]
      if (!p) return setHover(null)
      const px = xs(p.x)
      const py = ys(p.y)
      if (Math.hypot(px - mx, py - my) > 40) return setHover(null)
      setHover({ c: p.c, px: (px / w) * r.width, py: (py / h) * r.height })
    },
    [delaunay, pts, xs, ys, w, h],
  )

  const sameMeasure = xid === yid
  const rText = describeR(fit.r)
  const takeaway = sameMeasure
    ? 'Pick two different measures to see how they move together.'
    : Math.abs(fit.r) < 0.2
      ? `Across counties, ${lowerFirst(xm.short)} tells you little about ${lowerFirst(ym.short)} (r = ${fit.r.toFixed(2)}).`
      : `Counties with higher ${lowerFirst(xm.short)} tend to have ${fit.r > 0 ? 'higher' : 'lower'} ${lowerFirst(ym.short)} — a ${rText} relationship (r = ${fit.r.toFixed(2)}).`

  const [x0, x1] = xs.domain()
  const special = new Map<string, 'selected' | 'a' | 'b'>()
  compareIds.forEach((id, i) => special.set(id, i === 0 ? 'a' : 'b'))
  if (selectedId) special.set(selectedId, 'selected')
  const byId = new Map(data.counties.map((c) => [c.id, c]))
  const labelled = [...special].map(([id, kind]) => ({ c: byId.get(id), kind })).filter((s) => s.c && s.c.values[xi] !== null && s.c.values[yi] !== null)

  const locatorFill = useCallback(() => tok('--context-fill'), [])

  return (
    <div className="page" data-ready="true">
      <header className="page-head">
        <p className="kicker">Explore relationships · {pts.length.toLocaleString('en-US')} counties</p>
        <h1 className="takeaway">{takeaway}</h1>
      </header>

      <div className="controls" role="group" aria-label="Choose measures">
        <MeasurePicker measures={data.measures} value={xid} onChange={(v) => setQ({ x: v }, { replace: true })} label="Horizontal axis (x)" />
        <button type="button" className="swap" aria-label="Swap axes" onClick={() => setQ({ x: yid, y: xid }, { replace: true })}>
          ⇄
        </button>
        <MeasurePicker measures={data.measures} value={yid} onChange={(v) => setQ({ y: v }, { replace: true })} label="Vertical axis (y)" />
        <CountySearch counties={data.counties} value={selectedId} label="Highlight a county" onChange={(id) => setQ({ c: id }, { replace: true })} />
      </div>

      <div className="scatter-layout">
        <figure className="scatter-figure">
          <div className="map-wrap" ref={wrapRef}>
            <svg
              ref={svgRef}
              className="scatter"
              viewBox={`0 0 ${w} ${h}`}
              role="img"
              aria-label={`Scatter plot of ${xm.label} (x) against ${ym.label} (y) for ${pts.length} counties. Correlation r = ${fit.r.toFixed(2)}. ${takeaway}`}
              onPointerMove={onMove}
              onPointerLeave={(e) => e.pointerType !== 'touch' && setHover(null)}
              onClick={() => hover && setQ({ c: hover.c.id === selectedId ? null : hover.c.id }, { replace: true })}
            >
              <defs>
                <clipPath id="plot-clip">
                  <rect x={M.left} y={M.top} width={w - M.left - M.right} height={h - M.top - M.bottom} />
                </clipPath>
              </defs>
              {/* grid + axes */}
              {ys.ticks(6).map((t) => (
                <g key={`y${t}`} transform={`translate(0,${ys(t)})`}>
                  <line x1={M.left} x2={w - M.right} className="grid" />
                  <text x={M.left - 8} dy="0.32em" textAnchor="end" className="tick">
                    {fmtAxis(t, ym.unit)}
                  </text>
                </g>
              ))}
              {xs.ticks(w < 500 ? 4 : 7).map((t) => (
                <g key={`x${t}`} transform={`translate(${xs(t)},0)`}>
                  <line y1={M.top} y2={h - M.bottom} className="grid" />
                  <text y={h - M.bottom + 18} textAnchor="middle" className="tick">
                    {fmtAxis(t, xm.unit)}
                  </text>
                </g>
              ))}
              <text x={(M.left + w - M.right) / 2} y={h - 10} textAnchor="middle" className="axis-label">
                {xm.short} →
              </text>
              <text transform={`translate(16,${(M.top + h - M.bottom) / 2}) rotate(-90)`} textAnchor="middle" className="axis-label">
                {ym.short} →
              </text>

              <g className="dots">
                {pts.map((p) => (
                  <circle key={p.c.id} r={w < 500 ? 2.2 : 2.8} style={{ transform: `translate(${xs(p.x)}px, ${ys(p.y)}px)` }} />
                ))}
              </g>
              {!sameMeasure && (
                <line className="fit" clipPath="url(#plot-clip)" x1={xs(x0)} y1={ys(fit.intercept + fit.slope * x0)} x2={xs(x1)} y2={ys(fit.intercept + fit.slope * x1)} />
              )}
              {labelled.map(({ c, kind }) => (
                <g key={c!.id} className={`special ${kind}`} style={{ transform: `translate(${xs(c!.values[xi]!)}px, ${ys(c!.values[yi]!)}px)` }}>
                  <circle r={6} />
                  <text x={9} dy="0.32em">
                    {c!.name}, {c!.state}
                  </text>
                </g>
              ))}
              {hover && (
                <circle className="hover-ring" r={7} cx={xs(hover.c.values[xi]!)} cy={ys(hover.c.values[yi]!)} />
              )}
            </svg>
            {hover && (
              <Tooltip x={hover.px} y={hover.py} containerWidth={width}>
                <div className="tt-title">
                  {hover.c.name}, {hover.c.state}
                </div>
                <div className="tt-sub">
                  {xm.short}: <strong>{fmt(hover.c.values[xi], xm.unit)}</strong>
                </div>
                <div className="tt-sub">
                  {ym.short}: <strong>{fmt(hover.c.values[yi], ym.unit)}</strong>
                </div>
                <div className="tt-sub">Click to select · see it on the map →</div>
              </Tooltip>
            )}
          </div>
          <figcaption>
            <p className="caveat">
              <strong>Correlation isn’t causation.</strong> Counties that differ on one measure usually differ on many others too (age, income,
              rurality), so a line like this shows that two things travel together, not that one causes the other.
            </p>
            <SourceNote>
              x: {xm.label} ({sourceLine(xm)}). y: {ym.label} ({sourceLine(ym)}). Each dot is a county; the line is an ordinary least-squares fit
              (slope {fit.slope.toFixed(2)}). r is the Pearson correlation across {fit.n.toLocaleString('en-US')} counties
              {missing ? `; ${missing} counties without both values are left out` : ''}.
            </SourceNote>
          </figcaption>
        </figure>

        <aside className="scatter-side">
          <div className="stat-block">
            <p className="details-kicker">Correlation</p>
            <p className="big-number">r = {fit.r.toFixed(2)}</p>
            <p className="details-sub">{sameMeasure ? 'Same measure on both axes.' : `A ${rText} relationship.`}</p>
          </div>
          <div className="locator">
            <p className="details-kicker">Where is it?</p>
            <UsMap
              topo={topo}
              fill={locatorFill}
              compact
              selectedId={hover?.c.id ?? selectedId}
              highlightIds={compareIds}
              ariaLabel={hover ? `Locator map showing ${hover.c.name}, ${hover.c.stateName}` : 'Locator map of US counties'}
            />
            {(hover?.c ?? (selectedId ? byId.get(selectedId) : null)) && (
              <p className="small">
                {(() => {
                  const c = hover?.c ?? byId.get(selectedId!)!
                  return (
                    <>
                      <strong>
                        {c.name}, {c.stateName}
                      </strong>{' '}
                      · <a href={hrefFor({ view: null, m: yid, c: c.id, st: c.id.slice(0, 2) })}>Open on the map</a>
                    </>
                  )
                })()}
              </p>
            )}
            {!hover && !selectedId && <p className="hint">Hover over a dot to see where that county is.</p>}
          </div>
          {selectedId && (
            <button type="button" onClick={() => setQ({ c: null }, { replace: true })}>
              Clear selection
            </button>
          )}
        </aside>
      </div>
    </div>
  )
}
