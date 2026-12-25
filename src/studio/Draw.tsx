import { useEffect, useRef, useState } from 'react'
import { Check, Eraser, PenLine, Undo2, X } from 'lucide-react'
import type { BookDesign, Ink, Side, Stroke } from '../../shared/types.ts'
import { drawStroke, mirrored, thin } from '../art/ink.ts'
import { drawSide, sideSize } from '../art/render.ts'
import { Colors, Seg } from '../ui/bits.tsx'
import { t } from '../core.ts'

const BRUSH = [['pen', 'Pen'], ['nib', 'Calligraphy'], ['marker', 'Marker'], ['dots', 'Dots']] as const
/** A sheet to draw on with a finger. With `on`, the client draws straight on that side of the book. */
export function DrawPad({ on, start, title, onDone, onClose }: { on?: { d: BookDesign; side: Side }; start?: Ink | null; title: string; onDone: (i: Ink, plain: boolean) => void; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null), box = useRef<HTMLDivElement>(null), c = useRef<HTMLCanvasElement>(null), back = useRef<HTMLCanvasElement>(null), done = useRef<HTMLCanvasElement | null>(null)
  const ratio = on ? (() => { const s = sideSize(on.d, on.side); return s.h / s.w })() : start?.ratio && start.ratio > .5 && start.ratio < 2 ? start.ratio : 1
  const [s, setS] = useState<Stroke[]>(() => (start ? start.s.map((k) => ({ ...k, p: [...k.p] })) : [])), [sym, setSym] = useState(start?.sym ?? 0), [b, setB] = useState<Stroke['b']>('pen'), [col, setCol] = useState('#5b0f2b'), [w, setW] = useState(16), now = useRef<Stroke | null>(null), [size, setSize] = useState(0), [plain, setPlain] = useState(false), busy = !!on && (!!on.d.sides[on.side].pattern || on.d.els.some((e) => e.side === on.side))
  useEffect(() => { dlg.current!.showModal(); const r = new ResizeObserver(() => { const q = box.current!.getBoundingClientRect(); setSize(Math.floor(Math.min(q.width, q.height / ratio))) }); r.observe(box.current!); return () => r.disconnect() }, [])
  const q = Math.min(2, devicePixelRatio || 1), set = (g: CanvasRenderingContext2D) => { g.setTransform(1, 0, 0, 1, 0, 0); g.scale((size * q) / 1000, (size * q) / 1000) }
  useEffect(() => { if (!size || !on) return; const g = back.current!.getContext('2d')!, m = sideSize(on.d, on.side), f = () => { g.setTransform((size * q) / m.w, 0, 0, (size * q) / m.w, 0, 0); if (plain) { g.fillStyle = on.d.sides[on.side].color; g.fillRect(0, 0, m.w, m.h) } else drawSide(g, on.d, on.side, 'ink', f) }; f() }, [size, plain])
  // finished strokes are kept on a layer of their own, so a long drawing stays quick
  const paint = (all = false) => { const g = c.current?.getContext('2d'); if (!g || !size) return; const W = c.current!.width, H = c.current!.height; done.current ??= document.createElement('canvas'); const o = done.current; if (all || o.width !== W || o.height !== H) { o.width = W; o.height = H; const z = o.getContext('2d')!; set(z); mirrored(z, sym, ratio, () => s.forEach((k) => drawStroke(z, k))) } g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(o, 0, 0); if (now.current) { set(g); mirrored(g, sym, ratio, () => drawStroke(g, now.current!)) } }
  useEffect(() => paint(true), [s, sym, size])
  const at = (e: { clientX: number; clientY: number }) => { const r = c.current!.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000 * ratio)] }
  const down = (e: React.PointerEvent) => { if (!e.isPrimary) { now.current = null; paint(); return } e.preventDefault(); c.current!.setPointerCapture(e.pointerId); now.current = { c: col, w: b === 'nib' ? w * 1.7 : b === 'marker' ? w * 2.6 : w, b, p: at(e) }; paint() }
  const move = (e: React.PointerEvent) => { const k = now.current; if (!k || !e.isPrimary) return; for (const m of (e.nativeEvent as any).getCoalescedEvents?.() ?? [e]) { const [x, y] = at(m), n = k.p.length; if (Math.hypot(x - k.p[n - 2], y - k.p[n - 1]) > 4) k.p.push(x, y) } paint() }
  const up = () => { const k = now.current; now.current = null; if (!k) return; k.w = Math.min(300, k.w); k.p = thin(k.p).map((v) => Math.max(-1900, Math.min(6900, v))); setS((q) => (q.length < 380 ? [...q, k] : q)) }
  return <dialog ref={dlg} className="pad" aria-label={title} onClose={onClose}>
    <header><button className="icon" aria-label={t('Close')} onClick={onClose}><X size={22} /></button><h2>{title}</h2><button className="icon" aria-label={t('Undo')} disabled={!s.length} onClick={() => setS((q) => q.slice(0, -1))}><Undo2 size={21} /></button><button className="icon" aria-label={t('Start over')} disabled={!s.length} onClick={() => setS([])}><Eraser size={21} /></button></header>
    <div className="pad-in" ref={box}>{!!size && <div className="paper" data-plain={!on || undefined} style={{ width: size, height: size * ratio }}><canvas ref={back} width={size * q} height={size * ratio * q} /><canvas ref={c} width={size * q} height={size * ratio * q} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />{!s.length && <p>{t('Draw here with your finger')}</p>}</div>}</div>
    <footer><Colors label={t('Colour')} list={['#5b0f2b', '#e4344f', '#ffb03a', '#ffe169', '#2f6b4f', '#0f5e78', '#2b2f77', '#f59ab5', '#ffffff', '#141012']} value={col} onPick={(v) => setCol(v!)} />
      <Seg label={t('Brush')} value={b} onPick={setB} items={BRUSH.map(([id, name]) => ({ id, name: t(name) }))} />
      <div className="pad-row"><label className="slide"><span>{t('Thickness')}</span><input type="range" min={4} max={60} value={w} onChange={(e) => setW(Number(e.target.value))} /></label><div className="seg" role="group" aria-label={t('Mirror')}>{[0, 2, 8].map((n) => <button key={n} aria-pressed={sym === n} onClick={() => setSym(n)}>{t(n === 0 ? 'Freehand' : n === 2 ? 'Mirror' : 'Star')}</button>)}</div></div>
      {busy && <label className="check1"><input type="checkbox" checked={plain} onChange={(e) => setPlain(e.target.checked)} />{t('Start from an empty cover')}</label>}
      <button className="cta wide" disabled={!s.length} onClick={() => onDone({ s, sym, ratio }, plain)}>{s.length ? <Check size={19} /> : <PenLine size={19} />}{t('Use my drawing')}</button></footer>
  </dialog>
}
