/**
 * The app's model code: data loading, story picks, URL state, and the generated sentences and
 * number formats. The story picks run on the committed data, and each one is checked against
 * an independent brute-force computation rather than a hard-coded answer.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoCentroid, geoDistance } from 'd3'
import { feature } from 'topojson-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CountyData, Measure, NtaData, Topo, Unit } from '../src/lib/data'
import { fmt, fmtAxis, fmtRatio, fmtTick, lowerFirst, ordinalPct, sourceLine, unitWord } from '../src/lib/format'
import {
  betterOrWorse,
  describeR,
  gapSentence,
  missingSummary,
  percentileOf,
  rangeTakeaway,
  regression,
  uncertainExtremes,
  vsReference,
} from '../src/lib/insights'
import { EARTH_MILES, pickLifeExpPair, pickNycPair } from '../src/lib/storyPicks'

const pub = <T,>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), 'public', 'data', f), 'utf8'))
const M = (unit: Unit, extra: Partial<Measure> = {}): Measure =>
  ({ id: 'x', label: 'Diagnosed diabetes', short: 'Diabetes', unit, higherIsBetter: false, source: 'S', year: '2023', definition: '', ...extra }) as Measure

// ---------------------------------------------------------------------------
describe('data.load()', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => {
    vi.unstubAllGlobals()
    delete (globalThis as { __dataPrefetch?: unknown }).__dataPrefetch
  })

  it('fetches each file once and shares the promise', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response('{"ok":1}'))
    vi.stubGlobal('fetch', fetchMock)
    const { load } = await import('../src/lib/data')
    const a = load('counties.json')
    const b = load('counties.json')
    expect(a).toBe(b)
    expect(await a).toEqual({ ok: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/data\/counties\.json$/)
  })

  it('every named loader asks for its own file', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', async (u: string) => (urls.push(u), new Response('{}')))
    const d = await import('../src/lib/data')
    await Promise.all([d.loadCounties(), d.loadUsTopo(), d.loadNycTopo(), d.loadNta(), d.loadUhf(), d.loadTracts(), d.loadTractTopo(), d.loadAsian()])
    expect(urls.map((u) => u.split('/').pop())).toEqual([
      'counties.json',
      'us-counties.topo.json',
      'nyc.topo.json',
      'nyc-nta.json',
      'nyc-uhf.json',
      'nyc-tract.json',
      'queens-tracts.topo.json',
      'asian-groups.json',
    ])
  })

  it('rejects with the file name and status on an HTTP error', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 404 }))
    const { load } = await import('../src/lib/data')
    await expect(load('missing.json')).rejects.toThrow('Could not load missing.json (HTTP 404)')
  })

  it('uses a request index.html already started, once, and falls back to fetch if it failed', async () => {
    const fetchMock = vi.fn(async () => new Response('{"from":"fetch"}'))
    vi.stubGlobal('fetch', fetchMock)
    ;(globalThis as { __dataPrefetch?: unknown }).__dataPrefetch = {
      'a.json': Promise.resolve(new Response('{"from":"prefetch"}')),
      'b.json': Promise.reject(new Error('network')),
    }
    const { load } = await import('../src/lib/data')
    expect(await load('a.json')).toEqual({ from: 'prefetch' })
    expect(await load('b.json')).toEqual({ from: 'fetch' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------------------
describe('story picks on the committed data', () => {
  const counties = pub<CountyData>('counties.json')
  const nta = pub<NtaData>('nyc-nta.json')
  const nycTopo = pub<Topo>('nyc.topo.json')

  it('life expectancy: the extremes among counties of 100,000+', () => {
    const { hi, lo, mi, total } = pickLifeExpPair(counties)
    const big = counties.counties.filter((c) => (c.pop ?? 0) >= 100000 && c.values[mi] !== null)
    const vals = big.map((c) => c.values[mi]!)
    expect(total).toBe(big.length)
    expect(hi.values[mi]).toBe(Math.max(...vals))
    expect(lo.values[mi]).toBe(Math.min(...vals))
    expect(counties.measures[mi].id).toBe('lifeexp')
    // the pair the story text and MORNING.md describe
    expect(`${lo.name}, ${lo.state}`).toBe('Robeson, NC')
    expect(`${hi.name}, ${hi.state}`).toBe('Fairfax, VA')
    expect(total).toBe(610)
  })

  it('NYC: the largest diabetes ratio among residential neighborhoods within 3 miles', () => {
    const pair = pickNycPair(nta, nycTopo)!
    expect(pair).not.toBeNull()
    const { mi } = pair
    // brute force, independently: every qualifying pair within 3 miles
    const fc = feature(nycTopo, nycTopo.objects.nta as never) as unknown as GeoJSON.FeatureCollection
    const cent = new Map(fc.features.map((f) => [String(f.id), geoCentroid(f)]))
    const rows = nta.rows.filter((r) => r.residential && r.adults >= 5000 && r.values[mi] !== null)
    let best = 0
    for (const a of rows)
      for (const b of rows) {
        if (a === b || geoDistance(cent.get(a.id)!, cent.get(b.id)!) * EARTH_MILES > 3) continue
        best = Math.max(best, a.values[mi]! / b.values[mi]!)
      }
    expect(pair.ratio).toBeCloseTo(best, 12)
    expect(pair.miles).toBeLessThanOrEqual(3)
    expect(pair.a.values[mi]!).toBeGreaterThanOrEqual(pair.b.values[mi]!)
    expect(pair.a.adults).toBeGreaterThanOrEqual(5000)
    expect(pair.b.adults).toBeGreaterThanOrEqual(5000)
  })

  it('NYC: no pair when nothing qualifies', () => {
    expect(pickNycPair({ ...nta, rows: nta.rows.map((r) => ({ ...r, adults: 0 })) }, nycTopo)).toBeNull()
  })
})

// ---------------------------------------------------------------------------
describe('URL state', () => {
  type Url = typeof import('../src/lib/url')
  let url: Url
  let win: EventTarget & {
    location: { pathname: string; search: string; hash: string }
    history: { pushState: ReturnType<typeof vi.fn>; replaceState: ReturnType<typeof vi.fn>; length: number }
  }

  beforeEach(async () => {
    const target = new EventTarget()
    const loc = { pathname: '/disparities-map/', search: '?view=map&m=diabetes', hash: '' }
    const setUrl = (_s: unknown, _t: unknown, u: string) => {
      const m = u.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/)!
      loc.pathname = m[1]
      loc.search = m[2] ?? ''
      loc.hash = m[3] ?? ''
    }
    const history = {
      length: 1,
      pushState: vi.fn((s: unknown, t: unknown, u: string) => (history.length++, setUrl(s, t, u))),
      replaceState: vi.fn(setUrl),
    }
    win = Object.assign(target, { location: loc, history })
    vi.stubGlobal('window', win)
    vi.stubGlobal('PopStateEvent', class extends Event {})
    vi.resetModules()
    url = await import('../src/lib/url')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('patchSearch sets, replaces and removes keys', () => {
    expect(url.patchSearch('?a=1&b=2', { b: '3', c: 'x y' })).toBe('?a=1&b=3&c=x+y')
    expect(url.patchSearch('?a=1&b=2', { a: null, b: '' })).toBe('')
    expect(url.patchSearch('', {})).toBe('')
  })

  it('setQuery pushes (or replaces) history, keeps the path and hash, and notifies subscribers', () => {
    const heard = vi.fn()
    const off = url.subscribe(heard)
    win.location.hash = '#map'
    url.setQuery({ c: '36081' })
    expect(win.location.search).toBe('?view=map&m=diabetes&c=36081')
    expect(win.location.hash).toBe('#map')
    expect(win.history.pushState).toHaveBeenCalledTimes(1)
    url.setQuery({ m: null }, { replace: true })
    expect(win.location.search).toBe('?view=map&c=36081')
    expect(win.history.replaceState).toHaveBeenCalledTimes(1)
    expect(heard).toHaveBeenCalledTimes(2)
    off()
    url.setQuery({ c: null })
    expect(heard).toHaveBeenCalledTimes(2)
  })

  it('Back/Forward (popstate) notifies subscribers', () => {
    const heard = vi.fn()
    url.subscribe(heard)
    win.dispatchEvent(new Event('popstate'))
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('hrefFor keeps the shared state and drops the hash', () => {
    win.location.hash = '#x'
    expect(url.hrefFor({ view: 'compare', a: '06037' })).toBe('/disparities-map/?view=compare&m=diabetes&a=06037')
  })

  it('navigate handles plain clicks in-app and leaves modified clicks to the browser', () => {
    const heard = vi.fn()
    url.subscribe(heard)
    const click = (over: Record<string, unknown> = {}) => ({ metaKey: false, ctrlKey: false, shiftKey: false, button: 0, preventDefault: vi.fn(), ...over })
    const plain = click()
    url.navigate(plain as never, { view: 'about' }, '#limits')
    expect(plain.preventDefault).toHaveBeenCalled()
    expect(win.location.search).toBe('?view=about&m=diabetes')
    expect(win.location.hash).toBe('#limits')
    expect(heard).toHaveBeenCalledTimes(1)
    for (const mod of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) {
      const e = click(mod)
      url.navigate(e as never, { view: 'story' })
      expect(e.preventDefault).not.toHaveBeenCalled()
    }
    expect(win.location.search).toBe('?view=about&m=diabetes')
  })

  it('startTour resets the query to the first tour step', () => {
    url.startTour()
    expect(win.location.search).toBe('?tour=0')
    expect(win.location.pathname).toBe('/disparities-map/')
  })
})

// ---------------------------------------------------------------------------
describe('format', () => {
  it('fmt covers every unit, rounding and missing values', () => {
    expect(fmt(12.345, 'percent')).toBe('12.3%')
    expect(fmt(1234567, 'dollars')).toBe('$1,234,567')
    expect(fmt(999, 'dollars', { short: true })).toBe('$999')
    expect(fmt(80734, 'dollars', { short: true })).toBe('$81K')
    expect(fmt(77.64, 'years')).toBe('77.6 yrs')
    expect(fmt(1234.6, 'rate')).toBe('1,235 per 100K')
    for (const v of [null, undefined, NaN, Infinity]) expect(fmt(v, 'percent')).toBe('No data')
  })

  it('fmtTick and fmtAxis', () => {
    expect(fmtTick(10, 'percent')).toBe('10.0%')
    expect(fmtTick(65000, 'dollars')).toBe('$65K')
    expect(fmtTick(80, 'years')).toBe('80.0')
    expect(fmtTick(1500, 'rate')).toBe('1,500')
    expect(fmtAxis(10, 'percent')).toBe('10%')
    expect(fmtAxis(10.5, 'percent')).toBe('10.5%')
    expect(fmtAxis(80, 'years')).toBe('80')
    expect(fmtAxis(65000, 'dollars')).toBe('$65K')
    expect(fmtAxis(1500, 'rate')).toBe('1,500')
  })

  it('unitWord, lowerFirst, ordinalPct, fmtRatio', () => {
    expect((['percent', 'dollars', 'years', 'rate'] as Unit[]).map((u) => unitWord(M(u)))).toEqual(['percentage points', 'dollars', 'years', 'per 100,000'])
    expect(lowerFirst('Diagnosed diabetes')).toBe('diagnosed diabetes')
    expect(lowerFirst('COPD among adults')).toBe('COPD among adults')
    expect(ordinalPct(0.456)).toBe('46%')
    expect(fmtRatio(1.034)).toBe('1.03×')
    expect(fmtRatio(2.06)).toBe('2.1×')
  })

  it('sourceLine adds the data year(s) only when the source name lacks them', () => {
    expect(sourceLine({ source: 'CDC PLACES, 2025 release', year: '2023' })).toBe('CDC PLACES, 2025 release, data year 2023')
    expect(sourceLine({ source: 'CHR&R, March 2026 supplemental release', year: '2021–2023' })).toBe('CHR&R, March 2026 supplemental release, data years 2021–2023')
    expect(sourceLine({ source: 'ACS 2020–2024 5-year estimates', year: '2020–2024' })).toBe('ACS 2020–2024 5-year estimates')
    expect(sourceLine({ source: 'NYC EHDP', year: '' })).toBe('NYC EHDP')
  })

  it('every measure in the committed data gets a source line with its year exactly once', () => {
    for (const f of ['counties.json', 'nyc-nta.json', 'nyc-uhf.json']) {
      for (const m of pub<{ measures: Measure[] }>(f).measures) {
        const line = sourceLine(m)
        expect(line.split(m.year).length - 1, `${f} ${m.id}: ${line}`).toBe(1)
      }
    }
  })
})

// ---------------------------------------------------------------------------
describe('insights', () => {
  const items = [
    { name: 'A', value: 5 },
    { name: 'B', value: 20 },
    { name: 'C', value: 10 },
  ]

  it('rangeTakeaway: fold gap for percents, year gap for years, none otherwise or when empty', () => {
    expect(rangeTakeaway(M('percent'), items)).toBe('Across US counties, diagnosed diabetes ranges from 5.0% in A to 20.0% in B — a 4.0-fold gap.')
    expect(rangeTakeaway(M('years', { label: 'Life expectancy' }), items, 'big counties')).toBe(
      'Across big counties, life expectancy ranges from 5.0 yrs in A to 20.0 yrs in B — a gap of 15.0 years.',
    )
    expect(rangeTakeaway(M('dollars', { label: 'Median income' }), items)).toBe('Across US counties, median income ranges from $5 in A to $20 in B.')
    expect(rangeTakeaway(M('percent'), [{ name: 'Z', value: 0 }, ...items])).not.toMatch(/fold|Infinity/)
    expect(rangeTakeaway(M('percent'), [])).toBe('Diagnosed diabetes: no data')
  })

  it('vsReference for every unit, both directions, near-equal and missing', () => {
    expect(vsReference(null, 10, M('percent'))).toBe('')
    expect(vsReference(10.1, 10, M('percent'))).toBe('About the same as the US (10.0%)')
    expect(vsReference(20, 10, M('percent'))).toBe('2.0× the US (10.0%)')
    expect(vsReference(11, 10, M('percent'), 'New York')).toBe('1.0 points above New York (10.0%)')
    expect(vsReference(9, 10, M('percent'))).toBe('1.0 points below the US (10.0%)')
    expect(vsReference(70000, 80000, M('dollars'))).toBe('$10,000 below the US ($80,000)')
    expect(vsReference(80500, 80000, M('dollars'))).toBe('About the same as the US ($80,000)')
    expect(vsReference(80, 77.6, M('years'))).toBe('2.4 years longer than the US (77.6 yrs)')
    expect(vsReference(70, 77.6, M('years'))).toBe('7.6 years shorter than the US (77.6 yrs)')
    expect(vsReference(500, 400, M('rate'))).toBe('100 above the US (400 per 100K)')
  })

  it('betterOrWorse respects direction', () => {
    expect(betterOrWorse(null, 1, M('percent'))).toBeNull()
    expect(betterOrWorse(5, 5, M('percent'))).toBe('same')
    expect(betterOrWorse(6, 5, M('percent'))).toBe('worse')
    expect(betterOrWorse(6, 5, M('years', { higherIsBetter: true }))).toBe('better')
  })

  it('percentileOf', () => {
    expect(percentileOf(10, [5, 10, 20, 30])).toBe(0.25)
    expect(percentileOf(1, [])).toBe(0)
  })

  it('gapSentence for every unit, ties and missing values', () => {
    const p = M('percent')
    expect(gapSentence(p, { name: 'A', v: null }, { name: 'B', v: null })).toBe('No diabetes estimate for A or B.')
    expect(gapSentence(p, { name: 'A', v: 10 }, { name: 'B', v: 10.02 })).toBe('Diabetes is the same in both: 10.0%.')
    expect(gapSentence(p, { name: 'A', v: 10 }, { name: 'B', v: 20 })).toBe('Diabetes is 2.0× as common in B as in A (20.0% vs 10.0%).')
    expect(gapSentence(p, { name: 'A', v: 10.5 }, { name: 'B', v: 10 })).toBe('Diabetes is 0.5 percentage points higher in A than in B (10.5% vs 10.0%).')
    const d = M('dollars', { short: 'Median income' })
    expect(gapSentence(d, { name: 'A', v: 50000 }, { name: 'B', v: 50000 })).toBe('Median income is the same in both: $50,000.')
    expect(gapSentence(d, { name: 'A', v: 50000 }, { name: 'B', v: 100000 })).toBe('Median income is $50,000 higher in B than in A — 2.0× as much.')
    expect(gapSentence(d, { name: 'A', v: 50000 }, { name: 'B', v: 52000 })).toBe('Median income is $2,000 higher in B than in A.')
    const y = M('years', { short: 'Life expectancy' })
    expect(gapSentence(y, { name: 'A', v: 80 }, { name: 'B', v: 80 })).toBe('Life expectancy is the same in both: 80.0 yrs.')
    expect(gapSentence(y, { name: 'A', v: 67.3 }, { name: 'B', v: 85 })).toBe('Life expectancy is 17.7 years longer in B than in A (85.0 yrs vs 67.3 yrs).')
    const r = M('rate', { short: 'Premature mortality' })
    expect(gapSentence(r, { name: 'A', v: 300 }, { name: 'B', v: 600 })).toBe('Premature mortality is 2.0× as high in B as in A.')
  })

  it('regression and describeR', () => {
    const { r, slope, intercept, n } = regression([1, 2, 3, 4], [2, 4, 6, 8])
    expect([n, r, slope, intercept]).toEqual([4, 1, 2, 0])
    expect(regression([1, 2, 3, 4], [8, 6, 4, 2]).r).toBeCloseTo(-1, 12)
    expect(describeR(0.8)).toBe('strong positive')
    expect(describeR(-0.5)).toBe('moderate negative')
    expect(describeR(0.25)).toBe('weak positive')
    expect(describeR(-0.1)).toBe('very weak or no')
  })

  it('missingSummary names whole states and counts the rest', () => {
    const data = {
      counties: [
        { state: '09', stateName: 'Connecticut', values: [null] },
        { state: '09', stateName: 'Connecticut', values: [null] },
        { state: '36', stateName: 'New York', values: [null] },
        { state: '36', stateName: 'New York', values: [1] },
        { state: '06', stateName: 'California', values: [null] },
        { state: '06', stateName: 'California', values: [2] },
      ],
    } as unknown as CountyData
    expect(missingSummary(data, 0)).toBe('No data: all of Connecticut; 2 other counties')
    const one = { counties: data.counties.slice(2, 4) } as unknown as CountyData
    expect(missingSummary(one, 0)).toBe('No data: 1 other county')
    const none = { counties: [{ state: '36', stateName: 'New York', values: [1] }] } as unknown as CountyData
    expect(missingSummary(none, 0)).toBe('No data (none missing for this measure)')
  })

  it('uncertainExtremes flags only extremes whose interval is wide', () => {
    const y = M('years', { higherIsBetter: true })
    const pts = [
      { name: 'Oliver, ND', value: 107.9, ci: [79.0, 136.9] as [number, number] },
      { name: 'Mid', value: 78, ci: [10, 200] as [number, number] },
      { name: 'Low', value: 60, ci: [59, 61] as [number, number] },
    ]
    expect(uncertainExtremes(y, pts, 10)).toBe('Figures for small counties are very uncertain. The publisher’s 95% interval: Oliver, ND, 79.0–136.9 yrs.')
    expect(uncertainExtremes(y, [{ name: 'High', value: 78, ci: [77, 79] as [number, number] }, pts[2], { name: 'Wide low', value: 50, ci: [30, 70] as [number, number] }], 10)).toBe(
      'Figures for small counties are very uncertain. The publisher’s 95% interval: Wide low, 30.0–70.0 yrs.',
    )
    expect(uncertainExtremes(y, [{ name: 'Only', value: 70, ci: [50, 90] }], 10)).toBe(
      'Figures for small counties are very uncertain. The publisher’s 95% interval: Only, 50.0–90.0 yrs.',
    )
    expect(uncertainExtremes(y, [{ name: 'Tight', value: 70, ci: [69, 71] }, { name: 'NoCi', value: 80 }], 10)).toBeNull()
    expect(uncertainExtremes(y, [], 10)).toBeNull()
  })
})
