import {Capacitor,registerPlugin} from '@capacitor/core'
import type {PluginListenerHandle} from '@capacitor/core'
import {App} from '@capacitor/app'
import {UserRound} from 'lucide-react'
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {useLocation,useNavigate} from 'react-router-dom'
import {z} from 'zod'
import identity from '../prumo.config.json'
import brand from '../marca/prumo.svg?url'
import googleMark from './assets/google-g.png'
import {Button,Empty,Field,PageTitle} from './ui'
import s from './app.module.css'
import styles from './auth.module.css'

const authState=z.object({
  configured:z.boolean(),
  googleAvailable:z.boolean(),
  user:z.object({email:z.string(),name:z.string(),provider:z.enum(['google','password'])}).nullable()
})
type AuthState=z.infer<typeof authState>
type Mode='login'|'create'|'reset'
type AuthAction='email'|'google'|'logout'
const auth=registerPlugin<{
  status():Promise<unknown>
  addListener(event:'sessionChanged',listener:(value:unknown)=>void):Promise<PluginListenerHandle>
  signInEmail(options:{email:string,password:string}):Promise<unknown>
  createAccount(options:{email:string,password:string}):Promise<unknown>
  resetPassword(options:{email:string}):Promise<void>
  signInGoogle():Promise<unknown>
  signOut():Promise<unknown>
}>('PrumoAuth')
const SessionContext=createContext<AuthState['user']>(null)
const SignOutContext=createContext<()=>Promise<void>>(async()=>{})
const android=Capacitor.getPlatform()==='android'
const localDevelopment=import.meta.env.DEV&&!Capacitor.isNativePlatform()
const unavailableMessage='O login do Prumo não está configurado nesta versão.'

function useAuthAction(){
  const [busy,setBusy]=useState<AuthAction|null>(null)
  const [failure,setFailure]=useState('')
  const running=useRef(false)
  const run=async(action:AuthAction,request:()=>Promise<void>)=>{
    if(running.current)return
    running.current=true
    setBusy(action);setFailure('')
    try{await request()}
    catch(error){
      const parsed=z.object({message:z.string(),code:z.string().optional()}).safeParse(error)
      if(parsed.success){
        if(parsed.data.code!=='GOOGLE_CANCELLED')setFailure(parsed.data.message)
      }else setFailure('Não foi possível concluir. Tente novamente.')
    }finally{
      running.current=false
      setBusy(null)
    }
  }
  return {busy,failure,clearFailure:()=>setFailure(''),run}
}

function LoginScreen({children}:{children:ReactNode}){
  return <main className={styles.login}>
    <div className={styles.account}>
      <header className={styles.brand}><img src={brand} alt="" width="42" height="42"/><span>{identity.name}</span></header>
      {children}
    </div>
  </main>
}

export function AuthGate({children}:{children:ReactNode}){
  const [state,setState]=useState<AuthState|null>(null)
  const [failed,setFailed]=useState(false)
  const [revision,retry]=useState(0)
  const statusRequest=useRef(0)
  const session=useRef<AuthState|null>(null)
  const location=useLocation()
  const navigate=useNavigate()

  const applyState=(value:unknown)=>{
    const next=authState.parse(value)
    session.current=next
    setState(next)
    setFailed(false)
  }

  const completeSignIn=async(response:Promise<unknown>)=>{
    const stateAfterSignIn=authState.safeParse(await response)
    const current=stateAfterSignIn.success&&stateAfterSignIn.data.user
      ? stateAfterSignIn : authState.safeParse(await auth.status())
    if(!current.success||!current.data.user)throw new Error('A sessão ainda não foi aberta. Tente entrar novamente.')
    statusRequest.current++
    applyState(current.data)
  }

  const signOut=async()=>{
    const response=await auth.signOut()
    statusRequest.current++
    applyState(response)
  }

  useEffect(()=>{
    if(!android)return
    let active=true
    const refresh=async()=>{
      const request=++statusRequest.current
      try{
        const current=await auth.status()
        if(active&&request===statusRequest.current)applyState(current)
      }catch{
        if(active&&request===statusRequest.current&&!session.current)setFailed(true)
      }
    }
    const watch=auth.addListener('sessionChanged',()=>{if(active)void refresh()}).catch(()=>undefined)
    const resume=App.addListener('appStateChange',({isActive})=>{if(active&&isActive)void refresh()}).catch(()=>undefined)
    void refresh()
    return ()=>{
      active=false
      for(const listener of [watch,resume])void listener.then(handle=>handle?.remove()).catch(()=>{})
    }
  },[revision])

  useLayoutEffect(()=>{
    if(localDevelopment||state?.user||location.pathname==='/')return
    navigate('/',{replace:true})
  },[state,location.pathname,navigate])

  if(localDevelopment)return children
  if(state?.user)return <SessionContext.Provider value={state.user}>
    <SignOutContext.Provider value={signOut}>{children}</SignOutContext.Provider>
  </SessionContext.Provider>
  return <LoginScreen>
    {!android||state?.configured===false?<Empty>{unavailableMessage}</Empty>:
      failed?<Empty action={<Button onClick={()=>{setFailed(false);retry(value=>value+1)}}>Tentar novamente</Button>}>
        Não foi possível verificar sua sessão.
      </Empty>:
      state?<SignInForm googleAvailable={state.googleAvailable} completeSignIn={completeSignIn}/>:
      <p className={s.status} role="status">Verificando sessão…</p>}
  </LoginScreen>
}

