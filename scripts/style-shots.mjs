/**
 * Screenshots of every visual style (?style=<id>) for review and for docs/STYLE-PITCHES.md.
 *
 *   npm run build && node scripts/style-shots.mjs --out=screenshots/dev/styles-r1
 *   node scripts/style-shots.mjs --out=docs/styles --docs        → the committed doc images
 *   node scripts/style-shots.mjs --styles=swiss,glass --screens=map,story
 *
 * Screens: map (the default view, with a county pinned so the side panel shows), story (scrolled to
 * part 1), compare, nyc, scatter, about. Desktop 1440×900 and phone 390×844, viewport-sized.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright'

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'true'] = a.replace(/^--/, '').split('='); return [k, v] }))
const out = args.out ?? 'screenshots/dev/styles'
mkdirSync(out, { recursive: true })

const ALL_STYLES = ['default', 'broadsheet', 'swiss', 'instrument', 'friendly', 'brutalist', 'glass', 'blueprint']
const SCREENS = {
  map: { query: '?m=diabetes&c=28049' },
  story: { query: '?view=story', scrollTo: '#s1' },
  compare: { query: '?view=compare&a=28049&b=08097' },
  nyc: { query: '?view=nyc&nc=QN0101' },
  scatter: { query: '?view=scatter&x=poverty&y=diabetes&c=36081' },
  about: { query: '?view=about' },
  tour: { query: '?tour=1' },
  diff: { query: '?m=lifeexp&mode=diff' },
}
const styles = args.styles ? args.styles.split(',') : ALL_STYLES
const screens = args.screens ? args.screens.split(',') : args.docs ? ['map', 'story'] : Object.keys(SCREENS)
const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
]

const server = await preview({ preview: { port: 4175, strictPort: false, open: false }, logLevel: 'error' })
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
const errors = []
let n = 0
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale ? Number(args.scale) : 1 })
  for (const style of styles) {
    for (const name of screens) {
      const s = SCREENS[name]
      const page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(`${style}/${name}/${vp.label}: ${e.message}`))
      page.on('console', (m) => m.type() === 'error' && errors.push(`${style}/${name}/${vp.label}: ${m.text()}`))
      const q = style === 'default' ? s.query : `${s.query}&style=${style}`
      await page.goto(`${base}/${q}`, { waitUntil: 'networkidle' })
      await page.waitForSelector('[data-ready="true"]', { timeout: 20000 })
      await page.evaluate(() => document.fonts.ready)
      if (s.scrollTo) {
        // reveal every story section, then put the chosen one at the top
        await page.evaluate(async (sel) => {
          for (let y = 0; y < document.body.scrollHeight; y += 400) {
            window.scrollTo(0, y)
            await new Promise((r) => setTimeout(r, 30))
          }
          const el = document.querySelector(sel)
          window.scrollTo(0, el ? el.getBoundingClientRect().top + window.scrollY - 70 : 0)
        }, s.scrollTo)
      }
      await page.waitForTimeout(1300) // let entrance animations and map transitions finish
      await page
        .waitForFunction(() => document.getAnimations().filter((a) => a.playState === 'running' && isFinite(Number(a.effect?.getComputedTiming().endTime))).length === 0, null, { timeout: 5000 })
        .catch(() => {})
      await page.screenshot({ path: join(out, `${style}-${name}-${vp.label}.png`) })
      n++
      await page.close()
    }
  }
  await ctx.close()
}
await browser.close()
server.httpServer.close()
console.log(`${n} screenshots → ${out}`)
if (errors.length) {
  console.log('Errors:\n' + errors.join('\n'))
  process.exitCode = 1
}
