import type { BookDesign, TileBit } from '../../shared/types.ts'
import { drawInk } from './ink.ts'
import { drawMotif } from './motifs.ts'
import { pic, second, stickerEdge } from './render.ts'
import { drawBit } from './tile.ts'
type Ctx = CanvasRenderingContext2D
/** What the client used in the design becomes the sticker sheet: cut-out photos, drawings and shapes, then classics. */
export function stickerBits(d: BookDesign): TileBit[] {
  const own = [...d.els.flatMap((e): TileBit[] => (e.type === 'photo' && e.cut && e.src ? [{ src: e.src, ratio: e.ratio, cut: true }] : e.type === 'draw' && e.ink ? [{ ink: e.ink }] : e.type === 'motif' && e.motif ? [{ motif: e.motif }] : [])), ...Object.values(d.sides).flatMap((a) => (a.pattern === 'own' ? a.tile?.bits ?? [] : []).filter((b) => !b.text && (!b.src || b.cut)))]
  const seen = new Set<string>(), out: TileBit[] = []; for (const b of own) { const k = b.motif ?? b.src ?? JSON.stringify(b.ink); if (!seen.has(k)) { seen.add(k); out.push(b) } }
  for (const m of ['heart', 'star', 'daisy', 'sun', 'cherry', 'cloud', 'butterfly', 'lemon', 'smile', 'moon', 'bloom', 'mushroom', 'crown', 'eye', 'leaf']) if (out.length < 15 && !seen.has(m)) out.push({ motif: m })
  return out.slice(0, 15)
}
export function drawStickers(q: Ctx, d: BookDesign, w: number, h: number) {
  q.fillStyle = '#fffdfb'; q.fillRect(0, 0, w, h); const bits = stickerBits(d), cols = [d.accent, '#ffb03a', '#e4344f', '#0f5e78', '#f59ab5', '#2f6b4f'], cw = w / 3, n = Math.max(3, Math.floor(h / cw)), r = cw * .36, u = cw / 140
  for (let i = 0; i < n * 3; i++) { const b = bits[i % bits.length], col = cols[i % cols.length]; q.save(); q.translate((i % 3 + .5) * cw, (Math.floor(i / 3) + .5) * h / n); q.shadowColor = 'rgba(60,20,30,.35)'; q.shadowBlur = 5 * u
    if (b.src) { const im = pic(b.src); if (im) { const k = (2 * r) / Math.max(im.width, im.height), W = im.width * k, H = im.height * k, e = stickerEdge(im, '#ffffff', .05); q.drawImage(e.c, -W * .55, -H / 2 - W * .05, W * 1.1, H + W * .1); q.shadowColor = 'transparent'; q.drawImage(im, -W / 2, -H / 2, W, H) } }
    else if (b.ink) { const W = b.ink.ratio > 1 ? (2 * r) / b.ink.ratio : 2 * r; drawInk(q, { ...b.ink, s: b.ink.s.map((s) => ({ ...s, b: s.b === 'marker' ? 'pen' as const : s.b, w: s.w + 90 })) }, W, '#ffffff'); q.shadowColor = 'transparent'; drawInk(q, b.ink, W) }
    else { for (let a = 0; a < 12; a++) { q.save(); q.translate(Math.cos(a / 2) * 6 * u, Math.sin(a / 2) * 6 * u); drawMotif(q, b.motif!, r, '#fff', '#fff'); q.restore(); q.shadowColor = 'transparent' } drawBit(q, b, r, col, second(col), pic) }
    q.restore() }
}
