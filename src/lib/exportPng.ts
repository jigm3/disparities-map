/**
 * PNG export of the county map and the two-county comparison, each with a
 * title and a source line, drawn on a canvas in the site's type and colors.
 * Everything runs in the browser; no network calls.
 */
import type { County, CountyData, Measure } from './data'
import type { ColorScale } from './scales'
import { fmt, fmtTick } from './format'
import { activeTheme, tok } from '../styles/active'

const W = 1200 // CSS pixels; the canvas is drawn at 2× for sharp output
const PAD = 48
// The active style's colors and type (src/styles/themes.ts), so an export matches what is on screen.
const BG = tok('--bg')
const INK = tok('--ink')
const MUTED = tok('--muted')
const ACCENT = tok('--accent')
const RULE = tok('--rule')
const SERIF = tok('--display')
const SANS = tok('--sans')
const COLOR_A = tok('--compare-a')
const COLOR_B = tok('--compare-b')
const MISSING_BG = tok('--missing-bg')
const MISSING_LINE = tok('--missing-line')

const STYLE_PROPS = ['fill', 'stroke', 'stroke-width', 'vector-effect', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'display', 'visibility']

function makeCanvas(height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = W * 2
  canvas.height = Math.ceil(height) * 2
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, W, height)
  ctx.textBaseline = 'alphabetic'
  return { canvas, ctx }
}

/** Break text into lines that fit maxWidth with the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

function drawLines(ctx: CanvasRenderingContext2D, lines: string[], x: number, y: number, lineHeight: number) {
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight))
  return y + lines.length * lineHeight
}

/** Header: kicker, title (wrapped). Returns the y below it. */
function drawHeader(ctx: CanvasRenderingContext2D, kicker: string, title: string) {
  ctx.fillStyle = ACCENT
  ctx.font = `600 13px ${SANS}`
  ctx.fillText(kicker.toUpperCase(), PAD, PAD + 4)
  ctx.fillStyle = INK
  ctx.font = `700 32px ${SERIF}`
  return drawLines(ctx, wrap(ctx, title, W - 2 * PAD), PAD, PAD + 46, 40)
}

/** Footer: source text (wrapped) and the site name. Returns its height for layout. */
function footerHeight(ctx: CanvasRenderingContext2D, source: string) {
  ctx.font = `400 13px ${SANS}`
  return wrap(ctx, source, W - 2 * PAD).length * 19 + 50
}
function drawFooter(ctx: CanvasRenderingContext2D, source: string, height: number) {
  ctx.font = `400 13px ${SANS}`
  const lines = wrap(ctx, source, W - 2 * PAD)
  const top = height - PAD - lines.length * 19 - 8
  ctx.strokeStyle = RULE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, top - 18)
  ctx.lineTo(W - PAD, top - 18)
  ctx.stroke()
  ctx.fillStyle = MUTED
  drawLines(ctx, lines, PAD, top, 19)
  ctx.font = `600 13px ${SERIF}`
  ctx.fillStyle = INK
  ctx.fillText('Hidden in the Average', PAD, height - PAD + 14)
}

async function ensureFonts() {
  await Promise.all([
    document.fonts.load(`700 32px ${SERIF}`),
    document.fonts.load(`600 13px ${SANS}`),
    document.fonts.load(`400 13px ${SANS}`),
  ]).catch(() => undefined)
}

/**
 * Copy an on-screen SVG with its computed presentation styles inlined (the
 * site's CSS doesn't travel with a serialized SVG), and load it as an image.
 */
async function svgImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const src = svg.querySelectorAll<SVGElement>('*')
  const dst = clone.querySelectorAll<SVGElement>('*')
  src.forEach((el, i) => {
    if (el.closest('defs')) return
    const cs = getComputedStyle(el)
    const style = STYLE_PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';')
    dst[i].setAttribute('style', style)
  })
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const vb = svg.viewBox.baseVal
  clone.setAttribute('width', String(vb.width))
  clone.setAttribute('height', String(vb.height))
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function download(canvas: HTMLCanvasElement, filename: string) {
  return new Promise<void>((resolve) =>
    canvas.toBlob((blob) => {
      if (!blob) return resolve()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      resolve()
    }, 'image/png'),
  )
}

function drawLegend(ctx: CanvasRenderingContext2D, m: Measure, scale: ColorScale, y: number, missingNote: string, refLabel: string, refValue: number | null) {
  ctx.fillStyle = INK
  ctx.font = `600 14px ${SANS}`
  const title = scale.kind === 'value' ? `${m.short} · each color holds about the same number of places` : `${m.short} compared with ${refLabel} (${fmt(refValue, m.unit)})`
  ctx.fillText(title, PAD, y)
  const barY = y + 12
  const barW = 520
  if (scale.kind === 'value') {
    const bw = barW / scale.bins.length
    ctx.font = `400 12px ${SANS}`
    scale.bins.forEach((b, i) => {
      ctx.fillStyle = b.color
      ctx.fillRect(PAD + i * bw, barY, bw - 2, 14)
      ctx.fillStyle = MUTED
      ctx.fillText(fmtTick(b.from, m.unit), PAD + i * bw, barY + 32)
      if (i === scale.bins.length - 1) {
        const t = fmtTick(b.to, m.unit)
        ctx.fillText(t, PAD + barW - ctx.measureText(t).width, barY + 32)
      }
    })
  } else {
    const g = ctx.createLinearGradient(PAD, 0, PAD + barW, 0)
    ;[0, 0.25, 0.5, 0.75, 1].forEach((t) => g.addColorStop(t, activeTheme.diverging(t)))
    ctx.fillStyle = g
    ctx.fillRect(PAD, barY, barW, 14)
    ctx.fillStyle = MUTED
    ctx.font = `400 12px ${SANS}`
    ctx.fillText('← Worse', PAD, barY + 32)
    ctx.fillText('Same', PAD + barW / 2 - 14, barY + 32)
    ctx.fillText('Better →', PAD + barW - 50, barY + 32)
  }
  // missing-data swatch
  const mx = PAD + barW + 40
  ctx.fillStyle = MISSING_BG
  ctx.fillRect(mx, barY, 14, 14)
  ctx.strokeStyle = MISSING_LINE
  ctx.lineWidth = 1.2
  for (let k = -14; k < 14; k += 4) {
    ctx.beginPath()
    ctx.moveTo(mx + Math.max(0, k), barY + Math.max(0, -k))
    ctx.lineTo(mx + Math.min(14, k + 14), barY + Math.min(14, 14 - k))
    ctx.stroke()
  }
  ctx.fillStyle = MUTED
  ctx.font = `400 12px ${SANS}`
  const lines = wrap(ctx, missingNote, W - PAD - mx - 22)
  drawLines(ctx, lines, mx + 22, barY + 11, 16)
  return barY + 48
}

