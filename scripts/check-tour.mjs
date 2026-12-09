// Steps through the tour (desktop + phone) against a running `vite preview` (port 4173), prints each step's URL and caption, saves screenshots/stretch/tour-*.png.
// Usage: npx vite preview --port 4173 & node scripts/check-tour.mjs   (CHROME_PATH = Chrome/Chromium binary)
import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' })
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const p = await b.newPage({ viewport: vp })
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
  await p.goto('http://localhost:4173/disparities-map/'); await p.waitForSelector('[data-ready="true"]')
  await p.getByRole('button', { name: /tour/i }).first().click()
  await p.waitForSelector('.tour')
  await p.getByRole('button', { name: 'Pause' }).click()
  const tag = vp.width > 1000 ? 'desktop' : 'phone'
  for (let i = 0; ; i++) {
    await p.waitForTimeout(1300)
    const t = await p.locator('.tour-title').textContent()
    console.log(tag, i, p.url().replace(/^.*\?/, '?'), '|', t, '|', await p.locator('.tour-text').textContent())
    await p.screenshot({ path: `screenshots/stretch/tour-${i}-${tag}.png` })
    const next = p.getByRole('button', { name: 'Next →' })
    if (!(await next.count())) break
    await next.click()
  }
  await p.getByRole('button', { name: 'Read the story' }).click()
  await p.waitForTimeout(400)
  console.log(tag, 'after exit', p.url().replace(/^.*\?/, '?'), 'tour cards:', await p.locator('.tour').count())
  await p.close()
}
await b.close()
