/**
 * About the data: what each measure means, how CDC PLACES is modeled and its
 * limits, data years, and full citations.
 *
 * Numbers on this page (counts of missing counties, file sizes, row counts,
 * dates) are computed from public/data files at load time. Text in quotation
 * marks is verbatim from the linked CDC pages (read 2026-12-09); those pages
 * refused scripted downloads, see BLOCKERS.md.
 */
import { useEffect, type ReactNode } from 'react'
import type { CountyData, Measure, NtaData, UhfData } from '../lib/data'
import { load, loadCounties, loadNta, loadUhf } from '../lib/data'
import { hrefFor } from '../lib/url'
import { lowerFirst } from '../lib/format'
import { ErrorState, Skeleton, useAsync } from '../components/ui'
import { activeTheme } from '../styles/active'

interface AboutData {
  places: { name: string; description: string; attribution: string; updated: string }
  files: { file: string; url: string; note: string; bytes: number; rows: number; downloaded: string }[]
}
interface Report {
  counties: { shapes: number; placesRows: number; shapesNotInPlaces: string[] }
  countyMissingValues: Record<string, string[]>
  ntaMissingValues: Record<string, string[]>
}

const CDC = 'https://www.cdc.gov/places'
const PAGES = {
  methodology: `${CDC}/methodology/index.html`,
  faq: `${CDC}/faqs/index.html`,
  outcomes: `${CDC}/measure-definitions/health-outcomes.html`,
  behaviors: `${CDC}/measure-definitions/health-risk-behaviors.html`,
  prevention: `${CDC}/measure-definitions/prevention.html`,
  status: `${CDC}/measure-definitions/health-status.html`,
  brfss2023: 'https://www.cdc.gov/brfss/annual_data/annual_2023.html',
}

/** CDC's model-based case definitions, verbatim from the PLACES measure-definition pages. */
const CDC_DEFINITIONS: Record<string, { quote: string[]; page: keyof typeof PAGES; population: string }> = {
  diabetes: {
    quote: [
      'adults who report being told by a doctor or other health professional that they have diabetes',
      '(other than diabetes during pregnancy for female respondents)',
    ],
    page: 'outcomes',
    population: 'All adults',
  },
  obesity: {
    quote: ['respondents aged ≥18 years who have a body mass index (BMI) ≥30.0 kg/m² calculated from self-reported weight and height'],
    page: 'outcomes',
    population: 'All adults',
  },
  depression: {
    quote: [
      'adults who responded yes to having ever been told by a doctor, nurse, or other health professional',
      'they had a depressive disorder, including depression, major depression, dysthymia, or minor depression',
    ],
    page: 'outcomes',
    population: 'All adults',
  },
  bphigh: {
    quote: [
      'adults who report ever having been told by a doctor, nurse, or other health professional that they have high blood pressure',
      'Women who were told they had high blood pressure only during pregnancy',
      'those who were told they had borderline hypertension are not included.',
    ],
    page: 'outcomes',
    population: 'All adults',
  },
  csmoking: {
    quote: ['adults who report having smoked ≥ 100 cigarettes in their lifetime and currently smoke every day or some days.'],
    page: 'behaviors',
    population: 'All adults',
  },
  access2: {
    quote: ['adults aged 18–64 who report having no current health insurance coverage.'],
    page: 'prevention',
    population: 'Adults aged 18–64',
  },
  checkup: {
    quote: [
      'adults who report having been to a doctor for a routine checkup',
      '(e.g., a general physical exam, not an exam for a specific injury, illness, or condition) in the previous year.',
    ],
    page: 'prevention',
    population: 'All adults',
  },
  mhlth: {
    quote: [
      'adults aged ≥ 18 years who report that their mental health (including stress, depression, and problems with emotions)',
      'was not good for 14 or more days during the past 30 days.',
    ],
    page: 'status',
    population: 'All adults',
  },
}

const nf = new Intl.NumberFormat('en-US')

