import type { Tile, TileBit } from '../../shared/types.ts'
import { drawInk } from './ink.ts'
import { drawMotif } from './motifs.ts'
import { rng } from './patterns.ts'
type Ctx = CanvasRenderingContext2D
type GetPic = (src: string) => HTMLImageElement | null
const at = <T,>(a: T[], i: number) => a[((i % a.length) + a.length) % a.length]
/** One piece of the client's own pattern, inside a circle of radius r. */
export function drawBit(c: Ctx, b: TileBit, r: number, a: string, b2: string, get: GetPic) {
  if (b.motif) drawMotif(c, b.motif, r, a, b2)
  else if (b.ink) { const k = b.ink.ratio; drawInk(c, b.ink, k > 1 ? (2 * r) / k : 2 * r) }
  else if (b.text) { c.save(); c.fillStyle = a; c.textAlign = 'center'; c.textBaseline = 'middle'; const f = (mm: number) => `${/Variable/.test(b.font ?? '') ? 800 : 400} ${mm}px "${b.font ?? 'Young Serif'}", serif`; c.font = f(100); const mm = Math.min(r * 1.75, (r * 2.15 * 100) / Math.max(1, c.measureText(b.text).width)); c.font = f(mm); c.fillText(b.text, 0, mm * .04); c.restore() }
  else if (b.src) { const im = get(b.src); if (!im) return; c.save(); if (b.cut) { const k = (2 * r) / Math.max(im.width, im.height); c.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k) } else { c.beginPath(); c.arc(0, 0, r * .95, 0, 7); c.clip(); const k = (1.9 * r) / Math.min(im.width, im.height); c.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k) } c.restore() }
}
/** The client's own pattern on an area w × h, in millimetres. */
export function drawTile(c: Ctx, t: Tile, ink: string[], w: number, h: number, s: number, get: GetPic) {
  const n = t.bits.length, d = 27 * s, step = d * t.gap, r = d * .42, k = ink.length ? ink : ['#5b0f2b']
  const put = (x: number, y: number, i: number, j: number, rot = 0, z = 1) => { if (x < -d || y < -d || x > w + d || y > h + d) return; c.save(); c.translate(x, y); c.rotate(rot); drawBit(c, at(t.bits, i), r * z, at(k, j), at(k, j + 1), get); c.restore() }
  if (t.lay === 'toss') { const q = rng(41); let i = 0; for (let y = -step * .2, row = 0; y < h + step; y += step * .86, row++) for (let x = row % 2 ? 0 : -step / 2; x < w + step; x += step) { const a = q(), b = q(), e = q(), words = at(t.bits, i).text || at(t.bits, i).src; put(x + (a - .5) * step * .24, y + (b - .5) * step * .24, i, i + (i >> 2), (e - .5) * (words ? .8 : 3.4), .82 + a * .3); i++ } }
  else if (t.lay === 'ring') { const cx = w / 2, cy = h / 2; put(cx, cy, 0, 0, 0, 1.35); const R = Math.hypot(w, h) / 2 + d; for (let q = step * 1.18, ring = 1; q < R; q += step, ring++) { const m = Math.max(6, Math.round((q * Math.PI * 2) / (step * 1.02) / 2) * 2); for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2 - Math.PI / 2 + (ring % 2 ? 0 : Math.PI / m); put(cx + Math.cos(a) * q, cy + Math.sin(a) * q, n > 1 ? ring + (n > 2 ? i % 2 : 0) : 0, ring, a + Math.PI / 2, .92) } } }
  else { const nx = Math.max(1, Math.round(w / step)), sx = w / nx, sy = t.lay === 'rows' ? step * 1.12 : step; const ny = Math.ceil(h / sy) + 1, oy = (h - (ny - 1) * sy) / 2
    if (t.lay === 'rows' && k.length > 1) { for (let j = 0; j <= ny; j++) { c.fillStyle = at(k, k.length - 1); c.fillRect(-1, oy + (j - .5) * sy - .45 * s, w + 2, .9 * s) } }
    for (let j = -1; j < ny + 1; j++) for (let i = -1; i <= nx; i++) put((i + .5 + (t.lay === 'brick' && j % 2 ? .5 : 0)) * sx, oy + j * sy, t.lay === 'rows' ? j + 6 * n : i + j * (n === 2 ? 1 : 2) + 60 * n, t.lay === 'rows' ? j + 60 : i + j + 60) }
}
