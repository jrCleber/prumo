import { Capacitor, registerPlugin } from '@capacitor/core'
import { z } from 'zod'
import { analysis, preview, statement, summary } from './model'
import type { Account, Category, EntryInput, Filter } from './model'

const schemas = {
  summary,list:statement,analysis,create:z.boolean(),edit:z.boolean(),delete:z.boolean(),
  saveAccount:z.boolean(),saveCategory:z.boolean(),reclassify:z.boolean(),saveBudget:z.boolean(),
  copyBudget:z.boolean(),backup:z.string(),csv:z.string(),preview,restore:preview
}
type Actions=keyof typeof schemas
type NativeMethods=Record<Actions,(options:{payload:string})=>Promise<{json:string}>>
const native=registerPlugin<NativeMethods>('Prumo')
async function call<K extends Actions>(action:K,data:unknown):Promise<z.infer<(typeof schemas)[K]>>{
  const payload=JSON.stringify({v:1,data})
  let result:unknown
  if(import.meta.env.DEV && !Capacitor.isNativePlatform()) {
    const { invokeDev }=await import('./dev')
    result=await invokeDev(action,payload)
  } else {
    const response=await native[action]({payload})
    result=JSON.parse(response.json)
  }
  const parsed=z.object({v:z.literal(1),data:z.unknown()}).safeParse(result)
  if(!parsed.success)throw new Error('A resposta do núcleo financeiro é incompatível.')
  const dataResult=schemas[action].safeParse(parsed.data.data)
  if(!dataResult.success)throw new Error('A resposta financeira está fora do formato esperado.')
  return dataResult.data as z.infer<(typeof schemas)[K]>
}
export const core={
  summary:(today:string,month:string,notify=false)=>call('summary',{today,month,notify}),
  statement:(filter:Filter)=>call('list',filter),
  analysis:(today:string,month:string,window:number)=>call('analysis',{today,month,window}),
  save:(entry:EntryInput,editing=false)=>call(editing?'edit':'create',entry),
  deleted:(id:string,deleted:boolean)=>call('delete',{id,deleted}),
  account:(data:Account)=>call('saveAccount',data),
  category:(data:Category)=>call('saveCategory',data),
  reclassify:(from:string,to:string)=>call('reclassify',{from,to}),
  budget:(month:string,category:string,amount:string)=>call('saveBudget',{month,category,amount}),
  copyBudget:(month:string)=>call('copyBudget',month),
  backup:()=>call('backup',{}),csv:()=>call('csv',{}),
  preview:(raw:string)=>call('preview',raw),restore:(raw:string)=>call('restore',raw)
}
export function errorText(error:unknown) {
  return error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.'
}
