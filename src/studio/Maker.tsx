import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronLeft, ImagePlus, PenLine, Plus, RefreshCw, Scissors, Shuffle, Trash2, Type, X } from 'lucide-react'
import type { BoardDesign, BookDesign, Ink, OwnPage, PageBlock, Side, Tile, TileBit } from '../../shared/types.ts'
import { art, BLOCKS, newPage, PAGE_ROWS, pageRows, SIZES, uid } from '../../shared/catalog.ts'
import { boardDims, itemSize } from '../engine/board.ts'
import { trimInk } from '../art/ink.ts'
import { boardIdeas, coverIdeas, dress, ideaOn, MOODS, type BoardWish, type Idea, type Mood, type Shot, type Wish } from '../art/maker.ts'
import { MOTIFS } from '../art/motifs.ts'
import { drawPage } from '../art/pages.ts'
import { coloursIn, cutOut } from '../art/photo.ts'
import { drawInk } from '../art/ink.ts'
import { drawMotif } from '../art/motifs.ts'
import { drawBit, drawTile } from '../art/tile.ts'
import { fontsReady, lum, pic, picsReady } from '../art/render.ts'
import { api, getLang, takePhoto, t } from '../core.ts'
import { Colors, Draw, MotifPic, Seg, SidePic } from '../ui/bits.tsx'
import { DrawPad } from './Draw.tsx'
import { useStudio } from './state.ts'

export type Making = 'photo' | 'words' | 'tile' | 'board' | null
export interface MakerProps { mode: Exclude<Making, null>; price: string; say: (s: string) => void; close: () => void; see: (v: any) => void }
/** What the client told the makers, kept while the studio is open so nothing has to be typed or picked twice. */
const memo: { wish: Wish; board: BoardWish } = { wish: { shots: [], word: '', line: '', loves: [], mood: 'photo' }, board: { shots: [], words: [], title: '', loves: [], mood: 'joy' } }

export async function shotOf(f: File): Promise<Shot> { const p = await takePhoto(f); await picsReady([p.src]); const im = pic(p.src); return { src: p.src, ratio: p.ratio, pal: im ? coloursIn(im) : [] } }
/** Cuts the background out and stores the result like any other photo. */
export async function cutShot(src: string): Promise<{ src: string; ratio: number } | null> { await picsReady([src]); const im = pic(src); if (!im) return null; const c = await cutOut(im); if (!c) return null; const u = (await api.upload({ data: c.data })).url; await picsReady([u]); return { src: u, ratio: c.ratio } }

export function Maker(p: MakerProps) { return p.mode === 'tile' ? <TileMaker {...p} /> : p.mode === 'board' ? <BoardMaker {...p} /> : <CoverMaker {...p} /> }

const Head = ({ title, back, children }: { title: string; back: () => void; children?: any }) => <header className="mk-head"><button className="icon" aria-label={t('Go back')} onClick={back}><ChevronLeft className="flip" size={23} /></button><h2>{title}</h2>{children}</header>
function Photos({ list, set, max, say }: { list: Shot[]; set: (f: (l: Shot[]) => Shot[]) => void; max: number; say: (s: string) => void }) {
  const [busy, setBusy] = useState(0)
  const add = async (fs: FileList | null) => { const files = [...(fs ?? [])].slice(0, max - list.length); setBusy(files.length); for (const f of files) { try { const s = await shotOf(f); set((l) => [...l, s]) } catch (e) { say((e as Error).message) } setBusy((n) => n - 1) } setBusy(0) }
  return <div className="shots">{list.map((s, i) => <div key={s.src.slice(-24) + i} className="shot"><img src={s.src} alt={t('Photo {n}', { n: i + 1 })} /><button aria-label={t('Remove')} onClick={() => set((l) => l.filter((_, j) => j !== i))}><X size={15} /></button></div>)}{Array.from({ length: busy }, (_, i) => <div key={'b' + i} className="shot wait" />)}{list.length + busy < max && <label className="shot add"><ImagePlus size={26} /><span>{t(list.length ? 'More' : 'Add photos')}</span><input id="maker-photos" type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} /></label>}</div>
}
const Loves = ({ value, set, max = 4 }: { value: string[]; set: (v: string[]) => void; max?: number }) => <div className="grid-m">{Object.entries(MOTIFS).filter(([id]) => id !== 'rule' && id !== 'frame').map(([id, m]) => { const on = value.includes(id); return <button key={id} aria-label={t(m.name)} title={t(m.name)} aria-pressed={on} onClick={() => set(on ? value.filter((q) => q !== id) : [...value.slice(-(max - 1)), id])}><MotifPic id={id} a="#5b0f2b" b="#ffb03a" /></button> })}</div>
const Moods = ({ value, set, photo }: { value: Mood; set: (m: Mood) => void; photo?: boolean }) => <div className="moods">{([...(photo ? ['photo'] : []), ...Object.keys(MOODS)] as Mood[]).map((m) => <button key={m} aria-pressed={value === m} onClick={() => set(m)}><i>{(m === 'photo' ? ['#e4344f', '#ffb03a', '#dff06a', '#3a86c8', '#7a5cc0'] : MOODS[m].pals.map((q) => q[0]).concat(MOODS[m].pals[0][2])).map((c, i) => <b key={i} style={{ background: c }} />)}</i>{t(m === 'photo' ? 'From my photo' : MOODS[m].name)}</button>)}</div>

