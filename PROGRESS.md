# Progress

## Evidence index (tasks 1–10)

Each task's own section below has the full notes. These are the `npm test` and `npm run build` results recorded when the task was committed.

| Task | `npm test` | `npm run build` | Screenshots / other evidence |
|---|---|---|---|
| 1. Data pipeline | 51 passed | ✓ built | tests/data.test.ts (coverage, NaN, 0–100, 5-county spot check); public/data/report.json |
| 2. US county map | 60 passed | ✓ built in 192ms | screenshots/task2/ |
| 3. Compare | 60 passed | ✓ built | screenshots/task3/ |
| 4. Scatter | 60 passed | ✓ built | screenshots/task4/ |
| 5. NYC view | 60 passed | ✓ built | screenshots/task5/ |
| 6. Story | 66 passed | ✓ built | screenshots/task6/story-desktop.png, story-phone.png |
| 7. About | 66 passed | ✓ built | screenshots/task7/ |
| 8. Polish | 66 passed | ✓ built | screenshots/task8/ |
| 9. Visual QA (3 rounds) | 67 passed | ✓ built | screenshots/round-1/, round-2/, round-3/ |
| 10. GitHub Pages | 67 passed | ✓ built | screenshots/dev/ (base-path preview); fresh-clone `npm ci` + test + build |

Final state after all stretch items (2026-12-09, commit after MORNING.md): `npm test` → `Test Files 3 passed (3) · Tests 76 passed (76)`, exit 0; `npm run build` → `✓ built in 373ms`, exit 0.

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

## Task 3 · Compare two places (2026-12-09)

- Compare page (`?view=compare&a=FIPS&b=FIPS`): two accessible autocomplete comboboxes (arrow keys, Enter, Escape; matches county or state names, larger counties first), a swap button, and side-by-side bars for all 12 measures on a shared zero-based scale per row, with a US marker. Each row has a generated gap sentence (`gapSentence` in src/lib/insights.ts, e.g. "Diabetes is 2.0× as common in Hinds, MS as in Pitkin, CO (17.0% vs 8.4%)."). The headline is the widest relative gap among the PLACES health measures. The empty state offers data-driven example pairs (highest vs lowest county among counties with 100,000+ people). Missing values show a hatched bar and "No … estimate for X".
- `npm test` → `Test Files 3 passed (3) · Tests 60 passed (60)` (gap-sentence tests in tests/lib.test.ts check the wording is computed from the inputs)
- `npm run build` → `✓ built`
- Screenshots: screenshots/task3/compare-desktop.png, compare-phone.png, compare-empty-desktop.png, compare-empty-phone.png
- Fixes from the screenshots: the US marker overlapped value labels, so labels now get a background. The headline picked the ACS poverty measure, so it is now limited to PLACES health measures.

## Task 4 · Scatter explorer (2026-12-09)

- Explore page (`?view=scatter&x=…&y=…&c=…`): pick any two of the 12 county measures (plus a swap button). Every county with both values is a dot (2,956 for poverty × diabetes). Dashed OLS fit line clipped to the plot. Pearson r shown in the title and in a stat block, with a generated takeaway ("Counties with higher poverty tend to have higher diabetes — a strong positive relationship (r = 0.71)."). Delaunay nearest-dot hover with a tooltip. A compact locator map shows where the hovered or selected county is, with an "Open on the map" link that pins it on the map page. Click selects a county. The selected county (`c`) and compared counties (`a`, `b`) from the Compare page are highlighted and labelled. Dots animate (450 ms) when axes change. The "correlation isn't causation" sentence sits under the chart, with the source and the n of left-out counties.
- `npm test` → `Test Files 3 passed (3) · Tests 60 passed (60)` (regression() is unit-tested)
- `npm run build` → `✓ built`
- Screenshots: screenshots/task4/scatter-desktop.png, screenshots/task4/scatter-phone.png
- Fixes from the screenshots: the fit line ran past the plot area (now clipped); a selected county was a speck on the locator map (it now has a ring marker).

## Task 5 · NYC neighborhood view (2026-12-09)

