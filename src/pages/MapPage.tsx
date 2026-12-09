import { useCallback, useMemo, useState } from 'react'
import type { County, CountyData, Measure, StateRow, Topo } from '../lib/data'
import { loadCounties, loadUsTopo } from '../lib/data'
import { useQuery, hrefFor, navigate, startTour } from '../lib/url'
import { quantileScale, divergingScale } from '../lib/scales'
import { fmt, sourceLine } from '../lib/format'
import { rangeTakeaway, vsReference, percentileOf, betterOrWorse, missingSummary, uncertainExtremes } from '../lib/insights'
import { UsMap } from '../components/UsMap'
import { Legend } from '../components/Legend'
import { CountySearch, ExportButton, MeasurePicker, Tooltip, SourceNote, Skeleton, ErrorState, useAsync, useWidth } from '../components/ui'

export const DEFAULT_MEASURE = 'diabetes'

export function useCountyData() {
  return useAsync(() => Promise.all([loadCounties(), loadUsTopo()]))
}

export function MapPage() {
  const { data, error, loading } = useCountyData()
  if (error) return <ErrorState error={error} />
  if (loading || !data) return <MapSkeleton />
  return <MapView data={data[0]} topo={data[1]} />
}

function MapSkeleton() {
  return (
    <div className="page">
      <div className="skeleton-line wide" />
      <div className="skeleton-line" />
      <div className="map-layout">
        <Skeleton height={460} label="Loading the county map…" />
        <Skeleton height={300} label="Loading details…" />
      </div>
    </div>
  )
}

