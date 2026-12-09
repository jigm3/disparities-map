// Lighthouse-style self-audit. Run `npm run build` first, then `node scripts/audit.mjs`.
// It serves dist/ under /disparities-map/ with gzip, the way GitHub Pages serves it.
// Reports:
// - bundle and data file sizes (raw and gzip)
// - per page: first contentful paint, largest contentful paint, "data ready" time (charts drawn),
//   bytes transferred and request count.
// Each page is loaded in two profiles: a phone on Lighthouse's "slow 4G" mobile throttling
// (150 ms RTT, 1.6 Mbps down, 4× CPU slowdown) and an unthrottled desktop.
// The results are written to AUDIT.md.   CHROME_PATH = Chrome/Chromium binary.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { chromium } from 'playwright'

const BASE = '/disparities-map/'
const DIST = path.resolve('dist')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.svg'])
const kb = (n) => (n / 1024).toFixed(1) + ' kB'

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (!p.startsWith(BASE)) { res.writeHead(404); return res.end() }
  p = path.join(DIST, p.slice(BASE.length) || 'index.html')
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(DIST, 'index.html')
  const ext = path.extname(p)
  let body = fs.readFileSync(p)
  const headers = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' }
  if (COMPRESS.has(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { body = zlib.gzipSync(body, { level: 6 }); headers['content-encoding'] = 'gzip' }
  res.writeHead(200, headers); res.end(body)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}${BASE}`

// --- static sizes
const files = (dir) => fs.readdirSync(dir).map((f) => path.join(dir, f)).filter((f) => fs.statSync(f).isFile())
const sizeRow = (f) => { const b = fs.readFileSync(f); return { file: path.relative('.', f), raw: b.length, gz: zlib.gzipSync(b, { level: 6 }).length } }
const code = files(path.join(DIST, 'assets')).filter((f) => /\.(js|css)$/.test(f)).map(sizeRow).sort((a, b) => b.gz - a.gz)
const data = files(path.join(DIST, 'data')).map(sizeRow).sort((a, b) => b.raw - a.raw)
const fonts = files(path.join(DIST, 'assets')).filter((f) => /\.woff2?$/.test(f))

// --- page timings
const PAGES = [['Map (home)', ''], ['Compare', '?view=compare'], ['Explore', '?view=scatter'], ['NYC', '?view=nyc'], ['Story', '?view=story'], ['About', '?view=about']]
const PROFILES = [
  { name: 'Phone, slow 4G, 4× CPU', viewport: { width: 390, height: 844 }, net: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }, cpu: 4 },
  { name: 'Desktop, unthrottled', viewport: { width: 1440, height: 900 }, net: null, cpu: 1 },
]
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
const results = []
for (const prof of PROFILES) {
  for (const [label, q] of PAGES) {
    const runs = []
    for (let i = 0; i < 3; i++) {
      const ctx = await browser.newContext({ viewport: prof.viewport })
      const page = await ctx.newPage()
      const cdp = await ctx.newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
      if (prof.net) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...prof.net })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu })
      let bytes = 0, requests = 0
      cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; requests++ })
      await page.addInitScript(() => {
        window.__lcp = 0
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
        new MutationObserver(() => { if (!window.__ready && document.querySelector('[data-ready="true"]')) window.__ready = performance.now() })
          .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ready'] })
      })
      await page.goto(origin + q)
      await page.waitForFunction(() => window.__ready, null, { timeout: 120000 })
      await page.waitForTimeout(500)
      const m = await page.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, lcp: window.__lcp, ready: window.__ready }))
      runs.push({ ...m, bytes, requests })
      await ctx.close()
    }
    const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[1]
    const r = { profile: prof.name, page: label, fcp: med('fcp'), lcp: med('lcp'), ready: med('ready'), bytes: med('bytes'), requests: med('requests') }
    results.push(r)
    console.log(r.profile.padEnd(24), r.page.padEnd(11), 'FCP', Math.round(r.fcp), 'LCP', Math.round(r.lcp), 'ready', Math.round(r.ready), kb(r.bytes), r.requests + ' req')
  }
}
await browser.close(); server.close()

const ms = (v) => (v / 1000).toFixed(2) + ' s'
const md = [
  '# Self-audit', '',
  `Generated by \`node scripts/audit.mjs\` on ${new Date().toISOString().slice(0, 10)}. dist/ is served with gzip, as GitHub Pages serves it, and the cache is disabled, so every visit is a first visit. Times are the median of 3 loads.`, '',
  '"Data ready" is when the page has drawn its charts from the data files. That is when the page is usable; FCP only shows the header and loading skeleton.', '',
  '## Time to first render', '',
  '| Profile | Page | First contentful paint | Largest contentful paint | Data ready | Transferred | Requests |', '|---|---|--:|--:|--:|--:|--:|',
  ...results.map((r) => `| ${r.profile} | ${r.page} | ${ms(r.fcp)} | ${ms(r.lcp)} | ${ms(r.ready)} | ${kb(r.bytes)} | ${r.requests} |`), '',
  '## JavaScript and CSS bundles', '', '| File | Raw | Gzip |', '|---|--:|--:|',
  ...code.map((r) => `| ${r.file.replace(/-[\w-]{8}\./, '.')} | ${kb(r.raw)} | ${kb(r.gz)} |`),
  `| **Total** | **${kb(code.reduce((s, r) => s + r.raw, 0))}** | **${kb(code.reduce((s, r) => s + r.gz, 0))}** |`, '',
  `Fonts: ${fonts.length} font files ship in dist/assets (Inter and Source Serif 4, every unicode subset in woff2 and woff). The browser downloads only the subsets and weights a page uses; see the request counts above.`, '',
  '## Data files (largest first)', '', '| File | Raw | Gzip |', '|---|--:|--:|',
  ...data.map((r) => `| ${r.file} | ${kb(r.raw)} | ${kb(r.gz)} |`), '',
]
// Keep the hand-written notes (everything from the marker on) when rewriting the measurements.
const MARK = '<!-- notes: kept when scripts/audit.mjs reruns -->'
const prev = fs.existsSync('AUDIT.md') ? fs.readFileSync('AUDIT.md', 'utf8') : ''
fs.writeFileSync('AUDIT.md', md.join('\n') + (prev.includes(MARK) ? '\n' + prev.slice(prev.indexOf(MARK)) : ''))
console.log('wrote AUDIT.md')
