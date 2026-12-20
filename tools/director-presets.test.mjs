import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
const config=source.slice(source.indexOf('const initialSettings='),source.indexOf('const storageKeys='))
const {presets,defaultDirectorOptions}=new Function('lite',`${config};return {presets,defaultDirectorOptions}`)(true)
const availableExpression=source.match(/const available=([^\n]+)/)[1]

test('director selected preset IDs are unique',()=>{
  assert.equal(new Set(defaultDirectorOptions.presets).size,defaultDirectorOptions.presets.length)
})
test('director setup has one checkbox for each distinct scene preset',()=>{
  const available=new Function('presets',`return ${availableExpression}`)(presets)
  assert.equal(new Set(available.map(item=>item.id)).size,available.length)
  assert.deepEqual(available.map(item=>item.id),presets.map(item=>item.id))
})