function SignInForm({googleAvailable,completeSignIn}:{googleAvailable:boolean;completeSignIn:(response:Promise<unknown>)=>Promise<void>}){
  const [mode,setMode]=useState<Mode>('login')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [notice,setNotice]=useState('')
  const {busy,failure,clearFailure,run}=useAuthAction()

  const prepare=(target:Mode)=>{
    setPassword('');clearFailure();setNotice('');setMode(target)
  }
  const submit=()=>run('email',async()=>{
    setNotice('')
    const options={email:email.trim(),password}
    if(mode==='reset'){
      await auth.resetPassword({email:options.email})
      setNotice('Se houver uma conta com esse e-mail, você receberá instruções para redefinir a senha.')
    }else if(mode==='create'){
      await completeSignIn(auth.createAccount(options))
    }else{
      await completeSignIn(auth.signInEmail(options))
    }
  })
  return <section className={styles.card}>
    <div className={styles.title}>
      <h1>{mode==='create'?'Criar conta':mode==='reset'?'Redefinir senha':'Entre na sua conta'}</h1>
      {mode==='login'&&<p className={s.muted}>Acesse sua conta para abrir o orçamento.</p>}
    </div>
    <form className={s.form} onSubmit={event=>{event.preventDefault();void submit()}}>
      <Field label="E-mail" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
        maxLength={254} required value={email} onChange={event=>setEmail(event.target.value)} disabled={busy!==null}/>
      {mode!=='reset'&&<Field label="Senha" type="password" autoComplete={mode==='create'?'new-password':'current-password'}
        minLength={mode==='create'?6:undefined} maxLength={4096} required value={password}
        onChange={event=>setPassword(event.target.value)} disabled={busy!==null}
        help={mode==='create'?'Use pelo menos seis caracteres.':undefined}/>}
      <Button type="submit" disabled={busy!==null} busy={busy==='email'}>
        {mode==='create'?'Criar conta':mode==='reset'?'Enviar instruções':'Entrar com e-mail'}
      </Button>
    </form>
    {mode==='login'?<>
      {googleAvailable&&<>
        <div className={styles.divider} aria-hidden>ou</div>
        <Button className={styles.google} variant="secondary" disabled={busy!==null} busy={busy==='google'}
          onClick={()=>void run('google',()=>completeSignIn(auth.signInGoogle()))}>
          <img className={styles.googleMark} src={googleMark} alt="" width="20" height="20"/>
          Continuar com Google
        </Button>
      </>}
      <div className={styles.actions}>
        <Button variant="text" disabled={busy!==null} onClick={()=>prepare('create')}>Criar conta</Button>
        <Button variant="text" disabled={busy!==null} onClick={()=>prepare('reset')}>Esqueci a senha</Button>
      </div>
    </>:<Button variant="text" disabled={busy!==null} onClick={()=>prepare('login')}>Voltar ao login</Button>}
    {notice&&<p className={s.status} role="status">{notice}</p>}
    {failure&&<p className={s.error} role="alert">{failure}</p>}
  </section>
}

export function AccountPage(){
  const navigate=useNavigate()
  const user=useContext(SessionContext)
  const signOut=useContext(SignOutContext)
  const {busy,failure,run}=useAuthAction()
  const home=()=>navigate('/')
  return <div className={styles.account}>
    <PageTitle back={home}>Conta Prumo</PageTitle>
    {user?<section className={styles.card}>
      <span className={styles.badge} aria-hidden><UserRound size={23}/></span>
      <div className={styles.title}>
        <h2>Você está conectado</h2>
        <p className={s.muted}>Seu orçamento fica neste dispositivo.</p>
      </div>
      <div className={styles.profile}>
        {user.name&&<strong>{user.name}</strong>}
        <p>{user.email}</p>
        <small className={s.meta}>{user.provider==='google'?'Conectado pelo Google':'Conectado por e-mail'}</small>
      </div>
      <Button onClick={home}>Voltar ao orçamento</Button>
      <Button variant="secondary" busy={busy==='logout'} onClick={()=>void run('logout',signOut)}>Sair da conta</Button>
      {failure&&<p className={s.error} role="alert">{failure}</p>}
    </section>:<Empty>O login Android está indisponível na interface de desenvolvimento.</Empty>}
  </div>
}
