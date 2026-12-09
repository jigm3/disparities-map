/**
 * Task 0: download every raw dataset this project uses into data/raw/.
 *
 * Run with:  npm run download
 *
 * - Files <= 25 MB are written to data/raw/ (committed).
 * - Files  > 25 MB are written to data/raw/large/ (gitignored).
 * - Each download is attempted at most twice (overnight rule 2). Failures are
 *   reported and the script carries on with the next file.
 * - data/raw/manifest.json records URL, size, sha256, row count, columns and
 *   the download time for every file, so later steps can cite exact sources.
 *
 * Node's built-in fetch only honours HTTPS_PROXY when NODE_USE_ENV_PROXY=1,
 * which the npm script sets.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { csvParse } from 'd3-dsv'
import { unzipSync } from 'fflate'

// DOWNLOAD_ROOT lets the tests replay downloads into a scratch folder (paths in the manifest stay relative).
const ROOT = process.env.DOWNLOAD_ROOT ?? process.cwd()
const RAW = join(ROOT, 'data', 'raw')
const LARGE = join(RAW, 'large')
const LARGE_BYTES = 25 * 1024 * 1024

const NYC_COUNTIES = ['005', '047', '061', '081', '085'] // Bronx, Kings, New York, Queens, Richmond
const ACS = 'https://api.census.gov/data/2024/acs/acs5' // ACS 5-year 2020–2024 (metadata endpoints need no key)
const ACS_SF = 'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF'
const EHDP = 'https://raw.githubusercontent.com/nychealth/EHDP-data/production'

type Kind = 'pdf' | 'html' | 'xlsx' | 'socrata-meta' | 'zip' | 'csv' | 'psv' | 'acs-sf' | 'geojson' | 'ehdp-columns' | 'json-array' | 'census-groups'

interface Source {
  file: string
  url: string
  kind: Kind
  note: string
  /** Known to be refused by the server (see BLOCKERS.md): only fetched when named on the command line. */
  blocked?: boolean
}

const enc = encodeURIComponent

// GEO_IDs kept in the committed ACS extracts
export const ACS_KEEP = new RegExp(
  `^(0100000US\\||0400000US\\d{2}\\||0500000US\\d{5}\\||1400000US36(${NYC_COUNTIES.join('|')})\\d{6}\\|)`,
)

