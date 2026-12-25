import type { PhotoLook } from '../../shared/types.ts'
/** Everything the shop does to a photo. All of it runs on the client's own device; no photo is sent to another service. */
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] as const }
export const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return hex(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k) }

/** Three box blurs, close to a Gaussian. */
function blur(src: Float32Array, w: number, h: number, sigma: number) {
  let a = src, b = new Float32Array(src.length); const r = Math.max(1, Math.round(sigma * .95))
  const pass = (s: Float32Array, o: Float32Array, n: number, m: number, sn: number, sm: number) => { const k = 1 / (r * 2 + 1); for (let j = 0; j < m; j++) { const z = j * sm; let t = s[z] * (r + 1); for (let i = 0; i < r; i++) t += s[z + Math.min(i, n - 1) * sn]; for (let i = 0; i < n; i++) { t += s[z + Math.min(i + r, n - 1) * sn] - (i ? s[z + Math.max(i - r - 1, 0) * sn] : s[z]); o[z + i * sn] = t * k } } }
  a = src.slice(); for (let i = 0; i < 3; i++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1) } return a
}
const looks = new Map<string, HTMLCanvasElement>()
/** A photo turned into a print look. `dark` and `light` are its two inks; line and dots leave the paper clear. */
export function lookOf(im: HTMLImageElement, look: PhotoLook, dark: string, light: string, px: number): HTMLCanvasElement {
  const S = px > 1300 ? 2400 : px > 520 || look === 'line' ? 1000 : 420, key = [im.src.length > 300 ? im.src.length + im.src.slice(-60) : im.src, look, dark, light, S].join('|'), hit = looks.get(key); if (hit) { looks.delete(key); looks.set(key, hit); return hit }
  const k = Math.min(S / Math.max(im.width, im.height), look === 'dots' ? 9 : 1), c = cv(im.width * k, im.height * k), w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h), p = d.data, n = w * h, L = new Float32Array(n), [dr, dg, db] = rgb(dark), [lr, lg, lb] = rgb(light)
  for (let i = 0; i < n; i++) { const a = p[i * 4 + 3] / 255; L[i] = ((.299 * p[i * 4] + .587 * p[i * 4 + 1] + .114 * p[i * 4 + 2]) / 255) * a + (1 - a) }
  // stretch the contrast between the darkest and lightest two percent, so flat phone photos still print well
  const hist = new Uint32Array(256); let solid = 0; for (let i = 0; i < n; i++) if (p[i * 4 + 3] > 128) { hist[Math.min(255, Math.max(0, L[i] * 255 | 0))]++; solid++ } let lo = 0, hi = 255, s = 0; while (lo < 200 && (s += hist[lo]) < solid * .02) lo++; s = 0; while (hi > lo + 40 && (s += hist[hi]) < solid * .02) hi--; for (let i = 0; i < n; i++) L[i] = Math.min(1, Math.max(0, (L[i] - lo / 255) / ((hi - lo) / 255)))
  const M = Math.max(w, h)
  if (look === 'mono' || look === 'duo') for (let i = 0; i < n; i++) { let v = L[i]; v = v * v * (3 - 2 * v) * .5 + v * .5; if (look === 'mono') p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v * 255; else { p[i * 4] = dr + (lr - dr) * v; p[i * 4 + 1] = dg + (lg - dg) * v; p[i * 4 + 2] = db + (lb - db) * v } }
  else if (look === 'poster') { const q = blur(L, w, h, M / 260), mid = rgb(mix(dark, light, .36)), mid2 = rgb(mix(dark, light, .7)), st = [[dr, dg, db], mid, mid2, [lr, lg, lb]] as const, e = 26; for (let i = 0; i < n; i++) { const v = q[i], at = (t: number) => Math.min(1, Math.max(0, (v - t) * e + .5)); let r = st[0][0], G = st[0][1], b = st[0][2]; [.24, .47, .7].forEach((t, j) => { const a = at(t); r += (st[j + 1][0] - r) * a; G += (st[j + 1][1] - G) * a; b += (st[j + 1][2] - b) * a }); p[i * 4] = r; p[i * 4 + 1] = G; p[i * 4 + 2] = b } }
  else if (look === 'line') { const a = blur(L, w, h, M / 900), b = blur(L, w, h, M / 240), sh = blur(L, w, h, M / 150); for (let i = 0; i < n; i++) { const v = Math.tanh(34 * Math.max(0, b[i] - a[i] - .012)); let o = Math.min(1, Math.max(0, v * 1.25)); const x = i % w, y = (i / w) | 0, st = M / 95; if (sh[i] < .22) o = Math.max(o, ((x + y) % st) < st * .3 ? .8 * Math.min(1, (.22 - sh[i]) * 12) : 0); p[i * 4] = dr; p[i * 4 + 1] = dg; p[i * 4 + 2] = db; p[i * 4 + 3] = o * 255 } }
  else { const q = blur(L, w, h, M / 190), o = cv(w, h), G = o.getContext('2d')!, st = M / 74, co = Math.SQRT1_2; G.fillStyle = dark; const N = Math.ceil((w + h) / st); for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) { const x = (i * co - j * co) * st + w / 2, y = (i * co + j * co) * st + h / 2; if (x < 0 || y < 0 || x >= w || y >= h) continue; const at = (y | 0) * w + (x | 0); if (p[at * 4 + 3] < 90) continue; const r = Math.sqrt(1 - q[at]) * st * .69; if (r > st * .07) { G.beginPath(); G.arc(x, y, r, 0, 7); G.fill() } } looks.set(key, o); trim(); return o }
  g.putImageData(d, 0, 0); looks.set(key, c); trim(); return c
}
const trim = () => { while (looks.size > 28) looks.delete(looks.keys().next().value!) }

