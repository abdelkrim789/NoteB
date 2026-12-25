import type { Art, BookDesign, El, Side } from '../../shared/types.ts'
import { SIZES, spineMm } from '../../shared/catalog.ts'
import { PATTERNS } from './patterns.ts'
import { drawMotif } from './motifs.ts'
import { drawInk } from './ink.ts'
import { drawTile } from './tile.ts'
import { shapePath } from './shapes.ts'
import { lookOf } from './photo.ts'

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

/** Every photo on the outside or inside of a cover. */
export const artPics = (d: BookDesign) => [...d.els.map((e) => e.src), ...Object.values(d.sides).flatMap((a) => (a.pattern === 'own' ? a.tile?.bits ?? [] : []).map((b) => b.src))]
export const FOIL: Record<string, [string, string]> = { gold: ['#f0bd55', '#f4d58a'], silver: ['#dfe1e6', '#eef0f4'], rose: ['#eba693', '#f3c4b6'], holo: ['#a9b8f0', '#f6c3ea'] }
export function sideSize(d: BookDesign, side: Side) { const s = SIZES[d.size]; return side === 'spine' ? { w: spineMm(d) + 14, h: s.h } : { w: s.w, h: s.h } }

export function drawArt(c: Ctx, a: Art, w: number, h: number, onPic?: () => void) {
  c.fillStyle = a.color; c.fillRect(-1, -1, w + 2, h + 2)
  if (a.pattern === 'own' && a.tile) { c.save(); c.beginPath(); c.rect(-1, -1, w + 2, h + 2); c.clip(); drawTile(c, a.tile, a.ink, w, h, a.scale, (s) => pic(s, onPic)); c.restore(); return }
  const p = a.pattern && PATTERNS[a.pattern]
  if (p) { c.save(); c.beginPath(); c.rect(-1, -1, w + 2, h + 2); c.clip(); p.draw(c, w, h, a.ink.length ? a.ink : p.ink, a.scale, a.color); c.restore() }
}