export const SOURCES: Source[] = [
  // ---------- CDC PLACES, 2025 release ----------
  {
    file: 'places_county_2025.csv',
    url: `https://data.cdc.gov/resource/i46a-9kgh.csv?$limit=10000&$order=countyfips`,
    kind: 'csv',
    note: 'CDC PLACES: County Data (GIS Friendly Format), 2025 release (dataset i46a-9kgh)',
  },
  {
    file: 'places_tract_2025_nyc.csv',
    url:
      `https://data.cdc.gov/resource/yjkw-uj5s.csv?$limit=10000&$order=tractfips&$where=` +
      enc(`stateabbr='NY' AND countyfips in(${NYC_COUNTIES.map((c) => `'36${c}'`).join(',')})`),
    kind: 'csv',
    note: 'CDC PLACES: Census Tract Data (GIS Friendly Format), 2025 release (dataset yjkw-uj5s), NYC five counties only',
  },

  {
    file: 'places_county_2025_metadata.json',
    url: 'https://data.cdc.gov/api/views/i46a-9kgh.json',
    kind: 'socrata-meta',
    note: 'CDC PLACES 2025 county dataset metadata: column descriptions, including the BRFSS data year of each measure',
  },
  {
    file: 'places_data_dictionary.csv',
    url: 'https://data.cdc.gov/resource/m35w-spkz.csv?$limit=1000',
    kind: 'csv',
    note: 'CDC PLACES and 500 Cities: Data Dictionary (dataset m35w-spkz): measure IDs, full and short names, categories',
  },

  // ---------- US Census Bureau, ACS 5-year 2020–2024 ----------
  // api.census.gov now redirects every data query without a key to missing_key.html
  // (see BLOCKERS.md), so we use the Census Bureau's keyless table-based Summary File.
  ...(
    [
      ['b02015', 'B02015 Asian alone by selected groups'],
      ['b02018', 'B02018 Asian alone or in any combination by selected groups'],
      ['b17001', 'B17001 poverty status in the past 12 months (poverty rate = 002/001)'],
      ['b19013', 'B19013 median household income (2024 dollars)'],
      ['b27001', 'B27001 health insurance coverage status (uninsured = sum of "No health insurance coverage" lines / 001)'],
    ] as const
  ).map(
    ([t, name]): Source => ({
      file: `acsdt5y2024-${t}.dat`,
      url: `${ACS_SF}/data/5YRData/acsdt5y2024-${t}.dat`,
      kind: 'acs-sf',
      note: `ACS 5-year 2020–2024 table-based Summary File, ${name}; all geographies`,
    }),
  ),
  {
    file: 'acs2024_code_lists.xlsx',
    url: 'https://www2.census.gov/programs-surveys/acs/tech_docs/code_lists/2024_ACS_Code_Lists.xlsx',
    kind: 'xlsx',
    note: 'US Census Bureau, 2024 ACS Code Lists (includes the race code list used to code write-in responses)',
  },
  {
    file: 'acs2024_5yr_table_shells.txt',
    url: `${ACS_SF}/documentation/ACS20245YR_Table_Shells.txt`,
    kind: 'psv',
    note: 'ACS 5-year 2020–2024 table shells: labels for every Summary File column',
  },
  {
    file: 'acs2024_b02015_variables.json',
    url: `${ACS}/groups/B02015.json`,
    kind: 'census-groups',
    note: 'ACS 5-year 2020–2024 variable labels for table B02015',
  },
  {
    file: 'acs2024_b02018_variables.json',
    url: `${ACS}/groups/B02018.json`,
    kind: 'census-groups',
    note: 'ACS 5-year 2020–2024 variable labels for table B02018',
  },

  // ---------- NYC Health Department: Environment & Health Data Portal (EHDP) ----------
  ...(
    [
      [2169, 'Diabetes (adults)'],
      [2063, 'Obesity (adults)'],
      [2019, 'Cigarette smoking (adults)'],
      [2132, 'Health insurance (adults)'],
      [2232, 'Self-reported health'],
      [2322, 'Premature mortality'],
      [103, 'Neighborhood poverty'],
    ] as const
  ).map(
    ([id, name]): Source => ({
      file: `nyc_ehdp_indicator_${id}.json`,
      url: `${EHDP}/indicators/data/${id}.json`,
      kind: 'ehdp-columns',
      note: `NYC DOHMH Environment & Health Data Portal indicator ${id}: ${name}`,
    }),
  ),
  {
    file: 'nyc_ehdp_metadata.json',
    url: `${EHDP}/indicators/metadata/metadata.json`,
    kind: 'json-array',
    note: 'NYC DOHMH EHDP indicator and measure metadata (names, definitions, sources)',
  },
  {
    file: 'nyc_ehdp_timeperiods.json',
    url: `${EHDP}/indicators/metadata/TimePeriods.json`,
    kind: 'json-array',
    note: 'NYC DOHMH EHDP time period lookup (TimePeriodID to label)',
  },
  {
    file: 'nyc_ehdp_uhf42.geojson',
    url: `${EHDP}/geography/UHF42.geojson`,
    kind: 'geojson',
    note: 'NYC DOHMH United Hospital Fund (UHF42) neighborhood boundaries',
  },
  {
    file: 'nyc_ehdp_geolookup.csv',
    url: `${EHDP}/geography/GeoLookup.csv`,
    kind: 'csv',
    note: 'NYC DOHMH EHDP geography lookup (GeoType, GeoID, names, borough)',
  },

  // ---------- NYC Open Data (Department of City Planning) ----------
  {
    file: 'nyc_nta2020.geojson',
    url: `https://data.cityofnewyork.us/resource/9nt8-h7nd.geojson?$limit=1000`,
    kind: 'geojson',
    note: 'NYC DCP 2020 Neighborhood Tabulation Areas (NTAs), dataset 9nt8-h7nd',
  },
  {
    file: 'nyc_tract2020_to_nta2020.csv',
    url: `https://data.cityofnewyork.us/resource/hm78-6dwm.csv?$limit=10000`,
    kind: 'csv',
    note: 'NYC DCP 2020 Census Tracts to 2020 NTAs and CDTAs Equivalency, dataset hm78-6dwm',
  },

  // ---------- US Census Bureau cartographic boundary files, 2024 (1:5,000,000) ----------
  // us-atlas (2017) predates Connecticut's planning regions and Alaska's 2019 Chugach /
  // Copper River split, which PLACES 2025 and ACS 2024 use. See DECISIONS.md.
  ...(['county', 'state'] as const).map(
    (level): Source => ({
      file: `cb_2024_us_${level}_5m.zip`,
      url: `https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_${level}_5m.zip`,
      kind: 'zip',
      note: `US Census Bureau 2024 cartographic boundary file, ${level === 'county' ? 'counties' : 'states'} (1:5,000,000)`,
    }),
  ),

  // Census tracts for New York State (2020 tract geography, as in PLACES 2025): Queens tract view
  {
    file: 'cb_2024_36_tract_500k.zip',
    url: 'https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_36_tract_500k.zip',
    kind: 'zip',
    note: 'US Census Bureau 2024 cartographic boundary file, New York State census tracts (1:500,000)',
  },

  // ---------- Source documents quoted on the story page ----------
  {
    file: 'doc_hhs_omh_asian_american_health.html',
    url: 'https://minorityhealth.hhs.gov/asian-american-health',
    kind: 'html',
    note: 'HHS Office of Minority Health, "Asian American Health" web page (quoted on the story page)',
  },
  {
    file: 'doc_federal_register_2024-06469.htm',
    url: 'https://www.govinfo.gov/content/pkg/FR-2024-03-29/html/2024-06469.htm',
    kind: 'html',
    note: 'OMB, "Revisions to OMB\'s Statistical Policy Directive No. 15", Federal Register Vol. 89 No. 62, March 29, 2024, FR Doc. 2024-06469 (GovInfo HTML)',
  },

  // ---------- Methodology pages quoted on the About page ----------
  {
    file: 'doc_cdc_places_methodology.html',
    blocked: true,
    url: 'https://www.cdc.gov/places/methodology/index.html',
    kind: 'html',
    note: 'CDC PLACES "Methodology" web page (quoted on the About page)',
  },
  {
    file: 'doc_cdc_places_measure_definitions.html',
    blocked: true,
    url: 'https://www.cdc.gov/places/measure-definitions/index.html',
    kind: 'html',
    note: 'CDC PLACES "Measure Definitions" web page (linked from the dataset metadata as References)',
  },
  {
    file: 'doc_cdc_places_faq.html',
    blocked: true,
    url: 'https://www.cdc.gov/places/faqs/index.html',
    kind: 'html',
    note: 'CDC PLACES "Frequently Asked Questions" web page (quoted on the About page)',
  },

  // ---------- County Health Rankings & Roadmaps ----------
  {
    file: 'chr_analytic_data2025.csv',
    url: 'https://www.countyhealthrankings.org/sites/default/files/media/document/analytic_data2025.csv',
    kind: 'csv',
    note: 'County Health Rankings & Roadmaps 2025 analytic data (CSV); includes Life Expectancy',
  },
  {
    file: 'chr_analytic_supplement_20260325.csv',
    url: 'https://www.countyhealthrankings.org/sites/default/files/media/document/analytic_supplement_20260325%5B1%5D.csv',
    kind: 'csv',
    note: 'County Health Rankings & Roadmaps, Supplemental Data Release (March 25, 2026): updated measures released after the 2025 Annual Data Release, including Life Expectancy (v147)',
  },
  {
    file: 'chr_supplement_codebook_20260325.pdf',
    url: 'https://www.countyhealthrankings.org/sites/default/files/media/document/Analytic_Dataset_Codebook_Supplemental_Release_20260325%5B1%5D.pdf',
    kind: 'pdf',
    note: 'CHR&R "Analytic Dataset Codebook: Supplemental Data Release (March 25, 2026)": lists each measure\'s data source and years. Its text is extracted with pdftotext -layout to the .txt file of the same name',
  },
]

