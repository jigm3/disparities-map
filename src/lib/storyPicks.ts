/**
 * The story's key comparisons, chosen from the data. Shared by the story page
 * and the animated tour so both always point at the same places.
 */
import { geoCentroid, geoDistance } from 'd3'
import { feature } from 'topojson-client'
import type { FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection } from 'topojson-specification'
import type { County, CountyData, NtaData, NtaRow, Topo } from './data'

export const EARTH_MILES = 3958.8

/** Highest and lowest life expectancy among counties with 100,000+ residents. */
export function pickLifeExpPair(counties: CountyData): { hi: County; lo: County; mi: number; total: number } {
  const mi = counties.measures.findIndex((m) => m.id === 'lifeexp')
  const big = counties.counties.filter((c) => (c.pop ?? 0) >= 100000 && c.values[mi] !== null)
  const hi = big.reduce((a, c) => (c.values[mi]! > a.values[mi]! ? c : a))
  const lo = big.reduce((a, c) => (c.values[mi]! < a.values[mi]! ? c : a))
  return { hi, lo, mi, total: big.length }
}

/** The residential NTA pair (5,000+ adults) within 3 miles with the largest diabetes ratio. */
export function pickNycPair(nta: NtaData, nycTopo: Topo): { a: NtaRow; b: NtaRow; ratio: number; miles: number; mi: number } | null {
  const mi = nta.measures.findIndex((m) => m.id === 'diabetes')
  const fc = feature(nycTopo, nycTopo.objects.nta as GeometryCollection) as unknown as FeatureCollection<Geometry>
  const cent = new Map(fc.features.map((f) => [String(f.id), geoCentroid(f)]))
  const rows = nta.rows.filter((r) => r.residential && r.adults >= 5000 && r.values[mi] !== null)
  let best: { a: NtaRow; b: NtaRow; ratio: number; miles: number; mi: number } | null = null
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const miles = geoDistance(cent.get(rows[i].id)!, cent.get(rows[j].id)!) * EARTH_MILES
      if (miles > 3) continue
      const [hi, lo] = rows[i].values[mi]! >= rows[j].values[mi]! ? [rows[i], rows[j]] : [rows[j], rows[i]]
      const ratio = hi.values[mi]! / lo.values[mi]!
      if (!best || ratio > best.ratio) best = { a: hi, b: lo, ratio, miles, mi }
    }
  }
  return best
}
