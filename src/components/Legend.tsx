import { activeTheme } from '../styles/active'
import type { Measure } from '../lib/data'
import type { ColorScale } from '../lib/scales'
import { fmt, fmtTick } from '../lib/format'
import { MissingSwatch } from './HatchDefs'
import { hrefFor, navigate } from '../lib/url'

function diffLabel(v: number, m: Measure): string {
  if (m.unit === 'percent') return `${v.toFixed(1)} pts`
  if (m.unit === 'years') return `${v.toFixed(1)} yrs`
  return fmtTick(v, m.unit)
}

interface Props {
  measure: Measure
  scale: ColorScale
  missingNote: string
  reference?: { label: string; value: number | null }
}

export function Legend({ measure, scale, missingNote, reference }: Props) {
  return (
    <div className="legend" role="group" aria-label={`Legend for ${measure.label}`}>
      <div className="legend-scale">
      {scale.kind === 'value' ? (
        <>
          <div className="legend-title">
            {measure.short}
            <span className="legend-sub"> · each color holds about the same number of places (quantiles)</span>
          </div>
          <div className="legend-bins" role="list">
            {scale.bins.map((b, i) => (
              <div key={i} className="legend-bin" role="listitem" aria-label={`${fmt(b.from, measure.unit)} to ${fmt(b.to, measure.unit)}`}>
                <span className="legend-swatch" style={{ background: b.color }} />
                <span className="legend-tick">{fmtTick(b.from, measure.unit)}</span>
                {i === scale.bins.length - 1 && <span className="legend-tick end">{fmtTick(b.to, measure.unit)}</span>}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="legend-title">
            {measure.short} compared with {reference?.label ?? 'the US'}
            {reference?.value !== null && reference?.value !== undefined && (
              <span className="legend-sub"> ({fmt(reference.value, measure.unit)})</span>
            )}
          </div>
          <div
            className="legend-gradient"
            style={{
              background: `linear-gradient(to right, ${[0, 0.25, 0.5, 0.75, 1].map((t) => activeTheme.diverging(t)).join(', ')})`,
            }}
          />
          <div className="legend-diverging-labels">
            <span>← Worse{scale.domain ? ` by ${diffLabel(scale.domain[2], measure)}+` : ''}</span>
            <span>Same</span>
            <span>Better{scale.domain ? ` by ${diffLabel(scale.domain[2], measure)}+` : ''} →</span>
          </div>
        </>
      )}
      </div>
      <div className="legend-missing">
        <MissingSwatch />{' '}
        <span>
          {missingNote}.{' '}
          <a href={hrefFor({ view: 'about' }) + '#missing'} onClick={(e) => navigate(e, { view: 'about' }, '#missing')}>
            Why?
          </a>
        </span>
      </div>
    </div>
  )
}
