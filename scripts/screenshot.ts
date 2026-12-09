/**
 * Capture every page and main state at desktop (1440×900) and phone (390×844).
 *
 *   npm run build && npm run screenshot                 → screenshots/
 *   npm run screenshot -- --out=screenshots/round-1     → a named folder
 *   npm run screenshot -- --only=map,compare            → only some shots
 *
 * Uses the Chrome already installed in this environment (CHROME_PATH); no browser download.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium, type Page } from 'playwright'

interface Shot {
  name: string
  query: string
  /** optional interaction before the capture */
  act?: (page: Page) => Promise<void>
  fullPage?: boolean
}

export const SHOTS: Shot[] = [
  { name: 'map-default', query: '' },
  {
    name: 'map-hover',
    query: '?m=obesity',
    act: async (p) => {
      const box = await p.locator('svg.us-map').boundingBox()
      if (box) await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.62)
      await p.waitForTimeout(250)
    },
  },
  { name: 'map-county-pinned', query: '?m=diabetes&c=28049&st=28' },
  { name: 'map-diff-lifeexp', query: '?m=lifeexp&mode=diff' },
  { name: 'map-states', query: '?geo=state&m=obesity' },
  { name: 'nyc-queens-tracts', query: '?view=nyc&ng=tract&nm=diabetes' },
  { name: 'map-missing-ky-pa', query: '?m=depression&st=21' },
  { name: 'compare', query: '?view=compare&a=28049&b=08097' },
  { name: 'compare-empty', query: '?view=compare' },
  { name: 'scatter', query: '?view=scatter&x=poverty&y=diabetes&c=36081' },
  { name: 'nyc-queens', query: '?view=nyc' },
  { name: 'nyc-all-uhf', query: '?view=nyc&ng=uhf&nz=all&nm=diabetes' },
  { name: 'story', query: '?view=story', fullPage: true },
  { name: 'about', query: '?view=about', fullPage: true },
]

const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
]

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
  const out = join(process.cwd(), args.out ?? 'screenshots')
  const only = args.only ? String(args.only).split(',') : null
  mkdirSync(out, { recursive: true })

  const server = await preview({ preview: { port: 4173, strictPort: false, open: false }, logLevel: 'error' })
  const base = server.resolvedUrls!.local[0].replace(/\/$/, '')
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
  const written: string[] = []
  const errors: string[] = []
  try {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 })
      for (const shot of SHOTS) {
        if (only && !only.some((o) => shot.name.startsWith(o))) continue
        const page = await ctx.newPage()
        page.on('pageerror', (e) => errors.push(`${shot.name}@${vp.label}: ${e.message}`))
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(`${shot.name}@${vp.label}: console: ${m.text()}`)
        })
        await page.goto(`${base}/${shot.query}`, { waitUntil: 'networkidle' })
        await page.waitForSelector('[data-ready="true"], .error-state', { timeout: 15000 }).catch(() => {})
        await page.waitForTimeout(900) // let transitions finish
        if (shot.act) await shot.act(page)
        if (shot.fullPage) {
          // scroll through so scroll-triggered sections reveal, then return to top
          await page.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += 400) {
              window.scrollTo(0, y)
              await new Promise((r) => setTimeout(r, 60))
            }
            window.scrollTo(0, 0)
          })
          await page.waitForTimeout(700)
        }
        // Fixed waits alone raced the scatter dots' transition; also wait until nothing is animating
        await page
          .waitForFunction(() => document.getAnimations().filter((a) => a.playState === 'running' && isFinite(Number(a.effect?.getComputedTiming().endTime))).length === 0, null, { timeout: 5000 })
          .catch(() => {})
        const file = join(out, `${shot.name}-${vp.label}.png`)
        await page.screenshot({ path: file, fullPage: shot.fullPage ?? false })
        written.push(file.replace(process.cwd() + '/', ''))
        await page.close()
      }
      await ctx.close()
    }
  } finally {
    await browser.close()
    server.httpServer.close()
  }
  console.log(written.join('\n'))
  if (errors.length) {
    console.log('\nBrowser errors:\n' + errors.join('\n'))
    process.exitCode = 1
  }
}

main()
