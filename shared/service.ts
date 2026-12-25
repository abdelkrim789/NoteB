import type { Address, CartLine, Catalog, Coupon, Move, Option, Order, OrderItem, OrderStatus, MakeStage, PriceLine, Product, ReturnReq, SavedDesign, Settings, User } from './types.ts'
import { bom, CHARMS, checkDesign, DEFAULT_OPTIONS, designProblems, priceLines, sum } from './catalog.ts'
import { DEFAULT_SETTINGS, seedCoupons, seedProducts } from './seed.ts'

/** All shop rules live here. The server runs it over SQLite; the preview runs the very same code in the browser. */
export interface Store { all<T>(c: string): T[]; get<T>(c: string, id: string): T | null; put(c: string, doc: { id: string }): void; del(c: string, id: string): void; tx<T>(f: () => T): T }
export interface Ctx { client: string | null; admin: string | null; ip: string; save?: (dataUrl: string) => string }
export class Oops extends Error { status: number; constructor(m: string, status = 400) { super(m); this.status = status } }
const fail = (m: string, s = 400): never => { throw new Oops(m, s) }
type Account = User & { hash: string; salt: string }
type Session = { id: string; user: string; role: string; until: number }

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
const rand = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)))
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
async function hashPw(pw: string, salt: string) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 210000 }, k, 256)) }
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.min(a.length, b.length); i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }
const str = (v: unknown, max: number, name: string, need = true): string => { const s = typeof v === 'string' ? v.trim() : ''; if (need && !s) fail(`Please fill in: ${name}`); if (s.length > max) fail(`${name} is too long`); return s }
const int = (v: unknown, lo: number, hi: number, name: string) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) fail(`Check the value of: ${name}`); return n }
/** Algerian numbers, kept as 0XXXXXXXXX whatever way they were typed. */
export function phone(v: unknown) { let s = String(v ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d+]/g, ''); s = s.replace(/^(\+|00)213/, '0').replace(/^213(?=[5-7]\d{8}$)/, '0').replace(/^00/, '0'); if (!/^0([5-7]\d{8}|[2-4]\d{7})$/.test(s)) fail('Enter a valid Algerian phone number, like 0550 12 34 56'); return s }
const IMG = /^(\/uploads\/[\w.-]+|products\/[\w.-]+|\/products\/[\w.-]+|data:image\/(jpeg|png|webp);base64,[\w+/=]+)$/
const image = (v: unknown) => (typeof v === 'string' && v.length < 3e6 && IMG.test(v) ? v : '')