- NYC page (`?view=nyc`): defaults to a Queens-focused view (other boroughs faded, map zoomed to Queens), with a one-click "Show all five boroughs" reset (and a Queens / All toggle). Two neighborhood systems, because the data come at two levels: **262 NTAs (2020)**, with the 8 CDC PLACES measures aggregated from census tracts plus ACS poverty and uninsured; and **42 UHF neighborhoods**, with NYC Community Health Survey 2022 diabetes, obesity, smoking, insurance and self-rated health, plus ACS poverty (2019–23) and premature death (2020) from the NYC Health Department's portal. Same design language as the national map: quantile legend, vs-NYC diverging mode, hatch for no data, solid gray for parks/cemeteries/airports (explained in the legend), tooltip (with 95% CI and the Health Department's small-numbers caution where given), pin a neighborhood into the details panel with every measure vs NYC, and highest/lowest lists. Takeaway title generated from the data.
- `npm test` → `Tests 60 passed (60)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/task5/nyc-queens-desktop.png, nyc-queens-phone.png, nyc-all-uhf-desktop.png, nyc-all-uhf-phone.png
- Fixes from the screenshots: the other boroughs competed with Queens (now faded to 28%); the segmented labels overflowed at 390 px (shorter labels, flexible buttons).

## Task 6 · Story page "Hidden in the Average" (2026-12-09)

- Story page (`?view=story`), 5 parts, every number computed at load from public/data files:
  1. Life expectancy among the 610 counties with at least 100,000 residents: Fairfax, VA 84.5 vs Navajo, AZ 67.1 (CHR 2025), with a locator map.
  2. The NYC NTA pair within 3 miles with the largest diabetes ratio: Chinatown-Two Bridges 17.7% vs Financial District-Battery Park City 4.3% (CDC PLACES, about 0.9 miles apart).
  3. Queens Asian groups from ACS B02015 (27 named groups in 4 regions; 25 with residents in Queens), bars with ± margins of error, plus the B02018 total.
  4. "Tibetan" is not a line in B02015 or B02018. In the Census Bureau's 2024 ACS Code Lists it is write-in code 4026, inside "Chinese" (4020-4039). The build reads this from the saved xlsx. No health claims are made about Tibetan or Himalayan communities.
  5. Three verbatim quotes (HHS Office of Minority Health; OMB SPD 15 in the Federal Register). The build fails if a quote is not in the saved page.
- SOURCES.md: added the ACS Code Lists, HHS OMH page and Federal Register notice. New tests check the quotes, the code-list finding and the absence of a Tibetan line.
- `npm test` → `Test Files 3 passed (3) · Tests 66 passed (66)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/task6/story-desktop.png (1440 wide, full page), screenshots/task6/story-phone.png (390 wide, full page)
- Fixes from the screenshots:
  - The phone page was 478 px wide because the Queens bar values ran past the column. Bars are now scaled to leave room for the label.
  - Fixed a missing space ("4regions").
  - Fixed the code-list region casing ("East Asian").
  - Dropped an unsourced "90%" from the margin-of-error note.
  - The full-page script now scrolls first so the fade-in sections render.

## Task 7 · About and sources page (2026-12-09)

- About page (`?view=about`) sections:
  - Table of contents.
  - The eight PLACES measures with CDC's case definitions, as short verbatim quotes linked to CDC's measure-definition pages, plus population and data year.
  - Census and CHR measure definitions as computed.
  - NYC Health Department UHF definitions from EHDP metadata.
  - How PLACES is modeled: MRP, model inputs and 1,000 draws (quoted from the CDC methodology page), plus the release's BRFSS years from the downloaded dataset description.
  - Limits (from the CDC FAQ): not for ranking overall health, compare confidence intervals and not point estimates, no trends, no program evaluation, no race/ethnicity breakdown, crude vs age-adjusted. Also ACS margins of error and NYC survey CIs.
  - Missing data, counted from report.json: KY 120, PA 67, Loving TX, life expectancy 84, De Baca NM income, 55 non-residential NTAs.
  - Data years table generated from the measure metadata.
  - This site's calculations.
  - 11 full citations, plus a collapsible table of all 36 downloaded files (size and rows from the manifest).
