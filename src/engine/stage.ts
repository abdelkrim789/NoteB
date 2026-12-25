import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** A value that moves to its target like a real object: it speeds up, overshoots a little and settles. */
export class Spring {
  v: number; t: number; vel = 0
  constructor(v = 0, public k = 120, public d = 17) { this.v = this.t = v }
  to(t: number) { this.t = t; if (calm) { this.v = t; this.vel = 0 } return this }
  set(v: number) { this.v = this.t = v; this.vel = 0; return this }
  tick(dt: number) { if (this.rest) { this.v = this.t; return false } const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { this.vel += (this.k * (this.t - this.v) - this.d * this.vel) * h; this.v += this.vel * h } return true }
  get rest() { return Math.abs(this.t - this.v) < 1e-4 && Math.abs(this.vel) < 1e-3 }
}
export interface Model { root: THREE.Object3D; tick(dt: number, stage: Stage): boolean; dispose(): void }

let propsP: Promise<Map<string, THREE.Object3D>> | null = null
export const props = new Map<string, THREE.Object3D>()
/** The Blender-made pieces: charms, pen, pin, clip, bow, bulb, sprig, seal. */
export function loadProps() {
  return (propsP ??= (__PREVIEW__ ? import('virtual:props').then((m) => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0)).buffer, '')) : new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/props.glb')).then((g) => { for (const o of [...g.scene.children]) props.set(o.name, o); return props }).catch((e) => { propsP = null; throw e }))
}
const METAL = { gold: ['#f2c35e', .2], silver: ['#d9dce2', .2], rose: ['#e3a48f', .22], black: ['#2a282b', .34] } as const
export const metalMat = (m: keyof typeof METAL) => new THREE.MeshPhysicalMaterial({ color: METAL[m][0], roughness: METAL[m][1], metalness: 1 })
export function prop(name: string, mats: Record<string, THREE.Material>) {
  const src = props.get(name); if (!src) return new THREE.Group()
  const o = src.clone(true); o.position.set(0, 0, 0)
  o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { const n = (m.material as THREE.Material).name; if (mats[n]) m.material = mats[n]; m.castShadow = m.receiveShadow = true; m.userData.shared = true } })
  return o
}
export function dispose(o: THREE.Object3D) { o.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; if (!m.userData.shared) m.geometry.dispose(); for (const q of [m.material].flat()) q.dispose() }) }

function studio(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(), add = (p: number[], z: number[], c: string, i: number) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(p[0], p[1], p[2]); m.scale.set(z[0], z[1], z[2]); m.lookAt(0, 0, 0); s.add(m) }
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#cfc8ca', side: THREE.BackSide })); s.add(room)
  add([0, 9, 2], [9, 7, .1], '#ffffff', 7); add([-8, 3, 5], [3, 8, .1], '#fff3ea', 7); add([8, 2, 3], [1.2, 9, .1], '#ffffff', 9); add([5, 5, -8], [6, 3, .1], '#ffe3ea', 5); add([0, -1, 10], [7, 1.2, .1], '#ffffff', 2.2); add([0, -9, 0], [16, 16, .1], '#d9b6bd', .8); add([-4, 1, 9], [1.2, 5, .1], '#ffffff', 3)
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, .03).texture; g.dispose(); return t
}