function CoverMaker({ mode, price, say, close, see }: MakerProps) {
  const s = useStudio(), base = (s.base ?? s.d) as BookDesign, side: Side = s.side === 'spine' ? 'front' : s.side
  const [w, setW] = useState<Wish>(() => ({ ...memo.wish, mood: mode === 'words' && memo.wish.mood === 'photo' ? 'joy' : mode === 'photo' ? memo.wish.mood : memo.wish.mood })), [step, setStep] = useState(0), [seed, setSeed] = useState(0), [on, setOn] = useState(''), [all, setAll] = useState(side === 'front'), [pad, setPad] = useState(false), [cut, setCut] = useState(false)
  const up = (o: Partial<Wish>) => setW((q) => ({ ...q, ...o })); useEffect(() => { memo.wish = w }, [w])
  const live = useMemo<Wish>(() => ({ ...w, shots: mode === 'photo' ? w.shots : [], mood: mode === 'words' && w.mood === 'photo' ? 'joy' : w.mood }), [w, mode])
  const ideas = useMemo(() => (step ? coverIdeas(base, live, seed) : []), [live, seed, step, base])
  const shown = useMemo(() => ideas.map((i) => { const d = structuredClone(base); d.els = d.els.filter((e) => e.side === 'front'); i.make(d); return d }), [ideas])
  const put = (i: Idea, whole = all) => { setOn(i.key); s.trial((d) => { ideaOn(d, side, i); if (whole && side === 'front') dress(d, live) }); navigator.vibrate?.(8) }
  // the first idea goes on the book by itself, so there is something to look at straight away
  useEffect(() => { if (step && ideas[0] && !ideas.some((i) => i.key === on)) put(ideas[0]) }, [ideas])
  const go = async () => { setStep(1); setSeed(0); setOn(''); see(side); if (mode !== 'photo' || !w.shots.length || w.shots.some((q) => q.cut !== undefined)) return
    setCut(true); await new Promise((ok) => setTimeout(ok, 700)); try { for (const q of w.shots.slice(0, 2)) { const c = await cutShot(q.src); setW((z) => ({ ...z, shots: z.shots.map((k) => (k.src === q.src ? { ...k, cut: c } : k)) })) } } catch { /* the other covers do not need it */ } setCut(false) }
  const leave = () => { s.settle(false); if (step) { setStep(0); setOn('') } else close() }, ready = mode === 'photo' ? !!w.shots.length : !!(w.word.trim() || w.loves.length || w.ink)
  if (!step) return <><Head title={t(mode === 'photo' ? 'A cover from my photos' : 'A cover from my name')} back={leave} /><div className="opts mk">
    {mode === 'photo' && <div className="block"><h3>{t('Your photos, up to six')}</h3><Photos list={w.shots} max={6} say={say} set={(f) => setW((q) => ({ ...q, shots: f(q.shots) }))} /><p className="soft">{t('Faces, pets, places, your best friend. We cut out the background for you.')}</p></div>}
    <label className="field"><span>{t(mode === 'photo' ? 'Words on it, if you like' : 'Your name or a few words')}</span><input id="maker-word" value={w.word} maxLength={40} dir="auto" placeholder={t('Your name')} onChange={(e) => up({ word: e.target.value })} /></label>
    <label className="field"><span>{t('A small line under it, if you like')}</span><input id="maker-line" value={w.line} maxLength={60} dir="auto" placeholder={t('my notes, 2027')} onChange={(e) => up({ line: e.target.value })} /></label>
    <div className="block"><h3>{t('How should it feel?')}</h3><Moods value={live.mood} photo={mode === 'photo'} set={(mood) => up({ mood })} /></div>
    <div className="block"><h3>{t('Things you love, up to four')}</h3><Loves value={w.loves} set={(loves) => up({ loves })} /></div>
    <button className="chip self" onClick={() => setPad(true)}><PenLine size={17} />{t(w.ink ? 'Change my drawing' : 'Add my own drawing')}</button>{w.ink && <button className="link self" onClick={() => up({ ink: null })}>{t('Remove my drawing')}</button>}
  </div><footer className="st-buy"><button className="cta" disabled={!ready} onClick={go}><Shuffle size={18} />{t('Show me my covers')}</button></footer>{pad && <DrawPad start={null} title={t('My drawing')} onClose={() => setPad(false)} onDone={(i) => { up({ ink: trimInk(i)?.ink ?? null }); setPad(false) }} />}</>
  return <><Head title={t('Which one is you?')} back={leave}><button className="chip hot" onClick={() => { setSeed(seed + 1); setOn('') }}><RefreshCw size={16} />{t('More ideas')}</button></Head><div className="opts mk">
    {cut && <p className="cutting" role="status"><Scissors size={17} />{t('Cutting out your photo. New covers are coming.')}</p>}
    <div className="ideas" key={seed}>{ideas.map((i, n) => <button key={i.key} aria-pressed={on === i.key} aria-label={t('Cover {n}', { n: n + 1 })} onClick={() => put(i)}><SidePic d={shown[n]} w={104} /></button>)}</div>
    <div className="block"><h3>{t('How should it feel?')}</h3><Moods value={live.mood} photo={mode === 'photo'} set={(mood) => { up({ mood }); setOn('') }} /></div>
    {side === 'front' && <label className="check1"><input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); const i = ideas.find((q) => q.key === on); if (i) put(i, e.target.checked) }} />{t('Match the back, spine and inside too')}</label>}
    <p className="soft">{t('After you keep it, you can still move, change or remove every piece.')}</p>
  </div><footer className="st-buy"><button className="ghosty" onClick={leave}>{t('Go back')}</button><button className="cta" disabled={!on} onClick={() => { s.settle(true); close() }}><Check size={19} /><span>{t('Keep this cover')}<small>{price}</small></span></button></footer></>
}

