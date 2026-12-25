import type { Art, BoardDesign, BookDesign, Design, Option, OwnPage, PriceLine } from './types.ts'

/* ---------- Physical facts, in millimetres. The 3D model, the price and the print file all read these. ---------- */
export const SIZES = {
  a6: { w: 105, h: 148, name: 'Pocket A6' },
  a5: { w: 148, h: 210, name: 'Classic A5' },
  b5: { w: 176, h: 250, name: 'Large B5' },
  a4: { w: 210, h: 297, name: 'Desk A4' },
} as const
export const BOARD_SIZES = {
  s: { w: 300, h: 400, name: 'Small 30 × 40' },
  m: { w: 450, h: 600, name: 'Medium 45 × 60' },
  l: { w: 600, h: 900, name: 'Statement 60 × 90' },
} as const
/** thickness of one sheet, mm */
export const CALIPER = { 80: 0.105, 100: 0.13, 120: 0.155 } as const
export const BOARD_MM = { sewn: 2.6, wire: 1.9 } as const
export const BLEED = 3
export const TURN_IN = 15
export const PAGE_STEP = 16
export const LIMITS = { sewn: { min: 48, max: 320 }, wire: { min: 32, max: 240 } } as const

export const pageCount = (d: BookDesign) => d.sections.reduce((n, s) => n + s.pages, 0)
export const blockMm = (d: BookDesign) => (pageCount(d) / 2) * CALIPER[d.paper.gsm]
export const spineMm = (d: BookDesign) => blockMm(d) + BOARD_MM[d.binding] * 2

/** Which kinds of page can go in a book. `group` decides which tab they show under. */
export const PAGES: Record<string, { name: string; group: 'write' | 'plan' | 'track'; hint: string }> = {
  lined: { name: 'Lined', group: 'write', hint: '7 mm lines with a margin' },
  dotted: { name: 'Dotted', group: 'write', hint: '5 mm dots' },
  grid: { name: 'Grid', group: 'write', hint: '5 mm squares' },
  blank: { name: 'Blank', group: 'write', hint: 'Nothing in the way' },
  cornell: { name: 'Study notes', group: 'write', hint: 'Cues, notes, summary' },
  music: { name: 'Music', group: 'write', hint: 'Ten staves a page' },
  monthly: { name: 'Monthly', group: 'plan', hint: 'A month on one page' },
  weekly: { name: 'Weekly', group: 'plan', hint: 'Seven days and notes' },
  daily: { name: 'Daily', group: 'plan', hint: 'Hours, top three, notes' },
  goals: { name: 'Goals', group: 'plan', hint: 'Break one goal into steps' },
  project: { name: 'Projects', group: 'plan', hint: 'Tasks, dates, status' },
  habit: { name: 'Habits', group: 'track', hint: '31 days, 14 habits' },
  budget: { name: 'Budget', group: 'track', hint: 'Money in, money out' },
  meals: { name: 'Meals', group: 'track', hint: 'Week menu and shopping' },
  mood: { name: 'Mood & gratitude', group: 'track', hint: 'A short daily check-in' },
  reading: { name: 'Reading log', group: 'track', hint: 'Books, stars, thoughts' },
  fitness: { name: 'Fitness', group: 'track', hint: 'Sets, reps, water' },
  own: { name: 'My own page', group: 'plan', hint: 'Built by you, block by block' },
  recipe: { name: 'Recipes', group: 'track', hint: 'Ingredients and method' },
}

