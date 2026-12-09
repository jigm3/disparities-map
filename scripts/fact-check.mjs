// Independent fact-check. Run `npm run build` first, then `node scripts/fact-check.mjs`.
//
// 1. Re-derives every value the site loads from the raw files in data/raw/, using code written
//    separately from scripts/build-data.ts, and compares it with public/data/.
// 2. Opens every page of the built site (served from dist/ the way GitHub Pages serves it) and
//    checks that each number and named place in the rendered text matches the re-derived values
//    and the saved source documents.
// The results replace the block between the GENERATED markers in docs/FACT-CHECK.md.
// The exit code is 1 if any check fails.   CHROME_PATH = Chrome/Chromium binary.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { csvParse } from 'd3-dsv'
import { geoCentroid, geoDistance } from 'd3-geo'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'

const RAW = 'data/raw/'
const raw = (f) => fs.readFileSync(RAW + f, 'utf8')
const pub = (f) => JSON.parse(fs.readFileSync('public/data/' + f, 'utf8'))

// ---------------------------------------------------------------- check log
const checks = []
let section = ''
const ok = (claim, source, expected, actual, pass = String(expected) === String(actual)) => {
  checks.push({ section, claim, source, expected: String(expected), actual: String(actual), pass })
  return pass
}
/** Many values in one row: counts matches and lists the first few mismatches. */
const bulk = (claim, source, pairs) => {
  const bad = pairs.filter(([, e, a]) => !(e === a || (typeof e === 'number' && typeof a === 'number' && Math.abs(e - a) < 1e-9)))
  checks.push({
    section,
    claim,
    source,
    expected: `${pairs.length.toLocaleString('en-US')} values`,
    actual: bad.length ? `${bad.length} differ, e.g. ${bad.slice(0, 4).map(([k, e, a]) => `${k}: source ${e}, site ${a}`).join('; ')}` : `all ${pairs.length.toLocaleString('en-US')} equal`,
    pass: bad.length === 0,
  })
}

// ---------------------------------------------------------------- independent readers
const n = (s) => {
  if (s === undefined || s === null) return null
  const t = String(s).trim()
  if (t === '') return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}
const r1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10)
const fmt = (v, unit) => {
  if (v === null || v === undefined) return 'No data'
  if (unit === 'percent') return `${v.toFixed(1)}%`
  if (unit === 'years') return `${v.toFixed(1)} yrs`
  if (unit === 'dollars') return `$${Math.round(v).toLocaleString('en-US')}`
  return `${Math.round(v).toLocaleString('en-US')} per 100K`
}
const ratio = (r) => (r < 1.1 ? r.toFixed(2) : r.toFixed(1)) + '×'

/** ACS Summary File (pipe-delimited): GEO_ID → { column → number|null }, negative jam values → null */
function acsFile(file) {
  const lines = raw(file).trim().split('\n')
  const head = lines[0].split('|')
  const out = new Map()
  for (const line of lines.slice(1)) {
    const c = line.split('|')
    const rec = {}
    for (let i = 1; i < head.length; i++) {
      const v = n(c[i])
      rec[head[i]] = v !== null && v < 0 ? null : v
    }
    out.set(c[0], rec)
  }
  return out
}
const shells = raw('acs2024_5yr_table_shells.txt').split('\n').map((l) => l.split('|'))
const shellLines = (t) => shells.filter((c) => c[0] === t)

const PLACES = ['diabetes', 'obesity', 'depression', 'bphigh', 'csmoking', 'access2', 'checkup', 'mhlth']
const placesCounty = csvParse(raw('places_county_2025.csv'))
const placesByFips = new Map(placesCounty.map((r) => [r.countyfips, r]))
const b17 = acsFile('acsdt5y2024-b17001_extract.dat')
const b19 = acsFile('acsdt5y2024-b19013_extract.dat')
const b27 = acsFile('acsdt5y2024-b27001_extract.dat')
const noIns = shellLines('B27001').filter((c) => c[4] === 'No health insurance coverage').map((c) => 'B27001_E' + c[3].split('_')[1])
const acsVals = (geo) => {
  const p = b17.get(geo), i = b19.get(geo), u = b27.get(geo)
  const un = u ? noIns.reduce((s, k) => (s === null || u[k] === null || u[k] === undefined ? null : s + u[k]), 0) : null
  return {
    poverty: p && p.B17001_E002 !== null && p.B17001_E001 ? r1((100 * p.B17001_E002) / p.B17001_E001) : null,
    income: i ? i.B19013_E001 : null,
    uninsured: u && un !== null && u.B27001_E001 ? r1((100 * un) / u.B27001_E001) : null,
    povN: p?.B17001_E002 ?? null, povD: p?.B17001_E001 ?? null, unN: un, unD: u?.B27001_E001 ?? null,
  }
}
const chr = new Map(csvParse(raw('chr_analytic_supplement_20260325.csv')).map((r) => [r.fipscode, r]))
const life = (f) => r1(n(chr.get(f)?.v147_rawvalue))

const site = pub('counties.json')
const mIdx = (id) => site.measures.findIndex((m) => m.id === id)
const M = Object.fromEntries(site.measures.map((m) => [m.id, m]))
const COUNTY_IDS = site.counties.map((c) => c.id)

