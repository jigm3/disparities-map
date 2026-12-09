import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { County, Measure } from '../lib/data'

// ---------------------------------------------------------------------------
// Measure picker: a native <select>, grouped by source (keyboard + screen-reader friendly)
// ---------------------------------------------------------------------------
export function MeasurePicker({
  measures,
  value,
  onChange,
  label = 'Measure',
  id,
}: {
  measures: Measure[]
  value: string
  onChange: (id: string) => void
  label?: string
  id?: string
}) {
  const autoId = useId()
  const groups = useMemo(() => {
    const g = new Map<string, Measure[]>()
    for (const m of measures) {
      const key = m.source.split(' (')[0].split(',')[0]
      if (!g.has(key)) g.set(key, [])
      g.get(key)!.push(m)
    }
    return [...g]
  }, [measures])
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select id={id ?? autoId} value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map(([src, ms]) => (
          <optgroup key={src} label={src}>
            {ms.map((m) => (
              <option key={m.id} value={m.id}>
                {m.short}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

// ---------------------------------------------------------------------------
// County search: ARIA combobox with autocomplete
// ---------------------------------------------------------------------------
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function CountySearch({
  counties,
  value,
  onChange,
  label = 'Find a county',
  placeholder = 'County or state…',
}: {
  counties: County[]
  value: string | null
  onChange: (id: string | null) => void
  label?: string
  placeholder?: string
}) {
  const id = useId()
  const current = counties.find((c) => c.id === value) ?? null
  const [text, setText] = useState(current ? `${current.name}, ${current.state}` : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    setText(current ? `${current.name}, ${current.state}` : '')
  }, [current])

  const index = useMemo(
    () => counties.map((c) => ({ c, key: norm(`${c.name} ${c.state} ${c.stateName}`) })),
    [counties],
  )
  const results = useMemo(() => {
    const q = norm(text.trim())
    if (!q || (current && text === `${current.name}, ${current.state}`)) return []
    const words = q.split(/[\s,]+/).filter(Boolean)
    return index
      .filter(({ key }) => words.every((w) => key.includes(w)))
      .sort((a, b) => {
        const as = norm(a.c.name).startsWith(words[0]) ? 0 : 1
        const bs = norm(b.c.name).startsWith(words[0]) ? 0 : 1
        return as - bs || (b.c.pop ?? 0) - (a.c.pop ?? 0)
      })
      .slice(0, 8)
      .map((x) => x.c)
  }, [text, index, current])

  const choose = (c: County) => {
    onChange(c.id)
    setText(`${c.name}, ${c.state}`)
    setOpen(false)
  }

  return (
    <div className="combo">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="combo-row">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-opt-${results[active].id}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={(e) => {
            e.target.select()
            setOpen(true)
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, results.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              choose(results[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {value && (
          <button
            type="button"
            className="combo-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => {
              onChange(null)
              setText('')
            }}
          >
            ×
          </button>
        )}
      </div>
      {open && results.length > 0 && (
        <ul id={`${id}-list`} role="listbox" ref={listRef} className="combo-list">
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`${id}-opt-${c.id}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(c)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{c.name}</span>
              <span className="muted">{c.stateName}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tooltip positioned inside a relatively positioned container
// ---------------------------------------------------------------------------
export function Tooltip({ x, y, containerWidth, children }: { x: number; y: number; containerWidth: number; children: ReactNode }) {
  const flip = x > containerWidth * 0.62
  return (
    <div
      className="tooltip"
      role="status"
      style={{
        left: flip ? undefined : x + 14,
        right: flip ? containerWidth - x + 14 : undefined,
        top: y + 14,
      }}
    >
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Small print: source and year under every chart
// ---------------------------------------------------------------------------
export function SourceNote({ children }: { children: ReactNode }) {
  return <p className="source-note">{children}</p>
}

/** "Download PNG" button: runs an async export and shows progress. */
export function ExportButton({ onExport, label = 'Download PNG' }: { onExport: () => Promise<void>; label?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="export-button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await onExport()
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? 'Preparing…' : `↓ ${label}`}
    </button>
  )
}

export function Skeleton({ height = 420, label = 'Loading data…' }: { height?: number; label?: string }) {
  return (
    <div className="skeleton" style={{ height }} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="skeleton-shimmer" />
    </div>
  )
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="error-state" role="alert">
      <strong>Sorry — the data didn’t load.</strong>
      <p>{error instanceof Error ? error.message : String(error)}</p>
      <button type="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty-state">{children}</div>
}

/** Track an element's width (for tooltips and responsive charts). */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Load a promise once, with loading / error state. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []): { data: T | null; error: unknown; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    fn().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error) => alive && setState({ data: null, error, loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}