/** Blocks for a page the client builds. `h` is the usual height in rows; a page holds PAGE_ROWS rows. */
export const PAGE_ROWS = 24
export const BLOCKS: Record<string, { name: string; h: number; min: number; label?: string }> = {
  lines: { name: 'Lines', h: 6, min: 2 },
  dots: { name: 'Dots', h: 6, min: 2 },
  tasks: { name: 'Tick list', h: 6, min: 2, label: 'To do' },
  box: { name: 'Boxed space', h: 4, min: 2, label: 'Notes' },
  week: { name: 'Seven days', h: 5, min: 3 },
  month: { name: 'Month', h: 8, min: 6 },
  hours: { name: 'Hours', h: 10, min: 5 },
  habits: { name: 'Habits', h: 5, min: 3, label: 'Habits' },
  water: { name: 'Water', h: 2, min: 2, label: 'Water' },
  mood: { name: 'Mood', h: 2, min: 2, label: 'How was it?' },
  stars: { name: 'Rating', h: 2, min: 2, label: 'My rating' },
  quote: { name: 'Words', h: 3, min: 2, label: 'Small steps still move you' },
  photo: { name: 'Photo', h: 7, min: 3 },
  art: { name: 'Drawing', h: 5, min: 2 },
}
export const newPage = (): OwnPage => ({ title: '', blocks: [] })
export const pageRows = (p: OwnPage) => p.blocks.reduce((n, b) => n + b.h, 0)

export const FONTS = [
  { id: 'Young Serif', name: 'Young Serif' },
  { id: 'Playfair Display', name: 'Playfair' },
  { id: 'Abril Fatface', name: 'Abril' },
  { id: 'Bebas Neue', name: 'Bebas' },
  { id: 'Figtree Variable', name: 'Figtree' },
  { id: 'Pacifico', name: 'Pacifico' },
  { id: 'Caveat', name: 'Caveat' },
  { id: 'Space Mono', name: 'Typewriter' },
  { id: 'Aref Ruqaa', name: 'رقعة Ruqaa' },
  { id: 'Cairo Variable', name: 'القاهرة Cairo' },
]

export const SWATCHES = [
  '#5b0f2b', '#9e1b3c', '#e4344f', '#ff7a59', '#ffb03a', '#ffe169', '#dff06a', '#7fb069', '#2f6b4f', '#123c36',
  '#0f5e78', '#3a86c8', '#a9d3ee', '#2b2f77', '#7a5cc0', '#cbb6f0', '#ffc9d6', '#f59ab5', '#c98a5b', '#7b4a2d',
  '#e9dcc6', '#ffffff', '#b9b7b5', '#3b3638', '#141012',
]
export const CLOTH = ['#141012', '#5b0f2b', '#e4344f', '#ffb03a', '#ffc9d6', '#2f6b4f', '#0f5e78', '#2b2f77', '#e9dcc6', '#ffffff']
export const CHARMS = ['star', 'heart', 'moon', 'flower', 'key', 'planet', 'clover', 'butterfly']

