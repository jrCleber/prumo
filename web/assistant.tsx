import {useState,useEffect} from 'react'
import {z} from 'zod'
import {device,isAndroid} from './device'
import {usePrumo} from './state'
import {core,errorText} from './core'
import {bounds,dateLabel,moveMonth} from './model'
import type {Filter} from './model'
import {brl} from './money'
import {Button,Empty,Field,Picker,Sheet,Toggle} from './ui'
import s from './app.module.css'

const providerNames={openai:'OpenAI · GPT',anthropic:'Anthropic · Claude',gemini:'Google · Gemini',compatible:'Endpoint compatível'}
const providerSchema=z.enum(['openai','anthropic','gemini','compatible'])
const modelsSchema=z.array(z.object({id:z.string(),name:z.string(),provider:providerSchema}))
type Models=z.infer<typeof modelsSchema>
type Provider=z.infer<typeof providerSchema>
type Prefs={enabled:boolean,provider:Provider|'',model:string}
const prefsKey='prumo.ai'
const historyKey='prumo.ai.history'
const defaults:Prefs={enabled:false,provider:'',model:''}
function prefs():Prefs{
  try {
    return z.object({enabled:z.boolean(),provider:providerSchema.or(z.literal('')),model:z.string()}).parse(JSON.parse(localStorage.getItem(prefsKey)||'null'))
  } catch{return defaults}
}
function setPrefs(value:Prefs){localStorage.setItem(prefsKey,JSON.stringify(value))}
function history():string[]{
  try{return z.array(z.string()).parse(JSON.parse(localStorage.getItem(historyKey)||'[]'))}catch{return []}
}
async function request(action:string,body?:unknown){
  if(!isAndroid)throw new Error('A integração de IA está disponível no Android.')
  return JSON.parse((await device.aiRequest({action,body:body===undefined?undefined:JSON.stringify(body)})).json) as unknown
}
const amount=z.string().regex(/^[1-9][0-9]{0,11}$/)
const kind=z.enum(['expense','income'])
const intentSchema=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('draft'),kind,amount,category:z.string().min(1).max(60),description:z.string().max(140).optional(),date:z.iso.date(),method:z.enum(['Pix','Cartão','Dinheiro','Boleto']).optional()}),
  z.strictObject({action:z.literal('query'),kind,category:z.string().min(1).max(60),period:z.enum(['this_month','last_month'])}),
  z.strictObject({action:z.literal('compare')}),
  z.strictObject({action:z.literal('need_amount')})
])
export type AIDraft={kind:'expense'|'income',amount:string,category:string,description:string,date:string,method:string}
type Result=
  |{type:'draft',value:AIDraft}
  |{type:'query',filter:Filter,total:string,category:string}
  |{type:'compare',value:Awaited<ReturnType<typeof core.analysis>>}
  |{type:'question'}

