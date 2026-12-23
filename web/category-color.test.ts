import assert from 'node:assert/strict'
import {test} from 'node:test'
import {categoryIconInk,normalizeCategoryColor} from './category-color'

test('aceita cores HEX personalizadas e rejeita formatos inválidos',()=>{
  assert.equal(normalizeCategoryColor('  14aB9f  '),'#14AB9F')
  assert.equal(normalizeCategoryColor('#000000'),'#000000')
  for(const color of ['#125','##aabbcc','#aabbccdd','rgb(1,2,3)','azul']){
    assert.equal(normalizeCategoryColor(color),null)
  }
})

test('ícones ficam legíveis em fundos claros, escuros e intermediários',()=>{
  assert.equal(categoryIconInk('#FFDAC9'),'#102A2A')
  assert.equal(categoryIconInk('#121212'),'#FFFFFF')
  assert.equal(categoryIconInk('#777777'),'#000000')
})
