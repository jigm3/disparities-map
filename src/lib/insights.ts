/**
 * Sentences generated from the data. Nothing here contains a number that is
 * not computed from the values passed in.
 */
import type { CountyData, Measure } from './data'
import { fmt, fmtRatio, lowerFirst } from './format'

export interface Named {
  name: string
  value: number
}

/** Takeaway title for a map: the range across places, with the places named. */
export function rangeTakeaway(m: Measure, items: Named[], placeWord = 'US counties'): string {
  if (items.length === 0) return `${m.label}: no data`
  let lo = items[0]
  let hi = items[0]
  for (const it of items) {
    if (it.value < lo.value) lo = it
    if (it.value > hi.value) hi = it
  }
  const label = m.unit === 'percent' ? `${m.label}` : m.label
  const ratio = lo.value > 0 ? hi.value / lo.value : null
  const how =
    m.unit === 'percent' && ratio && ratio >= 1.5
      ? ` — a ${fmtRatio(ratio).replace('×', '-fold')} gap`
      : m.unit === 'years'
        ? ` — a gap of ${(hi.value - lo.value).toFixed(1)} years`
        : ''
  return `Across ${placeWord}, ${lowerFirst(label)} ranges from ${fmt(lo.value, m.unit)} in ${lo.name} to ${fmt(hi.value, m.unit)} in ${hi.name}${how}.`
}

/** "1.4× the US rate" / "3.2 points below the US" / "about the same as the US". */
export function vsReference(v: number | null, ref: number | null, m: Measure, refName = 'the US'): string {
  if (v === null || ref === null) return ''
  const diff = v - ref
  const tol = m.unit === 'dollars' ? ref * 0.02 : m.unit === 'years' ? 0.2 : Math.max(0.2, Math.abs(ref) * 0.02)
  if (Math.abs(diff) < tol) return `About the same as ${refName} (${fmt(ref, m.unit)})`
  const dir = diff > 0 ? 'above' : 'below'
  switch (m.unit) {
    case 'percent': {
      const r = ref > 0 ? v / ref : null
      if (r && (r >= 1.15 || r <= 0.87)) return `${fmtRatio(r)} ${refName} (${fmt(ref, m.unit)})`
      return `${Math.abs(diff).toFixed(1)} points ${dir} ${refName} (${fmt(ref, m.unit)})`
    }
    case 'dollars':
      return `${fmt(Math.abs(diff), 'dollars')} ${dir} ${refName} (${fmt(ref, m.unit)})`
    case 'years':
      return `${Math.abs(diff).toFixed(1)} years ${diff > 0 ? 'longer than' : 'shorter than'} ${refName} (${fmt(ref, m.unit)})`
    case 'rate':
      return `${Math.abs(diff).toFixed(0)} ${dir} ${refName} (${fmt(ref, m.unit)})`
  }
}

/** Whether a value is better or worse than a reference, accounting for direction. */
export function betterOrWorse(v: number | null, ref: number | null, m: Measure): 'better' | 'worse' | 'same' | null {
  if (v === null || ref === null) return null
  const d = v - ref
  if (Math.abs(d) < 1e-9) return 'same'
  return (d > 0) === m.higherIsBetter ? 'better' : 'worse'
}

/** Share of places with a lower value (0–1). */
export function percentileOf(v: number, all: number[]): number {
  let below = 0
  for (const x of all) if (x < v) below++
  return all.length ? below / all.length : 0
}

/**
 * Plain-words gap between two places for one measure, e.g.
 *   "Diagnosed diabetes among adults is 2.1× as common in A as in B."
 * Built only from the two values; returns the larger one first.
 */
