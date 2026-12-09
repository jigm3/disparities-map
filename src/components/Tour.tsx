/**
 * Animated tour: steps through the story's key comparisons on the live map
 * views by rewriting the query string (?tour=<step>). The map's own zoom and
 * fill transitions do the animating. Captions are computed from the data with
 * the same picks the story uses.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadCounties, loadNta, loadNycTopo } from '../lib/data'
import { fmt, fmtRatio } from '../lib/format'
import { rangeTakeaway } from '../lib/insights'
import { pickLifeExpPair, pickNycPair } from '../lib/storyPicks'
import { useAsync } from './ui'

interface Step {
  params: Record<string, string>
  title: string
  text: string
}

const STEP_MS = 6500

function goTo(params: Record<string, string>, step: number | null) {
  const qs = new URLSearchParams({ ...params })
  if (params.view === 'map') qs.delete('view')
  if (step !== null) qs.set('tour', String(step))
  const style = new URLSearchParams(window.location.search).get('style')
  if (style) qs.set('style', style)
  window.history.replaceState(null, '', `${window.location.pathname}?${qs}`)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function Tour({ step }: { step: number }) {
  const { data } = useAsync(() => Promise.all([loadCounties(), loadNta(), loadNycTopo()]))
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [playing, setPlaying] = useState(!reduce)

  const steps: Step[] = useMemo(() => {
    if (!data) return []
    const [counties, nta, nycTopo] = data
    const le = pickLifeExpPair(counties)
    const leM = counties.measures[le.mi]
    const pair = pickNycPair(nta, nycTopo)
    const name = (c: { name: string; state: string }) => `${c.name}, ${c.state}`
    const out: Step[] = [
      {
        params: { view: 'map', m: 'lifeexp' },
        title: 'Life expectancy, county by county',
        text: rangeTakeaway(
          leM,
          counties.counties.filter((c) => c.values[le.mi] !== null).map((c) => ({ name: name(c), value: c.values[le.mi]! })),
        ),
      },
      {
        params: { view: 'map', m: 'lifeexp', st: le.lo.id.slice(0, 2), c: le.lo.id },
        title: name(le.lo),
        text: `${fmt(le.lo.values[le.mi], 'years')}: the lowest life expectancy among the ${le.total} counties with at least 100,000 residents.`,
      },
      {
        params: { view: 'map', m: 'lifeexp', st: le.hi.id.slice(0, 2), c: le.hi.id },
        title: name(le.hi),
        text: `${fmt(le.hi.values[le.mi], 'years')}: the highest among those counties, ${(le.hi.values[le.mi]! - le.lo.values[le.mi]!).toFixed(1)} years more than ${name(le.lo)}.`,
      },
      {
        params: { view: 'compare', a: le.hi.id, b: le.lo.id },
        title: 'Side by side',
        text: `${name(le.hi)} and ${name(le.lo)} on every measure, with the US value marked.`,
      },
    ]
    if (pair) {
      const pm = nta.measures[pair.mi]
      out.push(
        {
          params: { view: 'nyc', nz: 'all', nm: 'diabetes', nc: pair.a.id },
          title: pair.a.name,
          text: `${pm.label}: ${fmt(pair.a.values[pair.mi], pm.unit)} in this ${pair.a.borough} neighborhood.`,
        },
        {
          params: { view: 'nyc', nz: 'all', nm: 'diabetes', nc: pair.b.id },
          title: pair.b.name,
          text: `About ${pair.miles.toFixed(1)} miles away: ${fmt(pair.b.values[pair.mi], pm.unit)}. ${pair.a.name} is ${fmtRatio(pair.ratio)} as high.`,
        },
      )
    }
    out.push({
      params: { view: 'story' },
      title: 'What the averages hide',
      text: 'The story goes one level further, to the communities the data can’t show at all.',
    })
    return out
  }, [data])

  const i = Math.min(Math.max(0, step), Math.max(0, steps.length - 1))
  const current = steps[i]

  // Apply the step's view state when the step changes (or the data arrives).
  useEffect(() => {
    if (!current) return
    goTo(current.params, i)
    // Phones: the controls fill the first screen, so bring the step's map or chart up above the card.
    if (!window.matchMedia?.('(max-width: 700px)').matches) return
    const t = window.setTimeout(() => {
      const target = document.querySelector('.map-wrap, .compare-list, .story-hero')
      target?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    }, 700)
    return () => window.clearTimeout(t)
  }, [current, i, reduce])

  const go = useCallback((n: number) => steps[n] && goTo(steps[n].params, n), [steps])
  const exit = useCallback(() => {
    const qs = new URLSearchParams(window.location.search)
    qs.delete('tour')
    window.history.replaceState(null, '', `${window.location.pathname}${qs.size ? `?${qs}` : ''}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, [])

  // Autoplay; stops on the last step.
  useEffect(() => {
    if (!playing || !steps.length || i >= steps.length - 1) return
    const t = window.setTimeout(() => go(i + 1), STEP_MS)
    return () => window.clearTimeout(t)
  }, [playing, i, steps.length, go])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exit])

  if (!current) return null
  const last = i === steps.length - 1
  return (
    <section className="tour" aria-label="Guided tour" aria-live="polite">
      <div className="tour-progress" aria-hidden="true">
        {steps.map((_, k) => (
          <span key={k} className={k <= i ? 'on' : ''} />
        ))}
      </div>
      <p className="tour-count">
        Tour · {i + 1} of {steps.length}
      </p>
      <h2 className="tour-title">{current.title}</h2>
      <p className="tour-text">{current.text}</p>
      <div className="tour-buttons">
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0}>
          ← Back
        </button>
        {!last && (
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
        {last ? (
          <button type="button" className="primary" onClick={exit}>
            Read the story
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => go(i + 1)}>
            Next →
          </button>
        )}
        <button type="button" className="tour-close" onClick={exit} aria-label="End the tour">
          ✕
        </button>
      </div>
    </section>
  )
}
