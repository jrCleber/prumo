import * as Dialog from '@radix-ui/react-dialog'
import {ArrowLeft,Check,ChevronLeft,ChevronRight,BookOpen,Search,X} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import type {ButtonHTMLAttributes,InputHTMLAttributes,ReactNode,Ref} from 'react'
import {bounds,dateLabel,foldSearch,monthLabel,moveDay,moveMonth} from './model'
import {categoryIconComponents} from './category-icons'
import {categoryIconInk} from './category-color'
import s from './ui.module.css'

const icons=import.meta.glob('../icones/*.svg',{eager:true,query:'?raw',import:'default'}) as Record<string,string>
export function Icon({name,size=22}:{name:string,size?:number}){
  const url=icons['../icones/'+name+'.svg']
  if(url)return <span aria-hidden="true" className={s.svg} style={{width:size,height:size}} dangerouslySetInnerHTML={{__html:url}}/>
  const Other=categoryIconComponents.get(name) ?? BookOpen
  return <Other aria-hidden size={size} strokeWidth={1.75}/>
}
export function CategoryIcon({color,icon}:{color:string,icon:string}){
  return <span className={s.categoryIcon} style={{backgroundColor:color,color:categoryIconInk(color)}}><Icon name={icon}/></span>
}
export function Button({className='',variant='primary',busy,children,disabled,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'primary'|'secondary'|'text'|'danger'|'icon',busy?:boolean}){
  return <button type="button" className={[s.button,s[variant],className].join(' ')} disabled={disabled||busy} aria-busy={busy || undefined} {...props}>
    {busy&&<span className={s.spinner} aria-hidden/>}<span style={busy?{visibility:'hidden'}:undefined}>{children}</span>
  </button>
}
export function Field({label,help,error,icon,id,ref,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string,help?:string,error?:string,icon?:ReactNode,ref?:Ref<HTMLInputElement>}){
  return <label className={s.field} htmlFor={id}><span>{label}</span><span className={s.inputWrap}>
    {icon}<input {...props} ref={ref} id={id} aria-invalid={!!error} aria-describedby={id&&(help||error)?id+'-help':undefined}/></span>
    {(help||error)&&<small className={error?s.error:undefined} id={id?id+'-help':undefined}>{error||help}</small>}
  </label>
}
export function Sheet({title,children,close,full=false,description,footer}: {title:string,children:ReactNode,close:()=>void,full?:boolean,description?:string,footer?:ReactNode}){
  const dialog=useRef<HTMLDivElement>(null)
  const [focusOrigin]=useState(()=>document.activeElement instanceof HTMLElement?document.activeElement:null)
  useEffect(()=>{
    const handler=(event:Event)=>{
      if(event.defaultPrevented||Array.from(document.querySelectorAll('[data-prumo-dialog]')).at(-1)!==dialog.current)return
      event.preventDefault()
      close()
    }
    document.addEventListener('prumo-sheet-back',handler)
    return ()=>document.removeEventListener('prumo-sheet-back',handler)
  },[close])
  return <Dialog.Root open onOpenChange={open=>{if(!open) close()}}>
    <Dialog.Portal>
      <Dialog.Overlay className={s.overlay}/>
      <Dialog.Content ref={dialog} data-prumo-dialog="" className={full?s.full:s.sheet} {...(description?{}:{'aria-describedby':undefined})}
        onCloseAutoFocus={event=>{
          const trigger=focusOrigin?.isConnected?focusOrigin:Array.from(document.querySelectorAll<HTMLElement>('[data-return-focus="true"]')).at(-1)
          if(trigger){event.preventDefault();trigger.focus()}
        }}>
        {!full&&<div className={s.handle} aria-hidden/>}
        <div className={s.sheetHeader}><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close asChild><Button variant="icon" aria-label="Fechar"><X size={24}/></Button></Dialog.Close>
        </div>
        {description&&<Dialog.Description className={s.sheetDescription}>{description}</Dialog.Description>}
        <div className={s.sheetBody}>{children}</div>
        {footer&&<div className={s.sheetFooter}>{footer}</div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
export interface Option {value:string,label:string,sub?:string,icon?:ReactNode}
export function Picker({label,value,options,onChange,action,placeholder='Escolher', title}: {
  label:string,value:string,options:Option[],onChange:(value:string)=>void,action?:{label:string,run:()=>void},placeholder?:string,title?:string
}){
  const [open,setOpen]=useState(false)
  const [search,setSearch]=useState('')
  const selected=options.find(option=>option.value===value)
  const matches=options.filter(option=>foldSearch(option.label).includes(foldSearch(search)))
  return <div className={s.field}><span>{label}</span><button type="button" className={s.pick} data-return-focus={open} onClick={()=>{setSearch('');setOpen(true)}}>
    {selected?.icon}{selected?.label||placeholder}<ChevronRight size={18}/>
  </button>{open&&<Sheet title={title??label} close={()=>setOpen(false)}>
    {options.length>6&&<Field label="Buscar" icon={<Search size={18}/>} value={search} onChange={e=>setSearch(e.target.value)}/>}
    <div className={s.optionList} role="group" aria-label={label}>
      {matches.map(option=><button type="button" key={option.value}
        className={s.option} aria-pressed={option.value===value} onClick={()=>{onChange(option.value);setOpen(false)}}>
        {option.icon}<span>{option.label}{option.sub&&<small>{option.sub}</small>}</span>
        {option.value===value&&<Check size={20} aria-hidden/>}
      </button>)}
      {matches.length===0&&<p className={s.noOptions}>Nenhuma opção encontrada.</p>}
      {action&&<Button variant="text" onClick={()=>{setOpen(false);action.run()}}>{action.label}</Button>}
    </div>
  </Sheet>}</div>
}
export function Segments<T extends string>({value,options,onChange,label}:{
  value:T,options:{value:T,label:string}[],onChange:(value:T)=>void,label:string
}){
  return <div className={s.segments} role="group" aria-label={label}>
    {options.map(option=><button type="button" key={option.value} aria-pressed={value===option.value} onClick={()=>onChange(option.value)}>{option.label}</button>)}
  </div>
}
export function Toggle({label,value,onChange}:{label:string,value:boolean,onChange:(value:boolean)=>void}){
  return <label className={s.toggle}><span>{label}</span><input type="checkbox" role="switch" checked={value} onChange={e=>onChange(e.target.checked)}/><span aria-hidden/></label>
}
export function MonthControl({month,setMonth}:{month:string,setMonth:(month:string)=>void}){
  const [open,setOpen]=useState(false)
  const [year,setYear]=useState(month.slice(0,4))
  return <div className={s.month}><Button variant="icon" aria-label="Mês anterior" onClick={()=>setMonth(moveMonth(month,-1))}><ChevronLeft size={20}/></Button>
    <Button variant="text" onClick={()=>{setYear(month.slice(0,4));setOpen(true)}}>{monthLabel(month)} de {month.slice(0,4)}</Button>
    <Button variant="icon" aria-label="Mês seguinte" onClick={()=>setMonth(moveMonth(month,1))}><ChevronRight size={20}/></Button>
    {open&&<Sheet title="Escolher mês" close={()=>setOpen(false)}>
      <div className={s.month}><Button variant="icon" aria-label="Ano anterior" onClick={()=>setYear(String(Number(year)-1))}><ChevronLeft/></Button>
      <strong>{year}</strong><Button variant="icon" aria-label="Ano seguinte" onClick={()=>setYear(String(Number(year)+1))}><ChevronRight/></Button></div>
      <div className={s.gridMonths}>{Array.from({length:12},(_,i)=>{
        const option=year+'-'+String(i+1).padStart(2,'0')
        return <Button key={option} variant={option===month?'primary':'secondary'} onClick={()=>{setMonth(option);setOpen(false)}}>{monthLabel(option)}</Button>
      })}</div>
    </Sheet>}
  </div>
}
export function DateField({label,today,value,onChange}:{label:string,today:string,value:string,onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false)
  const [month,setMonth]=useState((value||today).slice(0,7))
  const {from,to}=bounds(month)
  const start=new Date(from+'T12:00:00Z').getUTCDay()
  const choose=(day:string)=>{onChange(day);setOpen(false)}
  return <div className={s.field}><span>{label}</span><button type="button" className={s.pick} data-return-focus={open}
    onClick={()=>{setMonth((value||today).slice(0,7));setOpen(true)}}>{dateLabel(value)||'Escolher data'}<ChevronRight size={18}/></button>
    {open&&<Sheet title={label} close={()=>setOpen(false)}>
      <MonthControl month={month} setMonth={setMonth}/>
      <div className={s.calendar}>
        {['D','S','T','Q','Q','S','S'].map((day,i)=><small aria-hidden key={i}>{day}</small>)}
        {Array.from({length:start},(_,i)=><span key={'pad'+i}/>)}
        {Array.from({length:Number(to.slice(8))},(_,i)=>{
          const day=month+'-'+String(i+1).padStart(2,'0')
          return <button type="button" key={day} aria-label={dateLabel(day)} aria-pressed={day===value} onClick={()=>choose(day)}>{i+1}</button>
        })}
      </div>
      <div className={s.actions}><Button variant="secondary" onClick={()=>choose(moveDay(today,-1))}>Ontem</Button><Button onClick={()=>choose(today)}>Hoje</Button></div>
    </Sheet>}
  </div>
}
export function Empty({children,action}:{children:ReactNode,action?:ReactNode}){
  return <div className={s.empty}><p>{children}</p>{action}</div>
}
export function PageTitle({children,back}:{children:ReactNode,back?:()=>void}){
  return <div className={s.pageTitle}>{back&&<Button variant="icon" onClick={back} aria-label="Voltar"><ArrowLeft/></Button>}<h1>{children}</h1></div>
}