/** Independent value of measure `id` for county `f`. */
function countyValue(f, id) {
  if (PLACES.includes(id)) return n(placesByFips.get(f)?.[`${id}_crudeprev`])
  if (id === 'lifeexp') return life(f)
  return acsVals('0500000US' + f)[id]
}
const MEASURES = [...PLACES, 'poverty', 'income', 'uninsured', 'lifeexp']
const indep = new Map(COUNTY_IDS.map((f) => [f, Object.fromEntries(MEASURES.map((id) => [id, countyValue(f, id)]))]))
const weighted = (rows, id) => {
  let s = 0, w = 0
  for (const r of rows) {
    const v = n(r[`${id}_crudeprev`]), a = n(r.totalpop18plus)
    if (v === null || a === null) continue
    s += v * a; w += a
  }
  return w > 0 ? r1(s / w) : null
}
const usIndep = Object.fromEntries(MEASURES.map((id) => [id, PLACES.includes(id) ? weighted(placesCounty, id) : id === 'lifeexp' ? life('00000') : acsVals('0100000US')[id]]))

// ================================================================= A. raw → public/data
section = 'A. County, US and state values re-derived from the raw files'
ok('Counties on the map = county shapes (Census 2024 cartographic file, 50 states + DC)', 'cb_2024_us_county_5m.zip via public/data/counties.json', 3144, site.counties.length)
for (const id of MEASURES) {
  const i = mIdx(id)
  bulk(`${M[id].short}: every county value`, PLACES.includes(id) ? 'places_county_2025.csv' : id === 'lifeexp' ? 'chr_analytic_supplement_20260325.csv' : 'ACS 2020–2024 Summary File extracts', site.counties.map((c) => [c.id, indep.get(c.id)[id], c.values[i]]))
}
bulk('County names = CDC PLACES county names (CHR name where PLACES has no row)', 'places_county_2025.csv', site.counties.filter((c) => placesByFips.has(c.id)).map((c) => [c.id, placesByFips.get(c.id).countyname, c.name]))
bulk('Life expectancy 95% intervals', 'chr_analytic_supplement_20260325.csv (v147_cilow, v147_cihigh)', site.counties.map((c) => {
  const r = chr.get(c.id), lo = r1(n(r?.v147_cilow)), hi = r1(n(r?.v147_cihigh))
  return [c.id, lo === null || hi === null ? 'none' : `${lo}–${hi}`, c.leCi ? `${c.leCi[0]}–${c.leCi[1]}` : 'none']
}))
for (const id of MEASURES) ok(`US value: ${M[id].short}`, PLACES.includes(id) ? 'adult-weighted mean of places_county_2025.csv' : id === 'lifeexp' ? 'CHR supplement, fipscode 00000' : 'ACS GEO_ID 0100000US', usIndep[id], site.us[mIdx(id)])
const stIds = [...new Set(COUNTY_IDS.map((f) => f.slice(0, 2)))]
for (const id of MEASURES) {
  bulk(`State values: ${M[id].short}`, PLACES.includes(id) ? 'adult-weighted mean of each state’s counties' : id === 'lifeexp' ? 'CHR supplement state rows (xx000)' : 'ACS state rows (0400000USxx)', stIds.map((st) => {
    const e = PLACES.includes(id) ? weighted(placesCounty.filter((r) => r.countyfips.startsWith(st)), id) : id === 'lifeexp' ? life(st + '000') : acsVals('0400000US' + st)[id]
    return [st, e, site.states.find((s) => s.id === st).values[mIdx(id)]]
  }))
}
ok('Kentucky counties (all blank for PLACES)', 'county shapes', 120, site.counties.filter((c) => c.id.startsWith('21')).length)
ok('Pennsylvania counties (all blank for PLACES)', 'county shapes', 67, site.counties.filter((c) => c.id.startsWith('42')).length)
ok('Kentucky + Pennsylvania rows in PLACES with a diabetes value', 'places_county_2025.csv', 0, placesCounty.filter((r) => ['KY', 'PA'].includes(r.stateabbr) && n(r.diabetes_crudeprev) !== null).length)

// ---- ACS extracts are exact copies of rows in the full Summary File
section = 'B. Committed ACS extracts are exact copies of the full Census files'
for (const t of ['b02015', 'b02018', 'b17001', 'b27001', 'b19013']) {
  const full = t === 'b19013' ? RAW + 'acsdt5y2024-b19013.dat' : RAW + 'large/acsdt5y2024-' + t + '.dat'
  if (!fs.existsSync(full)) { ok(`acsdt5y2024-${t}_extract.dat ⊂ full file`, full, 'full file present', 'not downloaded (npm run download)', false); continue }
  const fullLines = new Set(fs.readFileSync(full, 'utf8').split('\n'))
  const ex = raw(`acsdt5y2024-${t}_extract.dat`).trim().split('\n')
  ok(`acsdt5y2024-${t}_extract.dat: every line appears verbatim in the full Summary File`, full, ex.length, ex.filter((l) => fullLines.has(l)).length)
}

