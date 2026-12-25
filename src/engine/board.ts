import * as THREE from 'three'
import type { BoardDesign, BoardItem } from '../../shared/types.ts'
import { BOARD_SIZES } from '../../shared/catalog.ts'
import { drawMotif } from '../art/motifs.ts'
import { drawPage } from '../art/pages.ts'
import { drawInk } from '../art/ink.ts'
import { lum, pic, second, stickerEdge } from '../art/render.ts'
import { calm, dispose, metalMat, prop, props, Spring, type Hit, type Model } from './stage.ts'
import { canvas, corkMap, normalMap, tex, woodMap } from './tex.ts'
import { slab } from './geo.ts'

const U = 100
export const boardDims = (d: BoardDesign) => { const s = BOARD_SIZES[d.size]; return d.orient === 'portrait' ? { w: s.w / U, h: s.h / U } : { w: s.h / U, h: s.w / U } }
interface It { g: THREE.Group; inner: THREE.Group; sig: string; pop: Spring; x: Spring; y: Spring; z: Spring; r: Spring; s: Spring; gone: boolean; i: BoardItem; bulbs?: THREE.Mesh[] }
/** Real size of each piece in scene units (1 = 10 cm), before the client's own scaling. */
export function itemSize(i: BoardItem, bw = 6): [number, number] { switch (i.type) { case 'photo': { const r = i.ratio ?? 1, k = Math.sqrt(1 / r); return i.src && i.look === 'cut' ? [1.15 * k, 1.15 * k * r] : i.src && i.look === 'plain' ? [k, k * r] : [1, 1.18] } case 'draw': { const r = i.ink?.ratio ?? 1, k = Math.sqrt(1 / r); return [.9 * k, .9 * k * r] } case 'quote': return [1.25, .88]; case 'note': return [.76, .76]; case 'word': return [Math.max(.6, .27 * (i.text ?? '').length), .5]; case 'tape': return [1.1, .15]; case 'pin': return [.14, .14]; case 'lights': return [bw * .94, .55]; case 'calendar': return [1.3, 1.7]; case 'sprig': return [.42, 1.2]; case 'clip': return [.26, .16]; default: return [.6, .6] } }
const font = (i: BoardItem, px: number) => `${/Variable/.test(i.font ?? '') ? 800 : 400} ${px}px "${i.font ?? 'Young Serif'}", serif`