- New `public/data/about.json` from `npm run build-data` (PLACES metadata and manifest).
- cdc.gov refused scripted downloads of the methodology, FAQ and definition pages (HTTP 403, 2 attempts). Logged in BLOCKERS.md. The pages were read with a web-reading tool and are cited by link.
- `npm test` → `Test Files 3 passed (3) · Tests 66 passed (66)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/task7/about-desktop.png, screenshots/task7/about-phone.png
- Fixes from the screenshots:
  - Data-years rows were split per ACS table. They are now grouped by publisher.
  - A DOHMH source string repeated "Bureau of Vital Statistics". It is now de-duplicated.
  - "ntas" casing fixed.

## Task 8 · Polish pass (2026-12-09)

- Audit script (Playwright, run against `vite preview`) at 1440 and 390 px for every view. It checked horizontal overflow, the first 14 tab stops with a visible focus ring each, aria-labels on every chart SVG, page titles, and tap-to-pin on the US and NYC maps.
- Results before the fixes:
  - No overflow, and all charts were labeled.
  - The story's tab title read "Hidden in the Average · Hidden in the Average".
  - Explore and NYC had no keyboard way to pick a county or neighborhood.
  - On a phone, the controls filled the whole first screen.
- Changes:
  - Keyboard access: "Find a neighborhood" search on NYC (it switches to all boroughs if the pick is outside Queens) and "Highlight a county" search on Explore. Both use the existing ARIA combobox.
  - Phone layout: controls share rows (measure and color-by, then search and state), so the map starts about 150 px higher. Shorter search placeholder.
  - Every missing-data note in a legend now has a "Why?" link to About › Missing data. It scrolls to the section, and Back returns to the map.
  - `navigate()` moved to lib/url.ts and now takes a hash.
  - Story tab title is now "A data story · Hidden in the Average".
  - A 350 ms page fade-in on view change (switched off under prefers-reduced-motion).
  - Meta description, theme-color and Open Graph tags in index.html.
- Already in place from earlier tasks (verified by the audit):
  - Skeletons for every page.
  - d3 fill transitions on measure change.
  - Skip link, with focus moved to main on view change.
  - :focus-visible rings.
  - URL state for every view (m, c, st, mode, a, b, x, y, ng, nm, nz, nc).
  - Favicon.
  - Tap pins the county or neighborhood and shows its tooltip and details (audit: tap → `?m=diabetes&c=29179`, tooltip shown).
- `npm test` → `Test Files 3 passed (3) · Tests 66 passed (66)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/task8/ (all 12 states × 2 viewports)

## Task 9 · Visual QA loop (2026-12-09)

`scripts/screenshot.ts` (written in task 2 and extended since) captures 12 states × 2 viewports (1440×900 and 390×844), 24 PNGs per round. Story and About are captured full page. Each round was reviewed as contact sheets and crops.

**Round 1** (screenshots/round-1/), critique:
- Phone legends: the last two tick labels collided ("16.5%27.1%", "41.9%52.9%").
- Explore axes showed "10.0%" and "0.0%": a needless decimal on whole-number ticks.
- Zoomed to a state, the details panel still ranked US-wide counties. For Kentucky, where the state has no PLACES data, this was misleading.

Fixes:
- On phones, the last bin's start tick is hidden.
- New `fmtAxis()` drops ".0" on whole ticks (unit-tested).
- The panel now ranks "Highest/Lowest in {state}" when zoomed. If the state has no estimates it says so, with a "Why?" link.

**Round 2** (screenshots/round-2/). The round-1 fixes were confirmed by crops. New critique:
- About on a phone: the 4-column Data years table cut off the Measures column.
- The premature-mortality source repeated "New York City Bureau of Vital Statistics" (it came that way from the EHDP metadata).
- Story part 2: the NYC pair was a speck on a whole-city map, and the text read "X (Manhattan) and Y (Manhattan)".
- The story said "(see section 5)" but the sections are labeled "Part".

Fixes:
- Data years becomes labeled stacked cards at ≤600 px.
- build-data de-duplicates EHDP source lists.
- The story map zooms to the pair's borough when both are in the same one, and the text reads "Two Manhattan neighborhoods, X and Y, …".
- Changed to "see part 5".

**Round 3** (screenshots/round-3/). Checked the stacked table (phone), the story part 2 map (phone and desktop) and the source string, all fixed. No overflow at 390 px on any view (task 8 audit). No page errors or console errors during capture.

- `npm test` → `Test Files 3 passed (3) · Tests 67 passed (67)`
- `npm run build` → `✓ built`

## Task 10 · Ready for GitHub Pages (2026-12-09)