/** Source name for the data-years table: drop table ids and repeated parts so rows group by publisher. */
function cleanSource(source: string) {
  return source
    .replace(/ \(census tracts, aggregated to NTAs\)$/, '')
    .replace(/ \(B\d+\)$/, '')
    .replace(/\(([^()]*)\)\s*$/, (_, inner: string) => {
      const parts = [...new Set(inner.split(';').map((x) => x.trim()).filter(Boolean))]
      return `(${parts.join('; ')})`
    })
}
const bytes = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/** A verbatim quote, possibly made of several consecutive fragments, with its source link. */
function Q({ parts, href, label }: { parts: string[]; href: string; label: string }) {
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ' … '}“{p}”
        </span>
      ))}{' '}
      <Ext href={href}>[{label}]</Ext>
    </>
  )
}

export default function AboutPage() {
  const { data, error, loading } = useAsync(() =>
    Promise.all([loadCounties(), loadNta(), loadUhf(), load<AboutData>('about.json'), load<Report>('report.json')]),
  )
  if (error) return <ErrorState error={error} />
  if (loading || !data)
    return (
      <div className="page story about">
        <div className="skeleton-line wide" />
        <Skeleton height={360} label="Loading…" />
      </div>
    )
  return <About counties={data[0]} nta={data[1]} uhf={data[2]} about={data[3]} report={data[4]} />
}