export interface ManifestEntry {
  file: string
  path: string
  url: string
  note: string
  bytes: number
  sha256: string
  rows: number
  columns: string[]
  downloadedAt: string
}

export function summarize(kind: Kind, text: string): { rows: number; columns: string[] } {
  switch (kind) {
    case 'pdf': {
      // "rows" = number of pages
      return { rows: (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length, columns: ['pdf'] }
    }
    case 'csv': {
      const rows = csvParse(text)
      return { rows: rows.length, columns: rows.columns }
    }
    case 'socrata-meta': {
      const cols = JSON.parse(text).columns as { fieldName: string }[]
      return { rows: cols.length, columns: ['fieldName', 'name', 'description'] }
    }
    case 'html': {
      // a source document saved for citation; "rows" = number of characters of visible text
      const textOnly = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      return { rows: textOnly.length, columns: [(text.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '').trim()] }
    }
    case 'xlsx': {
      // count worksheets; rows are inspected in scripts/build-data.ts
      const files = unzipSync(new Uint8Array(Buffer.from(text, 'latin1')))
      const wb = new TextDecoder().decode(files['xl/workbook.xml'])
      const sheets = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => m[1])
      return { rows: sheets.length, columns: sheets }
    }
    case 'zip': {
      const names = Object.keys(unzipSync(new Uint8Array(Buffer.from(text, 'latin1'))))
      return { rows: names.length, columns: names }
    }
    case 'psv':
    case 'acs-sf': {
      // pipe-delimited, header on line 1
      const lines = text.split('\n').filter((l) => l.trim() !== '')
      return { rows: lines.length - 1, columns: lines[0].split('|') }
    }
    case 'census-groups': {
      const v = JSON.parse(text).variables as Record<string, unknown>
      return { rows: Object.keys(v).length, columns: ['variable', 'label', 'concept'] }
    }
    case 'geojson': {
      const g = JSON.parse(text)
      return { rows: g.features.length, columns: Object.keys(g.features[0]?.properties ?? {}) }
    }
    case 'ehdp-columns': {
      // EHDP stores parallel arrays: { MeasureID: [...], GeoID: [...], ... }
      const o = JSON.parse(text) as Record<string, unknown[]>
      const cols = Object.keys(o)
      return { rows: o[cols[0]].length, columns: cols }
    }
    case 'json-array': {
      const a = JSON.parse(text) as Record<string, unknown>[]
      return { rows: a.length, columns: Object.keys(a[0] ?? {}) }
    }
  }
}