const LAYS: [Tile['lay'], string][] = [['toss', 'Tossed'], ['brick', 'Steps'], ['grid', 'Rows'], ['rows', 'Ribbons'], ['ring', 'Circles']]
const BitPic = ({ b, w = 52, a = '#5b0f2b' }: { b: TileBit; w?: number; a?: string }) => { const [n, set] = useState(0); return <Draw w={w} h={w} k={JSON.stringify(b).slice(0, 300) + n + a} draw={(c) => { c.translate(w / 2, w / 2); drawBit(c, b, w * .43, a, '#ffb03a', (s) => pic(s, () => set((v) => v + 1))) }} /> }
function TileMaker({ price, say, close, see }: MakerProps) {
  const s = useStudio(), side = s.side, was = ((s.base ?? s.d) as BookDesign).sides[side], mine = was.pattern === 'own' && was.tile
  const [tile, setTile] = useState<Tile>(() => (mine ? structuredClone(was.tile!) : { bits: [{ motif: 'bloom' }, { motif: 'leaf' }, { motif: 'star' }], lay: 'toss', gap: 1 })), [ink, setInk] = useState<string[]>(() => (mine && was.ink.length ? was.ink : ['#e4344f', '#5b0f2b', '#ffb03a'])), [ground, setGround] = useState(mine ? was.color : '#ffc9d6'), [scale, setScale] = useState(mine ? was.scale : 1), [word, setWord] = useState(''), [pad, setPad] = useState(false), [busy, setBusy] = useState(false)
  const pals = useMemo(() => Object.values(MOODS).flatMap((m) => m.pals), [])
  useEffect(() => { see(side); s.trial((d) => { if (tile.bits.length) d.sides[side] = { ...art(ground, 'own', ink, scale), tile } }) }, [tile, ink, ground, scale])
  const add = (b: TileBit) => setTile((q) => ({ ...q, bits: [...q.bits.slice(-5), b] })), loves = tile.bits.flatMap((b) => b.motif ?? [])
  const photo = async (f?: File) => { if (!f) return; setBusy(true); try { const p = await shotOf(f), c = await cutShot(p.src).catch(() => null); add(c ? { ...c, cut: true } : { src: p.src, ratio: p.ratio }) } catch (e) { say((e as Error).message) } setBusy(false) }
  return <><Head title={t('My own pattern')} back={() => { s.settle(false); close() }} /><div className="opts mk">
    <div className="block"><h3>{t('What repeats, up to six')}</h3><div className="bits">{tile.bits.map((b, i) => <button key={i} aria-label={t('Remove')} disabled={tile.bits.length < 2} onClick={() => setTile((q) => ({ ...q, bits: q.bits.filter((_, j) => j !== i) }))}><BitPic b={b} /><X size={14} /></button>)}{busy && <span className="shot wait" />}</div>
      <div className="adds"><label className="chip hot"><Scissors size={17} />{t('My photo, cut out')}<input type="file" accept="image/*" hidden onChange={(e) => { photo(e.target.files?.[0]); e.target.value = '' }} /></label><button className="chip hot" onClick={() => setPad(true)}><PenLine size={17} />{t('Draw a shape')}</button></div>
      <form className="addword" onSubmit={(e) => { e.preventDefault(); if (word.trim()) { add({ text: word.trim(), font: /[\u0600-\u06ff]/.test(word) ? 'Aref Ruqaa' : 'Pacifico' }); setWord('') } }}><input id="tile-word" value={word} maxLength={20} dir="auto" placeholder={t('A name, a letter, a word')} aria-label={t('A name, a letter, a word')} onChange={(e) => setWord(e.target.value)} /><button className="chip" disabled={!word.trim()}><Type size={16} />{t('Add')}</button></form>
      <Loves value={loves} max={6} set={(v) => { const gone = loves.find((l) => !v.includes(l)), n = v.find((l) => !loves.includes(l)); if (n) add({ motif: n }); else if (gone && tile.bits.length > 1) setTile((q) => ({ ...q, bits: q.bits.filter((b) => b.motif !== gone) })) }} /></div>
    <div className="block"><h3>{t('How it repeats')}</h3><div className="row">{LAYS.map(([id, name]) => <button key={id} className="card pat" aria-pressed={tile.lay === id} onClick={() => setTile((q) => ({ ...q, lay: id }))}><Draw w={74} h={96} k={JSON.stringify([tile.bits.map((b) => b.motif ?? b.text ?? b.src?.slice(-30) ?? b.ink?.s.length), id, ink, ground])} draw={(c) => { c.fillStyle = ground; c.fillRect(0, 0, 74, 96); drawTile(c, { ...tile, lay: id, gap: 1 }, ink, 74, 96, .72, (x) => pic(x)) }} /><small>{t(name)}</small></button>)}</div></div>
    <div className="block"><h3>{t('Colours')}</h3><div className="pals">{pals.map((p, i) => <button key={i} aria-label={t('Colour set {n}', { n: i + 1 })} aria-pressed={ground === p[0] && ink[0] === p[2]} onClick={() => { setGround(p[0]); setInk([p[2], p[3], p[1]]) }} style={{ background: p[0] }}>{[p[2], p[3], p[1]].map((c, j) => <b key={j} style={{ background: c }} />)}</button>)}</div><div className="inks"><label style={{ background: ground }}><input type="color" value={ground} aria-label={t('Background')} onChange={(e) => setGround(e.target.value)} /></label>{ink.map((c, i) => <label key={i} style={{ background: c }}><input type="color" value={c} aria-label={t('Pattern colour {n}', { n: i + 1 })} onChange={(e) => setInk((q) => q.map((v, j) => (j === i ? e.target.value : v)))} /></label>)}<button className="chip" onClick={() => setInk((q) => [...q.slice(1), q[0]])}><Shuffle size={16} />{t('Mix')}</button></div></div>
    <label className="slide"><span>{t('Size')}</span><input type="range" min={.4} max={2.4} step={.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} /></label><label className="slide"><span>{t('Space')}</span><input type="range" min={.7} max={2} step={.05} value={tile.gap} onChange={(e) => setTile((q) => ({ ...q, gap: Number(e.target.value) }))} /></label>
  </div><footer className="st-buy"><button className="ghosty" onClick={() => { s.settle(false); close() }}>{t('Cancel')}</button><button className="cta" disabled={busy} onClick={() => { s.settle(true); close() }}><Check size={19} /><span>{t('Keep this pattern')}<small>{price}</small></span></button></footer>
    {pad && <DrawPad title={t('Draw a shape')} onClose={() => setPad(false)} onDone={(i) => { const k = trimInk(i); if (k) add({ ink: k.ink }); setPad(false) }} />}</>
}

