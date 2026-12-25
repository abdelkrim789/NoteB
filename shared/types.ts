export type Lang = 'en' | 'fr' | 'ar'
export type Words = Record<Lang, string>
export type Finish = 'print' | 'gold' | 'silver' | 'rose' | 'holo'
export type Side = 'front' | 'back' | 'spine' | 'inside'

/** The printed background of one side of a book. */
export interface Art { color: string; pattern: string | null; ink: string[]; scale: number
  /** the client's own pattern, used when `pattern` is 'own' */
  tile?: Tile }

/** One finger or pen stroke. Points are x, y pairs in thousandths of the drawing's width. */
export interface Stroke { c: string; w: number; b: 'pen' | 'nib' | 'marker' | 'dots'; p: number[] }
/** A drawing made by the client. `sym` repeats every stroke around the middle, like a kaleidoscope. */
export interface Ink { s: Stroke[]; sym: number; ratio: number }
/** One thing that repeats in the client's own pattern. */
export interface TileBit { motif?: string; text?: string; font?: string; src?: string; ratio?: number; cut?: boolean; ink?: Ink }
export interface Tile { bits: TileBit[]; lay: 'toss' | 'grid' | 'brick' | 'rows' | 'ring'; gap: number }

export type PhotoShape = 'none' | 'circle' | 'arch' | 'rounded' | 'heart' | 'flower' | 'blob' | 'stamp' | 'polaroid'
export type PhotoLook = 'mono' | 'duo' | 'poster' | 'dots' | 'line'

/** Something placed on a side: words, a drawn motif or a client's photo. x/y are 0..1 of that side. */
export interface El {
  id: string
  side: Side
  type: 'text' | 'motif' | 'photo' | 'draw'
  x: number
  y: number
  /** width as a fraction of the side's width (for text: font size as a fraction of width) */
  size: number
  rot: number
  color: string
  finish: Finish
  text?: string
  font?: string
  /** colour of the paper label behind the words, if any */
  plate?: string | null
  motif?: string
  src?: string
  ratio?: number
  mask?: PhotoShape
  /** the frame's height divided by its width, when it differs from the photo's own */
  box?: number
  /** the photo covers the whole side: dragging moves the picture inside it */
  fill?: boolean
  /** how far the photo is enlarged inside its frame, and where it sits: -1..1 */
  zoom?: number
  px?: number
  py?: number
  look?: PhotoLook
  /** light colour of a two-colour look; `color` is the dark one */
  tone?: string
  /** the background was removed, so the photo has its own outline */
  cut?: boolean
  /** colour of the paper border around a photo */
  edge?: string | null
  ink?: Ink
}

export interface PageBlock { id: string; type: string; h: number; label?: string; src?: string; ratio?: number; ink?: Ink; motif?: string }
export interface OwnPage { title: string; blocks: PageBlock[] }
/** `page` holds the client's own layout, used when `type` is 'own'. */
export interface Section { id: string; type: string; pages: number; page?: OwnPage }

export interface BookDesign {
  kind: 'notebook' | 'planner'
  size: 'a6' | 'a5' | 'b5' | 'a4'
  cover: 'matte' | 'gloss' | 'linen' | 'leather' | 'kraft' | 'velvet'
  cornersShape: 'round' | 'square'
  sides: Record<Side, Art>
  els: El[]
  binding: 'sewn' | 'wire'
  wire: Metal
  paper: { tone: 'white' | 'ivory' | 'kraft' | 'black'; gsm: 80 | 100 | 120 }
  accent: string
  /** language printed on planner pages */
  lang: Lang
  sections: Section[]
  extras: {
    elastic: string | null
    ribbon: string | null
    pocket: boolean
    pen: string | null
    charm: { shape: string; metal: Metal } | null
    corners: Metal | null
    edges: string | null
    stickers: boolean
  }
}
export type Metal = 'gold' | 'silver' | 'rose' | 'black'

export interface BoardItem {
  id: string
  type: 'photo' | 'quote' | 'note' | 'word' | 'tape' | 'pin' | 'lights' | 'calendar' | 'sprig' | 'motif' | 'clip' | 'draw'
  x: number
  y: number
  scale: number
  rot: number
  color: string
  text?: string
  font?: string
  motif?: string
  src?: string
  ratio?: number
  /** photos: a square print with a caption, a plain print, or cut out like a sticker */
  look?: 'polaroid' | 'plain' | 'cut'
  ink?: Ink
}
export interface BoardDesign {
  kind: 'board'
  size: 's' | 'm' | 'l'
  orient: 'portrait' | 'landscape'
  frame: 'oak' | 'walnut' | 'white' | 'black' | 'brass'
  surface: 'cork' | 'felt' | 'linen' | 'canvas'
  color: string
  items: BoardItem[]
}
export type Design = BookDesign | BoardDesign