const fontCss = (e: El, mm: number) => `${e.font === 'Figtree Variable' || e.font === 'Cairo Variable' ? 800 : 400} ${mm}px "${e.font ?? 'Young Serif'}", serif`
/** Size of an element on its side, in mm, before rotation. */
export function elBox(c: Ctx, e: El, w: number): { w: number; h: number } {
  if (e.type === 'photo') { const pw = e.size * w; return { w: pw, h: pw * (e.box ?? (e.mask === 'circle' || e.mask === 'flower' || e.mask === 'blob' ? 1 : e.mask === 'heart' ? .92 : e.mask === 'polaroid' ? 1.18 : e.ratio ?? 1)) } }
  if (e.type === 'draw') return { w: e.size * w, h: e.size * w * (e.ink?.ratio ?? 1) }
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
  } else if (e.type === 'draw' && e.ink) drawInk(c, e.ink, b.w, foil ? (col as any) : undefined)
  else if (e.type === 'photo') drawPhoto(c, e, b.w, b.h, foil ? col : null, onPic)
  c.restore()
}
const holo = (g: Ctx, w: number, h: number) => { const q = g.createLinearGradient(0, 0, w, h);['#b5e4ff', '#dcc6ff', '#ffcbe8', '#fff1c4', '#c4f8e0', '#b5e4ff'].forEach((z, i) => q.addColorStop(i / 5, z)); return q }
/** A photo in its frame. With `foil`, only the ink of a line or dot look is drawn, in that colour. */
function drawPhoto(c: Ctx, e: El, w: number, h: number, foil: string | CanvasGradient | null, onPic?: () => void) {
  const im = e.src ? pic(e.src, onPic) : null, clear = e.look === 'line' || e.look === 'dots', t = c.getTransform(), px = Math.hypot(t.a, t.b) * Math.max(w, h) * (e.zoom ?? 1)
  let src: CanvasImageSource & { width: number; height: number } | null = im
  if (im && e.look) src = lookOf(im, e.look, e.color, e.tone ?? '#fff4e2', px)
  if (src && foil) { if (!clear) return; const o = document.createElement('canvas'); o.width = src.width; o.height = src.height; const g = o.getContext('2d')!; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = typeof foil === 'string' ? foil : holo(g, o.width, o.height); g.fillRect(0, 0, o.width, o.height); src = o }
  if (e.cut && src) { // follows its own outline, with a paper edge like a sticker
    const k = Math.min(w / src.width, h / src.height), W = src.width * k, H = src.height * k
    if (e.edge && !foil && !clear) { const o = stickerEdge(im!, e.edge); c.drawImage(o.c, -W / 2 - o.pad * W, -H / 2 - (o.pad * W), W * (1 + o.pad * 2), H + 2 * o.pad * W) }
    c.drawImage(src, -W / 2, -H / 2, W, H); return
  }
  let fw = w, fh = h, fy = 0
  if (e.mask === 'polaroid') { if (!foil) { c.save(); c.shadowColor = 'rgba(50,15,25,.28)'; c.shadowBlur = w * .035 * Math.hypot(t.a, t.b); c.shadowOffsetY = w * .012 * Math.hypot(t.a, t.b); c.fillStyle = e.edge ?? '#fffdfa'; c.fillRect(-w / 2, -h / 2, w, h); c.restore() } const m = w * .065; fw = w - m * 2; fh = h - m * 2 - w * .13; fy = -(h - fh) / 2 + m }
  else if (e.edge && !foil) { const m = Math.min(w, h) * .045; c.fillStyle = e.edge; shapePath(c, e.mask, w, h); c.fill(); fw = w - m * 2; fh = h - m * 2 }
  c.save(); c.translate(0, fy); shapePath(c, e.mask === 'polaroid' || (e.mask === 'stamp' && e.edge) ? 'none' : e.mask, fw, fh); c.clip()
  if (e.look === 'dots' || e.look === 'line') { if (e.tone && !foil) { c.fillStyle = e.tone; c.fillRect(-fw, -fh, fw * 2, fh * 2) } }
  if (src) { const k = Math.max(fw / src.width, fh / src.height) * (e.zoom ?? 1), W = src.width * k, H = src.height * k; c.drawImage(src, -W / 2 + ((W - fw) / 2) * (e.px ?? 0), -H / 2 + ((H - fh) / 2) * (e.py ?? 0), W, H) } else if (!foil) { c.fillStyle = '#d8d2d4'; c.fillRect(-fw, -fh, fw * 2, fh * 2) }
  c.restore()
}
const edges = new Map<string, { c: HTMLCanvasElement; pad: number }>()
/** The paper border around a cut-out photo. */
export function stickerEdge(im: HTMLImageElement, color: string, pad = .035) {
  const key = color + pad + (im.src.length > 300 ? im.src.length + im.src.slice(-60) : im.src), hit = edges.get(key); if (hit) return hit
  const k = Math.min(1, 900 / Math.max(im.width, im.height)), w = im.width * k, h = im.height * k, p = Math.ceil(w * pad), o = document.createElement('canvas'); o.width = Math.ceil(w + p * 2); o.height = Math.ceil(h + p * 2); const g = o.getContext('2d')!
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; g.drawImage(im, p + Math.cos(a) * p * .94, p + Math.sin(a) * p * .94, w, h) } g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height); const r = { c: o, pad: p / w }; edges.set(key, r); if (edges.size > 20) edges.delete(edges.keys().next().value!); return r
}
export function lum(hex: string) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
export const second = (hex: string) => (lum(hex) > .55 ? '#5b0f2b' : '#ffe9c9')

/** Draws one finished side. The context must already be scaled so that one unit is one millimetre. */
export function drawSide(c: Ctx, d: BookDesign, side: Side, mode: 'ink' | 'mask' | 'print' = 'ink', onPic?: () => void) {
  const { w, h } = sideSize(d, side)
  if (mode === 'mask') { c.fillStyle = '#000'; c.fillRect(-1, -1, w + 2, h + 2) } else drawArt(c, d.sides[side], w, h, onPic)
  for (const e of d.els) if (e.side === side) drawEl(c, e, w, h, mode, onPic)
}
export async function fontsReady() {
  const { FONTS } = await import('../../shared/catalog.ts')
  await Promise.allSettled(FONTS.map((f) => document.fonts.load(`${f.id.includes('Variable') ? 800 : 400} 40px "${f.id}"`, /Aref|Cairo/.test(f.id) ? 'Aa أبجد' : 'Aa')))
}
