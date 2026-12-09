/**
 * The style chosen for this page load (?style=<id>), applied before the app first renders.
 * Changing style is a full page load: every in-app link keeps the query string, so the style
 * follows the reader around the app.
 */
import { DEFAULT_THEME, themeById, type Theme } from './themes'

const fromUrl = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('style')

export const activeTheme: Theme = themeById(fromUrl)

/** A color token of the active style, e.g. tok('--compare-a'). */
export const tok = (name: `--${string}`): string => activeTheme.tokens[name] ?? DEFAULT_THEME.tokens[name]

/** Duration multiplier for JavaScript (d3) transitions; CSS uses calc(… * var(--motion)). */
export const motion = (ms: number): number => ms * Number(activeTheme.tokens['--motion'] ?? 1)

/**
 * Set the style's tokens on <html>, mark it with data-style, load its stylesheet and fonts, and
 * reveal the page (index.html hides the static shell while a non-default style is loading).
 */
export async function applyActiveTheme(): Promise<void> {
  const root = document.documentElement
  try {
    if (activeTheme.id !== DEFAULT_THEME.id) {
      root.dataset.style = activeTheme.id
      for (const [k, v] of Object.entries(activeTheme.tokens)) root.style.setProperty(k, v)
      root.style.colorScheme = activeTheme.dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', activeTheme.tokens['--bg'])
      await activeTheme.load?.()
      await document.fonts?.ready
    }
  } finally {
    root.removeAttribute('data-style-pending')
  }
}
