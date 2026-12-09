/**
 * The /styles/ gallery: every visual style side by side, each as a live, scaled-down copy of the
 * app (an iframe with ?style=<id>). Everything shown about a style comes from src/styles/themes.ts,
 * the same definitions the app uses. ?screen= and ?device= keep the gallery's own choices.
 */
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/source-serif-4/600.css'
import './gallery.css'
import { THEMES, DEFAULT_THEME, type Theme } from '../styles/themes'

declare global {
  interface Window {
    __styleNames?: string[]
  }
}

export const SCREENS = [
  { id: 'map', label: 'Map', query: 'm=diabetes&c=28049' },
  { id: 'story', label: 'Story', query: 'view=story' },
  { id: 'compare', label: 'Compare', query: 'view=compare&a=28049&b=08097' },
  { id: 'nyc', label: 'NYC', query: 'view=nyc&nc=QN0101' },
  { id: 'scatter', label: 'Explore', query: 'view=scatter&x=poverty&y=diabetes&c=36081' },
  { id: 'about', label: 'About', query: 'view=about' },
] as const

export const DEVICES = [
  { id: 'desktop', label: 'Desktop', width: 1440, height: 900 },
  { id: 'phone', label: 'Phone', width: 390, height: 844 },
] as const

type ScreenId = (typeof SCREENS)[number]['id']
type DeviceId = (typeof DEVICES)[number]['id']

const params = new URLSearchParams(location.search)
const state = {
  screen: (SCREENS.find((s) => s.id === params.get('screen'))?.id ?? 'map') as ScreenId,
  device: (DEVICES.find((d) => d.id === params.get('device'))?.id ?? 'desktop') as DeviceId,
}

/** The app lives one level up from /styles/. */
export const appHref = (style: string, query: string) => `../?${style === DEFAULT_THEME.id ? '' : `style=${style}&`}${query}`

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  Object.assign(e, props)
  e.append(...kids)
  return e
}

/** The first family in a CSS font stack, for display. */
const firstFamily = (stack: string) => stack.split(',')[0].replace(/['"]/g, '').trim()

function swatchRow(label: string, colors: string[]) {
  const row = el('div', { className: 'g-swatches' })
  const strip = el('span', { className: 'g-strip' })
  strip.setAttribute('aria-hidden', 'true')
  for (const c of colors) {
    const s = el('span')
    s.style.background = c
    strip.append(s)
  }
  row.append(el('span', { className: 'g-swatch-label' }, label), strip)
  return row
}

function card(t: Theme, n: number) {
  const screen = SCREENS.find((s) => s.id === state.screen)!
  const device = DEVICES.find((d) => d.id === state.device)!
  const li = el('li', { className: `g-card${t.id === DEFAULT_THEME.id ? ' is-default' : ''}` })
  li.dataset.style = t.id

  const title = el('h2', {}, el('span', { className: 'g-num' }, t.id === DEFAULT_THEME.id ? 'Now' : String(n)), t.name)
  title.style.fontFamily = t.tokens['--display']
  const concept = el('p', { className: 'g-concept' }, t.concept)

  const frameBox = el('div', { className: `g-frame g-${device.id}` })
  frameBox.style.setProperty('--w', String(device.width))
  frameBox.style.setProperty('--h', String(device.height))
  frameBox.style.background = t.tokens['--bg']
  const frame = el('iframe', {
    src: appHref(t.id, screen.query),
    title: `${t.name} style, ${screen.label} screen, ${device.label.toLowerCase()} size (live preview)`,
    loading: 'lazy',
    width: String(device.width),
    height: String(device.height),
  })
  // A preview is a picture of the style, not a second copy of the app for keyboards and screen
  // readers (eight copies would repeat every landmark); the links below open the real thing.
  frameBox.inert = true
  frameBox.setAttribute('role', 'img')
  frameBox.setAttribute('aria-label', `Live preview of the ${screen.label} screen in the ${t.name} style at ${device.label.toLowerCase()} size`)
  frameBox.append(frame)

  const seq = Array.from({ length: 7 }, (_, i) => t.sequential(i / 6))
  const div = Array.from({ length: 7 }, (_, i) => t.diverging(i / 6))
  const ui = ['--bg', '--panel', '--ink', '--accent', '--compare-a', '--compare-b'].map((k) => t.tokens[k as `--${string}`])
  const facts = el(
    'div',
    { className: 'g-facts' },
    swatchRow(`Values · ${t.schemes.sequential}`, seq),
    swatchRow(`Differences · ${t.schemes.diverging}`, div),
    swatchRow('Page, panel, ink, accent, A, B', ui),
    el('p', { className: 'g-type' }, `Type: ${[...new Set([firstFamily(t.tokens['--display']), firstFamily(t.tokens['--sans']), firstFamily(t.tokens['--num'])])].join(' · ')}`),
    el('p', { className: 'g-suits' }, el('strong', {}, 'Suits: '), t.suits),
  )
  const open = el('p', { className: 'g-open' })
  for (const s of [SCREENS[0], SCREENS[1]]) {
    open.append(el('a', { href: appHref(t.id, s.query) }, `Open ${s.label.toLowerCase()} in ${t.name}`))
  }
  li.append(title, concept, frameBox, facts, open)
  return li
}

function segmented<T extends { id: string; label: string }>(host: HTMLElement, name: string, items: readonly T[], current: () => string, pick: (id: string) => void) {
  host.replaceChildren()
  for (const it of items) {
    const id = `${name}-${it.id}`
    const input = el('input', { type: 'radio', name, id, value: it.id, checked: current() === it.id })
    input.addEventListener('change', () => pick(it.id))
    host.append(input, el('label', { htmlFor: id }, it.label))
  }
}

function fit() {
  for (const box of document.querySelectorAll<HTMLElement>('.g-frame')) {
    const w = Number(box.style.getPropertyValue('--w'))
    const h = Number(box.style.getPropertyValue('--h'))
    const scale = box.clientWidth / w
    box.style.height = `${Math.round(h * scale)}px`
    box.querySelector('iframe')!.style.transform = `scale(${scale})`
  }
}

function render() {
  const grid = document.getElementById('grid')!
  grid.dataset.device = state.device
  const pitches = THEMES.filter((t) => t.id !== DEFAULT_THEME.id)
  grid.replaceChildren(...pitches.map((t, i) => card(t, i + 1)), card(DEFAULT_THEME, 0))
  fit()
}

function sync() {
  const q = new URLSearchParams(location.search)
  q.set('screen', state.screen)
  q.set('device', state.device)
  history.replaceState(null, '', `?${q}`)
  render()
}

segmented(document.getElementById('screens')!, 'screen', SCREENS, () => state.screen, (id) => {
  state.screen = id as ScreenId
  sync()
})
segmented(document.getElementById('devices')!, 'device', DEVICES, () => state.device, (id) => {
  state.device = id as DeviceId
  sync()
})
// Load each style's fonts so the card titles can show them (the stylesheets only style their own data-style).
Promise.all(THEMES.map((t) => t.load?.())).finally(() => {
  render()
  new ResizeObserver(fit).observe(document.getElementById('grid')!)
  window.__styleNames = THEMES.map((t) => t.id).filter((id) => id !== DEFAULT_THEME.id)
  document.body.dataset.ready = 'true'
})
