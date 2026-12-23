import {test} from 'node:test'
import assert from 'node:assert/strict'
import {brl,parseMoney,ratio} from './money'
import {bounds,moveDay} from './model'
test('converte BRL colado ou digitado preservando centavos',()=>{
  assert.equal(parseMoney('R$ 1.234,56'),'123456')
  assert.equal(parseMoney('85,90'),'8590')
  assert.equal(parseMoney('85.90'),'8590')
  assert.equal(parseMoney('1.234'),'123400')
  assert.equal(brl('123456789'),'R$ 1.234.567,89')
  assert.equal(parseMoney('-20,01',true),'-2001')
  assert.equal(parseMoney('-20,01'),null)
  assert.equal(parseMoney('1,234'),null)
  assert.equal(brl('-1',true),'••••')
  assert.equal(ratio('3334','10000'),33.34)
})
test('datas civis cruzam o fim do mês sem deslocamento de fuso',()=>{
  assert.deepEqual(bounds('2028-02'),{from:'2028-02-01',to:'2028-02-29'})
  assert.equal(moveDay('2026-01-01',-1),'2025-12-31')
})
