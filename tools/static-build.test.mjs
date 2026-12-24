import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the static build drops the gift backend while every other feature stays local', () => {
  assert.match(read('.env.static'), /^VITE_STATIC=1$/m)
  assert.match(read('package.json'), /"build:static":\s*"[^"]*--mode static --outDir dist-static[^"]*"/)
  const main = read('src/main.jsx')
  assert.ok(main.includes("const staticOnly=import.meta.env.VITE_STATIC==='1'"), 'the page reads the static build flag once')
  assert.ok(main.includes('if(!id||staticOnly)return'), 'a static page never calls the gift API for a query parameter')
  assert.ok(main.includes('{!staticOnly&&<section className="panel-section">'), 'static mode hides the share-link section')
  assert.ok(main.includes('staticOnly={staticOnly}'), 'the blessing panel receives the static flag')
  const sound = read('src/sound.js')
  assert.ok(sound.includes("VITE_STATIC==='1'?fallbackTrack"), 'static mode defaults to the bundled track instead of the remote one')
  const vite = read('vite.config.js')
  assert.ok(vite.includes("process.env.PUBLIC_BASE||'./'"), 'a host subpath can be baked into relative assets when needed')
})

test('the source and the static package carry the original project attribution', () => {
  const notice = read('NOTICE')
  assert.ok(notice.includes('https://github.com/wdaaaa/aurora-noel'), 'the original project URL stays in the notice')
  assert.ok(notice.includes('MIT'), 'the original license stays in the notice')
  assert.ok(!notice.includes('Copyright'), 'the extra notice does not restate a copyright line')
  assert.ok(read('index.html').includes('https://github.com/wdaaaa/aurora-noel'), 'the served HTML names the original project')
  assert.ok(read('src/main.jsx').includes('https://github.com/wdaaaa/aurora-noel'), 'the application source names the original project')
  assert.ok(read('package.json').includes('copy-static-notice'), 'the static build copies LICENSE and NOTICE into the package')
  assert.ok(read('scripts/copy-static-notice.mjs').includes("'LICENSE'"), 'the MIT license itself still travels with the static package')
})
