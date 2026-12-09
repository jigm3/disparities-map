// Clicks each "Download PNG" button against a running `vite preview` (port 4173) and saves the files to screenshots/stretch/.
// Usage: npx vite preview --port 4173 & node scripts/check-export.mjs   (CHROME_PATH = Chrome/Chromium binary)
import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' })
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
const base = 'http://localhost:4173/disparities-map/'
for (const [q, out] of [['?m=diabetes&c=28049&st=28', 'export-map-county.png'], ['?geo=state&m=obesity&mode=diff', 'export-map-states-diff.png'], ['?view=compare&a=28049&b=08097', 'export-compare.png']]) {
  await p.goto(base + q); await p.waitForSelector('[data-ready="true"]'); await p.waitForTimeout(1200)
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.getByRole('button', { name: /Download PNG/ }).click()])
  await dl.saveAs('screenshots/stretch/' + out)
  console.log(out, dl.suggestedFilename())
}
await b.close()
