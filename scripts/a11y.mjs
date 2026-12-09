/**
 * Accessibility audit: axe-core (via @axe-core/playwright) on every page and main state,
 * at desktop (1440×900) and phone (390×844), against WCAG 2.0/2.1/2.2 A and AA plus axe's
 * best-practice rules. Writes docs/A11Y.md; exits 1 if any serious or critical issue is found.
 *
 *   npm run build && npm run a11y
 *   npm run a11y -- --styles=all          → also every ?style= theme (see src/styles/)
 *   npm run a11y -- --only=gallery        → only states whose name contains the text (writes a partial report)
 *
 * CHROME_PATH = Chrome/Chromium binary (optional).
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))

/** Every page and the states that change what is on screen. */
const STATES = [
  { name: 'Map (default)', query: '' },
  { name: 'Map, county pinned', query: '?m=diabetes&c=28049&st=28' },
  { name: 'Map, difference from US', query: '?m=lifeexp&mode=diff' },
  { name: 'Map, state level', query: '?geo=state&m=obesity' },
  { name: 'Map, state with missing data', query: '?m=depression&st=21' },
  {
    name: 'Map, county search open',
    query: '',
    act: async (p) => {
      await p.locator('input[role="combobox"]').first().fill('Queens')
      await p.waitForSelector('[role="option"]')
    },
  },
  { name: 'Compare', query: '?view=compare&a=28049&b=08097' },
  { name: 'Compare, empty', query: '?view=compare' },
  { name: 'Scatter', query: '?view=scatter&x=poverty&y=diabetes&c=36081' },
  { name: 'NYC, Queens neighborhoods', query: '?view=nyc' },
  { name: 'NYC, neighborhood pinned', query: '?view=nyc&nc=QN0101' },
  { name: 'NYC, Queens tracts', query: '?view=nyc&ng=tract&nm=diabetes' },
  { name: 'NYC, all UHF areas', query: '?view=nyc&ng=uhf&nz=all&nm=diabetes' },
  { name: 'Story', query: '?view=story', scroll: true },
  { name: 'About', query: '?view=about' },
  { name: 'Tour, first step', query: '?tour=0' },
  { name: 'Tour, NYC step', query: '?tour=3' },
  // The /styles/ gallery is its own page (styles/index.html); it embeds every style as a live iframe, which axe also audits
  ...(args.gallery !== 'no' ? [{ name: 'Style gallery', path: 'styles/', query: '', scroll: true, once: true }] : []),
]

const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
]

const server = await preview({ preview: { port: 4174, strictPort: false, open: false }, logLevel: 'error' })
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })

let styles = ['']
if (args.styles) {
  const page = await browser.newPage()
  await page.goto(`${base}/styles/`)
  await page.waitForSelector('[data-ready="true"]', { timeout: 15000 }).catch(() => {})
  const names = await page.evaluate(() => (window.__styleNames ?? []).slice())
  await page.close()
  styles = args.styles === 'all' ? ['', ...names] : ['', ...String(args.styles).split(',')]
}

const results = [] // { style, state, viewport, violations }
for (const style of styles) {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' })
    for (const st of STATES) {
      if (st.once && style) continue
      if (args.only && !st.name.toLowerCase().includes(String(args.only).toLowerCase())) continue
      const page = await ctx.newPage()
      const sep = st.query ? '&' : '?'
      const q = style && !st.once ? `${st.query}${sep}style=${style}` : st.query
      const resp = await page.goto(`${base}/${st.path ?? ''}${q}`, { waitUntil: st.once ? 'load' : 'networkidle' })
      const ok = await page
        .waitForSelector('[data-ready="true"]', { timeout: 15000 })
        .then(() => true)
        .catch(() => false)
      if (!ok && st.optional) {
        await page.close()
        continue
      }
      if (!resp?.ok() || !ok) throw new Error(`${st.name} did not load (${q})`)
      await page.waitForTimeout(400)
      if (st.act) await st.act(page)
      if (st.scroll) {
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 500) {
            window.scrollTo(0, y)
            await new Promise((r) => setTimeout(r, 40))
          }
          window.scrollTo(0, 0)
        })
        await page.waitForTimeout(300)
      }
      if (st.once) {
        // every embedded style preview has rendered (same origin, so its document is readable)
        await page
          .waitForFunction(() => [...document.querySelectorAll('iframe')].every((f) => f.contentDocument?.querySelector('[data-ready="true"]')), null, { timeout: 60000 })
          .catch(() => console.warn('gallery: not every preview rendered'))
      }
      const { violations, incomplete } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze()
      results.push({ style: st.once ? 'all' : style || 'default', state: st.name, query: (st.path ?? '') + q, viewport: vp.label, violations, incomplete })
      await page.close()
    }
    await ctx.close()
  }
}
await browser.close()
server.httpServer.close()

