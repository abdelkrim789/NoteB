import type { PhotoShape } from '../../shared/types.ts'
type Ctx = CanvasRenderingContext2D
/** The outline of a photo frame, w × h around 0, 0. */
export function shapePath(c: Ctx, m: PhotoShape | undefined, w: number, h: number) {
  c.beginPath(); const x = w / 2, y = h / 2
  if (m === 'circle') c.ellipse(0, 0, x, y, 0, 0, 7)
  else if (m === 'arch') { const r = Math.min(x, h); c.moveTo(-x, y); c.lineTo(-x, -y + r); c.ellipse(0, -y + r, x, r, 0, Math.PI, Math.PI * 2); c.lineTo(x, y); c.closePath() }
  else if (m === 'heart') { c.moveTo(0, y * .96); c.bezierCurveTo(-x * 1.42, y * .02, -x * 1.05, -y * 1.18, -x * .44, -y * .93); c.bezierCurveTo(-x * .18, -y * .84, 0, -y * .62, 0, -y * .46); c.bezierCurveTo(0, -y * .62, x * .18, -y * .84, x * .44, -y * .93); c.bezierCurveTo(x * 1.05, -y * 1.18, x * 1.42, y * .02, 0, y * .96); c.closePath() }
  else if (m === 'flower' || m === 'blob') { const n = m === 'flower' ? 8 : 5, k = m === 'flower' ? .09 : .055, N = 120; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, r = 1 - k + k * Math.cos(a * n) - (m === 'blob' ? .05 * Math.sin(a * 2 + 1) + .05 : 0); c.lineTo(Math.cos(a) * r * x, Math.sin(a) * r * y) } c.closePath() }
  else if (m === 'stamp') { const s = Math.min(w, h) / 13, nx = Math.round(w / s), ny = Math.round(h / s), sx = w / nx, sy = h / ny, r = Math.min(sx, sy) * .3; c.moveTo(-x, -y); for (let i = 0; i < nx; i++) c.arc(-x + (i + .5) * sx, -y, r, Math.PI, 0, true); c.lineTo(x, -y); for (let i = 0; i < ny; i++) c.arc(x, -y + (i + .5) * sy, r, -Math.PI / 2, Math.PI / 2, true); c.lineTo(x, y); for (let i = nx - 1; i >= 0; i--) c.arc(-x + (i + .5) * sx, y, r, 0, Math.PI, true); c.lineTo(-x, y); for (let i = ny - 1; i >= 0; i--) c.arc(-x, -y + (i + .5) * sy, r, Math.PI / 2, -Math.PI / 2, true); c.closePath() }
  else c.roundRect(-x, -y, w, h, m === 'rounded' ? Math.min(w, h) * .09 : 0)
}