/** A flat, quick picture of a board, for choosing between arrangements. */
export function BoardPic({ d, w = 150 }: { d: BoardDesign; w?: number }) {
  const m = boardDims(d), h = Math.round((w * m.h) / m.w), k = JSON.stringify(d), [n, set] = useState(0); useEffect(() => { let live = true; picsReady(d.items.map((i) => i.src)).then(() => live && set((v) => v + 1)); return () => { live = false } }, [k])
  return <Draw w={w} h={h} k={k + n} draw={(c) => { const u = w / m.w; c.fillStyle = d.surface === 'cork' ? '#c99a66' : d.color; c.fillRect(0, 0, w, h); for (const i of d.items) { const [a, b] = itemSize(i, m.w), W = a * u, H = b * u, ink = lum(i.color) > .55 ? '#3b1020' : '#fff'; c.save(); c.translate(i.x * w, i.y * h); c.rotate((i.rot * Math.PI) / 180); c.scale(i.scale, i.scale)
    if (i.type === 'photo' && i.src) { const im = pic(i.src); if (i.look === 'cut') { if (im) c.drawImage(im, -W / 2, -H / 2, W, H) } else { c.fillStyle = '#fffdfa'; c.fillRect(-W / 2, -H / 2, W, H); if (im) { const z = W * .86, q = Math.max(z / im.width, z / im.height), sw = z / q; c.drawImage(im, (im.width - sw) / 2, (im.height - sw) / 2, sw, sw, -z / 2, -H / 2 + W * .07, z, z) } } }
    else if (i.type === 'motif') drawMotif(c, i.motif ?? 'star', W * .43, i.color, lum(i.color) > .55 ? '#5b0f2b' : '#ffe9c9')
    else if (i.type === 'draw' && i.ink) drawInk(c, i.ink, W)
    else if (i.type === 'word') { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${H * .72}px "${i.font}", serif`; const z = Math.min(1, (W * .9) / c.measureText(i.text ?? '').width); c.scale(z, z); c.lineJoin = 'round'; c.lineWidth = H * .17; c.strokeStyle = '#fffdfa'; c.strokeText(i.text ?? '', 0, 0); c.fillStyle = i.color; c.fillText(i.text ?? '', 0, 0) }
    else if (i.type === 'lights') { c.strokeStyle = '#3a2c22'; c.lineWidth = .7; c.beginPath(); for (let x = 0; x <= 60; x++) { const q = ((x / 60) * 3) % 1; c.lineTo((x / 60 - .5) * W, -H * .36 + 4 * q * (1 - q) * H * .6) } c.stroke(); c.fillStyle = i.color; for (let x = 0; x < 12; x++) { const q = (((x + .5) / 12) * 3) % 1; c.beginPath(); c.arc(((x + .5) / 12 - .5) * W, -H * .3 + 4 * q * (1 - q) * H * .6, 1.7, 0, 7); c.fill() } }
    else if (i.type === 'clip') { c.fillStyle = '#e8b85a'; c.fillRect(-W / 2, -H / 2, W, H) }
    else { c.fillStyle = i.color; c.globalAlpha = i.type === 'tape' ? .85 : 1; c.fillRect(-W / 2, -H / 2, W, H); if (i.text) { c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; const z = Math.min(H * .4, (W * 1.5) / Math.max(4, i.text.length)); c.font = `${z}px "${i.font}", serif`; c.fillText(i.text, 0, 0, W * .9) } }
    c.restore() } }} />
}
const WISHES = ['Travel', 'Health', 'Family', 'Good grades', 'My own home', 'Save money', 'Read more', 'Inner peace', 'New job', 'Learn a language']
function BoardMaker({ price, say, close, see }: MakerProps) {
  const s = useStudio(), base = (s.base ?? s.d) as BoardDesign, [w, setW] = useState<BoardWish>(memo.board), [step, setStep] = useState(0), [seed, setSeed] = useState(0), [on, setOn] = useState(''), [own, setOwn] = useState(''), [orient, setOrient] = useState(base.orient); useEffect(() => { memo.board = w }, [w])
  const up = (o: Partial<BoardWish>) => setW((q) => ({ ...q, ...o })), ideas = useMemo(() => (step ? boardIdeas(w, seed, orient) : []), [w, seed, step, orient]), shown = useMemo(() => ideas.map((i) => { const d = structuredClone(base); i.make(d); return d }), [ideas])
  const put = (n: number) => { setOn(ideas[n].key); const d = shown[n]; s.trial((z) => Object.assign(z, { items: d.items, surface: d.surface, color: d.color, orient: d.orient })) }
  useEffect(() => { if (step && ideas[0] && !ideas.some((i) => i.key === on)) put(0) }, [ideas])
  const go = async () => { setStep(1); setOn(''); see('closed'); await new Promise((ok) => setTimeout(ok, 900)); try { for (const [i, q] of w.shots.entries()) if (i % 4 === 1 && q.cut === undefined && i < 8) { const c = await cutShot(q.src); setW((z) => ({ ...z, shots: z.shots.map((k) => (k.src === q.src ? { ...k, cut: c } : k)) })) } } catch { /* they stay as prints */ } }
  const leave = () => { s.settle(false); if (step) { setStep(0); setOn('') } else close() }, tog = (x: string) => up({ words: w.words.includes(x) ? w.words.filter((q) => q !== x) : [...w.words, x].slice(-6) })
  if (!step) return <><Head title={t('Make my board for me')} back={leave} /><div className="opts mk">
    <div className="block"><h3>{t('Photos of what you want, up to sixteen')}</h3><Photos list={w.shots} max={16} say={say} set={(f) => setW((q) => ({ ...q, shots: f(q.shots) }))} /></div>
    <label className="field"><span>{t('The big words in the middle')}</span><input id="board-title" value={w.title} maxLength={22} dir="auto" placeholder={t('My year')} onChange={(e) => up({ title: e.target.value })} /></label>
    <div className="block"><h3>{t('What do you wish for? Up to six')}</h3><div className="chips">{[...WISHES.map((x) => t(x)), ...w.words.filter((x) => !WISHES.some((q) => t(q) === x))].map((x) => <button key={x} className="chip" aria-pressed={w.words.includes(x)} onClick={() => tog(x)}>{x}</button>)}</div><form className="addword" onSubmit={(e) => { e.preventDefault(); if (own.trim()) { tog(own.trim()); setOwn('') } }}><input id="board-wish" value={own} maxLength={40} dir="auto" placeholder={t('Or write your own')} aria-label={t('Or write your own')} onChange={(e) => setOwn(e.target.value)} /><button className="chip" disabled={!own.trim()}><Plus size={16} />{t('Add')}</button></form></div>
    <div className="block"><h3>{t('How should it feel?')}</h3><Moods value={w.mood} set={(m) => up({ mood: m as BoardWish['mood'] })} /></div>
    <div className="block"><h3>{t('Things you love, up to four')}</h3><Loves value={w.loves} set={(loves) => up({ loves })} /></div>
  </div><footer className="st-buy"><button className="cta" disabled={!w.shots.length && !w.words.length && !w.title.trim()} onClick={go}><Shuffle size={18} />{t('Show me my board')}</button></footer></>
  return <><Head title={t('Which one is you?')} back={leave}><button className="chip hot" onClick={() => { setSeed(seed + 1); setOn('') }}><RefreshCw size={16} />{t('More ideas')}</button></Head><div className="opts mk"><div className="ideas wide" key={seed}>{ideas.map((i, n) => <button key={i.key} aria-pressed={on === i.key} aria-label={t(i.name)} onClick={() => put(n)}><BoardPic d={shown[n]} /><small>{t(i.name)}</small></button>)}</div>
    <Seg label={t('Direction')} value={orient} onPick={(v) => { setOrient(v); setOn('') }} items={[{ id: 'landscape', name: t('Wide') }, { id: 'portrait', name: t('Tall') }]} /><div className="block"><h3>{t('How should it feel?')}</h3><Moods value={w.mood} set={(m) => { up({ mood: m as BoardWish['mood'] }); setOn('') }} /></div>
  </div><footer className="st-buy"><button className="ghosty" onClick={leave}>{t('Go back')}</button><button className="cta" disabled={!on} onClick={() => { s.settle(true); close() }}><Check size={19} /><span>{t('Keep this board')}<small>{price}</small></span></button></footer></>
}

/** The three ways to begin, shown at the top of the cover options. */
export function MakeCards({ onPick, onDraw }: { onPick: (m: Exclude<Making, null | 'board'>) => void; onDraw: () => void }) {
  return <div className="make"><h3>{t('Make it only yours')}</h3><div>{([['photo', 'From my photos', () => onPick('photo')], ['words', 'From my name', () => onPick('words')], ['draw', 'Draw it by hand', onDraw], ['tile', 'My own pattern', () => onPick('tile')]] as const).map(([k, name, f]) => <button key={k} onClick={f}><MakeIcon k={k} /><b>{t(name)}</b></button>)}</div></div>
}
function MakeIcon({ k }: { k: string }) { return <Draw w={84} h={60} k={k + getLang()} draw={(c) => { c.translate(42, 31)
  if (k === 'photo') for (const [x, r, g, m] of [[-15, -.16, '#a9d3ee', 'mountain'], [14, .13, '#ffb03a', 'smile']] as const) { c.save(); c.translate(x, 0); c.rotate(r); c.fillStyle = '#fff'; c.shadowColor = 'rgba(60,10,30,.3)'; c.shadowBlur = 5; c.fillRect(-17, -21, 34, 42); c.shadowColor = 'transparent'; c.fillStyle = g; c.fillRect(-14, -18, 28, 28); c.translate(0, -4); drawMotif(c, m, 11, '#5b0f2b', '#fff'); c.restore() }
  else if (k === 'words') { const ar = getLang() === 'ar'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = ar ? '700 34px "Aref Ruqaa"' : '34px Pacifico'; c.fillStyle = '#e4344f'; c.fillText(ar ? 'لينا' : 'Lina', 0, 1); drawMotif2(c, 'star', 33, -17, 8) }
  else if (k === 'draw') drawInk(c, { sym: 0, ratio: .66, s: [{ c: '#0f5e78', w: 62, b: 'nib', p: [80, 420, 200, 130, 330, 160, 300, 480, 420, 520, 520, 200, 640, 130, 640, 420, 760, 480, 920, 180] }] }, 74)
  else for (let i = 0; i < 15; i++) drawMotif2(c, ['heart', 'daisy', 'star'][(i + ((i / 5) | 0)) % 3], ((i % 5) - 2) * 17, (((i / 5) | 0) - 1) * 18, 7) }} /> }
const drawMotif2 = (c: CanvasRenderingContext2D, id: string, x: number, y: number, r: number) => { c.save(); c.translate(x, y); drawMotif(c, id, r, ({ heart: '#e4344f', daisy: '#ffffff', star: '#ffb03a' } as any)[id], '#5b0f2b'); c.restore() }

/* ---------- pages ---------- */
const READY: { name: string; page: () => OwnPage }[] = [
  { name: 'My day', page: () => ({ title: t('My day'), blocks: [['tasks', 7], ['hours', 9], ['water', 2], ['mood', 2], ['lines', 4]].map(([type, h]) => mk(type as string, h as number)) }) },
  { name: 'My week', page: () => ({ title: t('My week'), blocks: [['week', 7], ['tasks', 6], ['habits', 5], ['box', 6]].map(([type, h]) => mk(type as string, h as number)) }) },
  { name: 'Study', page: () => ({ title: t('Study'), blocks: [['box', 4], ['lines', 13], ['stars', 2], ['quote', 3]].map(([type, h]) => mk(type as string, h as number)) }) },
]
const mk = (type: string, h?: number): PageBlock => ({ id: uid(), type, h: h ?? BLOCKS[type].h, ...(BLOCKS[type].label ? { label: BLOCKS[type].label } : {}) })
export function PageMaker({ d, start, say, onClose, onDone }: { d: BookDesign; start: OwnPage | null; say: (s: string) => void; onClose: () => void; onDone: (p: OwnPage) => void }) {
  const dlg = useRef<HTMLDialogElement>(null), cv = useRef<HTMLCanvasElement>(null), [p, setP] = useState<OwnPage>(() => (start ? structuredClone(start) : { ...newPage(), title: t('My page'), blocks: [mk('tasks'), mk('lines')] })), [sel, setSel] = useState<string | null>(null), [pad, setPad] = useState(false), [n, tick] = useState(0), drag = useRef<{ id: string; y: number; on: boolean } | null>(null)
  useEffect(() => { dlg.current!.showModal() }, []); const S = SIZES[d.size], used = pageRows(p), left = PAGE_ROWS - used, b = p.blocks.find((q) => q.id === sel)
  useEffect(() => { const c = cv.current!, k = 760 / S.h; c.width = S.w * k; c.height = 760; const f = () => { const g = c.getContext('2d')!; g.setTransform(k, 0, 0, k, 0, 0); drawPage(g, 'own', S.w, S.h, d.accent, d.paper.tone, true, true, 1.6, d.lang, p, () => tick((v) => v + 1)) }; f(); fontsReady().then(f) }, [p, n])
  const top = p.title ? 23 : 12, H = S.h - 11 - top, y = (r: number) => ((top + (r * H) / PAGE_ROWS) / S.h) * 100, patch = (id: string, o: Partial<PageBlock>) => setP((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === id ? { ...x, ...o } : x)) }))
  const add = (type: string) => { const B = BLOCKS[type]; if (left < B.min) { say(t('The page is full. Make a block smaller or remove one.')); return } const x = mk(type, Math.min(B.h, left)); setP((q) => ({ ...q, blocks: [...q.blocks, x] })); setSel(['photo', 'art', 'quote'].includes(type) ? x.id : null) }
  const shift = (id: string, by: number) => setP((q) => { const l = [...q.blocks], i = l.findIndex((x) => x.id === id), j = i + by; if (j < 0 || j >= l.length) return q; [l[i], l[j]] = [l[j], l[i]]; return { ...q, blocks: l } })
  let r = 0
  return <dialog ref={dlg} className="pad pg" aria-label={t('My own page')} onClose={onClose}>
    <header><button className="icon" aria-label={t('Close')} onClick={onClose}><X size={22} /></button><h2>{t('My own page')}</h2><small>{left ? t('{n} rows free', { n: left }) : t('Full')}</small></header>
    <div className="pad-in"><div className="paper" style={{ aspectRatio: `${S.w}/${S.h}` }}><canvas ref={cv} />{p.blocks.map((x) => { const a = y(r); r += x.h; return <button key={x.id} className="hit" aria-label={t(BLOCKS[x.type].name)} aria-pressed={sel === x.id} style={{ top: a + '%', height: y(r) - a + '%' }} onClick={() => { if (!drag.current?.on) setSel(sel === x.id ? null : x.id) }}
      onPointerDown={(e) => { drag.current = { id: x.id, y: e.clientY, on: false }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={(e) => { const g = drag.current; if (!g || g.id !== x.id) return; const box = cv.current!.getBoundingClientRect(), row = (box.height * H) / S.h / PAGE_ROWS, i = p.blocks.findIndex((q) => q.id === x.id), dy = e.clientY - g.y, nx = p.blocks[i + (dy > 0 ? 1 : -1)]; if (nx && Math.abs(dy) > (nx.h * row) / 2 + 6) { g.on = true; g.y += Math.sign(dy) * nx.h * row; shift(x.id, dy > 0 ? 1 : -1); setSel(x.id) } }} onPointerUp={() => { const g = drag.current; setTimeout(() => { if (drag.current === g) drag.current = null }) }} /> })}</div></div>
    <footer>{b ? <div className="blk"><div className="tools"><button className="chip" onClick={() => shift(b.id, -1)} aria-label={t('Move up')}><ArrowUp size={17} /></button><button className="chip" onClick={() => shift(b.id, 1)} aria-label={t('Move down')}><ArrowDown size={17} /></button><button className="chip" disabled={b.h <= BLOCKS[b.type].min} onClick={() => patch(b.id, { h: b.h - 1 })}>{t('Smaller')}</button><button className="chip" disabled={!left} onClick={() => patch(b.id, { h: b.h + 1 })}>{t('Taller')}</button><button className="chip" aria-label={t('Remove')} onClick={() => { setP((q) => ({ ...q, blocks: q.blocks.filter((x) => x.id !== b.id) })); setSel(null) }}><Trash2 size={17} /></button><button className="chip hot" onClick={() => setSel(null)}><Check size={17} />{t('Done')}</button></div>
      {BLOCKS[b.type].label && <label className="field"><span>{t('Words')}</span><input id="block-label" value={b.label === BLOCKS[b.type].label ? t(b.label!) : b.label ?? ''} maxLength={80} dir="auto" onChange={(e) => patch(b.id, { label: e.target.value })} /></label>}
      {b.type === 'photo' && <label className="chip hot self"><ImagePlus size={17} />{t(b.src ? 'Change the photo' : 'Put your photo here')}<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { const q = await takePhoto(f); patch(b.id, { src: q.src, ratio: q.ratio }) } catch (x) { say((x as Error).message) } }} /></label>}
      {b.type === 'art' && <><button className="chip hot self" onClick={() => setPad(true)}><PenLine size={17} />{t('Draw it by hand')}</button><div className="row">{Object.entries(MOTIFS).map(([id, m]) => <button key={id} className="mini" aria-label={t(m.name)} aria-pressed={!b.ink && b.motif === id} onClick={() => patch(b.id, { motif: id, ink: undefined })}><MotifPic id={id} a="#5b0f2b" b="#ffb03a" /></button>)}</div></>}</div>
      : <><label className="field inline"><span>{t('Title')}</span><input id="page-title" value={p.title} maxLength={40} dir="auto" onChange={(e) => setP({ ...p, title: e.target.value })} /></label><div className="row">{Object.entries(BLOCKS).map(([id, x]) => <button key={id} className="card blockc" disabled={left < x.min} onClick={() => add(id)}><Draw w={74} h={52} k={id + d.accent} draw={(c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 74, 52); const k = 74 / 100; c.scale(k, k); c.translate(-7, -10); drawPage(c, 'own', 116, 190, d.accent, 'white', true, false, 2.6, d.lang, { title: '', blocks: [{ id: 'x', type: id, h: id === 'quote' || id === 'water' || id === 'mood' || id === 'stars' ? 6 : 9, label: id === 'quote' ? 'Aa' : undefined }] }) }} /><b>{t(x.name)}</b></button>)}</div><div className="chips">{READY.map((x) => <button key={x.name} className="chip" onClick={() => setP(x.page())}>{t(x.name)}</button>)}</div></>}
      <button className="cta wide" disabled={!p.blocks.length} onClick={() => onDone(p)}><Check size={19} />{t('Put it in my book')}</button></footer>
    {pad && b && <DrawPad title={t('My drawing')} onClose={() => setPad(false)} onDone={(i: Ink) => { const k = trimInk(i); if (k) patch(b.id, { ink: k.ink }); setPad(false) }} />}
  </dialog>
}
