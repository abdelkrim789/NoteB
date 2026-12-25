import * as THREE from 'three'
import type { BookDesign, El, Side } from '../../shared/types.ts'
import { blockMm, BOARD_MM, CALIPER, PAGES, SIZES } from '../../shared/catalog.ts'
import { elBox, sideSize } from '../art/render.ts'
import { PAPER } from '../art/pages.ts'
import { drawMotif } from '../art/motifs.ts'
import { calm, dispose, metalMat, prop, props, Spring, type Hit, type Model, type Stage } from './stage.ts'
import { loop, rr, slab, strip } from './geo.ts'
import { canvas, edgeMap, normalMap, pageTex, SideTex, tex } from './tex.ts'

const U = 100 // mm in one scene unit
const OVER = 7 // mm the spine cloth folds over each board
export type BookMode = 'closed' | 'explode' | 'open'
interface Part { key: string; g: THREE.Group; inner: THREE.Group; sig: string; home: THREE.Vector3; ex: THREE.Vector3; x: Spring; y: Spring; z: Spring; pop: Spring; bump: Spring; gone: boolean; label: string }
const COVER = { matte: [.6, null, 0], gloss: [.16, null, 0], linen: [.86, 'linen', .55], leather: [.5, 'leather', .5], kraft: [.92, 'paper', .5], velvet: [.96, 'velvet', .6] } as const

export class Book implements Model {
  root = new THREE.Group(); body = new THREE.Group(); parts = new Map<string, Part>(); d!: BookDesign; mode: BookMode = 'closed'
  ex = new Spring(0, 70, 14); open = new Spring(0, 38, 11.5); tilt = new Spring(0, 60, 15); swing = new Spring(0, 60, 2.2)
  sides = {} as Record<Side, SideTex>; W = 1; H = 1; T = .1; tb = .02; spread = 0; onArt?: () => void
  private wake: () => void; private left!: THREE.Group; private right!: THREE.Group; private leaf: { g: THREE.Group; t: Spring; from: number; to: number } | null = null; private openSig = ''; private px: number; private ptex = new Map<string, THREE.Texture>(); private want = 0; private lastYaw = 0
  constructor(d: BookDesign, wake: () => void, opts: { px?: number; intro?: boolean } = {}) {
    this.wake = wake; this.px = opts.px ?? 1400; this.root.add(this.body); this.left = new THREE.Group(); this.right = new THREE.Group(); this.body.add(this.left, this.right); this.left.visible = this.right.visible = false
    this.update(d, !opts.intro)
  }
  get wire() { return this.d.binding === 'wire' }
  private paperT() { return Math.max(.012, blockMm(this.d) / U) }

