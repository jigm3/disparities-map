/**
 * Small color-science helpers used to verify the themes: WCAG contrast, CIELAB, CIEDE2000,
 * alpha compositing, and color-vision-deficiency simulation (Machado, Oliveira & Fernandes 2009,
 * severity 1.0: full protanopia, deuteranopia, tritanopia).
 */
import { color as d3color, rgb } from 'd3'

export type RGB = [number, number, number] // 0–255
export type Vision = 'normal' | 'protan' | 'deutan' | 'tritan'
export const VISIONS: Vision[] = ['normal', 'protan', 'deutan', 'tritan']

/** Parse any CSS color d3 understands; alpha is composited over `over` (default white). */
export function toRgb(css: string, over: RGB = [255, 255, 255]): RGB {
  // rgb()/rgba() with fractional channels or the CSS Color 4 space syntax, e.g. rgb(255 255 255 / 68%), which d3.color does not read
  const m = css.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+)(%?))?\s*\)$/)
  if (m) {
    const a = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1)
    const ch = [Number(m[1]), Number(m[2]), Number(m[3])]
    return [0, 1, 2].map((i) => ch[i] * a + over[i] * (1 - a)) as RGB
  }
  const c = d3color(css)
  if (!c) throw new Error(`Not a color: ${css}`)
  const { r, g, b, opacity } = rgb(c)
  const a = Number.isFinite(opacity) ? opacity : 1
  return [r * a + over[0] * (1 - a), g * a + over[1] * (1 - a), b * a + over[2] * (1 - a)]
}

const lin = (v: number) => {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const unlin = (v: number) => {
  const c = Math.min(1, Math.max(0, v))
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
}

export function luminance([r, g, b]: RGB): number {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 2.x contrast ratio between two colors (alpha composited over `over`). */
export function contrast(a: string, b: string, over: RGB = [255, 255, 255]): number {
  const bb = toRgb(b, over)
  const la = luminance(toRgb(a, bb))
  const lb = luminance(bb)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const MACHADO: Record<Exclude<Vision, 'normal'>, number[][]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

/** How a color looks to someone with the given color-vision deficiency. */
export function simulate(c: RGB, vision: Vision): RGB {
  if (vision === 'normal') return c
  const m = MACHADO[vision]
  const l = c.map(lin)
  return [0, 1, 2].map((i) => unlin(m[i][0] * l[0] + m[i][1] * l[1] + m[i][2] * l[2])) as RGB
}

export function lab(c: RGB): [number, number, number] {
  const [r, g, b] = c.map(lin)
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

/** CIEDE2000 color difference. ~2.3 is a just-noticeable difference; 10+ is clearly distinct. */
export function deltaE(c1: RGB, c2: RGB): number {
  const [L1, a1, b1] = lab(c1)
  const [L2, a2, b2] = lab(c2)
  const rad = Math.PI / 180
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const Cb = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
  const a1p = (1 + G) * a1
  const a2p = (1 + G) * a2
  const C1p = Math.hypot(a1p, b1)
  const C2p = Math.hypot(a2p, b2)
  const h = (b: number, a: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360)
  const h1p = h(b1, a1p)
  const h2p = h(b2, a2p)
  const dLp = L2 - L1
  const dCp = C2p - C1p
  let dhp = 0
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p
    if (dhp > 180) dhp -= 360
    else if (dhp < -180) dhp += 360
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad)
  const Lbp = (L1 + L2) / 2
  const Cbp = (C1p + C2p) / 2
  let hbp = h1p + h2p
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp += h1p + h2p < 360 ? 360 : -360
    hbp /= 2
  }
  const T =
    1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad)
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2))
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2)
  const Sc = 1 + 0.045 * Cbp
  const Sh = 1 + 0.015 * Cbp * T
  const Rt = -Math.sin(2 * dTheta * rad) * Rc
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh))
}

/** Smallest CIEDE2000 difference between two colors across all four kinds of vision. */
export function minDeltaAcrossVision(a: string, b: string): { d: number; vision: Vision } {
  let best = { d: Infinity, vision: 'normal' as Vision }
  for (const v of VISIONS) {
    const d = deltaE(simulate(toRgb(a), v), simulate(toRgb(b), v))
    if (d < best.d) best = { d, vision: v }
  }
  return best
}
