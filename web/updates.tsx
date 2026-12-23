import {App} from '@capacitor/app'
import {registerPlugin} from '@capacitor/core'
import {Download} from 'lucide-react'
import {createContext,useContext,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import identity from '../prumo.config.json'
import {errorText} from './core'
import {isAndroid} from './device'
import {Button,Toggle} from './ui'
import s from './app.module.css'

type VersionStatus={
  versionName:string
  versionCode:number
  channel:'direct'|'play'|'disabled'
  available?:{versionName:string;versionCode:number}
  notifications?:boolean
}

const updates=registerPlugin<{
  status():Promise<VersionStatus>
  check(options:{force:boolean}):Promise<VersionStatus>
  notifications(options:{enabled:boolean}):Promise<VersionStatus>
  open():Promise<void>
}>('PrumoUpdates')

const UpdateContext=createContext<{
  status:VersionStatus
  setStatus:(value:VersionStatus)=>void
}>({
  status:{versionName:identity.versionName,versionCode:identity.versionCode,channel:'disabled'},
  setStatus:()=>undefined,
})

export function UpdateProvider({children}:{children:ReactNode}){
  const [status,setStatus]=useState<VersionStatus>(()=>({
    versionName:identity.versionName,versionCode:identity.versionCode,channel:'disabled',
  }))
  useEffect(()=>{
    if(!isAndroid)return
    let active=true
    const refresh=async()=>{
      try {
        const current=await updates.status()
        if(active)setStatus(current)
        if(current.channel!=='direct')return
        const latest=await updates.check({force:false})
        if(active)setStatus(latest)
      }catch{ /* The installed version is still usable when offline. */ }
    }
    void refresh()
    const listener=App.addListener('appStateChange',({isActive})=>{if(isActive)void refresh()})
    return ()=>{active=false;void listener.then(handle=>handle.remove())}
  },[])
  return <UpdateContext.Provider value={{status,setStatus}}>{children}</UpdateContext.Provider>
}

export function UpdateBanner(){
  const {status}=useContext(UpdateContext)
  const [failure,setFailure]=useState('')
  if(!status.available)return null
  return <aside className={s.updateBanner} aria-label="Atualização do Prumo">
    <Download size={20} aria-hidden="true"/>
    <div><strong>Prumo {status.available.versionName} disponível</strong>
      {failure&&<p role="alert" className={s.error}>{failure}</p>}
    </div>
    <Button variant="text" onClick={()=>{setFailure('');void updates.open().catch(error=>setFailure(errorText(error)))}}>Baixar atualização</Button>
  </aside>
}

export function UpdateSettings(){
  const {status,setStatus}=useContext(UpdateContext)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [failure,setFailure]=useState('')
  const run=async(action:()=>Promise<void>)=>{
    setBusy(true);setMessage('');setFailure('')
    try{await action()}catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  return <section className={s.section}>
    <h2>Versão do app</h2>
    <p className={s.muted}>Prumo {status.versionName} · compilação {status.versionCode}</p>
    {status.channel==='play'&&<Button variant="secondary" onClick={()=>void run(()=>updates.open())} busy={busy}>Abrir na Google Play</Button>}
    {status.channel==='direct'&&<>
      {status.available&&<Button variant="secondary" onClick={()=>void run(()=>updates.open())} busy={busy}>Baixar Prumo {status.available.versionName}</Button>}
      <Button variant="text" disabled={busy} onClick={()=>void run(async()=>{
        const latest=await updates.check({force:true})
        setStatus(latest)
        if(!latest.available)setMessage('Nenhuma atualização compatível disponível.')
      })}>Buscar atualizações</Button>
      <Toggle label="Notificações de novas versões" value={!!status.notifications}
        onChange={value=>{if(!busy)void run(async()=>setStatus(await updates.notifications({enabled:value})))}}/>
    </>}
    {message&&<p role="status" className={s.muted}>{message}</p>}
    {failure&&<p role="alert" className={s.error}>{failure}</p>}
  </section>
}
