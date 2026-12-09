import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { color } from 'd3'
import { quantileScale, divergingScale, MISSING_FILL, N_CLASSES } from '../src/lib/scales'
import { rangeTakeaway, vsReference, gapSentence, regression, missingSummary, betterOrWorse } from '../src/lib/insights'
import { fmt } from '../src/lib/format'
import type { CountyData, Measure } from '../src/lib/data'

const counties: CountyData = JSON.parse(readFileSync(join(process.cwd(), 'public/data/counties.json'), 'utf8'))
const m = (id: string) => counties.measures.find((x) => x.id === id)!
const idx = (id: string) => counties.measures.findIndex((x) => x.id === id)

describe('color scales', () => {
  it('quantile scale has 7 ascending bins and hatches missing values', () => {
    const vals = counties.counties.map((c) => c.values[idx('diabetes')])
    const s = quantileScale(vals)
    expect(s.bins).toHaveLength(N_CLASSES)
    for (let i = 1; i < s.bins.length; i++) expect(s.bins[i].from).toBeGreaterThanOrEqual(s.bins[i - 1].from)
    expect(s.color(null)).toBe(MISSING_FILL)
    const present = vals.filter((v): v is number => v !== null)
    expect(s.bins[0].from).toBe(Math.min(...present))
    expect(s.bins[N_CLASSES - 1].to).toBe(Math.max(...present))
  })

  it('diverging scale: orange = worse, purple = better, for either direction of "good"', () => {
    const warm = (c: string) => {
      const rgb = color(c)!.rgb()
      return rgb.r > rgb.b
    }
    const dia = m('diabetes') // higher is worse
    const sd = divergingScale(counties.counties.map((c) => c.values[idx('diabetes')]), 12, dia)
    expect(warm(sd.color(20))).toBe(true)
    expect(warm(sd.color(5))).toBe(false)
    const le = m('lifeexp') // higher is better
    const sl = divergingScale(counties.counties.map((c) => c.values[idx('lifeexp')]), 77, le)
    expect(warm(sl.color(70))).toBe(true)
    expect(warm(sl.color(84))).toBe(false)
    expect(sl.color(null)).toBe(MISSING_FILL)
  })
})

describe('generated sentences use the data, not hardcoded numbers', () => {
  it('range takeaway names the min and max places', () => {
    const t = rangeTakeaway(m('diabetes'), [
      { name: 'A', value: 5 },
      { name: 'B', value: 20 },
      { name: 'C', value: 10 },
    ])
    expect(t).toContain('5.0% in A')
    expect(t).toContain('20.0% in B')
    expect(t).toContain('4.0-fold')
  })

  it('gap sentence puts the larger value first and computes the ratio', () => {
    const s = gapSentence(m('diabetes'), { name: 'X', v: 8 }, { name: 'Y', v: 16.8 })
    expect(s).toBe('Diabetes is 2.1× as common in Y as in X (16.8% vs 8.0%).')
    expect(gapSentence(m('lifeexp'), { name: 'X', v: 80 }, { name: 'Y', v: 74.5 })).toContain('5.5 years longer in X')
    expect(gapSentence(m('diabetes'), { name: 'X', v: null }, { name: 'Y', v: 3 })).toContain('No diabetes estimate for X')
  })

  it('vs-US phrasing', () => {
    expect(vsReference(18, 12, m('diabetes'))).toBe('1.5× the US (12.0%)')
    expect(vsReference(12.1, 12, m('diabetes'))).toContain('About the same')
    expect(vsReference(74, 77.1, m('lifeexp'))).toBe('3.1 years shorter than the US (77.1 yrs)')
  })

  it('better/worse respects direction', () => {
    expect(betterOrWorse(20, 12, m('diabetes'))).toBe('worse')
    expect(betterOrWorse(80, 77, m('lifeexp'))).toBe('better')
  })

  it('missing-data note names whole states from the data', () => {
    const note = missingSummary(counties, idx('diabetes'))
    expect(note).toContain('Kentucky')
    expect(note).toContain('Pennsylvania')
    expect(note).toContain('1 other county')
  })
})

describe('regression', () => {
  it('recovers a perfect line', () => {
    const r = regression([1, 2, 3, 4], [3, 5, 7, 9])
    expect(r.r).toBeCloseTo(1)
    expect(r.slope).toBeCloseTo(2)
    expect(r.intercept).toBeCloseTo(1)
  })
})

describe('format', () => {
  const unit = (u: Measure['unit']) => u
  it('formats units and missing values', () => {
    expect(fmt(12.345, unit('percent'))).toBe('12.3%')
    expect(fmt(80734, unit('dollars'))).toBe('$80,734')
    expect(fmt(80734, unit('dollars'), { short: true })).toBe('$81K')
    expect(fmt(null, unit('percent'))).toBe('No data')
  })
})

describe('fmtAxis', () => {
  it('drops .0 on whole-number ticks only', async () => {
    const { fmtAxis } = await import('../src/lib/format')
    expect(fmtAxis(10, 'percent')).toBe('10%')
    expect(fmtAxis(12.5, 'percent')).toBe('12.5%')
    expect(fmtAxis(80, 'years')).toBe('80')
    expect(fmtAxis(50000, 'dollars')).toBe('$50K')
  })
})
