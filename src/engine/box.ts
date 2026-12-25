import * as THREE from 'three'
import type { BookDesign } from '../../shared/types.ts'
import { lum } from '../art/render.ts'
import { Book } from './book.ts'
import { slab } from './geo.ts'
import { calm, dispose, prop, props, Spring, type Model, type Stage } from './stage.ts'
import { canvas, normalMap, tex } from './tex.ts'

/** The gift box: books drop in, a card goes on top, the lid lands and the ribbon ties itself. */
export class Box implements Model {
  root = new THREE.Group(); base = new THREE.Group(); lid = new THREE.Group(); tie = new THREE.Group(); note = new THREE.Group(); paper = new THREE.Group()
  shut = new Spring(0, 42, 11); knot = new Spring(0, 120, 11); drop = new Spring(0, 80, 13); books = new Map<string, { b: Book; in: Spring; x: Spring; y: Spring; z: Spring; gone: boolean; g: THREE.Group }>()
  W = 3.9; D = 2.75; H = .85; private sig = ''; private nsig = ''; closed = false
  constructor(private wake: () => void) { this.root.add(this.base, this.lid, this.tie, this.note, this.paper) }
  private mat(c: string) { const n = normalMap('linen').clone(); n.repeat.set(9, 7); n.needsUpdate = true; return new THREE.MeshPhysicalMaterial({ color: c, roughness: .72, normalMap: n, normalScale: new THREE.Vector2(.28, .28), sheen: .25, sheenRoughness: .6, sheenColor: new THREE.Color(c), side: THREE.DoubleSide }) }
  style(color: string, ribbon: string, note: string, to: string) {
    const s = [color, ribbon, props.size > 0].join(); if (s !== this.sig) {
      this.sig = s; for (const g of [this.base, this.lid, this.tie, this.paper]) for (const c of [...g.children]) { g.remove(c); dispose(c) }
      const { W, D, H } = this, wall = (g: THREE.Group, w: number, d: number, h: number, y0: number, floorY: number, m: THREE.Material) => { const t = .045; const add = (a: number, b: number, c: number, x: number, y: number, z: number) => { const geo = slab(a, c, b, { bevel: .008 }), me = new THREE.Mesh(geo, m); me.rotation.x = -Math.PI / 2; me.position.set(x - a / 2, y - b / 2, z); me.castShadow = me.receiveShadow = true; g.add(me) }; add(w, h, t, 0, y0 + h / 2, d / 2 - t / 2); add(w, h, t, 0, y0 + h / 2, -d / 2 + t / 2); add(t, h, d - t * 2, -w / 2 + t / 2, y0 + h / 2, 0); add(t, h, d - t * 2, w / 2 - t / 2, y0 + h / 2, 0); add(w, t, d, 0, floorY, 0) }
      wall(this.base, W, D, H, 0, .022, this.mat(color)); wall(this.lid, W + .1, D + .1, .34, -.34, -.022, this.mat(color))
      const silk = () => new THREE.MeshPhysicalMaterial({ color: ribbon, roughness: .34, sheen: 1, sheenRoughness: .3, sheenColor: new THREE.Color(ribbon).lerp(new THREE.Color('#fff'), .5), side: THREE.DoubleSide }); const band = (w: number, d: number, h: number, x: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), silk()); b.position.set(x, -h / 2 + .008, z); b.castShadow = b.receiveShadow = true; this.tie.add(b) }
      band(.2, D + .13, H + .04, -W * .2, 0); band(W + .13, .2, H + .038, 0, 0); const bow = prop('bow', { silk: silk() }); bow.rotation.set(-Math.PI / 2, 0, .35); bow.scale.setScalar(1.55); bow.position.set(-W * .2, .01, 0); this.tie.add(bow)
      const tis = new THREE.PlaneGeometry(W - .1, D - .1, 60, 44), P = tis.getAttribute('position'); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), e = Math.max(Math.abs(x) / (W / 2), Math.abs(y) / (D / 2)); P.setZ(i, .09 + Math.pow(e, 7) * .42 + (Math.sin(x * 9 + y * 4) * .02 + Math.sin(y * 13 - x * 3) * .018 + Math.sin(x * 23 + y * 17) * .008)) } tis.computeVertexNormals(); const tm = new THREE.Mesh(tis, new THREE.MeshPhysicalMaterial({ color: lum(color) > .75 ? '#ffd6df' : '#fff6f3', roughness: .85, side: THREE.DoubleSide })); tm.rotation.x = -Math.PI / 2; tm.receiveShadow = tm.castShadow = true; this.paper.add(tm)
    }
    const k = [note, to, color, props.size > 0].join('|'); if (k !== this.nsig) { this.nsig = k; for (const c of [...this.note.children]) { this.note.remove(c); dispose(c) } const c = canvas(640, 420), q = c.getContext('2d')!; q.fillStyle = '#fffaf4'; q.fillRect(0, 0, 640, 420); q.strokeStyle = color; q.lineWidth = 3; q.strokeRect(18, 18, 604, 384); q.fillStyle = '#4a1024'; q.textAlign = 'left'; q.font = '400 38px "Young Serif"'; q.fillText(to ? to.slice(0, 26) : '', 46, 78); let px = 50; const wrap = () => { q.font = `400 ${px}px "Caveat"`; const o: string[] = []; for (const pa of note.split('\n')) { let l = ''; for (const w of pa.split(' ')) { const t = l ? l + ' ' + w : w; if (q.measureText(t).width > 540 && l) { o.push(l); l = w } else l = t } o.push(l) } return o }; let ls = wrap(); while (ls.length * px * .95 > 270 && px > 20) { px -= 4; ls = wrap() } ls.forEach((l, i) => q.fillText(l, 46, 130 + i * px * .95)); const m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: .85 }); const card = new THREE.Mesh(slab(1.32, .87, .012, { ro: .03, ri: .03 }), m); card.rotation.x = -Math.PI / 2; card.position.set(-.66, 0, 0); card.castShadow = card.receiveShadow = true; this.note.add(card); const seal = prop('seal', { wax: new THREE.MeshPhysicalMaterial({ color: '#8f1231', roughness: .28, clearcoat: .5 }) }); seal.rotation.x = -Math.PI / 2; seal.position.set(.55, .012, .31); seal.scale.setScalar(1.15); this.note.add(seal) }
    this.note.userData.key = 'note'; this.lid.userData.key = 'lid'; this.wake()
  }
  setBooks(list: { id: string; design: BookDesign }[]) {
    const ids = new Set(list.map((l) => l.id)); for (const [k, v] of this.books) if (!ids.has(k)) { v.gone = true; v.in.to(0) }
    let y = .2; const n = list.length
    list.forEach((l, i) => { let e = this.books.get(l.id); if (!e || e.gone) { if (e) { this.root.remove(e.g); e.b.dispose() } const b = new Book(l.design, this.wake, { px: 700 }), g = new THREE.Group(); g.add(b.root); g.userData.key = 'book:' + l.id; b.tilt.set(-Math.PI / 2); b.tuck = true; this.root.add(g); e = { b, g, in: new Spring(calm ? 1 : 0, 60, 11), x: new Spring(0), y: new Spring(0), z: new Spring(0), gone: false }; e.in.to(1); this.books.set(l.id, e) }
      const b = e.b, two = n >= 2 && b.W < 1.7, x = two ? (i % 2 ? .92 : -.92) : 0, lay = two ? Math.floor(i / 2) : i; e.x.to(x); e.z.to(b.d.extras.ribbon ? -.08 : 0); e.y.to((two ? .2 + lay * (b.T + .02) : y) + b.T / 2); if (!two) y += b.T + .02; const scale = Math.min(1, (this.D - .25) / (b.H + (b.d.extras.ribbon ? .2 : 0)), 1.85 / b.W); e.g.scale.setScalar(scale) }); this.wake()
  }
  close(v: boolean) { this.closed = v; this.shut.to(v ? 1 : 0); if (!v) this.knot.to(0); this.drop.to(1); this.wake() }
  get size(): { w: number; h: number; c: [number, number, number] } { return this.closed ? { w: this.W + .5, h: 3.1, c: [0, .45, 0] } : { w: this.W + .6, h: 4.4, c: [0, .55, -.5] } }
  tick(dt: number, st?: Stage) {
    let go = this.shut.tick(dt); go = this.knot.tick(dt) || go; go = this.drop.tick(dt) || go; const s = this.shut.v; if (this.closed && s > .985 && this.knot.t === 0) { this.knot.to(1); go = true }
    const c = Math.min(1, Math.max(0, s)), arc = Math.sin(c * Math.PI); this.lid.position.set(0, .34 * (1 - c) + (this.H + .03) * c + arc * 1.5, -(this.D * 1.0) * (1 - c)); this.lid.rotation.x = -(1 - c) * 1.12; if (c < .02) this.lid.position.y = .95
    else if (c < 1) this.lid.position.y = .95 * (1 - c) + (this.H + .03) * c + arc * 1.3
    this.lid.position.y = Math.max(this.lid.position.y, s > .9 ? this.H + .02 : 0); this.tie.visible = this.knot.v > .02; const k = this.knot.v; this.tie.position.y = this.H + .035; this.tie.scale.set(1, 1, 1); this.tie.children.forEach((x, i) => { i < 2 ? x.scale.set(1, 1, 1) : x.scale.setScalar(Math.max(.01, 1.55 * k)) })
    let top = .22; for (const [id, e] of [...this.books]) { for (const q of [e.in, e.x, e.y, e.z]) go = q.tick(dt) || go; go = e.b.tick(dt, st) || go; const f = 1 - e.in.v; e.g.position.set(e.x.v, e.y.v + Math.max(-.02, f) * 3.2, e.z.v); e.g.rotation.z = f * .5; e.g.rotation.y = f * .7; if (!e.gone) top = Math.max(top, e.y.t + e.b.T / 2); if (e.gone && e.in.v < .02) { this.root.remove(e.g); e.b.dispose(); this.books.delete(id) } }
    this.note.position.set(.62, top + .03 + (1 - this.drop.v) * 2, .62); this.note.rotation.y = .16; if (this.drop.t === 0) { this.drop.to(1); go = true } return go
  }
  dispose() { for (const e of this.books.values()) e.b.dispose(); dispose(this.root) }
}