export async function exportMapPng(opts: {
  svg: SVGSVGElement
  kicker: string
  title: string
  measure: Measure
  scale: ColorScale
  missingNote: string
  refLabel: string
  refValue: number | null
  source: string
  filename: string
}) {
  await ensureFonts()
  const img = await svgImage(opts.svg)
  const probe = makeCanvas(10).ctx
  probe.font = `700 32px ${SERIF}`
  const titleH = wrap(probe, opts.title, W - 2 * PAD).length * 40
  const mapW = W - 2 * PAD
  const mapH = (mapW * img.height) / img.width
  const height = PAD + 46 + titleH + 20 + 60 + mapH + 24 + footerHeight(probe, opts.source) + PAD
  const { canvas, ctx } = makeCanvas(height)
  let y = drawHeader(ctx, opts.kicker, opts.title) + 10
  y = drawLegend(ctx, opts.measure, opts.scale, y + 14, opts.missingNote, opts.refLabel, opts.refValue)
  ctx.drawImage(img, PAD, y + 8, mapW, mapH)
  drawFooter(ctx, opts.source, height)
  await download(canvas, opts.filename)
}

export async function exportComparePng(opts: {
  data: CountyData
  a: County
  b: County
  title: string
  source: string
  filename: string
}) {
  await ensureFonts()
  const { data, a, b } = opts
  const name = (c: County) => `${c.name}, ${c.state}`
  const ROW = 64
  const probe = makeCanvas(10).ctx
  probe.font = `700 32px ${SERIF}`
  const titleH = wrap(probe, opts.title, W - 2 * PAD).length * 40
  const height = PAD + 46 + titleH + 60 + data.measures.length * ROW + 30 + footerHeight(probe, opts.source) + PAD
  const { canvas, ctx } = makeCanvas(height)
  let y = drawHeader(ctx, 'Compare two places', opts.title) + 14

  // key
  ctx.font = `500 14px ${SANS}`
  let kx = PAD
  for (const [label, color, tick] of [
    [name(a), COLOR_A, false],
    [name(b), COLOR_B, false],
    ['US value', INK, true],
  ] as const) {
    if (tick) ctx.fillRect(kx + 5, y - 12, 2, 16)
    else {
      ctx.fillStyle = color
      ctx.fillRect(kx, y - 11, 12, 12)
    }
    ctx.fillStyle = INK
    ctx.fillText(label, kx + 18, y)
    kx += ctx.measureText(label).width + 44
  }
  y += 26

  const labelW = 250
  const barX = PAD + labelW
  const barW = W - PAD - barX - 90
  data.measures.forEach((m, i) => {
    const va = a.values[i]
    const vb = b.values[i]
    const us = data.us[i]
    const max = Math.max(va ?? 0, vb ?? 0, us ?? 0) * 1.08 || 1
    ctx.strokeStyle = RULE
    ctx.beginPath()
    ctx.moveTo(PAD, y)
    ctx.lineTo(W - PAD, y)
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.font = `600 15px ${SANS}`
    ctx.fillText(m.short, PAD, y + 26)
    ctx.fillStyle = MUTED
    ctx.font = `400 12px ${SANS}`
    ctx.fillText(m.year, PAD, y + 44)
    const bars = [
      [va, COLOR_A, 12],
      [vb, COLOR_B, 34],
    ] as const
    for (const [v, color, dy] of bars) {
      ctx.fillStyle = v === null ? MISSING_BG : color
      ctx.fillRect(barX, y + dy, v === null ? barW * 0.3 : (barW * v) / max, 16)
    }
    if (us !== null) {
      ctx.fillStyle = INK
      ctx.fillRect(barX + (barW * us) / max - 1, y + 8, 2, 46)
    }
    // value labels last, on a background patch so the US line never runs through them
    ctx.font = `600 13px ${SANS}`
    for (const [v, , dy] of bars) {
      const text = fmt(v, m.unit)
      const tx = barX + (v === null ? barW * 0.3 : (barW * v) / max) + 6
      ctx.fillStyle = BG
      ctx.fillRect(tx - 2, y + dy, ctx.measureText(text).width + 6, 16)
      ctx.fillStyle = INK
      ctx.fillText(text, tx + 1, y + dy + 13)
    }
    y += ROW
  })
  drawFooter(ctx, opts.source, height)
  await download(canvas, opts.filename)
}
