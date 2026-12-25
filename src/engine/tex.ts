import * as THREE from 'three'
import type { BoardDesign, BookDesign, Section, Side } from '../../shared/types.ts'
import { drawSide, sideSize } from '../art/render.ts'
import { drawPage } from '../art/pages.ts'
import { rng } from '../art/patterns.ts'

/** Surface textures are computed here, not downloaded: weave, grain, cork, wood, paper edges. */
const cache = new Map<string, THREE.Texture>()
const N = 256
function heightField(kind: string): Float32Array {
  const r = rng(kind.length * 77 + kind.charCodeAt(0)), H = new Float32Array(N * N)
  const lat = (n: number) => { const g = new Float32Array(n * n).map(() => r()); return (x: number, y: number) => { const fx = x * n / N, fy = y * n / N, x0 = Math.floor(fx), y0 = Math.floor(fy); const s = (t: number) => t * t * (3 - 2 * t), u = s(fx - x0), v = s(fy - y0), q = (a: number, b: number) => g[((b + n) % n) * n + ((a + n) % n)]; return (q(x0, y0) * (1 - u) + q(x0 + 1, y0) * u) * (1 - v) + (q(x0, y0 + 1) * (1 - u) + q(x0 + 1, y0 + 1) * u) * v } }
  if (kind === 'linen' || kind === 'canvas') {
    const T = kind === 'linen' ? 8 : 16, a = lat(32), b = lat(64)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const cx = Math.floor(x / T), cy = Math.floor(y / T), over = (cx + cy) & 1, u = (x % T) / T - .5, v = (y % T) / T - .5; H[y * N + x] = (over ? Math.cos(u * 2.7) * (.72 + .28 * Math.cos(v * 5)) : Math.cos(v * 2.7) * (.72 + .28 * Math.cos(u * 5))) * .8 + a(x, y * .3) * .22 + b(x, y) * .16 }
  } else if (kind === 'leather') {
    const G = 20, pts: number[][] = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([(i + .15 + r() * .7) * N / G, (j + .15 + r() * .7) * N / G]); const n = lat(64), c = N / G
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let d1 = 1e9, d2 = 1e9; const gi = Math.floor(x / c), gj = Math.floor(y / c); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = pts[((gj + j + G) % G) * G + ((gi + i + G) % G)]; const dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y), q = Math.hypot(Math.min(dx, N - dx), Math.min(dy, N - dy)); if (q < d1) { d2 = d1; d1 = q } else if (q < d2) d2 = q } H[y * N + x] = Math.min(1, (d2 - d1) / 4) * .8 + n(x, y) * .2 }
  } else if (kind === 'cork') {
    const a = lat(16), b = lat(48), c = lat(110); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = a(x, y) * .3 + b(x, y) * .5 + c(x, y) * .5
  } else if (kind === 'felt' || kind === 'velvet') {
    const a = lat(40), b = lat(128); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = a(x, y) * .35 + b(x, y) * .65
  } else { const a = lat(24), b = lat(90); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = a(x, y) * .3 + b(x, y) * .35 }
  return H
}
const STRENGTH: Record<string, number> = { linen: 1.6, canvas: 1.7, leather: 2.2, cork: 1.6, felt: 1.1, velvet: .7, paper: .35 }
export function normalMap(kind: string) {
  const k = 'n:' + kind; if (cache.has(k)) return cache.get(k)!
  const H = heightField(kind), px = new Uint8Array(N * N * 4), s = STRENGTH[kind] ?? 1
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a: number, b: number) => H[((b + N) % N) * N + ((a + N) % N)]; const dx = (g(x - 1, y) - g(x + 1, y)) * s, dy = (g(x, y - 1) - g(x, y + 1)) * s, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4; px[i] = (dx / l * .5 + .5) * 255; px[i + 1] = (dy / l * .5 + .5) * 255; px[i + 2] = (1 / l * .5 + .5) * 255; px[i + 3] = 255 }
  const t = new THREE.DataTexture(px, N, N); return keep(k, rep(t))
}
function rep(t: THREE.Texture) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t }
const keep = (k: string, t: THREE.Texture) => { cache.set(k, t); return t }
export function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c }
export function tex(c: HTMLCanvasElement, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

export function corkMap() { const k = 'cork'; if (cache.has(k)) return cache.get(k)!; const c = canvas(512, 512), g = c.getContext('2d')!, r = rng(3); g.fillStyle = '#c79a66'; g.fillRect(0, 0, 512, 512); const cols = ['#b5834e', '#d8b07c', '#a6723f', '#e0bd8c', '#8d5c30', '#cfa470']; for (let i = 0; i < 5200; i++) { const x = r() * 512, y = r() * 512, s = 1 + r() * r() * 8; g.fillStyle = cols[Math.floor(r() * (r() < .12 ? 5 : 6))]; g.globalAlpha = .35 + r() * .5; for (const ox of [0, 512, -512]) for (const oy of [0, 512, -512]) { if (x + ox < -9 || x + ox > 521 || y + oy < -9 || y + oy > 521) continue; g.beginPath(); g.ellipse(x + ox, y + oy, s, s * (.4 + (i % 7) * .08), i, 0, 7); g.fill() } } const t = tex(c); return keep(k, rep(t)) }
export function woodMap(kind: 'oak' | 'walnut') { const k = 'w:' + kind; if (cache.has(k)) return cache.get(k)!; const c = canvas(1024, 128), g = c.getContext('2d')!, r = rng(kind.length); const [b, d, l] = kind === 'oak' ? ['#c99a63', '#9c6b39', '#e3bd8b'] : ['#6b4329', '#3d2314', '#8d5f3e']; g.fillStyle = b; g.fillRect(0, 0, 1024, 128); for (let i = 0; i < 210; i++) { const y = r() * 128, a = 1 + r() * 4, f = 2 * Math.PI * (1 + Math.floor(r() * 3)) / 1024, p = r() * 7; g.strokeStyle = r() < .6 ? d : l; g.globalAlpha = .08 + r() * .3; g.lineWidth = .4 + r() * 1.6; g.beginPath(); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * f + p) * a); g.stroke() } for (let i = 0; i < 700; i++) { g.strokeStyle = d; g.globalAlpha = .25 * r(); g.lineWidth = .7; const x = r() * 1024, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + r() * 26, y + r()); g.stroke() } return keep(k, rep(tex(c))) }
/** the fine lines you see on the side of a stack of paper */
export function edgeMap(color: string) { const k = 'e:' + color; if (cache.has(k)) return cache.get(k)!; const c = canvas(64, 256), g = c.getContext('2d')!, r = rng(5); g.fillStyle = color; g.fillRect(0, 0, 64, 256); for (let y = 0; y < 256; y += 1) { g.fillStyle = r() < .6 ? '#5b3b30' : '#ffffff'; g.globalAlpha = .04 + r() * .17; g.fillRect(0, y, 64, 1) } return keep(k, rep(tex(c))) }
export function kraftMap() { const k = 'kraft'; if (cache.has(k)) return cache.get(k)!; const c = canvas(512, 512), g = c.getContext('2d')!, r = rng(12); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { g.strokeStyle = r() < .6 ? '#8a6238' : '#fff'; g.globalAlpha = .1 + r() * .25; g.lineWidth = .5 + r(); const x = r() * 512, y = r() * 512, a = r() * 7, l = 3 + r() * 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() } return keep(k, rep(tex(c))) }

