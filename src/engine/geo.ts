import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
export interface SlabOpt { ro?: number; ri?: number; bevel?: number; holes?: number[]; holeX?: number; hole?: number; shape?: THREE.Shape; edgeUv?: number; seg?: number }
export function rr(x0: number, y0: number, x1: number, y1: number, rl: number, rrr: number) { const s = new THREE.Shape(); s.moveTo(x0 + rl, y0); s.lineTo(x1 - rrr, y0); if (rrr) s.absarc(x1 - rrr, y0 + rrr, rrr, -Math.PI / 2, 0, false); s.lineTo(x1, y1 - rrr); if (rrr) s.absarc(x1 - rrr, y1 - rrr, rrr, 0, Math.PI / 2, false); s.lineTo(x0 + rl, y1); if (rl) s.absarc(x0 + rl, y1 - rl, rl, Math.PI / 2, Math.PI, false); s.lineTo(x0, y0 + rl); if (rl) s.absarc(x0 + rl, y0 + rl, rl, Math.PI, Math.PI * 1.5, false); return s }
/** A flat board from x 0..w, y -h/2..h/2, z 0..d. Material 0 is its top, 1 its underside, 2 its edges. */
export function slab(w: number, h: number, d: number, o: SlabOpt = {}) {
  const b = Math.min(o.bevel ?? 0, d * .45), s = o.shape ?? rr(0, -h / 2, w, h / 2, o.ri ?? 0, o.ro ?? 0), q = (o.hole ?? .04) / 2
  for (const y of o.holes ?? []) { const p = new THREE.Path(), x = o.holeX ?? .05; p.moveTo(x - q, y - q); p.lineTo(x - q, y + q); p.lineTo(x + q, y + q); p.lineTo(x + q, y - q); p.closePath(); s.holes.push(p) }
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: o.seg ?? 10 }); g.translate(0, 0, b); g.clearGroups(); g = toCreasedNormals(g, .7)
  const P = g.getAttribute('position'), M = g.getAttribute('normal'), n = P.count, uv = new Float32Array(n * 2), sets: number[][] = [[], [], []], a = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3()
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, i); c.fromBufferAttribute(P, i + 1).sub(a); e.fromBufferAttribute(P, i + 2).sub(a); c.cross(e).normalize(); const k = c.z > .95 ? 0 : c.z < -.95 ? 1 : 2; sets[k].push(i, i + 1, i + 2); if (k < 2) for (let j = i; j < i + 3; j++) M.setXYZ(j, 0, 0, k ? -1 : 1)
    for (let j = i; j < i + 3; j++) { const x = P.getX(j), y = P.getY(j); if (k === 2 && o.edgeUv) { uv[j * 2] = Math.abs(M.getX(j)) > .7 ? y * 2 : x * 2; uv[j * 2 + 1] = P.getZ(j) * o.edgeUv } else { uv[j * 2] = k === 1 ? 1 - x / w : x / w; uv[j * 2 + 1] = y / h + .5 } }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(sets.flat()); let at = 0; sets.forEach((q, i) => { g.addGroup(at, q.length, i); at += q.length }); return g
}
/** A strip of cloth of width `w` along x that follows a path in the y/z plane. */
export function strip(pts: [number, number, number][], w: number, th = .006, notch = 0) {
  const n = pts.length, pos: number[] = [], uv: number[] = [], ix: number[] = []
  let L = 0; const N: [number, number][] = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1; return [-dz / l, dy / l] })
  pts.forEach((p, i) => { if (i) L += Math.hypot(p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]); for (const s of [1, -1]) for (const e of [-1, 0, 1]) { const cut = i === n - 1 && notch ? (e === 0 ? -notch : 0) : 0, d = Math.sign(p[1] - pts[Math.max(0, i - 1)][1]) || -1; pos.push(p[0] + e * w / 2, p[1] + N[i][0] * th / 2 * s + cut * d, p[2] + N[i][1] * th / 2 * s); uv.push((e + 1) / 2, L / w) } })
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < 2; s++) for (let e = 0; e < 2; e++) { const a = i * 6 + s * 3 + e, b = a + 1, c = a + 6, d = b + 6; s ? ix.push(a, b, d, a, d, c) : ix.push(a, d, b, a, c, d) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g
}
/** An elastic loop around the book: outer rounded rectangle in y/z, extruded along x. */
export function loop(h: number, t: number, w: number, th: number) { const s = rr(-t / 2 - th, -h / 2 - th, t / 2 + th, h / 2 + th, Math.min(.03, t / 2), Math.min(.03, t / 2)); s.holes.push(new THREE.Path(rr(-t / 2, -h / 2, t / 2, h / 2, .004, .004).getPoints(3).reverse())); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 8 }); g.rotateY(Math.PI / 2); return g }
