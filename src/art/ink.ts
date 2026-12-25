import type { Ink, Stroke } from '../../shared/types.ts'
type Ctx = CanvasRenderingContext2D
/** Draws one stroke. The context is scaled so that the drawing is 1000 units wide. */
export function drawStroke(c: Ctx, k: Stroke, fill?: string | CanvasGradient) {
  const p = k.p, col = fill ?? k.c; c.save(); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = col; c.lineWidth = k.w
  if (k.b === 'marker') { c.globalAlpha = fill ? 1 : .55; c.lineCap = 'butt' }
  if (k.b === 'dots') { let left = 0; const gap = k.w * 1.75; const dot = (x: number, y: number) => { c.beginPath(); c.arc(x, y, k.w / 2, 0, 7); c.fill() }; dot(p[0], p[1]); for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], n = Math.hypot(dx, dy); let at = gap - left; while (at <= n) { dot(p[i - 2] + (dx * at) / n, p[i - 1] + (dy * at) / n); at += gap } left = n - (at - gap) } c.restore(); return }
  if (p.length === 2) { c.beginPath(); c.arc(p[0], p[1], k.w / 2, 0, 7); c.fill(); c.restore(); return }
  if (k.b === 'nib') { // a broad pen held at 40 degrees: thick one way, thin the other
    const a = -Math.PI / 4.5, dx = Math.cos(a) * k.w / 2, dy = Math.sin(a) * k.w / 2, q = smooth(p); c.lineWidth = Math.max(1.5, k.w * .14); c.beginPath()
    for (let i = 2; i < q.length; i += 2) { c.moveTo(q[i - 2] - dx, q[i - 1] - dy); c.lineTo(q[i - 2] + dx, q[i - 1] + dy); c.lineTo(q[i] + dx, q[i + 1] + dy); c.lineTo(q[i] - dx, q[i + 1] - dy); c.closePath() }
    c.fill('nonzero'); c.stroke(); c.restore(); return
  }
  c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); c.lineTo(p[p.length - 2], p[p.length - 1]); c.stroke(); c.restore()
}
function smooth(p: number[]) { if (p.length < 6) return p; const o = [p[0], p[1]]; for (let i = 2; i < p.length - 2; i += 2) { const x0 = o[o.length - 2], y0 = o[o.length - 1], x2 = (p[i] + p[i + 2]) / 2, y2 = (p[i + 1] + p[i + 3]) / 2; for (const t of [.25, .5, .75, 1]) o.push((1 - t) ** 2 * x0 + 2 * t * (1 - t) * p[i] + t * t * x2, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * p[i + 1] + t * t * y2) } o.push(p[p.length - 2], p[p.length - 1]); return o }
/** Runs `f` once for every mirrored copy the drawing asks for. */
export function mirrored(c: Ctx, sym: number, ratio: number, f: () => void) {
  if (!sym) return f()
  const x = 500, y = 500 * ratio, n = sym / 2
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { c.save(); c.translate(x, y); c.rotate((i / n) * Math.PI * 2); c.scale(s, 1); c.translate(-x, -y); f(); c.restore() }
}
/** Draws a client's drawing `w` wide, centred on 0, 0. */
export function drawInk(c: Ctx, d: Ink, w: number, fill?: string | CanvasGradient) { c.save(); c.scale(w / 1000, w / 1000); c.translate(-500, -500 * d.ratio); mirrored(c, d.sym, d.ratio, () => d.s.forEach((k) => drawStroke(c, k, fill))); c.restore() }
/** Cuts away the empty paper around a drawing, so it can be placed and turned like any other piece. */
export function trimInk(d: Ink): { ink: Ink; x: number; y: number; w: number } | null {
  if (!d.s.length) return null
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const H = 1000 * d.ratio
  for (const k of d.s) for (let i = 0; i < k.p.length; i += 2) { const r = k.w / 2 + 2; x0 = Math.min(x0, k.p[i] - r); x1 = Math.max(x1, k.p[i] + r); y0 = Math.min(y0, k.p[i + 1] - r); y1 = Math.max(y1, k.p[i + 1] + r) }
  if (d.sym) { const R = Math.max(60, ...d.s.flatMap((k) => { const o: number[] = []; for (let i = 0; i < k.p.length; i += 2) o.push(Math.hypot(k.p[i] - 500, k.p[i + 1] - H / 2) + k.w / 2 + 2); return o })); if (d.sym === 2) { const m = Math.max(x1 - 500, 500 - x0), v = Math.max(y1 - H / 2, H / 2 - y0); x0 = 500 - m; x1 = 500 + m; y0 = H / 2 - v; y1 = H / 2 + v } else { x0 = 500 - R; x1 = 500 + R; y0 = H / 2 - R; y1 = H / 2 + R } }
  if (x1 - x0 < (y1 - y0) / 4.5) { const m = (y1 - y0) / 9, c = (x0 + x1) / 2; x0 = c - m; x1 = c + m }
  if (y1 - y0 < (x1 - x0) / 4.5) { const m = (x1 - x0) / 9, c = (y0 + y1) / 2; y0 = c - m; y1 = c + m }
  const w = x1 - x0, k = 1000 / w
  return { ink: { sym: d.sym, ratio: (y1 - y0) / w, s: d.s.map((q) => ({ ...q, w: Math.min(300, Math.max(1, Math.round(q.w * k * 10) / 10)), p: q.p.map((v, i) => Math.round((v - (i % 2 ? y0 : x0)) * k)) })) }, x: (x0 + x1) / 2000, y: (y0 + y1) / 2 / H, w: w / 1000 }
}
/** Drops points that a stroke does not need, so drawings stay small. */
export function thin(p: number[], e = 1.2) {
  const n = p.length / 2; if (n < 3) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st: [number, number][] = [[0, n - 1]]
  while (st.length) { const [a, b] = st.pop()!, ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, L = Math.hypot(dx, dy); let m = 0, at = -1; for (let i = a + 1; i < b; i++) { const X = p[i * 2] - ax, Y = p[i * 2 + 1] - ay, q = L ? Math.abs(X * dy - Y * dx) / L : Math.hypot(X, Y); if (q > m) { m = q; at = i } } if (m > e) { keep[at] = 1; st.push([a, at], [at, b]) } }
  return p.filter((_, i) => keep[i >> 1])
}