export const NEXT: Record<OrderStatus, OrderStatus[]> = { new: ['confirmed', 'cancelled'], confirmed: ['production', 'packed', 'cancelled'], production: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered', 'failed'], delivered: [], failed: ['packed', 'cancelled'], cancelled: [] }
export const STAGES: MakeStage[] = ['queued', 'printing', 'binding', 'checking', 'done']
const OUT: OrderStatus[] = ['cancelled', 'failed']

export function makeService(db: Store, now: () => number = Date.now) {
  const settings = () => db.get<Settings & { id: string }>('kv', 'settings')!
  const options = () => { const o = db.all<Option>('options'); const at = new Map(DEFAULT_OPTIONS.map((x, i) => [x.id, i])); return o.sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999)) }
  const products = () => db.all<Product>('products').sort((a, b) => b.createdAt - a.createdAt)
  if (!settings()) db.tx(() => { db.put('kv', { id: 'settings', ...DEFAULT_SETTINGS } as any); DEFAULT_OPTIONS.forEach((o) => db.put('options', o)); seedProducts(now()).forEach((p) => db.put('products', p)); seedCoupons().forEach((c) => db.put('coupons', c)) })

  /* ----- limits on guessing ----- */
  const tries = new Map<string, { n: number; t: number }>()
  const slow = (key: string, max: number, mins: number) => { const t = tries.get(key), n = now(); if (tries.size > 5000) tries.clear(); if (!t || n - t.t > mins * 6e4) tries.set(key, { n: 1, t: n }); else if (++t.n > max) fail('Too many attempts. Please wait a few minutes and try again.', 429) }

  const who = async (token: string | null, role: 'client' | 'admin') => { if (!token) return null; const s = db.get<Session>('sessions', await sha(token)); if (!s || s.role !== role || s.until < now()) return null; return db.get<Account>('users', s.user) }
  const pub = ({ hash, salt, ...u }: Account): User => u
  const admin = async (c: Ctx) => (await who(c.admin, 'admin')) ?? fail('Please sign in to the back office', 401)
  const me = async (c: Ctx) => (await who(c.client, 'client')) ?? fail('Please sign in', 401)
  const session = async (u: Account) => { const token = rand(32); db.put('sessions', { id: await sha(token), user: u.id, role: u.role, until: now() + (u.role === 'admin' ? 12 : 24 * 60) * 36e5 } as Session); return token }
  const byEmail = (e: string, role: string) => db.all<Account>('users').find((u) => u.email === e && u.role === role)
  const makeUser = async (role: 'client' | 'admin', name: string, email: string, pw: string, tel = '') => { if (pw.length < 8 || pw.length > 200) fail('Use a password of at least 8 characters'); const salt = rand(), hash = await hashPw(pw, salt); if (byEmail(email, role)) fail('This email already has an account'); const u: Account = { id: rand(8), role, name, email, phone: tel, address: {}, at: now(), hash, salt }; db.put('users', u); return u }

  const move = (item: string, label: string, delta: number, why: string) => { if (delta) db.put('moves', { id: rand(8), at: now(), item, label, delta, why } as Move) }
  const useOption = (id: string, delta: number, why: string) => { const o = db.get<Option>('options', id); if (!o || o.stock == null || !delta) return; if (o.stock + delta < 0) fail(`${o.name} is out of stock.`); o.stock += delta; db.put('options', o); move(o.id, o.name, delta, why) }
  const useProduct = (id: string, delta: number, why: string) => { const p = db.get<Product>('products', id); if (!p || !delta) return; if (p.stock + delta < 0) fail(`Only ${p.stock} left of ${p.title.en}.`); p.stock += delta; p.sold = Math.max(0, p.sold - delta); db.put('products', p); move(p.id, p.title.en, delta, why) }

  /** Works out price and parts for one cart line from the shop's own data. Nothing the browser says about price is used. */
  function cost(l: CartLine, opts: Option[], depth = 0): OrderItem {
    const qty = int(l.qty, 1, 50, 'quantity'); let breakdown: PriceLine[] = [], parts: { id: string; qty: number }[] = []; const base = { id: str(l.id, 40, 'line'), type: l.type, qty, title: str(l.title, 120, 'title', false), image: image(l.image) }
    if (l.type === 'ready') {
      const p = db.get<Product>('products', String(l.productId)); if (!p || !p.live) return fail('This product is no longer sold')
      if (l.touches && p.personal) { const t = l.touches, name = str(t.name, 30, 'name', false); if (t.charm && (!CHARMS.includes(t.charm.shape) || !['gold', 'silver', 'rose', 'black'].includes(t.charm.metal))) fail('Unknown charm'); if (t.elastic && !/^#[0-9a-f]{6}$/i.test(t.elastic)) fail('Unknown colour'); if (name) parts.push({ id: 'touch.name', qty: 1 }); if (t.charm) parts.push({ id: 'touch.charm', qty: 1 }) }
      breakdown = [{ id: 'product', label: p.title.en, qty: 1, amount: p.price }, ...priceLines(parts, opts)]
      const t = p.personal && l.touches ? { name: str(l.touches.name, 30, 'name', false), font: str(l.touches.font, 40, 'font', false), finish: l.touches.finish, elastic: l.touches.elastic, charm: l.touches.charm ?? null } : undefined
      return { ...base, title: p.title.en, image: p.image, productId: p.id, touches: t, unit: sum(breakdown), breakdown, bom: parts, make: t?.name || t?.charm || t?.elastic ? 'queued' : null }
    }
    if (l.type === 'custom') { try { checkDesign(l.design) } catch (e) { fail((e as Error).message) } const bad = designProblems(l.design!, opts); if (bad.length) fail(bad[0]); parts = bom(l.design!); breakdown = priceLines(parts, opts); return { ...base, title: base.title || 'My design', design: l.design, unit: sum(breakdown), breakdown, bom: parts, make: 'queued' } }
    if (l.type === 'gift' && depth === 0) { const kids = (l.children ?? []).map((c) => cost({ ...c, qty: 1 }, opts, 1)); if (!kids.length || kids.length > 4) fail('A gift box holds one to four items'); const b = l.box ?? fail('Choose a box'); parts = [{ id: 'gift.box', qty: 1 }]; const box = priceLines(parts, opts); breakdown = [...box, ...kids.map((c) => ({ id: 'child', label: c.title, qty: 1, amount: c.unit }))]; return { ...base, title: base.title || 'Gift box', box: { color: str(b.color, 9, 'colour'), ribbon: str(b.ribbon, 9, 'ribbon'), note: str(b.note, 300, 'note', false), to: str(b.to, 60, 'name', false) }, children: kids, unit: sum(breakdown), breakdown, bom: parts, make: 'queued' } }
    return fail('Unknown item')
  }
  function coupon(code: unknown, subtotal: number) { const c = String(code ?? '').trim().toUpperCase(); if (!c) return null; const k = db.all<Coupon>('coupons').find((x) => x.code === c); if (!k || !k.on || (k.until && k.until < now()) || (k.limit != null && k.used >= k.limit)) return fail('This code is not valid'); if (subtotal < k.min) fail(`This code needs an order of at least ${k.min} DA`); return k }
  function total(lines: CartLine[], zone: string | null, delivery: 'home' | 'pickup', code: unknown) {
    if (!Array.isArray(lines) || !lines.length || lines.length > 40) fail('Your bag is empty'); const opts = options(), s = settings(), items = lines.map((l) => cost(l, opts)), subtotal = items.reduce((n, i) => n + i.unit * i.qty, 0), z = zone ? s.zones.find((x) => x.id === zone && x.on) ?? fail('We do not deliver to this wilaya yet') : null
    if (z && delivery === 'pickup' && z.pickup == null) fail('No pickup office in this wilaya'); let shipping = z ? (delivery === 'pickup' ? z.pickup! : z.home) : 0; if (s.freeOver != null && subtotal >= s.freeOver) shipping = 0
    const k = coupon(code, subtotal); let discount = 0; if (k) { if (k.kind === 'percent') discount = Math.round((subtotal * k.value) / 100); else if (k.kind === 'amount') discount = Math.min(subtotal, k.value); else shipping = 0 }
    return { items, subtotal, shipping, discount, coupon: k, total: subtotal - discount + shipping }
  }
  /** Takes or gives back everything an order uses. */
  function stock(items: OrderItem[], sign: 1 | -1, why: string, only?: (i: OrderItem) => boolean) { const go = (i: OrderItem, q: number) => { if (!only || only(i)) { if (i.productId) useProduct(i.productId, sign * q, why); for (const b of i.bom) useOption(b.id, sign * b.qty * q, why) } i.children?.forEach((c) => go(c, q)) }; items.forEach((i) => go(i, i.qty)) }
  const log = (o: Order, what: string, by: 'client' | 'shop' | 'system' = 'shop') => o.timeline.push({ at: now(), what, by })
  const order = (id: string) => db.get<Order>('orders', id) ?? fail('Order not found', 404)
  const findOrder = (number: unknown, tel: unknown) => { const n = String(number ?? '').trim().toUpperCase().replace(/^#/, ''), p = phone(tel); return db.all<Order>('orders').find((o) => o.number === n && o.address.phone === p) ?? fail('We could not find an order with this number and phone', 404) }
  const forClient = (o: Order) => { const { internal, items, ...r } = o; return { ...r, items: items.map(({ bom, ...i }) => i), returns: db.all<ReturnReq>('returns').filter((x) => x.orderId === o.id) } }
  const readyUntouched = (i: OrderItem) => i.type === 'ready' && !i.make
  const cleanAddress = (a: any): Address => ({ name: str(a?.name, 80, 'name'), phone: phone(a?.phone), email: str(a?.email, 120, 'email', false), zone: str(a?.zone, 40, 'wilaya'), city: str(a?.city, 80, 'commune'), street: str(a?.street, 200, 'address', false), note: str(a?.note, 300, 'note', false) })
  function create(items: OrderItem[], a: Address, more: Partial<Order>): Order { const s = settings(); s.orderSeq++; db.put('kv', s as any); const o: Order = { id: rand(8), number: 'NB' + s.orderSeq, at: now(), customerId: null, address: a, delivery: 'home', items, subtotal: 0, discount: 0, coupon: null, shipping: 0, total: 0, payment: 'cod', pay: 'unpaid', refunded: 0, status: 'new', carrier: '', tracking: '', internal: '', timeline: [], fromReturn: null, ...more }; stock(items, -1, o.number); return o }

  return {
    /* ===== shop ===== */
    async catalog(_: Ctx, _a: {}): Promise<Catalog> { const s = settings(); return { products: products().filter((p) => p.live).map((p) => ({ ...p, cost: 0 })), options: options().map((o) => ({ ...o, cost: 0 })), settings: { ...s, orderSeq: 0, returnSeq: 0 } } },
    async quote(_: Ctx, a: { lines: CartLine[]; zone: string | null; delivery: 'home' | 'pickup'; code: string }) { const t = total(a.lines, a.zone, a.delivery, a.code); return { units: t.items.map((i) => ({ id: i.id, unit: i.unit, breakdown: i.breakdown })), subtotal: t.subtotal, shipping: t.shipping, discount: t.discount, total: t.total, code: t.coupon?.code ?? null } },
    async placeOrder(c: Ctx, a: { lines: CartLine[]; address: Address; delivery: 'home' | 'pickup'; payment: 'cod' | 'transfer'; code: string; key: string; agree: boolean }) {
      const key = str(a.key, 60, 'key'), was = db.all<Order & { key?: string }>('orders').find((o) => o.key === key); if (was) return { number: was.number, phone: was.address.phone, total: was.total }
      slow('order:' + c.ip, 12, 30); const u = await who(c.client, 'client'), s = settings(), ad = cleanAddress(a.address); if (a.delivery !== 'pickup' && !ad.street) fail('Please fill in: address'); if (a.payment === 'cod' ? !s.payments.cod : !s.payments.transfer) fail('This payment method is not available')
      if (a.lines.some((l) => l.type !== 'ready' || l.touches?.name) && s.returnCustomOnlyFaulty && !a.agree) fail('Please confirm that you checked your design')
      return db.tx(() => { const t = total(a.lines, ad.zone, a.delivery, a.code), o = create(t.items, ad, { customerId: u?.id ?? null, delivery: a.delivery === 'pickup' ? 'pickup' : 'home', subtotal: t.subtotal, discount: t.discount, coupon: t.coupon?.code ?? null, shipping: t.shipping, total: t.total, payment: a.payment }); (o as any).key = key; if (t.coupon) { t.coupon.used++; db.put('coupons', t.coupon) } log(o, 'Order placed', 'client'); db.put('orders', o); if (u) { u.address = ad; u.phone ||= ad.phone; db.put('users', u) } return { number: o.number, phone: ad.phone, total: o.total } })
    },
    async track(c: Ctx, a: { number: string; phone: string }) { slow('track:' + c.ip, 30, 10); return forClient(findOrder(a.number, a.phone)) },
    async cancelOrder(c: Ctx, a: { number: string; phone: string }) { slow('track:' + c.ip, 30, 10); return db.tx(() => { const o = findOrder(a.number, a.phone); if (o.status !== 'new') fail('We already started this order. Please call us to change it.'); o.status = 'cancelled'; stock(o.items, 1, o.number + ' cancelled'); log(o, 'Cancelled by the client', 'client'); db.put('orders', o); return forClient(o) }) },
    async askReturn(c: Ctx, a: { number: string; phone: string; lines: { index: number; qty: number; reason: string }[]; note: string; photo: string; want: 'refund' | 'exchange' | 'credit' }) {
      slow('return:' + c.ip, 10, 30); return db.tx(() => { const o = findOrder(a.number, a.phone), s = settings(); if (o.status !== 'delivered') fail('You can ask for a return once the order is delivered'); const at = [...o.timeline].reverse().find((t) => t.what === 'Delivered')?.at ?? o.at; if (now() - at > s.returnDays * 864e5) fail(`Returns are open for ${s.returnDays} days after delivery`)
        if (!Array.isArray(a.lines) || !a.lines.length) fail('Choose at least one item'); const past = db.all<ReturnReq>('returns').filter((r) => r.orderId === o.id && r.status !== 'rejected'); const seen = new Set<number>()
        const lines = a.lines.map((l) => { const i = o.items[l.index] ?? fail('Unknown item'); if (seen.has(l.index)) fail('Unknown item'); seen.add(l.index); const q = int(l.qty, 1, i.qty, 'quantity'), done = past.flatMap((r) => r.lines).filter((x) => x.index === l.index).reduce((n, x) => n + x.qty, 0); if (done + q > i.qty) fail('This item already has a return request'); if (!['damaged', 'wrong', 'quality', 'mind', 'late'].includes(l.reason)) fail('Choose a reason'); if ((i.type !== 'ready' || i.touches?.name) && s.returnCustomOnlyFaulty && ['mind', 'late'].includes(l.reason)) fail('Personalised items can only come back if they are damaged or wrong'); return { index: l.index, qty: q, title: i.title, image: i.image, reason: l.reason } })
        s.returnSeq++; db.put('kv', s as any); const r: ReturnReq = { id: rand(8), number: 'R' + s.returnSeq, orderId: o.id, orderNumber: o.number, at: now(), lines, note: str(a.note, 600, 'note', false), photo: image(a.photo), want: ['refund', 'exchange', 'credit'].includes(a.want) ? a.want : 'refund', status: 'requested', outcome: null, amount: 0, creditCode: '', replacementOrder: '', reply: '', timeline: [{ at: now(), what: 'Requested' }] }; db.put('returns', r); log(o, `Return ${r.number} requested`, 'client'); db.put('orders', o); return forClient(o) })
    },
    async upload(c: Ctx, a: { data: string }) { slow('up:' + c.ip, 120, 10); if (typeof a.data !== 'string' || a.data.length > 14e6 || !/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(a.data)) fail('Use a JPG, PNG or WebP photo under 10 MB'); return { url: c.save ? c.save(a.data) : a.data } },

    /* ===== client account ===== */
    async register(c: Ctx, a: { name: string; email: string; password: string; phone: string }) { slow('reg:' + c.ip, 10, 60); const email = str(a.email, 120, 'email').toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(email)) fail('Enter a valid email'); const u = await makeUser('client', str(a.name, 80, 'name'), email, String(a.password ?? ''), a.phone ? phone(a.phone) : ''); return { token: await session(u), user: pub(u) } },
    async login(c: Ctx, a: { email: string; password: string }) { const e = String(a.email ?? '').trim().toLowerCase(); slow('login:' + c.ip, 20, 15); slow('login:' + e, 10, 15); const u = byEmail(e, 'client'), h = await hashPw(String(a.password ?? ''), u?.salt ?? 'x'); if (!u || !same(h, u.hash)) return fail('Email or password is wrong', 401); return { token: await session(u), user: pub(u) } },
    async logout(c: Ctx, _: {}) { if (c.client) db.del('sessions', await sha(c.client)); return { ok: true } },
    async me(c: Ctx, _: {}) { const u = await who(c.client, 'client'); return { user: u ? pub(u) : null } },
    async saveMe(c: Ctx, a: { name: string; phone: string }) { const u = await me(c); u.name = str(a.name, 80, 'name'); u.phone = a.phone ? phone(a.phone) : ''; db.put('users', u); return { user: pub(u) } },
    async myOrders(c: Ctx, _: {}) { const u = await me(c); return db.all<Order>('orders').filter((o) => o.customerId === u.id).sort((x, y) => y.at - x.at).map(forClient) },
    async myDesigns(c: Ctx, _: {}) { const u = await me(c); return db.all<SavedDesign>('designs').filter((d) => d.userId === u.id).sort((x, y) => y.at - x.at) },
    async saveDesign(c: Ctx, a: { id?: string; title: string; design: any; image: string }) { const u = await me(c); try { checkDesign(a.design) } catch (e) { fail((e as Error).message) } const mine = db.all<SavedDesign>('designs').filter((d) => d.userId === u.id), old = a.id ? mine.find((d) => d.id === a.id) : null; if (!old && mine.length >= 60) fail('You can keep up to 60 designs'); const d: SavedDesign = { id: old?.id ?? rand(8), userId: u.id, title: str(a.title, 80, 'title', false) || 'My design', design: a.design, image: image(a.image), at: now() }; db.put('designs', d); return d },
    async dropDesign(c: Ctx, a: { id: string }) { const u = await me(c), d = db.get<SavedDesign>('designs', a.id); if (d?.userId === u.id) db.del('designs', d.id); return { ok: true } },

    /* ===== back office ===== */
    async adminLogin(c: Ctx, a: { email: string; password: string }) { const e = String(a.email ?? '').trim().toLowerCase(); slow('admin:' + c.ip, 10, 15); const u = byEmail(e, 'admin'), h = await hashPw(String(a.password ?? ''), u?.salt ?? 'x'); if (!u || !same(h, u.hash)) return fail('Email or password is wrong', 401); return { token: await session(u), user: pub(u) } },
    async adminLogout(c: Ctx, _: {}) { if (c.admin) db.del('sessions', await sha(c.admin)); return { ok: true } },
    async adminMe(c: Ctx, _: {}) { const u = await who(c.admin, 'admin'); return { user: u ? pub(u) : null } },
    async adminPassword(c: Ctx, a: { old: string; next: string }) { const u = await admin(c); slow('pw:' + u.id, 10, 15); if (!same(await hashPw(String(a.old ?? ''), u.salt), u.hash)) fail('The current password is wrong'); if (String(a.next ?? '').length < 8) fail('Use a password of at least 8 characters'); u.salt = rand(); u.hash = await hashPw(a.next, u.salt); db.put('users', u); const keep = c.admin ? await sha(c.admin) : ''; for (const s of db.all<Session>('sessions')) if (s.user === u.id && s.id !== keep) db.del('sessions', s.id); return { ok: true } },
    async adminAll(c: Ctx, _: {}) {
      await admin(c); const orders = db.all<Order>('orders').sort((a, b) => b.at - a.at)
      const people = new Map<string, { phone: string; name: string; email: string; zone: string; orders: number; spent: number; refused: number; last: number }>(); for (const o of orders) { const k = o.address.phone, p = people.get(k) ?? { phone: k, name: o.address.name, email: o.address.email, zone: o.address.zone, orders: 0, spent: 0, refused: 0, last: o.at }; p.orders++; if (o.status === 'delivered') p.spent += o.total - o.refunded; if (o.status === 'failed' || o.timeline.some((t) => t.what === 'Refused or not delivered')) p.refused++; people.set(k, p) }
      return { orders, returns: db.all<ReturnReq>('returns').sort((a, b) => b.at - a.at), products: products(), options: options(), coupons: db.all<Coupon>('coupons'), settings: settings() as Settings, moves: db.all<Move>('moves').sort((a, b) => b.at - a.at).slice(0, 300), people: [...people.values()] }
    },
    async setOrder(c: Ctx, a: { id: string; status?: OrderStatus; carrier?: string; tracking?: string; internal?: string; paid?: boolean; address?: Address }) {
      await admin(c); return db.tx(() => { const o = order(a.id)
        if (a.carrier != null) o.carrier = str(a.carrier, 60, 'carrier', false); if (a.tracking != null) o.tracking = str(a.tracking, 80, 'tracking', false); if (a.internal != null) o.internal = str(a.internal, 2000, 'note', false)
        if (a.address) { if (['shipped', 'delivered', 'cancelled'].includes(o.status)) fail('This order has already left'); o.address = cleanAddress(a.address); log(o, 'Address updated') }
        if (a.paid != null && o.pay !== 'refunded' && o.pay !== 'part-refunded') { o.pay = a.paid ? 'paid' : 'unpaid'; log(o, a.paid ? 'Payment received' : 'Payment marked as not received') }
        if (a.status && a.status !== o.status) { if (!NEXT[o.status].includes(a.status)) fail(`An order cannot go from ${o.status} to ${a.status}`); const back = o.status === 'failed'
          if (['packed', 'shipped'].includes(a.status) && o.items.some((i) => i.make && i.make !== 'done')) fail('Finish making every item first')
          if (a.status === 'cancelled') { if (back) { /* already given back when it came home */ } else if (['new', 'confirmed'].includes(o.status)) stock(o.items, 1, o.number + ' cancelled'); else stock(o.items, 1, o.number + ' cancelled', readyUntouched) }
          if (a.status === 'failed') stock(o.items, 1, o.number + ' came back', readyUntouched); if (back && a.status === 'packed') stock(o.items, -1, o.number + ' sent again', readyUntouched)
          o.status = a.status; log(o, { new: 'New', confirmed: 'Confirmed by phone', production: 'Being made', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', failed: 'Refused or not delivered', cancelled: 'Cancelled by the shop' }[a.status]); if (a.status === 'delivered' && o.payment === 'cod' && o.pay === 'unpaid') { o.pay = 'paid'; log(o, 'Cash collected', 'system') } }
        db.put('orders', o); return o })
    },
    async setMake(c: Ctx, a: { id: string; index: number; stage: MakeStage }) { await admin(c); return db.tx(() => { const o = order(a.id), i = o.items[a.index] ?? fail('Unknown item'); if (!STAGES.includes(a.stage) || !i.make) fail('Unknown step'); if (!['confirmed', 'production'].includes(o.status)) fail('Confirm the order first'); i.make = a.stage; if (o.status === 'confirmed' && a.stage !== 'queued') { o.status = 'production'; log(o, 'Being made') } db.put('orders', o); return o }) },
    async setReturn(c: Ctx, a: { id: string; action: 'approve' | 'reject' | 'receive' | 'close'; reply?: string; conditions?: ('resell' | 'damaged' | 'missing')[]; outcome?: 'refund' | 'exchange' | 'credit'; amount?: number }) {
      await admin(c); return db.tx(() => { const r = db.get<ReturnReq>('returns', a.id) ?? fail('Return not found', 404), o = order(r.orderId), step = (what: string) => r.timeline.push({ at: now(), what }); if (a.reply != null) r.reply = str(a.reply, 600, 'reply', false)
        if (a.action === 'approve' && r.status === 'requested') { r.status = 'approved'; step('Approved') } else if (a.action === 'reject' && r.status === 'requested') { if (!r.reply) fail('Tell the client why'); r.status = 'rejected'; step('Rejected'); log(o, `Return ${r.number} rejected`) }
        else if (a.action === 'receive' && r.status === 'approved') { r.lines.forEach((l, n) => { const cond = a.conditions?.[n] ?? 'damaged'; l.condition = cond; const i = o.items[l.index]; if (cond === 'resell' && readyUntouched(i) && i.productId) useProduct(i.productId, l.qty, r.number + ' returned') }); r.status = 'received'; step('Received and checked') }
        else if (a.action === 'close' && (r.status === 'received' || r.status === 'approved')) {
          const max = Math.min(o.total - o.refunded, r.lines.reduce((n, l) => n + o.items[l.index].unit * l.qty, 0)), out = a.outcome ?? r.want; r.outcome = out
          if (out === 'exchange') { const items = r.lines.map((l) => ({ ...structuredClone(o.items[l.index]), qty: l.qty, make: o.items[l.index].make ? ('queued' as const) : null })); const n = create(items, o.address, { customerId: o.customerId, delivery: o.delivery, status: 'confirmed', payment: o.payment, pay: 'paid', fromReturn: r.number }); log(n, `Replacement for ${o.number}`, 'system'); db.put('orders', n); r.replacementOrder = n.number; step(`Replacement ${n.number} created`) }
          else { const amt = int(a.amount ?? max, 0, max, 'amount'); r.amount = amt; if (out === 'refund') { o.refunded += amt; if (amt) o.pay = o.refunded >= o.total ? 'refunded' : 'part-refunded'; step('Refunded') } else { const code = 'CREDIT-' + rand(4).toUpperCase(); db.put('coupons', { id: rand(8), code, kind: 'amount', value: amt, min: 0, limit: 1, used: 0, until: now() + 365 * 864e5, on: true, note: `Credit for ${r.number}` } as Coupon); r.creditCode = code; o.refunded += amt; step('Store credit given') } }
          r.status = 'closed'; log(o, `Return ${r.number} closed`); db.put('orders', o)
        } else fail('This step is not possible now'); db.put('returns', r); if (a.action === 'reject') db.put('orders', o); return r })
    },
    async saveProduct(c: Ctx, a: { product: Product }) { await admin(c); const p = a.product, old = p.id ? db.get<Product>('products', p.id) : null; try { checkDesign(p.design) } catch (e) { fail((e as Error).message) } const slug = (p.slug || p.title?.en || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item-' + rand(3); if (products().some((x) => x.slug === slug && x.id !== old?.id)) fail('Another product already uses this name'); const words = (v: any, n: string, m: number) => { const en = str(v?.en, m, n); return { en, fr: str(v?.fr, m, n, false) || en, ar: str(v?.ar, m, n, false) || en } }
      const next: Product = { id: old?.id ?? rand(8), slug, title: words(p.title, 'name', 80), blurb: words(p.blurb, 'description', 400), category: ['notebook', 'planner', 'board'].includes(p.category) ? p.category : 'notebook', design: p.design, price: int(p.price, 0, 1e7, 'price'), compareAt: p.compareAt ? int(p.compareAt, 0, 1e7, 'old price') : null, cost: int(p.cost ?? 0, 0, 1e7, 'cost'), stock: int(p.stock, 0, 1e6, 'stock'), low: int(p.low ?? 5, 0, 1e6, 'low stock'), tags: (p.tags ?? []).filter((t) => ['new', 'best', 'gift', 'student'].includes(t)), personal: !!p.personal && p.category !== 'board', live: !!p.live, image: image(p.image), image2: image(p.image2), createdAt: old?.createdAt ?? now(), sold: old?.sold ?? 0 }
      return db.tx(() => { move(next.id, next.title.en, next.stock - (old?.stock ?? 0), old ? 'Corrected by hand' : 'First stock'); db.put('products', next); return next }) },
    async dropProduct(c: Ctx, a: { id: string }) { await admin(c); db.del('products', a.id); return { ok: true } },
    async saveOption(c: Ctx, a: { id: string; price: number; cost: number; stock: number | null; low: number; on: boolean }) { await admin(c); return db.tx(() => { const o = db.get<Option>('options', a.id) ?? fail('Unknown part'); const st = a.stock == null ? null : int(a.stock, 0, 1e7, 'stock'); if (st != null && o.stock != null) move(o.id, o.name, st - o.stock, 'Corrected by hand'); Object.assign(o, { price: int(a.price, 0, 1e7, 'price'), cost: int(a.cost, 0, 1e7, 'cost'), stock: st, low: int(a.low, 0, 1e7, 'low stock'), on: !!a.on }); db.put('options', o); return o }) },
    async saveCoupon(c: Ctx, a: { coupon: Coupon }) { await admin(c); const k = a.coupon, code = str(k.code, 30, 'code').toUpperCase().replace(/\s/g, ''), old = k.id ? db.get<Coupon>('coupons', k.id) : null; if (db.all<Coupon>('coupons').some((x) => x.code === code && x.id !== old?.id)) fail('This code already exists'); if (!['percent', 'amount', 'shipping'].includes(k.kind)) fail('Choose a type'); const n: Coupon = { id: old?.id ?? rand(8), code, kind: k.kind, value: k.kind === 'shipping' ? 0 : int(k.value, 1, k.kind === 'percent' ? 100 : 1e7, 'value'), min: int(k.min || 0, 0, 1e7, 'minimum'), limit: k.limit ? int(k.limit, 1, 1e6, 'limit') : null, used: old?.used ?? 0, until: k.until || null, on: !!k.on, note: str(k.note, 120, 'note', false) }; db.put('coupons', n); return n },
    async dropCoupon(c: Ctx, a: { id: string }) { await admin(c); db.del('coupons', a.id); return { ok: true } },
    async saveSettings(c: Ctx, a: { settings: Settings }) { await admin(c); const s = settings(), n = a.settings, t = (v: any, m: number) => str(v, m, 'setting', false); Object.assign(s, { shop: t(n.shop, 40) || 'NoteB', email: t(n.email, 120), phone: t(n.phone, 40), address: t(n.address, 200), whatsapp: t(n.whatsapp, 40), instagram: t(n.instagram, 60), makeDays: t(n.makeDays, 20), freeOver: n.freeOver == null ? null : int(n.freeOver, 0, 1e8, 'free delivery'), returnDays: int(n.returnDays, 0, 365, 'return days'), returnCustomOnlyFaulty: !!n.returnCustomOnlyFaulty, payments: { cod: !!n.payments.cod, transfer: !!n.payments.transfer, transferInfo: t(n.payments.transferInfo, 400) }, zones: s.zones.map((z) => { const m = n.zones.find((x) => x.id === z.id); return m ? { ...z, home: int(m.home, 0, 1e6, z.name), pickup: m.pickup == null ? null : int(m.pickup, 0, 1e6, z.name), days: t(m.days, 20), on: !!m.on } : z }) }); if (!s.payments.cod && !s.payments.transfer) fail('Keep at least one payment method on'); db.put('kv', s as any); return s as Settings },
    /** Not reachable from the network: the host uses these once at start. */
    _: { makeUser, session, hasAdmin: () => db.all<Account>('users').some((u) => u.role === 'admin') },
  }
}
export type Service = ReturnType<typeof makeService>
export class MemoryStore implements Store {
  data: Record<string, Record<string, any>>; changed: () => void
  constructor(data: Record<string, Record<string, any>> = {}, changed = () => {}) { this.data = data; this.changed = changed }
  all<T>(c: string) { return Object.values(this.data[c] ?? {}).map((x) => structuredClone(x)) as T[] }
  get<T>(c: string, id: string) { const x = this.data[c]?.[id]; return x ? (structuredClone(x) as T) : null }
  put(c: string, d: { id: string }) { (this.data[c] ??= {})[d.id] = structuredClone(d); this.changed() }
  del(c: string, id: string) { delete this.data[c]?.[id]; this.changed() }
  tx<T>(f: () => T) { const old = structuredClone(this.data); try { return f() } catch (e) { this.data = old; throw e } }
}
