# Hidden in the Average

An interactive look at health differences across US counties and New York City neighborhoods. It is built from public data by CDC, the Census Bureau, the NYC Health Department and County Health Rankings. It also shows what that data can't show: the health of small communities that the statistics fold into larger groups.

**Live site: https://jigm3.github.io/disparities-map/**

![The US county map, colored by diagnosed diabetes among adults](screenshots/round-3/map-default-desktop.png)

## What's in it

| View | What it does |
|---|---|
| **Map** | Every US county colored by one of 12 measures. Measures include CDC PLACES estimates (diabetes, obesity, depression, high blood pressure, smoking, uninsured adults 18–64, annual checkup, frequent mental distress), Census poverty, income and insurance, and life expectancy. Color by value (quantiles) or by difference from the US. Zoom to a state, search or tap a county to pin it. Switch to states (adult-population-weighted for the PLACES measures; method on the About page). Download the current map as a PNG with title, legend and source line. |
| **Compare** | Two counties side by side on every measure, with the US value marked. Downloadable as a PNG. |
| **Explore** | A scatter plot of any two measures across counties, with a trend line, its correlation, and a locator map. |
| **NYC** | Queens and all five boroughs by neighborhood, at two levels. 262 Neighborhood Tabulation Areas use CDC PLACES census-tract estimates aggregated by this project. 42 United Hospital Fund areas use the NYC Community Health Survey. A third level shows the 724 Queens census tracts directly from CDC PLACES. |
| **Story** | *Hidden in the Average*: a short data story. It goes from county gaps to neighborhood gaps to the Asian groups the Census Bureau counts in Queens, and asks whether "Tibetan" is one of them. A 1-minute tour (button on the map and story) steps through its key comparisons on the live map. |
| **About** | CDC's definition of each measure, how PLACES estimates are modeled and their limits, missing data, data years and full citations. |

Every view's state is kept in the URL (for example `?view=compare&a=28049&b=08097`), so any view can be shared as a link.

**Visual styles.** The site's look is the default shown above. Seven alternative looks were pitched and remain available as options: `broadsheet`, `swiss`, `instrument`, `friendly`, `brutalist`, `glass` and `blueprint`. Add `?style=<id>` to any page to try one, for example [`?style=instrument`](https://jigm3.github.io/disparities-map/?style=instrument). All seven are side by side at [/styles/](https://jigm3.github.io/disparities-map/styles/). Each is built on the same design tokens and passes the same contrast and color-blindness tests. Pitches and screenshots: [docs/STYLE-PITCHES.md](docs/STYLE-PITCHES.md).

![NYC neighborhoods in Queens, colored by diagnosed diabetes among adults](screenshots/round-3/nyc-queens-desktop.png)

## Run it

Needs Node 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173/.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Unit and data tests (Vitest): raw-file checksums, county coverage, spot checks against the raw files, a full re-run of the data pipeline compared byte-for-byte with `public/data/`, a replay of the downloader against the manifest, and the model code (loading, URL state, story picks, sentences, formats) |
| `npm run coverage` | The same tests with line coverage of the data and model code (`scripts/build-data.ts`, `scripts/download.ts`, `src/lib/*`); fails below 85% lines |
| `npm run fact-check` | After `npm run build`: re-derives every number in the app from `data/raw/` and checks the rendered pages; writes the log in `docs/FACT-CHECK.md` |
| `npm run a11y` | After `npm run build`: axe-core accessibility audit of every page and state at desktop and phone size (WCAG 2.2 A/AA + best practice); writes `docs/A11Y.md` and fails on any serious or critical issue. `-- --styles=all` also audits every `?style=` theme |
| `npm run build` | Type-check and build the static site into `dist/` (served under `/disparities-map/`) |
| `npm run preview` | Serve the built site at http://localhost:4173/disparities-map/ |
| `npm run download` | Re-download every raw source into `data/raw/` and update `data/raw/manifest.json` |
| `npm run build-data` | Rebuild `public/data/*.json` from `data/raw/` |
| `npm run screenshot -- --out=screenshots/x` | Capture every view at 1440×900 and 390×844 with Playwright. Set `CHROME_PATH` to a Chrome or Chromium binary. |
| `node scripts/audit.mjs` | Performance self-audit after `npm run build`: first paint, time until the charts are drawn, bytes per page on a throttled phone and on desktop, bundle and data file sizes. Writes `AUDIT.md`. |
| `node scripts/style-shots.mjs --out=screenshots/dev/styles` | Screenshot every `?style=` theme on 8 screens, desktop and phone (`--styles=`, `--screens=`, `--docs` for the committed doc images). `npx tsx scripts/style-metrics.ts` prints each style's contrast and color-vision numbers. |
| `node scripts/check-tour.mjs`, `node scripts/check-export.mjs` | Walk the tour and click every PNG download (needs `npx vite preview --port 4173` running). |

The processed data in `public/data/` is committed, so `npm run dev` and `npm run build` work without downloading anything. Raw files over 25 MB are not committed. `npm run download` re-creates them in `data/raw/large/`.

## Quality checks

