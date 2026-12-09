# Fact-check (second pass, 2026-12-09)

Every number and claim on the site was checked against its source in four ways:

1. **Every source re-opened.** Each URL in SOURCES.md and `data/raw/manifest.json` was fetched again and compared with the saved copy.
2. **Every web page the site quotes was re-read.** This covers the CDC pages, which refuse scripted downloads, and the other quoted pages.
3. **Every value re-derived independently.** `scripts/fact-check.mjs` re-computes everything in `public/data/` from the raw files with its own code, not the pipeline's.
4. **Every page read as rendered.** The same script opens every page of the built site and checks the numbers and names in the text against those values and the saved source documents.

Rerun it with:

```bash
npm run build && npm run fact-check
```

## What was wrong, and what changed

| # | Finding | Fix |
|---|---|---|
| 1 | **Life expectancy was not the publisher's latest.** County Health Rankings & Roadmaps' documentation page now lists a *Supplemental Data Release (March 25, 2026)*. Its codebook gives Life Expectancy (147) as 2021–2023 data. The site used the 2025 Annual Data Release file, which the CHR measure page says "used data from 2020-2022 for this measure". The old values matched their file exactly (CHR's current `analytic_data2025_v3.csv` has identical life-expectancy values), but they were superseded. | The site now uses `chr_analytic_supplement_20260325.csv`. Its data years (2021–2023) are read from the codebook (`chr_supplement_codebook_20260325.pdf`, text via pdftotext), not typed. The US value is 77.6 (was 77.1). The story's comparison changed from Navajo, AZ / Fairfax, VA to **Robeson, NC 67.3 / Fairfax, VA 85.0**. Counties without a value: 86 (was 84; Denali, AK and Jerauld, SD have no value in the supplement). |
| 2 | **The site never said which years life expectancy covers.** It showed "2025 release" as the data year. | Source lines now read "County Health Rankings & Roadmaps, March 2026 supplemental release, data years 2021–2023". |
| 3 | **An implausible extreme stood alone in a headline.** The supplement gives Oliver County, ND 107.9 years, with CHR's own 95% interval of 79.0–136.9. The map headline would have said life expectancy "ranges … to 107.9 yrs in Oliver, ND" with no caution. | The value is kept exactly as published. The pipeline now carries CHR's 95% interval for every county. The map shows it under the headline when the highest or lowest county's interval is wider than 10 years, and in the details panel for any pinned county. The About page has a new "Life expectancy in small counties is very uncertain" limit. |
| 4 | **"Premature mortality" didn't say it is age-adjusted.** The NYC Health Department's metadata names the measure "Death before 65, Age-adjusted rate". | The label is built from the metadata: "Premature mortality, age-adjusted rate". |
| 5 | **"US value is a population-weighted average of counties."** The weights are adults (`totalpop18plus`), not total population. | Now reads "adult-population-weighted", as on the About page. |
| 6 | **The Explore source line repeated the year:** "ACS 5-year 2020–2024 (B17001), 2020–2024". | One `sourceLine()` helper now writes every source line on the map, Explore, Compare, NYC and story pages, and drops the year when the source name already contains it. |
| 7 | **The About page typed "(2020–2024)" for ACS** instead of reading it from the data. | Now read from the measure's year. |
| 8 | **The About page didn't say why Connecticut has no life expectancy.** | It now says 9 of the 86 missing counties are Connecticut's planning regions, because the CHR file has Connecticut figures only for its former counties. The count is computed from the data. |

Nothing else needed changing. Every other number on the site matched its source exactly.

## 1. Every source re-opened (live, 2026-12-09)

Each URL in `data/raw/manifest.json` was fetched again and compared byte for byte (SHA-256) with the saved copy.

| File | HTTP | Result |
|---|---|---|
| acs2024_5yr_table_shells.txt | 200 | ✓ identical (same SHA-256) |
| acs2024_b02015_variables.json | 200 | ✓ identical (same SHA-256) |
| acs2024_b02018_variables.json | 200 | ✓ identical (same SHA-256) |
| acs2024_code_lists.xlsx | 200 | ✓ identical (same SHA-256) |
| acsdt5y2024-b02015_extract.dat | 200 | Derived file (rows of the full file at this URL); checked line by line in section B |
| acsdt5y2024-b02015.dat | 200 | ✓ same size (HEAD; file over 25 MB, kept locally in data/raw/large/) |
| acsdt5y2024-b02018_extract.dat | 200 | Derived file (rows of the full file at this URL); checked line by line in section B |
| acsdt5y2024-b02018.dat | 200 | ✓ same size (HEAD; file over 25 MB, kept locally in data/raw/large/) |
| acsdt5y2024-b17001_extract.dat | 200 | Derived file (rows of the full file at this URL); checked line by line in section B |
| acsdt5y2024-b17001.dat | 200 | ✓ same size (HEAD; file over 25 MB, kept locally in data/raw/large/) |
| acsdt5y2024-b19013_extract.dat | 200 | Derived file (rows of the full file at this URL); checked line by line in section B |
| acsdt5y2024-b19013.dat | 200 | ✓ identical (same SHA-256) |
| acsdt5y2024-b27001_extract.dat | 200 | Derived file (rows of the full file at this URL); checked line by line in section B |
| acsdt5y2024-b27001.dat | 200 | ✓ same size (HEAD; file over 25 MB, kept locally in data/raw/large/) |
| cb_2024_36_tract_500k.zip | 200 | ✓ identical (same SHA-256) |
| cb_2024_us_county_5m.zip | 200 | ✓ identical (same SHA-256) |
| cb_2024_us_state_5m.zip | 200 | ✓ identical (same SHA-256) |
| chr_analytic_data2025.csv | 200 | ✓ identical (same SHA-256) |
| doc_federal_register_2024-06469.htm | 200 | ✓ same text; only Cloudflare email-obfuscation tokens differ |
| doc_hhs_omh_asian_american_health.html | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_geolookup.csv | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_103.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2019.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2063.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2132.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2169.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2232.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_indicator_2322.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_metadata.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_timeperiods.json | 200 | ✓ identical (same SHA-256) |
| nyc_ehdp_uhf42.geojson | 200 | ✓ identical (same SHA-256) |
| nyc_nta2020.geojson | 200 | ✓ identical (same SHA-256) |
| nyc_tract2020_to_nta2020.csv | 200 | ✓ identical (same SHA-256) |
| places_county_2025_metadata.json | 200 | ✓ same content; only the live viewCount/downloadCount counters differ |
| places_county_2025.csv | 200 | ✓ identical (same SHA-256) |
| places_data_dictionary.csv | 200 | ✓ identical (same SHA-256) |
| places_tract_2025_nyc.csv | 200 | ✓ identical (same SHA-256) |
| chr_analytic_supplement_20260325.csv | 200 | New in this pass (finding 1). |
| chr_supplement_codebook_20260325.pdf (+ .txt) | 200 | New in this pass; it states the life-expectancy data years. |

Pages read but not saved (CHR):
- The CHR life-expectancy measure page (https://www.countyhealthrankings.org/health-data/health-outcomes/length-of-life/life-expectancy?year=2025). It says "The 2025 Annual Data Release used data from 2020-2022 for this measure" and "updated data were released on November 4, 2025 using data from 2021-2023".
- The CHR data documentation page (https://www.countyhealthrankings.org/health-data/methodology-and-sources/data-documentation), which links the supplemental release and `analytic_data2025_v3.csv`.
- CHR's 2025 Data Dictionary (xlsx) and 2025 analytic documentation (PDF) don't state data years.

## 2. Every quoted web page re-read

cdc.gov refuses scripted downloads (BLOCKERS.md), so the CDC pages were read with a web-reading tool on 2026-12-09. Each quote on the About page was matched against the live page. All matched word for word; in F1 the page italicises "overall".

| Page (page date) | Quotes on the site | Result |
|---|---|---|
| PLACES measure definitions: Health Outcomes (Oct. 29, 2024) | 8 (diabetes, obesity, depression, high blood pressure) | ✓ all exact |
| PLACES measure definitions: Health Risk Behaviors (Oct. 29, 2024) | 1 (smoking) | ✓ exact |
| PLACES measure definitions: Prevention (Dec. 11, 2025) | 3 (uninsured 18–64, checkup) | ✓ all exact, including the en dash in "18–64" |
| PLACES measure definitions: Health Status (Oct. 29, 2024) | 2 (mental distress) | ✓ all exact |
| PLACES Methodology (Dec. 7, 2025) | 4 | ✓ all exact |
| PLACES FAQ (Dec. 11, 2025) | 8 | ✓ all exact (F1: "overall" is in italics on the page) |
| BRFSS 2023 Survey Data and Documentation (last reviewed May 5, 2025) | 1 (Kentucky and Pennsylvania) | ✓ exact |
| HHS OMH "Asian American Health" | 2 (story part 5) | ✓ saved copy identical to the live page (SHA-256); quotes found in it (section E) |
| Federal Register 2024-06469 (OMB SPD 15) | 1 (story part 5) and the citation details | ✓ live text identical to the saved copy; quote and citation details found (section E) |

## 3–4. Independent re-derivation and rendered-page checks

Generated by `scripts/fact-check.mjs`:
- **Section A:** every county, US and state value for all 12 measures, from the raw CDC, Census and CHR files.
- **Section B:** the committed ACS extracts against the full Census files.
- **Section C:** NYC NTAs (re-aggregated from tracts), UHF areas and Queens tracts.
- **Section D:** the story's derived facts, re-derived from raw boundaries, tables and the code list.
- **Section E:** quotes and citation details against the saved documents.
- **Section F:** the text of every page as rendered:
  - the map headline and lists for all 12 measures at county and state level;
  - three pinned counties;
  - Compare;
  - Explore;
  - NYC (all three layers);
  - every number in the story;
  - the tour captions;
  - the About page.

"✓" means the value on the site equals the value re-derived from the source. A bulk row ("all 3,144 equal") stands for one comparison per place.

<!-- GENERATED by scripts/fact-check.mjs: do not edit by hand -->
Run on 2026-12-09: **372 checks, 372 pass, 0 fail.**

### A. County, US and state values re-derived from the raw files

42 of 42 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | Counties on the map = county shapes (Census 2024 cartographic file, 50 states + DC) | cb_2024_us_county_5m.zip via public/data/counties.json | 3144 | 3144 |
| ✓ | Diabetes: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Obesity: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Depression: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | High blood pressure: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Smoking: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Uninsured (18–64): every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Annual checkup: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Mental distress: every county value | places_county_2025.csv | 3,144 values | all 3,144 equal |
| ✓ | Poverty: every county value | ACS 2020–2024 Summary File extracts | 3,144 values | all 3,144 equal |
| ✓ | Median income: every county value | ACS 2020–2024 Summary File extracts | 3,144 values | all 3,144 equal |
| ✓ | Uninsured (all ages): every county value | ACS 2020–2024 Summary File extracts | 3,144 values | all 3,144 equal |
| ✓ | Life expectancy: every county value | chr_analytic_supplement_20260325.csv | 3,144 values | all 3,144 equal |
| ✓ | County names = CDC PLACES county names (CHR name where PLACES has no row) | places_county_2025.csv | 3,143 values | all 3,143 equal |
| ✓ | Life expectancy 95% intervals | chr_analytic_supplement_20260325.csv (v147_cilow, v147_cihigh) | 3,144 values | all 3,144 equal |
| ✓ | US value: Diabetes | adult-weighted mean of places_county_2025.csv | 12.1 | 12.1 |
| ✓ | US value: Obesity | adult-weighted mean of places_county_2025.csv | 33.2 | 33.2 |
| ✓ | US value: Depression | adult-weighted mean of places_county_2025.csv | 21.6 | 21.6 |
| ✓ | US value: High blood pressure | adult-weighted mean of places_county_2025.csv | 34.4 | 34.4 |
| ✓ | US value: Smoking | adult-weighted mean of places_county_2025.csv | 12.8 | 12.8 |
| ✓ | US value: Uninsured (18–64) | adult-weighted mean of places_county_2025.csv | 11 | 11 |
| ✓ | US value: Annual checkup | adult-weighted mean of places_county_2025.csv | 76.9 | 76.9 |
| ✓ | US value: Mental distress | adult-weighted mean of places_county_2025.csv | 16.5 | 16.5 |
| ✓ | US value: Poverty | ACS GEO_ID 0100000US | 12.5 | 12.5 |
| ✓ | US value: Median income | ACS GEO_ID 0100000US | 80734 | 80734 |
| ✓ | US value: Uninsured (all ages) | ACS GEO_ID 0100000US | 8.4 | 8.4 |
| ✓ | US value: Life expectancy | CHR supplement, fipscode 00000 | 77.6 | 77.6 |
| ✓ | State values: Diabetes | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Obesity | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Depression | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: High blood pressure | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Smoking | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Uninsured (18–64) | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Annual checkup | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Mental distress | adult-weighted mean of each state’s counties | 51 values | all 51 equal |
| ✓ | State values: Poverty | ACS state rows (0400000USxx) | 51 values | all 51 equal |
| ✓ | State values: Median income | ACS state rows (0400000USxx) | 51 values | all 51 equal |
| ✓ | State values: Uninsured (all ages) | ACS state rows (0400000USxx) | 51 values | all 51 equal |
| ✓ | State values: Life expectancy | CHR supplement state rows (xx000) | 51 values | all 51 equal |
| ✓ | Kentucky counties (all blank for PLACES) | county shapes | 120 | 120 |
| ✓ | Pennsylvania counties (all blank for PLACES) | county shapes | 67 | 67 |
| ✓ | Kentucky + Pennsylvania rows in PLACES with a diabetes value | places_county_2025.csv | 0 | 0 |

### B. Committed ACS extracts are exact copies of the full Census files

5 of 5 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | acsdt5y2024-b02015_extract.dat: every line appears verbatim in the full Summary File | data/raw/large/acsdt5y2024-b02015.dat | 5603 | 5603 |
| ✓ | acsdt5y2024-b02018_extract.dat: every line appears verbatim in the full Summary File | data/raw/large/acsdt5y2024-b02018.dat | 5603 | 5603 |
| ✓ | acsdt5y2024-b17001_extract.dat: every line appears verbatim in the full Summary File | data/raw/large/acsdt5y2024-b17001.dat | 5603 | 5603 |
| ✓ | acsdt5y2024-b27001_extract.dat: every line appears verbatim in the full Summary File | data/raw/large/acsdt5y2024-b27001.dat | 5603 | 5603 |
| ✓ | acsdt5y2024-b19013_extract.dat: every line appears verbatim in the full Summary File | data/raw/acsdt5y2024-b19013.dat | 5603 | 5603 |

### C. NYC neighborhoods, UHF areas and Queens tracts re-derived

60 of 60 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | NTAs (2020 Neighborhood Tabulation Areas) | nyc_nta2020.geojson | 262 | 262 |
| ✓ | NTA Diabetes: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Obesity: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Depression: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA High blood pressure: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Smoking: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Uninsured (18–64): every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Annual checkup: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Mental distress: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Poverty: every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA Uninsured (all ages): every neighborhood | tract file + DCP equivalency | 262 values | all 262 equal |
| ✓ | NTA adult population (weights) | places_tract_2025_nyc.csv totalpop18plus | 262 values | all 262 equal |
| ✓ | NTA names and boroughs | nyc_nta2020.geojson | 262 values | all 262 equal |
| ✓ | NTA residential flag (ntatype 0) | nyc_nta2020.geojson | 262 values | all 262 equal |
| ✓ | NYC citywide values (all tracts) | tract file | 10 values | all 10 equal |
| ✓ | UHF Diabetes: latest period with UHF42 data | nyc_ehdp_indicator_2169.json + TimePeriods | 2022 | 2022 |
| ✓ | UHF Diabetes: every UHF area | nyc_ehdp_indicator_2169.json | 42 values | all 42 equal |
| ✓ | UHF Diabetes: citywide value | nyc_ehdp_indicator_2169.json | 12.8 | 12.8 |
| ✓ | UHF Diabetes: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of adults aged 18 years and older who have ever been told by a doctor, nurse or other health professional that they have diabetes, divided by all adults; expressed as percent. | Estimated number of adults aged 18 years and older who have ever been told by a doctor, nurse or other health professional that they have diabetes, divided by all adults; expressed as percent. |
| ✓ | UHF Diabetes: label says what kind of number it is ("Diabetes (adults), Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Obesity: latest period with UHF42 data | nyc_ehdp_indicator_2063.json + TimePeriods | 2022 | 2022 |
| ✓ | UHF Obesity: every UHF area | nyc_ehdp_indicator_2063.json | 42 values | all 42 equal |
| ✓ | UHF Obesity: citywide value | nyc_ehdp_indicator_2063.json | 26.8 | 26.8 |
| ✓ | UHF Obesity: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of adults classified as obese; based on the Body Mass Index (BMI) calculated from self-reported weight and height, expressed as a percent. A BMI of 30 or greater is classified as obese. | Estimated number of adults classified as obese; based on the Body Mass Index (BMI) calculated from self-reported weight and height, expressed as a percent. A BMI of 30 or greater is classified as obese. |
| ✓ | UHF Obesity: label says what kind of number it is ("Obesity, Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Smoking: latest period with UHF42 data | nyc_ehdp_indicator_2019.json + TimePeriods | 2022 | 2022 |
| ✓ | UHF Smoking: every UHF area | nyc_ehdp_indicator_2019.json | 42 values | all 42 equal |
| ✓ | UHF Smoking: citywide value | nyc_ehdp_indicator_2019.json | 8.8 | 8.8 |
| ✓ | UHF Smoking: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of adults in an area who report current, active smoking, divided by all adults in the area; expressed as percent. | Estimated number of adults in an area who report current, active smoking, divided by all adults in the area; expressed as percent. |
| ✓ | UHF Smoking: label says what kind of number it is ("Cigarette smoking (adults), Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Has health insurance: latest period with UHF42 data | nyc_ehdp_indicator_2132.json + TimePeriods | 2022 | 2022 |
| ✓ | UHF Has health insurance: every UHF area | nyc_ehdp_indicator_2132.json | 42 values | all 42 equal |
| ✓ | UHF Has health insurance: citywide value | nyc_ehdp_indicator_2132.json | 88.9 | 88.9 |
| ✓ | UHF Has health insurance: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of adults who reported having any kind of health insurance coverage, including private health insurance, prepaid plans such as H-M-Os or government plans such as Medicare or Medicaid; expressed as percent. | Estimated number of adults who reported having any kind of health insurance coverage, including private health insurance, prepaid plans such as H-M-Os or government plans such as Medicare or Medicaid; expressed as percent. |
| ✓ | UHF Has health insurance: label says what kind of number it is ("Health insurance (adults), Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Good or better health: latest period with UHF42 data | nyc_ehdp_indicator_2232.json + TimePeriods | 2022 | 2022 |
| ✓ | UHF Good or better health: every UHF area | nyc_ehdp_indicator_2232.json | 42 values | all 42 equal |
| ✓ | UHF Good or better health: citywide value | nyc_ehdp_indicator_2232.json | 83.8 | 83.8 |
| ✓ | UHF Good or better health: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of adults who report their overall health as "excellent," "very good" or "good" on a scale of one to five (excellent, very good, good, fair or poor), divided by all adults; expressed as percent. | Estimated number of adults who report their overall health as "excellent," "very good" or "good" on a scale of one to five (excellent, very good, good, fair or poor), divided by all adults; expressed as percent. |
| ✓ | UHF Good or better health: label says what kind of number it is ("Self-reported health, Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Poverty: latest period with UHF42 data | nyc_ehdp_indicator_103.json + TimePeriods | 2019-23 | 2019-23 |
| ✓ | UHF Poverty: every UHF area | nyc_ehdp_indicator_103.json | 42 values | all 42 equal |
| ✓ | UHF Poverty: citywide value | nyc_ehdp_indicator_103.json | 17.4 | 17.4 |
| ✓ | UHF Poverty: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Estimated number of people for whom poverty status is determined, whose annual income falls below 100% of the federal poverty level, divided by the number of people for whom poverty status is determined; expressed as percent. | Estimated number of people for whom poverty status is determined, whose annual income falls below 100% of the federal poverty level, divided by the number of people for whom poverty status is determined; expressed as percent. |
| ✓ | UHF Poverty: label says what kind of number it is ("Poverty, Percent") | nyc_ehdp_metadata.json MeasureName | a percent | a percent |
| ✓ | UHF Death before 65: latest period with UHF42 data | nyc_ehdp_indicator_2322.json + TimePeriods | 2020 | 2020 |
| ✓ | UHF Death before 65: every UHF area | nyc_ehdp_indicator_2322.json | 42 values | all 42 equal |
| ✓ | UHF Death before 65: citywide value | nyc_ehdp_indicator_2322.json | 244 | 244 |
| ✓ | UHF Death before 65: definition is the Health Department’s own text | nyc_ehdp_metadata.json how_calculated | Average annual rate of premature deaths (death before age 65) per 100,000 population. | Average annual rate of premature deaths (death before age 65) per 100,000 population. |
| ✓ | UHF Death before 65: label says what kind of number it is ("Death before 65, Age-adjusted rate") | nyc_ehdp_metadata.json MeasureName | age-adjusted rate | age-adjusted rate |
| ✓ | Queens tract Diabetes: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Obesity: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Depression: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract High blood pressure: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Smoking: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Uninsured (18–64): every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Annual checkup: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Mental distress: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Poverty: every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |
| ✓ | Queens tract Uninsured (all ages): every tract | places_tract_2025_nyc.csv / ACS tract rows | 724 values | all 724 equal |

### D. Story facts re-derived

10 of 10 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | Life expectancy pair: counties with 100,000+ residents and a value | PLACES totalpopulation + CHR | 610 | 610 |
| ✓ | Lowest life expectancy among them | CHR supplement | Robeson, NC 67.3 yrs | Robeson, NC 67.3 yrs |
| ✓ | NYC pair (highest diabetes ratio within 3 miles) | raw NTA boundaries + tract file | Chinatown-Two Bridges / Financial District-Battery Park City | Chinatown-Two Bridges / Financial District-Battery Park City |
| ✓ | B02015 named groups (indent 2, not "Other …") | ACS table shells | 27 | 27 |
| ✓ | B02015 regions | ACS table shells | East Asian, Southeast Asian, South Asian, Central Asian | East Asian, Southeast Asian, South Asian, Central Asian |
| ✓ | No B02015/B02018 line mentions Tibet | ACS table shells | none | none |
| ✓ | "Tibetan" write-in code | 2024_ACS_Code_Lists.xlsx, Hispanic Origin and Race | 4026 | 4026 |
| ✓ | Smallest code range containing 4026 | 2024_ACS_Code_Lists.xlsx | Chinese 4020-4039 | Chinese 4020-4039 |
| ✓ | Next range containing 4026 | 2024_ACS_Code_Lists.xlsx | EAST ASIAN 4010-4099 | EAST ASIAN 4010-4099 |
| ✓ | "Sherpa" anywhere in the race code list | 2024_ACS_Code_Lists.xlsx | absent | absent |

### E. Quotes and citations against saved source documents

24 of 24 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | Story quote omh-combined appears verbatim | doc_hhs_omh_asian_american_health.html | found | found |
| ✓ | Story quote omh-granular appears verbatim | doc_hhs_omh_asian_american_health.html | found | found |
| ✓ | Story quote omb-spd15 appears verbatim | doc_federal_register_2024-06469.htm | found | found |
| ✓ | Federal Register citation detail "Volume 89, Number 62" | doc_federal_register_2024-06469.htm | found | found |
| ✓ | Federal Register citation detail "March 29, 2024" | doc_federal_register_2024-06469.htm | found | found |
| ✓ | Federal Register citation detail "22182" | doc_federal_register_2024-06469.htm | found | found |
| ✓ | Federal Register citation detail "22196" | doc_federal_register_2024-06469.htm | found | found |
| ✓ | Federal Register citation detail "FR Doc. 2024-06469" | doc_federal_register_2024-06469.htm | found | found |
| ✓ | PLACES dataset last updated | places_county_2025_metadata.json rowsUpdatedAt | 2025-12-04 | 2025-12-04 |
| ✓ | About-page quote from the dataset description: "The 2025 release uses 2023 BRFSS data for 35 measures and 20…" | places_county_2025_metadata.json description | found | found |
| ✓ | About-page quote from the dataset description: "Behavioral Risk Factor Surveillance System (BRFSS) 2023 or 2…" | places_county_2025_metadata.json description | found | found |
| ✓ | PLACES diabetes: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES obesity: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES depression: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES bphigh: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES csmoking: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES access2: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES checkup: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | PLACES mhlth: data year in CDC's column description | places_county_2025_metadata.json | 2023 | 2023 |
| ✓ | Life expectancy data years (CHR supplemental codebook) | chr_supplement_codebook_20260325.pdf (text) | 2021-2023 | 2021-2023 |
| ✓ | CDC publishes age-adjusted columns (About: "CDC also publishes age-adjusted figures") | places_county_2025.csv header | present | present |
| ✓ | CDC publishes confidence intervals (About) | places_county_2025.csv header | present | present |
| ✓ | EHDP publishes a CI and a note with UHF estimates (About) | nyc_ehdp_indicator_2169.json | CI, Note | CI, Note |
| ✓ | "Every downloaded file" count (About) | data/raw/manifest.json | 40 | 40 |

### F. What the pages actually say (rendered text of the built site)

231 of 231 pass.

| Result | Claim | Source | Expected (from source) | On the site |
|---|---|---|---|---|
| ✓ | Map headline (Diabetes): lowest county | independent values | 4.9% in Madison, ID | 4.9% in Madison, ID |
| ✓ | Map headline (Diabetes): highest county | independent values | 27.1% in Greene, AL | 27.1% in Greene, AL |
| ✓ | Map headline (Diabetes): fold gap | independent values | 5.5-fold gap | 5.5-fold gap |
| ✓ | Map US value (Diabetes) | independent US value | 12.1% | 12.1% |
| ✓ | Map "Highest" list (Diabetes) | independent values | Greene, AL 27.1% Sharkey, MS 25.2% Tensas, LA 25.1% Randolph, GA 24.9% Humphreys, MS 24.7% | Greene, AL 27.1% Sharkey, MS 25.2% Tensas, LA 25.1% Randolph, GA 24.9% Humphreys, MS 24.7% |
| ✓ | State map headline (Diabetes): lowest state | state values (checked in A) | 7.8% in District of Columbia | 7.8% in District of Columbia |
| ✓ | State map headline (Diabetes): highest state | state values (checked in A) | 15.9% in West Virginia | 15.9% in West Virginia |
| ✓ | Map headline (Obesity): lowest county | independent values | 16.7% in Boulder, CO | 16.7% in Boulder, CO |
| ✓ | Map headline (Obesity): highest county | independent values | 52.9% in Perry, AL | 52.9% in Perry, AL |
| ✓ | Map headline (Obesity): fold gap | independent values | 3.2-fold gap | 3.2-fold gap |
| ✓ | Map US value (Obesity) | independent US value | 33.2% | 33.2% |
| ✓ | Map "Highest" list (Obesity) | independent values | Perry, AL 52.9% Greene, AL 52.7% Humphreys, MS 52.4% Jefferson, MS 51.5% Bullock, AL 51.3% | Perry, AL 52.9% Greene, AL 52.7% Humphreys, MS 52.4% Jefferson, MS 51.5% Bullock, AL 51.3% |
| ✓ | State map headline (Obesity): lowest state | state values (checked in A) | 24.7% in District of Columbia | 24.7% in District of Columbia |
| ✓ | State map headline (Obesity): highest state | state values (checked in A) | 40.6% in West Virginia | 40.6% in West Virginia |
| ✓ | Map headline (Depression): lowest county | independent values | 12.3% in Aleutians East, AK | 12.3% in Aleutians East, AK |
| ✓ | Map headline (Depression): highest county | independent values | 34.3% in Logan, WV | 34.3% in Logan, WV |
| ✓ | Map headline (Depression): fold gap | independent values | 2.8-fold gap | 2.8-fold gap |
| ✓ | Map US value (Depression) | independent US value | 21.6% | 21.6% |
| ✓ | Map "Highest" list (Depression) | independent values | Logan, WV 34.3% Mingo, WV 34.0% Hancock, TN 33.1% Scott, TN 32.7% Lincoln, WV 32.5% | Logan, WV 34.3% Mingo, WV 34.0% Hancock, TN 33.1% Scott, TN 32.7% Lincoln, WV 32.5% |
| ✓ | State map headline (Depression): lowest state | state values (checked in A) | 15.1% in New Jersey | 15.1% in New Jersey |
| ✓ | State map headline (Depression): highest state | state values (checked in A) | 30.4% in West Virginia | 30.4% in West Virginia |
| ✓ | Map headline (High blood pressure): lowest county | independent values | 17.3% in Madison, ID | 17.3% in Madison, ID |
| ✓ | Map headline (High blood pressure): highest county | independent values | 59.8% in Greene, AL | 59.8% in Greene, AL |
| ✓ | Map headline (High blood pressure): fold gap | independent values | 3.5-fold gap | 3.5-fold gap |
| ✓ | Map US value (High blood pressure) | independent US value | 34.4% | 34.4% |
| ✓ | Map "Highest" list (High blood pressure) | independent values | Greene, AL 59.8% Sharkey, MS 58.4% Tensas, LA 57.3% Humphreys, MS 57.3% Jefferson, MS 57.1% | Greene, AL 59.8% Sharkey, MS 58.4% Tensas, LA 57.3% Humphreys, MS 57.3% Jefferson, MS 57.1% |
| ✓ | State map headline (High blood pressure): lowest state | state values (checked in A) | 27.0% in Colorado | 27.0% in Colorado |
| ✓ | State map headline (High blood pressure): highest state | state values (checked in A) | 44.9% in Mississippi | 44.9% in Mississippi |
| ✓ | Map headline (Smoking): lowest county | independent values | 6.4% in Utah, UT | 6.4% in Utah, UT |
| ✓ | Map headline (Smoking): highest county | independent values | 39.8% in Oglala Lakota, SD | 39.8% in Oglala Lakota, SD |
| ✓ | Map headline (Smoking): fold gap | independent values | 6.2-fold gap | 6.2-fold gap |
| ✓ | Map US value (Smoking) | independent US value | 12.8% | 12.8% |
| ✓ | Map "Highest" list (Smoking) | independent values | Oglala Lakota, SD 39.8% Todd, SD 37.2% Kusilvak, AK 36.6% Sioux, ND 32.9% Buffalo, SD 31.7% | Oglala Lakota, SD 39.8% Todd, SD 37.2% Kusilvak, AK 36.6% Sioux, ND 32.9% Buffalo, SD 31.7% |
| ✓ | State map headline (Smoking): lowest state | state values (checked in A) | 8.1% in Utah | 8.1% in Utah |
| ✓ | State map headline (Smoking): highest state | state values (checked in A) | 19.3% in West Virginia | 19.3% in West Virginia |
| ✓ | Map headline (Uninsured (18–64)): lowest county | independent values | 3.6% in Barnstable, MA | 3.6% in Barnstable, MA |
| ✓ | Map headline (Uninsured (18–64)): highest county | independent values | 43.5% in Starr, TX | 43.5% in Starr, TX |
| ✓ | Map headline (Uninsured (18–64)): fold gap | independent values | 12.1-fold gap | 12.1-fold gap |
| ✓ | Map US value (Uninsured (18–64)) | independent US value | 11.0% | 11.0% |
| ✓ | Map "Highest" list (Uninsured (18–64)) | independent values | Starr, TX 43.5% Zapata, TX 42.8% Zavala, TX 42.4% Dimmit, TX 41.1% Willacy, TX 40.8% | Starr, TX 43.5% Zapata, TX 42.8% Zavala, TX 42.4% Dimmit, TX 41.1% Willacy, TX 40.8% |
| ✓ | State map headline (Uninsured (18–64)): lowest state | state values (checked in A) | 5.2% in Massachusetts | 5.2% in Massachusetts |
| ✓ | State map headline (Uninsured (18–64)): highest state | state values (checked in A) | 19.1% in Texas | 19.1% in Texas |
| ✓ | Map headline (Annual checkup): lowest county | independent values | 63.4% in Aleutians West, AK | 63.4% in Aleutians West, AK |
| ✓ | Map headline (Annual checkup): highest county | independent values | 87.0% in Sumter, FL | 87.0% in Sumter, FL |
| ✓ | Map US value (Annual checkup) | independent US value | 76.9% | 76.9% |
| ✓ | Map "Highest" list (Annual checkup) | independent values | Sumter, FL 87.0% Bristol, RI 86.1% Kent, RI 85.6% Washington, RI 85.5% McCormick, SC 85.5% | Sumter, FL 87.0% Bristol, RI 86.1% Kent, RI 85.6% Washington, RI 85.5% McCormick, SC 85.5% |
| ✓ | State map headline (Annual checkup): lowest state | state values (checked in A) | 68.8% in Alaska | 68.8% in Alaska |
| ✓ | State map headline (Annual checkup): highest state | state values (checked in A) | 84.1% in Rhode Island | 84.1% in Rhode Island |
| ✓ | Map headline (Mental distress): lowest county | independent values | 11.5% in Sumter, FL | 11.5% in Sumter, FL |
| ✓ | Map headline (Mental distress): highest county | independent values | 25.7% in Oglala Lakota, SD | 25.7% in Oglala Lakota, SD |
| ✓ | Map headline (Mental distress): fold gap | independent values | 2.2-fold gap | 2.2-fold gap |
| ✓ | Map US value (Mental distress) | independent US value | 16.5% | 16.5% |
| ✓ | Map "Highest" list (Mental distress) | independent values | Oglala Lakota, SD 25.7% Todd, SD 24.8% Kusilvak, AK 24.5% Mingo, WV 24.1% McDowell, WV 23.8% | Oglala Lakota, SD 25.7% Todd, SD 24.8% Kusilvak, AK 24.5% Mingo, WV 24.1% McDowell, WV 23.8% |
| ✓ | State map headline (Mental distress): lowest state | state values (checked in A) | 14.1% in District of Columbia | 14.1% in District of Columbia |
| ✓ | State map headline (Mental distress): highest state | state values (checked in A) | 21.1% in West Virginia | 21.1% in West Virginia |
| ✓ | Map headline (Poverty): lowest county | independent values | 1.4% in Morgan, UT | 1.4% in Morgan, UT |
| ✓ | Map headline (Poverty): highest county | independent values | 57.6% in Oglala Lakota, SD | 57.6% in Oglala Lakota, SD |
| ✓ | Map headline (Poverty): fold gap | independent values | 41.1-fold gap | 41.1-fold gap |
| ✓ | Map US value (Poverty) | independent US value | 12.5% | 12.5% |
| ✓ | Map "Highest" list (Poverty) | independent values | Oglala Lakota, SD 57.6% Todd, SD 48.4% Corson, SD 44.2% Sioux, ND 43.3% Jackson, SD 42.4% | Oglala Lakota, SD 57.6% Todd, SD 48.4% Corson, SD 44.2% Sioux, ND 43.3% Jackson, SD 42.4% |
| ✓ | State map headline (Poverty): lowest state | state values (checked in A) | 7.2% in New Hampshire | 7.2% in New Hampshire |
| ✓ | State map headline (Poverty): highest state | state values (checked in A) | 18.9% in Louisiana | 18.9% in Louisiana |
| ✓ | Map headline (Median income): lowest county | independent values | $22,188 in Owsley, KY | $22,188 in Owsley, KY |
| ✓ | Map headline (Median income): highest county | independent values | $181,765 in Loudoun, VA | $181,765 in Loudoun, VA |
| ✓ | Map US value (Median income) | independent US value | $80,734 | $80,734 |
| ✓ | Map "Highest" list (Median income) | independent values | Loudoun, VA $181,765 Santa Clara, CA $164,281 San Mateo, CA $158,855 Fairfax, VA $153,637 Howard, MD $149,763 | Loudoun, VA $181,765 Santa Clara, CA $164,281 San Mateo, CA $158,855 Fairfax, VA $153,637 Howard, MD $149,763 |
| ✓ | State map headline (Median income): lowest state | state values (checked in A) | $56,447 in Mississippi | $56,447 in Mississippi |
| ✓ | State map headline (Median income): highest state | state values (checked in A) | $109,870 in District of Columbia | $109,870 in District of Columbia |
| ✓ | Map headline (Uninsured (all ages)): lowest county | independent values | 0.0% in Loving, TX | 0.0% in Loving, TX |
| ✓ | Map headline (Uninsured (all ages)): highest county | independent values | 44.6% in Oglala Lakota, SD | 44.6% in Oglala Lakota, SD |
| ✓ | Map US value (Uninsured (all ages)) | independent US value | 8.4% | 8.4% |
| ✓ | Map "Highest" list (Uninsured (all ages)) | independent values | Oglala Lakota, SD 44.6% LaGrange, IN 44.4% Buffalo, SD 43.0% Holmes, OH 41.5% Scotland, MO 39.0% | Oglala Lakota, SD 44.6% LaGrange, IN 44.4% Buffalo, SD 43.0% Holmes, OH 41.5% Scotland, MO 39.0% |
| ✓ | State map headline (Uninsured (all ages)): lowest state | state values (checked in A) | 2.6% in Massachusetts | 2.6% in Massachusetts |
| ✓ | State map headline (Uninsured (all ages)): highest state | state values (checked in A) | 17.1% in Texas | 17.1% in Texas |
| ✓ | Map headline (Life expectancy): lowest county | independent values | 52.9 yrs in Buffalo, SD | 52.9 yrs in Buffalo, SD |
| ✓ | Map headline (Life expectancy): highest county | independent values | 107.9 yrs in Oliver, ND | 107.9 yrs in Oliver, ND |
| ✓ | Map headline (Life expectancy): gap in years | independent values | a gap of 55.0 years | a gap of 55.0 years |
| ✓ | Map US value (Life expectancy) | independent US value | 77.6 yrs | 77.6 yrs |
| ✓ | Map "Highest" list (Life expectancy) | independent values | Oliver, ND 107.9 yrs Summit, CO 97.8 yrs Pitkin, CO 94.5 yrs Mono, CA 89.6 yrs Eagle, CO 89.4 yrs | Oliver, ND 107.9 yrs Summit, CO 97.8 yrs Pitkin, CO 94.5 yrs Mono, CA 89.6 yrs Eagle, CO 89.4 yrs |
| ✓ | Life expectancy headline note: Oliver, ND’s 95% interval | CHR supplement v147_cilow/cihigh | Oliver, ND, 79.0–136.9 yrs | Oliver, ND, 79.0–136.9 yrs |
| ✓ | State map headline (Life expectancy): lowest state | state values (checked in A) | 72.4 yrs in West Virginia | 72.4 yrs in West Virginia |
| ✓ | State map headline (Life expectancy): highest state | state values (checked in A) | 81.4 yrs in Hawaii | 81.4 yrs in Hawaii |
| ✓ | Queens, NY: Diabetes in the all-measures table | independent values | Diabetes 14.3% | Diabetes 14.3% |
| ✓ | Queens, NY: Obesity in the all-measures table | independent values | Obesity 24.0% | Obesity 24.0% |
| ✓ | Queens, NY: Depression in the all-measures table | independent values | Depression 13.7% | Depression 13.7% |
| ✓ | Queens, NY: High blood pressure in the all-measures table | independent values | High blood pressure 33.6% | High blood pressure 33.6% |
| ✓ | Queens, NY: Smoking in the all-measures table | independent values | Smoking 10.9% | Smoking 10.9% |
| ✓ | Queens, NY: Uninsured (18–64) in the all-measures table | independent values | Uninsured (18–64) 10.6% | Uninsured (18–64) 10.6% |
| ✓ | Queens, NY: Annual checkup in the all-measures table | independent values | Annual checkup 81.1% | Annual checkup 81.1% |
| ✓ | Queens, NY: Mental distress in the all-measures table | independent values | Mental distress 13.6% | Mental distress 13.6% |
| ✓ | Queens, NY: Poverty in the all-measures table | independent values | Poverty 12.9% | Poverty 12.9% |
| ✓ | Queens, NY: Median income in the all-measures table | independent values | Median income $86K | Median income $86K |
| ✓ | Queens, NY: Uninsured (all ages) in the all-measures table | independent values | Uninsured (all ages) 8.2% | Uninsured (all ages) 8.2% |
| ✓ | Queens, NY: Life expectancy in the all-measures table | independent values | Life expectancy 83.6 yrs | Life expectancy 83.6 yrs |
| ✓ | Queens, NY: life expectancy 95% interval | CHR supplement | 95% interval: 83.5–83.8 yrs | 95% interval: 83.5–83.8 yrs |
| ✓ | Robeson, NC: Diabetes in the all-measures table | independent values | Diabetes 18.4% | Diabetes 18.4% |
| ✓ | Robeson, NC: Obesity in the all-measures table | independent values | Obesity 47.9% | Obesity 47.9% |
| ✓ | Robeson, NC: Depression in the all-measures table | independent values | Depression 22.9% | Depression 22.9% |
| ✓ | Robeson, NC: High blood pressure in the all-measures table | independent values | High blood pressure 45.6% | High blood pressure 45.6% |
| ✓ | Robeson, NC: Smoking in the all-measures table | independent values | Smoking 22.5% | Smoking 22.5% |
| ✓ | Robeson, NC: Uninsured (18–64) in the all-measures table | independent values | Uninsured (18–64) 16.2% | Uninsured (18–64) 16.2% |
| ✓ | Robeson, NC: Annual checkup in the all-measures table | independent values | Annual checkup 81.3% | Annual checkup 81.3% |
| ✓ | Robeson, NC: Mental distress in the all-measures table | independent values | Mental distress 20.1% | Mental distress 20.1% |
| ✓ | Robeson, NC: Poverty in the all-measures table | independent values | Poverty 27.2% | Poverty 27.2% |
| ✓ | Robeson, NC: Median income in the all-measures table | independent values | Median income $42K | Median income $42K |
| ✓ | Robeson, NC: Uninsured (all ages) in the all-measures table | independent values | Uninsured (all ages) 14.2% | Uninsured (all ages) 14.2% |
| ✓ | Robeson, NC: Life expectancy in the all-measures table | independent values | Life expectancy 67.3 yrs | Life expectancy 67.3 yrs |
| ✓ | Robeson, NC: life expectancy 95% interval | CHR supplement | 95% interval: 66.7–67.8 yrs | 95% interval: 66.7–67.8 yrs |
| ✓ | Oliver, ND: Diabetes in the all-measures table | independent values | Diabetes 11.7% | Diabetes 11.7% |
| ✓ | Oliver, ND: Obesity in the all-measures table | independent values | Obesity 34.6% | Obesity 34.6% |
| ✓ | Oliver, ND: Depression in the all-measures table | independent values | Depression 19.0% | Depression 19.0% |
| ✓ | Oliver, ND: High blood pressure in the all-measures table | independent values | High blood pressure 37.3% | High blood pressure 37.3% |
| ✓ | Oliver, ND: Smoking in the all-measures table | independent values | Smoking 13.1% | Smoking 13.1% |
| ✓ | Oliver, ND: Uninsured (18–64) in the all-measures table | independent values | Uninsured (18–64) 6.4% | Uninsured (18–64) 6.4% |
| ✓ | Oliver, ND: Annual checkup in the all-measures table | independent values | Annual checkup 77.8% | Annual checkup 77.8% |
| ✓ | Oliver, ND: Mental distress in the all-measures table | independent values | Mental distress 12.8% | Mental distress 12.8% |
| ✓ | Oliver, ND: Poverty in the all-measures table | independent values | Poverty 5.2% | Poverty 5.2% |
| ✓ | Oliver, ND: Median income in the all-measures table | independent values | Median income $77K | Median income $77K |
| ✓ | Oliver, ND: Uninsured (all ages) in the all-measures table | independent values | Uninsured (all ages) 4.7% | Uninsured (all ages) 4.7% |
| ✓ | Oliver, ND: Life expectancy in the all-measures table | independent values | Life expectancy 107.9 yrs | Life expectancy 107.9 yrs |
| ✓ | Oliver, ND: life expectancy 95% interval | CHR supplement | 95% interval: 79.0–136.9 yrs | 95% interval: 79.0–136.9 yrs |
| ✓ | Compare suggestion (Life expectancy): highest vs lowest among 100,000+ | independent values | Fairfax, VA vs Robeson, NC | Fairfax, VA vs Robeson, NC |
| ✓ | Compare suggestion (Diabetes): highest vs lowest among 100,000+ | independent values | Robeson, NC vs Chittenden, VT | Robeson, NC vs Chittenden, VT |
| ✓ | Compare suggestion (Smoking): highest vs lowest among 100,000+ | independent values | Robeson, NC vs Utah, UT | Robeson, NC vs Utah, UT |
| ✓ | Compare Fairfax, VA: Diabetes | independent values | 10.7% | 10.7% |
| ✓ | Compare Fairfax, VA: Obesity | independent values | 24.0% | 24.0% |
| ✓ | Compare Fairfax, VA: Depression | independent values | 18.4% | 18.4% |
| ✓ | Compare Fairfax, VA: High blood pressure | independent values | 29.6% | 29.6% |
| ✓ | Compare Fairfax, VA: Smoking | independent values | 8.1% | 8.1% |
| ✓ | Compare Fairfax, VA: Uninsured (18–64) | independent values | 7.4% | 7.4% |
| ✓ | Compare Fairfax, VA: Annual checkup | independent values | 77.8% | 77.8% |
| ✓ | Compare Fairfax, VA: Mental distress | independent values | 12.2% | 12.2% |
| ✓ | Compare Fairfax, VA: Poverty | independent values | 5.9% | 5.9% |
| ✓ | Compare Fairfax, VA: Median income | independent values | $153,637 | $153,637 |
| ✓ | Compare Fairfax, VA: Uninsured (all ages) | independent values | 7.1% | 7.1% |
| ✓ | Compare Fairfax, VA: Life expectancy | independent values | 85.0 yrs | 85.0 yrs |
| ✓ | Compare Robeson, NC: Diabetes | independent values | 18.4% | 18.4% |
| ✓ | Compare Robeson, NC: Obesity | independent values | 47.9% | 47.9% |
| ✓ | Compare Robeson, NC: Depression | independent values | 22.9% | 22.9% |
| ✓ | Compare Robeson, NC: High blood pressure | independent values | 45.6% | 45.6% |
| ✓ | Compare Robeson, NC: Smoking | independent values | 22.5% | 22.5% |
| ✓ | Compare Robeson, NC: Uninsured (18–64) | independent values | 16.2% | 16.2% |
| ✓ | Compare Robeson, NC: Annual checkup | independent values | 81.3% | 81.3% |
| ✓ | Compare Robeson, NC: Mental distress | independent values | 20.1% | 20.1% |
| ✓ | Compare Robeson, NC: Poverty | independent values | 27.2% | 27.2% |
| ✓ | Compare Robeson, NC: Median income | independent values | $41,978 | $41,978 |
| ✓ | Compare Robeson, NC: Uninsured (all ages) | independent values | 14.2% | 14.2% |
| ✓ | Compare Robeson, NC: Life expectancy | independent values | 67.3 yrs | 67.3 yrs |
| ✓ | Explore: Pearson r (poverty × diabetes) | independent values | r = 0.71 | r = 0.71 |
| ✓ | Explore: least-squares slope | independent values | slope 0.34 | slope 0.34 |
| ✓ | Explore: counties with both values | independent values | 2,956 counties | 2,956 counties |
| ✓ | Explore: counties left out | independent values | 188 counties without both values | 188 counties without both values |
| ✓ | NYC headline: lowest Queens NTA (diabetes) | independent NTA values | 4.6% in Long Island City-Hunters Point | 4.6% in Long Island City-Hunters Point |
| ✓ | NYC headline: highest Queens NTA (diabetes) | independent NTA values | 19.5% in Flushing-Willets Point | 19.5% in Flushing-Willets Point |
| ✓ | NYC citywide diabetes | independent (all tracts) | 11.9% | 11.9% |
| ✓ | NYC panel: US diabetes | independent US value | US: 12.1% | US: 12.1% |
| ✓ | NYC "Highest in Queens" list | independent NTA values | Flushing-Willets Point 19.5% East Flushing 17.3% Murray Hill-Broadway Flushing 16.2% Jamaica 16.2% Rockaway Beach-Arverne-Edgemere 16.0% | Flushing-Willets Point 19.5% East Flushing 17.3% Murray Hill-Broadway Flushing 16.2% Jamaica 16.2% Rockaway Beach-Arverne-Edgemere 16.0% |
| ✓ | UHF headline: lowest Queens UHF area (diabetes) | EHDP (checked in C) | 8.8% in Long Island City - Astoria | 8.8% in Long Island City - Astoria |
| ✓ | UHF headline: highest Queens UHF area | EHDP (checked in C) | 24.1% in Southwest Queens | 24.1% in Southwest Queens |
| ✓ | UHF citywide diabetes | EHDP citywide row | 12.8% | 12.8% |
| ✓ | Queens tract headline: lowest tract | places_tract_2025_nyc.csv | 2.8% in Tract 19.02 (Long Island City-Hunters Point) | 2.8% in Tract 19.02 (Long Island City-Hunters Point) |
| ✓ | Queens tract headline: highest tract | places_tract_2025_nyc.csv | 50.3% in Tract 426 (St. Albans) | 50.3% in Tract 426 (St. Albans) |
| ✓ | Story 1: number of counties with 100,000+ residents | PLACES totalpopulation + CHR | Among the 610 US counties with at least 100,000 residents | Among the 610 US counties with at least 100,000 residents |
| ✓ | Story 1: lowest | CHR supplement | 67.3 yrs in Robeson, North Carolina | 67.3 yrs in Robeson, North Carolina |
| ✓ | Story 1: highest | CHR supplement | 85.0 yrs in Fairfax, Virginia | 85.0 yrs in Fairfax, Virginia |
| ✓ | Story 1: years apart | CHR supplement | 17.7 years apart | 17.7 years apart |
| ✓ | Story 2: the pair | raw NTA boundaries + tract file | Chinatown-Two Bridges and Financial District-Battery Park City | Chinatown-Two Bridges and Financial District-Battery Park City |
| ✓ | Story 2: distance between centers | raw NTA boundaries (full precision) | about 0.9 miles apart | about 0.9 miles apart |
| ✓ | Story 2: higher value | tract file | 17.7% in the first | 17.7% in the first |
| ✓ | Story 2: lower value | tract file | 4.3% in the second | 4.3% in the second |
| ✓ | Story 2: ratio | tract file | 4.1× as common | 4.1× as common |
| ✓ | Story 2: US diabetes | PLACES county file | the figure is 12.1% | the figure is 12.1% |
| ✓ | Story 3: groups and regions | ACS table shells | lists 27 specific Asian groups across 4 regions (East Asian, Southeast Asian, South Asian, Central Asian) | lists 27 specific Asian groups across 4 regions (East Asian, Southeast Asian, South Asian, Central Asian) |
| ✓ | Story 3: groups with a nonzero estimate in Queens | B02015 Queens | 25 of those 27 groups | 25 of those 27 groups |
| ✓ | Story 3: largest group | B02015 Queens | from 245,276 Chinese, except Taiwanese | from 245,276 Chinese, except Taiwanese |
| ✓ | Story 3: smallest named group | B02015 Queens | to 62 Laotian | to 62 Laotian |
| ✓ | Story 3: Asian alone total | B02015_E001 Queens | 604,964 residents who are Asian alone | 604,964 residents who are Asian alone |
| ✓ | Story 3: B02018 groups tallied | B02018_E001 Queens ("Total Groups Tallied") | 666,097 group responses | 666,097 group responses |
| ✓ | Story 3 chart: Chinese, except Taiwanese | B02015 Queens estimate ± margin of error | Chinese, except Taiwanese 245,276 ±5,931 | Chinese, except Taiwanese 245,276 ±5,931 |
| ✓ | Story 3 chart: Hmong | B02015 Queens estimate ± margin of error | Hmong 81 ±115 | Hmong 81 ±115 |
| ✓ | Story 3 chart: Japanese | B02015 Queens estimate ± margin of error | Japanese 6,422 ±1,149 | Japanese 6,422 ±1,149 |
| ✓ | Story 3 chart: Korean | B02015 Queens estimate ± margin of error | Korean 45,797 ±2,776 | Korean 45,797 ±2,776 |
| ✓ | Story 3 chart: Mongolian | B02015 Queens estimate ± margin of error | Mongolian 155 ±104 | Mongolian 155 ±104 |
| ✓ | Story 3 chart: Okinawan | B02015 Queens estimate ± margin of error | Okinawan 0 ±32 | Okinawan 0 ±32 |
| ✓ | Story 3 chart: Taiwanese | B02015 Queens estimate ± margin of error | Taiwanese 7,175 ±1,135 | Taiwanese 7,175 ±1,135 |
| ✓ | Story 3 chart: Other East Asian | B02015 Queens estimate ± margin of error | Other East Asian 16 ±25 | Other East Asian 16 ±25 |
| ✓ | Story 3 chart: Burmese | B02015 Queens estimate ± margin of error | Burmese 3,618 ±925 | Burmese 3,618 ±925 |
| ✓ | Story 3 chart: Cambodian | B02015 Queens estimate ± margin of error | Cambodian 721 ±391 | Cambodian 721 ±391 |
| ✓ | Story 3 chart: Filipino | B02015 Queens estimate ± margin of error | Filipino 41,337 ±2,690 | Filipino 41,337 ±2,690 |
| ✓ | Story 3 chart: Indonesian | B02015 Queens estimate ± margin of error | Indonesian 5,060 ±1,112 | Indonesian 5,060 ±1,112 |
| ✓ | Story 3 chart: Laotian | B02015 Queens estimate ± margin of error | Laotian 62 ±51 | Laotian 62 ±51 |
| ✓ | Story 3 chart: Malaysian | B02015 Queens estimate ± margin of error | Malaysian 1,809 ±474 | Malaysian 1,809 ±474 |
| ✓ | Story 3 chart: Mien | B02015 Queens estimate ± margin of error | Mien 0 ±32 | Mien 0 ±32 |
| ✓ | Story 3 chart: Singaporean | B02015 Queens estimate ± margin of error | Singaporean 346 ±204 | Singaporean 346 ±204 |
| ✓ | Story 3 chart: Thai | B02015 Queens estimate ± margin of error | Thai 4,804 ±844 | Thai 4,804 ±844 |
| ✓ | Story 3 chart: Vietnamese | B02015 Queens estimate ± margin of error | Vietnamese 5,135 ±1,030 | Vietnamese 5,135 ±1,030 |
| ✓ | Story 3 chart: Other Southeast Asian | B02015 Queens estimate ± margin of error | Other Southeast Asian 81 ±60 | Other Southeast Asian 81 ±60 |
| ✓ | Story 3 chart: Asian Indian | B02015 Queens estimate ± margin of error | Asian Indian 120,735 ±4,601 | Asian Indian 120,735 ±4,601 |
| ✓ | Story 3 chart: Bangladeshi | B02015 Queens estimate ± margin of error | Bangladeshi 61,737 ±4,178 | Bangladeshi 61,737 ±4,178 |
| ✓ | Story 3 chart: Bhutanese | B02015 Queens estimate ± margin of error | Bhutanese 715 ±332 | Bhutanese 715 ±332 |
| ✓ | Story 3 chart: Nepalese | B02015 Queens estimate ± margin of error | Nepalese 13,330 ±2,010 | Nepalese 13,330 ±2,010 |
| ✓ | Story 3 chart: Pakistani | B02015 Queens estimate ± margin of error | Pakistani 18,148 ±2,157 | Pakistani 18,148 ±2,157 |
| ✓ | Story 3 chart: Sikh | B02015 Queens estimate ± margin of error | Sikh 576 ±509 | Sikh 576 ±509 |
| ✓ | Story 3 chart: Sri Lankan | B02015 Queens estimate ± margin of error | Sri Lankan 1,153 ±411 | Sri Lankan 1,153 ±411 |
| ✓ | Story 3 chart: Other South Asian | B02015 Queens estimate ± margin of error | Other South Asian 400 ±238 | Other South Asian 400 ±238 |
| ✓ | Story 3 chart: Afghan | B02015 Queens estimate ± margin of error | Afghan 2,698 ±872 | Afghan 2,698 ±872 |
| ✓ | Story 3 chart: Kazakh | B02015 Queens estimate ± margin of error | Kazakh 85 ±73 | Kazakh 85 ±73 |
| ✓ | Story 3 chart: Uzbek | B02015 Queens estimate ± margin of error | Uzbek 1,398 ±788 | Uzbek 1,398 ±788 |
| ✓ | Story 3 chart: Other Central Asian | B02015 Queens estimate ± margin of error | Other Central Asian 857 ±384 | Other Central Asian 857 ±384 |
| ✓ | Story 3 chart: Other Asian, specified | B02015 Queens estimate ± margin of error | Other Asian, specified 38 ±48 | Other Asian, specified 38 ±48 |
| ✓ | Story 3 chart: Other Asian, not specified | B02015 Queens estimate ± margin of error | Other Asian, not specified 5,613 ±926 | Other Asian, not specified 5,613 ±926 |
| ✓ | Story 3 chart: Two or more Asian | B02015 Queens estimate ± margin of error | Two or more Asian 9,586 ±1,381 | Two or more Asian 9,586 ±1,381 |
| ✓ | Story 4: Nepalese | B02015 Queens | Nepalese (13,330 in Queens, ±2,010) | Nepalese (13,330 in Queens, ±2,010) |
| ✓ | Story 4: Bhutanese | B02015 Queens | Bhutanese (715, ±332) | Bhutanese (715, ±332) |
| ✓ | Story 4: Tibetan code | 2024 ACS Code Lists | has code 4026 | has code 4026 |
| ✓ | Story 4: enclosing range | 2024 ACS Code Lists | range 4020-4039 | range 4020-4039 |
| ✓ | Story 4: Chinese line value repeated | B02015 Queens | at 245,276 | at 245,276 |
| ✓ | Story 5 quote omh-combined on the page | doc_hhs_omh_asian_american_health.html | Federal data collection and reporting practices have often combined Asian Americ | Federal data collection and reporting practices have often combined Asian Americ |
| ✓ | Story 5 quote omh-granular on the page | doc_hhs_omh_asian_american_health.html | can help reveal the unique health status and needs within the Asian American, Na | can help reveal the unique health status and needs within the Asian American, Na |
| ✓ | Story 5 quote omb-spd15 on the page | doc_federal_register_2024-06469.htm | require the collection of more detail beyond the minimum race and ethnicity repo | require the collection of more detail beyond the minimum race and ethnicity repo |
| ✓ | Tour step 2 caption | independent values | 67.3 yrs: the lowest life expectancy among the 610 counties | 67.3 yrs: the lowest life expectancy among the 610 counties |
| ✓ | Tour step 3 caption | independent values | 85.0 yrs: the highest among those counties, 17.7 years more than Robeson, NC | 85.0 yrs: the highest among those counties, 17.7 years more than Robeson, NC |
| ✓ | Tour step 6 caption | independent values | About 0.9 miles away: 4.3%. Chinatown-Two Bridges is 4.1× as high. | About 0.9 miles away: 4.3%. Chinatown-Two Bridges is 4.1× as high. |
| ✓ | About: Kentucky and Pennsylvania county counts | county shapes | Kentucky and Pennsylvania (120 and 67 counties) | Kentucky and Pennsylvania (120 and 67 counties) |
| ✓ | About: counties without life expectancy | CHR supplement | blank for 86 counties | blank for 86 counties |
| ✓ | About: of them, Connecticut planning regions | CHR supplement | 9 of them Connecticut’s planning regions | 9 of them Connecticut’s planning regions |
| ✓ | About: NTAs without a PLACES estimate | tract file | 55 of 262 neighborhood areas | 55 of 262 neighborhood areas |
| ✓ | About: PLACES last updated | places_county_2025_metadata.json | last updated 2025-12-04 | last updated 2025-12-04 |
| ✓ | About: download date | data/raw/manifest.json | downloaded on 2026-12-09 | downloaded on 2026-12-09 |
| ✓ | About: downloaded file count | data/raw/manifest.json | Every downloaded file (40) | Every downloaded file (40) |
| ✓ | About: life expectancy data years | CHR supplemental codebook | 2021–2023 data | 2021–2023 data |

<!-- END GENERATED -->
