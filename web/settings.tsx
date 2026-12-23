import {useEffect,useState} from 'react'
import {useLocation,useNavigate} from 'react-router-dom'
import {AISettings} from './assistant'
import {core,errorText} from './core'
import {device,isAndroid,lockEnabled,setLock,writeFile} from './device'
import {brl,decimal,parseMoney} from './money'
import {accountType,foldSearch} from './model'
import {categoryPalette} from './category-color'
import {CategoryColorPicker,CategoryIconPicker} from './category-style'
import type {Account,Category} from './model'
import {usePrumo} from './state'
import {UpdateSettings} from './updates'
import {Button,CategoryIcon,Field,PageTitle,Picker,Segments,Sheet,Toggle} from './ui'
import s from './app.module.css'

export function CategoryForm({kind,category,close,saved}:{kind:Category['kind'],category?:Category,close:()=>void,saved?:(value:Category)=>void}){
  const p=usePrumo()
  const [id]=useState(()=>category?.id??crypto.randomUUID())
  const [name,setName]=useState(category?.name??'')
  const [color,setColor]=useState(category?.color??categoryPalette[0][0])
  const [icon,setIcon]=useState(category?.icon??(kind==='expense'?'despesa':'receita'))
  const [position,setPosition]=useState(()=>{
    const lastPosition=p.summary!.categories.reduce((last,item)=>item.kind===kind?Math.max(last,item.position):last,0)
    return String(category?.position??Math.min(lastPosition+1,9999))
  })
  const [archived,setArchived]=useState(category?.archived??false)
  const [reclass,setReclass]=useState(false)
  const [target,setTarget]=useState('')
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  const run=async(action:()=>Promise<void>)=>{
    if(busy)return
    setBusy(true);setFailure('')
    try{await action()}catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  return <Sheet title={category?'Editar categoria':'Criar categoria'} close={close}><form className={s.form} onSubmit={e=>{
    e.preventDefault()
    void run(async()=>{
      if(!/^\d{1,4}$/.test(position))throw new Error('Informe uma ordem de 0 a 9999.')
      const value={id,kind,name,color,icon,position:Number(position),archived}
      await core.category(value);p.refresh();p.toast({text:'Categoria salva.'});if(saved)saved(value);else close()
    })
  }}>
    <Field label="Nome" maxLength={60} required value={name} onChange={e=>setName(e.target.value)}/>
    <CategoryColorPicker value={color} icon={icon} onChange={setColor}/>
    <CategoryIconPicker value={icon} color={color} onChange={setIcon}/>
    <Field label="Ordem" inputMode="numeric" value={position} onChange={e=>setPosition(e.target.value)}/>
    {category&&<Toggle label="Arquivar categoria" value={archived} onChange={setArchived}/>}
    {failure&&<p className={s.error} role="alert">{failure}</p>}
    <Button type="submit" busy={busy}>Salvar categoria</Button>
    {category&&<Button variant="text" onClick={()=>setReclass(true)}>Reclassificar lançamentos</Button>}
  </form>
  {reclass&&category&&<Sheet title="Reclassificar lançamentos" description="Os lançamentos existentes passarão para a categoria escolhida." close={()=>setReclass(false)}><div className={s.form}>
    <Picker label="Categoria de destino" value={target} onChange={setTarget} options={p.summary!.categories.filter(c=>c.kind===kind&&c.id!==id&&!c.archived).map(c=>({value:c.id,label:c.name,icon:<CategoryIcon color={c.color} icon={c.icon}/>}))}/>
    {failure&&<p className={s.error} role="alert">{failure}</p>}
    <Button variant="danger" disabled={!target} busy={busy} onClick={()=>void run(async()=>{
      await core.reclassify(id,target);setReclass(false);p.refresh();p.toast({text:'Lançamentos reclassificados.'})
    })}>Confirmar reclassificação</Button>
  </div></Sheet>}
  </Sheet>
}
function AccountForm({account,close}:{account?:Account,close:()=>void}){
  const p=usePrumo()
  const [id]=useState(()=>account?.id??crypto.randomUUID())
  const [name,setName]=useState(account?.name??'')
  const [kind,setKind]=useState<Account['kind']>(account?.kind??'checking')
  const [initial,setInitial]=useState(account?decimal(account.initial):'')
  const [archived,setArchived]=useState(account?.archived??false)
  const [busy,setBusy]=useState(false)
  const [failure,setFailure]=useState('')
  return <Sheet title={account?'Editar conta':'Adicionar conta'} close={close}><form className={s.form} onSubmit={e=>{
    e.preventDefault()
    const cents=initial?parseMoney(initial,true):'0'
    if(cents===null){setFailure('Informe um saldo inicial válido.');return}
    setBusy(true);setFailure('')
    void core.account({id,name,kind,initial:cents,balance:'0',archived}).then(()=>{p.refresh();p.toast({text:'Conta salva.'});close()}).catch(error=>setFailure(errorText(error))).finally(()=>setBusy(false))
  }}>
    <Field label="Nome" maxLength={60} value={name} onChange={e=>setName(e.target.value)} required/>
    <Picker label="Tipo de conta" value={kind} onChange={value=>setKind(value as Account['kind'])} options={Object.entries(accountType).map(([value,label])=>({value,label}))}/>
    <Field label="Saldo inicial" inputMode="text" value={initial} onChange={e=>setInitial(e.target.value)} help="Aceita saldo negativo."/>
    {account&&<Toggle label="Arquivar conta" value={archived} onChange={setArchived}/>}
    {failure&&<p role="alert" className={s.error}>{failure}</p>}
    <Button type="submit" busy={busy}>Salvar conta</Button>
  </form></Sheet>
}

type SheetName='accounts'|'categories'|'ai'|'files'|null
const commonZones=['America/Sao_Paulo','America/Manaus','America/Belem','America/Fortaleza','America/Recife','America/Cuiaba','America/Porto_Velho','America/Rio_Branco','America/Noronha','UTC']
export function Settings(){
  const p=usePrumo()
  const nav=useNavigate()
  const location=useLocation()
  const [panel,setPanel]=useState<SheetName>(location.hash==='#contas'?'accounts':null)
  const [account,setAccount]=useState<Account|true|null>(null)
  const [category,setCategory]=useState<Category|true|null>(null)
  const [kind,setKind]=useState<Category['kind']>('expense')
  const [categorySearch,setCategorySearch]=useState('')
  const [locked,setLocked]=useState(lockEnabled)
  const [failure,setFailure]=useState('')
  const [busy,setBusy]=useState(false)
  const [exporting,setExporting]=useState<'backup'|'csv'|null>(null)
  const [restore,setRestore]=useState<{raw:string;preview:Awaited<ReturnType<typeof core.preview>>}|null>(null)
  useEffect(()=>{if(location.hash==='#contas')setPanel('accounts')},[location.hash])
  const q=p.summary!
  const catalogCategories=q.categories.filter(c=>c.kind===kind&&foldSearch(c.name).includes(foldSearch(categorySearch)))
  const perform=async(action:()=>Promise<void>)=>{
    if(busy)return
    setBusy(true);setFailure('')
    try{await action()}catch(error){setFailure(errorText(error))}
    finally{setBusy(false)}
  }
  const preview=async(text:string)=>setRestore({raw:text,preview:await core.preview(text)})
  return <div className={s.page}>
    <PageTitle back={()=>nav('/')}>Configurações</PageTitle>
    <Button variant="secondary" onClick={()=>nav('/conta')}>Conta Prumo</Button>
    <section className={s.section}><h2>Aparência e privacidade</h2>
      <Picker label="Tema" value={p.theme} onChange={value=>p.setTheme(value as typeof p.theme)} options={[{value:'auto',label:'Automático'},{value:'light',label:'Claro'},{value:'dark',label:'Escuro'}]}/>
      <Toggle label="Ocultar valores" value={p.hidden} onChange={p.setHidden}/>
      {isAndroid&&<Toggle label="Proteger com bloqueio do aparelho" value={locked} onChange={value=>void perform(async()=>{await setLock(value);setLocked(value)})}/>}
      <Picker label="Fuso horário" value={p.timeZone} onChange={p.setTimeZone} options={Array.from(new Set([p.timeZone,...commonZones])).map(value=>({value,label:value.replaceAll('_',' ')}))}/>
      {failure&&!panel&&<p role="alert" className={s.error}>{failure}</p>}
    </section>
    <section className={s.section}><h2>Organização</h2>
      <Button variant="secondary" onClick={()=>setPanel('accounts')}>Contas e saldo inicial</Button>
      <Button variant="secondary" onClick={()=>{setCategorySearch('');setPanel('categories')}}>Categorias</Button>
    </section>
    <section className={s.section}><h2>Assistente e dados locais</h2>
      <Button variant="secondary" onClick={()=>setPanel('ai')}>Preferências de IA</Button>
      <Button variant="secondary" onClick={()=>{setFailure('');setPanel('files')}}>Exportar e restaurar</Button>
      <p className={s.muted}>O histórico fica no dispositivo. Faça um backup antes de desinstalar o Prumo.</p>
    </section>
    <UpdateSettings/>
    {panel==='accounts'&&<Sheet title="Contas" close={()=>setPanel(null)}><div className={s.form}>
      <div className={s.rows}>{q.accounts.map(a=><button type="button" key={a.id} className={s.row} onClick={()=>setAccount(a)}>
        <CategoryIcon color="#D5EBE8" icon="carteira"/><span>{a.name}<small className={s.meta}>{accountType[a.kind]}{a.archived?' · arquivada':''}</small></span><span>{brl(a.balance,p.hidden)}</span>
      </button>)}</div>
      <Button onClick={()=>setAccount(true)}>Adicionar conta</Button>
    </div>{account&&<AccountForm account={account===true?undefined:account} close={()=>setAccount(null)}/>}</Sheet>}
    {panel==='categories'&&<Sheet title="Categorias" close={()=>setPanel(null)}><div className={s.form}>
      <Segments label="Tipo de categoria" value={kind} onChange={value=>{setKind(value);setCategorySearch('')}} options={[{value:'expense',label:'Despesas'},{value:'income',label:'Receitas'}]}/>
      <Field label="Buscar categoria" type="search" value={categorySearch} onChange={e=>setCategorySearch(e.target.value)}/>
      {catalogCategories.length===0&&<p className={s.muted}>Nenhuma categoria encontrada.</p>}
      <div className={s.rows}>{catalogCategories.map(c=><button type="button" key={c.id} className={s.row} onClick={()=>setCategory(c)}>
        <CategoryIcon color={c.color} icon={c.icon}/><span>{c.name}</span>{c.archived?<small className={s.meta}>Arquivada</small>:<span/>}
      </button>)}</div>
      <Button onClick={()=>setCategory(true)}>Criar categoria</Button>
    </div>{category&&<CategoryForm category={category===true?undefined:category} kind={kind} close={()=>setCategory(null)}/>}</Sheet>}
    {panel==='ai'&&<Sheet title="Preferências de IA" close={()=>setPanel(null)}><AISettings/></Sheet>}
    {panel==='files'&&<Sheet title="Exportar e restaurar" close={()=>setPanel(null)}><div className={s.form}>
      <p className={s.muted}>Os arquivos exportados contêm dados financeiros legíveis. Guarde-os em um local de confiança.</p>
      {failure&&<p role="alert" className={s.error}>{failure}</p>}
      <Button variant="secondary" onClick={()=>setExporting('csv')}>Exportar extrato CSV</Button>
      <Button variant="secondary" onClick={()=>setExporting('backup')}>Exportar backup JSON</Button>
      {isAndroid?<Button variant="secondary" busy={busy&&!exporting&&!restore} onClick={()=>void perform(async()=>{
        const file=await device.importFile()
        if(file.text!==undefined)await preview(file.text)
      })}>Escolher arquivo para restaurar</Button>:import.meta.env.DEV&&<Field label="Escolher backup" type="file" accept=".json" onChange={e=>{
        const file=e.target.files?.item(0);if(file)void perform(async()=>{await preview(await file.text())})
      }}/>}
    </div>
    {exporting&&<Sheet title="Salvar arquivo legível?" description="O conteúdo pode ser lido por quem tiver acesso ao arquivo." close={()=>setExporting(null)}>
      <div className={s.form}>{failure&&<p role="alert" className={s.error}>{failure}</p>}<Button busy={busy} onClick={()=>void perform(async()=>{
        const csv=exporting==='csv'
        const data=await (csv?core.csv():core.backup())
        const saved=await writeFile('prumo-'+p.today+(csv?'.csv':'.json'),csv?'text/csv':'application/json',data)
        setExporting(null)
        if(saved)p.toast({text:'Arquivo salvo.'})
      })}>Escolher destino</Button></div>
    </Sheet>}
    {restore&&<Sheet title="Prévia do backup" close={()=>setRestore(null)}><div className={s.form}>
      <p>{restore.preview.entries} lançamentos, {restore.preview.accounts} contas, {restore.preview.categories} categorias e {restore.preview.budgets} limites.</p>
      <p>Confirmar a restauração substitui os dados locais pelo conteúdo do arquivo.</p>
      {failure&&<p role="alert" className={s.error}>{failure}</p>}
      <Button variant="danger" busy={busy} onClick={()=>void perform(async()=>{
        await core.restore(restore.raw);setRestore(null);p.refresh();p.toast({text:'Backup restaurado.'})
      })}>Restaurar e substituir dados</Button>
    </div></Sheet>}
    </Sheet>}
  </div>
}
