import { create } from 'zustand'
import type { CartLine, Catalog, Lang, User, Words } from '../shared/types.ts'
import type { Service } from '../shared/service.ts'
import { EN, FR, AR } from './words.ts'

/* ===== calls to the shop's rules ===== */
type Fn = { [K in keyof Omit<Service, '_'>]: Service[K] extends (c: any, a: infer A) => Promise<infer R> ? (a: A) => Promise<R> : never }
const http = new Proxy({} as Fn, { get: (_, name: string) => async (args: unknown) => { let r: Response; try { r = await fetch('/api/' + name, { method: 'POST', headers: { 'content-type': 'application/json', 'x-shop': '1' }, body: JSON.stringify(args ?? {}) }) } catch { throw new Error(t('No connection. Check your internet and try again.')) } const j = await r.json().catch(() => ({ error: 'Something went wrong on our side. Please try again.' })); if (!r.ok) throw new Error(t(j.error)); return j } })
let demo: Promise<Fn> | null = null
const local = new Proxy({} as Fn, { get: (_, name: string) => async (args: unknown) => { demo ??= (__PREVIEW__ ? import('./demo.ts').then((m) => m.start()) : Promise.reject(new Error('No demo'))) as Promise<Fn>; try { return await (await demo as any)[name](args ?? {}) } catch (e) { throw new Error(t((e as Error).message)) } } })
export const api: Fn = __PREVIEW__ ? local : http

/* ===== words ===== */
const keep = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode or full: the shop still works */ } } }
export { keep }
export const LANGS: { id: Lang; name: string }[] = [{ id: 'ar', name: 'العربية' }, { id: 'fr', name: 'Français' }, { id: 'en', name: 'English' }]
const first = (): Lang => { const s = keep.get('nb.lang') as Lang | null; if (s && LANGS.some((l) => l.id === s)) return s; const n = navigator.language.slice(0, 2); return n === 'ar' ? 'ar' : n === 'fr' ? 'fr' : 'en' }
let lang: Lang = first()
const missing = new Set<string>(); (globalThis as any).__missing = missing
/** English text is the key. Numbers in braces are filled in after translation. */
export function t(s: string, v: Record<string, string | number> = {}): string { let o = EN[s] ?? s; if (lang !== 'en') { const d = lang === 'fr' ? FR : AR; o = d[s] ?? pattern(s, d) ?? o; if (o === (EN[s] ?? s) && !d[s] && /[a-z]{3}/i.test(s)) missing.add(s) } for (const k in v) o = o.replaceAll(`{${k}}`, String(v[k])); return o }
/** Messages from the shop's rules carry numbers inside them: "Only 3 left of X." */
function pattern(s: string, d: Record<string, string>) { for (const k in d) { if (!k.includes('{')) continue; const names: string[] = [], re = new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, n) => (names.push(n), '(.+?)')) + '$'), m = re.exec(s); if (m) return names.reduce((o, n, i) => o.replaceAll(`{${n}}`, d[m[i + 1]] ?? m[i + 1]), d[k]) } return null }
export const w = (x: Words) => x[lang] || x.en
export const getLang = () => lang
const nf = () => new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'fr-DZ', { maximumFractionDigits: 0 })
export const num = (n: number) => nf().format(n)
export const money = (n: number) => (lang === 'ar' ? `${num(n)} دج` : `${num(n)} DA`)
export const day = (n: number, time = false) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ-u-nu-latn' : lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }) }).format(n)
export const img = (s: string) => (!s ? '' : /^(data:|blob:|\/uploads)/.test(s) ? s : import.meta.env.BASE_URL + s.replace(/^\//, ''))

/* ===== addresses: real paths on the server, #names in the preview ===== */
const read = () => (__PREVIEW__ ? location.hash.slice(1).replaceAll('--', '/') : location.pathname.slice(1)) || 'home'
export function go(to: string) { if (__PREVIEW__) location.hash = to === 'home' ? 'home' : to.replaceAll('/', '--'); else { history.pushState(null, '', '/' + (to === 'home' ? '' : to)); useShop.setState({ route: read() }) } scrollTo(0, 0) }
export const href = (to: string) => (__PREVIEW__ ? '#' + to.replaceAll('/', '--') : '/' + (to === 'home' ? '' : to))
addEventListener(__PREVIEW__ ? 'hashchange' : 'popstate', () => useShop.setState({ route: read() }))

/* ===== shared state ===== */
interface Shop { route: string; lang: Lang; catalog: Catalog | null; error: string; bag: CartLine[]; bagOpen: boolean; user: User | null; toast: string; load(): Promise<void>; setLang(l: Lang): void; add(l: CartLine): void; change(id: string, qty: number): void; empty(): void; say(s: string): void }
const oldBag = (): CartLine[] => { try { const b = JSON.parse(keep.get('nb.bag') ?? '[]'); return Array.isArray(b) ? b : [] } catch { return [] } }
let tm = 0
export const useShop = create<Shop>((set, get) => ({
  route: read(), lang, catalog: null, error: '', bag: oldBag(), bagOpen: false, user: null, toast: '',
  async load() { try { const [catalog, me] = await Promise.all([api.catalog({}), api.me({})]); set({ catalog, user: me.user, error: '' }) } catch (e) { set({ error: (e as Error).message }) } },
  setLang(l) { lang = l; keep.set('nb.lang', l); dress(l); set({ lang: l }) },
  add(l) { const bag = get().bag, same = l.type === 'ready' ? bag.find((x) => x.type === 'ready' && x.productId === l.productId && JSON.stringify(x.touches) === JSON.stringify(l.touches)) : null; set({ bag: same ? bag.map((x) => (x === same ? { ...x, qty: x.qty + l.qty } : x)) : [...bag, l], bagOpen: true }); keep.set('nb.bag', JSON.stringify(get().bag)) },
  change(id, qty) { set({ bag: get().bag.flatMap((x) => (x.id !== id ? [x] : qty > 0 ? [{ ...x, qty: Math.min(50, qty) }] : [])) }); keep.set('nb.bag', JSON.stringify(get().bag)) },
  empty() { set({ bag: [] }); keep.set('nb.bag', '[]') },
  say(s) { set({ toast: s }); clearTimeout(tm); tm = window.setTimeout(() => set({ toast: '' }), 3200) },
}))
export function dress(l: Lang) { document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr' }
dress(lang)

/* ===== files ===== */
/** Shrinks a photo to what print needs, then stores it. Turning it into a new JPEG also removes its location data. */
export async function takePhoto(f: File, max = __PREVIEW__ ? 1500 : 3600): Promise<{ src: string; ratio: number; w: number }> { if (!f.type.startsWith('image/')) throw new Error(t('Choose a photo file')); let b: ImageBitmap; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }) } catch { throw new Error(t('This photo could not be opened. Try a JPG or PNG.')) } const k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const r = await api.upload({ data: c.toDataURL('image/jpeg', .9) }); return { src: r.url, ratio: c.height / c.width, w: b.width } }
export async function saveFile(name: string, blob: Blob) { const cl = (globalThis as any).claude; if (__PREVIEW__ && cl?.use) { const d = await cl.use('downloads'); if (!d) throw new Error(t('Downloads are not available in this preview')); await d.save({ filename: name, data: blob }); return } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4) }