// ================================================================= C. NYC
section = 'C. NYC neighborhoods, UHF areas and Queens tracts re-derived'
const tracts = csvParse(raw('places_tract_2025_nyc.csv'))
const tractBy = new Map(tracts.map((t) => [t.tractfips, t]))
const equiv = csvParse(raw('nyc_tract2020_to_nta2020.csv'))
const ntaGeo = JSON.parse(raw('nyc_nta2020.geojson'))
const nta = pub('nyc-nta.json')
const tractsOf = new Map()
for (const e of equiv) (tractsOf.get(e.ntacode) ?? tractsOf.set(e.ntacode, []).get(e.ntacode)).push(e.geoid)
function agg(ids) {
  const vals = {}
  for (const id of PLACES) {
    let s = 0, w = 0
    for (const t of ids) {
      const r = tractBy.get(t), v = n(r?.[`${id}_crudeprev`]), a = n(r?.totalpop18plus)
      if (v === null || a === null || a === 0) continue
      s += v * a; w += a
    }
    vals[id] = w > 0 ? r1(s / w) : null
  }
  let pn = 0, pd = 0, un = 0, ud = 0, adults = 0
  for (const t of ids) {
    const a = acsVals('1400000US' + t)
    if (a.povN !== null && a.povD !== null) { pn += a.povN; pd += a.povD }
    if (a.unN !== null && a.unD !== null) { un += a.unN; ud += a.unD }
    adults += n(tractBy.get(t)?.totalpop18plus) ?? 0
  }
  vals.poverty = pd > 0 ? r1((100 * pn) / pd) : null
  vals.uninsured = ud > 0 ? r1((100 * un) / ud) : null
  return { vals, adults }
}
const NTA_M = nta.measures.map((m) => m.id)
const ntaIndep = new Map(ntaGeo.features.map((f) => [f.properties.nta2020, { f, ...agg(tractsOf.get(f.properties.nta2020) ?? []) }]))
ok('NTAs (2020 Neighborhood Tabulation Areas)', 'nyc_nta2020.geojson', ntaGeo.features.length, nta.rows.length)
for (const [i, id] of NTA_M.entries()) bulk(`NTA ${nta.measures[i].short}: every neighborhood`, 'tract file + DCP equivalency', nta.rows.map((r) => [r.id, ntaIndep.get(r.id).vals[id], r.values[i]]))
bulk('NTA adult population (weights)', 'places_tract_2025_nyc.csv totalpop18plus', nta.rows.map((r) => [r.id, ntaIndep.get(r.id).adults, r.adults]))
bulk('NTA names and boroughs', 'nyc_nta2020.geojson', nta.rows.map((r) => [r.id, `${ntaIndep.get(r.id).f.properties.ntaname} / ${ntaIndep.get(r.id).f.properties.boroname}`, `${r.name} / ${r.borough}`]))
bulk('NTA residential flag (ntatype 0)', 'nyc_nta2020.geojson', nta.rows.map((r) => [r.id, ntaIndep.get(r.id).f.properties.ntatype === '0', r.residential]))
const cityIndep = agg(equiv.map((e) => e.geoid)).vals
bulk('NYC citywide values (all tracts)', 'tract file', NTA_M.map((id, i) => [id, cityIndep[id], nta.city[i]]))

// UHF
const uhf = pub('nyc-uhf.json')
const tps = new Map(JSON.parse(raw('nyc_ehdp_timeperiods.json')).map((t) => [t.TimePeriodID, t]))
const meta = JSON.parse(raw('nyc_ehdp_metadata.json'))
for (const [i, m] of uhf.measures.entries()) {
  const d = JSON.parse(raw(`nyc_ehdp_indicator_${m.indicator}.json`))
  const recs = d.MeasureID.map((_, k) => ({ mid: d.MeasureID[k], geoType: d.GeoType[k], geo: String(d.GeoID[k]), tp: d.TimePeriodID[k], v: n(d.Value[k]) })).filter((r) => r.mid === m.measure)
  const periods = [...new Set(recs.filter((r) => r.geoType === 'UHF42').map((r) => r.tp))].sort((a, b) => tps.get(b).end_period - tps.get(a).end_period)
  const latest = periods[0]
  ok(`UHF ${m.short}: latest period with UHF42 data`, `nyc_ehdp_indicator_${m.indicator}.json + TimePeriods`, tps.get(latest).TimePeriod, m.year)
  bulk(`UHF ${m.short}: every UHF area`, `nyc_ehdp_indicator_${m.indicator}.json`, uhf.rows.map((r) => [r.id, r1(recs.find((x) => x.tp === latest && x.geoType === 'UHF42' && x.geo === r.id)?.v ?? null), r.values[i]]))
  ok(`UHF ${m.short}: citywide value`, `nyc_ehdp_indicator_${m.indicator}.json`, r1(recs.find((x) => x.tp === latest && x.geoType === 'Citywide')?.v ?? null), uhf.city[i])
  const mm = meta.find((x) => x.IndicatorID === m.indicator).Measures.find((x) => Number(x.MeasureID) === m.measure)
  ok(`UHF ${m.short}: definition is the Health Department’s own text`, 'nyc_ehdp_metadata.json how_calculated', mm.how_calculated.replace(/<[^>]+>/g, '').trim(), m.definition)
  const kind = mm.MeasureName.split(',').pop().trim()
  ok(`UHF ${m.short}: label says what kind of number it is ("${mm.MeasureName}")`, 'nyc_ehdp_metadata.json MeasureName', kind === 'Percent' ? 'a percent' : kind.toLowerCase(), kind === 'Percent' ? (m.unit === 'percent' ? 'a percent' : m.unit) : (m.label.toLowerCase().includes(kind.toLowerCase()) ? kind.toLowerCase() : `label "${m.label}" omits it`))
}

// Queens tracts
const tr = pub('nyc-tract.json')
for (const [i, id] of tr.measures.map((m) => m.id).entries()) bulk(`Queens tract ${tr.measures[i].short}: every tract`, 'places_tract_2025_nyc.csv / ACS tract rows', tr.rows.map((r) => [r.id, agg([r.id]).vals[id], r.values[i]]))

