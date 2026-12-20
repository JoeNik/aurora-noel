import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8')
const phone=[...css.matchAll(/@media\s*\(max-width:\s*759px\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)]
  .map(match=>match[1]).join('\n')

test('phone film title gets enough width for a readable blessing line',()=>{
  assert.match(phone,/\.film-title\s*\{[^}]*width:\s*min\(82vw,\s*360px\)/)
})
test('phone director controls wrap inside the viewport rather than clipping both ends',()=>{
  assert.match(phone,/\.director-controls\s*\{[^}]*flex-wrap:\s*wrap/)
})
