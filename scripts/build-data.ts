/**
 * Task 1: clean and join the raw downloads into compact JSON for the app.
 *
 * Run with:  npm run build-data
 *
 * Inputs:  data/raw/* (see SOURCES.md and data/raw/manifest.json)
 * Outputs: public/data/
 *   us-counties.topo.json  county + state shapes, pre-projected to Albers USA (975×610)
 *   counties.json          measures metadata, US values, one row per county
 *   nyc.topo.json          NTA 2020 + UHF42 shapes (lon/lat)
 *   nyc-nta.json           PLACES tract estimates and ACS tract data aggregated to NTAs
 *   nyc-uhf.json           NYC Community Health Survey measures by UHF42 neighborhood
 *   asian-groups.json      ACS B02015 / B02018 detail for the US and the five NYC counties
 *   about.json             PLACES dataset description and the list of downloaded files (About page)
 *   report.json            shape/data mismatches and every missing value, by name
 *
 * Missing values are always explicit nulls, never NaN.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { csvParse } from 'd3-dsv'
import { geoAlbersUsa } from 'd3-geo'
import { geoProject } from 'd3-geo-projection'
import { unzipSync } from 'fflate'
import * as shapefile from 'shapefile'
import { topology } from 'topojson-server'
import { presimplify, simplify, quantile as simplifyQuantile, sphericalTriangleArea } from 'topojson-simplify'
import { mergeArcs, quantize } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Topology as TopologyBase, Objects, GeometryCollection, Polygon, MultiPolygon } from 'topojson-specification'
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
type Topology = TopologyBase<Objects<{}>>

const RAW = join(process.cwd(), 'data', 'raw')
// BUILD_DATA_OUT lets the tests rebuild everything into a scratch folder and compare it with public/data.
const OUT = process.env.BUILD_DATA_OUT ?? join(process.cwd(), 'public', 'data')

const readRaw = (f: string) => readFileSync(join(RAW, f), 'utf8')
const writeOut = (f: string, data: unknown) => {
  const text = JSON.stringify(data)
  writeFileSync(join(OUT, f), text)
  console.log(`  wrote public/data/${f} (${(text.length / 1024).toFixed(0)} KB)`)
}

/** Parse a number; anything non-finite or negative-jam becomes null. */
export function num(v: unknown): number | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  if (s === '') return null
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return n
}
const round = (n: number | null, d = 1) => (n === null ? null : Math.round(n * 10 ** d) / 10 ** d)

// ---------------------------------------------------------------------------
// Measure definitions
// ---------------------------------------------------------------------------
type Unit = 'percent' | 'dollars' | 'years' | 'rate'
interface MeasureMeta {
  id: string
  label: string // full name (CDC's exact name for PLACES measures)
  short: string
  cdcShort?: string
  unit: Unit
  higherIsBetter: boolean
  source: string // short citation, matches SOURCES.md
  year: string
  definition: string
  usMethod?: string
  stateMethod?: string
}

const PLACES_IDS = ['diabetes', 'obesity', 'depression', 'bphigh', 'csmoking', 'access2', 'checkup', 'mhlth'] as const
const PLACES_BETTER_HIGH = new Set(['checkup'])
/** Short labels for charts. CDC's full names are kept as `label`; CDC's own short name for
 *  ACCESS2 is "Health Insurance", which reads as the opposite of the measure, so all are restated. */
const PLACES_SHORT: Record<string, string> = {
  diabetes: 'Diabetes',
  obesity: 'Obesity',
  depression: 'Depression',
  bphigh: 'High blood pressure',
  csmoking: 'Smoking',
  access2: 'Uninsured (18–64)',
  checkup: 'Annual checkup',
  mhlth: 'Mental distress',
}

function placesMeasures(): MeasureMeta[] {
  const dict = csvParse(readRaw('places_data_dictionary.csv'))
  const meta = JSON.parse(readRaw('places_county_2025_metadata.json')) as {
    columns: { fieldName: string; description?: string }[]
  }
  return PLACES_IDS.map((id) => {
    const d = dict.find((r) => r.measureid?.toLowerCase() === id)
    if (!d) throw new Error(`PLACES data dictionary has no measure ${id}`)
    const col = meta.columns.find((c) => c.fieldName === `${id}_crudeprev`)
    const desc = col?.description ?? ''
    const year = desc.match(/(\d{4})\s*$/)?.[1]
    if (!year) throw new Error(`No data year in PLACES metadata for ${id}`)
    return {
      id,
      label: d.measure_full_name!,
      short: PLACES_SHORT[id],
      cdcShort: d.measure_short_name!,
      unit: 'percent' as const,
      higherIsBetter: PLACES_BETTER_HIGH.has(id),
      source: 'CDC PLACES, 2025 release',
      year,
      definition: desc,
      usMethod:
        'US value = adult-population-weighted average of county model-based crude prevalence (sum of estimated adults with the condition ÷ sum of adults).',
    }
  })
}