export class Board implements Model {
  root = new THREE.Group(); d!: BoardDesign; items = new Map<string, It>(); ex = new Spring(0, 70, 14); mode: 'closed' | 'explode' = 'closed'; lift: string | null = null
  private base = new Map<string, { g: THREE.Group; sig: string; ez: number; bump: Spring }>(); private on = 0; sharp = 1
  constructor(d: BoardDesign, private wake: () => void) { this.update(d, true) }
  get dims() { return boardDims(this.d) }
  get size(): { w: number; h: number; c: [number, number, number] } { const { w, h } = this.dims; return this.mode === 'explode' ? { w: w * 1.35 + .8, h: h * 1.35, c: [0, 0, 0] } : { w: w + .35, h: h + .35, c: [0, 0, 0] } }
  setMode(m: 'closed' | 'explode') { this.mode = m; this.ex.to(m === 'explode' ? 1 : 0); this.wake() }
  update(d: BoardDesign, still = false) {
    this.d = d; const { w, h } = this.dims
    const layer = (key: string, sig: string, ez: number, make: (g: THREE.Group) => void) => { let b = this.base.get(key); if (!b) { b = { g: new THREE.Group(), sig: '', ez, bump: new Spring(0, 160, 11) }; b.g.userData.key = key; this.root.add(b.g); this.base.set(key, b) } b.ez = ez; if (b.sig !== sig) { if (b.sig && !still) b.bump.vel += 1.2; for (const c of [...b.g.children]) { b.g.remove(c); dispose(c) } make(b.g); b.sig = sig; b.g.traverse((o) => { o.castShadow = o.receiveShadow = true }) } }
    const sz = w + 'x' + h
    layer('backing', sz, -1.1, (g) => { const m = new THREE.MeshStandardMaterial({ color: '#b08a62', roughness: .9 }); const b = new THREE.Mesh(slab(w, h, .06, { bevel: .004 }), m); b.position.set(-w / 2, 0, -.1); g.add(b); for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.TorusGeometry(.08, .012, 10, 24), metalMat('gold')); k.position.set(s * w * .3, h * .36, -.12); g.add(k) } })
    layer('surface', [sz, d.surface, d.color].join(), -.35, (g) => {
      const k = d.surface, n = normalMap(k === 'cork' ? 'cork' : k === 'felt' ? 'felt' : k).clone(), rp = k === 'cork' ? .9 : k === 'felt' ? .5 : .42; n.repeat.set(w / rp, h / rp); n.needsUpdate = true
      const m = new THREE.MeshPhysicalMaterial({ color: k === 'cork' ? '#fff' : d.color, roughness: .95, normalMap: n, normalScale: new THREE.Vector2(.9, .9) }); if (k === 'cork') { const c = corkMap().clone(); c.repeat.set(w / 1.6, h / 1.6); c.needsUpdate = true; m.map = c; m.color.set('#fff') } else if (k === 'felt') { m.sheen = 1; m.sheenRoughness = .6; m.sheenColor = new THREE.Color(d.color).lerp(new THREE.Color('#fff'), .35) }
      const b = new THREE.Mesh(slab(w, h, .05, { bevel: 0 }), m); b.position.set(-w / 2, 0, -.05); g.add(b)
    })
    layer('frame', [sz, d.frame].join(), .75, (g) => {
      const f = .17, dp = .24, wood = d.frame === 'oak' || d.frame === 'walnut'
      const mk = (len: number) => { let m: THREE.MeshPhysicalMaterial; if (wood) { const t = woodMap(d.frame as 'oak').clone(); t.repeat.set(len / 5, 1); t.needsUpdate = true; m = new THREE.MeshPhysicalMaterial({ map: t, roughness: .5, clearcoat: .15 }) } else if (d.frame === 'brass') m = metalMat('gold'); else m = new THREE.MeshPhysicalMaterial({ color: d.frame === 'white' ? '#f8f5f3' : '#1d1a1c', roughness: .38, clearcoat: .3 }); return m }
      const bar = (len: number, rot: number, x: number, y: number) => { // mitred moulding: profile swept with 45° ends
        const prof: [number, number][] = [[0, -.12], [0, .05], [.02, .075], [.05, .085], [f - .03, dp - .13], [f - .008, dp - .135], [f, dp - .15], [f, -.12]]; const pos: number[] = [], uv: number[] = []; const L = len / 2
        for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length], q = [[-L - a[0], a[0], a[1]], [L + a[0], a[0], a[1]], [L + b[0], b[0], b[1]], [-L - b[0], b[0], b[1]]], id = [0, 1, 2, 0, 2, 3]; for (const j of id) { pos.push(...q[j]); uv.push(q[j][0] / 5 + .5, (j < 2 ? i : i + 1) / prof.length) } }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.computeVertexNormals(); const m = mk(5); m.side = THREE.DoubleSide; const me = new THREE.Mesh(ge, m); me.rotation.z = rot; me.position.set(x, y, 0); g.add(me)
      }
      bar(w, 0, 0, h / 2); bar(w, Math.PI, 0, -h / 2); bar(h, Math.PI / 2, -w / 2, 0); bar(h, -Math.PI / 2, w / 2, 0)
    })
    const seen = new Set<string>()
    d.items.forEach((i, n) => {
      seen.add(i.id); let t = this.items.get(i.id); const X = (i.x - .5) * w, Y = (.5 - i.y) * h, Z = .004 + n * .0045
      if (!t) { const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); g.userData.key = 'item:' + i.id; this.root.add(g); t = { g, inner, sig: '', pop: new Spring(still || calm ? 1 : 0, 110, 13), x: new Spring(X, 190, 24), y: new Spring(Y, 190, 24), z: new Spring(Z), r: new Spring(i.rot, 170, 20), s: new Spring(i.scale, 170, 20), gone: false, i }; t.pop.to(1); this.items.set(i.id, t) }
      t.gone = false; t.i = i; t.x.to(X); t.y.to(Y); t.z.to(Z); t.r.to(i.rot); t.s.to(i.scale); if (still) { t.x.set(X); t.y.set(Y); t.z.set(Z); t.r.set(i.rot); t.s.set(i.scale) }
      const sig = JSON.stringify([i.type, i.color, i.text, i.font, i.motif, i.src?.length, i.src?.slice(-40), i.look, i.ratio, i.ink, i.type === 'lights' ? w : 0, props.size > 0]); if (sig !== t.sig) { t.sig = sig; this.draw(t, w) }
    })
    for (const [k, t] of this.items) if (!seen.has(k) && !t.gone) { t.gone = true; if (still) { this.root.remove(t.g); dispose(t.g); this.items.delete(k) } else t.pop.to(0) }
    this.wake()
  }
  private draw(t: It, bw: number) {
    for (const c of [...t.inner.children]) { t.inner.remove(c); dispose(c) } t.bulbs = undefined
    const i = t.i, [w, h] = itemSize(i, bw), g = t.inner, ink = lum(i.color) > .55 ? '#3b1020' : '#ffffff'
    const sheet = (c: HTMLCanvasElement, curl: number, clear = false, rough = .7) => { const p = new THREE.PlaneGeometry(w, h, 10, 10), P = p.getAttribute('position'); for (let j = 0; j < P.count; j++) { const y = P.getY(j) / h, x = P.getX(j) / w; P.setZ(j, .01 + Math.pow(Math.max(0, .5 - y), 3) * curl + Math.abs(x * x * x) * curl * .5) } p.computeVertexNormals(); const m = new THREE.Mesh(p, new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: rough, transparent: clear, alphaTest: clear ? .35 : 0, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m); return m }
    const R = 260, cv = canvas(w * R * this.sharp, h * R * this.sharp), q = cv.getContext('2d')!, W = w * R, H = h * R; q.scale(this.sharp, this.sharp)
    if (i.type === 'photo' && i.src && i.look === 'cut') { const im = pic(i.src, () => { t.sig = ''; this.update(this.d) }); if (im) { const m = W * .035, e = stickerEdge(im, '#fffdfa'); q.drawImage(e.c, 0, 0, W, H); q.drawImage(im, m, m, W - m * 2, H - m * 2) } sheet(cv, .06, true, .4) }
    else if (i.type === 'photo' && i.src && i.look === 'plain') { q.fillStyle = '#fffdfa'; q.fillRect(0, 0, W, H); const m = W * .03, im = pic(i.src, () => { t.sig = ''; this.update(this.d) }); if (im) { q.save(); q.beginPath(); q.rect(m, m, W - m * 2, H - m * 2); q.clip(); const k = Math.max((W - m * 2) / im.width, (H - m * 2) / im.height); q.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); q.restore() } sheet(cv, .16, false, .35) }
    else if (i.type === 'draw' && i.ink) { const m = W * .05, ink2 = i.ink; q.translate(W / 2, H / 2); const wide = { ...ink2, s: ink2.s.map((s) => ({ ...s, b: s.b === 'marker' ? 'pen' as const : s.b, w: s.w + 62, c: '#fffdfa' })) }; drawInk(q, wide, W - m * 2, '#fffdfa'); drawInk(q, ink2, W - m * 2); sheet(cv, .05, true, .4) }
    else if (i.type === 'photo') { q.fillStyle = '#fffdfa'; q.fillRect(0, 0, W, H); const a = W * .07, b = W - a * 2, im = i.src ? pic(i.src, () => { t.sig = ''; this.update(this.d) }) : null; q.save(); q.beginPath(); q.rect(a, a, b, b); q.clip(); if (im) { const k = Math.max(b / im.width, b / im.height); q.drawImage(im, a + (b - im.width * k) / 2, a + (b - im.height * k) / 2, im.width * k, im.height * k) } else { q.fillStyle = i.color; q.fillRect(a, a, b, b); q.translate(W / 2, a + b / 2); drawMotif(q, i.motif ?? 'mountain', b * .36, second(i.color), ink === '#ffffff' ? '#ffb03a' : '#ffffff') } q.restore(); q.fillStyle = '#4a4246'; q.textAlign = 'center'; q.font = font({ ...i, font: 'Caveat' }, W * .115); q.fillText(i.text ?? '', W / 2, H - W * .075); sheet(cv, .16, false, .35) }
    else if (i.type === 'quote') { q.fillStyle = i.color; q.fillRect(0, 0, W, H); q.strokeStyle = ink; q.lineWidth = 2; q.globalAlpha = .5; q.strokeRect(14, 14, W - 28, H - 28); q.globalAlpha = 1; q.fillStyle = ink; q.textAlign = 'center'; q.textBaseline = 'middle'; fitText(q, i, i.text ?? '', W - 56, H - 50, W, H); sheet(cv, .1) }
    else if (i.type === 'note') { q.fillStyle = i.color; q.fillRect(0, 0, W, H); const gr = q.createLinearGradient(0, 0, 0, H * .3); gr.addColorStop(0, 'rgba(0,0,0,.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(0, 0, W, H); q.fillStyle = ink; q.textAlign = 'center'; q.textBaseline = 'middle'; fitText(q, { ...i, font: i.font ?? 'Caveat' }, i.text ?? '', W - 26, H - 26, W, H); sheet(cv, 1.0) }
    else if (i.type === 'word') { q.textAlign = 'center'; q.textBaseline = 'middle'; let px = H * .72; q.font = font(i, px); const m = q.measureText(i.text ?? '').width; if (m > W * .9) { px *= W * .9 / m; q.font = font(i, px) } q.lineJoin = 'round'; q.lineWidth = px * .24; q.strokeStyle = '#fffdfa'; q.strokeText(i.text ?? '', W / 2, H * .53); q.fillStyle = i.color; q.fillText(i.text ?? '', W / 2, H * .53); sheet(cv, .03, true) }
    else if (i.type === 'motif') { q.translate(W / 2, H / 2); for (let a = 0; a < 16; a++) { q.save(); q.translate(Math.cos(a / 16 * 6.283) * W * .045, Math.sin(a / 16 * 6.283) * W * .045); drawMotif(q, i.motif ?? 'star', W * .41, '#fffdfa', '#fffdfa'); q.restore() } drawMotif(q, i.motif ?? 'star', W * .41, i.color, second(i.color)); sheet(cv, .05, true, .4) }
    else if (i.type === 'tape') { q.globalAlpha = .88; q.fillStyle = i.color; q.beginPath(); for (let y = 0; y <= H; y += H / 6) q.lineTo((Math.round(y / (H / 6)) % 2) * 5, y); for (let y = H; y >= 0; y -= H / 6) q.lineTo(W - (Math.round(y / (H / 6)) % 2) * 5, y); q.closePath(); q.fill(); q.clip(); q.globalAlpha = .55; q.fillStyle = '#fff'; const st = i.id.charCodeAt(0) % 3; for (let x = 0; x < W + H; x += H * .55) { if (st === 0) { q.beginPath(); q.arc(x, H / 2, H * .13, 0, 7); q.fill() } else if (st === 1) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x + H * .2, 0); q.lineTo(x - H * .5, H); q.lineTo(x - H * .7, H); q.fill() } else q.fillRect(x, 0, H * .14, H) } const m = sheet(cv, 0, true, .6); (m.material as THREE.MeshPhysicalMaterial).alphaTest = .02; m.castShadow = false }
    else if (i.type === 'calendar') { const k = H / 210; q.scale(k, k); q.fillStyle = '#fffdfa'; q.fillRect(0, 0, 200, 220); drawPage(q, 'monthly', W / k, 210, i.color, 'white', true); sheet(cv, .3) }
    else if (i.type === 'pin') { const p = prop('pin', { enamel: new THREE.MeshPhysicalMaterial({ color: i.color, roughness: .15, clearcoat: 1 }), metal: metalMat('silver') }); p.rotation.set(.35, .25, 0); p.scale.setScalar(1.35); g.add(p) }
    else if (i.type === 'clip') { const p = prop('clip', { metal: metalMat('gold') }); p.rotation.x = -Math.PI / 2; p.position.z = .05; g.add(p) }
    else if (i.type === 'sprig') { const p = prop('sprig', { dry: new THREE.MeshStandardMaterial({ color: i.color, roughness: .9, side: THREE.DoubleSide }) }); p.rotation.x = -Math.PI / 2; p.position.set(0, -.6, .05); p.scale.setScalar(1.25); g.add(p) }
    else if (i.type === 'lights') { const n = Math.max(7, Math.round(w / .52)), drop = (x: number) => { const s = ((x / w + .5) * 3) % 1; return -.34 * 4 * s * (1 - s) }, pts: THREE.Vector3[] = []; for (let a = 0; a <= 60; a++) { const x = (a / 60 - .5) * w * .999; pts.push(new THREE.Vector3(x, .2 + drop(x), .09)) } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .009, 6), new THREE.MeshStandardMaterial({ color: '#3a2c22', roughness: .6 }))); t.bulbs = []; const glow = glowTex(); for (let a = 0; a < n; a++) { const x = ((a + .5) / n - .5) * w, c = new THREE.Color(i.color), p = prop('bulb', { glow: new THREE.MeshStandardMaterial({ color: '#fff2d8', emissive: c, emissiveIntensity: 1.6, roughness: .2 }), metal: metalMat('gold') }); p.rotation.x = -Math.PI / 2; p.position.set(x, .195 + drop(x), .09); p.scale.setScalar(1.15); g.add(p); const s = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: glow.clone(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .33 })); (s.material.map as THREE.Texture).needsUpdate = true; s.userData.ghost = true; s.position.set(x, .1 + drop(x), .055); g.add(s); t.bulbs.push(s) } }
  }
  /** A piece's artwork at print size, for the workshop. */
  art(id: string, dpi: number) { const t = this.items.get(id); if (!t) return null; const [w] = itemSize(t.i, this.dims.w); this.sharp = (dpi / 2.54) * 10 * t.i.scale / 260; this.draw(t, this.dims.w); let c: HTMLCanvasElement | null = null; t.inner.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined; if (!c && m?.map?.image) c = m.map.image as HTMLCanvasElement }); this.sharp = 1; return c ? { c: c as HTMLCanvasElement, mm: w * 100 * t.i.scale } : null }
  tick(dt: number) {
    let go = this.ex.tick(dt); const e = this.ex.v; for (const b of this.base.values()) { go = b.bump.tick(dt) || go; b.g.position.z = b.ez * e; b.g.scale.setScalar(1 + b.bump.v * .06) }
    this.on += dt
    for (const [k, t] of [...this.items]) { for (const s of [t.pop, t.x, t.y, t.z, t.r, t.s]) go = s.tick(dt) || go; const a = t.pop.v, f = 1 - a; t.g.position.set(t.x.v + (t.gone ? f * f * 1.5 : 0), t.y.v - (t.gone ? f * f * 3 : 0), t.z.v + e * 1.6 + Math.max(-.03, f) * 2 + (this.lift === k ? .16 : 0)); t.g.rotation.z = (-t.r.v * Math.PI) / 180 + (t.gone ? f * 1.4 : f * .5); t.g.scale.setScalar(t.s.v * (t.gone ? 1 - f * .5 : 1)); t.g.visible = a > .01; if (t.gone && a < .02) { this.root.remove(t.g); dispose(t.g); this.items.delete(k) } }
    return go
  }
  at(h: Hit | null) { return h?.key?.startsWith('item:') ? h.key.slice(5) : null }
  /** Where a ray meets the board, 0..1. */
  plane(rc: THREE.Raycaster, z = .05) { const p = new THREE.Vector3(), { w, h } = this.dims; const ok = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), p); return ok ? { x: p.x / w + .5, y: .5 - p.y / h } : null }
  corners(i: BoardItem) { const { w, h } = this.dims, [a, b] = itemSize(i, w), r = (i.rot * Math.PI) / 180, s = i.scale, P = .05; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => { const X = m * (a * s / 2 + P), Y = n * (b * s / 2 + P); return new THREE.Vector3((i.x - .5) * w + X * Math.cos(r) - Y * Math.sin(r), (.5 - i.y) * h - (X * Math.sin(r) + Y * Math.cos(r)), .05) }) }
  anchors() { const { w, h } = this.dims, L: Record<string, string> = { frame: 'Frame', surface: 'Surface', backing: 'Backing and hooks' }; return [...this.base].map(([k, b], n) => ({ key: k, label: L[k], p: b.g.localToWorld(new THREE.Vector3(w / 2, -h * (.05 + .18 * n), 0)) })) }
  dispose() { dispose(this.root) }
}
let gt: THREE.Texture | null = null
function glowTex() { if (gt) return gt; const c = canvas(128, 128), q = c.getContext('2d')!, g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); return (gt = tex(c)) }
function fitText(q: CanvasRenderingContext2D, i: BoardItem, s: string, w: number, h: number, W: number, H: number) { for (let px = 90; px > 12; px -= 4) { q.font = font(i, px); const ls: string[] = []; for (const para of s.split('\n')) { let l = ''; for (const word of para.split(' ')) { const t = l ? l + ' ' + word : word; if (q.measureText(t).width > w && l) { ls.push(l); l = word } else l = t } ls.push(l) } if (ls.length * px * 1.1 <= h && ls.every((l) => q.measureText(l).width <= w)) { ls.forEach((l, n) => q.fillText(l, W / 2, H / 2 + (n - (ls.length - 1) / 2) * px * 1.1)); return } } }
