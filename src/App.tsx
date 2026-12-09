import { lazy, Suspense, useEffect } from 'react'
import { useQuery, hrefFor } from './lib/url'
import { GlobalDefs } from './components/HatchDefs'
import { Skeleton } from './components/ui'
import { MapPage } from './pages/MapPage'

const ComparePage = lazy(() => import('./pages/ComparePage'))
const ScatterPage = lazy(() => import('./pages/ScatterPage'))
const NycPage = lazy(() => import('./pages/NycPage'))
const StoryPage = lazy(() => import('./pages/StoryPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))

export const VIEWS = [
  { id: 'map', label: 'Map', title: 'US county map' },
  { id: 'compare', label: 'Compare', title: 'Compare two counties' },
  { id: 'scatter', label: 'Explore', title: 'Scatter explorer' },
  { id: 'nyc', label: 'NYC', title: 'NYC neighborhoods' },
  { id: 'story', label: 'Story', title: 'Hidden in the Average' },
  { id: 'about', label: 'About', title: 'About the data' },
] as const
type ViewId = (typeof VIEWS)[number]['id']

const SITE = 'Hidden in the Average'

export default function App() {
  const [q] = useQuery()
  const raw = q.get('view')
  const view: ViewId = VIEWS.some((v) => v.id === raw) ? (raw as ViewId) : 'map'
  const current = VIEWS.find((v) => v.id === view)!

  useEffect(() => {
    document.title = view === 'map' ? `${SITE} · US health disparities map` : `${current.title} · ${SITE}`
  }, [view, current])

  // Move focus to the main region on view change, for keyboard and screen-reader users.
  useEffect(() => {
    const main = document.getElementById('main')
    if (main && document.activeElement && document.activeElement.closest('nav')) main.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [view])

  return (
    <>
      <GlobalDefs />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href={hrefFor({ view: null })} onClick={(e) => navigate(e, { view: null })}>
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">{SITE}</span>
          </a>
          <nav aria-label="Main">
            <ul>
              {VIEWS.map((v) => (
                <li key={v.id}>
                  <a
                    href={hrefFor({ view: v.id === 'map' ? null : v.id })}
                    aria-current={v.id === view ? 'page' : undefined}
                    onClick={(e) => navigate(e, { view: v.id === 'map' ? null : v.id })}
                  >
                    {v.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<div className="page"><Skeleton height={480} /></div>}>
          {view === 'map' && <MapPage />}
          {view === 'compare' && <ComparePage />}
          {view === 'scatter' && <ScatterPage />}
          {view === 'nyc' && <NycPage />}
          {view === 'story' && <StoryPage />}
          {view === 'about' && <AboutPage />}
        </Suspense>
      </main>
      <footer className="site-footer">
        <p>
          Data: CDC PLACES (2025 release), US Census Bureau ACS 2020–2024, NYC Department of Health and Mental Hygiene,
          NYC Department of City Planning, County Health Rankings &amp; Roadmaps (2025).{' '}
          <a href={hrefFor({ view: 'about' })} onClick={(e) => navigate(e, { view: 'about' })}>
            Sources and methods
          </a>
          .
        </p>
      </footer>
    </>
  )
}

/** Client-side navigation that keeps shared state (measure, county) in the query string. */
function navigate(e: React.MouseEvent<HTMLAnchorElement>, patch: Record<string, string | null>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  window.history.pushState(null, '', hrefFor(patch))
  window.dispatchEvent(new PopStateEvent('popstate'))
}
