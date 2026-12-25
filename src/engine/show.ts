import * as THREE from 'three'
import type { BookDesign, Design, Side } from '../../shared/types.ts'
import { Board } from './board.ts'
import { Book } from './book.ts'
import { loadProps, Stage } from './stage.ts'

export type View = 'closed' | 'explode' | 'open' | Side | 'face'
/** One design on one stage, with the camera moves that go with each view. */
export class Show {
  stage: Stage; model: Book | Board | null = null; view: View = 'closed'; intro: boolean; pad = 1.14; private lab?: { box: HTMLElement; svg: SVGSVGElement; els: Map<string, HTMLButtonElement>; pick: (k: string) => void; say: (s: string) => string }
  constructor(el: HTMLElement | null, opts: { size?: [number, number]; interactive?: boolean; wheel?: boolean; intro?: boolean } = {}) { this.stage = new Stage(el, opts.size, opts); this.intro = !!opts.intro; if (el) { new ResizeObserver(() => { if (!this.stage.dead) this.frame() }).observe(el) } this.stage.onFrame.push(() => this.tags()); loadProps().then(() => { if (!this.stage.dead && this.model) this.model.update(this.model.d as any, true) }).catch(() => {}) }
  get book() { return this.model instanceof Book ? this.model : null }
  get board() { return this.model instanceof Board ? this.model : null }
  set(d: Design, still = false) {
    const isB = d.kind === 'board', had = this.model
    if (!had || isB !== had instanceof Board) { if (had) this.stage.remove(had); const w = () => this.stage.wake(); this.model = isB ? new Board(d, w) : new Book(d as BookDesign, w, { intro: this.intro, px: this.stage.el && this.stage.w < 600 ? 1200 : 1500 }); this.stage.add(this.model); this.stage.shadowBox(isB ? 6.5 : 3.6); this.apply(true); this.frame(true) }
    else { const a = JSON.stringify(had.size); this.model!.update(d as any, still); if (JSON.stringify(had.size) !== a || this.view === 'explode') this.frame() }
  }
  go(v: View) { this.view = v; this.apply(); this.frame(); this.aim() }
  private apply(snap = false) {
    const m = this.model; if (!m) return; const v = this.view
    if (m instanceof Board) { m.setMode(v === 'explode' ? 'explode' : 'closed'); return }
    m.setMode(v === 'explode' ? 'explode' : v === 'open' || v === 'inside' ? 'open' : 'closed'); if (v === 'inside' && m.spread) { m.spread = 0; m.goto(0) }
    m.tilt.to(v === 'explode' ? -Math.PI / 2 : v === 'open' ? -1.05 : 0); if (snap) m.tilt.set(m.tilt.t); if (snap) this.aim(true)
  }
  aim(snap = false) { const v = this.view, s = this.stage, b = this.model instanceof Board; if (b) s.look(v === 'explode' ? -.75 : v === 'face' ? 0 : -.28, v === 'explode' ? .3 : v === 'face' ? 0 : .1); else { const a: Record<string, [number, number]> = { closed: [-.5, .16], explode: [.55, .4], open: [0, .1], front: [0, 0], back: [Math.PI, 0], spine: [-Math.PI / 2, 0], inside: [0, 0], face: [0, 0] }; s.look(...a[v]) } if (snap) s.settle() }
  frame(snap = false) {
    const m = this.model, s = this.stage; if (!m) return; const z = m.size, v = this.view
    if (m instanceof Board) { s.floorY.to(-m.dims.h / 2 - .22); s.fit(z.w, z.h, z.c, snap, this.pad); return }
    if (v === 'inside') { s.fit(m.W + .1, m.H, [-m.W / 2, 0, 0], snap, this.pad); s.floorY.to(-m.H / 2 - .4) }
    else if (v === 'spine') { s.fit(m.T + .7, m.H, [0, 0, 0], snap, this.pad); s.floorY.to(-m.H / 2 - .2) }
    else if (v === 'front' || v === 'back' || v === 'face') { s.fit(m.W + .1, m.H + .1, [0, 0, 0], snap, this.pad); s.floorY.to(-m.H / 2 - .3) }
    else { s.fit(z.w, z.h, z.c, snap, this.pad); s.floorY.to(v === 'explode' ? -m.exH / 2 - .2 : v === 'open' ? -m.H * .5 - .15 : -m.H / 2 - (m.d.extras.charm ? .55 : m.d.extras.ribbon ? .38 : .06)) }
    if (snap) s.settle()
  }
  /** Name tags beside the floating parts. Tapping one opens that part's options. */
  labels(box: HTMLElement, pick: (k: string) => void, say: (s: string) => string) { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'tag-lines'); box.append(svg); this.lab = { box, svg, els: new Map(), pick, say } }
  private tags() {
    const l = this.lab, m = this.model; if (!l || !m) return; const on = this.view === 'explode' && m.ex.v > .75; l.box.classList.toggle('on', on); if (!on) { l.svg.innerHTML = ''; return }
    const W = this.stage.w, I = this.stage.inset, seen = new Set<string>(), L: any[] = [], R: any[] = []
    m.anchors().map((a) => ({ ...a, s: this.stage.project(a.p) })).sort((a, b) => a.s.y - b.s.y).forEach((a, i) => { seen.add(a.key); let e = l.els.get(a.key); if (!e) { e = document.createElement('button'); e.type = 'button'; e.addEventListener('click', () => l.pick(a.key)); l.els.set(a.key, e); l.box.append(e) } const t = l.say(a.label); if (e.textContent !== t) e.textContent = t; const left = a.key === 'spine' || a.key === 'ribbon' || a.key === 'charm' || (m instanceof Book && !['elastic', 'pen'].includes(a.key) && i % 2 === 1 && W < 700); (left ? L : R).push({ e, s: a.s, h: 34 }) })
    for (const [k, e] of l.els) if (!seen.has(k)) { e.remove(); l.els.delete(k) }
    let lines = ''; const place = (list: any[], left: boolean) => { let y = I.top + 8; const max = this.stage.h - I.bottom - 38; list.forEach((q) => { q.y = Math.max(y, q.s.y - 16); y = q.y + q.h + 4 }); let b = max; for (const q of [...list].reverse()) { q.y = Math.min(q.y, b); b = q.y - q.h - 4 } for (const q of list) { const w = q.e.offsetWidth, x = left ? I.left + 10 : W - I.right - w - 10; q.e.style.transform = `translate(${x}px,${q.y}px)`; const x1 = left ? x + w : x; lines += `<path d="M${x1} ${q.y + 16}L${q.s.x} ${q.s.y}"/><circle cx="${q.s.x}" cy="${q.s.y}" r="3"/>` } }; place(L, true); place(R, false); l.svg.innerHTML = lines
  }
  /** Where a pointer lands on one side of the book, 0..1, even just outside its edge. */
  sidePoint(e: { clientX: number; clientY: number }, side: Side) { const b = this.book!, o = b.world(side, 0, 0), u = b.world(side, 1, 0).sub(o), v = b.world(side, 0, 1).sub(o), n = u.clone().cross(v).normalize(), r = this.stage.ray(e).ray, p = new THREE.Vector3(); if (!r.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), p)) return null; p.sub(o); return { x: p.dot(u) / u.lengthSq(), y: p.dot(v) / v.lengthSq() } }
  dispose() { this.stage.dispose() }
}
let snap: Show | null = null, queue: Promise<unknown> = Promise.resolve()
/** Takes a still picture of a design. One hidden stage is reused for all of them. */
export function picture(d: Design, view: View = 'closed', w = 640, h = 720, bg: string | null = null): Promise<string> {
  const job = queue.then(async () => {
    const { artPics, fontsReady, picsReady } = await import('../art/render.ts'); await loadProps().catch(() => {}); await fontsReady(); await picsReady(d.kind === 'board' ? d.items.map((i) => i.src) : [...artPics(d), ...d.sections.flatMap((s) => s.page?.blocks.map((b) => b.src) ?? [])])
    if (snap && (snap.stage.w !== w || snap.stage.h !== h)) { snap.dispose(); snap = null } snap ??= new Show(null, { size: [w, h] }); if (snap.model) { snap.stage.remove(snap.model); snap.model = null } snap.view = view; snap.pad = view === 'closed' && d.kind !== 'board' && d.extras.charm ? 1.2 : 1.12; snap.set(d, true); const b = snap.book; if (b && view === 'open') { b.spread = Math.min(2, b.spreads - 1); b.goto(b.spread); (b as any).buildOpen() }
    for (const q of [snap.model!]) { for (let i = 0; i < 70; i++) q.tick(.05, snap.stage) } snap.frame(true); snap.stage.settle(); snap.stage.render(); snap.stage.render()
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h) } g.drawImage(snap.stage.r.domElement, 0, 0); return c.toDataURL(bg ? 'image/jpeg' : 'image/webp', .86)
  }); queue = job.catch(() => {}); return job
}
