import {useEffect,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {Eye,EyeOff,SlidersHorizontal,Search} from 'lucide-react'
import {usePrumo} from './state'
import {core,errorText} from './core'
import {brl,decimal,parseMoney,ratio} from './money'
import {bounds,dateLabel,kindLabel,monthLabel,referenceDate} from './model'
import type {Entry,Filter,Statement,Usage} from './model'
import {Button,CategoryIcon,DateField,Empty,Field,MonthControl,PageTitle,Picker,Sheet} from './ui'
import s from './app.module.css'

export function Row({row}:{row:Entry}){
  const p=usePrumo()
  const category=p.cat(row.category)
  return <button className={s.row} type="button" onClick={()=>p.setDetail(row)}>
    <CategoryIcon color={category?.color||'#d4ebe5'} icon={category?.icon||'transferencia'}/>
    <span>{row.description}<small className={s.meta}>{dateLabel(referenceDate(row))} · {row.settled?kindLabel[row.kind]:'Em aberto'}</small></span>
    <span className={row.kind==='income'?s.income:undefined}>
      {!p.hidden&&(row.kind==='expense'?'−':row.kind==='income'?'+':'')}{brl(row.amount,p.hidden)}
    </span>
  </button>
}
export function Home(){
  const p=usePrumo()
  const navigate=useNavigate()
  const q=p.summary!
  const shown=(raw:string)=>brl(raw,p.hidden)
  let covered=0
  const top=q.usage.find(item=>BigInt(item.paid)>0n)
  const EyeIcon=p.hidden?EyeOff:Eye
  return <div className={s.page}>
    <section className={s.hero} aria-label="Saldo atual">
      <svg className={s.heroArt} viewBox="0 0 154 125" fill="none" aria-hidden><path d="M8 0c19 56 31 65 87 91 25 12 46 25 59 34M44 0c11 41 28 53 74 76 12 6 25 14 36 24M72 0c7 27 25 42 49 55l33 16" stroke="currentColor"/></svg>
      <div className={s.heroHeader}><h2>Saldo atual</h2><Button variant="icon" aria-label={p.hidden?'Mostrar valores':'Ocultar valores'} onClick={()=>p.setHidden(!p.hidden)}><EyeIcon size={21}/></Button></div>
      <div className={s.heroHeadline}>{shown(q.balance)}</div>
      <div className={s.heroTotals}><div><small>Receitas recebidas</small><strong>{shown(q.income)}</strong></div><div><small>Despesas pagas</small><strong>{shown(q.expense)}</strong></div></div>
    </section>
    <section className={s.section}>
      <h2>Orçamento de {monthLabel(p.month)}</h2>
      {q.limit==='0'?<Empty action={<Button onClick={()=>navigate('/orcamento')}>Definir orçamento</Button>}>Defina quanto você quer gastar no mês.</Empty>:<>
        {!p.hidden&&<div className={s.progress} role="img" aria-label="Despesas pagas por categoria em relação ao teto">
          {q.usage.map(u=>{const width=Math.max(0,Math.min(100-covered,ratio(u.paid,q.limit)));covered+=width;return width? <span key={u.category} style={{width:width+'%',background:p.cat(u.category)?.color||'var(--accent)'}}/>:null})}
        </div>}
        <p className={BigInt(q.remaining)<0n?s.expense:s.muted}>{BigInt(q.remaining)<0n?'Você ultrapassou em ':'Restam '}{shown((BigInt(q.remaining)<0n?-BigInt(q.remaining):BigInt(q.remaining)).toString())}</p>
        {top&&!p.hidden&&<small className={s.meta}>Maior gasto · {p.cat(top.category)?.name} · {shown(top.paid)}</small>}
      </>}
    </section>
    {q.upcoming.length>0&&<section className={s.section}><h2>Próximos vencimentos</h2><div className={s.rows}>{q.upcoming.map(row=><Row key={row.id} row={row}/>)}</div></section>}
    <section className={s.section}><h2>Últimos lançamentos</h2>
      {q.recent.length>0?<div className={s.rows}>{q.recent.map(row=><Row key={row.id} row={row}/>)}</div>:
        <Empty action={<Button variant="text" onClick={()=>p.setEdit({})}>Registrar lançamento</Button>}>Suas movimentações aparecem aqui.</Empty>}
    </section>
    {q.recent.length===0&&q.accounts.length===1&&q.balance==='0'&&<section className={s.section}>
      <p className={s.muted}>Seus dados ficam neste dispositivo. Faça um backup antes de desinstalar.</p>
      <Button variant="secondary" onClick={()=>navigate('/configuracoes#contas')}>Ajustar saldo inicial</Button>
    </section>}
    <MonthControl month={p.month} setMonth={p.setMonth}/>
  </div>
}
function FilterPanel({close}:{close:()=>void}){
  const p=usePrumo()
  const [draft,setDraft]=useState<Filter>(p.filter)
  const [minimum,setMinimum]=useState(p.filter.minimum?decimal(p.filter.minimum):'')
  const [maximum,setMaximum]=useState(p.filter.maximum?decimal(p.filter.maximum):'')
  const [failure,setFailure]=useState('')
  const update=(key:keyof Filter,value:string)=>setDraft(prev=>({...prev,[key]:value||undefined}))
  const any={value:'',label:'Todas'}
  const apply=()=>{
    const min=minimum?parseMoney(minimum):undefined,max=maximum?parseMoney(maximum):undefined
    if(min===null||max===null||(min&&max&&BigInt(min)>BigInt(max))||(draft.from&&draft.to&&draft.from>draft.to)){
      setFailure('Confira o período e a faixa de valores.');return
    }
    p.setFilter({...draft,minimum:min,maximum:max});close()
  }
  return <Sheet title="Filtrar extrato" close={close}><div className={s.form}>
    <Button variant="secondary" onClick={()=>setDraft({...draft,...bounds(p.month)})}>Usar {monthLabel(p.month)}</Button>
    <div className={s.two}><DateField label="De" today={p.today} value={draft.from||''} onChange={value=>update('from',value)}/><DateField label="Até" today={p.today} value={draft.to||''} onChange={value=>update('to',value)}/></div>
    <Picker label="Conta" value={draft.account||''} onChange={v=>update('account',v)} options={[any,...p.summary!.accounts.map(a=>({value:a.id,label:a.name}))]}/>
    <Picker label="Tipo" value={draft.kind||''} onChange={v=>update('kind',v)} options={[any,...Object.entries(kindLabel).map(([value,label])=>({value,label}))]}/>
    <Picker label="Situação" value={draft.status||''} onChange={v=>update('status',v)} options={[any,{value:'settled',label:'Liquidado'},{value:'pending',label:'Em aberto'}]}/>
    <Picker label="Categoria" value={draft.category||''} onChange={v=>update('category',v)} options={[any,...p.summary!.categories.map(c=>({value:c.id,label:c.name,icon:<CategoryIcon color={c.color} icon={c.icon}/>}))]}/>
    <div className={s.two}><Field inputMode="decimal" label="Valor mínimo" value={minimum} onChange={e=>setMinimum(e.target.value)}/><Field inputMode="decimal" label="Valor máximo" value={maximum} onChange={e=>setMaximum(e.target.value)}/></div>
    {failure&&<p role="alert" className={s.error}>{failure}</p>}
    <Button onClick={apply}>Aplicar filtros</Button>
    <Button variant="text" onClick={()=>{p.setFilter({});close()}}>Limpar filtros</Button>
  </div></Sheet>
}
export function StatementPage({back}:{back?:()=>void}){
  const p=usePrumo()
  const [data,setData]=useState<Statement|null>(null)
  const [error,setError]=useState('')
  const [filters,setFilters]=useState(false)
  useEffect(()=>{
    let active=true
    setError('')
    const timer=setTimeout(()=>void core.statement(p.filter).then(value=>{if(active)setData(value)}).catch(error=>{if(active)setError(errorText(error))}),p.filter.search?130:0)
    return ()=>{active=false;clearTimeout(timer)}
  },[p.filter,p.revision])
  const groups=Map.groupBy(data?.rows??[],referenceDate)
  return <div className={s.page}>
    <PageTitle back={back}>Extrato</PageTitle>
    <Field label="Buscar no extrato" type="search" icon={<Search size={18}/>} value={p.filter.search||''} onChange={e=>p.setFilter({...p.filter,search:e.target.value})}/>
    <div className={s.inline}><Button variant="secondary" onClick={()=>setFilters(true)}><SlidersHorizontal size={18}/>Filtros</Button>
      {Object.values(p.filter).some(Boolean)&&<Button variant="text" onClick={()=>p.setFilter({})}>Limpar filtros</Button>}
    </div>
    {(p.filter.from||p.filter.to)&&<p className={s.meta}>{dateLabel(p.filter.from||'')} {p.filter.from&&p.filter.to?'a':''} {dateLabel(p.filter.to||'')}</p>}
    {error&&<p role="alert" className={s.error}>{error} <Button variant="text" onClick={p.refresh}>Tentar novamente</Button></p>}
    {data&&<div className={s.two}><Metric label="Receitas recebidas" value={data.income}/><Metric label="Despesas pagas" value={data.expense}/>
      {(data.pendingIncome!=='0'||data.pendingExpense!=='0')&&<><Metric label="A receber" value={data.pendingIncome}/><Metric label="A pagar" value={data.pendingExpense}/></>}
    </div>}
    {data&&groups.size===0&&<Empty action={<Button variant="text" onClick={()=>Object.values(p.filter).some(Boolean)?p.setFilter({}):p.setEdit({})}>{Object.values(p.filter).some(Boolean)?'Limpar filtros':'Novo lançamento'}</Button>}>Nenhum lançamento encontrado.</Empty>}
    {Array.from(groups.entries()).map(([day,rows])=><section className={s.section} key={day}><h2>{dateLabel(day)}</h2><div className={s.rows}>{rows.map(row=><Row key={row.id} row={row}/>)}</div></section>)}
    {filters&&<FilterPanel close={()=>setFilters(false)}/>}
  </div>
}
export function Metric({label,value}:{label:string,value:string}){
  const p=usePrumo()
  return <dl className={s.metric}><dt>{label}</dt><dd>{brl(value,p.hidden)}</dd></dl>
}
export function BudgetPage(){
  const p=usePrumo()
  const q=p.summary!
  const [editing,setEditing]=useState<string|null>(null)
  const [amount,setAmount]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const open=(id:string,value:string)=>{setAmount(value==='0'?'':decimal(value));setError('');setEditing(id)}
  const perform=async(action:()=>Promise<unknown>,message:string)=>{
    setBusy(true);setError('')
    try{await action();p.refresh();setEditing(null);p.toast({text:message})}
    catch(error){setError(errorText(error))}
    finally{setBusy(false)}
  }
  const usages=new Map<string,Usage>(q.usage.map(u=>[u.category,u]))
  return <div className={s.page}>
    <PageTitle>Orçamento</PageTitle>
    <MonthControl month={p.month} setMonth={p.setMonth}/>
    <div className={s.inline}><Button onClick={()=>open('',q.limit)}>{q.limit==='0'?'Definir teto mensal':'Editar teto mensal'}</Button>
      <Button variant="text" busy={busy&&editing===null} onClick={()=>void perform(()=>core.copyBudget(p.month),'Limites anteriores copiados quando disponíveis.')}>Copiar do mês anterior</Button>
    </div>
    {editing===null&&error&&<p className={s.error} role="alert">{error}</p>}
    <div className={s.two}><Metric label="Despesas pagas" value={q.expense}/><Metric label="Compromissos do mês" value={q.pendingExpense}/>
      {q.limit!=='0'&&<><Metric label="Teto mensal" value={q.limit}/><Metric label={BigInt(q.remaining)<0n?'Excesso':'Restante'} value={(BigInt(q.remaining)<0n?-BigInt(q.remaining):BigInt(q.remaining)).toString()}/>
      <Metric label="Disponível após compromissos" value={q.available}/>
      {p.month===p.today.slice(0,7)&&<Metric label="Ritmo diário sugerido" value={q.daily}/>}</>}
    </div>
    {q.overdue!=='0'&&<Metric label="Atrasados de meses anteriores" value={q.overdue}/>}
    {q.limit!=='0'&&BigInt(q.allocated)>BigInt(q.limit)&&<p className={s.muted}>Os limites por categoria superam o teto geral em {brl((BigInt(q.allocated)-BigInt(q.limit)).toString(),p.hidden)}. O disponível usa o teto geral.</p>}
    <section className={s.section}><h2>Limites por categoria</h2><div className={s.rows}>
      {q.categories.filter(c=>c.kind==='expense'&&(!c.archived||usages.has(c.id))).map(c=>{
        const u=usages.get(c.id)
        return <button type="button" key={c.id} className={s.row} onClick={()=>open(c.id,u?.limit||'0')}>
          <CategoryIcon color={c.color} icon={c.icon}/><span>{c.name}<small className={s.meta}>Em aberto · {brl(u?.pending||'0',p.hidden)}</small></span>
          <span>{brl(u?.paid||'0',p.hidden)}<small className={s.meta}>{u?.limit&&u.limit!=='0'?brl(u.limit,p.hidden):'Sem limite'}</small></span>
        </button>
      })}
    </div></section>
    {editing!==null&&<Sheet title={editing?p.cat(editing)?.name??'Limite por categoria':'Teto mensal'} close={()=>{if(!busy)setEditing(null)}}>
      <form className={s.form} onSubmit={e=>{
        e.preventDefault()
        const cents=amount===''?'0':parseMoney(amount)
        if(cents===null){setError('Informe um valor válido.');return}
        void perform(()=>core.budget(p.month,editing,cents),'Orçamento atualizado.')
      }}>
        <Field id="limit" label="Limite em reais" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} help="Deixe vazio para remover o limite." error={error}/>
        <Button type="submit" busy={busy}>Salvar limite</Button>
      </form>
    </Sheet>}
  </div>
}
