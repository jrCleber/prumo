import {useId,useState} from 'react'
import {Check,ChevronRight,Search} from 'lucide-react'
import {categoryIconInk,categoryPalette,normalizeCategoryColor} from './category-color'
import {categoryIconLabels,iconGroups} from './category-icons'
import {foldSearch} from './model'
import {Button,CategoryIcon,Field,Sheet} from './ui'
import ui from './ui.module.css'
import s from './category-style.module.css'

export function CategoryColorPicker({value,icon,onChange}:{value:string,icon:string,onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState(value)
  const hexId=useId()
  const normalized=normalizeCategoryColor(draft)
  const preview=normalized??value
  const label=categoryPalette.find(([color])=>color===value.toUpperCase())?.[1]||value.toUpperCase()
  const close=()=>setOpen(false)
  const apply=(color:string)=>{onChange(color);close()}
  return <div className={ui.field}>
    <span>Cor</span>
    <button type="button" className={ui.pick} aria-haspopup="dialog" aria-expanded={open} aria-label={'Escolher cor · '+label}
      onClick={()=>{setDraft(value);setOpen(true)}}>
      <CategoryIcon color={value} icon={icon}/>{label}<ChevronRight size={18}/>
    </button>
    {open&&<Sheet title="Escolher cor" close={close} footer={
      <Button disabled={!normalized} onClick={()=>{if(normalized)apply(normalized)}}>Usar cor personalizada</Button>
    }>
      <div className={s.section}>
        <h3>Paleta</h3>
        <div className={s.palette} role="group" aria-label="Cores da paleta">
          {categoryPalette.map(([color,name])=><button key={color} type="button" className={s.swatch}
            aria-label={name} title={name} aria-pressed={color===value.toUpperCase()}
            style={{backgroundColor:color,color:categoryIconInk(color)}} onClick={()=>apply(color)}>
            {color===value.toUpperCase()&&<Check size={19} aria-hidden/>}
          </button>)}
        </div>
      </div>
      <div className={s.section}>
        <h3>Cor personalizada</h3>
        <div className={s.customColor}>
          <label className={ui.field}>Seletor de cor
            <input className={s.nativeColor} type="color" value={preview} onChange={event=>setDraft(event.target.value)}/>
          </label>
          <Field id={hexId} label="Código HEX" autoCapitalize="characters" maxLength={8} value={draft}
            onChange={event=>setDraft(event.target.value)} error={draft&&!normalized?'Use 6 dígitos hexadecimais.':undefined}/>
        </div>
        <div className={s.preview}><CategoryIcon color={preview} icon={icon}/><span>Prévia · {preview.toUpperCase()}</span></div>
      </div>
    </Sheet>}
  </div>
}

export function CategoryIconPicker({value,color,onChange}:{value:string,color:string,onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false)
  const [search,setSearch]=useState('')
  const query=foldSearch(search)
  const groups=iconGroups.map(group=>({
    label:group.label,
    choices:group.choices.filter(([id,label,,keywords])=>foldSearch([label,keywords,id].filter(Boolean).join(' ')).includes(query))
  })).filter(group=>group.choices.length>0)
  const label=categoryIconLabels.get(value)??'Ícone atual'
  return <div className={ui.field}>
    <span>Ícone</span>
    <button type="button" className={ui.pick} aria-haspopup="dialog" aria-expanded={open} aria-label={'Escolher ícone · '+label}
      onClick={()=>{setSearch('');setOpen(true)}}>
      <CategoryIcon color={color} icon={value}/>{label}<ChevronRight size={18}/>
    </button>
    {open&&<Sheet title="Escolher ícone" close={()=>setOpen(false)}>
      <Field label="Buscar ícone" type="search" icon={<Search size={18}/>} value={search} onChange={event=>setSearch(event.target.value)}/>
      {groups.length===0&&<p className={s.empty}>Nenhum ícone encontrado.</p>}
      {groups.map(group=><section className={s.section} key={group.label} aria-label={group.label}>
        <h3>{group.label}</h3>
        <div className={s.iconGrid}>
          {group.choices.map(([id,name])=><button type="button" key={id} className={s.iconChoice}
            aria-pressed={id===value} onClick={()=>{onChange(id);setOpen(false)}}>
            <CategoryIcon color={color} icon={id}/>
            <span>{name}</span>
          </button>)}
        </div>
      </section>)}
    </Sheet>}
  </div>
}
