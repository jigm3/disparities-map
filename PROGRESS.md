# Progress

## Task 0 · Pre-flight (2026-12-09)

- Branch: `git checkout -b overnight && git push -u origin overnight` → `* [new branch] overnight -> overnight`
- Scaffold: `npm create vite@latest … --template react-ts`, copied into the repo. Deps: d3 7.9, topojson-client 3.1, us-atlas 3.0.1, @fontsource/source-serif-4, @fontsource/inter. Dev: vitest 5.1, playwright 1.65 (no browser download), tsx, @types/d3, @types/topojson-*.
- Chrome check: Playwright `chromium.launch({ executablePath: process.env.CHROME_PATH })` → `Chrome via Playwright: 158.0.8127.88 ok`
- Download: `npm run download` → 24 committed raw files plus 4 gitignored large files. The table with sizes and row counts is in `data/raw/manifest.json` and in the task 0 report.
- `npm test` → `Test Files 1 passed (1) · Tests 28 passed (28)` (checks the manifest and SHA-256 of every committed raw file, the PLACES county count of 3,143, and that each ACS extract has 5,602 rows)
- `npm run build` → `✓ built in 131ms` (template app; index JS 221.91 kB, gzip 69.15 kB)
- Screenshots: none yet (no UI work in task 0)

## Task 1 · Data pipeline (2026-12-09)

- `npm run build-data` writes `public/data/`: us-counties.topo.json (797 KB), counties.json (461 KB), nyc.topo.json (381 KB), nyc-nta.json (45 KB), nyc-uhf.json (17 KB), asian-groups.json (11 KB), report.json (58 KB)
- Console report: `Counties: 3144 shapes, 3143 PLACES rows · PLACES not in shapes: [] · shapes not in PLACES: ["48301 Loving, TX"]`; missing PLACES measures: 188 counties each (120 KY + 67 PA + Loving TX); income: 1 (De Baca, NM); life expectancy: 84
- `npm test` → `Test Files 2 passed (2) · Tests 51 passed (51)`. Covers: one row per county shape (3,144) with mismatches reported by name; no NaN/Infinity in any output; every null listed in report.json; percentages 0–100 (county, NTA, UHF42); spot check of 6 counties (Los Angeles, Queens, Hinds, Anchorage, Capitol CT, Jefferson KY) against the raw PLACES, ACS and CHR files
- `npm run build` → `✓ built` (tsc now also type-checks scripts/ and tests/ via tsconfig.scripts.json)
- Screenshots: none (no UI in this task)

## Task 2 · US county map (2026-12-09)

- Map page (`?view=map`, the default): full-US choropleth of 3,144 counties, pre-projected Albers USA with Alaska and Hawaii insets. State borders are drawn on top from merged counties. Measure picker grouped by source. 7-class quantile legend shown above the map. Optional "vs. US" diverging color (PuOr, orange = worse). Gray hatch for missing data, with a data-generated legend note ("No data: all of Kentucky and Pennsylvania; 1 other county"). Hover tooltip (county, state, value, comparison with the US). Tapping on a phone pins the county and shows the tooltip. Clicking pins a county into the details panel (big number, vs-US, percentile, every measure with better/worse dots). Zoom to state (select box, details button, or search) with a 750 ms transition. 400 ms fill transitions when the measure changes. Takeaway title generated from the data (min/max county and fold gap). Source and year under the map. State lives in the query string (`m`, `c`, `st`, `mode`).
- `npm test` → `Test Files 3 passed (3) · Tests 60 passed (60)` (new tests/lib.test.ts: quantile bins, diverging direction for good/bad measures, generated sentences, regression, formatting)
- `npm run build` → `✓ built in 192ms`
- Screenshots (`npm run screenshot -- --only=map --out=screenshots/task2`): screenshots/task2/map-default-desktop.png, map-hover-desktop.png, map-county-pinned-desktop.png, map-diff-lifeexp-desktop.png, map-missing-ky-pa-desktop.png, plus the same five as `-phone.png`
- Fixes found by looking at the screenshots: the diverging ramp was inverted (purple meant worse), so it was flipped. The hatch thickened when zoomed in, so the map now has its own counter-scaled pattern. CDC's short name "Health Insurance" for ACCESS2 was misleading, so short labels were restated (CDC full names kept).
