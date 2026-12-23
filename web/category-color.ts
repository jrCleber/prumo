export const categoryPalette = [
  ['#FFDAC9','Pêssego'], ['#FED7AA','Damasco'], ['#FDBA74','Laranja claro'], ['#C2410C','Terracota'],
  ['#F9E8BD','Areia'], ['#FDE68A','Amarelo manteiga'], ['#FACC15','Amarelo ouro'], ['#A16207','Mostarda'],
  ['#C9F1DA','Menta'], ['#D9F99D','Lima'], ['#86EFAC','Verde folha'], ['#166534','Verde floresta'],
  ['#D5EBE8','Jade claro'], ['#99F6E4','Turquesa'], ['#2DD4BF','Jade'], ['#115E59','Verde petróleo'],
  ['#CEE6FB','Azul gelo'], ['#BAE6FD','Azul céu'], ['#60A5FA','Azul médio'], ['#1E40AF','Azul cobalto'],
  ['#E4D9F9','Lilás'], ['#C7D2FE','Lavanda'], ['#A78BFA','Violeta'], ['#6B21A8','Roxo'],
  ['#F8D4D8','Rosa claro'], ['#FBCFE8','Rosa'], ['#F472B6','Rosa intenso'], ['#9D174D','Vinho'],
  ['#FECACA','Coral claro'], ['#F87171','Coral'], ['#DC2626','Vermelho'], ['#7F1D1D','Bordô'],
  ['#F5F5F4','Cinza névoa'], ['#E2E8F0','Cinza frio'], ['#94A3B8','Cinza azulado'], ['#374151','Grafite']
] as const

const isHexColor=/^#[0-9A-F]{6}$/
export function normalizeCategoryColor(input:string):string|null{
  const value=input.trim().replace(/^#/,'').toUpperCase()
  return isHexColor.test('#'+value)?'#'+value:null
}

function luminance(color:string):number{
  const channels=[1,3,5].map(index=>{
    const value=parseInt(color.slice(index,index+2),16)/255
    return value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4
  })
  return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722
}

const darkInk='#102A2A'
const darkInkLuminance=luminance(darkInk)
export function categoryIconInk(color:string):string{
  const background=normalizeCategoryColor(color)
  if(!background)return darkInk
  const value=luminance(background)
  if((value+0.05)/(darkInkLuminance+0.05)>=4.5)return darkInk
  return 1.05/(value+0.05)>=4.5?'#FFFFFF':'#000000'
}
