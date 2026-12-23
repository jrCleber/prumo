import {useRef,useState} from 'react'
import {Sparkles} from 'lucide-react'
import {core,errorText} from './core'
import {brl,decimal,parseMoney} from './money'
import {dateLabel,kindLabel} from './model'
import type {Entry,EntryInput,Kind} from './model'
import {usePrumo} from './state'
import type {EditOptions} from './state'
import {Button,CategoryIcon,DateField,Field,Picker,Segments,Sheet,Toggle} from './ui'
import {CategoryForm} from './settings'
import {Assistant} from './assistant'
import s from './app.module.css'

const kinds=Object.entries(kindLabel).map(([value,label])=>({value:value as Kind,label:value==='transfer'?'Transferir':label}))
const methods=[['','Sem indicação'],['Pix','Pix'],['Cartão','Cartão'],['Dinheiro','Dinheiro'],['Boleto','Boleto']].map(([value,label])=>({value,label}))
export function EntryEditor({options}:{options:EditOptions}){
  const p=usePrumo()
  const previous=options.entry
  const proposal=options.proposal
  const editing=!!previous&&!options.duplicate
  const accounts=p.summary!.accounts.filter(a=>!a.archived||a.id===previous?.account||a.id===previous?.destination)
  const [kind,setKind]=useState<Kind>(previous?.kind??proposal?.kind??'expense')
  const [amount,setAmount]=useState(previous?decimal(previous.amount):proposal?decimal(proposal.amount):'')
  const [description,setDescription]=useState(previous?.description??proposal?.description??'')
  const [account,setAccount]=useState(previous?.account??accounts[0]?.id??'')
  const [destination,setDestination]=useState(previous?.destination??'')
  const [category,setCategory]=useState(previous?.category??proposal?.category??'')
  const [due,setDue]=useState(previous&&!options.duplicate?previous.due:proposal?.date??p.today)
  const [settled,setSettled]=useState(previous&&!options.duplicate?previous.settled:proposal?.date??p.today)
  const [method,setMethod]=useState(previous?.method??proposal?.method??'')
  const [notes,setNotes]=useState(previous?.notes??'')
  const [mode,setMode]=useState<''|'installments'|'monthly'>('')
  const [count,setCount]=useState('3')
  const [scope,setScope]=useState<'one'|'following'>('one')
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  const [amountError,setAmountError]=useState('')
  const [creating,setCreating]=useState(false)
  const [assistant,setAssistant]=useState(false)
  const [extraCategory,setExtraCategory]=useState<ReturnType<typeof p.cat>>()
  const [id]=useState(()=>editing?previous!.id:crypto.randomUUID())
  const [request]=useState(()=>crypto.randomUUID())
  const sending=useRef(false)
  const amountInput=useRef<HTMLInputElement>(null)
  const categories=p.summary!.categories.filter(c=>kind===c.kind&&(!c.archived||c.id===previous?.category))
  if(extraCategory&&extraCategory.kind===kind&&!categories.some(c=>c.id===extraCategory.id))categories.push(extraCategory)
  const recent=[...new Set([...p.summary!.recentCategories,...categories.map(c=>c.id)])]
    .flatMap(id=>categories.find(c=>c.id===id)??[]).slice(0,3)
  const save=async()=>{
    if(sending.current)return
    const value=parseMoney(amount)
    setFailure('');setAmountError('')
    if(value===null||value==='0'){setAmountError('Informe um valor maior que zero, como 85,90.');amountInput.current?.focus();return}
    if(kind!=='transfer'&&!category){setFailure('Escolha a categoria.');return}
    if(kind==='transfer'&&(!destination||account===destination)){setFailure('Escolha contas de origem e destino diferentes.');return}
    if(settled>p.today){setFailure('Use uma data de liquidação até hoje ou deixe em aberto.');return}
    sending.current=true;setBusy(true)
    const data:EntryInput={id,request,kind,amount:value,description,account,due,settled,method,notes,
      category:kind==='transfer'?undefined:category,destination:kind==='transfer'?destination:undefined}
    if(editing){data.scope=scope}
    else if(mode){data.mode=mode;data.count=Number(count)}
    try {
      await core.save(data,editing);p.refresh();p.setEdit(null);p.toast({text:editing?'Lançamento atualizado.':'Lançamento registrado.'})
    } catch(error) {setFailure(errorText(error))}
    finally{sending.current=false;setBusy(false)}
  }
  const destOptions=accounts.filter(a=>a.id!==account).map(a=>({value:a.id,label:a.name}))
  return <Sheet full title={editing?'Editar lançamento':options.duplicate?'Duplicar lançamento':'Novo lançamento'} close={()=>{if(!sending.current)p.setEdit(null)}}
    footer={<>{failure&&<p role="alert" className={s.error}>{failure}</p>}<Button type="submit" form="entry-form" busy={busy}>Salvar lançamento</Button></>}>
    <form id="entry-form" className={s.form} onSubmit={event=>{event.preventDefault();void save()}}>
      <Segments label="Tipo de movimentação" value={kind} options={kinds} onChange={value=>{setKind(value);setCategory('');setDestination('')}}/>
      <Field ref={amountInput} id="entry-amount" label="Valor em reais" className={s.amount} inputMode="decimal" placeholder="0,00" autoFocus
        icon={<strong>R$</strong>} error={amountError} value={amount} onChange={e=>{setAmount(e.target.value);setAmountError('')}}/>
      {kind==='transfer'?<Picker label="Conta de destino" value={destination} onChange={setDestination} options={destOptions}/>:<>
        {!editing&&recent.length>0&&<div className={s.chips} aria-label="Sugestões de categoria">{recent.map(c=><button key={c.id} className={s.chip} type="button" aria-pressed={category===c.id} onClick={()=>setCategory(c.id)}>
          <CategoryIcon color={c.color} icon={c.icon}/>{c.name}</button>)}</div>}
        <Picker title="Escolher categoria" label="Categoria" value={category} onChange={setCategory}
          options={categories.map(c=>({value:c.id,label:c.name,sub:p.summary!.recentCategories.slice(0,4).includes(c.id)?'Recente':undefined,icon:<CategoryIcon color={c.color} icon={c.icon}/>}))}
          action={{label:'+ Criar categoria',run:()=>setCreating(true)}}/>
      </>}
      <Picker label={kind==='transfer'?'Conta de origem':'Conta'} value={account} onChange={value=>{setAccount(value);if(value===destination)setDestination('')}} options={accounts.map(a=>({value:a.id,label:a.name}))}/>
      <Toggle label={kind==='income'?'Recebido':kind==='transfer'?'Transferido':'Pago'} value={!!settled} onChange={checked=>setSettled(checked?p.today:'')}/>
      {settled&&<DateField label="Data de liquidação" today={p.today} value={settled} onChange={value=>{setSettled(value); if(due===p.today)setDue(value)}}/>}
      {!settled&&<DateField label="Vencimento" today={p.today} value={due} onChange={setDue}/>}
      <Field label="Descrição (opcional)" value={description} maxLength={140} onChange={e=>setDescription(e.target.value)}/>
      <details className={s.details}><summary>Mais opções</summary><div>
        {settled&&<DateField label="Vencimento" today={p.today} value={due} onChange={setDue}/>}
        <Picker label="Meio de pagamento" value={method} onChange={setMethod} options={methods}/>
        <label>Observações <textarea value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)}/></label>
        {!editing&&<><Picker label="Repetição" value={mode} onChange={value=>setMode(value as typeof mode)} options={[{value:'',label:'Uma vez'},{value:'installments',label:'Parcelar o total'},{value:'monthly',label:'Repetir mensalmente'}]}/>
          {mode&&<Field label={mode==='monthly'?'Número de meses':'Número de parcelas'} inputMode="numeric" maxLength={3} value={count} onChange={e=>setCount(e.target.value)}/>}</>}
      </div></details>
      {editing&&previous?.series&&<Picker label="Aplicar edição a" value={scope} onChange={value=>setScope(value as typeof scope)} options={[{value:'one',label:'Apenas esta ocorrência'},{value:'following',label:'Esta e as seguintes'}]}/>}
      {!editing&&<Button variant="text" onClick={()=>setAssistant(true)}><Sparkles size={18}/>Escrever com IA</Button>}
    </form>
    {creating&&kind!=='transfer'&&<CategoryForm kind={kind} close={()=>setCreating(false)} saved={value=>{setExtraCategory(value);setCategory(value.id);setCreating(false)}}/>}
    {assistant&&<Assistant close={()=>setAssistant(false)} onDraft={draft=>{
      setKind(draft.kind);setAmount(decimal(draft.amount));setDescription(draft.description);setSettled(draft.date);setDue(draft.date);setCategory(draft.category);setMethod(draft.method);setDestination('');setAssistant(false)
    }}/>}
  </Sheet>
}
export function EntryDetail({entry}:{entry:Entry}){
  const p=usePrumo()
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  const close=()=>p.setDetail(null)
  const action=async(run:()=>Promise<unknown>,text:string,undo?:()=>Promise<unknown>)=>{
    if(busy)return
    setBusy(true);setFailure('')
    try{await run();p.refresh();close();p.toast({text,undo})}
    catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  const edit=(duplicate=false)=>{close();p.setEdit({entry,duplicate})}
  const account=p.summary?.accounts.find(a=>a.id===entry.account)
  const destination=p.summary?.accounts.find(a=>a.id===entry.destination)
  return <Sheet title={entry.description} close={close}><div className={s.form}>
    <strong className={s.amount}>{brl(entry.amount,p.hidden)}</strong>
    <p>{kindLabel[entry.kind]} · {p.cat(entry.category)?.name??account?.name}{destination&&' → '+destination.name}</p>
    {entry.category&&account&&<p>{account.name}</p>}
    <p>Vencimento em {dateLabel(entry.due)}. {entry.settled?'Liquidado em '+dateLabel(entry.settled)+'.':'Em aberto.'}</p>
    {entry.method&&<p>Meio · {entry.method}</p>}
    {entry.notes&&!p.hidden&&<p>{entry.notes}</p>}
    {failure&&<p className={s.error} role="alert">{failure}</p>}
    {!entry.settled&&<Button busy={busy} onClick={()=>void action(()=>core.save({...entry,settled:p.today,request:crypto.randomUUID()},true),'Lançamento liquidado.')}>Liquidar hoje</Button>}
    <Button variant="secondary" onClick={()=>edit()}>Editar</Button>
    <Button variant="secondary" onClick={()=>edit(true)}>Duplicar</Button>
    <Button variant="danger" onClick={()=>setConfirm(true)}>Excluir</Button>
    {confirm&&<Sheet title="Excluir lançamento?" description="Você pode desfazer a exclusão logo após confirmar." close={()=>setConfirm(false)}><div className={s.form}>
      {failure&&<p role="alert" className={s.error}>{failure}</p>}
      <Button variant="danger" busy={busy} onClick={()=>void action(()=>core.deleted(entry.id,true),'Lançamento excluído.',()=>core.deleted(entry.id,false))}>Confirmar exclusão</Button>
      <Button variant="secondary" onClick={()=>setConfirm(false)}>Cancelar</Button>
    </div></Sheet>}
  </div></Sheet>
}
