/**
 * The data pipeline, run for real:
 *  - scripts/build-data.ts is re-run into a scratch folder, and every file it writes must be
 *    byte-for-byte the committed public/data (except the build date), so the committed outputs
 *    are reproducible from data/raw.
 *  - scripts/download.ts is replayed into a scratch folder with fetch() serving the committed raw
 *    bytes for each source URL; the manifest it writes must match the committed manifest
 *    (hashes, sizes, row and column counts), including the derived extract and PDF-text files.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const root = process.cwd()
const committedManifest: { file: string; path: string; url: string; sha256: string; bytes: number; rows: number; columns: string[] }[] =
  JSON.parse(readFileSync(join(root, 'data', 'raw', 'manifest.json'), 'utf8'))
const byFile = new Map(committedManifest.map((e) => [e.file, e]))

type BuildData = typeof import('../scripts/build-data')
type Download = typeof import('../scripts/download')

// Quiet the pipelines' progress logs.
const log = vi.spyOn(console, 'log').mockImplementation(() => {})
const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
afterAll(() => {
  log.mockRestore()
  write.mockRestore()
})

describe('build-data: committed outputs are reproducible from data/raw', () => {
  const out = mkdtempSync(join(tmpdir(), 'build-data-'))
  let bd: BuildData

  beforeAll(async () => {
    process.env.BUILD_DATA_OUT = out
    vi.resetModules()
    bd = await import('../scripts/build-data')
    await bd.main()
  })
  afterAll(() => {
    delete process.env.BUILD_DATA_OUT
  })

  const files = readdirSync(join(root, 'public', 'data')).filter((f) => f.endsWith('.json'))
  it('writes the same set of files', () => {
    expect(readdirSync(out).sort()).toEqual(files.sort())
  })
  for (const f of files) {
    it(`${f} matches the committed copy`, () => {
      const strip = (s: string) => s.replace(/"generated":"\d{4}-\d{2}-\d{2}"/, '"generated":"…"')
      const fresh = strip(readFileSync(join(out, f), 'utf8'))
      const committed = strip(readFileSync(join(root, 'public', 'data', f), 'utf8'))
      // Compare sizes first so a mismatch doesn't dump megabytes of JSON.
      expect(fresh.length).toBe(committed.length)
      expect(fresh === committed).toBe(true)
    })
  }

  it('num() parses only finite numbers', () => {
    expect(bd.num('12.5')).toBe(12.5)
    expect(bd.num(' 7 ')).toBe(7)
    expect(bd.num(-3)).toBe(-3)
    for (const bad of [null, undefined, '', '  ', 'NA', 'Infinity', NaN]) expect(bd.num(bad)).toBeNull()
  })

  it('chrYears() reads the wrapped table cell and refuses text without it', () => {
    const text = 'Some header\nLife Expectancy (147)     National Center for Health Statistics    2021-\n                                                                       2023\n'
    expect(bd.chrYears(text, 'Life Expectancy (147)')).toBe('2021–2023')
    expect(() => bd.chrYears(text, 'Premature Death (1)')).toThrow(/not found/)
    expect(() => bd.chrYears('Life Expectancy (147) 2021\n2023', 'Life Expectancy (147)')).toThrow(/not found/)
    // and the committed codebook really carries the years the app shows
    expect(bd.chrYears(readFileSync(join(root, 'data', 'raw', 'chr_supplement_codebook_20260325.txt'), 'utf8'), 'Life Expectancy (147)')).toBe(
      '2021–2023',
    )
  })

  it('readAcs() turns Summary File jam values into null and keys rows by GEO_ID', () => {
    const t = bd.readAcs('b19013')
    const us = t.get('0100000US')!
    expect(us.B19013_E001).toBeGreaterThan(50000)
    for (const rec of t.values()) for (const v of Object.values(rec)) expect(v === null || v >= 0).toBe(true)
  })

  it('uninsuredLines() finds every "No health insurance coverage" line of B27001 (one per sex × age group)', () => {
    const lines = bd.uninsuredLines()
    expect(lines.length).toBe(18)
    for (const l of lines) expect(l).toMatch(/^B27001_E\d{3}$/)
    expect(new Set(lines).size).toBe(lines.length)
  })

  it('acsDerived() computes shares from numerators and denominators and propagates missing parts', () => {
    const lines = ['B27001_E005', 'B27001_E008']
    const t = (rows: Record<string, Record<string, number | null>>) => new Map(Object.entries(rows))
    const derive = bd.acsDerived(
      t({ A: { B17001_E001: 200, B17001_E002: 25 }, B: { B17001_E001: 0, B17001_E002: 0 } }),
      t({ A: { B19013_E001: 61000 } }),
      t({ A: { B27001_E001: 400, B27001_E005: 10, B27001_E008: 30 }, B: { B27001_E001: 100, B27001_E005: null, B27001_E008: 5 } }),
      lines,
    )
    expect(derive('A')).toEqual({ poverty: 12.5, income: 61000, uninsured: 10, povNum: 25, povDen: 200, uninsNum: 40, uninsDen: 400 })
    const b = derive('B')
    expect(b.poverty).toBeNull() // zero denominator
    expect(b.income).toBeNull()
    expect(b.uninsured).toBeNull() // one part missing
    expect(derive('nowhere')).toMatchObject({ poverty: null, income: null, uninsured: null })
  })

  it('readXlsxSheet() reads shared strings and refuses a missing sheet', () => {
    const rows = bd.readXlsxSheet('acs2024_code_lists.xlsx', 'Hispanic Origin and Race')
    expect(rows.length).toBeGreaterThan(100)
    expect(rows.flat().some((c) => /Chinese/.test(c))).toBe(true)
    expect(() => bd.readXlsxSheet('acs2024_code_lists.xlsx', 'No such sheet')).toThrow(/No sheet/)
  })

  it('htmlText() strips markup and decodes entities', () => {
    const t = bd.htmlText('doc_federal_register_2024-06469.htm')
    expect(t).not.toMatch(/<[a-z]/i)
    expect(t).not.toMatch(/&amp;|&nbsp;/)
    expect(t).toMatch(/Office of Management and Budget/)
  })
})

describe('download: replaying every kind of source reproduces the committed manifest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'download-'))
  let dl: Download
  const hasPdftotext = (() => {
    try {
      execFileSync('pdftotext', ['-v'], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  })()

  beforeAll(async () => {
    process.env.DOWNLOAD_ROOT = dir
    vi.resetModules()
    dl = await import('../scripts/download')
    // fetch() serves the committed bytes of whichever source owns the URL
    const urlToPath = new Map(dl.SOURCES.filter((s) => byFile.has(s.file)).map((s) => [s.url, join(root, byFile.get(s.file)!.path)]))
    vi.stubGlobal('fetch', async (url: string) => {
      const p = urlToPath.get(url)
      if (!p || !existsSync(p)) return new Response('not found', { status: 404, statusText: 'Not Found' })
      return new Response(readFileSync(p))
    })
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    delete process.env.DOWNLOAD_ROOT
    process.exitCode = 0
  })

  // One source of every kind (the large ACS files aren't in git, so b19013 stands in for acs-sf).
  const picks = [
    'places_data_dictionary.csv', // csv
    'places_county_2025_metadata.json', // socrata-meta
    'doc_federal_register_2024-06469.htm', // html
    'acs2024_code_lists.xlsx', // xlsx
    'cb_2024_us_state_5m.zip', // zip
    'acs2024_5yr_table_shells.txt', // psv
    'acsdt5y2024-b19013.dat', // acs-sf (+ _extract.dat)
    'acs2024_b02015_variables.json', // census-groups
    'nyc_ehdp_uhf42.geojson', // geojson
    'nyc_ehdp_indicator_2322.json', // ehdp-columns
    'nyc_ehdp_timeperiods.json', // json-array
    ...(hasPdftotext ? ['chr_supplement_codebook_20260325.pdf'] : []), // pdf (+ .txt)
  ]

  it('covers every kind of source', async () => {
    const kinds = new Set(dl.SOURCES.map((s) => s.kind))
    const picked = new Set(dl.SOURCES.filter((s) => picks.includes(s.file)).map((s) => s.kind))
    if (hasPdftotext) expect([...picked].sort()).toEqual([...kinds].sort())
    else expect(kinds.size - picked.size).toBe(1)
  })

  it('downloads, summarizes and hashes each file exactly as the committed manifest records', async () => {
    const failures = await dl.main(picks, 0)
    expect(failures).toEqual([])
    const fresh: typeof committedManifest = JSON.parse(readFileSync(join(dir, 'data', 'raw', 'manifest.json'), 'utf8'))
    const derived = picks.flatMap((f) => (f.endsWith('.dat') ? [f.replace('.dat', '_extract.dat')] : f.endsWith('.pdf') ? [f.replace('.pdf', '.txt')] : []))
    expect(fresh.map((e) => e.file).sort()).toEqual([...picks, ...derived].sort())
    for (const e of fresh) {
      const c = byFile.get(e.file)!
      expect({ file: e.file, path: e.path, url: e.url, sha256: e.sha256, bytes: e.bytes, rows: e.rows, columns: e.columns }).toEqual({
        file: c.file,
        path: c.path,
        url: c.url,
        sha256: c.sha256,
        bytes: c.bytes,
        rows: c.rows,
        columns: c.columns,
      })
    }
    // zips are unpacked next to themselves
    expect(readdirSync(join(dir, 'data', 'raw', 'cb_2024_us_state_5m')).some((f) => f.endsWith('.shp'))).toBe(true)
  })

  it('a second run updates the existing manifest instead of replacing it', async () => {
    expect(await dl.main(['places_data_dictionary'], 0)).toEqual([])
    const fresh: typeof committedManifest = JSON.parse(readFileSync(join(dir, 'data', 'raw', 'manifest.json'), 'utf8'))
    expect(fresh.length).toBeGreaterThan(picks.length) // earlier entries kept
  })

  it('reports a failed download, retries once, and sets a failing exit code', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      return new Response('gone', { status: 404, statusText: 'Not Found' })
    })
    const failures = await dl.main(['doc_hhs_omh'], 0)
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ file: 'doc_hhs_omh_asian_american_health.html', error: 'HTTP 404 Not Found' })
    expect(calls).toHaveLength(2)
    expect(process.exitCode).toBe(1)
  })

  it('fetchWithRetry() succeeds on the second attempt', async () => {
    let n = 0
    vi.stubGlobal('fetch', async () => (++n === 1 ? Promise.reject(new Error('reset')) : new Response('ok')))
    expect((await dl.fetchWithRetry('https://example.invalid/x', 0)).toString()).toBe('ok')
    expect(n).toBe(2)
  })

  it('fmtBytes() picks a readable unit', () => {
    expect(dl.fmtBytes(512)).toBe('512 B')
    expect(dl.fmtBytes(2048)).toBe('2 KB')
    expect(dl.fmtBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('blocked sources are skipped by default and kept in SOURCES with a reason', () => {
    const blocked = dl.SOURCES.filter((s) => s.blocked)
    expect(blocked.length).toBeGreaterThan(0)
    for (const s of blocked) expect(byFile.has(s.file)).toBe(false)
  })

  it('ACS_KEEP keeps the US, states, counties and NYC tracts only', () => {
    expect(dl.ACS_KEEP.test('0100000US|1')).toBe(true)
    expect(dl.ACS_KEEP.test('0400000US36|1')).toBe(true)
    expect(dl.ACS_KEEP.test('0500000US36081|1')).toBe(true)
    expect(dl.ACS_KEEP.test('1400000US36081000100|1')).toBe(true)
    expect(dl.ACS_KEEP.test('1400000US06037000100|1')).toBe(false)
    expect(dl.ACS_KEEP.test('1600000US3651000|1')).toBe(false)
  })
})