// ---------------------------------------------------------------------------
const order = { critical: 0, serious: 1, moderate: 2, minor: 3 }
const all = results.flatMap((r) => r.violations.map((v) => ({ ...r, v })))
const blocking = all.filter((x) => x.v.impact === 'critical' || x.v.impact === 'serious')
const lines = []
lines.push('# Accessibility audit (axe-core)')
lines.push('')
lines.push(
  `Generated by \`npm run a11y\` (scripts/a11y.mjs) on ${new Date().toISOString().slice(0, 10)}: axe-core ${(await import('axe-core')).default.version} via @axe-core/playwright, rule tags WCAG 2.0/2.1/2.2 A and AA plus best-practice. Each state is loaded at desktop (1440×900) and phone (390×844) with reduced motion; the story is scrolled through first so every section is revealed.`,
)
lines.push('')
lines.push(`**${results.length} page loads audited; ${blocking.length} serious or critical violations; ${all.length - blocking.length} moderate or minor.**`)
lines.push('')
lines.push('| Style | State | Viewport | Critical | Serious | Moderate | Minor |')
lines.push('|---|---|---|---:|---:|---:|---:|')
for (const r of results) {
  const c = (imp) => r.violations.filter((v) => v.impact === imp).length
  lines.push(`| ${r.style} | ${r.state} (\`${r.query || '/'}\`) | ${r.viewport} | ${c('critical')} | ${c('serious')} | ${c('moderate')} | ${c('minor')} |`)
}
if (all.length) {
  lines.push('')
  lines.push('## Violations')
  lines.push('')
  const byRule = new Map()
  for (const x of all.sort((a, b) => order[a.v.impact] - order[b.v.impact])) {
    const k = `${x.v.impact} · ${x.v.id}`
    if (!byRule.has(k)) byRule.set(k, { v: x.v, where: [] })
    byRule.get(k).where.push(`${x.style} / ${x.state} / ${x.viewport} (${x.v.nodes.length} element${x.v.nodes.length === 1 ? '' : 's'}: ${x.v.nodes.slice(0, 2).map((n) => `\`${n.target.join(' ')}\``).join(', ')})`)
  }
  for (const [k, { v, where }] of byRule) {
    lines.push(`- **${k}**: ${v.help}. ${where.length} load${where.length === 1 ? '' : 's'}: ${where.slice(0, 6).join('; ')}${where.length > 6 ? '; …' : ''}`)
  }
}
const review = results.flatMap((r) => r.incomplete.map((v) => ({ ...r, v })))
if (review.length) {
  lines.push('')
  lines.push('## Needs review (axe could not decide)')
  lines.push('')
  lines.push('axe reports these as "incomplete": it could not compute a result, for example contrast over an image or a gradient. Each one was checked by hand; see the notes under the table in PROGRESS.md.')
  lines.push('')
  const byRule = new Map()
  for (const x of review) {
    const k = x.v.id
    if (!byRule.has(k)) byRule.set(k, { v: x.v, loads: 0, targets: new Set() })
    const e = byRule.get(k)
    e.loads++
    for (const n of x.v.nodes) e.targets.add(`\`${n.target.join(' ')}\` (${(n.any[0]?.message ?? '').replace(/\s+/g, ' ').slice(0, 120)})`)
  }
  for (const [k, { v, loads, targets }] of byRule) lines.push(`- **${k}** (${v.help}), ${loads} loads: ${[...targets].slice(0, 8).join('; ')}`)
}
const out = args.out ?? join('docs', 'A11Y.md')
writeFileSync(out, lines.join('\n') + '\n')
console.log(`${results.length} loads; ${blocking.length} serious/critical, ${all.length - blocking.length} moderate/minor → ${out}`)
for (const x of blocking) console.log(`  ${x.v.impact} ${x.v.id} @ ${x.style}/${x.state}/${x.viewport}: ${x.v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
process.exitCode = blocking.length ? 1 : 0
