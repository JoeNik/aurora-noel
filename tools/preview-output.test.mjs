import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../vite.config.js'

test('Vite ignores local screenshots and in-progress video downloads rather than watching locked output files',()=>{
  assert.ok(config.server?.watch?.ignored?.includes('**/output/**'),'rendered output is not source code')
  assert.ok(config.server?.watch?.ignored?.includes('**/.playwright-cli/**'),'browser downloads and traces must not trigger HMR')
})
