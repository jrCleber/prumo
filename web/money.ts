const integer = new Intl.NumberFormat('pt-BR')
export function brl(raw:string, hidden=false):string {
  if (hidden) return '••••'
  const value=BigInt(raw)
  const magnitude=value<0n ? -value : value
  return (value<0n?'−':'')+'R$ '+integer.format(magnitude/100n)+','+(magnitude%100n).toString().padStart(2,'0')
}
export function decimal(raw:string){
  return brl(raw).replace('R$ ','').replace('−','-')
}
export function parseMoney(raw:string,negative=false):string|null {
  const rawText=raw.trim().replace(/^(-?)\s*R\$\s*/,'$1').replace(/\s/g,'')
  const text=/^-?\d+\.\d{1,2}$/.test(rawText)?rawText.replace('.',','):rawText
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{0,2})?$/.test(text)) return null
  if (!negative && text.startsWith('-')) return null
  const [whole,fraction='']=text.replace(/[-.]/g,'').split(',')
  const cents=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'))
  if(cents>999999999999n) return null
  return (text.startsWith('-') ? -cents : cents).toString()
}
export function ratio(value:string,total:string):number {
  const base=BigInt(total)
  return base>0n ? Number(BigInt(value)*10000n/base)/100 : 0
}
