# Hidden in the Average: an interactive US health disparities map

## Mission

Build a beautiful, fast, static web app that shows how health differs from place to place in the US, from counties down to NYC neighborhoods. It ends with a short story page on what the data cannot see: small communities, such as Himalayan and Tibetan New Yorkers, who disappear inside the single "Asian" category most health data uses.

The audience is a curious non-expert, such as a med school interviewer or a scholarship reader. It should feel like a polished piece of data journalism, not a class project.

## Overnight rules (read these first, follow them all night)

1. **Nobody is awake to answer you.** Never ask a question or wait for input. When you hit a choice, pick the most reasonable option, write it in `DECISIONS.md` (one line: the choice and why), and keep going.
2. **When something is blocked** (a download fails, a permission is denied, a dataset changed shape), log it in `BLOCKERS.md`, find a workaround or skip that piece, and move on to the next task. Never retry the same blocked action more than twice.
3. **Work through the tasks in order.** After each task: run `npm test` and `npm run build`, fix failures, check the box in this file, add a line to `PROGRESS.md` with the evidence (the commands you ran, a short excerpt of their output, and screenshot paths), then commit with a clear message.
4. **Work on the `overnight` branch and push after every task** (`git push origin overnight`). Never push to `main` or force-push; both are blocked on purpose. Pushing after each task means nothing is lost if this cloud session stops.
5. **Every number on screen must come from a real downloaded file.** Never type a statistic from memory. Never invent data, sample values or placeholder numbers that could be mistaken for real ones. Each dataset gets an entry in `SOURCES.md`: title, publisher, URL, release or year, date downloaded.
6. **Stay in this folder.** Don't read or write anything outside the repo.
7. **Use free resources only.** No paid APIs, no API keys, no paid fonts or assets.
8. **When all tasks are done**, work through the stretch list. When everything is done, or you are about to run out, write `MORNING.md` (format at the bottom).

## Stack

- Vite + React + TypeScript, static build, deployable to GitHub Pages
- D3 (scales, geo, transitions) and topojson-client; county shapes from the `us-atlas` npm package
- Vitest for unit tests and Playwright for screenshots
- Fonts self-hosted through `@fontsource` packages, so there are no CDN calls
- Data preprocessing in `scripts/` (TypeScript or Python), producing compact JSON in `public/data/`

## Design direction ("make it pretty")

- **Look:** editorial data journalism. Warm off-white background, near-black text, one accent color. Lots of whitespace. A serif for headlines (for example Source Serif or Fraunces), a clean sans for body text and labels (for example Inter).
- **Color:** perceptually uniform, colorblind-safe sequential scales for measures (a viridis or cividis family, or a carefully built single-hue ramp). Use a diverging scale only for "above or below the national value." Never use rainbow scales.
- **Motion:** smooth 300–500 ms transitions when switching measures, gentle hover states, and no gratuitous animation.
- **Layout:** works at 1440 px desktop and 390 px phone widths. On a phone, the map stacks above the details panel.
- **Typography:** large, clear numbers. Every chart gets a one-sentence takeaway title (what to notice), not just a label.
- **Accessibility:** keyboard navigable, visible focus states, contrast at WCAG AA, alt text or an aria-label summary for each chart, and tooltips that also work on tap.
- **Details:** a loading skeleton instead of a blank screen, empty and error states, the data source and year in small text under every chart, and a favicon.

## Data (download during task 0, while the user is awake)

Use these sources. Record exact URLs and releases in `SOURCES.md`. If a source has moved, find its official replacement on the same publisher's site and note the change in `DECISIONS.md`.

- **CDC PLACES, 2025 release:** county-level and census-tract-level model-based health estimates (data.cdc.gov, GIS-friendly format). Measures to include: diagnosed diabetes, obesity, depression, high blood pressure, current smoking, no health insurance (ages 18–64), routine checkup in the past year, frequent mental distress. Use the measure names exactly as CDC defines them.
- **US Census Bureau ACS 5-year (latest available), via api.census.gov:** county poverty rate, median household income, share with no health insurance. Also table B02015 (Asian alone by selected groups) and B02018 (Asian alone or in any combination by selected groups) for NYC counties and Queens census tracts or neighborhoods.
- **NYC Health Department:** NYC Neighborhood Health Atlas or Community Health Survey neighborhood data (nyc.gov, data.cityofnewyork.us), plus neighborhood boundary files (Neighborhood Tabulation Areas) from NYC Open Data.
- **County Health Rankings (countyhealthrankings.org):** county life expectancy, if a free download is available. If not, skip it and log the reason.

## Tasks

