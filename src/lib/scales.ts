import { scaleQuantile, scaleDiverging, quantile, extent, max } from 'd3'
import type { Measure } from './data'
import { activeTheme } from '../styles/active'

export const MISSING_FILL = 'url(#hatch-missing)'
export const N_CLASSES = 7

/**
 * The active style's sequential ramp in 7 classes, lowest first. Default: viridis, reversed so low =
 * pale yellow and high = deep purple, trimmed at both ends so the palest class still shows on off-white.
 */
export const sequentialColors = Array.from({ length: N_CLASSES }, (_, i) => activeTheme.sequential(i / (N_CLASSES - 1)))

export interface ColorScale {
  kind: 'value' | 'diff'
  color: (v: number | null) => string
  /** Legend bins for quantile mode: [from, to, color] */
  bins: { from: number; to: number; color: string }[]
  /** Diverging mode domain (difference from US) */
  domain?: [number, number, number]
}

export function quantileScale(values: (number | null)[]): ColorScale {
  const vals = values.filter((v): v is number => v !== null)
  const q = scaleQuantile<string>().domain(vals).range(sequentialColors)
  const t = q.quantiles()
  const [lo, hi] = extent(vals) as [number, number]
  const edges = [lo, ...t, hi]
  return {
    kind: 'value',
    color: (v) => (v === null ? MISSING_FILL : q(v)),
    bins: sequentialColors.map((c, i) => ({ from: edges[i], to: edges[i + 1], color: c })),
  }
}

/**
 * Diverging scale for "above or below the US value", from the active style's colorblind-safe
 * diverging ramp (default: purple–orange PuOr; orange = worse than the US, purple = better), so the
 * meaning stays the same whether higher values are good or bad.
 */
export function divergingScale(values: (number | null)[], us: number, m: Measure): ColorScale {
  const diffs = values.filter((v): v is number => v !== null).map((v) => v - us)
  // symmetric domain at the 98th percentile of |difference|, so outliers don't wash out the map
  const abs = diffs.map(Math.abs).sort((a, b) => a - b)
  const lim = quantile(abs, 0.98) ?? max(abs) ?? 1
  const sign = m.higherIsBetter ? 1 : -1 // positive t = better
  const s = scaleDiverging<string>(activeTheme.diverging).domain([-lim, 0, lim]).clamp(true)
  return {
    kind: 'diff',
    color: (v) => (v === null ? MISSING_FILL : s(sign * (v - us))),
    bins: [],
    domain: [-lim, 0, lim],
  }
}
