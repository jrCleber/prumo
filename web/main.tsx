import React, {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {HashRouter,Link,NavLink,Route,Routes,useLocation,useNavigate} from 'react-router-dom'
import {App as AndroidApp} from '@capacitor/app'
import {Capacitor} from '@capacitor/core'
import {Home as HomeIcon,Settings as SettingsIcon,UserRound} from 'lucide-react'
import identity from '../prumo.config.json'
import brand from '../marca/prumo.svg?url'
import {Provider,useAppearance,usePrumo} from './state'
import {Button,Icon} from './ui'
import {Home,StatementPage,BudgetPage} from './pages'
import {EntryDetail,EntryEditor} from './entry'
import {Settings} from './settings'
import {errorText} from './core'
import {DeviceGate} from './device'
import {AccountPage,AuthGate} from './auth'
import {UpdateBanner,UpdateProvider} from './updates'
import authStyles from './auth.module.css'
import './global.css'
import s from './app.module.css'

declare const __PRUMO_DEV_DEMO__: boolean
const AnalysisPage=lazy(()=>import('./analysis'))
const Catalog=import.meta.env.DEV?lazy(()=>import('./catalog')):null
function App(){
  const p=usePrumo()
  const navigate=useNavigate()
  const location=useLocation()
  const route=location.pathname
  const [returnRoute,setReturnRoute]=useState('')
  const scroll=useRef<Record<string,number>>({})
  const position=useRef(0)
  useLayoutEffect(()=>{
    position.current=scroll.current[route]??0
    window.scrollTo(0,position.current)
    const onScroll=()=>{position.current=window.scrollY}
    window.addEventListener('scroll',onScroll,{passive:true})
    return ()=>{scroll.current[route]=position.current;window.removeEventListener('scroll',onScroll)}
  },[route])
  useEffect(()=>{
    const viewport=window.visualViewport
    const resize=()=>document.documentElement.style.setProperty('--visual-height',(viewport?.height??window.innerHeight)+'px')
    resize()
    viewport?.addEventListener('resize',resize)
    window.addEventListener('resize',resize)
    return ()=>{viewport?.removeEventListener('resize',resize);window.removeEventListener('resize',resize)}
  },[])
  useEffect(()=>{
    if(!Capacitor.isNativePlatform())return
    const subscription=AndroidApp.addListener('backButton',()=>{
      const back=new Event('prumo-sheet-back',{cancelable:true})
      if(!document.dispatchEvent(back))return
      if(route==='/extrato'&&returnRoute){navigate(returnRoute);setReturnRoute('');return}
      if(route!=='/'){navigate('/');return}
      void AndroidApp.minimizeApp()
    })
    return ()=>{void subscription.then(listener=>listener.remove())}
  },[route,navigate,returnRoute])
  const drill=(filter:Parameters<typeof p.setFilter>[0])=>{
    p.setFilter(filter);setReturnRoute(route);navigate('/extrato')
  }
  return <DeviceGate>
    <div className={s.shell}>
      <header className={s.header}>
        <Link to="/" className={s.brand}><img alt="" src={brand}/>{identity.name}</Link>
        <div className={authStyles.headerActions}>
          <Button variant="icon" aria-label="Conta Prumo" onClick={()=>navigate('/conta')}><UserRound size={22} strokeWidth={1.8}/></Button>
          <Button variant="icon" aria-label="Configurações" onClick={()=>navigate('/configuracoes')}><SettingsIcon size={23} strokeWidth={1.8}/></Button>
        </div>
      </header>
      {import.meta.env.DEV&&<div className={s.dev}>{__PRUMO_DEV_DEMO__?'Demonstração · dados fictícios e descartáveis':'Desenvolvimento · base isolada'} <Link to="/catalogo">Componentes</Link></div>}
      <main id="main">
        {route==='/'&&<UpdateBanner/>}
        {p.failure&&<div role="alert" className={s.status}>{p.failure} <Button variant="text" onClick={p.refresh}>Tentar novamente</Button></div>}
        {!p.summary&&!p.failure&&<p className={s.status} role="status">Abrindo seus dados…</p>}
        {p.summary&&<Suspense fallback={<p role="status" className={s.status}>Carregando…</p>}><Routes>
          <Route path="/" element={<Home/>}/>
          <Route path="/extrato" element={<StatementPage back={returnRoute?()=>{navigate(returnRoute);setReturnRoute('')}:undefined}/>}/>
          <Route path="/orcamento" element={<BudgetPage/>}/>
          <Route path="/analises" element={<AnalysisPage drill={drill}/>}/>
          <Route path="/configuracoes" element={<Settings/>}/>
          <Route path="/conta" element={<AccountPage/>}/>
          {Catalog&&<Route path="/catalogo" element={<Catalog/>}/>}
          <Route path="*" element={<Home/>}/>
        </Routes></Suspense>}
      </main>
    </div>
    <nav className={s.navigation} aria-label="Navegação principal">
      <NavLink end to="/" className={s.navLink}><HomeIcon size={22} strokeWidth={1.75}/>Início</NavLink>
      <NavLink to="/extrato" onClick={()=>setReturnRoute('')} className={s.navLink}><Icon name="extrato"/>Extrato</NavLink>
      <button className={s.add} type="button" data-return-focus={!!p.edit} aria-label="Novo lançamento" disabled={!p.summary} onClick={()=>p.setEdit({})}><Icon name="adicionar" size={30}/></button>
      <NavLink to="/orcamento" className={s.navLink}><Icon name="orcamento"/>Orçamento</NavLink>
      <NavLink to="/analises" className={s.navLink}><Icon name="analises"/>Análises</NavLink>
    </nav>
    {p.detail&&<EntryDetail entry={p.detail}/>}
    {p.edit&&<EntryEditor options={p.edit}/>}
    {p.notice&&<aside className={s.toast} role="status"><span>{p.notice.text}</span>
      {p.notice.undo&&<Button variant="text" onClick={async()=>{try{await p.notice?.undo?.();p.refresh();p.toast({text:'Alteração desfeita.'})}catch(error){p.toast({text:errorText(error)})}}}>Desfazer</Button>}
    </aside>}
  </DeviceGate>
}
function Root(){
  const appearance=useAppearance()
  return <HashRouter><UpdateProvider><AuthGate><Provider appearance={appearance}><App/></Provider></AuthGate></UpdateProvider></HashRouter>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Root/></React.StrictMode>)
