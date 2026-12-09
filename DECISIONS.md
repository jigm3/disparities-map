# Decisions

One line each: the choice and why.

- 2026-12-09 · Task 0 · Branch `overnight` created and pushed as TASKS.md asks. The repo's `.claude/settings.json` allows `git push origin overnight`, so I treated that as permission.
- 2026-12-09 · Task 0 · Scaffolded with `create-vite` `react-ts` (Vite 8, React 19, TypeScript 7) and kept the template's oxlint config. The demo `src/` is left as-is until task 2 replaces it.
- 2026-12-09 · Task 0 · Fonts: `@fontsource/source-serif-4` for headlines and `@fontsource/inter` for body, as the design direction suggests.
- 2026-12-09 · Task 0 · Installed `playwright` with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, so no browser was downloaded. Scripts launch with `executablePath: process.env.CHROME_PATH` (`/usr/bin/google-chrome`, Chrome for Testing 158), which I verified.
- 2026-12-09 · Task 0 · `scripts/download.ts` uses Node's built-in fetch with `NODE_USE_ENV_PROXY=1` (set in the npm script), so it goes through the environment's HTTPS proxy. Each file gets at most 2 attempts.
- 2026-12-09 · Task 0 · CDC PLACES pulled through the Socrata API (`/resource/<id>.csv`) for both county and tract data, so the column names are the same lowercase field names (`diabetes_crudeprev`, …).
- 2026-12-09 · Task 0 · PLACES tract data limited to the five NYC counties (2,231 tracts), not the whole US file (83,522 tracts). Only NYC and Queens tract work uses it, and the subset stays small enough to commit.
- 2026-12-09 · Task 0 · ACS: used the latest 5-year vintage (2020–2024). Because api.census.gov now requires a key (blocker), I took the data from the Census Bureau's keyless table-based Summary File. Poverty rate and uninsured share will be computed from B17001 and B27001, the detailed tables behind subject tables S1701 and S2701.
- 2026-12-09 · Task 0 · ACS full files over 25 MB are gitignored in `data/raw/large/`. Committed `*_extract.dat` files hold only the US, states, counties and NYC tracts, so the pipeline works on a fresh clone.
- 2026-12-09 · Task 0 · NYC Health data comes from DOHMH's Environment & Health Data Portal repo (github.com/nychealth/EHDP-data). The Neighborhood Health Atlas offers only a Tableau view with no file, and the nyc.gov Community Health Profiles xlsx returned 403 to scripted downloads. The EHDP survey measures (diabetes, obesity, smoking, insurance, self-reported health) are published by UHF42 neighborhood, not NTA. So the NYC view will offer UHF42 for DOHMH measures and NTA2020 for PLACES-tract aggregates and poverty.
- 2026-12-09 · Task 0 · County Health Rankings: 2025 analytic CSV (the 2026 URL returned 404). Life expectancy is `v147_rawvalue`.