const ACS_MEASURES: MeasureMeta[] = [
  {
    id: 'poverty',
    label: 'People living below the poverty level',
    short: 'Poverty',
    unit: 'percent',
    higherIsBetter: false,
    source: 'US Census Bureau, ACS 5-year 2020–2024 (B17001)',
    year: '2020–2024',
    definition:
      'Share of people for whom poverty status is determined whose income in the past 12 months was below the poverty level (B17001_002 ÷ B17001_001).',
  },
  {
    id: 'income',
    label: 'Median household income',
    short: 'Median income',
    unit: 'dollars',
    higherIsBetter: true,
    source: 'US Census Bureau, ACS 5-year 2020–2024 (B19013)',
    year: '2020–2024',
    definition: 'Median household income in the past 12 months, in 2024 inflation-adjusted dollars (B19013_001).',
  },
  {
    id: 'uninsured',
    label: 'People with no health insurance (all ages)',
    short: 'Uninsured (all ages)',
    unit: 'percent',
    higherIsBetter: false,
    source: 'US Census Bureau, ACS 5-year 2020–2024 (B27001)',
    year: '2020–2024',
    definition:
      'Share of the civilian noninstitutionalized population with no health insurance coverage (sum of the B27001 "No health insurance coverage" lines ÷ B27001_001).',
  },
]

/**
 * Data years for a County Health Rankings measure, read from the supplemental release codebook
 * (text extracted from the PDF by scripts/download.ts). The table cell wraps over two lines:
 * "Life Expectancy (147) … 2021-" / "… 2023".
 */
export function chrYears(codebookText: string, measure: string): string {
  const lines = codebookText.split('\n')
  const i = lines.findIndex((l) => l.includes(measure))
  const a = lines[i]?.match(/(\d{4})-\s*$/)?.[1]
  const b = lines[i + 1]?.match(/(\d{4})\s*$/)?.[1]
  if (i < 0 || !a || !b) throw new Error(`Data years for "${measure}" not found in the CHR codebook`)
  return `${a}–${b}`
}

const CHR_FILE = 'chr_analytic_supplement_20260325.csv'
const CHR_MEASURE: MeasureMeta = {
  id: 'lifeexp',
  label: 'Life expectancy',
  short: 'Life expectancy',
  unit: 'years',
  higherIsBetter: true,
  source: 'County Health Rankings & Roadmaps, March 2026 supplemental release',
  year: chrYears(readRaw('chr_supplement_codebook_20260325.txt'), 'Life Expectancy (147)'),
  definition:
    'Average number of years people are expected to live: measure v147 ("Life Expectancy") from the County Health Rankings & Roadmaps Supplemental Data Release of March 25, 2026, which updated the 2025 Annual Data Release.',
}

// ---------------------------------------------------------------------------
// ACS Summary File helpers
// ---------------------------------------------------------------------------
type AcsTable = Map<string, Record<string, number | null>>
export function readAcs(table: string): AcsTable {
  const lines = readRaw(`acsdt5y2024-${table}_extract.dat`).trim().split('\n')
  const head = lines[0].split('|')
  const out: AcsTable = new Map()
  for (const line of lines.slice(1)) {
    const cells = line.split('|')
    const rec: Record<string, number | null> = {}
    head.forEach((h, i) => {
      if (i === 0) return
      const n = num(cells[i])
      // Summary File jam values (-666666666 etc.) mean "not available"
      rec[h] = n !== null && n < 0 ? null : n
    })
    out.set(cells[0], rec)
  }
  return out
}

/** "No health insurance coverage" line numbers in B27001, from the table shells. */
export function uninsuredLines(): string[] {
  return readRaw('acs2024_5yr_table_shells.txt')
    .split('\n')
    .map((l) => l.split('|'))
    .filter((c) => c[0] === 'B27001' && c[4] === 'No health insurance coverage')
    .map((c) => `B27001_E${c[3].split('_')[1]}`)
}

