import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../vite.config.js'

test('Vite ignores local screenshots and in-progress video downloads rather than watching locked output files',()=>{
  assert.ok(config.server?.watch?.ignored?.includes('**/output/**'),'rendered output is not source code')
  assert.ok(config.server?.watch?.ignored?.includes('**/.playwright-cli/**'),'browser downloads and traces must not trigger HMR')
})

test('Vite does not watch copied MediaPipe binaries that Windows locks during a build',()=>{
  assert.ok(config.server?.watch?.ignored?.includes('**/public/mediapipe/**'),'generated hand models must not crash the preview watcher during copy-hands')
})