export function gapSentence(m: Measure, a: { name: string; v: number | null }, b: { name: string; v: number | null }): string {
  if (a.v === null || b.v === null) {
    const missing = [a, b].filter((x) => x.v === null).map((x) => x.name)
    return `No ${lowerFirst(m.short)} estimate for ${missing.join(' or ')}.`
  }
  const [hi, lo] = a.v >= b.v ? [a, b] : [b, a]
  const hv = hi.v as number
  const lv = lo.v as number
  const diff = hv - lv
  switch (m.unit) {
    case 'percent': {
      if (diff < 0.05) return `${m.short} is the same in both: ${fmt(hv, 'percent')}.`
      const r = lv > 0 ? hv / lv : null
      const subject = m.short
      if (r !== null && r >= 1.1)
        return `${subject} is ${fmtRatio(r)} as common in ${hi.name} as in ${lo.name} (${fmt(hv, 'percent')} vs ${fmt(lv, 'percent')}).`
      return `${subject} is ${diff.toFixed(1)} percentage points higher in ${hi.name} than in ${lo.name} (${fmt(hv, 'percent')} vs ${fmt(lv, 'percent')}).`
    }
    case 'dollars': {
      if (diff < 1) return `${m.short} is the same in both: ${fmt(hv, 'dollars')}.`
      const r = lv > 0 ? hv / lv : null
      return `${m.short} is ${fmt(diff, 'dollars')} higher in ${hi.name} than in ${lo.name}${r && r >= 1.1 ? ` — ${fmtRatio(r)} as much` : ''}.`
    }
    case 'years':
      if (diff < 0.05) return `${m.short} is the same in both: ${fmt(hv, 'years')}.`
      return `${m.short} is ${diff.toFixed(1)} years longer in ${hi.name} than in ${lo.name} (${fmt(hv, 'years')} vs ${fmt(lv, 'years')}).`
    case 'rate':
      return `${m.short} is ${fmtRatio(hv / lv)} as high in ${hi.name} as in ${lo.name}.`
  }
}

/** Pearson correlation and least-squares line. */
export function regression(xs: number[], ys: number[]) {
  const n = xs.length
  let sx = 0, sy = 0
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i] }
  const mx = sx / n
  const my = sy / n
  let sxx = 0, syy = 0, sxy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  const slope = sxy / sxx
  return { n, r: sxy / Math.sqrt(sxx * syy), slope, intercept: my - slope * mx }
}

export function describeR(r: number): string {
  const a = Math.abs(r)
  const strength = a >= 0.7 ? 'strong' : a >= 0.4 ? 'moderate' : a >= 0.2 ? 'weak' : 'very weak or no'
  if (a < 0.2) return 'very weak or no'
  return `${strength} ${r > 0 ? 'positive' : 'negative'}`
}

/** States where every county is missing a value, plus the count of other missing counties. */
export function missingSummary(data: CountyData, mi: number): string {
  const byState = new Map<string, { name: string; total: number; missing: number }>()
  for (const c of data.counties) {
    const s = byState.get(c.state) ?? { name: c.stateName, total: 0, missing: 0 }
    s.total++
    if (c.values[mi] === null) s.missing++
    byState.set(c.state, s)
  }
  const whole = [...byState.values()].filter((s) => s.missing === s.total).map((s) => s.name)
  const other = [...byState.values()].filter((s) => s.missing < s.total).reduce((a, s) => a + s.missing, 0)
  if (!whole.length && !other) return 'No data (none missing for this measure)'
  const parts = []
  if (whole.length) parts.push(`all of ${whole.join(' and ')}`)
  if (other) parts.push(`${other} other ${other === 1 ? 'county' : 'counties'}`)
  return `No data: ${parts.join('; ')}`
}


/**
 * For a range headline: the extreme places whose published 95% interval is wider than `maxWidth`
 * (in the measure's units), so the page can say the extreme is uncertain instead of letting it stand alone.
 */
export function uncertainExtremes(
  m: Measure,
  items: (Named & { ci?: [number, number] | null })[],
  maxWidth: number,
): string | null {
  if (items.length === 0) return null
  let lo = items[0]
  let hi = items[0]
  for (const it of items) {
    if (it.value < lo.value) lo = it
    if (it.value > hi.value) hi = it
  }
  const wide = [lo, hi].filter((it, i, a) => it.ci && it.ci[1] - it.ci[0] > maxWidth && a.indexOf(it) === i)
  if (!wide.length) return null
  const parts = wide.map((it) => `${it.name}, ${fmt(it.ci![0], m.unit).replace(/ yrs$/, '')}–${fmt(it.ci![1], m.unit)}`)
  return `Figures for small counties are very uncertain. The publisher’s 95% interval: ${parts.join('; ')}.`
}
