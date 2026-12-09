import { useMemo } from 'react'
import type { County, CountyData } from '../lib/data'
import { loadCounties } from '../lib/data'
import { useQuery, hrefFor } from '../lib/url'
import { fmt, lowerFirst } from '../lib/format'
import { gapSentence } from '../lib/insights'
import { CountySearch, EmptyState, ExportButton, ErrorState, Skeleton, SourceNote, useAsync } from '../components/ui'

export default function ComparePage() {
  // No map on this page, so only the county values are loaded (not the 190 kB of shapes).
  const { data, error, loading } = useAsync(loadCounties)
  if (error) return <ErrorState error={error} />
  if (loading || !data)
    return (
      <div className="page">
        <div className="skeleton-line wide" />
        <Skeleton height={520} label="Loading counties…" />
      </div>
    )
  return <CompareView data={data} />
}

const label = (c: County) => `${c.name}, ${c.state}`

/** Relative size of the gap, used to pick the headline measure. */
function gapScore(a: number | null, b: number | null): number {
  if (a === null || b === null) return 0
  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  return lo > 0 ? hi / lo : 0
}

function CompareView({ data }: { data: CountyData }) {
  const [q, setQ] = useQuery()
  const byId = useMemo(() => new Map(data.counties.map((c) => [c.id, c])), [data])
  const a = byId.get(q.get('a') ?? '') ?? null
  const b = byId.get(q.get('b') ?? '') ?? null

  const suggestions = useMemo(() => {
    // Data-driven example pairs: the highest vs lowest county on two measures, among counties of 100,000+ people.
    const big = data.counties.filter((c) => (c.pop ?? 0) >= 100000)
    const pair = (id: string) => {
      const i = data.measures.findIndex((m) => m.id === id)
      const ranked = big.filter((c) => c.values[i] !== null).sort((x, y) => x.values[i]! - y.values[i]!)
      return { m: data.measures[i], lo: ranked[0], hi: ranked[ranked.length - 1] }
    }
    return [pair('lifeexp'), pair('diabetes'), pair('csmoking')].filter((p) => p.lo && p.hi)
  }, [data])

  const headline = useMemo(() => {
    if (!a || !b) return null
    let best = -1
    let bi = -1
    data.measures.forEach((m, i) => {
      if (m.unit !== 'percent' || !m.source.startsWith('CDC PLACES')) return
      const s = gapScore(a.values[i], b.values[i])
      if (s > best) {
        best = s
        bi = i
      }
    })
    if (bi < 0) return null
    return gapSentence(data.measures[bi], { name: label(a), v: a.values[bi] }, { name: label(b), v: b.values[bi] })
  }, [a, b, data])

  const sources = [...new Set(data.measures.map((m) => (m.source.includes(m.year) ? m.source : `${m.source} (${m.year})`)))]

  return (
    <div className="page" data-ready="true">
      <header className="page-head">
        <p className="kicker">Compare two places</p>
        <h1 className="takeaway">
          {a && b ? (a.id === b.id ? 'Pick two different counties to compare.' : `The widest health gap: ${lowerFirst(headline ?? '')}`) : 'Pick any two US counties to see how their health compares.'}
        </h1>
      </header>

      <div className="controls compare-controls" role="group" aria-label="Choose counties">
        <div className="compare-pick a">
          <CountySearch counties={data.counties} value={a?.id ?? null} onChange={(id) => setQ({ a: id }, { replace: true })} label="First county" />
        </div>
        <button
          type="button"
          className="swap"
          aria-label="Swap the two counties"
          disabled={!a && !b}
          onClick={() => setQ({ a: b?.id ?? null, b: a?.id ?? null }, { replace: true })}
        >
          ⇄
        </button>
        <div className="compare-pick b">
          <CountySearch counties={data.counties} value={b?.id ?? null} onChange={(id) => setQ({ b: id }, { replace: true })} label="Second county" />
        </div>
      </div>

      {!(a && b) ? (
        <EmptyState>
          <p>
            <strong>Choose two counties above,</strong> or start with one of these pairs. Each pair is the highest and lowest county among
            counties of 100,000 people or more.
          </p>
          <ul className="suggestions">
            {suggestions.map((s) => (
              <li key={s.m.id}>
                <a href={hrefFor({ a: s.hi.id, b: s.lo.id })} onClick={(e) => { e.preventDefault(); setQ({ a: s.hi.id, b: s.lo.id }) }}>
                  {label(s.hi)} vs {label(s.lo)}
                </a>
                <span className="muted"> — {lowerFirst(s.m.short)}</span>
              </li>
            ))}
          </ul>
        </EmptyState>
      ) : (
        <>
          <div className="compare-key" aria-hidden="true">
            <span className="key a">{label(a)}</span>
            <span className="key b">{label(b)}</span>
            <span className="key us">US value</span>
          </div>
          <ol className="compare-list">
            {data.measures.map((m, i) => {
              const va = a.values[i]
              const vb = b.values[i]
              const us = data.us[i]
              const max = Math.max(va ?? 0, vb ?? 0, us ?? 0) * 1.08 || 1
              const w = (v: number | null) => `${v === null ? 0 : (100 * v) / max}%`
              return (
                <li key={m.id} className="compare-row">
                  <div className="compare-label">
                    <h2>{m.short}</h2>
                    <p className="muted small">{m.label}</p>
                  </div>
                  <div className="compare-bars" role="img" aria-label={`${m.short}: ${label(a)} ${fmt(va, m.unit)}, ${label(b)} ${fmt(vb, m.unit)}, US ${fmt(us, m.unit)}`}>
                    {[
                      ['a', va],
                      ['b', vb],
                    ].map(([k, v]) => (
                      <div key={k as string} className={`bar-track ${k}`}>
                        <div className={`bar ${v === null ? 'missing' : ''}`} style={{ width: v === null ? '30%' : w(v as number) }} />
                        <span className="bar-value">{fmt(v as number | null, m.unit)}</span>
                      </div>
                    ))}
                    {us !== null && <div className="us-tick" style={{ left: w(us) }} title={`US: ${fmt(us, m.unit)}`} />}
                  </div>
                  <p className="gap">{gapSentence(m, { name: label(a), v: va }, { name: label(b), v: vb })}</p>
                </li>
              )
            })}
          </ol>
          <div className="with-export">
            <ExportButton
              onExport={async () => {
                const { exportComparePng } = await import('../lib/exportPng')
                await exportComparePng({
                  data,
                  a,
                  b,
                  title: `The widest health gap: ${lowerFirst(headline ?? '')}`,
                  source: `Sources: ${sources.join('; ')}. Bars on each row share one scale starting at zero; the thin line marks the US value. Gray bar = no estimate.`,
                  filename: `compare-${a.id}-${b.id}.png`,
                })
              }}
            />
          </div>
          <SourceNote>
            Sources: {sources.join('; ')}. Bars on each row share one scale starting at zero; the thin line marks the US value. Gray hatching = no estimate.{' '}
            <a href={hrefFor({ view: 'about' })}>About the data</a>
          </SourceNote>
        </>
      )}
    </div>
  )
}