/** Colour and shine maps for one printed side. Redrawn in place as the client edits. */
export class SideTex {
  c: HTMLCanvasElement; m: HTMLCanvasElement; map: THREE.CanvasTexture; orm: THREE.CanvasTexture; k: number
  constructor(public d: BookDesign, public side: Side, px: number) {
    const s = sideSize(d, side); this.k = px / s.h
    this.c = canvas(s.w * this.k, px); this.m = canvas(s.w * this.k / 2, px / 2); this.map = tex(this.c); this.orm = tex(this.m, false)
  }
  draw(d: BookDesign, rough: number, onPic?: () => void) {
    this.d = d; const g = this.c.getContext('2d')!, q = this.m.getContext('2d')!
    g.setTransform(this.k, 0, 0, this.k, 0, 0); g.clearRect(0, 0, 9999, 9999); drawSide(g, d, this.side, 'ink', onPic)
    if (d.cover === 'kraft' && this.side !== 'inside') { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(kraftMap().image as CanvasImageSource, 0, 0, this.c.width, this.c.width); g.drawImage(kraftMap().image as CanvasImageSource, 0, this.c.width, this.c.width, this.c.width); g.globalCompositeOperation = 'source-over' }
    // green = roughness, blue = metal
    q.setTransform(this.k / 2, 0, 0, this.k / 2, 0, 0); drawSide(q, d, this.side, 'mask')
    const w = this.m.width, h = this.m.height; q.setTransform(1, 0, 0, 1, 0, 0)
    const hasFoil = d.els.some((e) => e.side === this.side && e.finish !== 'print')
    if (hasFoil) { const im = q.getImageData(0, 0, w, h), p = im.data; for (let i = 0; i < p.length; i += 4) { const f = p[i] / 255; p[i] = 255; p[i + 1] = (rough * (1 - f) + .2 * f) * 255; p[i + 2] = f * 150 } q.putImageData(im, 0, 0) }
    else { q.fillStyle = `rgb(255,${Math.round(rough * 255)},0)`; q.fillRect(0, 0, w, h) }
    this.map.needsUpdate = this.orm.needsUpdate = true
  }
  dispose() { this.map.dispose(); this.orm.dispose() }
}
export function pageTex(d: BookDesign, sec: Section, right: boolean, px = 900, onPic?: () => void) {
  const s = sideSize(d, 'front'), k = px / s.h, c = canvas(s.w * k, px), g = c.getContext('2d')!
  g.scale(k, k); drawPage(g, sec.type, s.w, s.h, d.accent, d.paper.tone, right, true, 2, d.lang, sec.page, onPic)
  const e = g.createLinearGradient(right ? 0 : s.w, 0, right ? s.w * .16 : s.w * .84, 0); e.addColorStop(0, 'rgba(60,30,35,.2)'); e.addColorStop(1, 'rgba(60,30,35,0)'); g.fillStyle = e; g.fillRect(0, 0, s.w, s.h)
  return tex(c)
}
export type { BoardDesign }