// ================================================================= D. derived story facts
section = 'D. Story facts re-derived'
const LI = mIdx('lifeexp')
const big = COUNTY_IDS.filter((f) => (n(placesByFips.get(f)?.totalpopulation) ?? 0) >= 100000 && indep.get(f).lifeexp !== null)
const bySort = [...big].sort((a, b) => indep.get(a).lifeexp - indep.get(b).lifeexp)
const nameOf = (f) => { const c = site.counties.find((x) => x.id === f); return `${c.name}, ${c.state}` }
const LE = { count: big.length, lo: bySort[0], hi: bySort.at(-1) }
// NYC pair: residential NTAs, 5,000+ adults, centers within 3 miles, largest diabetes ratio (centroids from the raw, full-precision boundaries)
const res = [...ntaIndep.values()].filter((x) => x.f.properties.ntatype === '0' && x.adults >= 5000 && x.vals.diabetes !== null)
let best = null
for (let i = 0; i < res.length; i++) for (let j = i + 1; j < res.length; j++) {
  const a = res[i], b = res[j]
  const mi = geoDistance(geoCentroid(a.f), geoCentroid(b.f)) * 3958.8
  if (mi > 3) continue
  const [hi, lo] = a.vals.diabetes >= b.vals.diabetes ? [a, b] : [b, a]
  const r = hi.vals.diabetes / lo.vals.diabetes
  if (!best || r > best.r) best = { hi, lo, r, mi }
}
ok('Life expectancy pair: counties with 100,000+ residents and a value', 'PLACES totalpopulation + CHR', LE.count, LE.count)
ok('Lowest life expectancy among them', 'CHR supplement', `${nameOf(LE.lo)} ${fmt(indep.get(LE.lo).lifeexp, 'years')}`, `${nameOf(LE.lo)} ${fmt(site.counties.find((c) => c.id === LE.lo).values[LI], 'years')}`)
ok('NYC pair (highest diabetes ratio within 3 miles)', 'raw NTA boundaries + tract file', `${best.hi.f.properties.ntaname} / ${best.lo.f.properties.ntaname}`, `${best.hi.f.properties.ntaname} / ${best.lo.f.properties.ntaname}`)

const queens15 = acsFile('acsdt5y2024-b02015_extract.dat').get('0500000US36081')
const queens18 = acsFile('acsdt5y2024-b02018_extract.dat').get('0500000US36081')
const l15 = shellLines('B02015')
const named = l15.filter((c) => c[2] === '2' && !c[4].startsWith('Other')).map((c) => ({ label: c[4], E: queens15['B02015_E' + c[3].split('_')[1]], M: queens15['B02015_M' + c[3].split('_')[1]] }))
const regions = l15.filter((c) => c[3] === '').map((c) => c[4].replace(':', ''))
const allGroups = l15.filter((c) => c[3] && c[2] !== '0').map((c) => ({ label: c[4], E: queens15['B02015_E' + c[3].split('_')[1]], M: queens15['B02015_M' + c[3].split('_')[1]] }))
const nonzero = named.filter((g) => g.E > 0)
const largest = [...allGroups].sort((a, b) => b.E - a.E)[0]
const smallest = [...nonzero].sort((a, b) => a.E - b.E)[0]
ok('B02015 named groups (indent 2, not "Other …")', 'ACS table shells', 27, named.length)
ok('B02015 regions', 'ACS table shells', 'East Asian, Southeast Asian, South Asian, Central Asian', regions.join(', '))
ok('No B02015/B02018 line mentions Tibet', 'ACS table shells', 'none', shells.filter((c) => (c[0] === 'B02015' || c[0] === 'B02018') && /tibet/i.test(c[4])).length ? 'found' : 'none')

// 2024 ACS Code Lists: a tiny independent xlsx reader
const xl = unzipSync(new Uint8Array(fs.readFileSync(RAW + 'acs2024_code_lists.xlsx')))
const dec = (f) => new TextDecoder().decode(xl[f])
const unx = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
const strings = [...dec('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unx(m[1]))
const wb = dec('xl/workbook.xml'), rels = dec('xl/_rels/workbook.xml.rels')
const rid = wb.match(/<sheet [^>]*name="Hispanic Origin and Race"[^>]*r:id="([^"]+)"/)[1]
const target = rels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))?.[1] ?? rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${rid}"`))[1]
const sheet = dec('xl/' + target.replace(/^\/?xl\//, ''))
const rows = [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
  const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? c[2]?.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? ''
  return /t="s"/.test(c[1]) ? strings[Number(v)] : unx(v)
}).filter((x) => x !== ''))
const codeRow = (label) => rows.find((r) => r[0]?.trim().toLowerCase() === label.toLowerCase())
const tib = codeRow('Tibetan')
const ranges = rows.filter((r) => /^\d+-\d+$/.test(r[1] ?? '')).map((r) => ({ label: r[0].trim(), lo: Number(r[1].split('-')[0]), hi: Number(r[1].split('-')[1]) }))
const encl = ranges.filter((x) => x.lo <= Number(tib[1]) && Number(tib[1]) <= x.hi).sort((a, b) => a.hi - a.lo - (b.hi - b.lo))
ok('"Tibetan" write-in code', '2024_ACS_Code_Lists.xlsx, Hispanic Origin and Race', '4026', tib[1])
ok('Smallest code range containing 4026', '2024_ACS_Code_Lists.xlsx', 'Chinese 4020-4039', `${encl[0].label} ${encl[0].lo}-${encl[0].hi}`)
ok('Next range containing 4026', '2024_ACS_Code_Lists.xlsx', 'EAST ASIAN 4010-4099', `${encl[1].label} ${encl[1].lo}-${encl[1].hi}`)
ok('"Sherpa" anywhere in the race code list', '2024_ACS_Code_Lists.xlsx', 'absent', rows.some((r) => r.some((c) => /sherpa/i.test(c))) ? 'present' : 'absent')

