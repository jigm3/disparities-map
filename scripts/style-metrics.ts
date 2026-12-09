/**
 * Prints the contrast and color-vision numbers for every style as a Markdown table (pasted into
 * docs/STYLE-PITCHES.md). tests/themes.test.ts enforces the thresholds; this just reports them.
 *
 *   npx tsx scripts/style-metrics.ts
 */
import { THEMES } from '../src/styles/themes'
import { contrast, deltaE, simulate, toRgb, VISIONS, minDeltaAcrossVision } from '../src/styles/color'

const rows = ['| Style | Lowest text contrast | Lowest data-mark contrast | Value classes: smallest step (ΔE2000, any vision) | Worse vs same vs better (smallest ΔE) | Compare A vs B (ΔE) |', '|---|---:|---:|---:|---:|---:|']
for (const t of THEMES) {
  const k = t.tokens
  const bg = toRgb(k['--bg'])
  const surfaces = [k['--bg'], ...(t.surfaces ?? [])]
  // text sits on the page, on any gradient stop, and on a panel laid over either
  const onAll = (fg: string) =>
    Math.min(
      ...surfaces.map((s) => contrast(fg, s, bg)),
      ...surfaces.map((s) => {
        const p = toRgb(k['--panel'], toRgb(s))
        return contrast(fg, `rgb(${p.join(',')})`)
      }),
    )
  const text = Math.min(...['--ink', '--ink-2', '--muted', '--accent'].map((n) => onAll(k[n as `--${string}`])))
  const marks = Math.min(...['--better', '--worse', '--compare-a', '--compare-b'].map((n) => onAll(k[n as `--${string}`])))
  const seq = Array.from({ length: 7 }, (_, i) => t.sequential(i / 6))
  let step = Infinity
  for (const v of VISIONS) for (let i = 0; i < 6; i++) step = Math.min(step, deltaE(simulate(toRgb(seq[i]), v), simulate(toRgb(seq[i + 1]), v)))
  const [w, m, b] = [0, 0.5, 1].map((x) => t.diverging(x))
  const div = Math.min(minDeltaAcrossVision(w, m).d, minDeltaAcrossVision(b, m).d, minDeltaAcrossVision(w, b).d)
  const ab = minDeltaAcrossVision(k['--compare-a'], k['--compare-b']).d
  rows.push(`| ${t.name} | ${text.toFixed(2)} : 1 | ${marks.toFixed(2)} : 1 | ${step.toFixed(1)} | ${div.toFixed(1)} | ${ab.toFixed(1)} |`)
}
console.log(rows.join('\n'))
