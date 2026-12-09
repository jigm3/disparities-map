import { useCallback, useMemo, useState } from 'react'
import type { County, Measure, NtaData, Topo, TractData, UhfData } from '../lib/data'
import { loadNta, loadNycTopo, loadTracts, loadTractTopo, loadUhf } from '../lib/data'
import { useQuery, hrefFor } from '../lib/url'
import { quantileScale, divergingScale } from '../lib/scales'
import { fmt, sourceLine } from '../lib/format'
import { rangeTakeaway, vsReference, betterOrWorse } from '../lib/insights'
import { NycMap } from '../components/NycMap'
import { Legend } from '../components/Legend'
import { CountySearch, MeasurePicker, Tooltip, SourceNote, Skeleton, ErrorState, useAsync, useWidth } from '../components/ui'
import { tok } from '../styles/active'

export default function NycPage() {
  const [q] = useQuery()
  const wantTracts = q.get('ng') === 'tract'
  // Queens tract files (~280 KB) load only when that view is chosen; load() caches the rest.
  const { data, error, loading } = useAsync(
    () =>
      Promise.all([
        loadNycTopo(),
        loadNta(),
        loadUhf(),
        wantTracts ? Promise.all([loadTracts(), loadTractTopo()]) : Promise.resolve(null),
      ]),
    [wantTracts],
  )
  if (error) return <ErrorState error={error} />
  if (loading || !data || (wantTracts && !data[3]))
    return (
      <div className="page">
        <div className="skeleton-line wide" />
        <div className="map-layout">
          <Skeleton height={560} label="Loading NYC neighborhoods…" />
          <Skeleton height={300} />
        </div>
      </div>
    )
  return <NycView topo={data[0]} nta={data[1]} uhf={data[2]} tracts={data[3]} />
}

interface Row {
  id: string
  name: string
  borough: string
  residential: boolean
  values: (number | null)[]
  ci?: (string | null)[]
  notes?: (string | null)[]
}

const NONRES_FILL = tok('--nonres-fill')

