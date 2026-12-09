import { useCallback, useSyncExternalStore } from 'react'

/**
 * App state lives in the query string so every view is shareable:
 *   ?view=map&m=diabetes&c=36081&st=36
 * Changing it pushes a history entry (so Back works) unless `replace` is set.
 */
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
window.addEventListener('popstate', notify)

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
const getSearch = () => window.location.search

export function useQuery(): [URLSearchParams, (patch: Record<string, string | null>, opts?: { replace?: boolean }) => void] {
  const search = useSyncExternalStore(subscribe, getSearch)
  const params = new URLSearchParams(search)
  const set = useCallback((patch: Record<string, string | null>, opts: { replace?: boolean } = {}) => {
    const next = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    const qs = next.toString()
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
    if (opts.replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
    notify()
  }, [])
  return [params, set]
}

/** Build an href for a link that keeps the current shared state (measure, county). */
export function hrefFor(patch: Record<string, string | null>): string {
  const next = new URLSearchParams(window.location.search)
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === '') next.delete(k)
    else next.set(k, v)
  }
  const qs = next.toString()
  return `${window.location.pathname}${qs ? `?${qs}` : ''}`
}