/** One row of the price and stock list: every part a client can add is one of these. */
export interface Option {
  id: string
  group: string
  name: string
  price: number
  cost: number
  /** null = not counted */
  stock: number | null
  low: number
  on: boolean
  unit: string
}

export interface Product {
  id: string
  slug: string
  title: Words
  blurb: Words
  category: 'notebook' | 'planner' | 'board'
  design: Design
  price: number
  compareAt: number | null
  cost: number
  stock: number
  low: number
  tags: string[]
  personal: boolean
  live: boolean
  image: string
  image2: string
  createdAt: number
  sold: number
}

/** Small personal touches allowed on ready-made items. */
export interface Touches {
  name?: string
  font?: string
  finish?: Finish
  elastic?: string
  charm?: { shape: string; metal: Metal } | null
}

export interface GiftBox { color: string; ribbon: string; note: string; to: string }

export interface CartLine {
  id: string
  type: 'ready' | 'custom' | 'gift'
  qty: number
  title: string
  image: string
  productId?: string
  touches?: Touches
  design?: Design
  box?: GiftBox
  children?: CartLine[]
}

export interface PriceLine { id: string; label: string; amount: number; qty: number }

export interface OrderItem extends Omit<CartLine, 'children'> {
  children?: OrderItem[]
  design?: Design
  unit: number
  breakdown: PriceLine[]
  bom: { id: string; qty: number }[]
  make: MakeStage | null
}
export type MakeStage = 'queued' | 'printing' | 'binding' | 'checking' | 'done'
export type OrderStatus = 'new' | 'confirmed' | 'production' | 'packed' | 'shipped' | 'delivered' | 'failed' | 'cancelled'
export type PayStatus = 'unpaid' | 'paid' | 'part-refunded' | 'refunded'

export interface Address { name: string; phone: string; email: string; zone: string; city: string; street: string; note: string }
export interface Order {
  id: string
  number: string
  at: number
  customerId: string | null
  address: Address
  delivery: 'home' | 'pickup'
  items: OrderItem[]
  subtotal: number
  discount: number
  coupon: string | null
  shipping: number
  total: number
  payment: 'cod' | 'transfer'
  pay: PayStatus
  refunded: number
  status: OrderStatus
  carrier: string
  tracking: string
  internal: string
  timeline: { at: number; what: string; by: 'client' | 'shop' | 'system' }[]
  /** set on a replacement order made from a return */
  fromReturn: string | null
  sample?: boolean
}

export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'received' | 'closed'
export interface ReturnReq {
  id: string
  number: string
  orderId: string
  orderNumber: string
  at: number
  lines: { index: number; qty: number; title: string; image: string; reason: string; condition?: 'resell' | 'damaged' | 'missing' }[]
  note: string
  photo: string
  want: 'refund' | 'exchange' | 'credit'
  status: ReturnStatus
  outcome: null | 'refund' | 'exchange' | 'credit'
  amount: number
  creditCode: string
  replacementOrder: string
  reply: string
  timeline: { at: number; what: string }[]
  sample?: boolean
}

export interface Coupon {
  id: string
  code: string
  kind: 'percent' | 'amount' | 'shipping'
  value: number
  min: number
  limit: number | null
  used: number
  until: number | null
  on: boolean
  note: string
}

export interface Zone { id: string; name: string; ar: string; home: number; pickup: number | null; days: string; on: boolean }
export interface Settings {
  shop: string
  email: string
  phone: string
  address: string
  currency: string
  decimals: number
  zones: Zone[]
  freeOver: number | null
  payments: { cod: boolean; transfer: boolean; transferInfo: string }
  returnDays: number
  returnCustomOnlyFaulty: boolean
  makeDays: string
  whatsapp: string
  instagram: string
  orderSeq: number
  returnSeq: number
}

export interface User { id: string; role: 'client' | 'admin'; name: string; email: string; phone: string; address: Partial<Address>; at: number }
export interface SavedDesign { id: string; userId: string; title: string; design: Design; image: string; at: number }
export interface Move { id: string; at: number; item: string; label: string; delta: number; why: string }

export interface Catalog { products: Product[]; options: Option[]; settings: Settings }