function NycView({ topo, nta, uhf, tracts }: { topo: Topo; nta: NtaData; uhf: UhfData; tracts: [TractData, Topo] | null }) {
  const [q, setQ] = useQuery()
  const ng = q.get('ng')
  const layer = ng === 'uhf' ? 'uhf' : ng === 'tract' && tracts ? 'tract' : 'nta'
  const ds = layer === 'nta' ? nta : layer === 'uhf' ? uhf : tracts![0]
  const measures: Measure[] = ds.measures
  const rows: Row[] = useMemo(
    () =>
      layer === 'nta'
        ? nta.rows
        : // tracts without a CDC estimate are shown as missing (hatched), not as parks
          (layer === 'uhf' ? uhf.rows : tracts![0].rows).map((r) => ({ ...r, residential: true })),
    [layer, nta, uhf, tracts],
  )
  const mid = measures.some((m) => m.id === q.get('nm')) ? q.get('nm')! : 'diabetes'
  const mi = measures.findIndex((m) => m.id === mid)
  const m = measures[mi]
  const focus = layer === 'tract' || q.get('nz') !== 'all' ? 'Queens' : null
  const mode = q.get('mode') === 'diff' ? 'diff' : 'value'
  const city = ds.city[mi]
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const selected = byId.get(q.get('nc') ?? '') ?? null

  // Neighborhoods in the shape the search box expects (borough shown where a county shows its state)
  const searchItems: County[] = useMemo(
    () =>
      rows
        .filter((r) => r.residential)
        .map((r) => ({ id: r.id, name: r.name, state: r.borough, stateName: r.borough, pop: null, values: r.values })),
    [rows],
  )

  const inView = useMemo(() => rows.filter((r) => r.residential && (!focus || r.borough === focus)), [rows, focus])
  const scale = useMemo(() => {
    const vals = rows.filter((r) => r.residential).map((r) => r.values[mi])
    return mode === 'diff' && city !== null ? divergingScale(vals, city, m) : quantileScale(vals)
  }, [rows, mi, mode, city, m])
  const fill = useCallback(
    (id: string) => {
      const r = byId.get(id)
      if (r && !r.residential) return NONRES_FILL
      return scale.color(r?.values[mi] ?? null)
    },
    [byId, scale, mi],
  )

  const placeWord = layer === 'tract' ? 'Queens census tracts' : focus ? `${focus} neighborhoods` : 'NYC neighborhoods'
  const takeaway = rangeTakeaway(
    m,
    inView.filter((r) => r.values[mi] !== null).map((r) => ({ name: r.name, value: r.values[mi]! })),
    placeWord,
  )

  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  const [wrapRef, wrapW] = useWidth<HTMLDivElement>()
  const hovered = hover ? byId.get(hover.id) : null

  const missingCount = inView.filter((r) => r.values[mi] === null).length
  const missingNote =
    layer === 'nta'
      ? `No data${missingCount ? ` (${missingCount} in view)` : ''}. Solid gray: parks, cemeteries and airports with few or no residents`
      : layer === 'tract'
        ? `No estimate for ${missingCount} ${missingCount === 1 ? 'tract' : 'tracts'}`
        : `No data${missingCount ? ` (${missingCount} in view)` : ''}`

  const ranked = [...inView].filter((r) => r.values[mi] !== null).sort((a, b) => b.values[mi]! - a.values[mi]!)

  return (
    <div className="page" data-ready="true">
      <header className="page-head">
        <p className="kicker">
          New York City · {layer === 'nta' ? 'Neighborhood Tabulation Areas' : layer === 'uhf' ? 'United Hospital Fund neighborhoods' : 'Queens census tracts'}
        </p>
        <h1 className="takeaway">{takeaway}</h1>
      </header>

      <div className="controls" role="group" aria-label="NYC map controls">
        <fieldset className="segmented">
          <legend className="field-label">Neighborhoods</legend>
          <label className={layer === 'nta' ? 'on' : ''}>
            <input type="radio" name="ng" checked={layer === 'nta'} onChange={() => setQ({ ng: null, nc: null }, { replace: true })} />
            262 NTAs
          </label>
          <label className={layer === 'uhf' ? 'on' : ''}>
            <input type="radio" name="ng" checked={layer === 'uhf'} onChange={() => setQ({ ng: 'uhf', nc: null }, { replace: true })} />
            42 UHF areas
          </label>
          <label className={layer === 'tract' ? 'on' : ''}>
            <input type="radio" name="ng" checked={layer === 'tract'} onChange={() => setQ({ ng: 'tract', nc: null }, { replace: true })} />
            Queens tracts
          </label>
        </fieldset>
        <MeasurePicker measures={measures} value={mid} onChange={(v) => setQ({ nm: v }, { replace: true })} />
        <fieldset className="segmented">
          <legend className="field-label">Color by</legend>
          <label className={mode === 'value' ? 'on' : ''}>
            <input type="radio" name="nmode" checked={mode === 'value'} onChange={() => setQ({ mode: null }, { replace: true })} />
            Value
          </label>
          <label className={mode === 'diff' ? 'on' : ''}>
            <input type="radio" name="nmode" checked={mode === 'diff'} onChange={() => setQ({ mode: 'diff' }, { replace: true })} />
            vs. NYC
          </label>
        </fieldset>
        {layer !== 'tract' && (
        <fieldset className="segmented">
          <legend className="field-label">Show</legend>
          <label className={focus ? 'on' : ''}>
            <input type="radio" name="nz" checked={!!focus} onChange={() => setQ({ nz: null }, { replace: true })} />
            Queens
          </label>
          <label className={!focus ? 'on' : ''}>
            <input type="radio" name="nz" checked={!focus} onChange={() => setQ({ nz: 'all' }, { replace: true })} />
            All five boroughs
          </label>
        </fieldset>
        )}
        <CountySearch
          counties={searchItems}
          value={selected?.id ?? null}
          label={layer === 'tract' ? 'Find a tract' : 'Find a neighborhood'}
          placeholder={layer === 'tract' ? 'Tract number or neighborhood…' : 'Type a neighborhood…'}
          onChange={(id) => {
            const r = id ? byId.get(id) : null
            setQ({ nc: id, nz: r && focus && r.borough !== focus ? 'all' : q.get('nz') }, { replace: true })
          }}
        />
      </div>

      <div className="map-layout">
        <figure className="map-figure">
          <Legend measure={m} scale={scale} missingNote={missingNote} reference={{ label: 'NYC', value: city }} />
          <div className="map-wrap" ref={wrapRef}>
            <NycMap
              topo={topo}
              layer={layer}
              layerTopo={layer === 'tract' ? tracts![1] : undefined}
              fill={fill}
              selectedId={selected?.id}
              focusBorough={focus}
              ariaLabel={`Map of ${m.label} by ${layer === 'nta' ? 'NYC neighborhood tabulation area' : layer === 'uhf' ? 'UHF neighborhood' : 'Queens census tract'}${focus ? ', zoomed to Queens' : ''}. ${takeaway}`}
              onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
              onSelect={(id) => setQ({ nc: id === selected?.id ? null : id }, { replace: true })}
            />
            {focus && layer !== 'tract' && (
              <button type="button" className="map-reset" onClick={() => setQ({ nz: 'all' }, { replace: true })}>
                Show all five boroughs
              </button>
            )}
            {hovered && hover && (
              <Tooltip x={hover.x} y={hover.y} containerWidth={wrapW}>
                <div className="tt-title">{hovered.name}</div>
                <div className="tt-sub">{hovered.borough}</div>
                {hovered.residential ? (
                  <>
                    <div className="tt-value">{fmt(hovered.values[mi], m.unit)}</div>
                    <div className="tt-sub">{hovered.values[mi] !== null ? vsReference(hovered.values[mi], city, m, 'NYC') : m.short}</div>
                    {hovered.ci?.[mi] && <div className="tt-sub">95% CI {hovered.ci[mi]}</div>}
                    {hovered.notes?.[mi] && <div className="tt-sub">{hovered.notes[mi]}</div>}
                  </>
                ) : (
                  <div className="tt-sub">Park, cemetery or airport: few or no residents</div>
                )}
              </Tooltip>
            )}
          </div>
          <figcaption>
            <SourceNote>
              {m.label}. Source: {sourceLine(m)}.{' '}
              {layer === 'tract'
                ? 'CDC’s census-tract estimates for 2020 tracts, with Census Bureau 2024 tract boundaries (all-water tracts omitted). CDC notes that the smaller the area, the wider the confidence interval: read single tracts with care.'
                : layer === 'nta'
                ? 'Census tracts aggregated to 2020 Neighborhood Tabulation Areas (NYC Department of City Planning) — weighted by adult population for CDC estimates; counts summed for Census data.'
                : 'United Hospital Fund (UHF42) neighborhoods are the areas the NYC Community Health Survey reports on. * = based on small numbers, interpret with caution.'}{' '}
              <a href={hrefFor({ view: 'about' })}>About the data</a>
            </SourceNote>
          </figcaption>
        </figure>

        <aside className="details" aria-live="polite">
          {selected ? (
            <div>
              <div className="details-head">
                <p className="details-kicker">{selected.borough}</p>
                <button type="button" className="icon-button" aria-label="Unpin neighborhood" onClick={() => setQ({ nc: null }, { replace: true })}>
                  ×
                </button>
              </div>
              <h2 className="details-title">{selected.name}</h2>
              {selected.residential ? (
                <>
                  <p className="big-number">{fmt(selected.values[mi], m.unit)}</p>
                  <p className="details-sub">{m.label}</p>
                  {selected.values[mi] !== null && <p className="vs">{vsReference(selected.values[mi], city, m, 'NYC')}</p>}
                  {selected.ci?.[mi] && <p className="muted small">95% confidence interval {selected.ci[mi]}</p>}
                  {selected.notes?.[mi] && <p className="muted small">{selected.notes[mi]}</p>}
                  <table className="mini-table">
                    <caption className="sr-only">All measures for {selected.name}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Measure</th>
                        <th scope="col" className="num">
                          Here
                        </th>
                        <th scope="col" className="num">
                          NYC
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {measures.map((mm, i) => {
                        const bw = betterOrWorse(selected.values[i], ds.city[i], mm)
                        return (
                          <tr key={mm.id} className={i === mi ? 'current' : ''}>
                            <th scope="row">{mm.short}</th>
                            <td className="num">
                              {bw && bw !== 'same' && <span className={`dot ${bw}`} role="img" aria-label={`${bw} than NYC`} />}
                              {fmt(selected.values[i], mm.unit)}
                            </td>
                            <td className="num muted">{fmt(ds.city[i], mm.unit)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </>
              ) : (
                <p className="muted">A park, cemetery or airport with few or no residents, so there is no estimate.</p>
              )}
            </div>
          ) : (
            <div>
              <p className="details-kicker">New York City</p>
              <p className="big-number">{fmt(city, m.unit)}</p>
              <p className="details-sub">{m.label}</p>
              {layer === 'nta' && nta.us[mi] !== null && <p className="muted small">US: {fmt(nta.us[mi], m.unit)}</p>}
              <p className="hint">Hover over or tap a neighborhood to see its value. Click to pin it here.</p>
              <div className="rank-list">
                <h2>Highest in {focus ?? 'NYC'}</h2>
                <ol>
                  {ranked.slice(0, 5).map((r) => (
                    <li key={r.id}>
                      <button type="button" className="link-button" onClick={() => setQ({ nc: r.id }, { replace: true })}>
                        {r.name}
                      </button>
                      <span className="num">{fmt(r.values[mi], m.unit)}</span>
                    </li>
                  ))}
                </ol>
                <h2>Lowest in {focus ?? 'NYC'}</h2>
                <ol>
                  {ranked
                    .slice(-5)
                    .reverse()
                    .map((r) => (
                      <li key={r.id}>
                        <button type="button" className="link-button" onClick={() => setQ({ nc: r.id }, { replace: true })}>
                          {r.name}
                        </button>
                        <span className="num">{fmt(r.values[mi], m.unit)}</span>
                      </li>
                    ))}
                </ol>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