export function AISettings(){
  const p=usePrumo()
  const [value,assign]=useState(prefs)
  const [paired,setPaired]=useState(false)
  const [origin,setOrigin]=useState('')
  const [code,setCode]=useState('')
  const [models,setModels]=useState<Models>([])
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [recent,setRecent]=useState(history)
  const update=(next:Prefs)=>{assign(next);setPrefs(next)}
  useEffect(()=>{
    if(!isAndroid)return
    let active=true
    void device.aiStatus().then(status=>{
      if(!active)return
      setPaired(status.paired);setOrigin(status.origin)
    }).catch(error=>{if(active)setError(errorText(error))})
    return ()=>{active=false}
  },[])
  const perform=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');setMessage('')
    try{await action()}catch(error){setError(errorText(error))}
    finally{setBusy(false)}
  }
  const load=async()=>setModels(modelsSchema.parse(await request('models')))
  const offered=Array.from(new Set(models.map(m=>m.provider)))
  return <div className={s.form}>
    <p className={s.muted}>A IA é opcional. Antes de enviar uma solicitação, confira o texto e o provedor. O extrato fica no dispositivo.</p>
    {isAndroid?<Toggle label="Ativar assistente de IA" value={value.enabled} onChange={enabled=>update({...value,enabled})}/>:<p className={s.muted}>Configure o serviço pelo app Android.</p>}
    {isAndroid&&value.enabled&&(!paired?<form className={s.form} onSubmit={e=>{
      e.preventDefault()
      void perform(async()=>{
        const status=await device.aiPair({origin,code});setPaired(status.paired);setOrigin(status.origin);setCode('')
        await load();setMessage('Serviço pareado.')
      })
    }}>
      <Field label="Endereço HTTPS do serviço" type="url" value={origin} onChange={e=>setOrigin(e.target.value)} placeholder="https://ia.exemplo.com" required/>
      <Field label="Código de pareamento" type="password" autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} help="Peça um código de uso único ao operador do serviço." required/>
      <Button type="submit" busy={busy}>Parear serviço</Button>
    </form>:<>
      <p className={s.meta}>Serviço pareado · {origin}</p>
      <Button variant="secondary" busy={busy} onClick={()=>void perform(load)}>Carregar provedores e modelos</Button>
      {offered.length>0&&<Picker label="Provedor" value={value.provider} onChange={id=>update({...value,provider:id as Provider,model:''})}
        options={offered.map(id=>({value:id,label:providerNames[id]}))}/>}
      {value.provider&&models.some(m=>m.provider===value.provider)&&<Picker label="Modelo" value={value.model}
        onChange={model=>update({...value,model})} options={models.filter(m=>m.provider===value.provider).map(m=>({value:m.id,label:m.name}))}/>}
      {value.provider&&value.model&&<Button variant="secondary" busy={busy} onClick={()=>void perform(async()=>{
        await request('test',{provider:value.provider,model:value.model});setMessage('O modelo respondeu ao teste.')
      })}>Testar conexão</Button>}
    </>)}
    {paired&&<Button variant="danger" busy={busy} onClick={()=>void perform(async()=>{
      await request('revoke',{});setPaired(false);setOrigin('');setModels([]);update(defaults);setMessage('Acesso revogado.')
    })}>Revogar acesso</Button>}
    {recent.length>0&&<Button variant="secondary" onClick={()=>{localStorage.removeItem(historyKey);setRecent([]);p.toast({text:'Histórico de IA apagado.'})}}>Apagar histórico local de IA</Button>}
    {message&&<p role="status" className={s.status}>{message}</p>}
    {error&&<p role="alert" className={s.error}>{error}</p>}
  </div>
}