const M = (n: number) => Math.round(n * 100)
type Row = [id: string, group: string, name: string, price: number, cost: number, stock: number | null, unit?: string]
const rows: Row[] = [
  ['size.a6', 'Base', 'Pocket A6', 9, 3.2, null], ['size.a5', 'Base', 'Classic A5', 12, 4.1, null],
  ['size.b5', 'Base', 'Large B5', 15, 5.4, null], ['size.a4', 'Base', 'Desk A4', 19, 6.9, null],
  ['cover.matte', 'Cover', 'Soft-touch matte', 0, 0.6, 320, 'sheets'], ['cover.gloss', 'Cover', 'High gloss', 0, 0.6, 260, 'sheets'],
  ['cover.linen', 'Cover', 'Woven linen', 3, 1.4, 90, 'sheets'], ['cover.leather', 'Cover', 'Vegan leather', 5, 2.3, 64, 'sheets'],
  ['cover.kraft', 'Cover', 'Raw kraft', 0, 0.4, 140, 'sheets'], ['cover.velvet', 'Cover', 'Velvet', 6, 2.8, 22, 'sheets'],
  ['bind.sewn', 'Binding', 'Sewn hardcover, lies flat', 4, 1.8, null], ['bind.wire', 'Binding', 'Metal wire, folds back', 0, 0.9, 410, 'wires'],
  ['pages.80', 'Paper', '80 g paper, each 16 pages', 0.45, 0.14, 5200, 'signatures'], ['pages.100', 'Paper', '100 g paper, each 16 pages', 0.6, 0.2, 3100, 'signatures'],
  ['pages.120', 'Paper', '120 g paper, each 16 pages', 0.85, 0.29, 900, 'signatures'], ['layout', 'Paper', 'Planner layouts, each 16 pages', 0.35, 0, null],
  ['x.elastic', 'Extras', 'Elastic band', 1.5, 0.25, 280, 'pieces'], ['x.ribbon', 'Extras', 'Ribbon bookmark', 1, 0.15, 340, 'pieces'],
  ['x.pocket', 'Extras', 'Back pocket', 2, 0.4, 150, 'pieces'], ['x.pen', 'Extras', 'Metal pen and loop', 6, 2.4, 58, 'pieces'],
  ['x.charm', 'Extras', 'Metal charm', 4.5, 1.3, 96, 'pieces'], ['x.corners', 'Extras', 'Metal corners', 3, 0.7, 120, 'sets'],
  ['x.edges', 'Extras', 'Painted page edges', 4, 0.9, null], ['x.stickers', 'Extras', 'Sticker sheet', 2.5, 0.5, 75, 'sheets'],
  ['foil', 'Print', 'Foil stamping, each side', 3.5, 0.9, null], ['photo', 'Print', 'Photo printing', 2, 0.5, null], ['inside', 'Print', 'Printed inside covers', 2, 0.5, null],
  ['board.s', 'Vision board', 'Small board 30 × 40', 26, 9, 40, 'boards'], ['board.m', 'Vision board', 'Medium board 45 × 60', 39, 14, 28, 'boards'], ['board.l', 'Vision board', 'Statement board 60 × 90', 59, 23, 11, 'boards'],
  ['frame.oak', 'Vision board', 'Oak frame', 8, 3, 34, 'frames'], ['frame.walnut', 'Vision board', 'Walnut frame', 10, 4, 21, 'frames'], ['frame.white', 'Vision board', 'White frame', 5, 2, 40, 'frames'], ['frame.black', 'Vision board', 'Black frame', 5, 2, 37, 'frames'], ['frame.brass', 'Vision board', 'Brass frame', 14, 6, 9, 'frames'],
  ['surface.cork', 'Vision board', 'Cork', 0, 0, null], ['surface.felt', 'Vision board', 'Wool felt', 4, 1.5, 30, 'sheets'], ['surface.linen', 'Vision board', 'Linen', 4, 1.5, 32, 'sheets'], ['surface.canvas', 'Vision board', 'Cotton canvas', 3, 1.1, 41, 'sheets'],
  ['b.photo', 'Board pieces', 'Photo print', 1.2, 0.25, null], ['b.quote', 'Board pieces', 'Quote card', 1, 0.2, null], ['b.note', 'Board pieces', 'Sticky note', 0.3, 0.05, 600, 'pieces'], ['b.word', 'Board pieces', 'Cut-out word', 1.2, 0.25, null], ['b.tape', 'Board pieces', 'Washi tape strip', 0.4, 0.06, 500, 'strips'], ['b.pin', 'Board pieces', 'Push pin', 0.25, 0.05, 900, 'pins'], ['b.lights', 'Board pieces', 'String lights', 7, 2.6, 33, 'sets'], ['b.calendar', 'Board pieces', 'Month calendar', 2, 0.4, null], ['b.sprig', 'Board pieces', 'Dried sprig', 1.8, 0.5, 80, 'sprigs'], ['b.motif', 'Board pieces', 'Cut-out shape', 0.8, 0.15, null], ['b.clip', 'Board pieces', 'Brass clip', 0.9, 0.3, 210, 'clips'],
  ['gift.box', 'Gift', 'Gift box with ribbon and card', 7, 2.6, 70, 'boxes'], ['touch.name', 'Personal touch', 'Name in foil on a ready-made', 4, 0.8, null], ['touch.charm', 'Personal touch', 'Charm on a ready-made', 4.5, 1.3, null],
]
export const DEFAULT_OPTIONS: Option[] = rows.map(([id, group, name, price, cost, stock, unit]) => ({
  id, group, name, price: M(price), cost: M(cost), stock, low: stock == null ? 0 : Math.max(10, Math.round(stock * 0.12)), on: true, unit: unit ?? '',
}))

/* ---------- What a design is made of ---------- */
const hasFinish = (d: BookDesign, side: string) => d.els.some((e) => e.side === side && e.finish !== 'print')

