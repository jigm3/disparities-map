# Morning report

Everything is on the `overnight` branch (pushed). `main` is untouched. PROGRESS.md opens with an evidence index: test and build results and screenshot paths for every task. All tasks 0–10, all 5 stretch items and all 6 parts of the second pass are done. `npm test` → 348 passed, `npm run build` → ✓ built, `npm run fact-check` → 372 checks, 0 failed, `npm run a11y -- --styles=all` → 0 serious or critical, `npm run lint` → 0 errors (7 warnings).

**The site is live** (the Pages workflow has been deploying from `overnight` successfully): https://jigm3.github.io/disparities-map/ · style gallery: https://jigm3.github.io/disparities-map/styles/

## Second pass: what changed

1. **Fact-check** ([docs/FACT-CHECK.md](docs/FACT-CHECK.md)). Every source was re-opened, every value re-derived by an independent script (`npm run fact-check`, 372 checks), and every page read as rendered. Eight fixes, most importantly:
   - **Life expectancy moved to County Health Rankings' March 2026 supplemental release (data years 2021–2023)**, which superseded the 2025 file the site used. The US value is now 77.6 years, and the story's pair changed from Navajo, AZ / Fairfax, VA to **Robeson, NC 67.3 / Fairfax, VA 85.0** (17.7 years apart).
   - Life expectancy now states its data years on screen, and shows CHR's 95% interval under extreme values (Oliver, ND: 107.9 years, interval 79.0–136.9). Values are kept exactly as published.
   - "Premature mortality" now says it is age-adjusted, "population-weighted" now says "adult-population-weighted", and a doubled year in a source line is gone.
2. **Test coverage: 98.9% of lines** on the data pipeline, downloader and model code (gate: 85%, `npm run coverage`). The tests rebuild every data file and compare it byte for byte, replay the downloader with a mocked network, and check the story's picks against a brute-force search. Table in PROGRESS.md › Part 2.
3. **Accessibility** ([docs/A11Y.md](docs/A11Y.md)). axe-core runs through Playwright on 17 page states at desktop and phone size, in all 8 styles, plus the gallery: **0 critical, 0 serious**. Fixed on the way: unlabeled colored dots (serious), heading order, the legend's role, and repeated landmarks in the gallery.
4. **Seven style pitches** ([docs/STYLE-PITCHES.md](docs/STYLE-PITCHES.md)): Broadsheet, Swiss, Instrument, Friendly, Brutalist, Glass and Blueprint (the wildcard). Each is a complete theme on shared design tokens, with its own type, colors, density, chart styling and motion.
   - Every style is tested for WCAG AA contrast and for map colors that stay distinct under three simulated kinds of color blindness.
   - Each had a test-driven round and 3 screenshot critique rounds; all findings are logged in the doc.
   - **The default look is unchanged** by this part: all 28 standard screenshots are pixel-identical.
   - **My ranking: 1 Broadsheet, 2 Swiss, 3 Instrument**, then Friendly, Glass, Blueprint, Brutalist. In short, keep the current look or move to Broadsheet for the public site, and offer Instrument as an opt-in analyst view. The reasons are at the end of the doc.
5. **Two critique rounds on the default** (PROGRESS.md › Part 5):
   - the story chart's region colors were indistinguishable under protanopia, and are fixed;
   - the phone nav clipped its last link;
   - phone headlines are a line shorter, so the map starts higher;
   - the story's cards now follow the sentence's order, and the two counties are circled on the map;
   - the story's cards sit side by side on phones.

## How to view each style

Add `?style=<id>` to any page address. The style then follows you through the nav, the tour and shared links:

| Style | Live link | Locally (after `npm run build && npm run preview`) |
|---|---|---|
| Current default | https://jigm3.github.io/disparities-map/ | http://localhost:4173/disparities-map/ |
| Broadsheet | https://jigm3.github.io/disparities-map/?style=broadsheet | http://localhost:4173/disparities-map/?style=broadsheet |
| Swiss | https://jigm3.github.io/disparities-map/?style=swiss | http://localhost:4173/disparities-map/?style=swiss |
| Instrument | https://jigm3.github.io/disparities-map/?style=instrument | http://localhost:4173/disparities-map/?style=instrument |
| Friendly | https://jigm3.github.io/disparities-map/?style=friendly | http://localhost:4173/disparities-map/?style=friendly |
| Brutalist | https://jigm3.github.io/disparities-map/?style=brutalist | http://localhost:4173/disparities-map/?style=brutalist |
| Glass | https://jigm3.github.io/disparities-map/?style=glass | http://localhost:4173/disparities-map/?style=glass |
| Blueprint | https://jigm3.github.io/disparities-map/?style=blueprint | http://localhost:4173/disparities-map/?style=blueprint |
| **All side by side** | https://jigm3.github.io/disparities-map/styles/ | http://localhost:4173/disparities-map/styles/ |