export interface AcsDerived {
  poverty: number | null
  income: number | null
  uninsured: number | null
  povNum: number | null
  povDen: number | null
  uninsNum: number | null
  uninsDen: number | null
}
export function acsDerived(b17001: AcsTable, b19013: AcsTable, b27001: AcsTable, lines: string[]) {
  return (geoId: string): AcsDerived => {
    const p = b17001.get(geoId)
    const inc = b19013.get(geoId)
    const u = b27001.get(geoId)
    const povNum = p?.B17001_E002 ?? null
    const povDen = p?.B17001_E001 ?? null
    let uninsNum: number | null = null
    if (u) {
      const parts = lines.map((l) => u[l])
      uninsNum = parts.some((x) => x === null || x === undefined) ? null : (parts as number[]).reduce((a, b) => a + b, 0)
    }
    const uninsDen = u?.B27001_E001 ?? null
    return {
      poverty: povNum !== null && povDen ? round((100 * povNum) / povDen) : null,
      income: inc?.B19013_E001 ?? null,
      uninsured: uninsNum !== null && uninsDen ? round((100 * uninsNum) / uninsDen) : null,
      povNum,
      povDen,
      uninsNum,
      uninsDen,
    }
  }
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------
async function readZippedShapefile(zipFile: string): Promise<FeatureCollection> {
  const files = unzipSync(new Uint8Array(readFileSync(join(RAW, zipFile))))
  const base = zipFile.replace('.zip', '')
  const shp = files[`${base}.shp`]
  const dbf = files[`${base}.dbf`]
  const toAB = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer
  return (await shapefile.read(toAB(shp), toAB(dbf), { encoding: 'utf-8' })) as FeatureCollection
}

const STATE_FIPS_50_DC = (fp: string) => Number(fp) <= 56

async function buildCountyShapes() {
  const fc = await readZippedShapefile('cb_2024_us_county_5m.zip')
  const kept = fc.features.filter((f) => STATE_FIPS_50_DC(String(f.properties!.STATEFP)))
  const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
  const projected = geoProject({ type: 'FeatureCollection', features: kept } as FeatureCollection, projection) as FeatureCollection
  const features = projected.features
    .filter((f) => f.geometry)
    .map((f) => ({
      type: 'Feature' as const,
      id: String(f.properties!.GEOID),
      properties: { name: String(f.properties!.NAME), state: String(f.properties!.STUSPS), stateName: String(f.properties!.STATE_NAME) },
      geometry: f.geometry,
    }))
  let topo = topology({ counties: { type: 'FeatureCollection', features } as FeatureCollection }, 1e5) as unknown as Topology
  topo = presimplify(topo)
  topo = simplify(topo, 0.35) // planar area threshold in px² at 975×610
  topo = quantize(topo, 1e4)

  // States = merged counties, so state borders line up exactly with county edges.
  const counties = topo.objects.counties as GeometryCollection<{ name: string; state: string; stateName: string }>
  const byState = new Map<string, (Polygon | MultiPolygon)[]>()
  for (const g of counties.geometries) {
    const st = String(g.id).slice(0, 2)
    if (!byState.has(st)) byState.set(st, [])
    byState.get(st)!.push(g as Polygon | MultiPolygon)
  }
  topo.objects.states = {
    type: 'GeometryCollection',
    geometries: [...byState].map(([st, gs]) => {
      const props = (gs[0] as { properties?: { state: string; stateName: string } }).properties!
      return { ...mergeArcs(topo, gs), id: st, properties: { name: props.stateName, abbr: props.state } }
    }),
  } as GeometryCollection
  ;(topo as Topology & { bbox?: number[] }).bbox = [0, 0, 975, 610]
  // The client takes county names from counties.json, so the shapes file keeps only ids (~20% smaller).
  for (const g of counties.geometries) delete (g as { properties?: unknown }).properties
  return { topo, features }
}

function buildNycShapes(tractFc: FeatureCollection) {
  const nta = JSON.parse(readRaw('nyc_nta2020.geojson')) as FeatureCollection
  const uhf = JSON.parse(readRaw('nyc_ehdp_uhf42.geojson')) as FeatureCollection
  const ntaFeatures: Feature[] = nta.features.map((f) => ({
    type: 'Feature',
    id: String(f.properties!.nta2020),
    properties: {
      name: f.properties!.ntaname,
      borough: f.properties!.boroname,
      residential: f.properties!.ntatype === '0',
    },
    geometry: f.geometry as Geometry,
  }))
  const uhfFeatures: Feature[] = uhf.features
    .filter((f) => Number(f.properties!.GEOCODE) !== 0)
    .map((f) => ({
      type: 'Feature',
      id: String(f.properties!.GEOCODE),
      properties: { name: f.properties!.GEONAME, borough: f.properties!.BOROUGH },
      geometry: f.geometry as Geometry,
    }))
  // Queens census tracts with land (all-water tracts dropped), for the tract view
  const tractFeatures: Feature[] = tractFc.features
    .filter((f) => f.properties!.COUNTYFP === '081' && Number(f.properties!.ALAND) > 0)
    .map((f) => ({
      type: 'Feature',
      id: String(f.properties!.GEOID),
      properties: { name: `Tract ${f.properties!.NAME}`, borough: 'Queens' },
      geometry: f.geometry as Geometry,
    }))
  let topo = topology(
    {
      nta: { type: 'FeatureCollection', features: ntaFeatures } as FeatureCollection,
      uhf: { type: 'FeatureCollection', features: uhfFeatures } as FeatureCollection,
    },
    1e6,
  ) as unknown as Topology
  topo = presimplify(topo, sphericalTriangleArea)
  topo = simplify(topo, simplifyQuantile(topo, 0.35))
  // 1e4 steps across the NYC extent are ~5 m: under a pixel even at the deepest borough zoom.
  topo = quantize(topo, 1e4)
  // Tracts in their own file (only the tract view loads it); same lon/lat coordinates, so the
  // client projects them with the projection fitted to the NTA layer.
  let tractTopo = topology({ tract: { type: 'FeatureCollection', features: tractFeatures } as FeatureCollection }, 1e6) as unknown as Topology
  tractTopo = presimplify(tractTopo, sphericalTriangleArea)
  tractTopo = simplify(tractTopo, simplifyQuantile(tractTopo, 0.35))
  tractTopo = quantize(tractTopo, 1e4) // ~2 m across Queens
  return { topo, ntaFeatures, uhfFeatures, tractFeatures, tractTopo }
}


// ---------------------------------------------------------------------------
// Minimal .xlsx reader (shared strings + one sheet), enough for the ACS code list
// ---------------------------------------------------------------------------
export function readXlsxSheet(file: string, sheetName: string): string[][] {
  const files = unzipSync(new Uint8Array(readFileSync(join(RAW, file))))
  const dec = (f: string) => new TextDecoder().decode(files[f])
  const unesc = (x: string) =>
    x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  const shared = [...dec('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unesc([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
  )
  const wb = dec('xl/workbook.xml')
  const sheet = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].find((m) => m[1].trim() === sheetName)
  if (!sheet) throw new Error(`No sheet ${sheetName} in ${file}`)
  const rels = dec('xl/_rels/workbook.xml.rels')
  const target = [...rels.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].find((m) => m[1] === sheet[2])![2]
  const xml = dec(`xl/${target.replace(/^\/?xl\//, '')}`)
  return [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((row) =>
    [...row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
      const attrs = c[1]
      const body = c[2] ?? ''
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? body.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? ''
      return /t="s"/.test(attrs) ? shared[Number(v)] : unesc(v)
    }),
  )
}

/** Visible text of a saved HTML page, whitespace collapsed. */
export function htmlText(file: string): string {
  return readRaw(file)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#8217;|&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
}

export const STORY_QUOTES = [
  {
    id: 'omh-combined',
    file: 'doc_hhs_omh_asian_american_health.html',
    text: 'Federal data collection and reporting practices have often combined Asian American, Native Hawaiian, and Pacific Islander data.',
    source: 'U.S. Department of Health and Human Services, Office of Minority Health, “Asian American Health”',
    url: 'https://minorityhealth.hhs.gov/asian-american-health',
  },
  {
    id: 'omh-granular',
    file: 'doc_hhs_omh_asian_american_health.html',
    text: 'can help reveal the unique health status and needs within the Asian American, Native Hawaiian, and Pacific Islander communities, which include dozens of distinct ethnic groups that speak over 100 different languages and dialects.',
    lead: 'Collecting and reporting data by more granular groups',
    source: 'U.S. Department of Health and Human Services, Office of Minority Health, “Asian American Health”',
    url: 'https://minorityhealth.hhs.gov/asian-american-health',
  },
  {
    id: 'omb-spd15',
    file: 'doc_federal_register_2024-06469.htm',
    text: 'require the collection of more detail beyond the minimum race and ethnicity reporting categories',
    lead: 'In 2024 the Office of Management and Budget revised the federal race and ethnicity standard (SPD 15) to',
    source: 'Office of Management and Budget, “Revisions to OMB’s Statistical Policy Directive No. 15,” Federal Register Vol. 89, No. 62 (March 29, 2024)',
    url: 'https://www.federalregister.gov/d/2024-06469',
  },
]

// ---------------------------------------------------------------------------
// County table
// ---------------------------------------------------------------------------
export interface CountyRow {
  id: string
  name: string
  state: string
  stateName: string
  pop: number | null
  values: (number | null)[]
  /** County Health Rankings' 95% interval for life expectancy, where published */
  leCi: [number, number] | null
}

export async function main() {
  mkdirSync(OUT, { recursive: true })
  console.log(`Building ${OUT} …`)
  const report: Record<string, unknown> = {}

  // ---- Shapes
  const { topo: usTopo, features: countyShapes } = await buildCountyShapes()
  writeOut('us-counties.topo.json', usTopo)

  // ---- PLACES county
  const places = csvParse(readRaw('places_county_2025.csv'))
  const placesById = new Map(places.map((r) => [r.countyfips!, r]))

  // ---- ACS
  const b17001 = readAcs('b17001')
  const b19013 = readAcs('b19013')
  const b27001 = readAcs('b27001')
  const uLines = uninsuredLines()
  if (uLines.length !== 18) throw new Error(`Expected 18 B27001 uninsured lines, found ${uLines.length}`)
  const acs = acsDerived(b17001, b19013, b27001, uLines)

  // ---- CHR life expectancy: March 2026 supplemental release (newer than the 2025 annual file)
  const chrRows = csvParse(readRaw(CHR_FILE))
  const chrById = new Map(chrRows.map((r) => [r.fipscode!, r]))
  const lifeExp = (fips: string) => round(num(chrById.get(fips)?.v147_rawvalue))
  const lifeCi = (fips: string): [number, number] | null => {
    const lo = round(num(chrById.get(fips)?.v147_cilow))
    const hi = round(num(chrById.get(fips)?.v147_cihigh))
    return lo !== null && hi !== null ? [lo, hi] : null
  }

  const measures: MeasureMeta[] = [...placesMeasures(), ...ACS_MEASURES, CHR_MEASURE]

  const rows: CountyRow[] = countyShapes
    .map((f) => {
      const id = String(f.id)
      const p = placesById.get(id)
      const a = acs(`0500000US${id}`)
      const values: (number | null)[] = [
        ...PLACES_IDS.map((m) => num(p?.[`${m}_crudeprev`])),
        a.poverty,
        a.income,
        a.uninsured,
        lifeExp(id),
      ]
      return {
        id,
        name: p?.countyname ?? f.properties.name,
        state: f.properties.state,
        stateName: f.properties.stateName,
        pop: num(p?.totalpopulation),
        values,
        leCi: lifeCi(id),
      }
    })
    .sort((x, y) => x.id.localeCompare(y.id))

  // ---- US values
  const usAcs = acs('0100000US')
  const usPlaces = PLACES_IDS.map((m) => {
    let w = 0
    let s = 0
    for (const r of places) {
      const v = num(r[`${m}_crudeprev`])
      const a = num(r.totalpop18plus)
      if (v === null || a === null) continue
      s += v * a
      w += a
    }
    return round(s / w)
  })
  const us = [...usPlaces, usAcs.poverty, usAcs.income, usAcs.uninsured, lifeExp('00000')]

  // ---- State values (stretch: state-level toggle)
  // PLACES: adult-population-weighted average of the state's county estimates, as for the US value.
  // ACS and CHR: the publisher's own state estimate (ACS state GEO_IDs, CHR county code 000).
  const stateIds = [...new Set(rows.map((r) => r.id.slice(0, 2)))].sort()
  const states = stateIds.map((st) => {
    const inState = places.filter((r) => r.countyfips.startsWith(st))
    const placesVals = PLACES_IDS.map((m) => {
      let w = 0
      let sum = 0
      for (const r of inState) {
        const v = num(r[`${m}_crudeprev`])
        const ad = num(r.totalpop18plus)
        if (v === null || ad === null) continue
        sum += v * ad
        w += ad
      }
      return w > 0 ? round(sum / w) : null
    })
    const a = acs(`0400000US${st}`)
    const first = rows.find((r) => r.id.startsWith(st))!
    return {
      id: st,
      name: first.stateName,
      abbr: first.state,
      values: [...placesVals, a.poverty, a.income, a.uninsured, lifeExp(`${st}000`)],
    }
  })
  const stateMethod = (m: MeasureMeta) =>
    m.source.startsWith('CDC PLACES')
      ? 'State value = adult-population-weighted average of the state’s county model-based crude prevalence, computed by this site (the county file has no state rows).'
      : m.source.startsWith('US Census')
        ? 'State value = the Census Bureau’s published state estimate from the same ACS table.'
        : 'State value = the state row published in the County Health Rankings & Roadmaps March 2026 supplemental data file.'
  for (const m of measures) m.stateMethod = stateMethod(m)

  // ---- Report: shapes vs data
  const shapeIds = new Set(rows.map((r) => r.id))
  const nameOf = (id: string) => {
    const p = placesById.get(id)
    if (p) return `${p.countyname}, ${p.stateabbr}`
    const r = rows.find((x) => x.id === id)
    if (r) return `${r.name}, ${r.state}`
    const c = chrById.get(id)
    return c ? `${c.county}, ${c.state}` : id
  }
  report.counties = {
    shapes: shapeIds.size,
    placesRows: places.length,
    placesNotInShapes: places.filter((r) => !shapeIds.has(r.countyfips!)).map((r) => `${r.countyfips} ${nameOf(r.countyfips!)}`),
    shapesNotInPlaces: [...shapeIds].filter((id) => !placesById.has(id)).map((id) => `${id} ${nameOf(id)}`),
  }
  const missing: Record<string, string[]> = {}
  measures.forEach((m, i) => {
    const list = rows.filter((r) => r.values[i] === null).map((r) => `${r.id} ${r.name}, ${r.state}`)
    if (list.length) missing[m.id] = list
  })
  report.countyMissingValues = missing

  writeOut('counties.json', {
    generated: new Date().toISOString().slice(0, 10),
    measures,
    us,
    counties: rows,
    states,
  })

  // ---------------------------------------------------------------------------
  // NYC
  // ---------------------------------------------------------------------------
  const { topo: nycTopo, ntaFeatures, uhfFeatures, tractFeatures, tractTopo } = buildNycShapes(await readZippedShapefile('cb_2024_36_tract_500k.zip'))
  writeOut('queens-tracts.topo.json', tractTopo)
  writeOut('nyc.topo.json', nycTopo)

  // ---- NTA: PLACES tracts + ACS tracts aggregated
  const tracts = csvParse(readRaw('places_tract_2025_nyc.csv'))
  const tractById = new Map(tracts.map((t) => [t.tractfips!, t]))
  const equiv = csvParse(readRaw('nyc_tract2020_to_nta2020.csv'))
  const tractsByNta = new Map<string, string[]>()
  for (const e of equiv) {
    if (!tractsByNta.has(e.ntacode!)) tractsByNta.set(e.ntacode!, [])
    tractsByNta.get(e.ntacode!)!.push(e.geoid!)
  }

  const ntaMeasures = [
    ...placesMeasures().map((m) => ({
      ...m,
      source: 'CDC PLACES, 2025 release (census tracts, aggregated to NTAs)',
      usMethod: undefined,
      aggregation:
        'Census-tract model-based crude prevalence, weighted by each tract’s adult population, summed to 2020 NTAs with the NYC Department of City Planning tract-to-NTA equivalency.',
    })),
    { ...ACS_MEASURES[0], aggregation: 'Tract counts summed to 2020 NTAs, then divided.' },
    { ...ACS_MEASURES[2], aggregation: 'Tract counts summed to 2020 NTAs, then divided.' },
  ]

  function aggregate(tractIds: string[]) {
    const vals = PLACES_IDS.map((m) => {
      let s = 0
      let w = 0
      for (const id of tractIds) {
        const t = tractById.get(id)
        const v = num(t?.[`${m}_crudeprev`])
        const a = num(t?.totalpop18plus)
        if (v === null || a === null || a === 0) continue
        s += v * a
        w += a
      }
      return w > 0 ? round(s / w) : null
    })
    let pn = 0, pd = 0, un = 0, ud = 0
    for (const id of tractIds) {
      const a = acs(`1400000US${id}`)
      if (a.povNum !== null && a.povDen !== null) { pn += a.povNum; pd += a.povDen }
      if (a.uninsNum !== null && a.uninsDen !== null) { un += a.uninsNum; ud += a.uninsDen }
    }
    let adults = 0
    for (const id of tractIds) adults += num(tractById.get(id)?.totalpop18plus) ?? 0
    return {
      values: [...vals, pd > 0 ? round((100 * pn) / pd) : null, ud > 0 ? round((100 * un) / ud) : null],
      adults,
    }
  }

  const ntaRows = ntaFeatures.map((f) => {
    const id = String(f.id)
    const agg = aggregate(tractsByNta.get(id) ?? [])
    return {
      id,
      name: f.properties!.name as string,
      borough: f.properties!.borough as string,
      residential: f.properties!.residential as boolean,
      adults: agg.adults,
      values: agg.values,
    }
  }).sort((a, b) => a.id.localeCompare(b.id))
  const cityAgg = aggregate(equiv.map((e) => e.geoid!))

  // ---- Queens census tracts (stretch: tract view). Each tract's own PLACES and ACS values,
  // through the same aggregate() so a one-tract "aggregate" is the tract value itself.
  const ntaOfTract = new Map(equiv.map((e) => [e.geoid!, e.ntaname!]))
  const tractRows = tractFeatures
    .map((f) => {
      const id = String(f.id)
      const agg = aggregate([id])
      return {
        id,
        name: `${f.properties!.name as string}${ntaOfTract.has(id) ? ` (${ntaOfTract.get(id)})` : ''}`,
        borough: 'Queens',
        residential: tractById.has(id) && agg.values.slice(0, PLACES_IDS.length).some((v) => v !== null),
        adults: agg.adults,
        values: agg.values,
      }
    })
    .sort((a, b) => a.id.localeCompare(b.id))
  const queensAgg = aggregate(equiv.filter((e) => e.countyfips === '081').map((e) => e.geoid!))
  writeOut('nyc-tract.json', {
    measures: ntaMeasures.map((m) => ({
      ...m,
      source: m.source.replace(' (census tracts, aggregated to NTAs)', ' (census tracts)'),
      aggregation: undefined,
    })),
    city: cityAgg.values,
    queens: queensAgg.values,
    rows: tractRows,
  })
  report.queensTracts = {
    shapes: tractFeatures.length,
    withPlaces: tractRows.filter((r) => r.residential).length,
    withoutPlaces: tractRows.filter((r) => !r.residential).map((r) => r.name),
  }
  const ntaMissing: Record<string, string[]> = {}
  ntaMeasures.forEach((m, i) => {
    const list = ntaRows.filter((r) => r.values[i] === null).map((r) => `${r.id} ${r.name}${r.residential ? '' : ' (non-residential)'}`)
    if (list.length) ntaMissing[m.id] = list
  })
  report.ntaMissingValues = ntaMissing
  report.nta = {
    shapes: ntaFeatures.length,
    equivalencyNtas: tractsByNta.size,
    shapesWithoutTracts: ntaFeatures.filter((f) => !tractsByNta.has(String(f.id))).map((f) => `${f.id} ${f.properties!.name}`),
    placesTracts: tracts.length,
    equivalencyTracts: equiv.length,
  }
  writeOut('nyc-nta.json', {
    measures: ntaMeasures,
    city: cityAgg.values,
    us: [...usPlaces, usAcs.poverty, usAcs.uninsured],
    rows: ntaRows,
  })

  // ---- UHF42: NYC Community Health Survey via EHDP
  const tp = new Map(
    (JSON.parse(readRaw('nyc_ehdp_timeperiods.json')) as { TimePeriodID: number; TimePeriod: string; end_period: number }[]).map(
      (t) => [t.TimePeriodID, t],
    ),
  )
  const ehdpMeta = JSON.parse(readRaw('nyc_ehdp_metadata.json')) as {
    IndicatorID: number
    IndicatorName: string
    IndicatorDescription: string
    Measures: { MeasureID: string | number; MeasureName: string; how_calculated: string; Sources: string }[]
  }[]
  const UHF_MEASURES: { indicator: number; measure: number; id: string; short: string; unit: Unit; higherIsBetter: boolean }[] = [
    { indicator: 2169, measure: 719, id: 'diabetes', short: 'Diabetes', unit: 'percent', higherIsBetter: false },
    { indicator: 2063, measure: 506, id: 'obesity', short: 'Obesity', unit: 'percent', higherIsBetter: false },
    { indicator: 2019, measure: 307, id: 'smoking', short: 'Smoking', unit: 'percent', higherIsBetter: false },
    { indicator: 2132, measure: 672, id: 'insured', short: 'Has health insurance', unit: 'percent', higherIsBetter: true },
    { indicator: 2232, measure: 1059, id: 'goodhealth', short: 'Good or better health', unit: 'percent', higherIsBetter: true },
    { indicator: 103, measure: 221, id: 'poverty', short: 'Poverty', unit: 'percent', higherIsBetter: false },
    { indicator: 2322, measure: 983, id: 'premature', short: 'Death before 65', unit: 'rate', higherIsBetter: false },
  ]
  const uhfMeasures: (MeasureMeta & { indicator: number; measure: number })[] = []
  const uhfValues = new Map<string, { v: (number | null)[]; ci: (string | null)[]; note: (string | null)[] }>()
  for (const f of uhfFeatures) uhfValues.set(String(f.id), { v: [], ci: [], note: [] })
  const cityUhf: (number | null)[] = []
  const uhfMissing: Record<string, string[]> = {}
  for (const um of UHF_MEASURES) {
    const ind = ehdpMeta.find((i) => i.IndicatorID === um.indicator)!
    const mm = ind.Measures.find((m) => Number(m.MeasureID) === um.measure)!
    const d = JSON.parse(readRaw(`nyc_ehdp_indicator_${um.indicator}.json`)) as Record<string, unknown[]>
    const n = d.MeasureID.length
    const recs = Array.from({ length: n }, (_, i) => ({
      MeasureID: d.MeasureID[i] as number,
      GeoType: d.GeoType[i] as string,
      GeoID: String(d.GeoID[i]),
      TimePeriodID: d.TimePeriodID[i] as number,
      Value: num(d.Value[i]),
      CI: (d.CI?.[i] as string) || null,
      Note: (d.Note?.[i] as string) || null,
    })).filter((r) => r.MeasureID === um.measure && (r.GeoType === 'UHF42' || r.GeoType === 'Citywide'))
    // latest single period that has UHF42 data
    const periods = [...new Set(recs.filter((r) => r.GeoType === 'UHF42').map((r) => r.TimePeriodID))]
    periods.sort((a, b) => tp.get(b)!.end_period - tp.get(a)!.end_period)
    const latest = periods[0]
    const inPeriod = recs.filter((r) => r.TimePeriodID === latest)
    uhfMeasures.push({
      id: um.id,
      indicator: um.indicator,
      measure: um.measure,
      // the measure type when it isn't a plain percent, e.g. "Premature mortality, age-adjusted rate"
      label: (() => {
        const kind = mm.MeasureName.split(',').pop()!.trim()
        return kind === 'Percent' ? ind.IndicatorName : `${ind.IndicatorName}, ${kind.toLowerCase()}`
      })(),
      short: um.short,
      unit: um.unit,
      higherIsBetter: um.higherIsBetter,
      source: `NYC DOHMH Environment & Health Data Portal (${[...new Set(mm.Sources.split(';').map((x) => x.trim()).filter(Boolean))].join('; ')})`,
      year: tp.get(latest)!.TimePeriod,
      definition: mm.how_calculated.replace(/<[^>]+>/g, '').trim(),
    })
    cityUhf.push(round(inPeriod.find((r) => r.GeoType === 'Citywide')?.Value ?? null))
    for (const [geo, rec] of uhfValues) {
      const r = inPeriod.find((x) => x.GeoType === 'UHF42' && x.GeoID === geo)
      rec.v.push(round(r?.Value ?? null))
      rec.ci.push(r?.CI ?? null)
      rec.note.push(r?.Note ?? null)
      if (!r || r.Value === null) (uhfMissing[um.id] ??= []).push(geo)
    }
  }
  report.uhfMissingValues = uhfMissing
  writeOut('nyc-uhf.json', {
    measures: uhfMeasures,
    city: cityUhf,
    rows: uhfFeatures
      .map((f) => ({
        id: String(f.id),
        name: f.properties!.name as string,
        borough: f.properties!.borough as string,
        values: uhfValues.get(String(f.id))!.v,
        ci: uhfValues.get(String(f.id))!.ci,
        notes: uhfValues.get(String(f.id))!.note,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  })

  // ---------------------------------------------------------------------------
  // Asian groups (B02015 / B02018)
  // ---------------------------------------------------------------------------
  const shells = readRaw('acs2024_5yr_table_shells.txt').split('\n').map((l) => l.split('|'))
  const tableInfo = (t: string) => {
    const lines = shells.filter((c) => c[0] === t)
    return {
      id: t,
      title: lines[0][5],
      universe: lines[0][6],
      lines: lines.map((c) => ({ id: c[3], line: Number(c[1]), indent: Number(c[2]), label: c[4] })),
    }
  }
  const b02015 = readAcs('b02015')
  const b02018 = readAcs('b02018')
  const geos: Record<string, string> = {
    '0100000US': 'United States',
    '0400000US36': 'New York State',
    '0500000US36005': 'Bronx County (The Bronx)',
    '0500000US36047': 'Kings County (Brooklyn)',
    '0500000US36061': 'New York County (Manhattan)',
    '0500000US36081': 'Queens County (Queens)',
    '0500000US36085': 'Richmond County (Staten Island)',
  }
  const pick = (tbl: AcsTable, t: string, geo: string) => {
    const rec = tbl.get(geo)!
    const info = tableInfo(t)
    return {
      E: info.lines.map((l) => rec[`${t}_E${l.id.split('_')[1]}`] ?? null),
      M: info.lines.map((l) => rec[`${t}_M${l.id.split('_')[1]}`] ?? null),
    }
  }
  // Queens tracts: how many tracts report each group at all (B02018, alone or in combination)
  const queensTracts = [...b02018.keys()].filter((g) => g.startsWith('1400000US36081'))
  writeOut('asian-groups.json', {
    source: 'US Census Bureau, ACS 5-year 2020–2024, tables B02015 and B02018 (table-based Summary File)',
    tables: { B02015: tableInfo('B02015'), B02018: tableInfo('B02018') },
    geographies: Object.entries(geos).map(([geo, name]) => ({
      geo,
      name,
      B02015: pick(b02015, 'B02015', geo),
      B02018: pick(b02018, 'B02018', geo),
    })),
    queensTractCount: queensTracts.length,
  })


  // ---------------------------------------------------------------------------
  // Story: what the Census code list says about "Tibetan", and verified quotes
  // ---------------------------------------------------------------------------
  const codeRows = readXlsxSheet('acs2024_code_lists.xlsx', 'Hispanic Origin and Race')
    .map((r) => r.filter((c) => c !== '' && c !== undefined))
    .filter((r) => r.length >= 2)
    .map((r) => ({ label: String(r[0]).trim(), code: String(r[1]).trim() }))
  const parseRange = (code: string) => {
    const m = code.match(/^(\d+)(?:-(\d+))?$/)
    return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null
  }
  const find = (label: string) => codeRows.filter((r) => r.label.toLowerCase() === label.toLowerCase())
  const tib = find('Tibetan')[0]
  if (!tib) throw new Error('Tibetan not found in the ACS race code list')
  const tibCode = Number(tib.code)
  // enclosing ranges, most specific first
  const enclosing = codeRows
    .map((r) => ({ ...r, range: parseRange(r.code) }))
    .filter((r) => r.range && r.range[0] !== r.range[1] && r.range[0] <= tibCode && tibCode <= r.range[1])
    .sort((a, b) => a.range![1] - a.range![0] - (b.range![1] - b.range![0]))
  const detailRange = enclosing[0]
  const block = codeRows.filter((r) => {
    const rg = parseRange(r.code)
    return rg && rg[0] === rg[1] && rg[0] >= detailRange.range![0] && rg[0] <= detailRange.range![1]
  })
  const asianLabels = [...tableInfo('B02015').lines, ...tableInfo('B02018').lines].map((l) => l.label)
  const quotes = STORY_QUOTES.map((q) => {
    const found = htmlText(q.file).includes(q.text)
    if (!found) throw new Error(`Quote ${q.id} not found in ${q.file}`)
    return { ...q, verifiedIn: `data/raw/${q.file}` }
  })
  writeOut('story.json', {
    codeList: {
      source: 'US Census Bureau, 2024 ACS Code Lists, sheet “Hispanic Origin and Race”',
      url: 'https://www2.census.gov/programs-surveys/acs/tech_docs/code_lists/2024_ACS_Code_Lists.xlsx',
      tibetan: tib,
      enclosing: enclosing.map((e) => ({ label: e.label, code: e.code })),
      block,
      present: Object.fromEntries(['Nepalese', 'Bhutanese', 'Sherpa', 'Tibetan', 'Himalayan'].map((k) => [k, find(k).length > 0])),
    },
    acsTablesMentionTibetan: asianLabels.some((l) => /tibet/i.test(l)),
    quotes,
  })

  // ---------- About page: dataset description and file list, from downloaded files ----------
  const placesMeta = JSON.parse(readRaw('places_county_2025_metadata.json')) as {
    name: string
    description: string
    attribution: string
    rowsUpdatedAt: number
  }
  const manifestEntries = JSON.parse(readRaw('manifest.json')) as {
    file: string
    url: string
    note: string
    bytes: number
    rows: number
    downloadedAt: string
  }[]
  writeOut('about.json', {
    places: {
      name: placesMeta.name,
      description: placesMeta.description,
      attribution: placesMeta.attribution,
      updated: new Date(placesMeta.rowsUpdatedAt * 1000).toISOString().slice(0, 10),
    },
    files: manifestEntries.map((e) => ({
      file: e.file,
      url: e.url,
      note: e.note,
      bytes: e.bytes,
      rows: e.rows,
      downloaded: e.downloadedAt.slice(0, 10),
    })),
  })

  writeOut('report.json', report)
  const c = report.counties as Record<string, unknown[] | number>
  console.log(`\nCounties: ${c.shapes} shapes, ${c.placesRows} PLACES rows`)
  console.log(`  PLACES not in shapes: ${JSON.stringify(c.placesNotInShapes)}`)
  console.log(`  shapes not in PLACES: ${JSON.stringify(c.shapesNotInPlaces)}`)
  for (const [k, v] of Object.entries(missing)) console.log(`  missing ${k}: ${v.length}${v.length <= 6 ? ' → ' + v.join('; ') : ''}`)
  for (const [k, v] of Object.entries(ntaMissing)) console.log(`  NTA missing ${k}: ${v.length}`)
  for (const [k, v] of Object.entries(uhfMissing)) console.log(`  UHF missing ${k}: ${v.join(', ')}`)
}

// Run only when executed directly (npm run build-data), not when the tests import this file.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
