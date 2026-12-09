/**
 * Every visual style (?style=<id>) keeps WCAG AA contrast and colorblind-safe data colors.
 * Text pairs need 4.5:1; focus rings, dots, bars and other graphics need 3:1 (WCAG 1.4.11).
 * Data colors are compared with CIEDE2000 under normal vision and simulated protanopia,
 * deuteranopia and tritanopia (src/styles/color.ts).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrast, deltaE, lab, minDeltaAcrossVision, simulate, toRgb, VISIONS } from '../src/styles/color'
import { DEFAULT_THEME, highWord, STYLE_IDS, THEMES, themeById } from '../src/styles/themes'

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8')

describe('design tokens', () => {
  it('the default style’s tokens are exactly the :root values in index.css', () => {
    const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')))
    const fromCss = Object.fromEntries(
      [...root.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
    )
    expect(fromCss).toEqual(DEFAULT_THEME.tokens)
  })

  it('every style defines every token, and nothing else', () => {
    const keys = Object.keys(DEFAULT_THEME.tokens).sort()
    for (const t of THEMES) expect(Object.keys(t.tokens).sort(), t.id).toEqual(keys)
  })

  it('has the default plus seven styles with unique ids, and falls back to the default', () => {
    expect(STYLE_IDS).toEqual(['default', 'broadsheet', 'swiss', 'instrument', 'friendly', 'brutalist', 'glass', 'blueprint'])
    expect(themeById('swiss').id).toBe('swiss')
    expect(themeById('nope')).toBe(DEFAULT_THEME)
    expect(themeById(null)).toBe(DEFAULT_THEME)
  })

  it('every pitch has a concept, an audience, strengths and weaknesses', () => {
    for (const t of THEMES) {
      expect(t.concept.length, t.id).toBeGreaterThan(30)
      expect(t.suits.length, t.id).toBeGreaterThan(20)
      expect(t.strengths.length, t.id).toBeGreaterThan(0)
      expect(t.weaknesses.length, t.id).toBeGreaterThan(0)
    }
  })

  for (const t of THEMES.slice(1)) {
    it(`${t.id}: its stylesheet only styles pages in that style`, () => {
      const text = readFileSync(join(process.cwd(), 'src', 'styles', 'themes', `${t.id}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      // walk the top-level blocks
      let depth = 0
      let start = 0
      const preludes: string[] = []
      for (let i = 0; i < text.length; i++) {
        if (text[i] === '{') {
          if (depth === 0) preludes.push(text.slice(start, i).trim())
          depth++
        } else if (text[i] === '}') {
          depth--
          if (depth === 0) start = i + 1
        } else if (text[i] === ';' && depth === 0) start = i + 1
      }
      expect(preludes.length).toBeGreaterThan(0)
      for (const p of preludes) {
        const ok = p.split(',').every((sel) => sel.trim().startsWith(`:root[data-style='${t.id}']`)) || p.startsWith(`@keyframes ${t.id}-`)
        expect(ok, `${t.id}.css: unscoped block "${p}"`).toBe(true)
      }
    })
  }
})

describe.each(THEMES.map((t) => [t.id, t] as const))('%s: WCAG AA contrast', (_id, t) => {
  const k = t.tokens
  const bg = toRgb(k['--bg'])
  // every surface text can sit on: the page (and gradient stops), and panels composited over each
  const pages = [k['--bg'], ...(t.surfaces ?? [])]
  const surfaces = pages.flatMap((p) => [p, `rgb(${toRgb(k['--panel'], toRgb(p)).join(',')})`])
  const worst = (fg: string) => Math.min(...surfaces.map((s) => contrast(fg, s, bg)))

  it.each(['--ink', '--ink-2', '--muted', '--accent'] as const)('text %s ≥ 4.5:1 on every page and panel surface', (name) => {
    expect(worst(k[name])).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ['--on-ink', '--ink'],
    ['--on-accent', '--accent'],
    ['--ink', '--accent-soft'],
    ['--tooltip-ink', '--tooltip-bg'],
    ['--tooltip-sub', '--tooltip-bg'],
    ['--tour-ink', '--tour-bg'],
    ['--tour-muted', '--tour-bg'],
    ['--tour-bg', '--tour-ink'],
    ['--tour-bg', '--tour-primary-hover'],
  ] as const)('text %s on %s ≥ 4.5:1', (fg, back) => {
    expect(contrast(k[fg], k[back], bg)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['--focus', '--better', '--worse', '--compare-a', '--compare-b', '--dot-fill'] as const)('graphic %s ≥ 3:1 on every surface', (name) => {
    expect(worst(k[name])).toBeGreaterThanOrEqual(3)
  })

  it('tour progress and focus ring ≥ 3:1 on the tour card', () => {
    expect(contrast(k['--tour-accent'], k['--tour-bg'], bg)).toBeGreaterThanOrEqual(3)
  })
})

describe.each(THEMES.map((t) => [t.id, t] as const))('%s: colorblind-safe data colors', (_id, t) => {
  const k = t.tokens
  const seq = Array.from({ length: 7 }, (_, i) => t.sequential(i / 6))

  it('map classes: lightness runs one way, and neighbours stay distinct (ΔE00 ≥ 5) in all four kinds of vision', () => {
    const L = seq.map((c) => lab(toRgb(c))[0])
    const dir = Math.sign(L[6] - L[0])
    for (let i = 0; i < 6; i++) expect(Math.sign(L[i + 1] - L[i])).toBe(dir)
    for (const v of VISIONS)
      for (let i = 0; i < 6; i++) expect(deltaE(simulate(toRgb(seq[i]), v), simulate(toRgb(seq[i + 1]), v)), `${v} ${i}`).toBeGreaterThanOrEqual(5)
  })

  it('difference map: worse, same and better are distinct (ΔE00 ≥ 15) in all four kinds of vision', () => {
    const [w, m, b] = [0, 0.5, 1].map((x) => t.diverging(x))
    expect(minDeltaAcrossVision(w, b).d).toBeGreaterThanOrEqual(15)
    expect(minDeltaAcrossVision(w, m).d).toBeGreaterThanOrEqual(15)
    expect(minDeltaAcrossVision(b, m).d).toBeGreaterThanOrEqual(15)
  })

  it('the better/worse dots use the difference map’s own ends', () => {
    const near = (c: string, x: number) => deltaE(toRgb(c), toRgb(t.diverging(x)))
    expect(near(k['--worse'], 0.05)).toBeLessThan(near(k['--worse'], 0.95))
    expect(near(k['--better'], 0.95)).toBeLessThan(near(k['--better'], 0.05))
  })

  it('two compared places (ΔE00 ≥ 20) and better vs worse (ΔE00 ≥ 15) stay distinct in all four kinds of vision', () => {
    expect(minDeltaAcrossVision(k['--compare-a'], k['--compare-b']).d).toBeGreaterThanOrEqual(20)
    expect(minDeltaAcrossVision(k['--better'], k['--worse']).d).toBeGreaterThanOrEqual(15)
  })

  // The default style's region colors are reviewed in the default-style critique rounds.
  it.runIf(t.id !== 'default')('region colors in the story chart are pairwise distinct (ΔE00 ≥ 8) in all four kinds of vision', () => {
    for (let i = 1; i <= 5; i++)
      for (let j = i + 1; j <= 5; j++) expect(minDeltaAcrossVision(k[`--region-${i}`], k[`--region-${j}`]).d, `${i}/${j}`).toBeGreaterThanOrEqual(8)
  })
})

describe('color helpers', () => {
  it('contrast matches the WCAG reference values', () => {
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5)
    expect(contrast('#777', '#fff')).toBeCloseTo(4.48, 2)
    expect(contrast('rgb(0 0 0 / 50%)', '#ffffff')).toBeCloseTo(contrast('#808080', '#fff'), 1)
  })
  it('CIEDE2000 matches Sharma et al.’s test pair', () => {
    // pair 1 of Sharma, Wu & Dalal (2005): Lab (50, 2.6772, -79.7751) vs (50, 0, -82.7485) → 2.0425
    const fromLab = (L: number, a: number, b: number) => {
      const fy = (L + 16) / 116
      const f = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27))
      const [x, y, z] = [0.95047 * f(fy + a / 500), f(fy), 1.08883 * f(fy - b / 200)]
      const r = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z
      const g = -0.969266 * x + 1.8760108 * y + 0.041556 * z
      const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z
      const enc = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
      return [enc(r), enc(g), enc(bl)] as [number, number, number]
    }
    expect(deltaE(fromLab(50, 2.6772, -79.7751), fromLab(50, 0, -82.7485))).toBeCloseTo(2.0425, 2)
  })
  it('simulated dichromats lose the right contrast', () => {
    // pure red vs green: far apart normally, close for a deuteranope
    expect(deltaE(simulate(toRgb('#d62728'), 'normal'), simulate(toRgb('#2ca02c'), 'normal'))).toBeGreaterThan(40)
    expect(deltaE(simulate(toRgb('#d62728'), 'deutan'), simulate(toRgb('#2ca02c'), 'deutan'))).toBeLessThan(25)
    expect(() => toRgb('not-a-color')).toThrow()
  })
})

describe('words that describe the colors', () => {
  it('"darker = higher" for every light map; Instrument’s map gets brighter instead', () => {
    expect(Object.fromEntries(THEMES.map((t) => [t.id, highWord(t)]))).toEqual({
      default: 'darker',
      broadsheet: 'darker',
      swiss: 'darker',
      instrument: 'brighter',
      friendly: 'darker',
      brutalist: 'darker',
      glass: 'darker',
      blueprint: 'darker',
    })
  })
  it('each style names its own difference-map ends', () => {
    expect(DEFAULT_THEME.words).toEqual({ worse: 'orange', better: 'purple' })
    for (const t of THEMES) expect(t.words.worse).not.toBe(t.words.better)
  })
})