  private coverMat(side: Side, edge = false) {
    const [rough, nm, ns] = COVER[this.d.cover], t = this.sides[side], inside = side === 'inside'
    const m = new THREE.MeshPhysicalMaterial({ map: t.map, metalnessMap: t.orm, roughnessMap: t.orm, metalness: 1, roughness: 1, envMapIntensity: 1 })
    if (!inside) {
      if (nm) { const n = normalMap(nm).clone(), s = side === 'spine' ? sideSize(this.d, 'spine').w / U : this.W; n.repeat.set(s / .3, this.H / .3); n.needsUpdate = true; m.normalMap = n; m.normalScale.setScalar(ns) }
      if (this.d.cover === 'gloss') { m.clearcoat = 1; m.clearcoatRoughness = .06 }
      if (this.d.cover === 'velvet') { m.sheen = 1; m.sheenRoughness = .38; m.sheenColor = new THREE.Color(this.d.sides[side].color).lerp(new THREE.Color('#fff'), .45) }
      if (this.d.cover === 'matte') { m.sheen = .25; m.sheenRoughness = .7 }
    }
    void edge; void rough; return m
  }
  private holes() { if (!this.wire) return []; const p = .0847, n = Math.floor((this.H - .12) / p); return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p) }
  private cloth(c: string, nm = 'linen', rep = 6) { const n = normalMap(nm).clone(); n.repeat.set(rep, rep); n.needsUpdate = true; return new THREE.MeshPhysicalMaterial({ color: c, roughness: .72, normalMap: n, normalScale: new THREE.Vector2(.35, .35), sheen: .5, sheenRoughness: .5, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#fff'), .3) }) }

  /** Makes the model match a design. Parts that are new drop in, parts that are gone fly out, the rest stay. */
  update(d: BookDesign, still = false) {
    const first = !this.d, old = this.d; this.d = d; const s = SIZES[d.size]; this.W = s.w / U; this.H = s.h / U; this.tb = BOARD_MM[d.binding] / U; const pt = this.paperT(); this.T = pt + this.tb * 2
    const geo = [d.size, d.binding, d.cornersShape].join()
    const spW = Math.round(sideSize(d, 'spine').w)
    for (const side of ['front', 'back', 'spine', 'inside'] as Side[]) { const need = !this.sides[side] || old?.size !== d.size || (side === 'spine' && Math.round(sideSize(old!, 'spine').w) !== spW); if (need) { this.sides[side]?.dispose(); this.sides[side] = new SideTex(d, side, side === 'inside' ? this.px * .6 : this.px) } }
    const dirtyArt = (side: Side) => first || !old || old.cover !== d.cover || old.size !== d.size || (side === 'spine' && Math.round(sideSize(old, 'spine').w) !== spW) || JSON.stringify([old.sides[side], old.els.filter((e) => e.side === side)]) !== JSON.stringify([d.sides[side], d.els.filter((e) => e.side === side)])
    for (const side of ['front', 'back', 'spine', 'inside'] as Side[]) if (dirtyArt(side)) this.paint(side)

    const ro = d.cornersShape === 'round' ? .085 : .012, W = this.W, H = this.H, tb = this.tb, x0 = this.wire ? 0 : OVER / U - .012, h = this.holes(), hs = h.length ? { holes: h, holeX: .05, hole: .042 } : {}
    const seen = new Set<string>(); const T = this.T, zb = -T / 2
    const part = (key: string, sig: string, home: [number, number, number], label: string, make: (g: THREE.Group) => void) => {
      seen.add(key); let p = this.parts.get(key)
      if (!p) { const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); g.userData.key = key; this.body.add(g); p = { key, g, inner, sig: '', home: new THREE.Vector3(), ex: new THREE.Vector3(), x: new Spring(home[0]), y: new Spring(home[1]), z: new Spring(home[2]), pop: new Spring(still || calm ? 1 : 0, 90, 12), bump: new Spring(0, 160, 11), gone: false, label }; p.pop.to(1); this.parts.set(key, p) }
      else if (p.gone) { p.gone = false; p.pop.to(1) }
      p.label = label; p.home.set(...home)
      if (p.sig !== sig) { if (p.sig && !still) p.bump.vel += 2.2; for (const c of [...p.inner.children]) { p.inner.remove(c); dispose(c) } make(p.inner); p.sig = sig; p.inner.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true } }) }
    }
    const coverSig = [geo, d.cover, d.cover === 'velvet' ? d.sides.front.color + d.sides.back.color + d.sides.spine.color : '', d.extras.corners, props.size > 0].join()
    const boardAt = (g: THREE.Group, top: boolean) => {
      const geo2 = slab(W, H, tb, { ro, ri: this.wire ? ro * .6 : 0, bevel: this.wire ? .005 : .008, ...hs, shape: x0 ? rr(x0, -H / 2, W, H / 2, 0, ro) : undefined })
      if (!top) { const uv = geo2.getAttribute('uv'), P = geo2.getAttribute('position'); for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - P.getX(i) / W); for (let i = geo2.groups[0].start, e = i + geo2.groups[0].count; i < e; i++) { const j = geo2.index!.getX(i); uv.setX(j, P.getX(j) / W) } }
      const out = this.coverMat(top ? 'front' : 'back'), ins = this.coverMat('inside'); const m = new THREE.Mesh(geo2, top ? [out, ins, out] : [ins, out, out]); m.userData.side = top ? 'front' : 'back'; g.add(m)
      if (d.extras.corners) for (const sy of [1, -1]) { const e = .007, L = .24, r = Math.max(ro, .012) + e, s2 = new THREE.Shape(); s2.moveTo(W - L, H / 2 + e); s2.lineTo(W + e - r, H / 2 + e); s2.absarc(W + e - r, H / 2 + e - r, r, Math.PI / 2, 0, true); s2.lineTo(W + e, H / 2 - L); s2.quadraticCurveTo(W - L * .28, H / 2 - L * .28, W - L, H / 2 + e); const cg = slab(1, 1, tb + .016, { shape: s2, bevel: .006, seg: 14 }); const c = new THREE.Mesh(cg, metalMat(d.extras.corners)); c.position.z = -.008; if (sy < 0) { c.scale.y = -1; (c.material as THREE.Material).side = THREE.DoubleSide } g.add(c) }
    }
    part('back', 'b' + coverSig, [0, 0, zb], 'Back cover', (g) => boardAt(g, false))
    part('front', 'f' + coverSig, [0, 0, T / 2 - tb], 'Front cover', (g) => boardAt(g, true))
    if (!this.wire) part('spine', ['sp', coverSig, spW].join(), [0, 0, 0], 'Spine', (g) => {
      // section across the spine: over the back board, down a groove, round the back, up onto the front board
      const o = OVER / U, z = T / 2, pts: THREE.Vector2[] = [], bulge = Math.min(.05, .012 + T * .16), lift = .0035
      const half: [number, number][] = [[o + .004, z + lift], [o - .008, z + lift], [o - .022, z - .006], [o - .036, z - .01], [o - .048, z - .003], [.012, z + .001], [-.004, z - .006]]
      half.forEach((p) => pts.push(new THREE.Vector2(...p))); for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; pts.push(new THREE.Vector2(-.006 - Math.sin(a) * bulge, Math.cos(a) * (z - .008))) } half.slice().reverse().forEach((p) => pts.push(new THREE.Vector2(p[0], -p[1])))
      const crv = new THREE.SplineCurve(pts).getSpacedPoints(80), pos: number[] = [], uv: number[] = [], ix: number[] = [], hh = H / 2 - .001; crv.forEach((p, i) => { pos.push(p.x, -hh, p.y, p.x, hh, p.y); const u = 1 - i / 80; uv.push(u, 0, u, 1) }); for (let i = 0; i < 80; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); const m = this.coverMat('spine'); m.side = THREE.DoubleSide; const me = new THREE.Mesh(q, m); me.userData.side = 'spine'; g.add(me)
      for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(.016, Math.max(.01, pt - .03), 4, 10), this.cloth(d.extras.ribbon ?? d.sides.spine.color)); b.rotation.x = Math.PI / 2; b.scale.set(.8, 1, 1); b.position.set(.018, s * (H / 2 - .036), 0); g.add(b) }
    })
    else part('spine', ['w', d.wire, geo, Math.round(T * 200)].join(), [0, 0, 0], 'Wire binding', (g) => { const R = T / 2 * 1.16 + .045, cx = .05 - Math.sqrt(R * R - T * T / 4), t = new THREE.TorusGeometry(R, .0085, 10, 40); t.rotateX(Math.PI / 2); const im = new THREE.InstancedMesh(t, metalMat(d.wire), h.length * 2), M = new THREE.Matrix4(); h.forEach((y, i) => { im.setMatrixAt(i * 2, M.makeTranslation(cx, y - .012, 0)); im.setMatrixAt(i * 2 + 1, M.makeTranslation(cx, y + .012, 0)) }); g.add(im) })

    // page sections, last one at the bottom
    let z = zb + tb; const px = this.wire ? .012 : .01, pr = Math.max(0, ro - .02), edge = d.extras.edges ?? PAPER[d.paper.tone]
    for (const sec of [...d.sections].reverse()) {
      const th = (sec.pages / 2) * CALIPER[d.paper.gsm] / U, name = PAGES[sec.type].name
      part('sec:' + sec.id, [geo, sec.type, sec.pages, d.paper.gsm, d.paper.tone, d.accent, d.lang, edge].join(), [0, 0, z], `${name}, ${sec.pages} pages`, (g) => {
        const w = W - .035, hh = H - .06, geo3 = slab(w, hh, th, { shape: rr(px, -hh / 2, w, hh / 2, 0, pr), bevel: 0, edgeUv: 1 / (256 * .0042), ...hs })
        const top = this.page(sec.type, true), side = new THREE.MeshStandardMaterial({ map: edgeMap(edge), roughness: d.extras.edges ? .4 : .9 })
        g.add(new THREE.Mesh(geo3, [new THREE.MeshStandardMaterial({ map: top, roughness: .93 }), new THREE.MeshStandardMaterial({ color: PAPER[d.paper.tone], roughness: .93 }), side]))
      }); z += th
    }
    const x = d.extras
    if (x.pocket) part('pocket', [geo, JSON.stringify(d.sides.inside.color)].join(), [0, 0, zb + tb + .002], 'Back pocket', (g) => { const w = W - .1, hh = H * .56, s2 = new THREE.Shape(); s2.moveTo(.06, -H / 2 + .05); s2.lineTo(w, -H / 2 + .05); s2.lineTo(w, -H / 2 + .05 + hh * .82); s2.quadraticCurveTo(w * .5, -H / 2 + .05 + hh * .98, .06, -H / 2 + .05 + hh); s2.closePath(); const c = new THREE.Color(d.sides.inside.color).lerp(new THREE.Color('#fff'), .25); g.add(new THREE.Mesh(slab(W, H, .007, { shape: s2, bevel: .002 }), new THREE.MeshStandardMaterial({ color: c, roughness: .85 }))); const st = new THREE.Mesh(slab(W, H, .002, { shape: rr(.075, -H / 2 + .062, w - .013, -H / 2 + .075, .004, .004) }), new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(.75), roughness: .9 })); st.position.z = .007; g.add(st) })
    if (x.stickers) part('stickers', [geo, d.accent].join(), [0, 0, zb + tb + (x.pocket ? .01 : .003)], 'Sticker sheet', (g) => { const w = W - .16, hh = H - .3, c = canvas(420, 420 * hh / w), q = c.getContext('2d')!; q.fillStyle = '#fffdfb'; q.fillRect(0, 0, c.width, c.height); const ids = ['heart', 'star', 'daisy', 'sun', 'cherry', 'cloud', 'butterfly', 'lemon', 'smile', 'moon', 'bloom', 'mushroom', 'crown', 'eye', 'leaf'], cols = [d.accent, '#ffb03a', '#e4344f', '#0f5e78', '#f59ab5', '#2f6b4f'], cw = c.width / 3, n = Math.floor(c.height / cw); for (let i = 0; i < n * 3; i++) { const cx = (i % 3 + .5) * cw, cy = (Math.floor(i / 3) + .5) * c.height / n; q.save(); q.translate(cx, cy); q.shadowColor = 'rgba(60,20,30,.35)'; q.shadowBlur = 5; for (let a = 0; a < 12; a++) { q.save(); q.translate(Math.cos(a / 2) * 6, Math.sin(a / 2) * 6); drawMotif(q, ids[i % ids.length], cw * .36, '#fff', '#fff'); q.restore(); q.shadowColor = 'transparent' } drawMotif(q, ids[i % ids.length], cw * .36, cols[i % cols.length], '#fff0c9'); q.restore() } const m = new THREE.MeshPhysicalMaterial({ map: tex(c), roughness: .3, clearcoat: .6 }); g.add(new THREE.Mesh(slab(W, H, .003, { shape: rr(.08, -hh / 2, .08 + w, hh / 2, .03, .03) }), [m, m, m])); const uv = (g.children[0] as THREE.Mesh).geometry.getAttribute('uv'), P = (g.children[0] as THREE.Mesh).geometry.getAttribute('position'); for (let i = 0; i < uv.count; i++) uv.setXY(i, (P.getX(i) - .08) / w, P.getY(i) / hh + .5) })
    const topSec = d.sections[0] ? T / 2 - tb - (d.sections[0].pages / 2) * CALIPER[d.paper.gsm] / U : 0
    const tail = .34, rx = this.wire ? .2 : .3
    if (x.ribbon) part('ribbon', [geo, x.ribbon].join(), [0, 0, topSec], 'Ribbon bookmark', (g) => { const p: [number, number, number][] = [], y0 = H / 2 - .035; for (let i = 0; i <= 10; i++) p.push([rx, y0 - (H - .05) * (i / 10), 0]); for (let i = 1; i <= 14; i++) { const t = i / 14; p.push([rx + Math.sin(t * 2.2) * .035, y0 - (H - .05) - tail * t, Math.sin(t * Math.PI * 1.15) * .05]) } g.add(new THREE.Mesh(strip(p, .055, .005, .035), this.cloth(x.ribbon!, 'linen', 1))) })
    if (x.elastic) part('elastic', [geo, x.elastic, Math.round(T * 200)].join(), [W - .2, 0, 0], 'Elastic band', (g) => { const m = this.cloth(x.elastic!, 'canvas', 9); g.add(new THREE.Mesh(loop(H + .004, T + .004, .062, .009), m)) })
    if (x.charm) part('charm', [geo, x.charm.shape, x.charm.metal, d.accent, !!x.ribbon, props.size > 0].join(), [rx + (x.ribbon ? .03 : 0), -H / 2 - (x.ribbon ? tail - .06 : .02), topSec + (x.ribbon ? .03 : 0)], 'Charm', (g) => { const c = prop('charm_' + x.charm!.shape, { metal: metalMat(x.charm!.metal), enamel: new THREE.MeshPhysicalMaterial({ color: d.accent, roughness: .18, clearcoat: 1, clearcoatRoughness: .08 }) }); c.scale.setScalar(1.25); c.position.y = -.12; g.add(c); const cord = new THREE.Mesh(new THREE.TorusGeometry(.062, .0055, 8, 32), metalMat(x.charm!.metal)); cord.scale.y = 1.15; cord.position.y = -.058; g.add(cord); if (!x.ribbon) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3, 8), this.cloth('#2a2022')); b.position.y = .14; g.add(b) } })
    if (x.pen) part('pen', [geo, x.pen, props.size > 0].join(), [W + .055, .05, 0], 'Pen and loop', (g) => { const p = prop('pen', { metal: metalMat(x.corners ?? (this.wire ? d.wire : 'gold')), body: new THREE.MeshPhysicalMaterial({ color: x.pen!, roughness: .28, metalness: .25, clearcoat: .8 }) }); p.rotation.set(-Math.PI / 2, 0, 0); p.rotateZ(-.7); const k = Math.min(1, (H - .25) / 1.44); p.scale.setScalar(Math.max(.72, k)); g.add(p); const l = new THREE.Mesh(new THREE.TorusGeometry(.047, .008, 10, 32), this.cloth(x.elastic ?? d.sides.spine.color)); l.scale.z = 9; l.rotation.x = Math.PI / 2; l.position.y = .16; g.add(l); const tab = new THREE.Mesh(new THREE.BoxGeometry(.13, .14, .008), this.cloth(x.elastic ?? d.sides.spine.color)); tab.position.set(-.085, .16, -.03); g.add(tab) })
    for (const p of this.parts.values()) if (!seen.has(p.key) && !p.gone) { p.gone = true; if (still) p.pop.set(0); else p.pop.to(0) }
    this.layout(); if (first || still) for (const p of this.parts.values()) this.snap(p)
    const os = [geo, pt, JSON.stringify(d.sections), d.accent, d.lang, JSON.stringify(d.paper), d.extras.edges].join(); if (os !== this.openSig) { this.openSig = os; if (this.mode === 'open') this.buildOpen() }
    this.wake()
  }
  private snap(p: Part) { p.x.set(p.x.t); p.y.set(p.y.t); p.z.set(p.z.t) }
  paint(side: Side) { const [rough] = COVER[this.d.cover]; this.sides[side].draw(this.d, side === 'inside' ? .9 : rough, () => { this.paint(side); this.wake(); this.onArt?.() }) }
  private page(type: string, right: boolean) { const k = [type, right, this.d.size, this.d.paper.tone, this.d.accent, this.d.lang].join(); let t = this.ptex.get(k); if (!t) { if (this.ptex.size > 24) { const f = this.ptex.keys().next().value!; this.ptex.get(f)!.dispose(); this.ptex.delete(f) } t = pageTex(this.d, type, right, this.px * .75); this.ptex.set(k, t) } return t }

  setMode(m: BookMode) { if (m === this.mode) return; this.mode = m; this.ex.to(m === 'explode' ? 1 : 0); this.open.to(m === 'open' ? 1 : 0); if (m === 'open') this.buildOpen(); this.layout(); this.wake() }
  /** Heights of the floating layers when the book is pulled apart. */
  /** Inside a gift box the charm lies on the cover instead of hanging below it. */
  tuck = false
  get layers() { const o: string[] = ['back']; if (this.d.extras.pocket) o.push('pocket'); if (this.d.extras.stickers) o.push('stickers'); for (const s of [...this.d.sections].reverse()) o.push('sec:' + s.id); if (this.d.extras.ribbon) o.splice(Math.max(1, o.length - 1), 0, 'ribbon'); o.push('front'); return o }
  get exH() { return Math.min(3.1, .55 * this.H / 2.1 * (this.layers.length - 1) + .35) }
  private layout() {
    const L = this.layers, gap = this.exH / Math.max(1, L.length - 1), W = this.W, H = this.H, e = this.mode === 'explode'
    for (const p of this.parts.values()) {
      const i = L.indexOf(p.key); if (i >= 0) p.ex.set(0, 0, -this.exH / 2 + i * gap); else if (p.key === 'spine') p.ex.set(-.42, 0, 0); else if (p.key === 'elastic') p.ex.set(W + .3, 0, 0); else if (p.key === 'pen') p.ex.set(W + .62, .1, this.exH * .12); else if (p.key === 'charm') p.ex.set(p.home.x + .05, -H / 2 - .42, this.exH * .1)
      if (p.key === 'ribbon') p.ex.x = 0
      const q = e ? p.ex : p.home; p.x.to(q.x); p.y.to(q.y); p.z.to(q.z)
    }
  }
  /** Size on screen for the current state, to frame the camera. */
  get size(): { w: number; h: number; c: [number, number, number] } {
    if (this.mode === 'explode') { const side = (this.d.extras.elastic ? .4 : 0) + (this.d.extras.pen ? .35 : 0); return { w: this.W + 1.1 + side, h: this.exH + this.H * .62, c: [0, 0, 0] } }
    if (this.mode === 'open') return { w: this.W * 2 + .25, h: this.H * 1.02, c: [0, 0, 0] }
    const t = (this.d.extras.charm ? .5 : this.d.extras.ribbon ? .3 : 0); return { w: this.W + (this.d.extras.pen ? .35 : .1), h: this.H + t, c: [0, -t / 2, 0] }
  }

  /* ----- open book ----- */
  get spreads() { const n = this.d.sections.length; return n * 2 + 1 }
  private frac(s: number) { return Math.min(1, Math.max(0, s / (this.spreads - 1))) }
  pagesAt(s: number): [string | null, string | null] { const S = this.d.sections; const at = (i: number) => (i < 0 || i >= S.length * 2 ? null : S[Math.floor(i / 2)].type); return [at(s - 1), at(s)] }
  sectionAt(s: number) { return this.d.sections[Math.min(this.d.sections.length - 1, Math.floor(s / 2))] }
  private buildOpen() {
    for (const [g, isR] of [[this.left, false], [this.right, true]] as const) {
      for (const c of [...g.children]) { g.remove(c); dispose(c) }
      const f = isR ? 1 - this.frac(this.spread) : this.frac(this.spread), th = this.paperT() * f; if (f <= 0.001) continue
      const w = this.W - .035, hh = this.H - .06, dip = Math.min(.045, th * .5), n = 28, prof = (x: number) => th - dip * Math.exp(-x / .09) + Math.sin(Math.min(1, x / w) * Math.PI) * .006, s = new THREE.Shape(); s.moveTo(.004, 0); s.lineTo(w, 0); for (let i = n; i >= 0; i--) { const x = .004 + (w - .004) * (i / n); s.lineTo(x, prof(x)) }
      const b = new THREE.ExtrudeGeometry(s, { depth: hh, bevelEnabled: false }); b.rotateX(Math.PI / 2); b.translate(0, hh / 2, 0); const P = b.getAttribute('position'), uv = b.getAttribute('uv'); for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + P.getY(i)) * 2, P.getZ(i) / (256 * .0042)); if (!isR) flipX(b)
      const em = new THREE.MeshStandardMaterial({ map: edgeMap(this.d.extras.edges ?? PAPER[this.d.paper.tone]), roughness: .85 }); g.add(new THREE.Mesh(b, em))
      const pg = new THREE.PlaneGeometry(w, hh, n, 1), q = pg.getAttribute('position'); for (let i = 0; i < q.count; i++) { const x = q.getX(i) + w / 2; q.setX(i, isR ? x : -x); q.setZ(i, prof(x) + .0015) } const u = pg.getAttribute('uv'); if (!isR) { for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); pg.index!.array.reverse() } pg.computeVertexNormals()
      const t = this.pagesAt(this.spread)[isR ? 1 : 0]; const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: t ? this.page(t, isR) : null, color: t ? '#fff' : PAPER[this.d.paper.tone], roughness: .93 })); m.userData.page = isR ? 'right' : 'left'; g.add(m); g.traverse((o) => { o.castShadow = o.receiveShadow = true }); g.userData.key = isR ? 'pages' : 'pages'
    }
    this.wake()
  }
  /** Turns one or more leaves with a real paper bend. */
  goto(s: number) {
    s = Math.max(0, Math.min(this.spreads - 1, s)); this.want = s; if (s === this.spread || this.leaf) return
    if (this.mode !== 'open' || calm) { this.spread = s; this.buildOpen(); return }
    const from = this.spread, fwd = s > from, a = fwd ? from : s, b = fwd ? s : from, w = this.W - .035, hh = this.H - .06, g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, hh, 26, 1), P = this.pagesAt(a)[1], Q = this.pagesAt(b)[0]
    const m = (t: string | null, r: boolean, side: THREE.Side) => { const x = t ? this.page(t, r) : null; let map = x; if (x && !r) { map = x.clone(); map.wrapS = THREE.RepeatWrapping; map.repeat.x = -1; map.offset.x = 1; map.needsUpdate = true } return new THREE.MeshStandardMaterial({ map, color: x ? '#fff' : PAPER[this.d.paper.tone], roughness: .93, side }) }
    g.add(new THREE.Mesh(geo, m(P, true, THREE.FrontSide)), new THREE.Mesh(geo, m(Q, false, THREE.BackSide))); g.children.forEach((c) => { c.castShadow = true; (c as THREE.Mesh).frustumCulled = false }); this.body.add(g)
    this.leaf = { g, t: new Spring(fwd ? 0 : 1, 26, 10.4), from: a, to: b }; this.leaf.t.to(fwd ? 1 : 0); this.spread = s
    // the page underneath is already the next one
    this.buildOpen(); this.wake()
  }
  private bend(dt: number) {
    const l = this.leaf; if (!l) return false; l.t.tick(dt); const t = Math.min(1, Math.max(0, l.t.v)), geo = (l.g.children[0] as THREE.Mesh).geometry, P = geo.getAttribute('position'), n = 26, w = this.W - .035, du = w / n, pt = this.paperT(), z0 = -this.T / 2 + this.tb + pt * (1 - this.frac(l.from)) * (1 - t) + pt * this.frac(l.to) * t + .004
    let x = 0, z = 0; const lag = .55, sm = (q: number) => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q) }
    for (let i = 0; i <= n; i++) { for (const r of [0, 1]) P.setXYZ(r * (n + 1) + i, x, r ? -(this.H - .06) / 2 : (this.H - .06) / 2, z0 + z); const a = Math.PI * sm(t * (1 + lag) - lag * (1 - i / n)); x += Math.cos(a) * du; z += Math.sin(a) * du }
    P.needsUpdate = true; geo.computeVertexNormals()
    if (Math.abs(l.t.v - l.t.t) < .004) { this.body.remove(l.g); dispose(l.g); this.leaf = null; if (this.want !== this.spread) this.goto(this.want) }
    return true
  }

  tick(dt: number, st?: Stage) {
    let go = false; const T = this.T; for (const s of [this.ex, this.open, this.tilt, this.swing]) go = s.tick(dt) || go
    const o = Math.min(1.02, Math.max(0, this.open.v)), opened = o > .012
    this.left.visible = this.right.visible = opened; this.left.position.z = this.right.position.z = -T / 2 + this.tb; if (this.left.visible) this.left.visible = o > .5
    for (const p of [...this.parts.values()]) {
      for (const s of [p.x, p.y, p.z, p.pop, p.bump]) go = s.tick(dt) || go
      const a = p.pop.v, far = 1 - a, g = p.g; g.position.set(p.x.v, p.y.v, p.z.v)
      if (p.gone) { g.position.z += far * .8; g.position.x += far * far * 2.4; g.rotation.y = far * .9 } else { g.position.z += Math.max(-.02, far) * 2.2; g.rotation.y = 0 }
      const c = p.key.startsWith('sec:'), k = Math.max(.001, p.gone ? 1 - far * .7 : Math.min(1, .5 + a * .5)); g.scale.setScalar(k * (1 + p.bump.v * .25)); g.visible = a > .015
      if (p.gone && a < .02) { this.body.remove(g); dispose(g); this.parts.delete(p.key); continue }
      if (opened) {
        if (c) g.visible = false
        if (p.key === 'front') { g.position.z = (T / 2 - this.tb) * (1 - o) + (-T / 2 + this.tb) * o; g.rotation.y = -Math.PI * o }
        else if (p.key === 'spine' && !this.wire) { g.scale.z = 1 - o * .92; g.position.z = (-T / 2 + .006) * o; g.scale.x = 1 - o * .4 }
        else if (p.key === 'elastic') { g.scale.z = 1 - .85 * o; g.position.z = -T / 2 * o - .012 * o }
        else if (p.key === 'pocket' || p.key === 'stickers') g.visible = this.frac(this.spread) > .98 || o < .2
        else if (p.key === 'ribbon' || p.key === 'charm') { g.position.x -= o * (this.wire ? .02 : .27); g.position.z = p.z.v * (1 - o) + o * (-T / 2 + this.tb + this.paperT() * (1 - this.frac(this.spread)) + .012) }
      }
      if (p.key === 'charm') p.inner.rotation.z = this.swing.v
      if (p.key === 'charm' && this.tuck) { g.position.set(-this.W / 2 + .5, this.H / 2 - .4, T / 2 + .05); p.inner.rotation.z = .5 }
    }
    go = this.bend(dt) || go
    if (st) { const dy = st.yaw.v - this.lastYaw; this.lastYaw = st.yaw.v; if (Math.abs(dy) < .5) this.swing.vel += dy * 5 }
    const cx = -this.W / 2 * (1 - o); this.body.position.set(cx, 0, 0); this.root.rotation.x = this.tilt.v
    return go
  }
  /** Where each part's name tag points, in world space. */
  anchors() { const out: { key: string; label: string; p: THREE.Vector3 }[] = []; for (const p of this.parts.values()) { if (p.gone) continue; const v = p.key === 'spine' ? new THREE.Vector3(0, -this.H * .2, 0) : p.key === 'elastic' ? new THREE.Vector3(.03, -this.H / 2, 0) : p.key === 'pen' ? new THREE.Vector3(0, -.4, 0) : p.key === 'charm' ? new THREE.Vector3(0, -.25, 0) : p.key === 'ribbon' ? new THREE.Vector3(.3, -this.H / 2 - .3, 0) : new THREE.Vector3(this.W, -this.H * .32, 0); out.push({ key: p.key, label: p.label, p: p.g.localToWorld(v) }) } return out }

  /* ----- touching things on the cover ----- */
  /** Which side and where (0..1) a hit landed. */
  sideAt(h: Hit | null): { side: Side; x: number; y: number } | null { if (!h?.uv) return null; const s = h.object.userData.side as Side | undefined; if (!s) return null; const loc = h.object.worldToLocal(h.point.clone()); if (s === 'spine') return { side: 'spine', x: h.uv.x, y: 1 - h.uv.y }; const outer = s === 'front' ? loc.z > this.tb * .5 : loc.z < this.tb * .5, u = loc.x / this.W, y = .5 - loc.y / this.H; return outer ? { side: s, x: s === 'front' ? u : 1 - u, y } : { side: 'inside', x: s === 'front' ? 1 - u : u, y } }
  elAt(p: { side: Side; x: number; y: number }): El | null { const { w, h } = sideSize(this.d, p.side), c = this.sides[p.side].c.getContext('2d')!; for (const e of [...this.d.els].reverse()) { if (e.side !== p.side) continue; const b = elBox(c, e, w), dx = (p.x - e.x) * w, dy = (p.y - e.y) * h, a = -(e.rot * Math.PI) / 180, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a), pad = 3; if (Math.abs(X) < b.w / 2 + pad && Math.abs(Y) < b.h / 2 + pad) return e } return null }
  /** World position of a point on a side. */
  world(side: Side, x: number, y: number) { const key = side === 'inside' ? 'front' : side, p = this.parts.get(key)!; if (side === 'spine') return p.g.localToWorld(new THREE.Vector3(-.045, (.5 - y) * this.H, (x - .5) * sideSize(this.d, 'spine').w / U)); const lx = side === 'front' ? x : 1 - x; return p.g.localToWorld(new THREE.Vector3(lx * this.W, (.5 - y) * this.H, side === 'front' ? this.tb + .002 : -.002)) }
  corners(e: El) { const { w, h } = sideSize(this.d, e.side), b = elBox(this.sides[e.side].c.getContext('2d')!, e, w), a = (e.rot * Math.PI) / 180, P = 2; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const X = i * (b.w / 2 + P), Y = j * (b.h / 2 + P); return this.world(e.side, e.x + (X * Math.cos(a) - Y * Math.sin(a)) / w, e.y + (X * Math.sin(a) + Y * Math.cos(a)) / h) }) }
  dispose() { dispose(this.root); Object.values(this.sides).forEach((s) => s.dispose()); this.ptex.forEach((t) => t.dispose()) }
}
function flipX(g: THREE.BufferGeometry) { const P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) P.setX(i, -P.getX(i)); if (g.index) g.index.array.reverse(); else { for (const n of ['position', 'normal', 'uv']) { const A = g.getAttribute(n) as THREE.BufferAttribute, s = A.itemSize; for (let i = 0; i < A.count; i += 3) for (let k = 0; k < s; k++) { const a = A.array[i * s + k]; A.array[i * s + k] = A.array[(i + 2) * s + k]; A.array[(i + 2) * s + k] = a } } } g.computeVertexNormals() }
