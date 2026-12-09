# Sources

Every dataset used by this project. Raw files are in `data/raw/`. Files over 25 MB are in `data/raw/large/`, which is gitignored; re-create them with `npm run download`. `data/raw/manifest.json` records each file's exact URL, byte size, SHA-256, row count and columns.

All files were downloaded on **2026-12-09 (UTC)** by `scripts/download.ts`.

## CDC PLACES: Local Data for Better Health, 2025 release

| | |
|---|---|
| Publisher | Centers for Disease Control and Prevention (CDC), Division of Population Health |
| Release | 2025 release (data.cdc.gov last updated 2025-12-04). Most measures are model-based estimates from 2023 BRFSS. A few (for example `sleep`, `dental`, `colon_screen`) use 2022. The year is stated in each column description. |
| County data | "PLACES: County Data (GIS Friendly Format), 2025 release". Dataset `i46a-9kgh`: https://data.cdc.gov/d/i46a-9kgh. API export used: `https://data.cdc.gov/resource/i46a-9kgh.csv?$limit=10000&$order=countyfips` → `places_county_2025.csv` (3,143 counties) |
| Tract data | "PLACES: Census Tract Data (GIS Friendly Format), 2025 release". Dataset `yjkw-uj5s`: https://data.cdc.gov/d/yjkw-uj5s. Filtered to the five NYC counties (36005, 36047, 36061, 36081, 36085) → `places_tract_2025_nyc.csv` (2,231 tracts) |
| Measures used (CDC column → CDC definition) | `diabetes` diagnosed diabetes among adults · `obesity` obesity among adults · `depression` depression among adults · `bphigh` high blood pressure among adults · `csmoking` current cigarette smoking among adults · `access2` current lack of health insurance among adults aged 18–64 years · `checkup` routine checkup within the past year among adults · `mhlth` frequent mental distress among adults. Each one has `_crudeprev` and `_adjprev` (age-adjusted) columns with 95% CIs. |

