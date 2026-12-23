import { z } from 'zod'

const cents = z.string().regex(/^-?\d+$/)
const kind = z.enum(['expense','income','transfer'])
export const entry = z.object({
  id:z.string(), kind, amount:cents, account:z.string(), destination:z.string().optional(),
  category:z.string().optional(), description:z.string(), due:z.string(), settled:z.string(),
  method:z.string(), notes:z.string(), series:z.string().optional(), occurrence:z.number().optional(),
  created:z.string().optional()
})
export const account = z.object({
  id:z.string(), name:z.string(), kind:z.enum(['wallet','checking','savings']), initial:cents,
  balance:cents, archived:z.boolean()
})
export const category = z.object({
  id:z.string(), name:z.string(), kind:z.enum(['expense','income']), icon:z.string(),
  color:z.string().regex(/^#[0-9a-fA-F]{6}$/), position:z.number(), archived:z.boolean()
})
const totals = z.object({income:cents, expense:cents, pendingIncome:cents, pendingExpense:cents})
export const usage = z.object({category:z.string(), limit:cents, paid:cents, pending:cents, income:cents})
export const summary = totals.extend({
  today:z.string(), month:z.string(), balance:cents, accounts:z.array(account),
  categories:z.array(category), limit:cents, remaining:cents, available:cents, daily:cents,
  overdue:cents, allocated:cents, usage:z.array(usage), upcoming:z.array(entry),
  recent:z.array(entry), recentCategories:z.array(z.string()), alert:z.number().optional()
})
export const statement = totals.extend({rows:z.array(entry)})
export const analysis = z.object({
  months: z.array(totals.extend({month:z.string()})),
  days: z.array(z.object({day:z.string(),actual:cents.nullable(),projected:cents.nullable()})),
  differences:z.array(z.object({category:z.string(),current:cents,previous:cents,change:cents})),
  currentFrom:z.string(),currentTo:z.string(),previousFrom:z.string(),previousTo:z.string(),hasBase:z.boolean()
})
export const preview = z.object({created:z.string(),accounts:z.number(),categories:z.number(),entries:z.number(),budgets:z.number()})
export type Entry = z.infer<typeof entry>
export type Account = z.infer<typeof account>
export type Category = z.infer<typeof category>
export type Summary = z.infer<typeof summary>
export type Statement = z.infer<typeof statement>
export type Analysis = z.infer<typeof analysis>
export type Usage = z.infer<typeof usage>
export type Kind = z.infer<typeof kind>
export type Filter = Partial<Record<'from'|'to'|'account'|'category'|'status'|'search'|'minimum'|'maximum',string>> & {kind?:Kind}
export type EntryInput = Entry & {request?:string,mode?:''|'monthly'|'installments',count?:number,scope?:'one'|'following'}
export const kindLabel = {expense:'Despesa',income:'Receita',transfer:'Transferência'}
export const accountType = {wallet:'Carteira',checking:'Conta-corrente',savings:'Poupança'}
export const dateLabel = (day:string) => day ? day.split('-').reverse().join('/') : ''
export const monthLabel = (month:string) => new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'))
export function civilToday(zone:string = Intl.DateTimeFormat().resolvedOptions().timeZone){
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts()
  const value = (key:string) => parts.find(part => part.type===key)?.value ?? ''
  return [value('year'),value('month'),value('day')].join('-')
}
function iso(date:Date){return date.toISOString().slice(0,10)}
export function moveDay(day:string,offset:number){
  const date=new Date(day+'T12:00:00Z')
  date.setUTCDate(date.getUTCDate()+offset)
  return iso(date)
}
export function moveMonth(month:string,offset:number){
  const date=new Date(month+'-01T12:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+offset)
  return iso(date).slice(0,7)
}
export function bounds(month:string){return {from:month+'-01',to:moveDay(moveMonth(month,1)+'-01',-1)}}
export const referenceDate = (row:Entry) => row.settled || row.due

export const foldSearch = (text:string) => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR').trim()