Combine it with any view, for example `?view=story&style=broadsheet` or `?view=compare&a=28049&b=08097&style=instrument`. The gallery has Screen (Map, Story, Compare, NYC, Explore, About) and Device (Desktop, Phone) switches. Screenshots of each style are in `docs/styles/` and inline in the pitches doc.

## Done (task number, one line each, with evidence pointer)

- **0. Pre-flight.** Branch, Vite + React + TS scaffold, fonts, Playwright on the installed Chrome, `scripts/download.ts`, SOURCES.md. Evidence: PROGRESS.md › Task 0 (file/size/row table, 28 tests).
- **1. Data pipeline.** `scripts/build-data.ts` → `public/data/`. 3,144 counties joined by FIPS and 262 NTAs. Nulls are explicit and listed in `public/data/report.json`. Evidence: PROGRESS.md › Task 1; `tests/data.test.ts` (5-county spot check against the raw files).
- **2. US county map.** Quantile legend, tooltip, pin, zoom to state, Albers USA, hatched missing data. Evidence: screenshots/task2/, screenshots/round-3/map-*.png.
- **3. Compare two places.** Autocomplete for both places, bars for every measure, gap sentences generated from the data. Evidence: screenshots/task3/, `tests/lib.test.ts` (gap wording).
- **4. Scatter explorer.** Any two measures, fitted line, r, locator map, highlighted counties, causation note. Evidence: screenshots/task4/.
- **5. NYC neighborhood view.** Queens-first with reset to all five boroughs; NTA (CDC PLACES/ACS) and UHF42 (NYC Community Health Survey) layers. Evidence: screenshots/task5/, screenshots/round-3/nyc-*.png.
- **6. Story page.** Five sections, every number computed from the data files, quotes checked against saved copies at build time. Evidence: screenshots/task6/story-desktop.png, story-phone.png.
- **7. About and sources.** CDC definitions, modeling and limits, missing data, data years, 11 citations. Evidence: screenshots/task7/.
- **8. Polish pass.** Skeletons, transitions, keyboard and focus, responsive layout, favicon, titles, URL state. Evidence: PROGRESS.md › Task 8, screenshots/task8/.
- **9. Visual QA loop.** 3 rounds of shoot → critique → fix. Evidence: PROGRESS.md › Task 9, screenshots/round-1/, round-2/, round-3/.
- **10. GitHub Pages.** `vite.config.ts` base, `.github/workflows/deploy.yml`, README.md. Evidence: PROGRESS.md › Task 10 (fresh-clone `npm ci && npm test && npm run build`).
- **Stretch: PNG export.** Map and Compare download a titled, sourced PNG. Evidence: screenshots/stretch/export-*.png.
- **Stretch: state toggle.** Method documented on the About page. Evidence: screenshots/stretch/map-states-*.png.
- **Stretch: animated tour.** 7 steps on the real map, compare and NYC views. Evidence: screenshots/stretch/tour-*.png, `node scripts/check-tour.mjs`.
- **Stretch: Queens census tracts.** 724 tracts from CDC PLACES. Evidence: screenshots/stretch/nyc-queens-tracts-*.png.
- **Stretch: self-audit.** First paint on a throttled phone went from 1.3 s to 0.55 s; the map is usable at 3.4 s (was 4.1 s) and the story at 4.8 s (was 6.1 s). Evidence: AUDIT.md, `node scripts/audit.mjs`.

## Not done or partial (why)

- **NYC Neighborhood Health Atlas: skipped.** It is a Tableau view with no downloadable file. The NYC Health Department's own survey measures come from its EHDP repository instead, at UHF42 level.
- **The CDC definitions on the About page can't be checked automatically.** cdc.gov refused the download script, so unlike the story's OMH/OMB quotes, there is no saved copy to check them against at build time. They are short verbatim fragments with links; spot-check two or three.
- **Kentucky and Pennsylvania are blank for all 8 CDC PLACES measures.** This is a gap in the source (2023 BRFSS), not a bug. It is explained on the map and the About page.
- **7 lint warnings remain** (style rules about fast refresh and setState in effects). 0 errors.

## Decisions I made that you should check (top 5 from DECISIONS.md)

