import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const [serial,output='docs/evidencias',port='9393']=process.argv.slice(2)
if(!serial)throw new Error('Uso: node scripts/android-smoke.mjs SERIAL [PASTA] [PORTA]')
const adb=process.env.PRUMO_ADB||'adb'
const device=['-s',serial]
const run=(...args)=>execFileSync(adb,[...device,...args],{timeout:15000})
const shell=(...args)=>run('shell',...args).toString().trim()
const id=JSON.parse(await (await import('node:fs/promises')).readFile('prumo.config.json','utf8')).applicationId
const evidence=[]
const record=message=>{evidence.push(message);console.log(message)}
const pause=()=>delay(230)
async function connect(){
  shell('input','keyevent','KEYCODE_WAKEUP')
  shell('wm','dismiss-keyguard')
  shell('am','start','-W','-n',id+'/br.app.prumo.MainActivity')
  for(let i=0;i<25;i++){
    try{
      const pid=shell('pidof',id)
      run('forward','tcp:'+port,'localabstract:webview_devtools_remote_'+pid)
      const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
      const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl)
      await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
      let seq=0
      const pending=new Map()
      socket.onmessage=event=>{
        const data=JSON.parse(event.data)
        const handler=pending.get(data.id)
        if(handler){pending.delete(data.id);data.error?handler.reject(new Error(data.error.message)):handler.resolve(data.result)}
      }
      const command=(method,params={})=>new Promise((resolve,reject)=>{
        const id=++seq
        const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' expirou'))},6000)
        pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}})
        socket.send(JSON.stringify({id,method,params}))
      })
      const evalOnPage=async expression=>{
        const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
        if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text)
        return result.result.value
      }
      return {pid,socket,command,evaluate:evalOnPage}
    }catch{await delay(400)}
  }
  throw new Error('WebView de depuração indisponível')
}
let browser=await connect()
const expression=(fn,...args)=>'('+fn.toString()+')('+args.map(value=>JSON.stringify(value)).join(',')+')'
const evaluate=(fn,...args)=>browser.evaluate(expression(fn,...args))
const text=()=>evaluate(()=>document.body.innerText)
async function waitText(needle){
  for(let attempt=0;attempt<30;attempt++){
    const current=await text()
    if(current.includes(needle))return
    await delay(200)
  }
  throw new Error('Texto ausente: '+needle+' em '+await text())
}
async function tap(label){
  let point
  for(let attempt=0;attempt<12&&!point;attempt++){
    point=await evaluate(label=>{
      const dialogs=[...document.querySelectorAll('[role=dialog]')]
      const root=dialogs.at(-1)??document
      const clean=text=>text.replace(/\s+/g,' ').trim()
      const match=[...root.querySelectorAll('button, a, summary, label')].find(el=>el.offsetWidth>0&&
        (clean(el.innerText||'')===label||el.getAttribute('aria-label')===label)&&!el.disabled)
      if(!match)return null
      match.scrollIntoView({block:'nearest'})
      const box=match.getBoundingClientRect()
      return {x:box.x+box.width/2,y:box.y+box.height/2}
    },label)
    if(!point)await delay(200)
  }
  if(!point)throw new Error('Controle ausente: '+label+' em '+await text())
  const clicked=await evaluate((x,y)=>{
    const target=document.elementFromPoint(x,y)?.closest('button,a,summary,label')
    if(!(target instanceof HTMLElement))return false
    target.click();return true
  },point.x,point.y)
  assert.ok(clicked,'Controle clicável: '+label)
  await pause()
}
async function formValue(label,value){
  const found=await evaluate(label=>{
    const current=[...document.querySelectorAll('[role=dialog]')].at(-1)??document
    const field=[...current.querySelectorAll('label')].find(labelEl=>labelEl.innerText.includes(label))?.querySelector('input,textarea')
    if(!field)return false
    field.scrollIntoView({block:'nearest'})
    field.focus();field.select();return true
  },label)
  assert.ok(found,'Campo '+label)
  await browser.command('Input.insertText',{text:value})
  await pause()
}
function capture(name){
  writeFileSync(output+'/'+name+'.png',run('exec-out','screencap','-p'))
}
async function theme(value){
  await tap('Configurações')
  const mode=await evaluate(()=>[...document.querySelectorAll('button')].find(el=>el.parentElement?.innerText.startsWith('Tema')&&['Automático','Claro','Escuro'].includes(el.innerText.trim()))?.innerText.trim())
  assert.ok(mode,'Seletor de tema')
  await tap(mode)
  await tap(value)
  await tap('Início')
  await waitText('Saldo atual')
}
mkdirSync(output,{recursive:true})
try{
  record('Dispositivo '+serial+' · '+shell('getprop','ro.product.cpu.abi')+' · PAGE_SIZE '+shell('getconf','PAGE_SIZE'))
  for(let attempt=0;attempt<40;attempt++){
    const visible=await text()
    if(visible.includes('Saldo atual')||visible.includes('Entre na sua conta'))break
    await delay(200)
  }
  if((await text()).includes('Entre na sua conta')){
    const {PRUMO_SMOKE_EMAIL:email,PRUMO_SMOKE_PASSWORD:password}=process.env
    assert.ok(email&&password,'Informe uma conta de teste em PRUMO_SMOKE_EMAIL e PRUMO_SMOKE_PASSWORD.')
    await formValue('E-mail',email)
    await formValue('Senha',password)
    await tap('Entrar com e-mail')
  }
  await waitText('Saldo atual')
  if((await text()).includes('Ajustar saldo inicial'))record('Primeira abertura com Carteira e saldo zero.')
  await theme('Claro')
  const savedBefore=(await text()).includes('Mercado de validação')
  if(savedBefore)record('Despesa de R$ 85,90 encontrada após o teste de gravação anterior.')
  if(!savedBefore){
    await tap('Novo lançamento')
    await waitText('Valor em reais')
    await formValue('Valor em reais','85,90')
    await tap('Alimentação')
    await formValue('Descrição','Mercado de validação')
    capture('lancamento-claro')
    await tap('Salvar lançamento')
    await waitText('Mercado de validação')
    record('Despesa de R$ 85,90 gravada pelo formulário.')
  }
  capture('inicio-claro')
  await tap('Extrato')
  await waitText('Mercado de validação')
  capture('extrato-claro')
  await tap('Orçamento')
  const label=(await text()).includes('Definir teto mensal')?'Definir teto mensal':'Editar teto mensal'
  await tap(label)
  await formValue('Limite em reais','3000,00')
  await tap('Salvar limite')
  await waitText('R$ 3.000,00')
  capture('orcamento-claro')
  await tap('Início')
  await waitText('R$ 2.914,10')
  capture('inicio-claro')
  await tap('Análises')
  await waitText('Por categoria')
  await delay(700)
  capture('analises-claro')
  let hit=false
  for(let attempt=0;attempt<30&&!hit;attempt++){
    hit=await evaluate(()=>{
      const sector=document.querySelector('.recharts-pie-sector path')
      if(!sector)return false
      sector.scrollIntoView({block:'center'})
      sector.dispatchEvent(new MouseEvent('click',{bubbles:true}))
      return true
    })
    if(!hit)await delay(250)
  }
  assert.ok(hit,'Segmento da rosca disponível')
  await waitText('Limpar filtros')
  await waitText('Mercado de validação')
  await waitText('R$ 85,90')
  await tap('Voltar')
  await waitText('Por categoria')
  record('Segmento da rosca abriu o extrato filtrado e Voltar retornou às análises.')
  await theme('Escuro')
  capture('inicio-escuro')
  await tap('Novo lançamento')
  await formValue('Valor em reais','1.234.567,89')
  capture('lancamento-escuro')
  shell('input','keyevent','KEYCODE_BACK')
  await delay(400)
  if((await text()).includes('Valor em reais'))shell('input','keyevent','KEYCODE_BACK')
  await waitText('Saldo atual')
  await tap('Extrato')
  await waitText('Mercado de validação')
  capture('extrato-escuro')
  await tap('Orçamento')
  await waitText('R$ 3.000,00')
  capture('orcamento-escuro')
  await tap('Análises')
  await waitText('Por categoria')
  await delay(700)
  capture('analises-escuro')
  const previous=browser.pid
  browser.socket.close()
  shell('svc','wifi','disable')
  shell('svc','data','disable')
  shell('am','force-stop',id)
  browser=await connect()
  assert.notEqual(browser.pid,previous)
  await waitText('Mercado de validação')
  await waitText('R$ 85,90')
  await waitText('R$ 2.914,10')
  record('Despesa e orçamento recuperados após force-stop sem Wi-Fi e dados móveis.')
  await tap('Ocultar valores')
  const hidden=await text()
  assert.ok(!hidden.includes('85,90')&&!hidden.includes('2.914,10'))
  await tap('Mostrar valores')
  record('Modo de privacidade ocultou o valor no saldo, no orçamento e na lista.')
  for(const width of [320,360,390,412]){
    await browser.command('Emulation.setDeviceMetricsOverride',{width,height:830,deviceScaleFactor:1,mobile:true})
    await pause()
    const metrics=await evaluate(()=>[innerWidth,document.documentElement.scrollWidth])
    assert.equal(metrics[0],width)
    assert.ok(metrics[1]<=width,'Rolagem horizontal indevida em '+width)
  }
  await browser.command('Emulation.clearDeviceMetricsOverride')
  record('Início sem rolagem horizontal em larguras CSS 320, 360, 390 e 412.')
}finally{
  writeFileSync(output+'/android-smoke.txt',evidence.join('\n')+'\n')
  browser.socket.close()
  run('forward','--remove','tcp:'+port)
}