export type Hit = { object: THREE.Object3D; point: THREE.Vector3; uv?: THREE.Vector2; key: string | null }
export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, .1, 120)
  models: Model[] = []; w = 1; h = 1; dead = false; running = false; dirty = true; held = false
  yaw = new Spring(.5, 60, 15); pitch = new Spring(.3, 60, 15); dist = new Spring(9, 60, 15); tx = new Spring(0, 60, 15); ty = new Spring(0, 60, 15); tz = new Spring(0, 60, 15); floorY = new Spring(-1.4, 60, 15)
  zoom = 1; spin = 0; limits = { pitch: [-.35, 1.5], yaw: null as null | [number, number] }
  /** part of the canvas hidden by panels, in px; the model is centred in what is left */
  inset = { top: 0, bottom: 0, left: 0, right: 0 }
  onFrame: (() => void)[] = []
  drag: { down?: (h: Hit | null, e: PointerEvent) => boolean; move?: (e: PointerEvent) => void; up?: (e: PointerEvent) => void; tap?: (h: Hit | null, e: PointerEvent) => void; pinch?: (scale: number, rot: number) => boolean } = {}
  private last = 0; private ro?: ResizeObserver; private ptr = new Map<number, { x: number; y: number }>(); private moved = 0; private taken = false; private pinch0: { d: number; a: number; z: number } | null = null
  private floor: THREE.Mesh; private key: THREE.DirectionalLight; private vis = true; private io?: IntersectionObserver; private raf = 0
  constructor(public el: HTMLElement | null, size?: [number, number], opts: { interactive?: boolean; wheel?: boolean } = {}) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !el, powerPreference: 'high-performance' })
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = .92
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap
    this.scene.environment = studio(this.r); this.scene.environmentIntensity = .74
    const k = (this.key = new THREE.DirectionalLight('#fff6ee', 2.1)); k.position.set(-3.5, 8, 5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -.0004; k.shadow.normalBias = .012; k.shadow.radius = 7; this.scene.add(k, k.target); this.shadowBox(3.4)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .17, color: '#3a0a1c' })); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor)
    if (el) {
      this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); const c = this.r.domElement; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none'; el.prepend(c)
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize()
      this.io = new IntersectionObserver((e) => { this.vis = e[0].isIntersecting; if (this.vis) this.wake() }); this.io.observe(el)
      if (opts.interactive !== false) this.listen(c, opts.wheel !== false)
      c.addEventListener('webglcontextrestored', () => this.wake())
    } else { this.r.setPixelRatio(1); this.w = size![0]; this.h = size![1]; this.r.setSize(this.w, this.h, false) }
    this.wake()
  }
  shadowBox(s: number) { const c = this.key.shadow.camera; c.left = c.bottom = -s; c.right = c.top = s; c.near = .5; c.far = 30; c.updateProjectionMatrix() }
  add(m: Model) { this.models.push(m); this.scene.add(m.root); this.wake() }
  remove(m: Model) { this.models = this.models.filter((x) => x !== m); this.scene.remove(m.root); m.dispose(); this.wake() }
  resize() { if (!this.el) return; const b = this.el.getBoundingClientRect(); if (!b.width || !b.height) return; this.w = b.width; this.h = b.height; this.r.setSize(b.width, b.height, false); this.wake() }
  /** Frames something of the given size (in scene units) inside the free part of the canvas. */
  fit(w: number, h: number, c: [number, number, number] = [0, 0, 0], snap = false, pad = 1.14) {
    const fw = Math.max(60, this.w - this.inset.left - this.inset.right), fh = Math.max(60, this.h - this.inset.top - this.inset.bottom), t = Math.tan((this.cam.fov * Math.PI) / 360)
    const d = Math.max((h * pad / 2) / t * (this.h / fh), (w * pad / 2) / t * (this.h / fw)); this.dist.to(d); this.tx.to(c[0]); this.ty.to(c[1]); this.tz.to(c[2]); if (snap) this.settle(); this.wake()
  }
  look(yaw: number, pitch: number) { const T = Math.PI * 2; this.yaw.v = ((this.yaw.v - yaw + Math.PI) % T + T) % T - Math.PI + yaw; this.yaw.to(yaw); this.pitch.to(pitch); this.zoom = 1; this.wake() }
  settle() { for (const s of [this.yaw, this.pitch, this.dist, this.tx, this.ty, this.tz, this.floorY]) s.set(s.t) }
  place() {
    const c = this.cam; c.aspect = this.w / this.h; const d = this.dist.v * this.zoom, y = this.yaw.v, p = this.pitch.v
    c.position.set(this.tx.v + Math.sin(y) * Math.cos(p) * d, this.ty.v + Math.sin(p) * d, this.tz.v + Math.cos(y) * Math.cos(p) * d); c.lookAt(this.tx.v, this.ty.v, this.tz.v)
    const ox = (this.inset.right - this.inset.left) / 2, oy = (this.inset.bottom - this.inset.top) / 2; c.setViewOffset(this.w, this.h, ox, oy, this.w, this.h); c.updateMatrixWorld(); this.floor.position.y = this.floorY.v
    const a = y - .75; this.key.position.set(this.tx.v + Math.sin(a) * 3, this.ty.v + 9, this.tz.v + Math.cos(a) * 3.4); this.key.target.position.set(this.tx.v, this.ty.v, this.tz.v)
  }
  wake() { this.dirty = true; if (!this.running && !this.dead && this.el && this.vis && !this.held) { this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop) } }
  private loop = (now: number) => { if (this.dead) return; const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1000)); this.last = now; const go = this.step(dt); if (go && this.vis && !this.held) this.raf = requestAnimationFrame(this.loop); else { this.running = false; if (go && this.vis) this.wake() } }
  /** Advances one frame. Returns true while anything still moves. */
  step(dt: number) {
    this.dirty = false; let go = false
    if (this.spin && !this.ptr.size) { this.yaw.t += this.spin * dt; this.yaw.v += this.spin * dt; go = true }
    for (const s of [this.yaw, this.pitch, this.dist, this.tx, this.ty, this.tz, this.floorY]) go = s.tick(dt) || go
    for (const m of [...this.models]) go = m.tick(dt, this) || go
    this.render(); return go || this.dirty
  }
  render() { this.place(); this.r.render(this.scene, this.cam); for (const f of this.onFrame) f() }
  project(p: THREE.Vector3) { const v = p.clone().project(this.cam); return { x: (v.x * .5 + .5) * this.w, y: (-v.y * .5 + .5) * this.h, z: v.z } }
  ray(e: { clientX: number; clientY: number }) { const b = this.r.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.cam); return rc }
  hit(e: { clientX: number; clientY: number }): Hit | null {
    for (const i of this.ray(e).intersectObjects(this.models.map((m) => m.root), true)) { let o: THREE.Object3D | null = i.object, vis = true, key: string | null = null; if (i.object.userData.ghost) continue; while (o) { if (!o.visible) vis = false; if (key == null && o.userData.key) key = o.userData.key; o = o.parent } if (vis) return { object: i.object, point: i.point, uv: i.uv as any, key } } return null
  }
  private listen(c: HTMLCanvasElement, wheel: boolean) {
    c.style.touchAction = 'none'
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.ptr.size === 1) { this.moved = 0; this.taken = this.drag.down?.(this.hit(e), e) ?? false } else this.pinch0 = null; this.wake() })
    c.addEventListener('pointermove', (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy)
      if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x); if (!this.pinch0) this.pinch0 = { d, a: an, z: this.zoom }; else if (!this.drag.pinch?.(d / this.pinch0.d, an - this.pinch0.a)) this.zoom = Math.min(1.7, Math.max(.35, this.pinch0.z * this.pinch0.d / d)); this.wake(); return }
      if (this.taken) { if (this.moved > 3) this.drag.move?.(e); this.wake(); return }
      if (this.moved < 5) return
      this.yaw.t -= dx * .008; this.pitch.t = Math.min(this.limits.pitch[1], Math.max(this.limits.pitch[0], this.pitch.t + dy * .007)); if (this.limits.yaw) this.yaw.t = Math.min(this.limits.yaw[1], Math.max(this.limits.yaw[0], this.yaw.t)); this.yaw.v += (this.yaw.t - this.yaw.v) * .5; this.pitch.v += (this.pitch.t - this.pitch.v) * .5; this.wake()
    })
    const up = (e: PointerEvent) => { if (!this.ptr.delete(e.pointerId)) return; if (!this.ptr.size) { if (this.moved < 7 && e.type === 'pointerup') this.drag.tap?.(this.hit(e), e); if (this.taken) this.drag.up?.(e); this.taken = false; this.pinch0 = null } this.wake() }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up)
    if (wheel) c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.min(1.7, Math.max(.35, this.zoom * Math.exp(e.deltaY * .001))); this.wake() }, { passive: false })
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.io?.disconnect(); for (const m of this.models) m.dispose(); this.scene.environment?.dispose(); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove() }
}