- `vite.config.ts`: `base` is `/disparities-map/` for `build` and `preview`, `/` for dev. It can be overridden with `BASE_PATH`. Built `dist/index.html` references `/disparities-map/favicon.svg` and `/disparities-map/assets/…`. Data loads through `import.meta.env.BASE_URL`, and no root-absolute paths remain in src/ (grep).
- Preview under the base path: `npm run screenshot -- --only=map-default,nyc-queens,story,about --out=screenshots/dev` loaded every page (all reached `data-ready`).
- `.github/workflows/deploy.yml` runs on push to main and on manual dispatch: `npm ci`, then `npm test`, then `npm run build` with BASE_PATH=/<repo>/, then upload-pages-artifact and deploy-pages. Valid YAML. It will not run until `overnight` is merged into `main` and Pages is set to "GitHub Actions".
- CI simulation: a fresh `git clone` of the committed tree in a scratch folder. `npm ci` → added 150 packages, `npm test` → 67 passed, `npm run build` → ✓ built. This shows CI needs no gitignored files.
- `README.md`: what it is, two screenshots (screenshots/round-3/map-default-desktop.png, nyc-queens-desktop.png), how to run, deploying, data sources, limitations.
- `npm test` → `Test Files 3 passed (3) · Tests 67 passed (67)`
- `npm run build` → `✓ built`
- Pushed to `overnight` only.

## Stretch · State-level toggle (2026-12-09)

- Map › Show: Counties | States (`?geo=state`). A layer of state shapes fades in over the counties (400 ms opacity, with fills on the same d3 transition).
  - The legend uses quantiles of the 51 state values, and the takeaway title ranks states.
  - The tooltip gives the state value vs US.
  - The details panel lists all states, highest first.
  - Clicking a state drills down to its counties (zoomed).
- Data: `counties.json` has a new `states` array, plus `measures[].stateMethod`.
  - PLACES: adult-population-weighted average of the state's counties (`totalpop18plus`).
  - ACS: the Census Bureau's state rows (GEO_ID 0400000USxx).
  - Life expectancy: CHR state rows (county code 000).
  - Kentucky and Pennsylvania are null for PLACES.
- The method is documented on About › How this site calculates its numbers, in the map's source note and in DECISIONS.md.
- Tests (+4):
  - 51 states.
  - New York diabetes equals the weighted mean recomputed from the raw CSV.
  - KY and PA are null.
  - NY income and life expectancy equal the raw ACS and CHR state rows.
