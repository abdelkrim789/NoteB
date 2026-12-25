import express from 'express'
import cookies from 'cookie-parser'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { makeService, Oops, type Store } from '../shared/service.ts'

const DIR = resolve(process.env.DATA_DIR ?? 'data'), UP = join(DIR, 'uploads'), PORT = Number(process.env.PORT ?? 4000), PROD = process.env.NODE_ENV === 'production'
mkdirSync(UP, { recursive: true })
const sql = new DatabaseSync(join(DIR, 'shop.db')); sql.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS docs (c TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, PRIMARY KEY (c, id)) WITHOUT ROWID')
const q = { all: sql.prepare('SELECT doc FROM docs WHERE c = ?'), get: sql.prepare('SELECT doc FROM docs WHERE c = ? AND id = ?'), put: sql.prepare('INSERT INTO docs (c, id, doc) VALUES (?, ?, ?) ON CONFLICT (c, id) DO UPDATE SET doc = excluded.doc'), del: sql.prepare('DELETE FROM docs WHERE c = ? AND id = ?') }
const store: Store = {
  all: (c) => q.all.all(c).map((r) => JSON.parse(r.doc as string)), get: (c, id) => { const r = q.get.get(c, id); return r ? JSON.parse(r.doc as string) : null },
  put: (c, d) => void q.put.run(c, d.id, JSON.stringify(d)), del: (c, id) => void q.del.run(c, id),
  tx: (f) => { sql.exec('BEGIN IMMEDIATE'); try { const r = f(); sql.exec('COMMIT'); return r } catch (e) { sql.exec('ROLLBACK'); throw e } },
}
const api = makeService(store)
if (!api._.hasAdmin()) { const email = (process.env.ADMIN_EMAIL ?? 'admin@shop.local').toLowerCase(), pw = process.env.ADMIN_PASSWORD ?? randomBytes(9).toString('base64url'); await api._.makeUser('admin', 'Shop owner', email, pw); console.log(`Back office account created: ${email}${process.env.ADMIN_PASSWORD ? '' : `  password: ${pw}  (change it in Settings)`}`) }

const app = express(); app.disable('x-powered-by'); if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))
app.use((_, r, n) => { r.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" }); n() })
app.use(cookies()); app.use('/api', express.json({ limit: '16mb' }))
const save = (d: string) => { const m = /^data:image\/(\w+);base64,(.+)$/.exec(d)!, b = Buffer.from(m[2], 'base64'), kind = b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.subarray(1, 4).toString() === 'PNG' ? 'png' : b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null; if (!kind) throw new Oops('This file is not a photo we can read'); const name = `${randomBytes(16).toString('hex')}.${kind}`; writeFileSync(join(UP, name), b); return '/uploads/' + name }
app.post('/api/:name', async (req, res) => {
  const name = req.params.name, f = (api as any)[name]
  try {
    if (name.startsWith('_') || !Object.hasOwn(api, name) || typeof f !== 'function') throw new Oops('Unknown call', 404)
    if (req.get('x-shop') !== '1') throw new Oops('Bad request') // a cross-site form cannot set this header
    const out: any = await f({ client: req.cookies.nb_client ?? null, admin: req.cookies.nb_admin ?? null, ip: req.ip ?? '', save }, req.body ?? {})
    if (out && typeof out === 'object' && 'token' in out) { const ad = name === 'adminLogin'; res.cookie(ad ? 'nb_admin' : 'nb_client', out.token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: (ad ? 12 : 24 * 60) * 36e5, path: '/' }); delete out.token }
    if (name === 'logout') res.clearCookie('nb_client'); if (name === 'adminLogout') res.clearCookie('nb_admin')
    res.json(out)
  } catch (e) { if (e instanceof Oops) res.status(e.status).json({ error: e.message }); else { console.error(e); res.status(500).json({ error: 'Something went wrong on our side. Please try again.' }) } }
})
app.use('/uploads', express.static(UP, { maxAge: '365d', immutable: true, index: false }))
const dist = resolve('dist')
if (existsSync(dist)) { app.use('/assets', express.static(join(dist, 'assets'), { maxAge: '365d', immutable: true })); app.use(express.static(dist, { index: false })); app.get(/.*/, (_, r) => r.sendFile(join(dist, 'index.html'))) }
app.listen(PORT, () => console.log(`Shop running on http://localhost:${PORT}`))
