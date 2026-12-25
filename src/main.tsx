import './fonts.ts'
import './styles.css'
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, Frame, NotebookPen } from 'lucide-react'
import { go, img, t, useShop } from './core.ts'
import { Bag, Foot, Top } from './shop/Shell.tsx'
import { A } from './ui/bits.tsx'

const Home = lazy(() => import('./shop/Home.tsx').then((m) => ({ default: m.Home }))), ShopPage = lazy(() => import('./shop/Product.tsx').then((m) => ({ default: m.ShopPage }))), ProductPage = lazy(() => import('./shop/Product.tsx').then((m) => ({ default: m.ProductPage }))), GiftPage = lazy(() => import('./shop/Gift.tsx').then((m) => ({ default: m.GiftPage }))), Studio = lazy(() => import('./studio/Studio.tsx').then((m) => ({ default: m.Studio }))), Admin = lazy(() => import('./admin/Admin.tsx').then((m) => ({ default: m.Admin }))), O = () => import('./shop/Order.tsx'), Checkout = lazy(() => O().then((m) => ({ default: m.Checkout }))), Thanks = lazy(() => O().then((m) => ({ default: m.Thanks }))), TrackPage = lazy(() => O().then((m) => ({ default: m.TrackPage }))), AccountPage = lazy(() => O().then((m) => ({ default: m.AccountPage }))), HelpPage = lazy(() => O().then((m) => ({ default: m.HelpPage })))
class Catch extends Component<{ children: ReactNode; k: string }, { bad: string }> { state = { bad: '' }; static getDerivedStateFromError(e: Error) { console.error(e); return { bad: String(e) } } componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.bad) this.setState({ bad: '' }) } render() { return this.state.bad ? <main className="page empty"><h1>{t('This page stumbled')}</h1><p>{t('Your bag is safe. Try again.')}</p><button className="cta" onClick={() => location.reload()}>{t('Reload')}</button></main> : this.props.children } }
function Choose() { return <main className="page choose"><h1>{t('What are we making?')}</h1><div>{([['notebook', 'Notebook', NotebookPen, 'cut-paper-garden-x'], ['planner', 'Planner', BookOpen, 'sunrise-planner-x'], ['board', 'Vision board', Frame, 'grow-board']] as const).map(([k, n, I, p]) => <A key={k} to={'build/' + k} className={'field-' + k}><img src={img(`products/${p}.webp`)} alt="" /><h2><I size={24} strokeWidth={1.7} />{t(n)}</h2></A>)}</div></main> }
function App() {
  const { route, catalog, error, load, toast, lang } = useShop(), [a, b] = route.split('/'); useEffect(() => { load() }, [])
  useEffect(() => { if (catalog) document.title = catalog.settings.shop }, [catalog?.settings.shop])
  if (!catalog) return <main className="boot">{error ? <><p>{error}</p><button className="cta" onClick={load}>{t('Try again')}</button></> : <i aria-label={t('One moment')}><b /><b /><b /><b /></i>}</main>
  const wait = <main className="boot"><i><b /><b /><b /><b /></i></main>, kind = b === 'planner' || b === 'board' ? b : 'notebook', bare = a === 'admin' || (a === 'build' && b)
  const page = a === 'admin' ? <Admin tab={b ?? 'overview'} /> : a === 'build' ? (b ? <Studio key={kind} kind={kind} /> : <Choose />) : a === 'shop' ? <ShopPage /> : a === 'p' ? <ProductPage key={b} slug={b} /> : a === 'gift' ? <GiftPage /> : a === 'checkout' ? <Checkout /> : a === 'thanks' ? <Thanks /> : a === 'track' ? <TrackPage /> : a === 'account' ? <AccountPage /> : a === 'help' ? <HelpPage /> : a === 'home' ? <Home /> : <main className="page empty"><h1>{t('There is no page here')}</h1><button className="cta" onClick={() => go('home')}>{t('Home')}</button></main>
  return <div className="app" data-page={a} key={lang}>{!bare && <Top />}<Catch k={route}><Suspense fallback={wait}>{page}</Suspense></Catch>{!bare && !['checkout', 'gift'].includes(a) && <Foot />}<Bag /><div className="toast" role="status" data-on={toast ? '' : undefined}>{toast}</div></div>
}
createRoot(document.getElementById('root')!).render(<App />)