/** Every different photo printed on or in a book. The same photo used twice is paid once. */
export const photosOf = (d: BookDesign) => [...new Set([
  ...d.els.filter((e) => e.type === 'photo').map((e) => e.src ?? e.id),
  ...Object.values(d.sides).flatMap((a) => (a.pattern === 'own' ? a.tile?.bits ?? [] : []).flatMap((b) => b.src ?? [])),
  ...d.sections.flatMap((s) => (s.type === 'own' ? s.page?.blocks ?? [] : []).flatMap((b) => (b.type === 'photo' && b.src) || [])),
])]

/** Every part in a design, with quantities. Price, stock and the workshop sheet all come from this one list. */
export function bom(d: Design): { id: string; qty: number }[] {
  const out: { id: string; qty: number }[] = []
  const add = (id: string, qty = 1) => {
    if (qty <= 0) return
    const hit = out.find((o) => o.id === id)
    if (hit) hit.qty += qty
    else out.push({ id, qty })
  }
  if (d.kind === 'board') {
    add('board.' + d.size); add('frame.' + d.frame); add('surface.' + d.surface)
    for (const i of d.items) add('b.' + (i.type === 'draw' ? 'motif' : i.type)) // a drawing is cut out like any other shape
    return out
  }
  add('size.' + d.size); add('cover.' + d.cover); add('bind.' + d.binding)
  add('pages.' + d.paper.gsm, pageCount(d) / PAGE_STEP)
  add('layout', d.sections.filter((s) => PAGES[s.type]?.group !== 'write').reduce((n, s) => n + s.pages / PAGE_STEP, 0))
  add('foil', (['front', 'back', 'spine', 'inside'] as const).filter((s) => hasFinish(d, s)).length)
  add('photo', photosOf(d).length)
  if (d.sides.inside.pattern || d.els.some((e) => e.side === 'inside')) add('inside')
  const x = d.extras
  if (x.elastic) add('x.elastic')
  if (x.ribbon) add('x.ribbon')
  if (x.pocket) add('x.pocket')
  if (x.pen) add('x.pen')
  if (x.charm) add('x.charm')
  if (x.corners) add('x.corners')
  if (x.edges) add('x.edges')
  if (x.stickers) add('x.stickers')
  return out
}

export function priceLines(parts: { id: string; qty: number }[], options: Option[]): PriceLine[] {
  return parts.map((p) => {
    const o = options.find((x) => x.id === p.id)
    return { id: p.id, label: o?.name ?? p.id, qty: p.qty, amount: Math.round((o?.price ?? 0) * p.qty) }
  })
}
export const sum = (l: PriceLine[]) => l.reduce((n, x) => n + x.amount, 0)
export const designPrice = (d: Design, options: Option[]) => sum(priceLines(bom(d), options))

/** Plain-language problems that must be fixed before a design can be ordered. */
export function designProblems(d: Design, options: Option[]): string[] {
  const out: string[] = []
  if (d.kind !== 'board') {
    const n = pageCount(d), l = LIMITS[d.binding]
    if (n < l.min) out.push(`This binding needs at least ${l.min} pages. Add ${l.min - n} more.`)
    if (n > l.max) out.push(`This binding holds up to ${l.max} pages. Remove ${n - l.max}.`)
  }
  for (const p of bom(d)) {
    const o = options.find((x) => x.id === p.id)
    if (!o || !o.on) out.push(`${o?.name ?? p.id} is not available right now.`)
    else if (o.stock != null && o.stock < p.qty) out.push(`${o.name} is out of stock.`)
  }
  return out
}

/* ---------- Starting points ---------- */
export const art = (color: string, pattern: string | null = null, ink: string[] = [], scale = 1): Art => ({ color, pattern, ink, scale })
let n = 0
export const uid = () => (globalThis.crypto?.randomUUID?.().slice(0, 8) ?? `i${Date.now().toString(36)}${n++}`)

