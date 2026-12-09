/**
 * "Hidden in the Average" — a short data story. Every number on this page is
 * computed at runtime from files in public/data (built from data/raw by
 * scripts/build-data.ts). Nothing is typed in by hand.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { geoCentroid, geoDistance, max as d3max } from 'd3'
import { feature } from 'topojson-client'
import type { FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection } from 'topojson-specification'
import type { AsianGroups, CountyData, NtaData, Topo } from '../lib/data'
import { load, loadAsian, loadCounties, loadNta, loadNycTopo, loadUsTopo } from '../lib/data'
import { fmt, fmtRatio } from '../lib/format'
import { quantileScale } from '../lib/scales'
import { hrefFor } from '../lib/url'

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
import { UsMap } from '../components/UsMap'
import { NycMap } from '../components/NycMap'
import { ErrorState, Skeleton, SourceNote, useAsync } from '../components/ui'

interface StoryData {
  codeList: {
    source: string
    url: string
    tibetan: { label: string; code: string }
    enclosing: { label: string; code: string }[]
    block: { label: string; code: string }[]
    present: Record<string, boolean>
  }
  acsTablesMentionTibetan: boolean
  quotes: { id: string; text: string; lead?: string; source: string; url: string }[]
}

const nf = new Intl.NumberFormat('en-US')
const EARTH_MILES = 3958.8 // mean Earth radius, for converting angular distance to miles

export default function StoryPage() {
  const { data, error, loading } = useAsync(() =>
    Promise.all([loadCounties(), loadUsTopo(), loadNta(), loadNycTopo(), loadAsian(), load<StoryData>('story.json')]),
  )
  if (error) return <ErrorState error={error} />
  if (loading || !data)
    return (
      <div className="page story">
        <div className="skeleton-line wide" />
        <Skeleton height={360} label="Loading the story…" />
      </div>
    )
  return <Story counties={data[0]} usTopo={data[1]} nta={data[2]} nycTopo={data[3]} asian={data[4]} story={data[5]} />
}

function Reveal({ children, id }: { children: ReactNode; id: string }) {
  const ref = useRef<HTMLElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return setShown(true)
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown(true), { rootMargin: '0px 0px -10% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <section ref={ref} id={id} className={`story-section${shown ? ' shown' : ''}`} aria-labelledby={`${id}-h`}>
      {children}
    </section>
  )
}

function Story({
  counties,
  usTopo,
  nta,
  nycTopo,
  asian,
  story,
}: {
  counties: CountyData
  usTopo: Topo
  nta: NtaData
  nycTopo: Topo
  asian: AsianGroups
  story: StoryData
}) {
  // ---- 1. Life expectancy: highest vs lowest among counties of 100,000+
  const le = counties.measures.findIndex((m) => m.id === 'lifeexp')
  const leM = counties.measures[le]
  const big = counties.counties.filter((c) => (c.pop ?? 0) >= 100000 && c.values[le] !== null)
  const leHi = big.reduce((a, c) => (c.values[le]! > a.values[le]! ? c : a))
  const leLo = big.reduce((a, c) => (c.values[le]! < a.values[le]! ? c : a))
  const leGap = leHi.values[le]! - leLo.values[le]!
  const leScale = useMemo(() => quantileScale(counties.counties.map((c) => c.values[le])), [counties, le])
  const byId = useMemo(() => new Map(counties.counties.map((c) => [c.id, c])), [counties])
  const leFill = useCallback((id: string) => leScale.color(byId.get(id)?.values[le] ?? null), [leScale, byId, le])

  // ---- 2. NYC: the sharpest diabetes contrast between neighborhoods ≤ 3 miles apart
  const di = nta.measures.findIndex((m) => m.id === 'diabetes')
  const diM = nta.measures[di]
  const nycPair = useMemo(() => {
    const fc = feature(nycTopo, nycTopo.objects.nta as GeometryCollection) as unknown as FeatureCollection<Geometry>
    const cent = new Map(fc.features.map((f) => [String(f.id), geoCentroid(f)]))
    const rows = nta.rows.filter((r) => r.residential && r.adults >= 5000 && r.values[di] !== null)
    let best: { a: (typeof rows)[number]; b: (typeof rows)[number]; ratio: number; miles: number } | null = null
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const miles = geoDistance(cent.get(rows[i].id)!, cent.get(rows[j].id)!) * EARTH_MILES
        if (miles > 3) continue
        const [hi, lo] = rows[i].values[di]! >= rows[j].values[di]! ? [rows[i], rows[j]] : [rows[j], rows[i]]
        const ratio = hi.values[di]! / lo.values[di]!
        if (!best || ratio > best.ratio) best = { a: hi, b: lo, ratio, miles }
      }
    }
    return best
  }, [nycTopo, nta, di])
  const nycFill = useCallback(
    (id: string) => (id === nycPair?.a.id ? 'var(--compare-a)' : id === nycPair?.b.id ? 'var(--compare-b)' : '#e4ddd2'),
    [nycPair],
  )
  const countyDiabetes = counties.measures.findIndex((m) => m.id === 'diabetes')
  const usDiabetes = counties.us[countyDiabetes]

  // ---- 3. Queens: Asian groups in ACS B02015
  const queens = asian.geographies.find((g) => g.geo === '0500000US36081')!
  const t15 = asian.tables.B02015
  const lines = t15.lines
    .map((l, i) => ({ ...l, E: queens.B02015.E[i], M: queens.B02015.M[i] }))
    .filter((l) => l.id)
  const region = (lineIndex: number) => {
    // nearest preceding header line (no Unique ID), e.g. "East Asian:"
    for (let i = lineIndex; i >= 0; i--) if (!t15.lines[i].id) return t15.lines[i].label.replace(':', '')
    return ''
  }
  const groups = t15.lines
    .map((l, i) => ({ ...l, E: queens.B02015.E[i], M: queens.B02015.M[i], region: l.indent === 2 ? region(i) : 'Other' }))
    .filter((l) => l.id && l.indent > 0)
  const named = groups.filter((g) => g.indent === 2 && !g.label.startsWith('Other'))
  const namedInQueens = named.filter((g) => (g.E ?? 0) > 0)
  const total15 = lines[0].E!
  const total18 = queens.B02018.E[0]
  const sorted = [...groups].sort((a, b) => (b.E ?? 0) - (a.E ?? 0))
  const maxE = d3max(sorted, (g) => g.E ?? 0) ?? 1
  const largest = sorted[0]
  const smallestNamed = [...namedInQueens].sort((a, b) => a.E! - b.E!)[0]
  const chinese = groups.find((g) => g.label.startsWith('Chinese'))!
  const nepalese = groups.find((g) => g.label === 'Nepalese')
  const bhutanese = groups.find((g) => g.label === 'Bhutanese')
  const regions = [...new Set(named.map((g) => g.region))]

  const cl = story.codeList
  const detail = cl.enclosing[0]
  const major = cl.enclosing.find((e) => e.label === e.label.toUpperCase() && e.label !== 'ASIAN')
  const q = Object.fromEntries(story.quotes.map((x) => [x.id, x]))

  return (
    <article className="page story" data-ready="true">
      <header className="story-hero">
        <p className="kicker">A data story</p>
        <h1>Hidden in the Average</h1>
        <p className="dek">
          Health in America depends on where you live — down to the county, and down to the neighborhood. But the finer you look, the more you run into
          the limits of the data itself: some communities are simply not in it.
        </p>
      </header>

      <Reveal id="s1">
        <p className="story-num">1</p>
        <h2 id="s1-h">Where you live can shape how long you live</h2>
        <p>
          Among the {nf.format(big.length)} US counties with at least 100,000 residents, life expectancy runs from{' '}
          <strong>{fmt(leLo.values[le], 'years')}</strong> in {leLo.name}, {leLo.stateName} to <strong>{fmt(leHi.values[le], 'years')}</strong> in{' '}
          {leHi.name}, {leHi.stateName}.
        </p>
        <div className="story-duo" role="group" aria-label="Life expectancy comparison">
          <div className="duo a">
            <span className="duo-num">{leHi.values[le]!.toFixed(1)}</span>
            <span className="duo-unit">years</span>
            <span className="duo-place">
              {leHi.name}, {leHi.state}
            </span>
          </div>
          <div className="duo-gap">
            <span>{leGap.toFixed(1)}</span> years apart
          </div>
          <div className="duo b">
            <span className="duo-num">{leLo.values[le]!.toFixed(1)}</span>
            <span className="duo-unit">years</span>
            <span className="duo-place">
              {leLo.name}, {leLo.state}
            </span>
          </div>
        </div>
        <figure className="story-figure">
          <UsMap
            topo={usTopo}
            fill={leFill}
            compact
            highlightIds={[leHi.id, leLo.id]}
            ariaLabel={`Map of life expectancy by county, with ${leHi.name}, ${leHi.state} and ${leLo.name}, ${leLo.state} outlined.`}
          />
          <figcaption>
            <SourceNote>
              Life expectancy by county; darker = longer. The two counties are outlined. Source: {leM.source} ({leM.year}).{' '}
              <a href={hrefFor({ view: null, m: 'lifeexp', c: leLo.id, st: null })}>Explore the map</a> ·{' '}
              <a href={hrefFor({ view: 'compare', a: leHi.id, b: leLo.id })}>Compare the two</a>
            </SourceNote>
          </figcaption>
        </figure>
      </Reveal>

      {nycPair && (
        <Reveal id="s2">
          <p className="story-num">2</p>
          <h2 id="s2-h">In New York City, a few miles can matter as much</h2>
          <p>
            Zoom in to neighborhoods and the gaps don’t shrink.{' '}
            {nycPair.a.borough === nycPair.b.borough ? (
              <>
                Two {nycPair.a.borough} neighborhoods, {nycPair.a.name} and {nycPair.b.name}, sit about{' '}
              </>
            ) : (
              <>
                {nycPair.a.name} ({nycPair.a.borough}) and {nycPair.b.name} ({nycPair.b.borough}) sit about{' '}
              </>
            )}
            {nycPair.miles.toFixed(1)} miles apart, center to center. CDC’s model estimates diagnosed diabetes among adults at{' '}
            <strong>{fmt(nycPair.a.values[di], 'percent')}</strong> in the first and <strong>{fmt(nycPair.b.values[di], 'percent')}</strong> in the second —{' '}
            {fmtRatio(nycPair.ratio)} as common. Across the whole country, the figure is {fmt(usDiabetes, 'percent')}.
          </p>
          <figure className="story-figure nyc">
            <NycMap
              topo={nycTopo}
              layer="nta"
              fill={nycFill}
              focusBorough={nycPair.a.borough === nycPair.b.borough ? nycPair.a.borough : null}
              ariaLabel={`Map of New York City neighborhoods with ${nycPair.a.name} and ${nycPair.b.name} highlighted.`}
            />
            <figcaption>
              <div className="compare-key">
                <span className="key a">
                  {nycPair.a.name}: {fmt(nycPair.a.values[di], 'percent')}
                </span>
                <span className="key b">
                  {nycPair.b.name}: {fmt(nycPair.b.values[di], 'percent')}
                </span>
              </div>
              <SourceNote>
                The pair with the largest ratio in {diM.label.toLowerCase()} among residential neighborhoods (5,000+ adults) whose centers are within 3 miles of
                each other. Source: {diM.source}. Census tract estimates aggregated to 2020 NTAs.{' '}
                <a href={hrefFor({ view: 'nyc', nm: 'diabetes', nz: 'all', nc: nycPair.a.id })}>Explore NYC</a>
              </SourceNote>
            </figcaption>
          </figure>
        </Reveal>
      )}

      <Reveal id="s3">
        <p className="story-num">3</p>
        <h2 id="s3-h">One box, many peoples</h2>
        <p>
          The health estimates on this site are reported by place, not by race or origin. When federal health data are broken out by race, Asian
          American, Native Hawaiian and Pacific Islander data have often been combined (see part 5). The Census Bureau’s American Community Survey
          goes further: its table {t15.id} (“{t15.title}”) lists <strong>{named.length}</strong> specific Asian groups across {regions.length}{' '}
          regions ({regions.join(', ')}), plus catch-all lines. In Queens, <strong>{namedInQueens.length}</strong> of those {named.length} groups have residents in
          the estimates, from {nf.format(largest.E!)} {largest.label} to {nf.format(smallestNamed.E!)} {smallestNamed.label}.
        </p>
        <p>
          Queens has {nf.format(total15)} residents who are Asian alone. Counting everyone who reported an Asian group alone or in combination with
          another race or group, table B02018 tallies {nf.format(total18!)} group responses.
        </p>
        <figure className="story-figure">
          <ol className="group-bars" aria-label={`Asian alone population of Queens by group, ACS 2020–2024 (table B02015). Largest: ${largest.label}, ${nf.format(largest.E!)}.`}>
            {sorted.map((g) => (
              <li key={g.id} className={`group-row r-${g.region.split(' ')[0].toLowerCase()}`}>
                <span className="group-label">{g.label}</span>
                <span className="group-track">
                  <span className="group-bar" style={{ '--f': (g.E ?? 0) / maxE } as CSSProperties} />
                  <span className="group-num">
                    {nf.format(g.E ?? 0)}
                    {g.M !== null && <span className="moe"> ±{nf.format(g.M)}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <figcaption>
            <div className="region-key">
              {[...regions, 'Other'].map((r) => (
                <span key={r} className={`rk r-${r.split(' ')[0].toLowerCase()}`}>
                  {r === 'Other' ? 'Catch-all lines' : r}
                </span>
              ))}
            </div>
            <SourceNote>
              Queens County, Asian alone population by selected group. ± is the margin of error the Census Bureau publishes with each estimate; for small groups it is
              often as large as the estimate. Source: {asian.source}.
            </SourceNote>
          </figcaption>
        </figure>
      </Reveal>

      <Reveal id="s4">
        <p className="story-num">4</p>
        <h2 id="s4-h">Is “Tibetan” one of them?</h2>
        <p>
          <strong>{story.acsTablesMentionTibetan ? 'Yes.' : 'No.'}</strong> Neither B02015 nor B02018 has a line for Tibetan.{' '}
          {nepalese && bhutanese && (
            <>
              Two Himalayan origins do get their own lines: Nepalese ({nf.format(nepalese.E!)} in Queens, ±{nf.format(nepalese.M!)}) and Bhutanese{' '}
              ({nf.format(bhutanese.E!)}, ±{nf.format(bhutanese.M!)}).
            </>
          )}
        </p>
        <p>
          So where would a Tibetan New Yorker who writes “Tibetan” on the form be counted? The Census Bureau’s own coding list answers part of that. In the{' '}
          <a href={cl.url}>2024 ACS Code Lists</a> (“Hispanic Origin and Race” sheet), the write-in “{cl.tibetan.label}” has code{' '}
          <strong>{cl.tibetan.code}</strong>. That code sits inside the range <strong>{detail.code}</strong>, which the list labels “{detail.label}”
          {major ? `, within ${titleCase(major.label)} (${major.code})` : ''}:
        </p>
        <figure className="story-figure code-list">
          <table>
            <caption>
              {detail.label} ({detail.code}) in the 2024 ACS race code list
            </caption>
            <thead>
              <tr>
                <th scope="col">Write-in response</th>
                <th scope="col" className="num">
                  Code
                </th>
              </tr>
            </thead>
            <tbody>
              {cl.block.map((r) => (
                <tr key={r.code} className={r.label === cl.tibetan.label ? 'hl' : ''}>
                  <td>{r.label}</td>
                  <td className="num">{r.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <figcaption>
            <SourceNote>
              Source: <a href={cl.url}>{cl.source}</a>, downloaded and read for this project.
            </SourceNote>
          </figcaption>
        </figure>
        <p>
          That placement means Tibetan responses are most likely tabulated inside “{chinese.label}” — the single largest line in Queens, at{' '}
          {nf.format(chinese.E!)}. They cannot be pulled back out of the published table.{' '}
          {!cl.present.Sherpa && '“Sherpa” does not appear in the race code list at all. '}
          And none of the health data used on this site — CDC’s PLACES estimates or the NYC Community Health Survey neighborhood figures — reports
          anything for Tibetan, Nepalese, Bhutanese or other Himalayan communities. We can’t say how healthy these New Yorkers are. That gap is the
          finding.
        </p>
      </Reveal>

      <Reveal id="s5">
        <p className="story-num">5</p>
        <h2 id="s5-h">Why the detail matters</h2>
        <p>
          The US Department of Health and Human Services’ Office of Minority Health puts the problem plainly: “{q['omh-combined'].text}”{' '}
          <a href={q['omh-combined'].url} className="cite">
            [HHS&nbsp;OMH]
          </a>{' '}
          Reporting by more granular groups, the office says, “{q['omh-granular'].text}”{' '}
          <a href={q['omh-granular'].url} className="cite">
            [HHS&nbsp;OMH]
          </a>{' '}
          {q['omb-spd15'].lead} “{q['omb-spd15'].text}.”{' '}
          <a href={q['omb-spd15'].url} className="cite">
            [OMB, SPD&nbsp;15]
          </a>
        </p>
        <p className="muted">
          An average describes everyone a little and no one exactly. For communities too small to show up in a survey sample, it can describe them not
          at all.
        </p>
        <SourceNote>
          Quotes are verbatim from {story.quotes.map((x) => x.source).filter((v, i, a) => a.indexOf(v) === i).join('; ')}. Copies of both pages are saved in
          data/raw/ and the build checks the quoted text against them. <a href={hrefFor({ view: 'about' })}>All sources</a>
        </SourceNote>
      </Reveal>
    </article>
  )
}
