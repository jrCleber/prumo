import {Capacitor,registerPlugin} from '@capacitor/core'
import {App} from '@capacitor/app'
import {useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import {Button,Empty} from './ui'
import {errorText} from './core'
import s from './app.module.css'

interface Device {
  appearance(options:{dark:boolean}):Promise<void>
  exportFile(options:{name:string;mime:string;text:string}):Promise<{saved:boolean}>
  importFile():Promise<{text?:string}>
  authenticate():Promise<{verified:boolean}>
  aiStatus():Promise<{paired:boolean,origin:string}>
  aiPair(options:{origin:string,code:string}):Promise<{paired:boolean,origin:string}>
  aiRequest(options:{action:string,body?:string}):Promise<{json:string}>
}
export const device = registerPlugin<Device>('PrumoDevice')
export const isAndroid=Capacitor.getPlatform()==='android'
export const lockEnabled=()=>localStorage.getItem('prumo.lock')==='true'
export async function setLock(value:boolean){
  if(!isAndroid)throw new Error('Disponível no Android.')
  const result=await device.authenticate()
  if(!result.verified)throw new Error('Autenticação necessária.')
  localStorage.setItem('prumo.lock',String(value))
}
export async function writeFile(name:string,mime:string,text:string){
  if(isAndroid)return (await device.exportFile({name,mime,text})).saved
  if(!import.meta.env.DEV)throw new Error('Exporte pelo Android.')
  const url=URL.createObjectURL(new Blob([text],{type:mime}))
  const anchor=document.createElement('a')
  anchor.href=url;anchor.download=name;anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
  return true
}

export function DeviceGate({children}:{children:ReactNode}){
  const [locked,setLocked]=useState(()=>isAndroid&&lockEnabled())
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  useEffect(()=>{
    if(!isAndroid)return
    let left=0
    const listener=App.addListener('appStateChange',({isActive})=>{
      if(!isActive){left=Date.now();return}
      if(left&&Date.now()-left>=30000&&lockEnabled())setLocked(true)
      left=0
    })
    return ()=>{void listener.then(handle=>handle.remove())}
  },[])
  const unlock=async()=>{
    setBusy(true);setFailure('')
    try {if((await device.authenticate()).verified)setLocked(false)}
    catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  if(!locked)return children
  return <main className={s.shell}><Empty action={<Button busy={busy} onClick={()=>void unlock()}>Desbloquear</Button>}>
    Prumo bloqueado. Use a biometria ou a credencial do dispositivo.
    {failure&&<span role="alert" className={s.error}>{failure}</span>}
  </Empty></main>
}
