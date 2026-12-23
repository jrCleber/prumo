import {useState} from 'react'
import {Search,Plus} from 'lucide-react'
import {Button,DateField,Empty,Field,PageTitle,Picker,Segments,Sheet,Toggle} from './ui'
import {usePrumo} from './state'
import s from './app.module.css'
export default function Catalog(){
  const p=usePrumo()
  const [value,setValue]=useState(false)
  const [panel,setPanel]=useState(false)
  const [date,setDate]=useState(p.today)
  const [option,setOption]=useState('a')
  return <div className={s.page}>
    <PageTitle>Componentes</PageTitle>
    <div className={s.chips}><Button>Primário</Button><Button variant="secondary">Secundário</Button><Button variant="danger">Destrutivo</Button><Button variant="text">Textual</Button><Button variant="icon" aria-label="Adicionar"><Plus/></Button><Button busy>Carregando</Button><Button disabled>Desabilitado</Button></div>
    <Field label="Buscar" type="search" icon={<Search size={18}/>} help="Texto de ajuda"/>
    <Field label="Valor em reais" inputMode="decimal" placeholder="0,00"/>
    <Field id="catalog-error" label="Campo inválido" error="Confira o valor informado."/>
    <Toggle label="Controle de alternância" value={value} onChange={setValue}/>
    <Picker label="Selecionar opção" value={option} onChange={setOption} options={[{value:'a',label:'Primeira opção'},{value:'b',label:'Segunda opção'}]}/>
    <Segments value={option} onChange={setOption} label="Segmentos" options={[{value:'a',label:'Primeiro'},{value:'b',label:'Segundo'}]}/>
    <DateField label="Data" value={date} onChange={setDate} today={p.today}/>
    <Empty action={<Button variant="text" onClick={()=>setPanel(true)}>Abrir painel</Button>}>Estado vazio</Empty>
    {panel&&<Sheet title="Painel inferior" close={()=>setPanel(false)}><Button onClick={()=>{p.toast({text:'Mensagem temporária.'});setPanel(false)}}>Confirmar</Button></Sheet>}
  </div>
}
