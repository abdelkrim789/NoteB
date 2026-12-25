import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Minus, Plus } from 'lucide-react'
import type { BookDesign, Design, OwnPage, Side } from '../../shared/types.ts'
import { Show, type View } from '../engine/show.ts'
import { artPics, drawSide, fontsReady, picsReady, sideSize } from '../art/render.ts'
import { PATTERNS } from '../art/patterns.ts'
import { drawMotif } from '../art/motifs.ts'
import { drawPage } from '../art/pages.ts'
import { SWATCHES } from '../../shared/catalog.ts'
import { getLang, go, href, t } from '../core.ts'

export function A({ to, children, ...p }: { to: string; children: ReactNode; className?: string; 'aria-label'?: string; 'aria-current'?: any; onClick?: () => void }) { return <a {...p} href={href(to)} onClick={(e) => { p.onClick?.(); if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to) }}>{children}</a> }
/** A framed canvas-drawn thumbnail that redraws only when its key changes. */
export function Draw({ w, h, k, draw, className }: { w: number; h: number; k: string; draw: (c: CanvasRenderingContext2D) => void; className?: string }) { const r = useRef<HTMLCanvasElement>(null); useEffect(() => { const c = r.current!, q = 2; c.width = w * q; c.height = h * q; const g = c.getContext('2d')!; const f = () => { g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h); draw(g) }; f(); let live = true; fontsReady().then(() => live && f()); return () => { live = false } }, [k]); return <canvas ref={r} className={className} style={{ aspectRatio: `${w}/${h}` }} aria-hidden /> }
export const PatternPic = ({ id, color, ink, scale = 1 }: { id: string; color: string; ink: string[]; scale?: number }) => <Draw w={74} h={96} k={[id, color, ink, scale].join()} draw={(c) => { const s = .62; c.scale(s, s); c.fillStyle = color; c.fillRect(0, 0, 130, 170); PATTERNS[id]?.draw(c, 74 / s, 96 / s, ink.length ? ink : PATTERNS[id].ink, scale, color) }} />
export const MotifPic = ({ id, a, b }: { id: string; a: string; b: string }) => <Draw w={52} h={52} k={id + a + b} draw={(c) => { c.translate(26, 26); drawMotif(c, id, 22, a, b) }} />
export const PagePic = ({ type, accent, tone = 'ivory', lang = getLang(), page }: { type: string; accent: string; tone?: any; lang?: any; page?: OwnPage }) => <Draw w={74} h={105} k={type + accent + tone + lang + (page ? JSON.stringify(page) : '')} draw={(c) => { c.scale(.5, .5); drawPage(c, type, 148, 210, accent, tone, true, true, 2.4, lang, page) }} />

/** The front (or another side) of a design, flat. Photos appear as soon as they have loaded. */
export const SidePic = ({ d, side = 'front', w = 92 }: { d: BookDesign; side?: Side; w?: number }) => { const s = sideSize(d, side), h = Math.round((w * s.h) / s.w), k = JSON.stringify([d.sides[side], d.els.filter((e) => e.side === side), d.size]); const [n, set] = useState(0); useEffect(() => { let live = true; picsReady(artPics(d)).then(() => live && set((v) => v + 1)); return () => { live = false } }, [k]); return <Draw w={w} h={h} k={k + n} draw={(c) => { c.scale(w / s.w, w / s.w); drawSide(c, d, side) }} /> }

export function Colors({ value, onPick, list = SWATCHES, none, label }: { value: string | null; onPick: (c: string | null) => void; list?: string[]; none?: boolean; label: string }) { return <div className="swatches" role="group" aria-label={label}>{none && <button type="button" className="sw none" aria-pressed={value == null} aria-label={t('None')} onClick={() => onPick(null)} />}{list.map((c) => <button type="button" key={c} className="sw" style={{ background: c }} aria-pressed={value?.toLowerCase() === c} aria-label={c} onClick={() => onPick(c)} />)}<label className="sw any" aria-label={t('Any colour')}><input type="color" value={value ?? '#e4344f'} onChange={(e) => onPick(e.target.value)} /></label></div> }
export function Seg<T extends string>({ value, onPick, items, label }: { value: T; onPick: (v: T) => void; items: { id: T; name: string; off?: boolean }[]; label: string }) { return <div className="seg" role="group" aria-label={label}>{items.map((i) => <button type="button" key={i.id} aria-pressed={value === i.id} disabled={i.off} onClick={() => onPick(i.id)}>{i.name}</button>)}</div> }
export const Qty = ({ value, onChange, min = 1 }: { value: number; onChange: (n: number) => void; min?: number }) => <div className="qty"><button type="button" aria-label={t('Less')} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={16} /></button><b aria-live="polite">{value}</b><button type="button" aria-label={t('More')} onClick={() => onChange(value + 1)}><Plus size={16} /></button></div>
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label> }
export function Sheet({ open, onClose, title, children, side = 'end' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; side?: 'end' | 'mid' }) { const r = useRef<HTMLDialogElement>(null); useEffect(() => { const d = r.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open]); return <dialog ref={r} className={'sheet ' + side} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === r.current) onClose() }}>{open && <div className="sheet-in"><header><h2>{title}</h2><button type="button" className="icon" aria-label={t('Close')} onClick={onClose}><X size={22} /></button></header>{children}</div>}</dialog> }

/** A design you can turn, open and take apart. */
export function Viewer({ design, view = 'closed', spin = 0, className, children, wheel = false, onShow, intro }: { design: Design; view?: View; spin?: number; className?: string; children?: ReactNode; wheel?: boolean; onShow?: (s: Show) => void; intro?: boolean }) {
  const box = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null), show = useRef<Show | null>(null), [bad, setBad] = useState(false)
  useEffect(() => { let live = true; try { const s = new Show(box.current!, { wheel, intro }); show.current = s; s.view = view; s.stage.spin = spin; if (!className?.includes('mini')) s.stage.inset = { top: 30, bottom: 72, left: 0, right: 0 }; s.set(design); s.labels(tags.current!, () => {}, partName); s.stage.drag.tap = (h) => { const b = s.book; if (b && b.mode === 'open' && h) b.goto(b.spread + (h.object.userData.page === 'left' ? -1 : 1)) }; fontsReady().then(() => { if (live && s.book) { for (const k of ['front', 'back', 'spine', 'inside'] as const) s.book.paint(k); s.stage.wake() } }); onShow?.(s) } catch { setBad(true) } return () => { live = false; show.current?.dispose(); show.current = null } }, [])
  useEffect(() => { show.current?.set(design) }, [JSON.stringify(design)])
  useEffect(() => { const s = show.current; if (!s) return; s.stage.spin = view === 'closed' ? spin : 0; if (s.view !== view) s.go(view) }, [view, spin])
  return <div ref={box} className={'viewer ' + (className ?? '')}>{bad && <p className="nogl">{t('This device cannot show 3D. You can still order below.')}</p>}<div ref={tags} className="tags" />{children}</div>
}
/** "Dotted, 96 pages" and other part names, translated piece by piece. */
export function partName(s: string) { const m = /^(.+), (\d+) pages$/.exec(s); return m ? t('{a}, {n} pages', { a: t(m[1]), n: m[2] }) : t(s) }