- `npm test` → `Tests 71 passed (71)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/stretch/map-states-desktop.png, map-states-phone.png

## Stretch · PNG export (2026-12-09)

- "↓ Download PNG" under the map (county or state level, value or vs-US mode, any zoom) and on Compare. The export module (`src/lib/exportPng.ts`) is lazy-loaded on click, so it adds nothing to the initial bundle.
- Map export:
  - The on-screen SVG is cloned with its computed styles inlined (fill, stroke, vector-effect…), so zoomed borders keep their on-screen width.
  - It is drawn at 2× on a canvas with the kicker, takeaway title, legend (quantile bins or diverging gradient, plus the missing-data swatch and note), source line and site name.
- Compare export: redrawn on canvas from the data. Two bars per measure with the US line, value labels on a background patch, the key, title and source line.
- Fixes found by checking the files:
  - Zoomed borders came out thick, because vector-effect was not inlined.
  - The US line ran through value labels.
  - The sources list repeated "(2020–2024)". This was fixed in the on-page note too.
- Check: `scripts/check-export.mjs` (Playwright) clicked each button and saved the downloads (2400 px wide):
  - screenshots/stretch/export-map-county.png
  - screenshots/stretch/export-map-states-diff.png
  - screenshots/stretch/export-compare.png
- `npm test` → 71 passed. `npm run build` → ✓ built.

## Stretch · Queens census-tract view (2026-12-09)

- NYC › Neighborhoods › "Queens tracts" (`?view=nyc&ng=tract`):
  - 724 Queens tracts with land. CDC has estimates for 684; the 40 without are hatched.
  - The 8 PLACES measures plus ACS poverty and uninsured.
  - Quantile or vs-NYC colors, tooltip, pin, highest/lowest in Queens, and "Find a tract" search. Tract names carry their NTA, e.g. "Tract 426 (St. Albans)".
- Data: `npm run download -- cb_2024_36_tract` → cb_2024_36_tract_500k.zip (1.8 MB). `build-data` writes `queens-tracts.topo.json` (158 KB) and `nyc-tract.json` (123 KB), both loaded only for this view. `report.json › queensTracts` lists the tracts without estimates.
- Tests (+2):
  - Every PLACES value in nyc-tract.json equals the raw tract CSV (more than 4,000 values checked).
  - Tracts absent from PLACES are null.
- `npm test` → `Tests 74 passed (74)`
- `npm run build` → `✓ built`
- Screenshots: screenshots/stretch/nyc-queens-tracts-desktop.png, nyc-queens-tracts-phone.png

## Stretch · Animated tour (2026-12-09)

- "▶ Take the 1-minute tour" on the map and "▶ See the key comparisons on the map" on the story (`?tour=N`). The tour has 7 steps that move the real views:
  1. US life-expectancy map
  2. Zoom to Navajo, AZ
  3. Zoom to Fairfax, VA
  4. Compare the two
  5. NYC: Chinatown-Two Bridges
  6. NYC: Financial District-Battery Park City
  7. Back to the story
- Captions are computed from the same data and the same picks as the story (`src/lib/storyPicks.ts`, now shared by StoryPage and Tour), so the tour and the story can't disagree.
- Controls: autoplay every 6.5 s (off when the user prefers reduced motion), Play/Pause, Back, Next, ✕ and Esc. Browser Back/Forward still work. On phones the card sits at the bottom and the page scrolls the map into view above it.
- Fixes found by checking:
  - The Next button turned invisible on hover.
  - On phones the map was hidden under the card.
- Check: `node scripts/check-tour.mjs` walked all 7 steps at 1440×900 and 390×844. Every URL and caption matched (for example "Fairfax, VA · 84.5 yrs: the highest among those counties, 17.4 years more than Navajo, AZ" and "Financial District-Battery Park City · About 0.9 miles away: 4.3%. Chinatown-Two Bridges is 4.1× as high."). Exit leaves `?view=story` with no tour card.
- Screenshots: screenshots/stretch/tour-{0..6}-{desktop,phone}.png
- `npm test` → `Tests 74 passed (74)`
- `npm run build` → `✓ built`. The tour chunk is 4.0 kB and lazy-loaded.

## Stretch · Lighthouse-style self-audit (2026-12-09)

- `node scripts/audit.mjs` (after `npm run build`) serves dist/ with gzip, as GitHub Pages does. It loads every page 3 times with the cache off, on a Lighthouse-style throttled phone (150 ms RTT, 1.6 Mbps, 4× CPU) and on unthrottled desktop. It records first contentful paint, largest contentful paint, the time until charts are drawn (`data-ready`), bytes and requests, plus the size of every bundle and data file. Results are in **AUDIT.md**, with the before/after table.
- Findings and fixes (throttled phone):
  1. First paint waited for the JavaScript. Fixed with a static header and loading block in index.html: FCP 1.3 s → 0.55 s on every page.
  2. Data downloads waited for the JavaScript. Fixed by starting each page's data files from index.html. Map ready 4.10 → 3.44 s, Story 6.06 → 4.77 s.
  3. Compare loaded US shapes it doesn't draw: 565 → 354 kB, ready 3.46 → 2.50 s.
  4. Largest data file (us-counties.topo.json): unused county names removed, 797 → 588 kB raw.
  5. NYC and tract shapes re-quantized to about 5 m and 2 m: nyc.topo.json 122 → 81 kB gzip.
- Checks:
  - The shell's header lines up with the real header (Playwright bounding boxes identical at 1440 and 390 px).
  - Zoomed NTA and tract maps checked by eye at 2×.
  - `scripts/check-tour.mjs` and `scripts/check-export.mjs` pass.
  - `npm run build-data` changed only the 3 shape files.
- Tests (+2): every file index.html starts downloading exists, and every file loaded through data.ts is on that list.
- `npm test` → `Tests 76 passed (76)`
- `npm run build` → `✓ built`

## Wrap-up (2026-12-09)

- README lists the stretch features (state view, PNG export, Queens tracts, tour) and the audit and check scripts.
- `npm run lint` (oxlint): 0 errors. Fixed one real warning: the map's Highest/Lowest lists were a component defined inside render, so they remounted every time. Now a module-level `RankList`; checked that California's lists render and that clicking pins the county. The 7 warnings left are style-level: fast-refresh export rules, setState in effects.
- `npm test` → `Tests 76 passed (76)`
- `npm run build` → `✓ built`

## Second pass · Part 1: fact-check (2026-12-09)

- Log: **docs/FACT-CHECK.md**. Checker: `scripts/fact-check.mjs` (`npm run fact-check` after `npm run build`). It re-derives every value with its own code and reads the rendered text of every page.
- Every source re-opened:
  - All 37 manifest URLs were re-fetched. Every file is identical to its saved copy, apart from two harmless differences: Cloudflare email tokens, and the dataset's view counters.
  - All 26 CDC quotes are verbatim on the live pages.
  - The OMH and Federal Register quotes are in saved copies identical to the live pages.
- Fixed:
  1. Life expectancy now comes from CHR's March 2026 supplemental release (2021–2023), replacing the superseded 2025 annual file. The story's pair is now Robeson, NC 67.3 / Fairfax, VA 85.0.
  2. Life-expectancy data years now come from the CHR codebook.
  3. CHR's 95% intervals are shown for extreme and pinned counties (Oliver, ND 107.9, interval 79.0–136.9).
  4. The premature mortality measure is labelled "age-adjusted rate".
  5. The US-value weighting now says "adult-population-weighted".
  6. A duplicated year in source lines is gone; one `sourceLine()` helper writes them all.
  7. The About page reads the ACS years from the data, and explains the Connecticut gap.
- Result: `npm run fact-check` → `372 checks, 0 failed`.
- `npm test` → `Tests 79 passed (79)`
- `npm run build` → `✓ built`
- Visual check of the new life-expectancy note and story part 1 (by eye); the full screenshot rounds are in Parts 4–5.

## Second pass · Part 2: test coverage (2026-12-09)

- `npm run coverage` (Vitest with V8 coverage; config in `vitest.config.ts`) measures the data and model code: `scripts/build-data.ts`, `scripts/download.ts`, and `src/lib/{data,format,insights,scales,storyPicks,url}.ts`. The run fails below 85% lines. `src/lib/exportPng.ts` is left out because it is canvas drawing; `scripts/check-export.mjs` checks it in a real browser.
- Before: 14.9% lines. After:

| File | Lines | Branches | Functions |
|---|---:|---:|---:|
| **All** | **98.94% (659/666)** | 91.16% | 97.24% |
| scripts/build-data.ts | 98.62% (358/363) | 87.84% | 97.76% |
| scripts/download.ts | 100% (104/104) | 83.87% | 94.11% |
| src/lib/data.ts | 100% (19/19) | 100% | 100% |
| src/lib/format.ts | 100% (28/28) | 100% | 100% |
| src/lib/insights.ts | 100% (90/90) | 95.79% | 100% |
| src/lib/scales.ts | 100% (18/18) | 66.66% | 100% |
| src/lib/storyPicks.ts | 100% (19/19) | 100% | 100% |
| src/lib/url.ts | 92% (23/25) | 100% | 81.81% |

- What the new tests check:
  - **`tests/pipeline.test.ts`**
    - Re-runs the whole data build into a temporary folder. All 11 output files must match the committed `public/data/` byte for byte, apart from the build date. That proves the committed outputs come from `data/raw/`.
    - Replays the downloader for one source of each of the 12 kinds (csv, Socrata metadata, HTML, xlsx, zip, pipe table, ACS Summary File plus its extract, Census groups, GeoJSON, EHDP columns, JSON array, PDF plus its pdftotext copy). `fetch` serves the committed bytes. The manifest it writes must match the committed one: hash, size, rows and columns.
    - The failure path: a 404 is retried once, then reported, and the exit code is set.
    - The helpers: `num`, `chrYears` (including refusing text without the years), `readAcs` (jam values become null), `uninsuredLines` (18 lines), `acsDerived` (zero denominators and missing parts), `readXlsxSheet`, `htmlText`.
  - **`tests/model.test.ts`**
    - `load()`: caching, the prefetch hand-off and its fallback, and HTTP errors.
    - The story picks on the real data, each checked against an independent brute-force search: Robeson, NC / Fairfax, VA out of 610 counties, and the NYC pair within 3 miles.
    - URL state with a fake window: patching, push and replace, popstate, modified clicks, and the tour.
    - Every branch of the sentence and format helpers, for every unit.
    - Every committed measure's source line names its year exactly once.
- Refactors for testability, with no behaviour change:
  - `build-data.ts` and `download.ts` export `main()`, run only when called directly, and take their output folder from an environment variable.
  - `url.ts` has a pure `patchSearch()` and a `setQuery()` that `useQuery`/`hrefFor` share. Before, the patch logic was written twice.
- Uncovered lines left:
  - `useQuery`'s two lines, a React hook that the e2e tests exercise.
  - The build's console summary at the end.
  - One defensive throw.
- `npm test` → `Tests 132 passed (132)`
- `npm run build` → `✓ built`

## Second pass · Part 3: accessibility audit (2026-12-09)

- `npm run a11y` (scripts/a11y.mjs) runs axe-core 4.11 via @axe-core/playwright with tags WCAG 2.0/2.1/2.2 A and AA plus best-practice.
  - It covers 18 states × 2 viewports (1440×900 and 390×844), with reduced motion.
  - The states: map default, county pinned, difference from US, state level, state with missing data, county search list open, compare, compare empty, scatter, NYC neighborhoods, NYC neighborhood pinned, Queens tracts, all UHF areas, story (scrolled through so every section is revealed), about, and two tour steps.
  - The style gallery is added in Part 4.
  - Log: **docs/A11Y.md**.
- Round 0 found 2 serious and 18 moderate:
  - **Serious, `aria-prohibited-attr`.** The better/worse dots in the pinned county's table (and the same pattern on the NYC page) had `aria-label` on a bare `<span>`, so screen readers could drop the label. Fixed with `role="img"`.
  - **Moderate, `heading-order`.** The rank-list headings ("Highest in …", "All states, highest first") were `<h3>` straight after the page's `<h1>`. They are now `<h2>`, with the same look.
  - The legend's `aria-label` sat on a `<div>` with no role, which axe flagged as "needs review". It now has `role="group"`.
- Round 1: **36 loads, 0 critical, 0 serious, 0 moderate, 0 minor.**
- Results axe could not decide ("needs review"), checked by hand:
  - **color-contrast:** axe can't compute a background behind the select (arrow gradient) or the legend (overlapping swatches). Measured in the browser against the nearest opaque background:
    - select and search text: 17.1:1
    - legend title: 16.3:1
    - legend sub-text: 6.6:1
    - legend ticks and diverging labels: 10.6:1
    - All pass AA.
  - **label-content-name-mismatch:** the ×, ✕ and ⇄ buttons are symbol-only. WCAG 2.5.3 doesn't count symbols as text, so their aria-labels ("Unpin county", "Swap axes") are correct.
- `npm test` → `Tests 132 passed (132)`
- `npm run build` → `✓ built`
- `npm run fact-check` → `372 checks, 0 failed`

## Second pass · Part 4: seven style pitches (2026-12-09)

- **Shared design tokens.** Every color, font stack, radius, shadow, easing curve and a motion multiplier in `src/index.css` is now a custom property. The same values live in `src/styles/themes.ts`, and a test keeps the two identical. Charts read the active style too: map classes, the difference map, the legend, scatter dots, hatching, the locator map and the PNG export.
- **Seven complete styles**, chosen with `?style=<id>`: `broadsheet`, `swiss`, `instrument`, `friendly`, `brutalist`, `glass`, and the wildcard `blueprint`.
  - Each has its own fonts (self-hosted Fontsource), palette, layout density, chart treatment and motion, in a scoped stylesheet `src/styles/themes/<id>.css` that loads only when chosen.
  - The style follows the reader through nav links, the tour and shared links.
  - A non-default style keeps the page hidden until its stylesheet is in, so there's no flash of the default look.
- **Default unchanged.** `npm run screenshot` compared with the shots taken before this part: **0 of 28 files differ**, in two runs after the last change.
  - The screenshot scripts now also wait until no CSS transition is running. A fixed wait sometimes caught the scatter dots mid-move, which flagged a different file on each run.
- **Contrast and color-vision checks** (`tests/themes.test.ts`, run for every style on every `npm test`):
  - Text is ≥ 4.5 : 1 on every surface and gradient stop; data marks and focus rings are ≥ 3 : 1.
  - Under normal vision and simulated protanopia, deuteranopia and tritanopia (Machado 2009, CIEDE2000):
    - map classes are monotonic in lightness, with adjacent classes ΔE ≥ 5;
    - worse, same and better are ≥ 15 apart;
    - compare A and B are ≥ 20 apart;
    - region colors are ≥ 8 apart.
  - The numbers per style are in docs/STYLE-PITCHES.md (`npx tsx scripts/style-metrics.ts`).
- **Gallery:** `/disparities-map/styles/` (`styles/index.html`, `src/gallery/`) shows all seven styles side by side as live, scaled iframes.
  - Each card has the style's name, concept, map and difference swatches, interface colors, fonts, who it suits, and open links.
  - It offers 6 screens × desktop or phone, kept in its URL.
  - No console errors; no sideways scroll at 390px.
- **Critique-and-fix rounds:** a round 0 from the color tests, then 3 screenshot rounds per style (8 screens × desktop and phone, 112 shots a round). All findings and fixes are logged in docs/STYLE-PITCHES.md. Among the bugs fixed:
  - phone map grids overlapping the panel;
  - invisible tour buttons in Blueprint and Glass;
  - a phone page that scrolled sideways in four styles (measured; now 0 in all seven on 6 screens).
- **docs/STYLE-PITCHES.md:**
  - for each style: its concept, who it suits, design notes, strengths and weaknesses, and map and story screenshots at desktop and phone size (32 images, `docs/styles/`, palette-reduced to 2.8 MB);
  - the measured contrast and color-vision table;
  - the round log;
  - a ranked recommendation: 1 Broadsheet, 2 Swiss, 3 Instrument, 4 Friendly, 5 Glass, 6 Blueprint, 7 Brutalist.
- **Accessibility:** `npm run a11y -- --styles=all` audited **274 page loads**: 17 states × 2 viewports × 8 styles, plus the gallery at both sizes. Result: **0 critical, 0 serious**.
  - The 2 moderate results were in the gallery (`landmark-unique`: its eight live previews repeated the app's landmarks). Fixed:
    - each preview is now `inert`, with a labelled `role="img"` wrapper;
    - the gallery's own header and main are named.
  - `npm run a11y -- --only=gallery` → 2 loads, 0 issues. docs/A11Y.md holds the full 274-load run; a full rerun follows Part 5.
- `npm test` → `Tests 347 passed | 1 skipped (348)`. The skip is the default style's region-color check, which is handled in Part 5.
- `npm run build` → `✓ built` (two pages: the app and styles/)
- `npm run fact-check` → `372 checks, 0 failed`

## Second pass · Part 5: two critique-and-fix rounds on the default style (2026-12-09)

**Round 1.** The 28 standard screenshots (14 states × desktop and phone) were reviewed as contact sheets, and the code was checked against what they showed.

| Finding | Fix |
|---|---|
| Story chart: Central Asian purple and East Asian navy measured ΔE 3.0 under simulated protanopia; the gray "catch-all" bars were 2.57 : 1 | Ochre `#a87900` and gray `#8f877b`: smallest ΔE 8.2 in all four kinds of vision, every bar ≥ 3 : 1. The region test now runs for the default too (no more skipped test) |
| Phone nav: the last link lost 8px of its padding (the About underline was cut) | Phone link padding 0.55 → 0.45rem; measured 0 clipping in all 8 styles on 6 screens |
| Phone map pages: five-line headlines pushed the map below the fold | Phone headline 1.45 → 1.3rem: four lines, and the map starts about 35px higher |
| Story: the cards read 85.0 then 67.3, the reverse of the sentence above them | Cards in sentence order |