/** Makes a colour livelier without changing how light it is. */
export const vivid = (h: string, k: number) => { const [r, g, b] = rgb(h), l = .3 * r + .59 * g + .11 * b; return hex(l + (r - l) * k, l + (g - l) * k, l + (b - l) * k) }
export const chroma = (h: string) => { const c = rgb(h); return (Math.max(...c) - Math.min(...c)) / 255 }
/** Five to six colours that really are in the photo, strongest first. */
export function coloursIn(im: CanvasImageSource & { width: number; height: number }): string[] {
  const c = cv(56, 56), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, 56, 56); const p = g.getImageData(0, 0, 56, 56).data, bins = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; const k = ((p[i] >> 5) << 10) | ((p[i + 1] >> 5) << 5) | (p[i + 2] >> 5), b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += p[i]; b[1] += p[i + 1]; b[2] += p[i + 2]; b[3]++; bins.set(k, b) }
  const all = [...bins.values()].map((b) => { const r = b[0] / b[3], q = b[1] / b[3], z = b[2] / b[3], hi = Math.max(r, q, z), lo = Math.min(r, q, z); return { c: [r, q, z], score: Math.sqrt(b[3]) * (.35 + ((hi - lo) / 255) * 2.4) } }).sort((a, b) => b.score - a.score), out: number[][] = []
  for (const a of all) { if (out.every((o) => Math.hypot(o[0] - a.c[0], o[1] - a.c[1], o[2] - a.c[2]) > 62)) out.push(a.c); if (out.length === 6) break }
  return out.map((o) => hex(o[0], o[1], o[2]))
}

