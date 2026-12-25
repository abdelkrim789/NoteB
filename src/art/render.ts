import type { Art, BookDesign, El, Side } from '../../shared/types.ts'
import { SIZES, spineMm } from '../../shared/catalog.ts'
import { PATTERNS } from './patterns.ts'
import { drawMotif } from './motifs.ts'

type Ctx = CanvasRenderingContext2D
/** Photos already loaded, by address. The studio, the print file and thumbnails share them. */
const pics = new Map<string, HTMLImageElement>()
const waiting = new Map<string, Promise<void>>()
export function pic(src: string, then?: () => void) {
  const hit = pics.get(src)
  if (hit) return hit
  if (!waiting.has(src)) waiting.set(src, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { pics.set(src, i); ok() }; i.onerror = () => ok(); i.src = src }))
  if (then) waiting.get(src)!.then(then)
  return null
}
export const picsReady = (srcs: (string | undefined)[]) => Promise.all(srcs.filter(Boolean).map((s) => { pic(s!); return waiting.get(s!) }))

export const FOIL: Record<string, [string, string]> = { gold: ['#f0bd55', '#f4d58a'], silver: ['#dfe1e6', '#eef0f4'], rose: ['#eba693', '#f3c4b6'], holo: ['#a9b8f0', '#f6c3ea'] }
export function sideSize(d: BookDesign, side: Side) { const s = SIZES[d.size]; return side === 'spine' ? { w: spineMm(d) + 14, h: s.h } : { w: s.w, h: s.h } }

export function drawArt(c: Ctx, a: Art, w: number, h: number) {
  c.fillStyle = a.color; c.fillRect(-1, -1, w + 2, h + 2)
  const p = a.pattern && PATTERNS[a.pattern]
  if (p) { c.save(); c.beginPath(); c.rect(-1, -1, w + 2, h + 2); c.clip(); p.draw(c, w, h, a.ink.length ? a.ink : p.ink, a.scale, a.color); c.restore() }
}

const fontCss = (e: El, mm: number) => `${e.font === 'Figtree Variable' || e.font === 'Cairo Variable' ? 800 : 400} ${mm}px "${e.font ?? 'Young Serif'}", serif`
/** Size of an element on its side, in mm, before rotation. */
export function elBox(c: Ctx, e: El, w: number): { w: number; h: number } {
  if (e.type === 'photo') { const pw = e.size * w; return { w: pw, h: e.mask === 'circle' ? pw : pw * (e.ratio ?? 1) } }
  if (e.type === 'motif') return { w: e.size * w, h: e.size * w }
  const mm = e.size * w; c.save(); c.font = fontCss(e, mm); const ls = (e.text ?? '').split('\n'); const tw = Math.max(...ls.map((l) => c.measureText(l).width), mm * .5); c.restore(); const k = e.plate ? mm : 0
  return { w: tw + k * .9, h: ls.length * mm * 1.12 + k * .5 }
}
/** `mode` ink = normal colours. `mask` = only the foil, in white, for the shine map and the foil plate. */
export function drawEl(c: Ctx, e: El, w: number, h: number, mode: 'ink' | 'mask' | 'print' = 'ink', onPic?: () => void) {
  const foil = e.finish !== 'print'
  if (e.type === 'text' && e.plate) { const b = elBox(c, e, w); c.save(); c.translate(e.x * w, e.y * h); c.rotate((e.rot * Math.PI) / 180); c.fillStyle = mode === 'mask' ? '#000' : e.plate; c.beginPath(); c.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, e.size * w * .28); c.fill(); c.restore() }
  if (mode === 'mask' && !foil) return
  if (mode === 'print' && foil) return
  let col = mode === 'mask' ? '#ffffff' : foil ? FOIL[e.finish][0] : e.color
  let col2 = mode === 'mask' ? '#ffffff' : foil ? FOIL[e.finish][0] : second(e.color)
  c.save(); c.translate(e.x * w, e.y * h); c.rotate((e.rot * Math.PI) / 180)
  const b = elBox(c, e, w)
  if (e.finish === 'holo' && mode === 'ink') { const g = c.createLinearGradient(-b.w / 2, -b.h / 2, b.w / 2, b.h / 2);['#b5e4ff', '#dcc6ff', '#ffcbe8', '#fff1c4', '#c4f8e0', '#b5e4ff'].forEach((q, i) => g.addColorStop(i / 5, q)); col = g as any; col2 = g as any }
  if (e.type === 'text') {
    const mm = e.size * w; c.font = fontCss(e, mm); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col
    const ls = (e.text ?? '').split('\n'); ls.forEach((l, i) => c.fillText(l, 0, (i - (ls.length - 1) / 2) * mm * 1.12))
  } else if (e.type === 'motif') {
    if (mode === 'mask' || foil) { // a foil shape needs its second colour knocked out
      const S = 256, o = document.createElement('canvas'); o.width = o.height = S; const q = o.getContext('2d')!; q.translate(S / 2, S / 2)
      drawMotif(q, e.motif!, S / 2 - 3, '#000', '#fff'); const im = q.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) im.data[i + 3] = Math.min(im.data[i + 3], 255 - im.data[i]); q.putImageData(im, 0, 0)
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'
      if (typeof col === 'string') q.fillStyle = col; else { const g = q.createLinearGradient(0, 0, S, S);['#8fd3ff', '#c9a7ff', '#ffb3dc', '#ffe9a8', '#a6f3cf'].forEach((z, i) => g.addColorStop(i / 4, z)); q.fillStyle = g }
      q.fillRect(0, 0, S, S); c.drawImage(o, -b.w / 2, -b.h / 2, b.w, b.h)
    } else drawMotif(c, e.motif!, b.w / 2, col, col2)
  } else if (e.type === 'photo') {
    const im = e.src ? pic(e.src, onPic) : null
    c.beginPath()
    if (e.mask === 'circle') c.arc(0, 0, b.w / 2, 0, 7)
    else if (e.mask === 'arch') { c.moveTo(-b.w / 2, b.h / 2); c.lineTo(-b.w / 2, -b.h / 2 + b.w / 2); c.arc(0, -b.h / 2 + b.w / 2, b.w / 2, Math.PI, 0); c.lineTo(b.w / 2, b.h / 2); c.closePath() }
    else c.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, e.mask === 'rounded' ? b.w * .08 : 0)
    c.clip()
    if (im) { const k = Math.max(b.w / im.width, b.h / im.height); c.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k) } else { c.fillStyle = '#d8d2d4'; c.fillRect(-b.w, -b.h, b.w * 2, b.h * 2) }
  }
  c.restore()
}
export function lum(hex: string) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
export const second = (hex: string) => (lum(hex) > .55 ? '#5b0f2b' : '#ffe9c9')

/** Draws one finished side. The context must already be scaled so that one unit is one millimetre. */
export function drawSide(c: Ctx, d: BookDesign, side: Side, mode: 'ink' | 'mask' | 'print' = 'ink', onPic?: () => void) {
  const { w, h } = sideSize(d, side)
  if (mode === 'mask') { c.fillStyle = '#000'; c.fillRect(-1, -1, w + 2, h + 2) } else drawArt(c, d.sides[side], w, h)
  for (const e of d.els) if (e.side === side) drawEl(c, e, w, h, mode, onPic)
}
export async function fontsReady() {
  const { FONTS } = await import('../../shared/catalog.ts')
  await Promise.allSettled(FONTS.map((f) => document.fonts.load(`${f.id.includes('Variable') ? 800 : 400} 40px "${f.id}"`, /Aref|Cairo/.test(f.id) ? 'Aa أبجد' : 'Aa')))
}
