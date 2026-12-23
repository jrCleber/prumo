import {useEffect,useState} from 'react'
import {BarChart,Bar,CartesianGrid,Cell,Line,LineChart,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {Sparkles} from 'lucide-react'
import {usePrumo} from './state'
import {core,errorText} from './core'
import {brl,ratio} from './money'
import {bounds,dateLabel,monthLabel} from './model'
import type {Analysis,Filter} from './model'
import {Button,CategoryIcon,Empty,MonthControl,PageTitle,Segments} from './ui'
import {Assistant} from './assistant'
import s from './app.module.css'

const expense='var(--danger)',income='var(--accent)'
const chartData=(value:string)=>Number(value)
const shortMoney=(value:number)=>new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}).format(value/100)
const tooltip=(value:unknown)=>brl(String(value??'0'))
const grid='var(--line)'
const axis={fontSize:12,fill:'var(--muted)'}
const tooltipStyle={background:'var(--surface)',borderColor:'var(--line)',color:'var(--ink)',borderRadius:12}
const signupColors=['#087f65','#5985cf','#9167b9','#b16c43','#438d9f','#bc6182','#587951']
type ChartRow={label:string,value:number,id:string}
function Table({caption,headers,rows}:{caption:string,headers:string[],rows:React.ReactNode[][]}){
  return <details className={s.details}><summary>{caption}</summary><div className={s.tableWrap}>
    <table className={s.table}><caption>{caption}</caption><thead><tr>{headers.map(header=><th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table>
  </div></details>
}
export default function AnalysisPage({drill}:{drill:(filter:Filter)=>void}){
  const p=usePrumo()
  const [period,setPeriod]=useState<'3'|'6'|'12'>('3')
  const [kind,setKind]=useState<'expense'|'income'>('expense')
  const [data,setData]=useState<Analysis|null>(null)
  const [failure,setFailure]=useState('')
  const [other,setOther]=useState(false)
  const [assistant,setAssistant]=useState(false)
  useEffect(()=>{
    let active=true
    setFailure('')
    core.analysis(p.today,p.month,Number(period)).then(value=>{if(active)setData(value)}).catch(error=>{if(active)setFailure(errorText(error))})
    return ()=>{active=false}
  },[p.today,p.month,period,p.revision])
  const q=p.summary!
  const total=q[kind]
  const usage=q.usage.filter(value=>BigInt(kind==='income'?value.income:value.paid)>0n).sort((a,b)=>BigInt(kind==='income'?b.income:b.paid)>BigInt(kind==='income'?a.income:a.paid)?1:BigInt(kind==='income'?b.income:b.paid)<BigInt(kind==='income'?a.income:a.paid)?-1:0)
  const slices:ChartRow[]=usage.slice(0,6).map(u=>({label:p.cat(u.category)?.name??u.category,value:chartData(kind==='income'?u.income:u.paid),id:u.category}))
  if(usage.length>6){
    const remainder=BigInt(total)-usage.slice(0,6).reduce((sum,u)=>sum+BigInt(kind==='income'?u.income:u.paid),0n)
    slices.push({label:'Outras',value:Number(remainder),id:''})
  }
  const drillCategory=(category:string)=>drill({...bounds(p.month),category,kind,status:'settled'})
  const shortMonth=(month:string)=>monthLabel(month).slice(0,3)
  const limitRows=q.usage.filter(u=>u.limit!=='0'||u.paid!=='0').map(u=>({label:p.cat(u.category)?.name??u.category,id:u.category,paid:Number(u.paid),limit:Number(u.limit)}))
  return <div className={s.page}>
    <PageTitle>Análises</PageTitle>
    <MonthControl month={p.month} setMonth={p.setMonth}/>
    <Button variant="secondary" onClick={()=>setAssistant(true)}><Sparkles size={18}/>Perguntar ao Prumo</Button>
    {failure&&<p className={s.error} role="alert">{failure} <Button variant="text" onClick={p.refresh}>Tentar novamente</Button></p>}
    {p.hidden?<Empty action={<Button variant="text" onClick={()=>p.setHidden(false)}>Mostrar valores</Button>}>Os gráficos estão ocultos no modo de privacidade.</Empty>:<>
      <section className={s.section}><h2>Receitas e despesas</h2>
        <Segments label="Janela de análise" value={period} onChange={setPeriod} options={[{value:'3',label:'3 meses'},{value:'6',label:'6 meses'},{value:'12',label:'12 meses'}]}/>
        {data&&data.months.some(m=>m.income!=='0'||m.expense!=='0')?<div className={s.chart}>
          <ResponsiveContainer width="100%" height={205}><BarChart accessibilityLayer data={data.months.map(m=>({...m,income:Number(m.income),expense:Number(m.expense)}))} margin={{left:-14,right:9}}>
            <CartesianGrid vertical={false} stroke={grid}/><XAxis dataKey="month" tickFormatter={shortMonth} tick={axis}/><YAxis tick={axis} tickFormatter={shortMoney}/>
            <Tooltip contentStyle={tooltipStyle} labelFormatter={value=>monthLabel(String(value))} formatter={tooltip}/>
            <Bar dataKey="income" name="Receitas" fill={income} radius={[5,5,0,0]} onClick={row=>drill({...bounds(String(row.payload.month)),kind:'income',status:'settled'})}/>
            <Bar dataKey="expense" name="Despesas" fill={expense} radius={[5,5,0,0]} onClick={row=>drill({...bounds(String(row.payload.month)),kind:'expense',status:'settled'})}/>
          </BarChart></ResponsiveContainer><div className={s.chartLegend}><span className={s.income}>● Receitas</span><span className={s.expense}>● Despesas</span></div>
        </div>:<Empty action={<Button variant="text" onClick={()=>p.setEdit({})}>Registrar lançamento</Button>}>Sem receitas ou despesas realizadas na janela.</Empty>}
        {data&&<Table caption="Totais por mês" headers={['Mês','Receitas','Despesas']} rows={data.months.map(m=>[monthLabel(m.month),<Button variant="text" onClick={()=>drill({...bounds(m.month),kind:'income',status:'settled'})}>{brl(m.income)}</Button>,<Button variant="text" onClick={()=>drill({...bounds(m.month),kind:'expense',status:'settled'})}>{brl(m.expense)}</Button>])}/>}
      </section>
      <section className={s.section}><h2>Por categoria</h2>
        <Segments label="Tipo para a distribuição" value={kind} onChange={value=>{setKind(value);setOther(false)}} options={[{value:'expense',label:'Despesas'},{value:'income',label:'Receitas'}]}/>
        {slices.length===0?<Empty>Não há valores realizados neste mês.</Empty>:<>
          <div className={s.chart}>
            <ResponsiveContainer width="100%" height={225}><PieChart accessibilityLayer><Pie data={slices} dataKey="value" nameKey="label" innerRadius="61%" outerRadius="91%" stroke="var(--surface)" strokeWidth={2}
              onClick={row=>row.id?drillCategory(row.id):setOther(true)}>{slices.map((slice,index)=><Cell key={slice.id} fill={signupColors[index]}/>)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={tooltip}/></PieChart></ResponsiveContainer>
            <div className={s.donutLabel}>{brl(total)}</div>
          </div>
          <div className={s.rows}>{(other?usage:usage.slice(0,6)).map(u=>{
            const category=p.cat(u.category)
            const value=kind==='income'?u.income:u.paid
            return <button type="button" className={s.row} key={u.category} onClick={()=>drillCategory(u.category)}><CategoryIcon color={category?.color??'#d7e2de'} icon={category?.icon??'orcamento'}/><span>{category?.name??u.category}</span><span>{brl(value)}<small className={s.meta}>{ratio(value,total).toLocaleString('pt-BR')}%</small></span></button>
          })}</div>
          {usage.length>6&&<Button variant="text" onClick={()=>setOther(!other)}>{other?'Recolher outras categorias':'Ver outras categorias'}</Button>}
          <Table caption="Distribuição em tabela" headers={['Categoria','Valor','Participação']} rows={usage.map(u=>{const value=kind==='income'?u.income:u.paid;return [p.cat(u.category)?.name??u.category,brl(value),ratio(value,total).toLocaleString('pt-BR')+'%']})}/>
        </>}
      </section>
      {data&&<section className={s.section}><h2>Saldo ao longo do mês</h2>
        <div className={s.chart}><ResponsiveContainer width="100%" height={200}><LineChart accessibilityLayer data={data.days.map(day=>({...day,actual:day.actual===null?null:Number(day.actual),projected:day.projected===null?null:Number(day.projected)}))} margin={{left:-13,right:10}}>
          <CartesianGrid vertical={false} stroke={grid}/><XAxis dataKey="day" tickFormatter={value=>String(value).slice(8)} tick={axis}/><YAxis tick={axis} tickFormatter={shortMoney}/><Tooltip contentStyle={tooltipStyle} labelFormatter={value=>dateLabel(String(value))} formatter={tooltip}/>
          <Line dataKey="actual" name="Realizado" stroke={income} strokeWidth={2} dot={false} activeDot={point=><circle cx={point.cx} cy={point.cy} r={6} fill={income} onClick={()=>drill({from:point.payload.day,to:point.payload.day,status:'settled'})}/>}/>
          <Line dataKey="projected" name="Projetado" stroke="var(--blue)" strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={point=><circle cx={point.cx} cy={point.cy} r={6} fill="var(--blue)" onClick={()=>drill({from:point.payload.day,to:point.payload.day})}/>}/>
        </LineChart></ResponsiveContainer><div className={s.chartLegend}><span>━ Realizado</span><span>┄ Projetado</span></div></div>
        <Table caption="Saldos diários" headers={['Dia','Realizado','Projetado']} rows={data.days.map(day=>[<Button variant="text" onClick={()=>drill({from:day.day,to:day.day})}>{dateLabel(day.day)}</Button>,day.actual===null?'—':brl(day.actual),day.projected===null?'—':brl(day.projected)])}/>
      </section>}
      <section className={s.section}><h2>Gasto e limite por categoria</h2>
        {limitRows.length===0?<Empty>Defina limites ou registre uma despesa para comparar.</Empty>:<>
          <div className={s.chart}><ResponsiveContainer width="100%" height={Math.max(215,limitRows.length*44)}><BarChart layout="vertical" accessibilityLayer data={limitRows} margin={{right:11}}>
            <XAxis type="number" tick={axis} tickFormatter={shortMoney}/><YAxis type="category" dataKey="label" width={90} tick={axis}/><Tooltip contentStyle={tooltipStyle} formatter={tooltip}/>
            <Bar dataKey="paid" name="Gasto" fill={expense} onClick={row=>drill({...bounds(p.month),category:row.payload.id,kind:'expense',status:'settled'})}/>
            <Bar dataKey="limit" name="Limite" fill={income}/>
          </BarChart></ResponsiveContainer></div>
          <Table caption="Limites em tabela" headers={['Categoria','Gasto','Limite']} rows={limitRows.map(u=>[u.label,brl(String(u.paid)),u.limit?brl(String(u.limit)):'Sem limite'])}/>
        </>}
      </section>
      {data&&<section className={s.section}><h2>Comparação com o mês anterior</h2>
        {!data.hasBase?<p className={s.muted}>Sem base de comparação.</p>:<>
          <p className={s.meta}>{dateLabel(data.currentFrom)} a {dateLabel(data.currentTo)} · {dateLabel(data.previousFrom)} a {dateLabel(data.previousTo)}</p>
          <Table caption="Diferenças por categoria" headers={['Categoria','Atual','Anterior','Variação']} rows={data.differences.map(d=>[p.cat(d.category)?.name??d.category,brl(d.current),brl(d.previous),brl(d.change)])}/>
        </>}
      </section>}
    </>}
    {assistant&&<Assistant close={()=>setAssistant(false)} onQuery={filter=>{setAssistant(false);drill(filter)}} onDraft={proposal=>{setAssistant(false);p.setEdit({proposal})}}/>}
  </div>
}