export function newBook(kind: 'notebook' | 'planner' = 'notebook', over: Partial<BookDesign> = {}): BookDesign {
  return {
    kind, size: 'a5', cover: 'matte', cornersShape: 'round',
    sides: { front: art('#e4344f'), back: art('#e4344f'), spine: art('#5b0f2b'), inside: art('#ffc9d6') },
    els: [], binding: 'sewn', wire: 'gold', paper: { tone: 'ivory', gsm: 100 }, accent: '#e4344f', lang: 'en',
    sections: kind === 'planner'
      ? [{ id: 's1', type: 'monthly', pages: 32 }, { id: 's2', type: 'weekly', pages: 112 }, { id: 's3', type: 'dotted', pages: 16 }]
      : [{ id: 's1', type: 'dotted', pages: 96 }, { id: 's2', type: 'lined', pages: 64 }],
    extras: { elastic: '#141012', ribbon: '#e4344f', pocket: false, pen: null, charm: null, corners: null, edges: null, stickers: false },
    ...over,
  }
}
export function newBoard(over: Partial<BoardDesign> = {}): BoardDesign {
  return { kind: 'board', size: 'm', orient: 'landscape', frame: 'oak', surface: 'cork', color: '#c99a66', items: [], ...over }
}

/** Rejects anything that is not a well-formed design. The server runs it on every design it is sent. */
export function checkDesign(d: any): asserts d is Design {
  const bad = (m: string): never => { throw new Error('Invalid design: ' + m) }
  const num = (v: any, lo: number, hi: number, m: string) => { if (typeof v !== 'number' || !(v >= lo && v <= hi)) bad(m) }
  const col = (v: any, m = 'colour') => { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) bad(m) }
  const src = (v: any) => { if (v != null && (typeof v !== 'string' || !/^(\/uploads\/[\w.-]+|data:image\/(jpeg|png|webp);base64,[\w+/=]+)$/.test(v))) bad('image') }
  const txt = (v: any, n: number) => { if (v != null && (typeof v !== 'string' || v.length > n)) bad('text') }
  let points = 0
  const ink = (v: any) => {
    if (v == null) return
    if (typeof v !== 'object' || !Array.isArray(v.s) || v.s.length > 400 || ![0, 2, 4, 6, 8, 12].includes(v.sym)) bad('drawing')
    num(v.ratio, .2, 5, 'drawing')
    for (const k of v.s) {
      col(k?.c); num(k.w, 1, 300, 'drawing')
      if (!['pen', 'nib', 'marker', 'dots'].includes(k.b) || !Array.isArray(k.p) || k.p.length < 2 || k.p.length % 2) bad('drawing')
      points += k.p.length; if (points > 60000) bad('drawing')
      for (const n of k.p) if (!Number.isInteger(n) || n < -2000 || n > 7000) bad('drawing')
    }
  }
  const opt = (v: any, list: any[], m: string) => { if (v != null && !list.includes(v)) bad(m) }
  if (!d || typeof d !== 'object') bad('empty')
  if (d.kind === 'board') {
    if (!Object.hasOwn(BOARD_SIZES, d.size)) bad('size')
    if (!['portrait', 'landscape'].includes(d.orient)) bad('orientation')
    if (!['oak', 'walnut', 'white', 'black', 'brass'].includes(d.frame) || !['cork', 'felt', 'linen', 'canvas'].includes(d.surface)) bad('material')
    col(d.color)
    if (!Array.isArray(d.items) || d.items.length > 80) bad('items')
    if (new Set(d.items.map((i: any) => i.id)).size !== d.items.length) bad('items')
    for (const i of d.items) {
      if (typeof i.id !== 'string' || !i.id) bad('items')
      if (!['photo', 'quote', 'note', 'word', 'tape', 'pin', 'lights', 'calendar', 'sprig', 'motif', 'clip', 'draw'].includes(i.type)) bad('piece')
      ink(i.ink); opt(i.look, ['polaroid', 'plain', 'cut'], 'photo'); if (i.ratio != null) num(i.ratio, .1, 10, 'photo')
      num(i.x, -0.2, 1.2, 'x'); num(i.y, -0.2, 1.2, 'y'); num(i.scale, 0.2, 5, 'scale'); num(i.rot, -400, 400, 'rot'); col(i.color); txt(i.text, 200); src(i.src)
    }
    return
  }
  if (d.kind !== 'notebook' && d.kind !== 'planner') bad('kind')
  if (!Object.hasOwn(SIZES, d.size)) bad('size')
  if (!['matte', 'gloss', 'linen', 'leather', 'kraft', 'velvet'].includes(d.cover)) bad('cover')
  if (!['sewn', 'wire'].includes(d.binding)) bad('binding')
  if (![80, 100, 120].includes(d.paper?.gsm) || !['white', 'ivory', 'kraft', 'black'].includes(d.paper?.tone)) bad('paper')
  for (const s of ['front', 'back', 'spine', 'inside']) { const a = d.sides?.[s]; col(a?.color); if (!Array.isArray(a.ink) || a.ink.length > 6) bad('ink'); a.ink.forEach((c: any) => col(c)); num(a.scale, 0.3, 3, 'scale'); txt(a.pattern, 30)
    if (a.pattern === 'own' && !a.tile) bad('pattern')
    if (a.tile != null) {
      if (!Array.isArray(a.tile.bits) || !a.tile.bits.length || a.tile.bits.length > 8 || !['toss', 'grid', 'brick', 'rows', 'ring'].includes(a.tile.lay)) bad('pattern')
      num(a.tile.gap, .5, 3, 'pattern')
      for (const b of a.tile.bits) { if (!b || typeof b !== 'object') bad('pattern'); txt(b.text, 40); txt(b.font, 40); txt(b.motif, 30); src(b.src); ink(b.ink); if (b.ratio != null) num(b.ratio, .1, 10, 'pattern') }
    }
  }
  if (!Array.isArray(d.els) || d.els.length > 60) bad('elements')
  for (const e of d.els) {
    if (typeof e.id !== 'string' || !e.id) bad('element')
    if (!['front', 'back', 'spine', 'inside'].includes(e.side) || !['text', 'motif', 'photo', 'draw'].includes(e.type)) bad('element')
    if (!['print', 'gold', 'silver', 'rose', 'holo'].includes(e.finish)) bad('finish')
    num(e.x, -0.5, 1.5, 'x'); num(e.y, -0.5, 1.5, 'y'); num(e.size, 0.01, 4, 'size'); num(e.rot, -400, 400, 'rot'); col(e.color); if (e.plate != null) col(e.plate); txt(e.text, 200); src(e.src); ink(e.ink)
    if (e.type === 'draw' && !e.ink) bad('drawing')
    opt(e.mask, ['none', 'circle', 'arch', 'rounded', 'heart', 'flower', 'blob', 'stamp', 'polaroid'], 'shape'); opt(e.look, ['mono', 'duo', 'poster', 'dots', 'line'], 'photo look')
    if (e.edge != null) col(e.edge)
    if (e.tone != null) col(e.tone)
    for (const [k, lo, hi] of [['box', .1, 10], ['ratio', .1, 10], ['zoom', 1, 6], ['px', -1, 1], ['py', -1, 1]] as const) if (e[k] != null) num(e[k], lo, hi, 'photo')
  }
  if (!Array.isArray(d.sections) || d.sections.length > 20) bad('pages')
  for (const s of d.sections) { if (!Object.hasOwn(PAGES, s.type)) bad('page type'); num(s.pages, PAGE_STEP, 320, 'pages'); if (s.pages % PAGE_STEP) bad('pages')
    if (s.type === 'own' && !s.page) bad('page')
    if (s.page != null) {
      txt(s.page.title, 60); if (!Array.isArray(s.page.blocks) || s.page.blocks.length > 16) bad('page')
      for (const b of s.page.blocks) { if (!Object.hasOwn(BLOCKS, b?.type) || typeof b.id !== 'string') bad('page block'); num(b.h, 2, PAGE_ROWS, 'page block'); txt(b.label, 120); txt(b.motif, 30); src(b.src); ink(b.ink); if (b.ratio != null) num(b.ratio, .1, 10, 'page block') }
      if (pageRows(s.page) > PAGE_ROWS) bad('page')
    }
  }
  if (!['en', 'fr', 'ar'].includes(d.lang)) bad('language')
  col(d.accent)
  const x = d.extras
  if (!x) bad('extras')
  for (const c of [x.elastic, x.ribbon, x.pen, x.edges]) if (c != null) col(c)
  if (x.charm && !CHARMS.includes(x.charm.shape)) bad('charm')
}
