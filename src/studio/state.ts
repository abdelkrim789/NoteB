import { create } from 'zustand'
import type { BoardDesign, BoardItem, BookDesign, Design, El, Side } from '../../shared/types.ts'
import { art, checkDesign, CHARMS, CLOTH, newBoard, newBook, uid } from '../../shared/catalog.ts'
import { PATTERNS } from '../art/patterns.ts'
import { getLang, keep, t } from '../core.ts'

export type Kind = 'notebook' | 'planner' | 'board'
interface S { kind: Kind; d: Design; past: Design[]; next: Design[]; sel: string | null; tab: string; side: Side; title: string; last: string; stamp: number; base: Design | null
  open(kind: Kind, from?: Design, title?: string): void; edit(f: (d: any) => void, key?: string): void; trial(f: (d: any) => void): void; settle(keep: boolean): void; undo(): void; redo(): void; pick(id: string | null): void; setTab(t: string): void; setSide(s: Side): void }
const draft = (k: Kind) => 'nb.draft.' + k
function start(kind: Kind): Design { try { const d = JSON.parse(keep.get(draft(kind)) ?? 'null'); if (d) { checkDesign(d); return d } } catch { /* start fresh */ } return fresh(kind) }
export function fresh(kind: Kind): Design { const l = getLang(); if (kind === 'board') return newBoard({ items: [{ id: uid(), type: 'photo', x: .24, y: .38, scale: 1.2, rot: -4, color: '#a9d3ee', motif: 'mountain', text: '' }, { id: uid(), type: 'pin', x: .24, y: .22, scale: 1, rot: 0, color: '#e4344f' }, { id: uid(), type: 'quote', x: .58, y: .4, scale: 1.3, rot: 2, color: '#5b0f2b', text: t('This is my year') }] }); return newBook(kind, kind === 'planner' ? { lang: l, accent: '#0f5e78', sides: { front: art('#ffb03a', 'sunrays'), back: art('#ffb03a'), spine: art('#5b0f2b'), inside: art('#ff7a59') }, extras: { elastic: '#5b0f2b', ribbon: '#e4344f', pocket: false, pen: null, charm: null, corners: null, edges: null, stickers: false } } : { lang: l, sides: { front: art('#ffc9d6', 'cutouts'), back: art('#ffc9d6'), spine: art('#5b0f2b'), inside: art('#ffb03a') } }) }
/** Set while the owner designs a product for the shelf: the studio then hands the design back instead of selling it. */
export const shelf: { job: null | { product: any }; done: any } = { job: null, done: null }
/** What another page asks the studio to do when it opens: open a maker, or put a finished cover on the book. */
export const ask: { maker: string | null; make: ((d: any) => void) | null } = { maker: null, make: null }
let saveT = 0
export const useStudio = create<S>((set, get) => ({
  kind: 'notebook', d: newBook(), past: [], next: [], sel: null, tab: 'look', side: 'front', title: '', last: '', stamp: 0, base: null,
  open(kind, from, title = '') { const d = from ? structuredClone(from) : start(kind); set({ kind, d, past: [], next: [], sel: null, tab: 'look', side: 'front', title, last: '', base: null }) },
  /** Edits with the same key within a second, such as dragging a slider, count as one step for undo. */
  edit(f, key = '') { const s = get(), d = structuredClone(s.d), now = Date.now(); f(d); const merge = key && key === s.last && now - s.stamp < 1000; set({ d, past: merge ? s.past : [...s.past.slice(-79), s.d], next: [], last: key, stamp: now }); clearTimeout(saveT); saveT = window.setTimeout(() => shelf.job || keep.set(draft(get().kind), JSON.stringify(get().d)), 400) },
  /** Tries something on the model. Every new try starts again from the same design, and all of them are one step for undo. */
  trial(f) { const s = get(), base = s.base ?? s.d, d = structuredClone(base); f(d); set({ d, base, past: s.base ? s.past : [...s.past.slice(-79), base], next: [], last: '' }) },
  settle(ok) { const s = get(); if (!s.base) return; if (ok) { set({ base: null, last: '' }); if (!shelf.job) keep.set(draft(s.kind), JSON.stringify(s.d)) } else set({ d: s.base, base: null, past: s.past.slice(0, -1), last: '' }) },
  undo() { const s = get(), p = s.past.at(-1); if (p) set({ d: p, past: s.past.slice(0, -1), next: [s.d, ...s.next], last: '' }) },
  redo() { const s = get(), n = s.next[0]; if (n) set({ d: n, next: s.next.slice(1), past: [...s.past, s.d], last: '' }) },
  pick(sel) { set({ sel }) }, setTab(tab) { set({ tab }) }, setSide(side) { set({ side }) },
}))
export const selected = (s: S): El | BoardItem | undefined => (s.sel ? (s.d.kind === 'board' ? s.d.items : s.d.els).find((e: any) => e.id === s.sel) : undefined)