export async function fetchWithRetry(url: string, retryDelayMs = 3000): Promise<Buffer> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(180_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
      return Buffer.from(await res.arrayBuffer())
    } catch (err) {
      lastErr = err
      if (attempt < 2) await new Promise((r) => setTimeout(r, retryDelayMs))
    }
  }
  throw lastErr
}

export function fmtBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${n} B`
}

/** Download `only` (file-name fragments; all non-blocked sources if empty). Returns the failures. */
export async function main(only: string[] = process.argv.slice(2), retryDelayMs = 3000) {
  mkdirSync(LARGE, { recursive: true })
  const manifestPath = join(RAW, 'manifest.json')
  const previous: ManifestEntry[] = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : []
  const manifest = new Map(previous.map((e) => [e.file, e]))
  const failures: { file: string; url: string; error: string }[] = []

  // Optional: `npm run download -- b02015 places` re-fetches only files whose name contains one of the words.
  const selected = only.length ? SOURCES.filter((s) => only.some((w) => s.file.includes(w))) : SOURCES.filter((s) => !s.blocked)

  for (const src of selected) {
    process.stdout.write(`↓ ${src.file} … `)
    try {
      const buf = await fetchWithRetry(src.url, retryDelayMs)
      const text = buf.toString(src.kind === 'zip' || src.kind === 'xlsx' || src.kind === 'pdf' ? 'latin1' : 'utf8')
      const { rows, columns } = summarize(src.kind, text)
      const isLarge = buf.length > LARGE_BYTES
      const rel = isLarge ? join('data', 'raw', 'large', src.file) : join('data', 'raw', src.file)
      writeFileSync(join(ROOT, rel), buf)
      manifest.set(src.file, {
        file: src.file,
        path: rel,
        url: src.url,
        note: src.note,
        bytes: buf.length,
        sha256: createHash('sha256').update(buf).digest('hex'),
        rows,
        columns,
        downloadedAt: new Date().toISOString(),
      })
      console.log(`${fmtBytes(buf.length)}, ${rows} rows${isLarge ? ' (large, gitignored)' : ''}`)

      if (src.kind === 'zip') {
        // Unpack next to the zip (e.g. data/raw/cb_2024_us_county_5m/*.shp)
        const dir = join(ROOT, rel.replace(/\.zip$/, ''))
        mkdirSync(dir, { recursive: true })
        for (const [name, bytes] of Object.entries(unzipSync(new Uint8Array(buf)))) {
          writeFileSync(join(dir, name), bytes)
        }
      }

      if (src.kind === 'pdf') {
        // Plain-text copy for the pipeline (poppler's pdftotext; no PDF library is needed at build time).
        const txtRel = rel.replace(/\.pdf$/, '.txt')
        execFileSync('pdftotext', ['-layout', join(ROOT, rel), join(ROOT, txtRel)])
        const txt = readFileSync(join(ROOT, txtRel))
        const txtFile = src.file.replace(/\.pdf$/, '.txt')
        manifest.set(txtFile, {
          file: txtFile,
          path: txtRel,
          url: src.url,
          note: `Text of ${src.file}, extracted with pdftotext -layout`,
          bytes: txt.length,
          sha256: createHash('sha256').update(txt).digest('hex'),
          rows: txt.toString('utf8').split('\n').length,
          columns: ['text'],
          downloadedAt: new Date().toISOString(),
        })
        console.log(`  → ${txtFile}: ${fmtBytes(txt.length)}`)
      }

      if (src.kind === 'acs-sf') {
        // Committed extract: only the geographies this project uses, so the
        // pipeline runs on a fresh clone without the large files.
        const lines = text.split('\n')
        const keep = [lines[0], ...lines.slice(1).filter((l) => ACS_KEEP.test(l))]
        const extract = Buffer.from(keep.join('\n') + '\n', 'utf8')
        const exFile = src.file.replace('.dat', '_extract.dat')
        const exRel = join('data', 'raw', exFile)
        writeFileSync(join(ROOT, exRel), extract)
        manifest.set(exFile, {
          file: exFile,
          path: exRel,
          url: src.url,
          note: `${src.note}. Extract of ${src.file}: rows whose GEO_ID is the US (0100000US), a state (0400000US..), a county (0500000US.....) or an NYC census tract (1400000US36005/047/061/081/085...)`,
          bytes: extract.length,
          sha256: createHash('sha256').update(extract).digest('hex'),
          rows: keep.length - 1,
          columns: lines[0].split('|'),
          downloadedAt: new Date().toISOString(),
        })
        console.log(`  → ${exFile}: ${fmtBytes(extract.length)}, ${keep.length - 1} rows`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      failures.push({ file: src.file, url: src.url, error: msg })
      console.log(`FAILED: ${msg}`)
    }
  }

  const entries = [...manifest.values()].sort((a, b) => a.file.localeCompare(b.file))
  writeFileSync(manifestPath, JSON.stringify(entries, null, 2) + '\n')

  console.log('\n| File | Size | Rows | First columns |')
  console.log('|---|---:|---:|---|')
  for (const e of entries) {
    console.log(`| ${e.file} | ${fmtBytes(e.bytes)} | ${e.rows.toLocaleString('en-US')} | ${e.columns.slice(0, 5).join(', ')} |`)
  }
  if (failures.length) {
    console.log('\nFailures:')
    for (const f of failures) console.log(`- ${f.file}: ${f.error} (${f.url})`)
    process.exitCode = 1
  }
  return failures
}

// Run only when executed directly (npm run download), not when the tests import this file.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
