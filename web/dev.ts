export async function invokeDev(action:string,payload:string):Promise<unknown> {
  const response=await fetch('/__prumo/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:payload})
  let result:unknown
  try {result=await response.json()} catch {throw new Error('Inicie o ambiente com go run ./cmd/prumo dev.')}
  if(!response.ok) {
    const value=result as {message?:string}|null
    throw new Error(value?.message || 'Falha no núcleo local de desenvolvimento.')
  }
  return result
}