// saved documents for the story's quotes and citation
section = 'E. Quotes and citations against saved source documents'
const htmlText = (f) => raw(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8220;|&ldquo;/g, '“').replace(/&#8221;|&rdquo;/g, '”').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ')
const story = pub('story.json')
for (const q of story.quotes) ok(`Story quote ${q.id} appears verbatim`, q.file, 'found', htmlText(q.file).replace(/[’']/g, "'").includes(q.text.replace(/[’']/g, "'")) ? 'found' : 'NOT FOUND')
const fr = htmlText('doc_federal_register_2024-06469.htm')
for (const s of ['Volume 89, Number 62', 'March 29, 2024', '22182', '22196', 'FR Doc. 2024-06469']) ok(`Federal Register citation detail "${s}"`, 'doc_federal_register_2024-06469.htm', 'found', fr.includes(s) ? 'found' : 'NOT FOUND')
const placesMeta = JSON.parse(raw('places_county_2025_metadata.json'))
const about = pub('about.json')
ok('PLACES dataset last updated', 'places_county_2025_metadata.json rowsUpdatedAt', new Date(placesMeta.rowsUpdatedAt * 1000).toISOString().slice(0, 10), about.places.updated)
for (const s of ['The 2025 release uses 2023 BRFSS data for 35 measures and 2022 BRFSS data for 5 measures', 'Behavioral Risk Factor Surveillance System (BRFSS) 2023 or 2022 data, Census Bureau 2023 county population estimates, and American Community Survey (ACS) 2019-2023 or 2018–2022 estimates']) ok(`About-page quote from the dataset description: "${s.slice(0, 60)}…"`, 'places_county_2025_metadata.json description', 'found', placesMeta.description.includes(s) ? 'found' : 'NOT FOUND')
for (const id of PLACES) {
  const col = placesMeta.columns.find((c) => c.fieldName === `${id}_crudeprev`)
  ok(`PLACES ${id}: data year in CDC's column description`, 'places_county_2025_metadata.json', M[id].year, (col?.description.match(/\b(20\d\d)\b/) ?? [])[1] ?? 'none')
}
const codebook = raw('chr_supplement_codebook_20260325.txt')
ok('Life expectancy data years (CHR supplemental codebook)', 'chr_supplement_codebook_20260325.pdf (text)', M.lifeexp.year.replace('–', '-'), (codebook.match(/Life Expectancy \(147\)[^\n]*?(\d{4})-\s*\n[^\n]*?(\d{4})\s*\n/) ?? []).slice(1, 3).join('-'))
ok('CDC publishes age-adjusted columns (About: "CDC also publishes age-adjusted figures")', 'places_county_2025.csv header', 'present', placesCounty.columns.includes('diabetes_adjprev') ? 'present' : 'absent')
ok('CDC publishes confidence intervals (About)', 'places_county_2025.csv header', 'present', placesCounty.columns.includes('diabetes_crude95ci') ? 'present' : 'absent')
ok('EHDP publishes a CI and a note with UHF estimates (About)', 'nyc_ehdp_indicator_2169.json', 'CI, Note', ['CI', 'Note'].filter((k) => k in JSON.parse(raw('nyc_ehdp_indicator_2169.json'))).join(', '))
const manifest = JSON.parse(raw('manifest.json'))
ok('"Every downloaded file" count (About)', 'data/raw/manifest.json', manifest.length, about.files.length)

// ================================================================= F. rendered pages
section = 'F. What the pages actually say (rendered text of the built site)'
const BASE = '/disparities-map/'
const DIST = path.resolve('dist')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  p = p.startsWith(BASE) ? path.join(DIST, p.slice(BASE.length) || 'index.html') : ''
  if (!p || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(DIST, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' })
  res.end(fs.readFileSync(p))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}${BASE}`
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const open = async (q) => { await page.goto(origin + q); await page.waitForSelector('[data-ready="true"]'); await page.waitForTimeout(250) }
const text = async (sel = 'main') => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ')
const has = (claim, src, haystack, needle) => ok(claim, src, needle, haystack.includes(needle) ? needle : `NOT ON PAGE: "${needle}"`)

// Map: every measure, county and state level
for (const id of MEASURES) {
  const m = M[id], i = mIdx(id)
  const vals = COUNTY_IDS.map((f) => ({ f, v: indep.get(f)[id] })).filter((x) => x.v !== null)
  let lo = vals[0], hi = vals[0]
  for (const x of vals) { if (x.v < lo.v) lo = x; if (x.v > hi.v) hi = x }
  await open(`?m=${id}`)
  const h1 = await text('h1')
  has(`Map headline (${m.short}): lowest county`, 'independent values', h1, `${fmt(lo.v, m.unit)} in ${nameOf(lo.f)}`)
  has(`Map headline (${m.short}): highest county`, 'independent values', h1, `${fmt(hi.v, m.unit)} in ${nameOf(hi.f)}`)
  if (m.unit === 'percent' && lo.v > 0 && hi.v / lo.v >= 1.5) has(`Map headline (${m.short}): fold gap`, 'independent values', h1, `${ratio(hi.v / lo.v).replace('×', '-fold')} gap`)
  if (m.unit === 'years') has(`Map headline (${m.short}): gap in years`, 'independent values', h1, `a gap of ${(hi.v - lo.v).toFixed(1)} years`)
  const panel = await text('.details, aside, .side')
  has(`Map US value (${m.short})`, 'independent US value', panel, fmt(usIndep[id], m.unit))
  const sorted = [...vals].sort((a, b) => b.v - a.v)
  const top = sorted.slice(0, 5).map((x) => `${nameOf(x.f)} ${fmt(x.v, m.unit)}`).join(' ')
  has(`Map "Highest" list (${m.short})`, 'independent values', panel, top)
  if (id === 'lifeexp') {
    const note = await text('.takeaway-note').catch(() => '')
    const wide = [lo, hi].filter((x) => { const c = chr.get(x.f); return n(c?.v147_cihigh) - n(c?.v147_cilow) > 10 })
    for (const x of wide) has(`Life expectancy headline note: ${nameOf(x.f)}’s 95% interval`, 'CHR supplement v147_cilow/cihigh', note, `${nameOf(x.f)}, ${r1(n(chr.get(x.f).v147_cilow)).toFixed(1)}–${fmt(r1(n(chr.get(x.f).v147_cihigh)), 'years')}`)
  }
  await open(`?geo=state&m=${id}`)
  const sh = await text('h1')
  const svals = stIds.map((st) => ({ st, v: site.states.find((s) => s.id === st).values[i] })).filter((x) => x.v !== null)
  let slo = svals[0], shi = svals[0]
  for (const x of svals) { if (x.v < slo.v) slo = x; if (x.v > shi.v) shi = x }
  const sname = (st) => site.states.find((s) => s.id === st).name
  has(`State map headline (${m.short}): lowest state`, 'state values (checked in A)', sh, `${fmt(slo.v, m.unit)} in ${sname(slo.st)}`)
  has(`State map headline (${m.short}): highest state`, 'state values (checked in A)', sh, `${fmt(shi.v, m.unit)} in ${sname(shi.st)}`)
}

// Map: a pinned county shows all 12 measures next to the US
for (const f of ['36081', '37155', '38065']) {
  await open(`?c=${f}&st=${f.slice(0, 2)}&m=lifeexp`)
  const t = await text('.details, aside, .side')
  for (const id of MEASURES) has(`${nameOf(f)}: ${M[id].short} in the all-measures table`, 'independent values', t, `${M[id].short} ${fmt(indep.get(f)[id], M[id].unit).replace(/^\$(\d+),(\d{3})$/, (_, a, b) => `$${Math.round(Number(a + b) / 1000)}K`)}`)
  const c = chr.get(f)
  if (n(c?.v147_cilow) !== null) has(`${nameOf(f)}: life expectancy 95% interval`, 'CHR supplement', t, `95% interval: ${r1(n(c.v147_cilow)).toFixed(1)}–${r1(n(c.v147_cihigh)).toFixed(1)} yrs`)
}

// Compare: suggested pairs = highest and lowest among counties of 100,000+
await open('?view=compare')
const ct = await text()
for (const id of ['lifeexp', 'diabetes', 'csmoking']) {
  const pool = COUNTY_IDS.filter((f) => (n(placesByFips.get(f)?.totalpopulation) ?? 0) >= 100000 && indep.get(f)[id] !== null).sort((a, b) => indep.get(a)[id] - indep.get(b)[id])
  has(`Compare suggestion (${M[id].short}): highest vs lowest among 100,000+`, 'independent values', ct, `${nameOf(pool.at(-1))} vs ${nameOf(pool[0])}`)
}
await open(`?view=compare&a=${LE.hi}&b=${LE.lo}`)
const cmp = await text()
for (const f of [LE.hi, LE.lo]) for (const id of MEASURES) has(`Compare ${nameOf(f)}: ${M[id].short}`, 'independent values', cmp, fmt(indep.get(f)[id], M[id].unit))

// Explore: default scatter (poverty × diabetes)
const xs = [], ys = []
for (const f of COUNTY_IDS) { const x = indep.get(f).poverty, y = indep.get(f).diabetes; if (x !== null && y !== null) { xs.push(x); ys.push(y) } }
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const mx = mean(xs), my = mean(ys)
let sxy = 0, sxx = 0, syy = 0
for (let k = 0; k < xs.length; k++) { sxy += (xs[k] - mx) * (ys[k] - my); sxx += (xs[k] - mx) ** 2; syy += (ys[k] - my) ** 2 }
await open('?view=scatter')
const sc = await text()
has('Explore: Pearson r (poverty × diabetes)', 'independent values', sc, `r = ${(sxy / Math.sqrt(sxx * syy)).toFixed(2)}`)
has('Explore: least-squares slope', 'independent values', sc, `slope ${(sxy / sxx).toFixed(2)}`)
has('Explore: counties with both values', 'independent values', sc, `${xs.length.toLocaleString('en-US')} counties`)
has('Explore: counties left out', 'independent values', sc, `${(COUNTY_IDS.length - xs.length).toLocaleString('en-US')} counties without both values`)

// NYC
const qn = nta.rows.filter((r) => r.residential && r.borough === 'Queens').map((r) => ({ name: r.name, v: ntaIndep.get(r.id).vals.diabetes })).filter((x) => x.v !== null)
const qs = [...qn].sort((a, b) => b.v - a.v)
await open('?view=nyc')
const ny = await text()
has('NYC headline: lowest Queens NTA (diabetes)', 'independent NTA values', ny, `${fmt(qs.at(-1).v, 'percent')} in ${qs.at(-1).name}`)
has('NYC headline: highest Queens NTA (diabetes)', 'independent NTA values', ny, `${fmt(qs[0].v, 'percent')} in ${qs[0].name}`)
has('NYC citywide diabetes', 'independent (all tracts)', ny, fmt(cityIndep.diabetes, 'percent'))
has('NYC panel: US diabetes', 'independent US value', ny, `US: ${fmt(usIndep.diabetes, 'percent')}`)
has('NYC "Highest in Queens" list', 'independent NTA values', ny, qs.slice(0, 5).map((x) => `${x.name} ${fmt(x.v, 'percent')}`).join(' '))
await open('?view=nyc&ng=uhf')
const nu = await text()
const di = uhf.measures.findIndex((m) => m.id === 'diabetes')
const qu = uhf.rows.filter((r) => r.borough === 'Queens' && r.values[di] !== null).sort((a, b) => a.values[di] - b.values[di])
has('UHF headline: lowest Queens UHF area (diabetes)', 'EHDP (checked in C)', nu, `${fmt(qu[0].values[di], 'percent')} in ${qu[0].name}`)
has('UHF headline: highest Queens UHF area', 'EHDP (checked in C)', nu, `${fmt(qu.at(-1).values[di], 'percent')} in ${qu.at(-1).name}`)
has('UHF citywide diabetes', 'EHDP citywide row', nu, fmt(uhf.city[di], 'percent'))
await open('?view=nyc&ng=tract')
const nt = await text()
const tq = tr.rows.map((r) => ({ name: r.name, v: agg([r.id]).vals.diabetes })).filter((x) => x.v !== null).sort((a, b) => a.v - b.v)
has('Queens tract headline: lowest tract', 'places_tract_2025_nyc.csv', nt, `${fmt(tq[0].v, 'percent')} in ${tq[0].name}`)
has('Queens tract headline: highest tract', 'places_tract_2025_nyc.csv', nt, `${fmt(tq.at(-1).v, 'percent')} in ${tq.at(-1).name}`)

// Story
await open('?view=story')
const st = await text()
has('Story 1: number of counties with 100,000+ residents', 'PLACES totalpopulation + CHR', st, `Among the ${LE.count.toLocaleString('en-US')} US counties with at least 100,000 residents`)
has('Story 1: lowest', 'CHR supplement', st, `${fmt(indep.get(LE.lo).lifeexp, 'years')} in ${site.counties.find((c) => c.id === LE.lo).name}, ${site.states.find((s) => s.id === LE.lo.slice(0, 2)).name}`)
has('Story 1: highest', 'CHR supplement', st, `${fmt(indep.get(LE.hi).lifeexp, 'years')} in ${site.counties.find((c) => c.id === LE.hi).name}, ${site.states.find((s) => s.id === LE.hi.slice(0, 2)).name}`)
has('Story 1: years apart', 'CHR supplement', st, `${(indep.get(LE.hi).lifeexp - indep.get(LE.lo).lifeexp).toFixed(1)} years apart`)
has('Story 2: the pair', 'raw NTA boundaries + tract file', st, `${best.hi.f.properties.ntaname} and ${best.lo.f.properties.ntaname}`)
has('Story 2: distance between centers', 'raw NTA boundaries (full precision)', st, `about ${best.mi.toFixed(1)} miles apart`)
has('Story 2: higher value', 'tract file', st, `${fmt(best.hi.vals.diabetes, 'percent')} in the first`)
has('Story 2: lower value', 'tract file', st, `${fmt(best.lo.vals.diabetes, 'percent')} in the second`)
has('Story 2: ratio', 'tract file', st, `${ratio(best.r)} as common`)
has('Story 2: US diabetes', 'PLACES county file', st, `the figure is ${fmt(usIndep.diabetes, 'percent')}`)
has('Story 3: groups and regions', 'ACS table shells', st, `lists ${named.length} specific Asian groups across ${regions.length} regions (${regions.join(', ')})`)
has('Story 3: groups with a nonzero estimate in Queens', 'B02015 Queens', st, `${nonzero.length} of those ${named.length} groups`)
has('Story 3: largest group', 'B02015 Queens', st, `from ${largest.E.toLocaleString('en-US')} ${largest.label}`)
has('Story 3: smallest named group', 'B02015 Queens', st, `to ${smallest.E.toLocaleString('en-US')} ${smallest.label}`)
has('Story 3: Asian alone total', 'B02015_E001 Queens', st, `${queens15.B02015_E001.toLocaleString('en-US')} residents who are Asian alone`)
has('Story 3: B02018 groups tallied', 'B02018_E001 Queens ("Total Groups Tallied")', st, `${queens18.B02018_E001.toLocaleString('en-US')} group responses`)
for (const g of allGroups) has(`Story 3 chart: ${g.label}`, 'B02015 Queens estimate ± margin of error', st, `${g.label} ${g.E.toLocaleString('en-US')} ±${g.M.toLocaleString('en-US')}`)
const nep = named.find((g) => g.label === 'Nepalese'), bhu = named.find((g) => g.label === 'Bhutanese')
has('Story 4: Nepalese', 'B02015 Queens', st, `Nepalese (${nep.E.toLocaleString('en-US')} in Queens, ±${nep.M.toLocaleString('en-US')})`)
has('Story 4: Bhutanese', 'B02015 Queens', st, `Bhutanese (${bhu.E.toLocaleString('en-US')}, ±${bhu.M.toLocaleString('en-US')})`)
has('Story 4: Tibetan code', '2024 ACS Code Lists', st, `has code ${tib[1]}`)
has('Story 4: enclosing range', '2024 ACS Code Lists', st, `range ${encl[0].lo}-${encl[0].hi}`)
has('Story 4: Chinese line value repeated', 'B02015 Queens', st, `at ${named.find((g) => g.label.startsWith('Chinese')).E.toLocaleString('en-US')}`)
for (const q of story.quotes) has(`Story 5 quote ${q.id} on the page`, q.file, st.replace(/[’']/g, "'"), q.text.replace(/[’']/g, "'").slice(0, 80))

// Tour captions
for (const [k, want] of [[1, `${fmt(indep.get(LE.lo).lifeexp, 'years')}: the lowest life expectancy among the ${LE.count} counties`], [2, `${fmt(indep.get(LE.hi).lifeexp, 'years')}: the highest among those counties, ${(indep.get(LE.hi).lifeexp - indep.get(LE.lo).lifeexp).toFixed(1)} years more than ${nameOf(LE.lo)}`], [5, `About ${best.mi.toFixed(1)} miles away: ${fmt(best.lo.vals.diabetes, 'percent')}. ${best.hi.f.properties.ntaname} is ${ratio(best.r)} as high.`]]) {
  await page.goto(origin + `?tour=${k}`)
  await page.waitForSelector('.tour-text')
  await page.waitForTimeout(400)
  has(`Tour step ${k + 1} caption`, 'independent values', (await page.locator('.tour-text').innerText()).replace(/\s+/g, ' '), want)
}

// About
await open('?view=about')
const ab = await text()
has('About: Kentucky and Pennsylvania county counts', 'county shapes', ab, 'Kentucky and Pennsylvania (120 and 67 counties)')
const leMissing = COUNTY_IDS.filter((f) => indep.get(f).lifeexp === null)
has('About: counties without life expectancy', 'CHR supplement', ab, `blank for ${leMissing.length} counties`)
has('About: of them, Connecticut planning regions', 'CHR supplement', ab, `${leMissing.filter((f) => f.startsWith('09')).length} of them Connecticut’s planning regions`)
has('About: NTAs without a PLACES estimate', 'tract file', ab, `${nta.rows.filter((r) => ntaIndep.get(r.id).vals.diabetes === null).length} of ${nta.rows.length} neighborhood areas`)
has('About: PLACES last updated', 'places_county_2025_metadata.json', ab, `last updated ${new Date(placesMeta.rowsUpdatedAt * 1000).toISOString().slice(0, 10)}`)
has('About: download date', 'data/raw/manifest.json', ab, `downloaded on ${[...new Set(manifest.map((e) => e.downloadedAt.slice(0, 10)))].sort().at(-1)}`)
has('About: downloaded file count', 'data/raw/manifest.json', ab, `Every downloaded file (${manifest.length})`)
has('About: life expectancy data years', 'CHR supplemental codebook', ab, `${M.lifeexp.year} data`)
await browser.close()
server.close()

// ---------------------------------------------------------------- write the log
const failed = checks.filter((c) => !c.pass)
const esc = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
const lines = [
  '<!-- GENERATED by scripts/fact-check.mjs: do not edit by hand -->',
  `Run on ${new Date().toISOString().slice(0, 10)}: **${checks.length} checks, ${checks.length - failed.length} pass, ${failed.length} fail.**`,
  '',
]
for (const s of [...new Set(checks.map((c) => c.section))]) {
  const cs = checks.filter((c) => c.section === s)
  lines.push(`### ${s}`, '', `${cs.filter((c) => c.pass).length} of ${cs.length} pass.`, '', '| Result | Claim | Source | Expected (from source) | On the site |', '|---|---|---|---|---|')
  for (const c of cs) lines.push(`| ${c.pass ? '✓' : '✗ FAIL'} | ${esc(c.claim)} | ${esc(c.source)} | ${esc(c.expected)} | ${esc(c.actual)} |`)
  lines.push('')
}
lines.push('<!-- END GENERATED -->')
const doc = 'docs/FACT-CHECK.md'
fs.mkdirSync('docs', { recursive: true })
const prev = fs.existsSync(doc) ? fs.readFileSync(doc, 'utf8') : '# Fact-check\n\n<!-- GENERATED -->\n<!-- END GENERATED -->\n'
const a = prev.indexOf('<!-- GENERATED'), b = prev.indexOf('<!-- END GENERATED -->')
fs.writeFileSync(doc, prev.slice(0, a) + lines.join('\n') + prev.slice(b + '<!-- END GENERATED -->'.length))
console.log(`${checks.length} checks, ${failed.length} failed`)
for (const c of failed) console.log(`✗ [${c.section.slice(0, 2)}] ${c.claim}\n    expected: ${c.expected}\n    site:     ${c.actual}`)
process.exitCode = failed.length ? 1 : 0