function About({ counties, nta, uhf, about, report }: { counties: CountyData; nta: NtaData; uhf: UhfData; about: AboutData; report: Report }) {
  const placesMeasures = counties.measures.filter((m) => m.id in CDC_DEFINITIONS)
  const otherMeasures = counties.measures.filter((m) => !(m.id in CDC_DEFINITIONS))
  const ntaExtra = nta.measures.filter((m) => !(m.id in CDC_DEFINITIONS))

  // Missing-value facts, counted from report.json
  const placesMissing = report.countyMissingValues[placesMeasures[0].id] ?? []
  const byState = (list: string[], abbr: string) => list.filter((s) => s.endsWith(`, ${abbr}`)).length
  const ky = byState(placesMissing, 'KY')
  const pa = byState(placesMissing, 'PA')
  const lifeMissingList = report.countyMissingValues.lifeexp ?? []
  const lifeMissing = lifeMissingList.length
  const lifeMissingCt = lifeMissingList.filter((s) => s.startsWith('09')).length
  const lifeM = counties.measures.find((m) => m.id === 'lifeexp')
  const acsYear = counties.measures.find((m) => m.id === 'poverty')?.year ?? ''
  const incomeMissing = report.countyMissingValues.income ?? []
  const ntaMissing = report.ntaMissingValues[placesMeasures[0].id]?.length ?? 0
  const notInPlaces = report.counties.shapesNotInPlaces

  // The sentence in CDC's dataset description that states which BRFSS years the release uses
  const releaseSentence = about.places.description.split(/(?<=\.)\s+/).find((s) => s.startsWith('The 2025 release uses'))
  const sourcesSentence = about.places.description.split(/(?<=\.)\s+/).find((s) => s.startsWith('Data sources used'))

  // Data years, grouped from the measure metadata
  const yearRows: { source: string; year: string; geography: string; measures: string[] }[] = []
  const addYears = (ms: Measure[], geography: string) => {
    for (const m of ms) {
      const src = cleanSource(m.source)
      const row = yearRows.find((r) => r.source === src && r.year === m.year && r.geography === geography)
      if (row) row.measures.push(m.short)
      else yearRows.push({ source: src, year: m.year, geography, measures: [m.short] })
    }
  }
  addYears(counties.measures, 'US counties')
  addYears(nta.measures, 'NYC neighborhoods (262 NTAs, from census tracts)')
  addYears(uhf.measures, 'NYC neighborhoods (42 UHF areas)')

  // Arriving from a "Why?" link (?view=about#missing): scroll to that section once it exists
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  const fileFor = (name: string) => about.files.find((f) => f.file === name)
  const dl = fileFor('places_county_2025.csv')?.downloaded

  return (
    <article className="page story about" data-ready="true">
      <header className="story-hero">
        <p className="kicker">About the data</p>
        <h1>Sources and methods</h1>
        <p className="dek">
          What each number on this site measures, where it comes from, how old it is, and what it can and can’t tell you.
        </p>
        <nav className="about-toc" aria-label="On this page">
          <a href="#measures">Measures</a>
          <a href="#places">How PLACES is made</a>
          <a href="#limits">Limits</a>
          <a href="#missing">Missing data</a>
          <a href="#years">Data years</a>
          <a href="#methods">This site’s calculations</a>
          <a href="#citations">Citations</a>
        </nav>
      </header>

      <section className="story-section shown" id="measures" aria-labelledby="measures-h">
        <h2 id="measures-h">What each measure means</h2>
        <p>
          The eight health measures come from CDC’s PLACES project. Each is the estimated share of adults in an area who meet CDC’s definition, quoted
          below from CDC’s measure-definition pages.
        </p>
        <dl className="measure-defs">
          {placesMeasures.map((m) => {
            const d = CDC_DEFINITIONS[m.id]
            return (
              <div key={m.id} className="measure-def">
                <dt>
                  {m.label}
                  <span className="measure-meta">
                    {d.population} · {m.source} · {m.year} survey data
                  </span>
                </dt>
                <dd>
                  <Q parts={d.quote} href={PAGES[d.page]} label="CDC" />
                </dd>
              </div>
            )
          })}
        </dl>
        <p>The other measures come from the Census Bureau and County Health Rankings. Their definitions are stated exactly as this site computes them.</p>
        <dl className="measure-defs">
          {[...otherMeasures, ...ntaExtra.filter((m) => !otherMeasures.some((o) => o.id === m.id))].map((m) => (
            <div key={m.id} className="measure-def">
              <dt>
                {m.label}
                <span className="measure-meta">
                  {m.source} · {m.year}
                </span>
              </dt>
              <dd>{m.definition}</dd>
            </div>
          ))}
        </dl>
        <p>
          The NYC neighborhood view also uses the NYC Health Department’s own survey-based measures for 42 United Hospital Fund (UHF) neighborhoods.
          Definitions are the department’s, from its Environment &amp; Health Data Portal metadata:
        </p>
        <dl className="measure-defs">
          {uhf.measures.map((m) => (
            <div key={m.id} className="measure-def">
              <dt>
                {m.label}
                <span className="measure-meta">
                  {m.source.replace('NYC DOHMH Environment & Health Data Portal', 'NYC Health Dept.')} · {m.year}
                </span>
              </dt>
              <dd>{m.definition}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="story-section shown" id="places" aria-labelledby="places-h">
        <h2 id="places-h">How the PLACES estimates are made</h2>
        <p>
          PLACES numbers are not counts from a census or a local survey. They are statistical estimates. CDC explains that{' '}
          <Q parts={['PLACES uses a multilevel regression and poststratification (MRP) method to generate estimates of each measure']} href={PAGES.methodology} label="CDC methodology" />.
        </p>
        <p>
          In short: CDC fits a model to answers from its national telephone survey, the Behavioral Risk Factor Surveillance System (BRFSS). The model uses each
          respondent’s{' '}
          <Q parts={["Individual-level age, sex, race/ethnicity, and education level from CDC's BRFSS."]} href={PAGES.methodology} label="CDC methodology" />{' '}
          and the{' '}
          <Q parts={['County-level percentage of adults below 150% of the federal poverty level from the 5-year ACS.']} href={PAGES.methodology} label="CDC methodology" />{' '}
          It then applies the model to Census population counts for each small area, and adds up the results. CDC runs this many times:{' '}
          <Q
            parts={['the final estimates are reported as the mean and 95% confidence interval (the 2.5th, 97.5th percentiles) over 1,000 draws.']}
            href={PAGES.methodology}
            label="CDC methodology"
          />
        </p>
        {sourcesSentence && (
          <p>
            For this release, CDC’s dataset description says: “{sourcesSentence}” {releaseSentence && <>“{releaseSentence}”</>}{' '}
            <Ext href="https://data.cdc.gov/d/i46a-9kgh">[data.cdc.gov]</Ext>
          </p>
        )}
      </section>

      <section className="story-section shown" id="limits" aria-labelledby="limits-h">
        <h2 id="limits-h">Limits to keep in mind</h2>
        <ul className="about-list">
          <li>
            <strong>Estimates, not measurements.</strong> CDC writes:{' '}
            <Q
              parts={['Because these are modeled and not direct estimates, the data should not be used for ranking the overall health']}
              href={PAGES.faq}
              label="CDC FAQ"
            />{' '}
            of an area. This site’s highest/lowest lists and percentiles compare one measure at a time; they are a way to find places, not a ranking of
            overall health.
          </li>
          <li>
            <strong>Small differences may not be real.</strong>{' '}
            <Q
              parts={[
                'it is not adequate to simply compare point estimates.',
                'The smaller the areas are, the broader the confidence intervals of an estimate will be.',
              ]}
              href={PAGES.faq}
              label="CDC FAQ"
            />{' '}
            This site shows point estimates; CDC publishes the confidence intervals in the downloaded files.
          </li>
          <li>
            <strong>Not a trend line.</strong>{' '}
            <Q
              parts={['The current modeling procedure does not support using the estimates to track changes at the local level over time.']}
              href={PAGES.faq}
              label="CDC FAQ"
            />
          </li>
          <li>
            <strong>Not a program evaluation.</strong>{' '}
            <Q
              parts={[
                'Without reliable local information about public health programs, model-based local estimates should not be used to evaluate',
                'the effect of local public health programs, policies, or interventions.',
              ]}
              href={PAGES.faq}
              label="CDC FAQ"
            />
          </li>
          <li>
            <strong>No breakdown by race or ethnicity.</strong>{' '}
            <Q parts={['PLACES does not include any stratifications by race and ethnicity.']} href={PAGES.faq} label="CDC FAQ" /> That is why the{' '}
            <a href={hrefFor({ view: 'story' })}>story</a> can say how many people of each Asian origin live in Queens (from the Census Bureau), but not how
            healthy any one group is.
          </li>
          <li>
            <strong>Crude, not age-adjusted.</strong> This site shows crude prevalence: the share of all adults in the area, with no adjustment for how old
            the population is. Places with older residents will show more of the conditions that come with age. CDC also publishes age-adjusted figures,
            but{' '}
            <Q parts={['Age-adjusted estimates are only available at the county and place-level.']} href={PAGES.faq} label="CDC FAQ" /> Using crude figures
            keeps counties and NYC neighborhoods on the same footing.
          </li>
          <li>
            <strong>Census figures have margins of error.</strong> American Community Survey numbers are survey estimates pooled over five years
            ({acsYear}). The Census Bureau publishes a margin of error with each one; the story shows them as ±. They are large for small groups.
          </li>
          {lifeM && (
            <li>
              <strong>Life expectancy in small counties is very uncertain.</strong> County Health Rankings &amp; Roadmaps publishes a 95% interval with
              each county’s life expectancy ({lifeM.year} data). For the smallest counties it can span decades. The map shows the interval for a
              pinned county and says so under the headline when the highest or lowest county’s interval is very wide.
            </li>
          )}
          <li>
            <strong>Survey-based NYC figures are uncertain too.</strong> The Health Department publishes a 95% confidence interval with each UHF
            neighborhood estimate, and marks some with a note that the estimate is based on small numbers. Both appear in the NYC view’s tooltip and
            details panel.
          </li>
        </ul>
      </section>

      <section className="story-section shown" id="missing" aria-labelledby="missing-h">
        <h2 id="missing-h">Missing data</h2>
        <p>Gaps are shown as gray hatching on the maps and are never filled in or estimated by this site.</p>
        <ul className="about-list">
          <li>
            <strong>Kentucky and Pennsylvania</strong> ({nf.format(ky)} and {nf.format(pa)} counties): every PLACES measure on this site is blank in CDC’s
            2025 county file. CDC’s 2023 BRFSS documentation says:{' '}
            <Q
              parts={['During 2023, Kentucky and Pennsylvania were unable to collect enough data to meet the minimum requirements to be included in this public data set.']}
              href={PAGES.brfss2023}
              label="CDC BRFSS 2023"
            />{' '}
            The PLACES pages don’t state the connection themselves.
          </li>
          {notInPlaces.length > 0 && (
            <li>
              <strong>{notInPlaces.map((s) => s.replace(/^\d+ /, '')).join(', ')}</strong>: no row in the PLACES county file.
            </li>
          )}
          <li>
            <strong>Life expectancy</strong>: blank for {nf.format(lifeMissing)} counties in the County Health Rankings file
            {lifeMissingCt > 0 && <>, {nf.format(lifeMissingCt)} of them Connecticut’s planning regions (the file has Connecticut figures only for its former counties, which the maps no longer use)</>}.
          </li>
          {incomeMissing.length > 0 && (
            <li>
              <strong>Median income</strong>: not published for {incomeMissing.map((s) => s.replace(/^\d+ /, '')).join(', ')}.
            </li>
          )}
          <li>
            <strong>NYC</strong>: {nf.format(ntaMissing)} of {nf.format(nta.rows.length)} neighborhood areas have no PLACES estimate. All of them are
            parks, cemeteries, airports or other areas with few or no residents, shown in solid gray.
          </li>
        </ul>
      </section>

      <section className="story-section shown" id="years" aria-labelledby="years-h">
        <h2 id="years-h">Data years</h2>
        <div className="table-wrap">
          <table className="about-table stack">
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Data year</th>
                <th scope="col">Geography</th>
                <th scope="col">Measures</th>
              </tr>
            </thead>
            <tbody>
              {yearRows.map((r, i) => (
                <tr key={i}>
                  <td data-label="Source">{r.source}</td>
                  <td data-label="Data year" className="nowrap">{r.year}</td>
                  <td data-label="Geography">{r.geography}</td>
                  <td data-label="Measures">{r.measures.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="about-small">
          “Data year” is the year of the underlying survey or records, as stated by each publisher. The PLACES dataset on data.cdc.gov was last updated{' '}
          {about.places.updated}. All files were downloaded on {dl}.
        </p>
      </section>

      <section className="story-section shown" id="methods" aria-labelledby="methods-h">
        <h2 id="methods-h">How this site calculates its numbers</h2>
        <ul className="about-list">
          <li>
            <strong>US figure.</strong> {counties.measures[0].usMethod} The NYC figure in the neighborhood (NTA) view is computed the same way from all of the city’s census tracts;
            in the UHF view it is the Health Department’s own citywide estimate.
          </li>
          <li>
            <strong>State view.</strong> The map’s “States” option uses one value per state.{' '}
            {[...new Set(counties.measures.map((m) => m.stateMethod).filter(Boolean))].join(' ')} For PLACES measures, a state where no county
            has an estimate is left blank.
          </li>
          <li>
            <strong>NYC neighborhoods.</strong> {nta.measures[0].aggregation} Census counts are {lowerFirst(ntaExtra[0]?.aggregation ?? '')}
          </li>
          <li>
            <strong>Map colors.</strong> Places are split into seven groups with about the same number of places in each (quantiles), so every color is
            used about equally. “Compared with US” mode colors each place by how far it is above or below the national figure instead, with {activeTheme.words.worse} for
            worse and {activeTheme.words.better} for better.
          </li>
          <li>
            <strong>Trend line.</strong> The Explore view fits a straight line by ordinary least squares, counting every county once regardless of its
            population. It describes the pattern; it does not show cause and effect.
          </li>
          <li>
            <strong>Reproducible.</strong> <code>npm run download</code> fetches every file listed below, and <code>npm run build-data</code> turns them
            into the files this site loads. Nothing on the site is typed in by hand.
          </li>
        </ul>
      </section>

      <section className="story-section shown" id="citations" aria-labelledby="citations-h">
        <h2 id="citations-h">Citations</h2>
        <ol className="citations">
          <li>
            Centers for Disease Control and Prevention. <em>{about.places.name}</em>. Data.cdc.gov, updated {about.places.updated}.{' '}
            <Ext href="https://data.cdc.gov/d/i46a-9kgh">https://data.cdc.gov/d/i46a-9kgh</Ext>. Census tract data:{' '}
            <Ext href="https://data.cdc.gov/d/yjkw-uj5s">https://data.cdc.gov/d/yjkw-uj5s</Ext>.
          </li>
          <li>
            Centers for Disease Control and Prevention. PLACES: <Ext href={PAGES.methodology}>Methodology</Ext>,{' '}
            <Ext href={PAGES.faq}>Frequently Asked Questions</Ext>, and measure definitions (<Ext href={PAGES.outcomes}>Health Outcomes</Ext>,{' '}
            <Ext href={PAGES.behaviors}>Health Risk Behaviors</Ext>, <Ext href={PAGES.prevention}>Prevention</Ext>,{' '}
            <Ext href={PAGES.status}>Health Status</Ext>). Read 2026-12-09.
          </li>
          <li>
            Centers for Disease Control and Prevention. <Ext href={PAGES.brfss2023}>2023 BRFSS Survey Data and Documentation</Ext>. Read 2026-12-09.
          </li>
          <li>
            US Census Bureau. American Community Survey 5-year estimates, 2020–2024, tables B02015, B02018, B17001, B19013 and B27001. Table-based Summary
            File:{' '}
            <Ext href="https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/">
              https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/
            </Ext>
            .
          </li>
          <li>
            US Census Bureau. <em>2024 ACS Code Lists</em>.{' '}
            <Ext href="https://www2.census.gov/programs-surveys/acs/tech_docs/code_lists/2024_ACS_Code_Lists.xlsx">2024_ACS_Code_Lists.xlsx</Ext>.
          </li>
          <li>
            US Census Bureau. Cartographic Boundary Files, 2024, counties and states, 1:5,000,000.{' '}
            <Ext href="https://www2.census.gov/geo/tiger/GENZ2024/shp/">https://www2.census.gov/geo/tiger/GENZ2024/shp/</Ext>.
          </li>
          <li>
            University of Wisconsin Population Health Institute. <em>County Health Rankings &amp; Roadmaps</em>, Supplemental Data Release (March 25,
            2026), analytic data file and Analytic Dataset Codebook.{' '}
            <Ext href="https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation">
              https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation
            </Ext>
            .
          </li>
          <li>
            NYC Department of Health and Mental Hygiene. <em>Environment &amp; Health Data Portal</em> (Community Health Survey and other indicators).{' '}
            <Ext href="https://a816-dohbesp.nyc.gov/IndicatorPublic/">https://a816-dohbesp.nyc.gov/IndicatorPublic/</Ext>; data from{' '}
            <Ext href="https://github.com/nychealth/EHDP-data">https://github.com/nychealth/EHDP-data</Ext>.
          </li>
          <li>
            NYC Department of City Planning. <em>2020 Neighborhood Tabulation Areas</em> and{' '}
            <em>2020 Census Tracts to 2020 NTAs and CDTAs Equivalency</em>. NYC Open Data:{' '}
            <Ext href="https://data.cityofnewyork.us/d/9nt8-h7nd">9nt8-h7nd</Ext>, <Ext href="https://data.cityofnewyork.us/d/hm78-6dwm">hm78-6dwm</Ext>.
          </li>
          <li>
            US Department of Health and Human Services, Office of Minority Health. <Ext href="https://minorityhealth.hhs.gov/asian-american-health">Asian American Health</Ext>.
          </li>
          <li>
            Office of Management and Budget. Revisions to OMB’s Statistical Policy Directive No. 15: Standards for Maintaining, Collecting, and Presenting
            Federal Data on Race and Ethnicity. <em>Federal Register</em> 89, no. 62 (March 29, 2024): 22182–22196.{' '}
            <Ext href="https://www.federalregister.gov/d/2024-06469">https://www.federalregister.gov/d/2024-06469</Ext>.
          </li>
        </ol>

        <details className="file-list">
          <summary>Every downloaded file ({about.files.length})</summary>
          <div className="table-wrap">
            <table className="about-table">
              <thead>
                <tr>
                  <th scope="col">File</th>
                  <th scope="col">What it is</th>
                  <th scope="col" className="num">
                    Size
                  </th>
                  <th scope="col" className="num">
                    Rows
                  </th>
                </tr>
              </thead>
              <tbody>
                {about.files.map((f) => (
                  <tr key={f.file}>
                    <td>
                      <Ext href={f.url}>
                        <code>{f.file}</code>
                      </Ext>
                    </td>
                    <td>{f.note}</td>
                    <td className="num nowrap">{bytes(f.bytes)}</td>
                    <td className="num">{nf.format(f.rows)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="about-small">Sizes, row counts and SHA-256 checksums are recorded in data/raw/manifest.json.</p>
        </details>
      </section>
    </article>
  )
}
