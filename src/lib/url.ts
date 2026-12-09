import { useSyncExternalStore, type MouseEvent } from 'react'

/**
 * App state lives in the query string so every view is shareable:
 *   ?view=map&m=diabetes&c=36081&st=36
 * Changing it pushes a history entry (so Back works) unless `replace` is set.
 */
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
window.addEventListener('popstate', notify)

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
const getSearch = () => window.location.search

/** Apply a patch to a query string: null or '' removes a key. Returns "?a=1&b=2" or "". */
export function patchSearch(search: string, patch: Record<string, string | null>): string {
  const next = new URLSearchParams(search)
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === '') next.delete(k)
    else next.set(k, v)
  }
  const qs = next.toString()
  return qs ? `?${qs}` : ''
}

/** Change the URL's query (keeping path and hash) and tell every useQuery() reader. */
export function setQuery(patch: Record<string, string | null>, opts: { replace?: boolean } = {}) {
  const url = `${window.location.pathname}${patchSearch(window.location.search, patch)}${window.location.hash}`
  if (opts.replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  notify()
}

export function useQuery(): [URLSearchParams, typeof setQuery] {
  const search = useSyncExternalStore(subscribe, getSearch)
  return [new URLSearchParams(search), setQuery]
}

/** Client-side navigation for in-app links (lets modified clicks open a new tab as usual). */
export function navigate(e: MouseEvent<HTMLAnchorElement>, patch: Record<string, string | null>, hash = '') {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  window.history.pushState(null, '', hrefFor(patch) + hash)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** Start the guided tour (components/Tour.tsx reads ?tour=<step>). */
export function startTour() {
  const style = new URLSearchParams(window.location.search).get('style')
  window.history.pushState(null, '', `${window.location.pathname}?tour=0${style ? `&style=${encodeURIComponent(style)}` : ''}`)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** Build an href for a link that keeps the current shared state (measure, county). */
export function hrefFor(patch: Record<string, string | null>): string {
  return `${window.location.pathname}${patchSearch(window.location.search, patch)}`
}
