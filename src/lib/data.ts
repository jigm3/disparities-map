import type { Topology, Objects } from 'topojson-specification'

export type Unit = 'percent' | 'dollars' | 'years' | 'rate'

export interface Measure {
  id: string
  label: string
  short: string
  unit: Unit
  higherIsBetter: boolean
  source: string
  year: string
  definition: string
  usMethod?: string
  stateMethod?: string
  aggregation?: string
}

export interface County {
  id: string
  name: string
  state: string
  stateName: string
  pop: number | null
  values: (number | null)[]
  /** County Health Rankings' 95% interval for life expectancy, where published */
  leCi?: [number, number] | null
}

export interface StateRow {
  id: string
  name: string
  abbr: string
  values: (number | null)[]
}

export interface CountyData {
  generated: string
  measures: Measure[]
  us: (number | null)[]
  counties: County[]
  states: StateRow[]
}

export interface NtaRow {
  id: string
  name: string
  borough: string
  residential: boolean
  adults: number
  values: (number | null)[]
}
export interface NtaData {
  measures: Measure[]
  city: (number | null)[]
  us: (number | null)[]
  rows: NtaRow[]
}

export interface TractData {
  measures: Measure[]
  city: (number | null)[]
  queens: (number | null)[]
  rows: NtaRow[]
}

export interface UhfRow {
  id: string
  name: string
  borough: string
  values: (number | null)[]
  ci: (string | null)[]
  notes: (string | null)[]
}
export interface UhfData {
  measures: (Measure & { indicator: number; measure: number })[]
  city: (number | null)[]
  rows: UhfRow[]
}

export interface AsianTableLine {
  id: string
  line: number
  indent: number
  label: string
}
export interface AsianGroups {
  source: string
  tables: Record<'B02015' | 'B02018', { id: string; title: string; universe: string; lines: AsianTableLine[] }>
  geographies: {
    geo: string
    name: string
    B02015: { E: (number | null)[]; M: (number | null)[] }
    B02018: { E: (number | null)[]; M: (number | null)[] }
  }[]
  queensTractCount: number
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type Topo = Topology<Objects<{}>>

const cache = new Map<string, Promise<unknown>>()

/** Files index.html started downloading before this code loaded (see its inline script). */
const early = (globalThis as { __dataPrefetch?: Record<string, Promise<Response>> }).__dataPrefetch ?? {}

/** Fetch a file from public/data once; later calls share the same promise. */
export function load<T>(file: string): Promise<T> {
  if (!cache.has(file)) {
    const url = `${import.meta.env.BASE_URL}data/${file}`
    const get = () => fetch(url)
    const started = early[file]
    delete early[file]
    cache.set(
      file,
      (started ? started.catch(get) : get()).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${file} (HTTP ${r.status})`)
        return r.json()
      }),
    )
  }
  return cache.get(file) as Promise<T>
}

export const loadCounties = () => load<CountyData>('counties.json')
export const loadUsTopo = () => load<Topo>('us-counties.topo.json')
export const loadNycTopo = () => load<Topo>('nyc.topo.json')
export const loadNta = () => load<NtaData>('nyc-nta.json')
export const loadUhf = () => load<UhfData>('nyc-uhf.json')
export const loadTracts = () => load<TractData>('nyc-tract.json')
export const loadTractTopo = () => load<Topo>('queens-tracts.topo.json')
export const loadAsian = () => load<AsianGroups>('asian-groups.json')