| Kentucky and Pennsylvania | All 2023-BRFSS-based measures are blank for both states in the 2025 county and tract files. CDC, "2023 BRFSS Survey Data and Documentation" (https://www.cdc.gov/brfss/annual_data/annual_2023.html, read 2026-12-09): "During 2023, Kentucky and Pennsylvania were unable to collect enough data to meet the minimum requirements to be included in this public data set." |
| Data dictionary and metadata | "PLACES and 500 Cities: Data Dictionary" (dataset `m35w-spkz`) → `places_data_dictionary.csv`; county dataset metadata (column descriptions with BRFSS year) https://data.cdc.gov/api/views/i46a-9kgh.json → `places_county_2025_metadata.json` |

## US Census Bureau: American Community Survey 5-year estimates, 2020–2024

| | |
|---|---|
| Publisher | US Census Bureau |
| Release | ACS 2020–2024 5-year, the latest 5-year vintage on api.census.gov when downloaded. Summary File posted 2026-01-29. |
| Source used | ACS table-based Summary File (keyless bulk download): https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/. The api.census.gov data queries required an API key, so they were not used (see `BLOCKERS.md`). |
| Tables | `B02015` Asian alone by selected groups · `B02018` Asian alone or in any combination by selected groups · `B17001` poverty status in the past 12 months (poverty rate = `B17001_E002 / B17001_E001`) · `B19013` median household income in the past 12 months (2024 inflation-adjusted dollars) · `B27001` health insurance coverage status by sex by age (uninsured share = sum of the "No health insurance coverage" lines / `B27001_E001`) |
| Files | `data/raw/large/acsdt5y2024-<table>.dat`: full, all geographies, gitignored (except B19013, which is under 25 MB). `data/raw/acsdt5y2024-<table>_extract.dat`: committed. Holds the US, 52 state-level rows, all 3,222 counties, and all 2,327 NYC census tracts. Pipe-delimited, keyed by `GEO_ID`. |
| Labels | `acs2024_5yr_table_shells.txt`: https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/documentation/ACS20245YR_Table_Shells.txt. `acs2024_b02015_variables.json` and `acs2024_b02018_variables.json`: https://api.census.gov/data/2024/acs/acs5/groups/B02015.json and …/B02018.json. These metadata endpoints need no key. |

## NYC Department of Health and Mental Hygiene: Environment & Health Data Portal (EHDP)

| | |
|---|---|
| Publisher | NYC Department of Health and Mental Hygiene (DOHMH). Data published in the department's official repository https://github.com/nychealth/EHDP-data, `production` branch, commit `b14bdcf5f09f8f1d8cdd1b533fa4e18e9ee66534`. The portal is https://a816-dohbesp.nyc.gov/IndicatorPublic/ |
| Indicators | `2169` Diabetes (adults) · `2063` Obesity (adults) · `2019` Cigarette smoking (adults) · `2132` Health insurance (adults) · `2232` Self-reported health · `2322` Premature mortality · `103` Neighborhood poverty. Each is `indicators/data/<id>.json`. The survey measures come from the NYC Community Health Survey (CHS) and are published by UHF42/UHF34 neighborhood, borough and citywide. Poverty (from ACS) is also published by NTA2020. |
| Metadata | `indicators/metadata/metadata.json` (definitions, sources) and `indicators/metadata/TimePeriods.json` |
| Geography | `geography/UHF42.geojson` (42 United Hospital Fund neighborhoods) and `geography/GeoLookup.csv` |

## NYC Department of City Planning (via NYC Open Data)

| | |
|---|---|
| NTA boundaries | "2020 Neighborhood Tabulation Areas (NTAs)", dataset `9nt8-h7nd` (updated 2026-11-02): https://data.cityofnewyork.us/d/9nt8-h7nd → `nyc_nta2020.geojson` (262 NTAs) |
| Tract → NTA | "2020 Census Tracts to 2020 NTAs and CDTAs Equivalency", dataset `hm78-6dwm`: https://data.cityofnewyork.us/d/hm78-6dwm → `nyc_tract2020_to_nta2020.csv` (2,327 tracts) |

## County Health Rankings & Roadmaps

| | |
|---|---|
| Publisher | University of Wisconsin Population Health Institute, County Health Rankings & Roadmaps (CHR&R) |
| Used on the site | **Life expectancy** (measure v147) from the *Supplemental Data Release (March 25, 2026)*, which updated measures after the 2025 Annual Data Release. URL: https://www.countyhealthrankings.org/sites/default/files/media/document/analytic_supplement_20260325%5B1%5D.csv → `chr_analytic_supplement_20260325.csv`. Columns `fipscode`, `v147_rawvalue`, `v147_cilow`, `v147_cihigh`. State rows have county code 000, the US row is 00000. No variable-code row in this file. |
| Data years | 2021–2023, from the release codebook: "Analytic Dataset Codebook: Supplemental Data Release (March 25, 2026)", https://www.countyhealthrankings.org/sites/default/files/media/document/Analytic_Dataset_Codebook_Supplemental_Release_20260325%5B1%5D.pdf → `chr_supplement_codebook_20260325.pdf`. Its text is extracted with `pdftotext -layout` to `chr_supplement_codebook_20260325.txt`, which `build-data` reads. |
| Connecticut | The codebook says Connecticut data were not updated in the snapshots and may be reported for counties or planning regions. Life expectancy is published only for the 8 former counties, so the 9 planning regions on the map have none. |
| Also downloaded (no longer used) | The 2025 Annual Data Release, `analytic_data2025.csv` (https://www.countyhealthrankings.org/sites/default/files/media/document/analytic_data2025.csv → `chr_analytic_data2025.csv`). Row 2 of that CSV holds variable codes. Its life-expectancy values (2020–2022 data, per the CHR measure page) are identical to CHR's current `analytic_data2025_v3.csv`; see docs/FACT-CHECK.md. |
| Documentation | https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation (read 2026-12-09) |

## County and state shapes

| | |
|---|---|
| Publisher | US Census Bureau, Cartographic Boundary Files 2024 (1:5,000,000) |
| URLs | https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_5m.zip and …/cb_2024_us_state_5m.zip |
| Notes | Used instead of the `us-atlas` npm package (2017 boundaries), which lacks Connecticut's planning regions. See DECISIONS.md. |

## US Census Bureau: 2024 ACS Code Lists

| | |
|---|---|
| Publisher | US Census Bureau, American Community Survey technical documentation |
| URL | https://www2.census.gov/programs-surveys/acs/tech_docs/code_lists/2024_ACS_Code_Lists.xlsx |
| Downloaded | 2026-12-09 (data/raw/acs2024_code_lists.xlsx, 257,505 bytes; sha256 in data/raw/manifest.json) |
| Used for | Story part 4. The "Hispanic Origin and Race" sheet is parsed by `scripts/build-data.ts`, which finds the write-in "Tibetan" (code 4026) and the code ranges that enclose it ("Chinese" 4020-4039, "EAST ASIAN" 4010-4099, "ASIAN" 4000-4999). It also checks whether "Nepalese", "Bhutanese", "Sherpa" and "Himalayan" appear on the sheet. Results are in public/data/story.json. |

## US Department of Health and Human Services, Office of Minority Health: "Asian American Health"

| | |
|---|---|
| URL | https://minorityhealth.hhs.gov/asian-american-health |
| Downloaded | 2026-12-09 (data/raw/doc_hhs_omh_asian_american_health.html) |
| Used for | Two verbatim quotes in story part 5. The build fails if either quote is no longer found in the saved page. |

## Office of Management and Budget: Revisions to Statistical Policy Directive No. 15 (SPD 15)

| | |
|---|---|
| Citation | Office of Management and Budget, "Revisions to OMB's Statistical Policy Directive No. 15: Standards for Maintaining, Collecting, and Presenting Federal Data on Race and Ethnicity," Federal Register Vol. 89, No. 62 (March 29, 2024), pages 22182-22196, FR Doc. 2024-06469 |
| URLs | https://www.federalregister.gov/d/2024-06469 (linked on the page); text saved from the GovInfo copy at https://www.govinfo.gov/content/pkg/FR-2024-03-29/html/2024-06469.htm |
| Downloaded | 2026-12-09 (data/raw/doc_federal_register_2024-06469.htm) |
| Used for | One verbatim quote in story part 5. The build checks that the quote is in the saved text. |

## CDC PLACES documentation pages (read, not downloaded)

| | |
|---|---|
| Pages | Methodology https://www.cdc.gov/places/methodology/index.html (page date Dec. 7, 2025) · FAQ https://www.cdc.gov/places/faqs/index.html (Dec. 11, 2025) · measure definitions: Health Outcomes https://www.cdc.gov/places/measure-definitions/health-outcomes.html (Oct. 29, 2024), Health Risk Behaviors …/health-risk-behaviors.html (Oct. 29, 2024), Prevention …/prevention.html (Dec. 11, 2025), Health Status …/health-status.html (Oct. 29, 2024) |
| Read | 2026-12-09, with a web-reading tool. The download script got HTTP 403 for these pages (see BLOCKERS.md), so there are no local copies. |
| Used for | About page: CDC's measure definitions, the modeling method and its limits. Each is a short verbatim quote with a link to its page. |

## US Census Bureau: Cartographic Boundary File, New York census tracts, 2024

| | |
|---|---|
| URL | https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_36_tract_500k.zip → `cb_2024_36_tract_500k.zip` (1:500,000; 2020 tract geography, as in PLACES 2025) |
| Downloaded | 2026-12-09 |
| Used for | NYC › Queens tracts view. Queens tracts (COUNTYFP 081) with land area > 0 go into `public/data/queens-tracts.topo.json`. Values are CDC PLACES tract estimates (`places_tract_2025_nyc.csv`) and ACS 2020–2024 tract counts. |
