/** U-2-Net small (Apache-2.0), run on the device with TensorFlow.js. Made by tools/convert-cutout.py. */
import * as tf from '@tensorflow/tfjs-core'
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm'
import files from 'virtual:cutout'
import { t } from '../core.ts'
type Ref = [number, number[]]
type Op = ['c', number, Ref, Ref, number, number] | ['u', number, [number, number]] | ['r' | 'p' | 'j' | 'a' | 's', number[]]
const bytes = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u }
const get = async (f: { url?: string; b64?: string }) => { if (f.b64) return bytes(f.b64).buffer as ArrayBuffer; const r = await fetch(f.url!); if (!r.ok) throw new Error(t('This device cannot cut out photos')); return r.arrayBuffer() }
/** half-precision to ordinary numbers */
function half(u: Uint16Array) { const o = new Float32Array(u.length); for (let i = 0; i < u.length; i++) { const v = u[i], s = v & 0x8000 ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; o[i] = e === 0 ? s * m * 2 ** -24 : e === 31 ? 0 : s * (1 + m / 1024) * 2 ** (e - 15) } return o }
export async function load() {
  const env = tf.env(), wasm = get(files.wasm), old = env.platform.fetch.bind(env.platform)
  env.set('WASM_HAS_MULTITHREAD_SUPPORT', false); setWasmPaths({ 'tfjs-backend-wasm-simd.wasm': 'cutout.wasm', 'tfjs-backend-wasm.wasm': 'cutout.wasm', 'tfjs-backend-wasm-threaded-simd.wasm': 'cutout.wasm' }, true)
  env.platform.fetch = async (p: string, i?: RequestInit) => (p === 'cutout.wasm' ? new Response(await wasm, { headers: { 'content-type': 'application/wasm' } }) : old(p, i as any))
  try { if (!(await Promise.race([tf.setBackend('wasm'), new Promise<boolean>((ok) => setTimeout(() => ok(false), 30000))]))) throw new Error(t('This device cannot cut out photos')) } finally { env.platform.fetch = old }
  const w = half(new Uint16Array(await get(files.bin))), { n, ops } = files.net as { n: number; ops: Op[] }, T = ([at, sh]: Ref) => tf.tensor(w.subarray(at, at + sh.reduce((a, b) => a * b, 1)), sh)
  const kept = ops.map((o) => (o[0] === 'c' ? [T(o[2]), T(o[3])] : null)), last = new Map<number, number>(); ops.forEach((o, i) => { for (const k of typeof o[1] === 'number' ? [o[1]] : o[1]) last.set(k, i) })
  return { n, async run(px: Float32Array) {
    const v: (tf.Tensor4D | null)[] = [tf.tensor4d(px, [1, n, n, 3])]
    for (let i = 0; i < ops.length; i++) { const o = ops[i], x = (j: number) => v[j]!; let r: tf.Tensor4D
      if (o[0] === 'c') r = tf.tidy(() => tf.add(tf.conv2d(x(o[1]), kept[i]![0] as tf.Tensor4D, o[5], 'same', 'NHWC', o[4]), kept[i]![1]) as tf.Tensor4D)
      else if (o[0] === 'u') r = tf.image.resizeBilinear(x(o[1]), o[2], false, true)
      else { const k = o[1]; r = o[0] === 'r' ? tf.relu(x(k[0])) : o[0] === 'p' ? tf.maxPool(x(k[0]), 2, 2, 'same') : o[0] === 'a' ? tf.add(x(k[0]), x(k[1])) : o[0] === 's' ? tf.sigmoid(x(k[0])) : (tf.concat(k.map(x), 3) as tf.Tensor4D) }
      v.push(r); for (const k of new Set(typeof o[1] === 'number' ? [o[1]] : o[1])) if (last.get(k) === i) { v[k]!.dispose(); v[k] = null }
      if (i % 40 === 39) await new Promise((ok) => setTimeout(ok)) // let the page breathe between steps
    }
    const out = v[v.length - 1]!, a = (await out.data()) as Float32Array; out.dispose(); return a.slice()
  } }
}
