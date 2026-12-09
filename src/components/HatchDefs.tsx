import { tok } from '../styles/active'

/**
 * Diagonal hatch (the style's missing-data colors) used for "no data" everywhere (maps and legends).
 * Defined once in a 0×0 SVG at the app root so every chart can use url(#hatch-missing).
 */
export function GlobalDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="hatch-missing" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
          <rect width="5" height="5" fill={tok('--missing-bg')} />
          <line x1="0" y1="0" x2="0" y2="5" stroke={tok('--missing-line')} strokeWidth="1.6" />
        </pattern>
      </defs>
    </svg>
  )
}

export function MissingSwatch({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true" className="swatch">
      <rect width={size} height={size} fill="url(#hatch-missing)" stroke={tok('--missing-line')} strokeWidth="0.5" />
    </svg>
  )
}
