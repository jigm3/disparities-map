import type { Measure, Unit } from './data'

const nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Format a value for display. Missing values read "No data". */
export function fmt(v: number | null | undefined, unit: Unit, opts: { short?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'No data'
  switch (unit) {
    case 'percent':
      return `${nf1.format(v)}%`
    case 'dollars':
      if (opts.short && Math.abs(v) >= 1000) return `$${nf0.format(Math.round(v / 1000))}K`
      return `$${nf0.format(v)}`
    case 'years':
      return `${nf1.format(v)} yrs`
    case 'rate':
      return `${nf0.format(v)} per 100K`
  }
}

/** Format just the number (for axis ticks, legends). */
export function fmtTick(v: number, unit: Unit): string {
  switch (unit) {
    case 'percent':
      return `${nf1.format(v)}%`
    case 'dollars':
      return `$${nf0.format(Math.round(v / 1000))}K`
    case 'years':
      return nf1.format(v)
    case 'rate':
      return nf0.format(v)
  }
}

/** Axis tick: like fmtTick, but whole numbers drop the trailing ".0" (10%, not 10.0%). */
export function fmtAxis(v: number, unit: Unit): string {
  if ((unit === 'percent' || unit === 'years') && Number.isInteger(v)) return unit === 'percent' ? `${v}%` : String(v)
  return fmtTick(v, unit)
}

export function unitWord(m: Measure): string {
  switch (m.unit) {
    case 'percent':
      return 'percentage points'
    case 'dollars':
      return 'dollars'
    case 'years':
      return 'years'
    case 'rate':
      return 'per 100,000'
  }
}

/** Lower-case the first letter unless the label starts with an acronym. */
export function lowerFirst(s: string): string {
  if (/^[A-Z]{2,}/.test(s)) return s
  return s.charAt(0).toLowerCase() + s.slice(1)
}

export function ordinalPct(p: number): string {
  return `${Math.round(p * 100)}%`
}

/** e.g. 2.06 → "2.1×"; 1.03 → "1.03×" (keep a second decimal near 1 so it never reads "1.0×"). */
export function fmtRatio(r: number): string {
  if (r < 1.1) return `${r.toFixed(2)}×`
  return `${r.toFixed(1)}×`
}

/**
 * "CDC PLACES, 2025 release, data year 2023" / "…, data years 2021–2023". The year is left out
 * when the source name already contains it (the ACS source names carry their years).
 */
export function sourceLine(m: Pick<Measure, 'source' | 'year'>): string {
  if (!m.year || m.source.includes(m.year)) return m.source
  return `${m.source}, data year${/\d{4}\s*[–-]\s*\d{2,4}/.test(m.year) ? 's' : ''} ${m.year}`
}
