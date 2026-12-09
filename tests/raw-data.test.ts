import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

interface ManifestEntry {
  file: string
  path: string
  url: string
  bytes: number
  sha256: string
  rows: number
  columns: string[]
}

const root = process.cwd()
const manifest: ManifestEntry[] = JSON.parse(
  readFileSync(join(root, 'data', 'raw', 'manifest.json'), 'utf8'),
)

describe('raw data manifest', () => {
  it('lists every dataset with a URL, a size and at least one row', () => {
    expect(manifest.length).toBeGreaterThan(0)
    for (const e of manifest) {
      expect(e.url, e.file).toMatch(/^https:\/\//)
      expect(e.bytes, e.file).toBeGreaterThan(0)
      expect(e.rows, e.file).toBeGreaterThan(0)
      expect(e.columns.length, e.file).toBeGreaterThan(0)
    }
  })

  // Large files (data/raw/large/) are gitignored and only exist after `npm run download`.
  const committed = manifest.filter((e) => !e.path.includes(join('raw', 'large')))
  it.each(committed.map((e) => [e.file, e] as const))('%s is present and unchanged', (_, e) => {
    const p = join(root, e.path)
    expect(existsSync(p)).toBe(true)
    const buf = readFileSync(p)
    expect(buf.length).toBe(e.bytes)
    expect(createHash('sha256').update(buf).digest('hex')).toBe(e.sha256)
  })

  it('PLACES county file has one row per county (3,143 in the 2025 release)', () => {
    const e = manifest.find((m) => m.file === 'places_county_2025.csv')!
    expect(e.rows).toBe(3143)
    expect(e.columns).toEqual(expect.arrayContaining(['countyfips', 'diabetes_crudeprev', 'obesity_crudeprev']))
  })

  it('ACS extracts each hold US + 52 state-level + 3,222 county + 2,327 NYC tract rows', () => {
    for (const t of ['b02015', 'b02018', 'b17001', 'b19013', 'b27001']) {
      const e = manifest.find((m) => m.file === `acsdt5y2024-${t}_extract.dat`)!
      expect(e.rows, t).toBe(1 + 52 + 3222 + 2327)
    }
  })
})