type Net = { run(px: Float32Array): Promise<Float32Array>; n: number }
let net: Promise<Net> | null = null
/** Removes the background of a photo. Returns a transparent picture, cropped to the subject. */
export async function cutOut(im: HTMLImageElement): Promise<{ data: string; ratio: number; w: number } | null> {
  const N = await (net ??= import('./cutnet.ts').then((m) => m.load()).catch((e) => { net = null; throw e })), n = N.n, s = cv(n, n), g = s.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(im, 0, 0, n, n)
  const p = g.getImageData(0, 0, n, n).data, x = new Float32Array(n * n * 3); let top = 1; for (let i = 0; i < p.length; i += 4) top = Math.max(top, p[i], p[i + 1], p[i + 2]); for (let i = 0; i < n * n; i++) { x[i * 3] = (p[i * 4] / top - .485) / .229; x[i * 3 + 1] = (p[i * 4 + 1] / top - .456) / .224; x[i * 3 + 2] = (p[i * 4 + 2] / top - .406) / .225 }
  const m = await N.run(x); let lo = 1, hi = 0; for (const v of m) { lo = Math.min(lo, v); hi = Math.max(hi, v) } if (hi < .35) return null; for (let i = 0; i < m.length; i++) m[i] = (m[i] - lo) / (hi - lo)
  // sharpen the outline: a guided filter pulls the soft 320-pixel mask onto the real edges of the photo
  const q = Math.min(1, 1000 / Math.max(im.width, im.height)), w = Math.round(im.width * q), h = Math.round(im.height * q), f = cv(w, h), G = f.getContext('2d', { willReadFrequently: true })!; G.drawImage(im, 0, 0, w, h); const P = G.getImageData(0, 0, w, h).data, I = new Float32Array(w * h), A = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = y * w + X; I[i] = (.3 * P[i * 4] + .59 * P[i * 4 + 1] + .11 * P[i * 4 + 2]) / 255; const u = Math.min(n - 1.001, Math.max(0, (X + .5) * n / w - .5)), v = Math.min(n - 1.001, Math.max(0, (y + .5) * n / h - .5)), a = u | 0, b = v | 0, s1 = u - a, t = v - b; A[i] = (m[b * n + a] * (1 - s1) + m[b * n + a + 1] * s1) * (1 - t) + (m[(b + 1) * n + a] * (1 - s1) + m[(b + 1) * n + a + 1] * s1) * t }
  const R = Math.max(w, h) / 160, mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]), mI = blur(I, w, h, R), mA = blur(A, w, h, R), cII = blur(mul(I, I), w, h, R), cIA = blur(mul(I, A), w, h, R), ka = new Float32Array(w * h), kb = new Float32Array(w * h); for (let i = 0; i < ka.length; i++) { ka[i] = (cIA[i] - mI[i] * mA[i]) / (cII[i] - mI[i] * mI[i] + 6e-4); kb[i] = mA[i] - ka[i] * mI[i] } const ma = blur(ka, w, h, R), mb = blur(kb, w, h, R)
  const mask = cv(w, h), z = mask.getContext('2d')!, D = z.createImageData(w, h); let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0; for (let i = 0; i < ka.length; i++) { let a = ma[i] * I[i] + mb[i]; a = Math.min(1, Math.max(0, (a - .32) / .36)); a = a * a * (3 - 2 * a); D.data[i * 4 + 3] = a * 255; if (a > .5) { const X = i % w, Y = (i / w) | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); area++ } }
  if (area < w * h * .012) return null; z.putImageData(D, 0, 0)
  x0 = Math.max(0, x0 - 3); y0 = Math.max(0, y0 - 3); x1 = Math.min(w, x1 + 4); y1 = Math.min(h, y1 + 4); const big = Math.min(1 / q, 1800 / Math.max(x1 - x0, y1 - y0)), o = cv((x1 - x0) * big, (y1 - y0) * big), O = o.getContext('2d')!; O.imageSmoothingQuality = 'high'; O.drawImage(mask, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height); O.globalCompositeOperation = 'source-in'; O.drawImage(im, x0 / q, y0 / q, (x1 - x0) / q, (y1 - y0) / q, 0, 0, o.width, o.height)
  return { data: o.toDataURL('image/webp', .92), ratio: o.height / o.width, w: o.width }
}
