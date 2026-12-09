/**
 * Task 1 checks on the pipeline output in public/data/, verified against the raw files.
 * Run `npm run build-data` first (the outputs are committed, so CI can run this directly).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { csvParse } from 'd3-dsv'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const pub = (f: string) => JSON.parse(readFileSync(join(root, 'public', 'data', f), 'utf8'))
const raw = (f: string) => readFileSync(join(root, 'data', 'raw', f), 'utf8')

const counties = pub('counties.json')
const topo = pub('us-counties.topo.json')
const report = pub('report.json')
const nta = pub('nyc-nta.json')
const uhf = pub('nyc-uhf.json')

describe('county coverage', () => {
  const shapeIds: string[] = topo.objects.counties.geometries.map((g: { id: string }) => g.id)
  const rowIds: string[] = counties.counties.map((c: { id: string }) => c.id)

  it('has exactly one data row per county shape', () => {
    expect(new Set(shapeIds).size).toBe(shapeIds.length)
    expect([...rowIds].sort()).toEqual([...shapeIds].sort())
  })

  it('reports every county where shapes and PLACES rows disagree, by name', () => {
    const placesIds = new Set(csvParse(raw('places_county_2025.csv')).map((r) => r.countyfips))
    const shapesNotInPlaces = shapeIds.filter((id) => !placesIds.has(id))
    const placesNotInShapes = [...placesIds].filter((id) => !shapeIds.includes(id!))
    // Report by name in the test output
    const name = (id: string) => {
      const c = counties.counties.find((x: { id: string }) => x.id === id)
      return c ? `${id} ${c.name}, ${c.state}` : id
    }
    console.log('Shapes without a PLACES row:', shapesNotInPlaces.map(name))
    console.log('PLACES rows without a shape:', placesNotInShapes)
    expect(report.counties.shapesNotInPlaces).toEqual(shapesNotInPlaces.map(name))
    expect(placesNotInShapes).toEqual([])
    // The only known gap: Loving County, TX is not in PLACES 2025.
    expect(shapesNotInPlaces).toEqual(['48301'])
  })

  it('has 3,144 counties: 50 states and DC, no territories', () => {
    expect(shapeIds.length).toBe(3144)
    expect(shapeIds.every((id) => Number(id.slice(0, 2)) <= 56)).toBe(true)
    expect(topo.objects.states.geometries.length).toBe(51)
  })
})

/** Walk any JSON value; collect every number that is not finite. */
function badNumbers(v: unknown, path = '$', out: string[] = []): string[] {
  if (typeof v === 'number' && !Number.isFinite(v)) out.push(path)
  else if (Array.isArray(v)) v.forEach((x, i) => badNumbers(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) badNumbers(x, `${path}.${k}`, out)
  return out
}

describe('missing values are explicit', () => {
  it.each(['counties.json', 'nyc-nta.json', 'nyc-uhf.json', 'asian-groups.json'])('%s has no NaN or Infinity', (f) => {
    const text = readFileSync(join(root, 'public', 'data', f), 'utf8')
    expect(text).not.toMatch(/NaN|Infinity/)
    expect(badNumbers(JSON.parse(text))).toEqual([])
  })

  it('every value is a number or null, with one value per measure', () => {
    for (const ds of [counties.counties, nta.rows, uhf.rows]) {
      for (const r of ds) {
        for (const v of r.values) expect(v === null || typeof v === 'number').toBe(true)
      }
    }
    for (const r of counties.counties) expect(r.values.length).toBe(counties.measures.length)
    for (const r of nta.rows) expect(r.values.length).toBe(nta.measures.length)
    for (const r of uhf.rows) expect(r.values.length).toBe(uhf.measures.length)
  })

  it('every null county value appears in report.json', () => {
    counties.measures.forEach((m: { id: string }, i: number) => {
      const nulls = counties.counties
        .filter((c: { values: (number | null)[] }) => c.values[i] === null)
        .map((c: { id: string; name: string; state: string }) => `${c.id} ${c.name}, ${c.state}`)
      expect(report.countyMissingValues[m.id] ?? []).toEqual(nulls)
    })
  })

  it('every null NTA value is in the report, and only non-residential NTAs lack PLACES values', () => {
    nta.measures.forEach((m: { id: string }, i: number) => {
      const nulls = nta.rows.filter((r: { values: (number | null)[] }) => r.values[i] === null)
      expect((report.ntaMissingValues[m.id] ?? []).length).toBe(nulls.length)
      if (i < 8) expect(nulls.every((r: { residential: boolean }) => !r.residential)).toBe(true)
    })
  })
})

describe('value ranges', () => {
  const check = (measures: { unit: string; id: string }[], rows: { values: (number | null)[] }[], extra: (number | null)[][]) => {
    measures.forEach((m, i) => {
      const vals = [...rows.map((r) => r.values[i]), ...extra.map((e) => e[i])].filter((v): v is number => v !== null)
      if (m.unit === 'percent') {
        expect(Math.min(...vals), m.id).toBeGreaterThanOrEqual(0)
        expect(Math.max(...vals), m.id).toBeLessThanOrEqual(100)
      }
      if (m.unit === 'years') {
        expect(Math.min(...vals)).toBeGreaterThan(40)
        expect(Math.max(...vals)).toBeLessThan(110)
      }
      if (m.unit === 'dollars') expect(Math.min(...vals)).toBeGreaterThan(0)
    })
  }
  it('county percentages are 0–100', () => check(counties.measures, counties.counties, [counties.us]))
  it('NTA percentages are 0–100', () => check(nta.measures, nta.rows, [nta.city, nta.us]))
  it('UHF42 percentages are 0–100', () => check(uhf.measures, uhf.rows, [uhf.city]))
})

describe('spot check: 6 counties match the raw files exactly', () => {
  const SPOT = ['06037', '36081', '28049', '02020', '09110', '21111'] // Los Angeles CA, Queens NY, Hinds MS, Anchorage AK, Capitol CT, Jefferson KY
  const places = new Map(csvParse(raw('places_county_2025.csv')).map((r) => [r.countyfips, r]))
  // Life expectancy: County Health Rankings' March 2026 supplemental release (no code row in this file)
  const chr = new Map(csvParse(raw('chr_analytic_supplement_20260325.csv')).map((r) => [r.fipscode, r]))
  const acsRow = (table: string, geo: string) => {
    const lines = raw(`acsdt5y2024-${table}_extract.dat`).split('\n')
    const head = lines[0].split('|')
    const cells = lines.find((l) => l.startsWith(geo + '|'))!.split('|')
    return Object.fromEntries(head.map((h, i) => [h, Number(cells[i])]))
  }
  const idx = (id: string) => counties.measures.findIndex((m: { id: string }) => m.id === id)

  it.each(SPOT)('county %s', (fips) => {
    const row = counties.counties.find((c: { id: string }) => c.id === fips)
    const p = places.get(fips)!
    expect(row.name).toBe(p.countyname)
    for (const m of ['diabetes', 'obesity', 'depression', 'bphigh', 'csmoking', 'access2', 'checkup', 'mhlth']) {
      const v = p[`${m}_crudeprev`]
      expect(row.values[idx(m)], m).toBe(v === '' ? null : Number(v))
    }
    const geo = `0500000US${fips}`
    const pov = acsRow('b17001', geo)
    expect(row.values[idx('poverty')]).toBe(Math.round((1000 * pov.B17001_E002) / pov.B17001_E001) / 10)
    expect(row.values[idx('income')]).toBe(acsRow('b19013', geo).B19013_E001)
    const ins = acsRow('b27001', geo)
    const noIns = [5, 8, 11, 14, 17, 20, 23, 26, 29, 33, 36, 39, 42, 45, 48, 51, 54, 57]
      .map((n) => ins[`B27001_E${String(n).padStart(3, '0')}`])
      .reduce((a, b) => a + b, 0)
    expect(row.values[idx('uninsured')]).toBe(Math.round((1000 * noIns) / ins.B27001_E001) / 10)
    const le = chr.get(fips)?.v147_rawvalue ?? ''
    // Blank in the raw CHR file (e.g. Connecticut planning regions) must stay null
    expect(row.values[idx('lifeexp')]).toBe(le === '' ? null : Math.round(10 * Number(le)) / 10)
  })
})

describe('story facts come from saved documents', () => {
  const story = pub('story.json')
  it('every quote appears verbatim in its saved source page', () => {
    const squash = (s: string) =>
      s
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;|&#160;/g, ' ')
        .replace(/[’‘]/g, "'")
        .replace(/\s+/g, ' ')
    for (const q of story.quotes) {
      const page = squash(raw(q.file))
      expect(page, q.id).toContain(squash(q.text))
    }
  })
  it('Tibetan code and its enclosing range are read from the code list', () => {
    expect(story.codeList.tibetan.label).toBe('Tibetan')
    expect(story.codeList.block.map((r: { label: string }) => r.label)).toContain('Tibetan')
    const [lo, hi] = story.codeList.enclosing[0].code.split('-').map(Number)
    const code = Number(story.codeList.tibetan.code)
    expect(code).toBeGreaterThanOrEqual(lo)
    expect(code).toBeLessThanOrEqual(hi)
  })
  it('ACS Asian group tables have no Tibetan line', () => {
    const asian = pub('asian-groups.json')
    const labels = [...asian.tables.B02015.lines, ...asian.tables.B02018.lines].map((l: { label: string }) => l.label)
    expect(labels.some((l: string) => /tibet/i.test(l))).toBe(false)
    expect(story.acsTablesMentionTibetan).toBe(false)
  })
})

describe('state values (state-level toggle)', () => {
  const places = csvParse(raw('places_county_2025.csv'))
  const chr = new Map(csvParse(raw('chr_analytic_supplement_20260325.csv')).map((r) => [r.fipscode, r]))
  const b19013 = raw('acsdt5y2024-b19013_extract.dat').split('\n')
  const idx = (id: string) => counties.measures.findIndex((m: { id: string }) => m.id === id)
  const state = (st: string) => counties.states.find((s: { id: string }) => s.id === st)

  it('has 51 states plus DC, each named', () => {
    expect(counties.states).toHaveLength(51)
    expect(new Set(counties.states.map((s: { abbr: string }) => s.abbr)).size).toBe(51)
  })
  it('PLACES state value = adult-weighted mean of its counties (New York, diabetes)', () => {
    let s = 0
    let w = 0
    for (const r of places.filter((r) => r.countyfips.startsWith('36'))) {
      s += Number(r.diabetes_crudeprev) * Number(r.totalpop18plus)
      w += Number(r.totalpop18plus)
    }
    expect(state('36').values[idx('diabetes')]).toBeCloseTo(s / w, 1)
  })
  it('Kentucky and Pennsylvania PLACES values are null, not zero', () => {
    for (const st of ['21', '42']) expect(state(st).values[idx('diabetes')]).toBeNull()
  })
  it('ACS and CHR state values are the publishers’ own state rows', () => {
    const head = b19013[0].split('|')
    const cells = b19013.find((l) => l.startsWith('0400000US36|'))!.split('|')
    expect(state('36').values[idx('income')]).toBe(Number(cells[head.indexOf('B19013_E001')]))
    expect(state('36').values[idx('lifeexp')]).toBeCloseTo(Number(chr.get('36000')!.v147_rawvalue), 1)
  })
})

describe('Queens census tracts (tract view)', () => {
  const tr = pub('nyc-tract.json')
  const placesTracts = new Map(csvParse(raw('places_tract_2025_nyc.csv')).map((r) => [r.tractfips, r]))
  const ids = ['diabetes', 'obesity', 'depression', 'bphigh', 'csmoking', 'access2', 'checkup', 'mhlth']

  it('every row is a Queens tract and every PLACES value equals the raw tract file', () => {
    expect(tr.rows.length).toBeGreaterThan(600)
    let checked = 0
    for (const row of tr.rows) {
      expect(row.id.startsWith('36081')).toBe(true)
      const p = placesTracts.get(row.id)
      ids.forEach((m, i) => {
        const v = p?.[`${m}_crudeprev`]
        if (!p || v === '' || v === undefined || Number(p.totalpop18plus) === 0) return
        expect(row.values[i]).toBeCloseTo(Number(v), 1)
        checked++
      })
    }
    expect(checked).toBeGreaterThan(4000)
  })
  it('tracts without a CDC estimate are null, never zero-filled', () => {
    for (const row of tr.rows) {
      if (!placesTracts.has(row.id)) ids.forEach((_, i) => expect(row.values[i]).toBeNull())
    }
  })
})

describe('early data downloads in index.html', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  const named = [...new Set([...html.matchAll(/'([\w.-]+\.json)'/g)].map((m) => m[1]))]
  it('names only files that exist in public/data', () => {
    expect(named.length).toBeGreaterThan(5)
    for (const f of named) expect(existsSync(join(root, 'public', 'data', f)), f).toBe(true)
  })
  it('names every file a page loads through the data.ts loaders', () => {
    const loaders = readFileSync(join(root, 'src', 'lib', 'data.ts'), 'utf8')
    for (const m of loaders.matchAll(/load<\w+>\('([\w.-]+\.json)'\)/g)) expect(named, m[1]).toContain(m[1])
  })
})