| Check | Result | Details |
|---|---|---|
| Tests (`npm test`) | 348 passed | Data checksums, a byte-for-byte rebuild of every data file, the downloader replayed against its manifest, model code, and contrast and color-blindness checks for every style |
| Coverage (`npm run coverage`) | 98.9% of lines in the data and model code | Fails below 85% |
| Fact-check (`npm run fact-check`) | 372 checks, 0 failed | [docs/FACT-CHECK.md](docs/FACT-CHECK.md): every source re-opened, every number re-derived independently and checked on the rendered pages |
| Accessibility (`npm run a11y -- --styles=all`) | 274 page loads, 0 violations | [docs/A11Y.md](docs/A11Y.md): axe-core, WCAG 2.2 A/AA plus best practice, desktop and phone, every style |
| Performance (`node scripts/audit.mjs`) | First paint 0.55 s on a throttled phone | [AUDIT.md](AUDIT.md) |

## Deploying

`.github/workflows/deploy.yml` runs the tests, builds the site and publishes it to GitHub Pages on every push to `main` or `overnight`. It is already set up for this repository. For a fork:
- Turn Pages on under **Settings → Pages → Build and deployment → Source: GitHub Actions**.
- To deploy from a branch other than the default, add it under **Settings → Environments → github-pages → Deployment branches and tags**.

The site is served at `https://<user>.github.io/disparities-map/`. For a custom domain or a renamed repository, set `BASE_PATH` (see `vite.config.ts`).

## Project layout

| Path | What's there |
|---|---|
| `src/` | The React app: `pages/` (one per view), `components/` (maps, legend, tour, controls), `lib/` (data loading, URL state, scales, sentences, story picks) |
| `src/styles/` | Design tokens and the style system: `themes.ts` (every style's tokens and palettes), `themes/*.css` (each optional style), `color.ts` (contrast and color-vision math) |
| `styles/`, `src/gallery/` | The `/styles/` gallery page |
| `scripts/` | Data download and build, fact-check, accessibility audit, screenshots, performance audit |
| `data/raw/` | Downloaded source files with `manifest.json` (URL, date, size, SHA-256) |
| `public/data/` | The processed JSON the app loads |
| `tests/` | Vitest suites |
| `docs/` | Fact-check log, accessibility report, style pitches and their screenshots |
| `screenshots/` | Screenshots from each build and review round |

## Data sources

Full details, exact URLs and download dates are in [SOURCES.md](SOURCES.md). Per-file sizes, row counts and SHA-256 checksums are in `data/raw/manifest.json`.

- **CDC PLACES, 2025 release**: model-based county and census-tract estimates, mostly from 2023 BRFSS survey data
- **US Census Bureau, American Community Survey 2020–2024 5-year estimates**: tables B02015, B02018, B17001, B19013 and B27001, via the keyless table-based Summary File
- **US Census Bureau, 2024 ACS Code Lists** and **2024 cartographic boundary files**
- **NYC Department of Health and Mental Hygiene, Environment & Health Data Portal**: Community Health Survey and other neighborhood indicators
- **NYC Department of City Planning**: 2020 Neighborhood Tabulation Areas and the tract-to-NTA equivalency
- **County Health Rankings & Roadmaps, Supplemental Data Release (March 2026)**: life expectancy, 2021–2023 data, with its 95% intervals
- Quoted documents: HHS Office of Minority Health, "Asian American Health", and OMB's 2024 revision of Statistical Policy Directive No. 15 (Federal Register)

## Limitations

- **PLACES numbers are model-based estimates, not direct measurements.** CDC says they should not be used to rank the overall health of places, to track change over time, or to evaluate local programs. Small areas have wide confidence intervals. This site shows point estimates.
- **Crude, not age-adjusted.** Places with older residents show more age-related conditions. Crude rates are used so counties and census tracts are on the same footing; CDC publishes age-adjusted rates for counties only.
- **Kentucky and Pennsylvania have no PLACES estimates** in the 2025 county file. CDC's 2023 BRFSS documentation says the two states could not collect enough data to be included in that year's public data set. They are shown as missing, not filled in. Life expectancy is missing for 86 counties, including all 9 of Connecticut's planning regions: County Health Rankings publishes Connecticut figures only for its former counties.
- **No breakdown by race or ethnicity.** PLACES does not provide one, and neither does the NYC neighborhood data used here. The story can count Asian groups in Queens (from the Census Bureau), but no source used here reports health measures for those groups. In particular, there are no figures for Tibetan or other Himalayan communities.
- **Census estimates have margins of error**, which are large for small groups. The story shows them.
- **NYC neighborhood PLACES values** are this project's adult-population-weighted aggregation of CDC's census-tract estimates, not a CDC product.
- **Mixed years.** Data years differ by source and measure; each one is listed on the About page.

## Project notes

The project was built and reviewed in two passes. The project-history files:
- `TASKS.md` is the build checklist.
- `PROGRESS.md` holds the evidence for each step.
- `DECISIONS.md` records judgment calls.
- `BLOCKERS.md` records what could not be done and the workaround.
- `MORNING.md` summarizes both passes.
