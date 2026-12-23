import {createContext,useContext,useEffect,useState} from 'react'
import type { ReactNode } from 'react'
import {Capacitor} from '@capacitor/core'
import {device} from './device'
import type {AIDraft} from './assistant'
import {core,errorText} from './core'
import {civilToday} from './model'
import type {Category, Entry, Filter, Summary} from './model'

type Theme='auto'|'light'|'dark'
type Toast={text:string;undo?:()=>Promise<unknown>}
export type EditOptions={entry?:Entry, duplicate?:boolean,proposal?:AIDraft}
type State={
  today:string; month:string; setMonth:(value:string)=>void; timeZone:string; setTimeZone:(value:string)=>void
  summary:Summary|null; failure:string; refresh:()=>void; revision:number;
  hidden:boolean; setHidden:(value:boolean)=>void; theme:Theme; setTheme:(value:Theme)=>void
  toast:(value:Toast)=>void; notice:Toast|null; clearToast:()=>void;
  filter:Filter; setFilter:(value:Filter)=>void;
  edit:EditOptions|null; setEdit:(value:EditOptions|null)=>void;
  detail:Entry|null; setDetail:(value:Entry|null)=>void;
  cat:(id?:string)=>Category|undefined
}
const Context=createContext<State|null>(null)
export const usePrumo=()=>{
  const state=useContext(Context)
  if(!state)throw new Error('Prumo indisponível')
  return state
}
function stored<T extends string>(key:string,fallback:T):T{return (localStorage.getItem('prumo.'+key) as T|null)??fallback}
export function useAppearance(){
  const [theme,changeTheme]=useState<Theme>(()=>stored<Theme>('theme','auto'))
  useEffect(()=>{
    const system=matchMedia('(prefers-color-scheme:dark)')
    const update=()=>{const active=theme==='auto'?(system.matches?'dark':'light'):theme
      document.documentElement.dataset.theme=active
      if(Capacitor.isNativePlatform())void device.appearance({dark:active==='dark'}).catch(()=>undefined)}
    update();system.addEventListener('change',update)
    return ()=>system.removeEventListener('change',update)
  },[theme])
  return {
    theme,
    setTheme:(value:Theme)=>{localStorage.setItem('prumo.theme',value);changeTheme(value)}
  }
}
export function Provider({children,appearance}:{children:ReactNode,appearance:ReturnType<typeof useAppearance>}){
  const {theme,setTheme}=appearance
  const [timeZone,changeTimeZone]=useState(()=>stored('zone',Intl.DateTimeFormat().resolvedOptions().timeZone))
  const [today,setToday]=useState(()=>civilToday(timeZone))
  const [month,setMonth]=useState(today.slice(0,7))
  const [revision,setRevision]=useState(0)
  const [summary,setSummary]=useState<Summary|null>(null)
  const [failure,setFailure]=useState('')
  const [notice,toast]=useState<Toast|null>(null)
  const [hidden,changeHidden]=useState(()=>stored('hidden','false' as string)==='true')
  const [edit,setEdit]=useState<EditOptions|null>(null)
  const [detail,setDetail]=useState<Entry|null>(null)
  const [filter,setFilter]=useState<Filter>({})
  const refresh=()=>setRevision(value=>value+1)
  useEffect(()=>{
    const update=()=>setToday(civilToday(timeZone))
    update()
    document.addEventListener('visibilitychange',update)
    const timer=window.setInterval(update,60000)
    return ()=>{document.removeEventListener('visibilitychange',update);window.clearInterval(timer)}
  },[timeZone])
  useEffect(()=>{
    let active=true
    setFailure('')
    core.summary(today,month,true).then(value=>{
      if(!active)return
      setSummary(value)
      if(value.alert)toast({text:value.alert===100?'Você atingiu o teto mensal.':'Você atingiu 80% do teto mensal.'})
    }).catch(error=>{if(active)setFailure(errorText(error))})
    return ()=>{active=false}
  },[today,month,revision])
  useEffect(()=>{
    if(!notice)return
    const timer=window.setTimeout(()=>toast(null),notice.undo?10000:4200)
    return ()=>clearTimeout(timer)
  },[notice])
  const value:State={today,month,setMonth,timeZone,summary,failure,refresh,revision,hidden,theme,toast,notice,clearToast:()=>toast(null),edit,setEdit,detail,setDetail,filter,setFilter,
    setTimeZone:value=>{localStorage.setItem('prumo.zone',value);changeTimeZone(value)},
    setHidden:value=>{localStorage.setItem('prumo.hidden',String(value));changeHidden(value)},
    setTheme,
    cat:id=>summary?.categories.find(category=>category.id===id)
  }
  return <Context.Provider value={value}>{children}</Context.Provider>
}