- [x] **0. Pre-flight (the user is watching this one).** This repo already exists on GitHub. Create and switch to a branch named `overnight`, and push it (`git push -u origin overnight`). Scaffold Vite + React + TS. Install dependencies, including `@fontsource` fonts. For screenshots, use the Chrome already installed in this cloud environment: launch Playwright with `executablePath: process.env.CHROME_PATH` instead of downloading a browser. Write `scripts/download.*`, run it, and save raw files to `data/raw/` (gitignored if larger than 25 MB; otherwise commit them). Write `SOURCES.md`. Print a short table showing each file, its size, row count and first few column names. Stop after this task and report. The user will then start the overnight goal.
- [x] **1. Data pipeline.** `scripts/build-data.*` cleans and joins everything by FIPS code (counties) and NTA code (NYC), then writes compact JSON to `public/data/`. Tests: the county count matches the number of counties in the shapes file (report any mismatches by name), no measure value is silently NaN (missing values are explicit nulls and appear in a report), percentages are 0–100, and a spot check of 5 counties matches the raw files exactly.
- [x] **2. US county map.** Full-US choropleth with state borders on top, a measure picker, a legend with quantile breaks, a hover or tap tooltip (county, state, value, national comparison), click to pin a county, and zoom to state. Alaska and Hawaii handled with the standard Albers USA projection. Gray hatch or gray fill for missing data, explained in the legend.
- [x] **3. Compare two places.** Pick any two counties (search box with autocomplete), then see side-by-side bars for every measure with the gap called out in plain words ("Diabetes is 2.1× as common in X as in Y"). The wording is generated from the data, never hardcoded.
- [x] **4. Scatter explorer.** Pick any two measures and plot every county as a dot, with a fitted line and the correlation coefficient shown. Hover links back to the map. Selected and compared counties are highlighted. Include one sentence noting that correlation isn't causation.
- [x] **5. NYC neighborhood view.** NYC neighborhood map with the NYC measures that exist in the downloaded data. Default to a Queens-focused view with an easy reset to all five boroughs. Use the same design language as the national map.
- [x] **6. Story page: "Hidden in the Average."** A scrolling, data-driven story of 4–6 short sections:
  1. Health varies enormously by place (one striking county comparison, chosen from the data).
  2. Within NYC, neighborhoods a few miles apart differ just as sharply.
  3. Most health datasets report one "Asian" category. Show how many distinct Asian origin groups ACS counts in Queens, using B02015 and B02018.
  4. Check whether "Tibetan" exists as its own category in those ACS tables. Report exactly what you find. If it doesn't, explain where Tibetan respondents would likely be counted, citing Census documentation that you actually opened. Don't guess.
  5. Close with why disaggregated data matters for health equity, in 2–3 sourced sentences.
  Rules: every number comes from the downloaded data, every claim links to a source in `SOURCES.md`, and no claims about Tibetan or Himalayan health outcomes, because the data doesn't exist. Saying so is the point.
- [x] **7. About and sources page.** What each measure means (CDC's definitions), how PLACES estimates are modeled and their limits, data years, and full citations with links.
- [x] **8. Polish pass.** Apply everything in "Design direction": loading skeletons, transitions, keyboard navigation, focus states, responsive layout, favicon, page titles, and shareable URLs that keep the current measure and selected county in the query string.
- [x] **9. Visual QA loop.** Write `scripts/screenshot.ts` (Playwright) that captures every page and main state at 1440×900 and 390×844 into `screenshots/`. Look at each screenshot and critique it against the design direction: alignment, spacing, text overlap, cut-off labels, legend readability, contrast, and whether it looks professional. Fix the problems, re-shoot, and repeat at least 3 rounds. Record what changed each round in `PROGRESS.md`.
- [x] **10. Ready for GitHub Pages.** Set `base` in `vite.config.ts` for a project page, add a GitHub Actions workflow that builds and deploys to Pages on push to `main` (it won't run until the user merges `overnight` into `main`), and write `README.md` (what it is, a screenshot, how to run, data sources, limitations). Push to `overnight` only.

## Stretch (only after 0–10 are done)

- [ ] Export the current map or comparison as a PNG with title and source line
- [x] State-level toggle (aggregate counties by population weighting, and document the method)
- [ ] Animated "tour" mode that steps through the story's key comparisons on the map
- [ ] Census-tract view for Queens using PLACES tract data
- [ ] Lighthouse-style self-audit: bundle size, largest data file, time to first render, with fixes

## MORNING.md format

```
# Morning report
## Done (task number, one line each, with evidence pointer)
## Not done or partial (why)
## Decisions I made that you should check (top 5 from DECISIONS.md)
## Blockers (from BLOCKERS.md, with what you need to do)
## Things to verify by eye (anything factual on the story page)
## How to look at it: exact commands
```