**Round 2.** The round-1 result was re-shot, plus the tour, difference map, story and compare at both sizes.

| Finding | Fix |
|---|---|
| Story map: Robeson and Fairfax were thin outlines, hard to find on the whole-US map | Each is circled with a ring and halo (works in every style; checked in default and Instrument); caption and alt text say "circled" |
| Phone story: the two stacked cards took ~330px for two numbers | Side by side on phones with smaller numbers. Brutalist's gap label and Glass's padding adjusted to fit; no card overflows in any style |
| Checked and left alone | Scatter label (already has a halo), tour card position, compare bars and US-value ticks, phone legends |

- Verification: round 2's standard screenshots differ from round 1's only on the story pages; the default otherwise matches.
- `npm test` → `Tests 348 passed (348)`
- `npm run build` → `✓ built`
- `npm run fact-check` → `372 checks, 0 failed`
- `npm run a11y -- --styles=all` after both rounds → **274 page loads, 0 violations at any level** (17 states × 2 viewports × 8 styles, plus the gallery at both sizes; docs/A11Y.md).
- Docs screenshots in `docs/styles/` regenerated, so the pitches show the shared fixes.

## Second pass · Part 6: MORNING.md (2026-12-09)

- MORNING.md now opens with the live site and gallery links, a "Second pass: what changed" summary (fact-check, coverage, accessibility, styles, default rounds), and a table of how to view each style live or locally. Stale first-pass facts were corrected: the Navajo/Fairfax pair, the CHR 2025 references, "no data years on screen", and "not deployed yet". The Pages workflow has deployed `overnight` successfully, and `/disparities-map/styles/` answers 200.
- `npm test` → `Tests 348 passed (348)`
- `npm run build` → `✓ built`