1. **Crude prevalence, not age-adjusted** (Task 1). Every PLACES number is "share of adults". This makes US, state and NTA aggregates exact, but counties with older populations look worse on age-related conditions. Say if you'd rather show age-adjusted values.
2. **US and state values for PLACES are adult-population-weighted averages of the county estimates** (Task 1, stretch). CDC publishes no national or state rows in this file. The uninsured (18–64) measure is weighted by all adults, which is an approximation. ACS and life expectancy use the publishers' own US and state rows.
3. **Story picks are rules I chose** (Task 6). The life-expectancy comparison is limited to counties with 100,000+ residents (Robeson vs Fairfax), not the full 52.9–107.9 range driven by tiny counties. The NYC pair is the largest diabetes ratio among residential NTAs with 5,000+ adults within 3 miles. Both thresholds are printed on the page.
4. **County shapes from the Census 2024 cartographic file, not us-atlas** (Task 1). This is needed for Connecticut's 9 planning regions, which match PLACES 2025 and ACS 2024. As a result, all of Connecticut has no life expectancy, because the CHR file has Connecticut figures only for its former counties.
5. **ACS from the keyless table-based Summary File instead of api.census.gov** (Task 0). Same 2020–2024 5-year estimates. Poverty and uninsured are computed from detailed tables B17001 and B27001 rather than read from subject tables S1701 and S2701.

## Blockers (from BLOCKERS.md, with what you need to do)

- **api.census.gov needs an API key.** Worked around with the Summary File. *You:* nothing required. Optionally get a free key at https://api.census.gov/data/key_signup.html if you prefer the API.
- **The nyc.gov Community Health Profiles xlsx returns 403 to scripts.** *You (optional):* download `2026-chp-pud.xlsx` in a browser into `data/raw/` if you want the 59 community-district profiles.
- **The NYC Neighborhood Health Atlas has no file.** *You:* nothing; there is no download to fetch.
- **The cdc.gov PLACES methodology, FAQ and definitions pages return 403 to scripts.** *You (optional):* save them from a browser into `data/raw/` under the names in `scripts/download.ts`; then the build can check the About page's CDC quotes too.

## Things to verify by eye (anything factual on the story page)

Open `?view=story`. All of these come from the downloaded files, but a second pair of eyes against the publishers' own sites is worthwhile:

- **Part 1.** Among the 610 counties with 100,000+ residents, life expectancy runs from **67.3 years in Robeson, NC** to **85.0 in Fairfax, VA** (17.7 years apart). Check on countyhealthrankings.org, March 2026 supplemental release (data years 2021–2023).
- **Part 2.**
  - Diabetes **17.7%** in Chinatown-Two Bridges vs **4.3%** in Financial District-Battery Park City, which are **0.9 miles** apart (4.1×). The US figure is **12.1%**.
  - These are this project's tract-to-NTA aggregates of CDC estimates, not a CDC-published NTA figure. The page says so; check that the wording is clear enough.
- **Part 3.**
  - Table B02015 lists **27 groups in 4 regions**, and **25 of 27** have residents in Queens.
  - Largest is **Chinese, except Taiwanese: 245,276**; smallest is **Laotian: 62**.
  - Asian alone: **604,964**. B02018 counts **666,097** group responses.
  - Check on data.census.gov: ACS 5-year 2024, B02015/B02018, Queens County.
- **Part 4.**
  - No Tibetan line in either table. Nepalese **13,330 ±2,010**; Bhutanese **715 ±332**.
  - In the 2024 ACS Code Lists, "Tibetan" is **code 4026**, inside **Chinese (4020–4039)**. "Sherpa" is absent.
  - The page's inference: Tibetan responses are *most likely* in "Chinese, except Taiwanese". This is the most interpretive sentence on the site, so read it critically.
- **Part 5.** The HHS OMH and OMB SPD 15 quotes are verbatim, and the build checks them against saved copies in `data/raw/`. Check that the links still go to the same text.
- **The tour (▶ button) repeats the Part 1–2 numbers.** They are computed by the same code, so they should match the story exactly.

## How to look at it: exact commands

```bash
git fetch origin
git checkout overnight
npm install
```

Run the dev server, then open http://localhost:5173/:

```bash
npm run dev
```

Check the production build exactly as GitHub Pages will serve it, at http://localhost:4173/disparities-map/:

```bash
npm test
npm run build
npm run preview
```

Optional checks (with `npm run preview` running in another terminal; `CHROME_PATH` = your Chrome or Chromium binary):

```bash
node scripts/check-tour.mjs
node scripts/check-export.mjs
npm run build && node scripts/audit.mjs
```

Publishing is already working: every push to `overnight` deploys to https://jigm3.github.io/disparities-map/. For reference, or for a fork:
1. Turn on Pages once: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **To publish from `overnight` now:** add `overnight` under **Settings → Environments → github-pages → Deployment branches and tags**. By default only the default branch may deploy. Then re-run the latest "Deploy to GitHub Pages" run in the Actions tab, or push to `overnight` again.
3. **Or to publish from `main`:** merge `overnight` into `main`, either through a pull request on GitHub or locally with the commands below.
4. Either way, the site is served at `https://<your-user>.github.io/disparities-map/`.

```bash
git checkout main
git pull origin main
git merge overnight
git push origin main
```