const any = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
/** Colour families that sit well together: ground, spine, inside, accent. */
const LOOKS: [string, string, string, string][] = [['#ffc9d6', '#5b0f2b', '#ffb03a', '#e4344f'], ['#0f5e78', '#ffb03a', '#a9d3ee', '#0f5e78'], ['#123c36', '#ffc9d6', '#dff06a', '#2f6b4f'], ['#fff4e2', '#e4344f', '#a9d3ee', '#e4344f'], ['#cbb6f0', '#2b2f77', '#ffe169', '#7a5cc0'], ['#ffb03a', '#9e1b3c', '#ffc9d6', '#9e1b3c'], ['#2b2f77', '#ffe169', '#cbb6f0', '#2b2f77'], ['#a9d3ee', '#0f5e78', '#ffe169', '#0f5e78']]
export function surprise(d: Design): void {
  if (d.kind === 'board') { d.surface = any(['cork', 'felt', 'linen', 'canvas'] as const); d.frame = any(['oak', 'walnut', 'white', 'brass'] as const); d.color = d.surface === 'cork' ? '#c99a66' : any(['#f59ab5', '#123c36', '#2b2f77', '#e9dcc6', '#0f5e78', '#ffb03a']); const c = ['#e4344f', '#ffb03a', '#0f5e78', '#5b0f2b', '#7fb069', '#a9d3ee', '#ffc9d6']; for (const i of d.items) if (i.type !== 'sprig') i.color = any(c); return }
  const [a, s, i, x] = any(LOOKS), p = any(Object.keys(PATTERNS)), P = PATTERNS[p], own = Math.random() < .55, ground = own ? P.ground : a
  d.sides.front = art(ground, p, own ? [] : [s, x === a ? i : x, i, '#ffffff'], any([.8, 1, 1.25])); d.sides.back = Math.random() < .5 ? structuredClone(d.sides.front) : art(ground); d.sides.spine = art(s); d.sides.inside = art(i); d.accent = x; d.cover = any(['matte', 'gloss', 'linen', 'velvet'] as const); d.extras.elastic = Math.random() < .8 ? any([s, x, '#141012']) : null; d.extras.ribbon = any([x, i, s]); d.extras.charm = Math.random() < .6 ? { shape: any(CHARMS), metal: any(['gold', 'silver', 'rose'] as const) } : null; d.extras.corners = Math.random() < .25 ? 'gold' : null
}
export const STARTS: { name: string; kinds: Kind[]; make: (d: BookDesign) => void }[] = [
  { name: 'Student', kinds: ['notebook'], make: (d) => { Object.assign(d, { size: 'b5', binding: 'wire', cover: 'gloss', accent: '#0f5e78', sections: [{ id: uid(), type: 'cornell', pages: 80 }, { id: uid(), type: 'grid', pages: 48 }] }); d.sides.front = art('#a9d3ee', 'scallop'); d.sides.back = art('#0f5e78'); d.sides.inside = art('#ffe169'); d.extras = { ...d.extras, elastic: '#ffb03a', ribbon: null, pocket: true, stickers: true, charm: null } } },
  { name: 'Artist', kinds: ['notebook'], make: (d) => { Object.assign(d, { size: 'a4', binding: 'wire', cover: 'kraft', wire: 'black', sections: [{ id: uid(), type: 'blank', pages: 96 }] }); d.paper = { tone: 'white', gsm: 120 }; d.sides.front = art('#cfa97c'); d.sides.back = art('#cfa97c'); d.sides.inside = art('#141012'); d.extras = { ...d.extras, elastic: '#141012', ribbon: null, pen: '#141012', charm: null } } },
  { name: 'A gift', kinds: ['notebook', 'planner'], make: (d) => { d.cover = 'velvet'; d.binding = 'sewn'; d.sides.front = art('#5b0f2b'); d.sides.back = art('#5b0f2b'); d.sides.spine = art('#3d0a1e'); d.sides.inside = art('#ffc9d6', 'dots', ['#9e1b3c']); d.extras = { ...d.extras, elastic: null, ribbon: '#ffb03a', corners: 'gold', edges: '#d9a441', charm: { shape: 'heart', metal: 'gold' } }; d.accent = '#9e1b3c'; d.els = [{ id: uid(), side: 'front', type: 'motif', motif: 'bloom', x: .5, y: .4, size: .42, rot: 0, color: '#ffffff', finish: 'gold' }, { id: uid(), side: 'front', type: 'text', text: getLang() === 'ar' ? 'لكِ' : getLang() === 'fr' ? 'pour toi' : 'for you', font: getLang() === 'ar' ? 'Aref Ruqaa' : 'Young Serif', x: .5, y: .68, size: .14, rot: 0, color: '#ffffff', finish: 'gold' }] } },
  { name: 'Work', kinds: ['planner'], make: (d) => { Object.assign(d, { cover: 'leather', binding: 'sewn', accent: '#123c36', sections: [{ id: uid(), type: 'project', pages: 32 }, { id: uid(), type: 'weekly', pages: 112 }, { id: uid(), type: 'dotted', pages: 32 }] }); d.sides.front = art('#123c36'); d.sides.back = art('#123c36'); d.sides.spine = art('#0b2622'); d.sides.inside = art('#e9dcc6'); d.els = []; d.extras = { ...d.extras, elastic: null, ribbon: '#ffb03a', pen: '#0b2622', corners: 'gold', charm: null } } },
  { name: 'Home', kinds: ['planner'], make: (d) => { Object.assign(d, { size: 'b5', binding: 'wire', cover: 'gloss', wire: 'rose', accent: '#2f6b4f', sections: [{ id: uid(), type: 'budget', pages: 48 }, { id: uid(), type: 'meals', pages: 64 }, { id: uid(), type: 'recipe', pages: 32 }] }); d.sides.front = art('#123c36', 'meadow'); d.sides.back = art('#123c36', 'meadow'); d.sides.inside = art('#ffc9d6'); d.els = []; d.extras = { ...d.extras, elastic: '#ffb03a', ribbon: null, pocket: true, charm: null } } },
  { name: 'Reader', kinds: ['notebook'], make: (d) => { Object.assign(d, { size: 'a5', binding: 'sewn', cover: 'linen', accent: '#2b2f77', sections: [{ id: uid(), type: 'reading', pages: 64 }, { id: uid(), type: 'lined', pages: 96 }] }); d.sides.front = art('#2b2f77', 'night'); d.sides.back = art('#2b2f77', 'night'); d.sides.spine = art('#ffb03a'); d.sides.inside = art('#cbb6f0'); d.extras = { ...d.extras, elastic: '#ffb03a', ribbon: '#ffb03a', charm: { shape: 'moon', metal: 'silver' } } } },
]
export { CLOTH }
export type { BoardDesign }