function MapView({ data, topo }: { data: CountyData; topo: Topo }) {
  // data-ready marks the page as loaded for screenshots and tests
  const [q, setQ] = useQuery()
  const mid = data.measures.some((m) => m.id === q.get('m')) ? q.get('m')! : DEFAULT_MEASURE
  const mi = data.measures.findIndex((m) => m.id === mid)
  const m = data.measures[mi]
  const mode = q.get('mode') === 'diff' ? 'diff' : 'value'
  const level = q.get('geo') === 'state' ? 'state' : 'county'
  const selectedId = level === 'county' ? q.get('c') : null
  const focusState = q.get('st')
  const us = data.us[mi]
  const byId = useMemo(() => new Map(data.counties.map((c) => [c.id, c])), [data])
  const selected = selectedId ? byId.get(selectedId) ?? null : null
  const stateById = useMemo(() => new Map(data.states.map((s) => [s.id, s])), [data])

  const values = useMemo(
    () => (level === 'state' ? data.states : data.counties).map((c) => c.values[mi]),
    [data, mi, level],
  )
  const scale = useMemo(
    () => (mode === 'diff' && us !== null ? divergingScale(values, us, m) : quantileScale(values)),
    [mode, values, us, m],
  )
  // 5-digit ids are counties, 2-digit ids are the state layer
  const fill = useCallback(
    (id: string) => scale.color((id.length === 2 ? stateById.get(id) : byId.get(id))?.values[mi] ?? null),
    [scale, byId, stateById, mi],
  )

  const takeaway = useMemo(
    () =>
      level === 'state'
        ? rangeTakeaway(
            m,
            data.states.filter((s) => s.values[mi] !== null).map((s) => ({ name: s.name, value: s.values[mi]! })),
            'US states',
          )
        : rangeTakeaway(
            m,
            data.counties.filter((c) => c.values[mi] !== null).map((c) => ({ name: `${c.name}, ${c.state}`, value: c.values[mi]! })),
          ),
    [data, m, mi, level],
  )
  // Life expectancy extremes are often tiny counties with very wide intervals: say so under the headline.
  const takeawayNote = useMemo(
    () =>
      level === 'county' && m.id === 'lifeexp'
        ? uncertainExtremes(
            m,
            data.counties.filter((c) => c.values[mi] !== null).map((c) => ({ name: `${c.name}, ${c.state}`, value: c.values[mi]!, ci: c.leCi })),
            10,
          )
        : null,
    [data, m, mi, level],
  )

  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  const [wrapRef, wrapW] = useWidth<HTMLDivElement>()
  const hovered = hover && hover.id.length === 5 ? byId.get(hover.id) : null
  const hoveredState = hover && hover.id.length === 2 ? stateById.get(hover.id) : null

  const states = useMemo(() => {
    const s = new Map<string, string>()
    for (const c of data.counties) s.set(c.id.slice(0, 2), c.stateName)
    return [...s].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data])

  const statesMissing = data.states.filter((s) => s.values[mi] === null).map((s) => s.name)
  const missingNote =
    level === 'state'
      ? statesMissing.length
        ? `No data: ${statesMissing.join(' and ')}`
        : 'No data (none missing for this measure)'
      : missingSummary(data, mi)

  return (
    <div className="page" data-ready="true">
      <header className="page-head">
        <p className="kicker">
          US {level === 'state' ? 'states' : 'counties'} · {m.short}
        </p>
        <h1 className="takeaway">{takeaway}</h1>
        {takeawayNote && <p className="takeaway-note">{takeawayNote}</p>}
        {!q.has('tour') && (
          <button type="button" className="tour-start" onClick={startTour}>
            ▶ Take the 1-minute tour
          </button>
        )}
      </header>

      <div className="controls" role="group" aria-label="Map controls">
        <fieldset className="segmented">
          <legend className="field-label">Show</legend>
          <label className={level === 'county' ? 'on' : ''}>
            <input type="radio" name="geo" checked={level === 'county'} onChange={() => setQ({ geo: null }, { replace: true })} />
            Counties
          </label>
          <label className={level === 'state' ? 'on' : ''}>
            <input type="radio" name="geo" checked={level === 'state'} onChange={() => setQ({ geo: 'state', c: null }, { replace: true })} />
            States
          </label>
        </fieldset>
        <MeasurePicker measures={data.measures} value={mid} onChange={(v) => setQ({ m: v }, { replace: true })} />
        <fieldset className="segmented">
          <legend className="field-label">Color by</legend>
          <label className={mode === 'value' ? 'on' : ''}>
            <input type="radio" name="mode" checked={mode === 'value'} onChange={() => setQ({ mode: null }, { replace: true })} />
            Value
          </label>
          <label className={mode === 'diff' ? 'on' : ''}>
            <input type="radio" name="mode" checked={mode === 'diff'} onChange={() => setQ({ mode: 'diff' }, { replace: true })} />
            vs. US
          </label>
        </fieldset>
        <CountySearch
          counties={data.counties}
          value={selectedId}
          onChange={(id) => setQ({ c: id, st: id ? id.slice(0, 2) : focusState, geo: null })}
        />
        <label className="field">
          <span className="field-label">Zoom to state</span>
          <select value={focusState ?? ''} onChange={(e) => setQ({ st: e.target.value || null })}>
            <option value="">Whole US</option>
            {states.map(([fp, name]) => (
              <option key={fp} value={fp}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="map-layout">
        <figure className="map-figure">
          <Legend measure={m} scale={scale} missingNote={missingNote} reference={{ label: 'the US', value: us }} />
          <div className="map-wrap" ref={wrapRef}>
            <UsMap
              topo={topo}
              fill={fill}
              selectedId={selectedId}
              focusState={focusState}
              level={level}
              ariaLabel={`Map of ${m.label} by US ${level}. ${takeaway} ${level === 'state' ? 'The list beside the map gives every state’s value.' : 'Use the county search to read a single county’s value.'}`}
              onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
              onSelect={(id) =>
                // a state click drills down to that state's counties
                id.length === 2 ? setQ({ geo: null, st: id, c: null }) : setQ({ c: id === selectedId ? null : id })
              }
            />
            {focusState && (
              <button type="button" className="map-reset" onClick={() => setQ({ st: null })}>
                ← Whole US
              </button>
            )}
            {hovered && hover && (
              <Tooltip x={hover.x} y={hover.y} containerWidth={wrapW}>
                <div className="tt-title">
                  {hovered.name}, {hovered.state}
                </div>
                <div className="tt-value">{fmt(hovered.values[mi], m.unit)}</div>
                <div className="tt-sub">{hovered.values[mi] === null ? m.short : vsReference(hovered.values[mi], us, m)}</div>
              </Tooltip>
            )}
            {hoveredState && hover && (
              <Tooltip x={hover.x} y={hover.y} containerWidth={wrapW}>
                <div className="tt-title">{hoveredState.name}</div>
                <div className="tt-value">{fmt(hoveredState.values[mi], m.unit)}</div>
                <div className="tt-sub">
                  {hoveredState.values[mi] === null ? m.short : vsReference(hoveredState.values[mi], us, m)} · click for its counties
                </div>
              </Tooltip>
            )}
          </div>
          <figcaption className="with-export">
            <ExportButton
              onExport={async () => {
                const svg = wrapRef.current?.querySelector<SVGSVGElement>('svg.us-map')
                if (!svg) return
                const { exportMapPng } = await import('../lib/exportPng')
                await exportMapPng({
                  svg,
                  kicker: `US ${level === 'state' ? 'states' : 'counties'} · ${m.short}`,
                  title: takeaway,
                  measure: m,
                  scale,
                  missingNote,
                  refLabel: 'the US',
                  refValue: us,
                  source: `${m.label}. Source: ${sourceLine(m)}. ${level === 'state' && m.stateMethod ? m.stateMethod + ' ' : ''}Gray hatching = no estimate.`,
                  filename: `${level}-map-${m.id}${mode === 'diff' ? '-vs-us' : ''}.png`,
                })
              }}
            />
            <SourceNote>
              {m.label}. Source: {sourceLine(m)}. Gray hatching = no estimate.{' '}
              {level === 'state' && m.stateMethod ? `${m.stateMethod} ` : m.usMethod ? 'US value is an adult-population-weighted average of counties. ' : ''}
              <a href={hrefFor({ view: 'about' })}>About the data</a>
            </SourceNote>
          </figcaption>
        </figure>

        <aside className="details" aria-live="polite">
          {level === 'state' ? (
            <StatesDetails data={data} mi={mi} onPick={(id) => setQ({ geo: null, st: id, c: null })} />
          ) : selected ? (
            <CountyDetails county={selected} data={data} mi={mi} onZoom={() => setQ({ st: selected.id.slice(0, 2) })} onClose={() => setQ({ c: null })} />
          ) : (
            <UsDetails data={data} mi={mi} focusState={focusState} onPick={(id) => setQ({ c: id })} />
          )}
        </aside>
      </div>
    </div>
  )
}

function StatesDetails({ data, mi, onPick }: { data: CountyData; mi: number; onPick: (id: string) => void }) {
  const m = data.measures[mi]
  const ranked = data.states.filter((s) => s.values[mi] !== null).sort((a, b) => b.values[mi]! - a.values[mi]!)
  const missing = data.states.filter((s) => s.values[mi] === null)
  const Row = ({ s }: { s: StateRow }) => (
    <li>
      <button type="button" className="link-button" onClick={() => onPick(s.id)}>
        {s.name}
      </button>
      <span className="num">{fmt(s.values[mi], m.unit)}</span>
    </li>
  )
  return (
    <div>
      <p className="details-kicker">United States</p>
      <p className="big-number">{fmt(data.us[mi], m.unit)}</p>
      <p className="details-sub">{m.label}</p>
      <p className="hint">Click a state to see its counties.</p>
      <div className="rank-list all-states">
        <h2>All states, highest first</h2>
        <ol>
          {ranked.map((s) => (
            <Row key={s.id} s={s} />
          ))}
        </ol>
        {missing.length > 0 && (
          <p className="muted small">
            No estimate: {missing.map((s) => s.name).join(', ')}.{' '}
            <a href={hrefFor({ view: 'about' }) + '#missing'} onClick={(e) => navigate(e, { view: 'about' }, '#missing')}>
              Why?
            </a>
          </p>
        )}
      </div>
    </div>
  )
}

function RankList({ items, title, mi, unit, onPick }: { items: County[]; title: string; mi: number; unit: Measure['unit']; onPick: (id: string) => void }) {
  return (
    <div className="rank-list">
      <h2>{title}</h2>
      <ol>
        {items.map((c) => (
          <li key={c.id}>
            <button type="button" className="link-button" onClick={() => onPick(c.id)}>
              {c.name}, {c.state}
            </button>
            <span className="num">{fmt(c.values[mi], unit)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function UsDetails({ data, mi, focusState, onPick }: { data: CountyData; mi: number; focusState: string | null; onPick: (id: string) => void }) {
  const m = data.measures[mi]
  // Zoomed to a state: the lists rank that state's counties
  const pool = focusState ? data.counties.filter((c) => c.id.startsWith(focusState)) : data.counties
  const stateName = focusState ? pool[0]?.stateName : null
  const ranked = pool.filter((c) => c.values[mi] !== null).sort((a, b) => b.values[mi]! - a.values[mi]!)
  const n = Math.min(5, Math.floor(ranked.length / 2))
  const top = ranked.slice(0, n)
  const bottom = ranked.slice(ranked.length - n).reverse()
  return (
    <div>
      <p className="details-kicker">United States</p>
      <p className="big-number">{fmt(data.us[mi], m.unit)}</p>
      <p className="details-sub">{m.label}</p>
      <p className="hint">Hover over or tap a county to see its value. Click to pin it here.</p>
      {stateName && ranked.length === 0 ? (
        <p className="empty-note">
          No {m.short.toLowerCase()} estimates for {stateName} counties.{' '}
          <a href={hrefFor({ view: 'about' }) + '#missing'} onClick={(e) => navigate(e, { view: 'about' }, '#missing')}>
            Why?
          </a>
        </p>
      ) : (
        <>
          <RankList items={top} title={stateName ? `Highest in ${stateName}` : 'Highest'} mi={mi} unit={m.unit} onPick={onPick} />
          <RankList items={bottom} title={stateName ? `Lowest in ${stateName}` : 'Lowest'} mi={mi} unit={m.unit} onPick={onPick} />
        </>
      )}
    </div>
  )
}

function CountyDetails({
  county,
  data,
  mi,
  onZoom,
  onClose,
}: {
  county: County
  data: CountyData
  mi: number
  onZoom: () => void
  onClose: () => void
}) {
  const m = data.measures[mi]
  const v = county.values[mi]
  const all = data.counties.map((c) => c.values[mi]).filter((x): x is number => x !== null)
  const pct = v !== null ? percentileOf(v, all) : null
  return (
    <div>
      <div className="details-head">
        <p className="details-kicker">{county.stateName}</p>
        <button type="button" className="icon-button" aria-label="Unpin county" onClick={onClose}>
          ×
        </button>
      </div>
      <h2 className="details-title">{county.name}</h2>
      <p className="big-number">{fmt(v, m.unit)}</p>
      <p className="details-sub">{m.label}</p>
      {v !== null && <p className="vs">{vsReference(v, data.us[mi], m)}</p>}
      {m.id === 'lifeexp' && county.leCi && (
        <p className="muted small">
          95% interval: {fmt(county.leCi[0], m.unit).replace(/ yrs$/, '')}–{fmt(county.leCi[1], m.unit)} (County Health Rankings &amp; Roadmaps)
        </p>
      )}
      {pct !== null && <p className="muted small">Higher than {Math.round(pct * 100)}% of US counties.</p>}
      <div className="details-actions">
        <button type="button" onClick={onZoom}>
          Zoom to {county.stateName}
        </button>
        <a className="button-link" href={hrefFor({ view: 'compare', a: county.id, c: null })}>
          Compare…
        </a>
      </div>
      <table className="mini-table">
        <caption className="sr-only">All measures for {county.name}</caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col" className="num">
              County
            </th>
            <th scope="col" className="num">
              US
            </th>
          </tr>
        </thead>
        <tbody>
          {data.measures.map((mm: Measure, i) => {
            const bw = betterOrWorse(county.values[i], data.us[i], mm)
            return (
              <tr key={mm.id} className={i === mi ? 'current' : ''}>
                <th scope="row">{mm.short}</th>
                <td className="num">
                  {bw && bw !== 'same' && <span className={`dot ${bw}`} role="img" aria-label={`${bw} than US`} />}
                  {fmt(county.values[i], mm.unit, { short: true })}
                </td>
                <td className="num muted">{fmt(data.us[i], mm.unit, { short: true })}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="legend-dots small muted">
        <span className="dot worse" /> worse than US <span className="dot better" /> better than US
      </p>
    </div>
  )
}
