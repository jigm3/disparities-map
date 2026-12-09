# Progress

## Task 0 · Pre-flight (2026-12-09)

- Branch: `git checkout -b overnight && git push -u origin overnight` → `* [new branch] overnight -> overnight`
- Scaffold: `npm create vite@latest … --template react-ts`, copied into the repo. Deps: d3 7.9, topojson-client 3.1, us-atlas 3.0.1, @fontsource/source-serif-4, @fontsource/inter. Dev: vitest 5.1, playwright 1.65 (no browser download), tsx, @types/d3, @types/topojson-*.
- Chrome check: Playwright `chromium.launch({ executablePath: process.env.CHROME_PATH })` → `Chrome via Playwright: 158.0.8127.88 ok`
- Download: `npm run download` → 24 committed raw files plus 4 gitignored large files. The table with sizes and row counts is in `data/raw/manifest.json` and in the task 0 report.
- `npm test` → `Test Files 1 passed (1) · Tests 28 passed (28)` (checks the manifest and SHA-256 of every committed raw file, the PLACES county count of 3,143, and that each ACS extract has 5,602 rows)
- `npm run build` → `✓ built in 131ms` (template app; index JS 221.91 kB, gzip 69.15 kB)
- Screenshots: none yet (no UI work in task 0)
