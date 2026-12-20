import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolveFfmpegAssetUrls, createFfmpegRuntime } from '../src/ffmpeg-runtime.js'

const packageAssets = { coreURL: '/assets/ffmpeg-core.js', wasmURL: '/assets/ffmpeg-core.wasm', workerURL: '/assets/worker.js' }

test('root-relative Vite assets preserve their generated paths on the application origin', () => {
  for (const baseUrl of ['/', './', '/studio/']) {
    assert.deepEqual(resolveFfmpegAssetUrls({ baseUrl, locationHref: 'https://film.example/studio/export', ...packageAssets }), {
      coreURL: 'https://film.example/assets/ffmpeg-core.js', wasmURL: 'https://film.example/assets/ffmpeg-core.wasm', classWorkerURL: 'https://film.example/assets/worker.js',
    })
  }
})

test('relative asset names honor the Vite base and absolute generated URLs are not prefixed twice', () => {
  const expected = { coreURL: 'https://film.example/studio/assets/core.js', wasmURL: 'https://film.example/studio/assets/core.wasm', classWorkerURL: 'https://film.example/studio/assets/worker.js' }
  for (const baseUrl of ['./', '/studio/']) {
    assert.deepEqual(resolveFfmpegAssetUrls({ baseUrl, locationHref: 'https://film.example/studio/index.html', coreURL: 'assets/core.js', wasmURL: 'assets/core.wasm', workerURL: 'assets/worker.js' }), expected)
    assert.deepEqual(resolveFfmpegAssetUrls({ baseUrl, locationHref: 'https://film.example/studio/index.html', coreURL: expected.coreURL, wasmURL: expected.wasmURL, workerURL: expected.classWorkerURL }), expected)
  }
})

test('every FFmpeg asset must be same-origin HTTP(S), never a CDN, data URL or blob worker', () => {
  for (const key of ['coreURL', 'wasmURL', 'workerURL']) {
    for (const value of ['https://cdn.example/core.js', '//cdn.example/core.js', 'data:text/javascript,test', 'blob:https://film.example/worker', '', undefined]) {
      assert.throws(() => resolveFfmpegAssetUrls({ baseUrl: '/', locationHref: 'https://film.example/', ...packageAssets, [key]: value }), /same-origin|同源|asset/i, `${key}: ${value}`)
    }
  }
})

test('missing browser capabilities reject without trying to import or start FFmpeg', async () => {
  await assert.rejects(createFfmpegRuntime(), /Worker|WebAssembly|浏览器/)
})

test('Vite emits the single-thread core, WASM and a self-contained worker for relative and nested bases', async () => {
  const { build } = await import('vite')
  const root = fileURLToPath(new URL('../', import.meta.url))
  const runtimePath = fileURLToPath(new URL('../src/ffmpeg-runtime.js', import.meta.url)).replaceAll('\\', '/')
  for (const base of ['./', '/studio/']) {
    const result = await build({
      configFile: false, root, publicDir: false, base, logLevel: 'silent',
      plugins: [{
        name: 'mp4-runtime-test-entry',
        resolveId(id) { if (id === 'virtual:mp4-runtime-test-entry') return '\0mp4-runtime-test-entry' },
        load(id) { if (id === '\0mp4-runtime-test-entry') return `import { createFfmpegRuntime } from ${JSON.stringify(runtimePath)}; globalThis.createFfmpegRuntime = createFfmpegRuntime;` },
      }],
      build: { write: false, rollupOptions: { input: 'virtual:mp4-runtime-test-entry' } },
    })
    const assets = result.output.filter(item => item.type === 'asset')
    const core = assets.find(item => /ffmpeg-core.*\.js$/.test(item.fileName))
    const wasm = assets.find(item => /ffmpeg-core.*\.wasm$/.test(item.fileName))
    const worker = assets.find(item => /worker.*\.js$/.test(item.fileName))
    assert.equal(Buffer.byteLength(core.source), 111804, 'emit the exact installed ESM core')
    assert.equal(Buffer.byteLength(wasm.source), 32232419, 'do not inline or omit the WASM')
    assert(worker, 'emit the bundled class worker on the same origin')
    assert.doesNotMatch(String(worker.source), /from\s*["']\.\//, 'worker package imports must be bundled, not copied with missing sidecars')
    assert.match(String(worker.source), /onmessage/, 'the worker asset must be the implementation, not a URL wrapper')
    const chunks = result.output.filter(item => item.type === 'chunk').map(item => item.code).join('\n')
    assert.doesNotMatch(chunks, /data:application\/wasm|data:text\/javascript/)
    assert.match(chunks, /classWorkerURL/)
    for (const asset of [core, wasm, worker]) assert(chunks.includes(asset.fileName.split('/').at(-1)), `${base}: generated URL must name ${asset.fileName}`)
  }
})