const fold=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR').trim()
export function Assistant({close,onDraft,onQuery}:{close:()=>void,onDraft:(draft:AIDraft)=>void,onQuery?:(filter:Filter)=>void}){
  const p=usePrumo()
  const setting=prefs()
  const [text,setText]=useState('')
  const [review,setReview]=useState(false)
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  const [result,setResult]=useState<Result|null>(null)
  const [settings,setSettings]=useState(false)
  const configured=setting.enabled&&setting.provider!==''&&setting.model!==''
  const send=async()=>{
    if(!configured||busy)return
    setBusy(true);setFailure('');setResult(null)
    try{
      const raw=await request('intent',{provider:setting.provider,model:setting.model,text:text.trim(),today:p.today})
      const parsed=intentSchema.safeParse(raw)
      if(!parsed.success)throw new Error('A resposta da IA está fora do formato esperado. Nada foi salvo.')
      const answer=parsed.data
      if(answer.action==='draft'||answer.action==='query'){
        const category=p.summary!.categories.find(c=>!c.archived&&c.kind===answer.kind&&fold(c.name)===fold(answer.category))
        if(!category&&answer.action==='query')throw new Error('A categoria indicada pela IA não foi encontrada.')
        if(answer.action==='draft'){
          if(answer.date<'1900-01-01'||answer.date>p.today)throw new Error('A IA retornou uma data fora do intervalo. Revise a solicitação.')
          setResult({type:'draft',value:{kind:answer.kind,amount:answer.amount,category:category?.id??'',description:answer.description??'',date:answer.date,method:answer.method??''}})
        }else{
          const month=answer.period==='last_month'?moveMonth(p.today.slice(0,7),-1):p.today.slice(0,7)
          const filter:Filter={...bounds(month),category:category!.id,kind:answer.kind,status:'settled'}
          if(month===p.today.slice(0,7))filter.to=p.today
          const statement=await core.statement(filter)
          setResult({type:'query',filter,total:statement[answer.kind],category:category!.name})
        }
      }else if(answer.action==='compare'){
        const data=await core.analysis(p.today,p.today.slice(0,7),3)
        setResult({type:'compare',value:data})
      }else setResult({type:'question'})
      localStorage.setItem(historyKey,JSON.stringify([text.trim(),...history()].slice(0,20)))
      setReview(false)
    }catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  return <Sheet title="Perguntar ao Prumo" close={close}><div className={s.form}>
    {settings?<AISettings/>:!configured?<Empty action={<Button onClick={()=>setSettings(true)}>Configurar IA</Button>}>Ative e escolha um modelo para usar o assistente.</Empty>:<>
      <label>Sua solicitação<textarea maxLength={500} value={text} onChange={e=>{setText(e.target.value);setReview(false);setResult(null)}} placeholder="Gastei 85,90 no mercado ontem no Pix."/></label>
      {!review&&<Button disabled={!text.trim()} onClick={()=>setReview(true)}>Revisar envio</Button>}
      {review&&<div className={s.form}>
        <p>Envio para {providerNames[setting.provider as Provider]}. O serviço recebe o texto acima e a data local {dateLabel(p.today)} para interpretar referências de tempo.</p>
        <Button busy={busy} onClick={()=>void send()}>Autorizar e enviar</Button>
        <Button variant="text" disabled={busy} onClick={()=>setReview(false)}>Voltar à edição</Button>
      </div>}
      {result?.type==='question'&&<p role="status">Qual foi o valor do lançamento?</p>}
      {result?.type==='draft'&&<div className={s.form}>
        <p>Proposta · {brl(result.value.amount,p.hidden)} · {dateLabel(result.value.date)} · {p.cat(result.value.category)?.name||'Escolher categoria'}{result.value.method&&' · '+result.value.method}.</p>
        <p>Conta sugerida · {p.summary?.accounts.find(a=>!a.archived)?.name}. Revise no formulário.</p>
        <Button onClick={()=>onDraft(result.value)}>Revisar lançamento</Button>
        <Button variant="text" onClick={()=>setResult(null)}>Descartar proposta</Button>
      </div>}
      {result?.type==='query'&&<div className={s.form}>
        <strong>{result.category} · {brl(result.total,p.hidden)}</strong>
        <p>{dateLabel(result.filter.from??'')} a {dateLabel(result.filter.to??'')}</p>
        {onQuery&&<Button onClick={()=>onQuery(result.filter)}>Ver lançamentos</Button>}
      </div>}
      {result?.type==='compare'&&<section className={s.section}>
        <h2>Variação de despesas por categoria</h2>
        {result.value.hasBase?<><p className={s.meta}>{dateLabel(result.value.currentFrom)} a {dateLabel(result.value.currentTo)} comparado a {dateLabel(result.value.previousFrom)} a {dateLabel(result.value.previousTo)}.</p>
          {result.value.differences.length===0?<p>Os gastos foram iguais no período equivalente.</p>:<ul>
            {[...result.value.differences.filter(d=>BigInt(d.change)>0n).slice(0,3),...result.value.differences.filter(d=>BigInt(d.change)<0n).slice(-3).reverse()].map(d=><li key={d.category}>{p.cat(d.category)?.name||d.category} · {brl(d.change,p.hidden)}</li>)}
          </ul>}
        </>:<p>Sem base de comparação.</p>}
      </section>}
      <Button variant="text" onClick={()=>setSettings(true)}>Preferências de IA</Button>
    </>}
    {failure&&<p className={s.error} role="alert">{failure}</p>}
  </div></Sheet>
}
