import test from 'node:test'
import assert from 'node:assert/strict'

const transcoder = await import('../src/mp4-transcode.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === new URL('../src/mp4-transcode.js', import.meta.url).href) return {}
  throw error
})

const chooseMime = (...args) => {
  assert.equal(typeof transcoder.chooseRecordingMime, 'function', 'recording needs a native-MP4-first MIME selector')
  return transcoder.chooseRecordingMime(...args)
}
const extensionFor = (...args) => {
  assert.equal(typeof transcoder.extensionForMime, 'function', 'recording extensions must follow the actual container MIME')
  return transcoder.extensionForMime(...args)
}
const transcode = (...args) => {
  assert.equal(typeof transcoder.transcodeToMp4, 'function', 'export needs a cancellable local MP4 transcoder')
  return transcoder.transcodeToMp4(...args)
}

const mp4Bytes = Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 2, 0, 105, 115, 111, 109, 97, 118, 99, 49])
const webmBytes = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 1, 0x42, 0xf7, 0x81])
const webmBlob = () => new Blob([webmBytes], { type: 'video/webm;codecs=vp9,opus' })
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

// Only the WASM/worker boundary is adapted. These tests exercise the production
// orchestration, not a browser encoder; a successful fake is not video evidence.
function runtimeHarness() {
  const calls = [], listeners = new Map()
  const loadConfig = { coreURL: 'http://localhost/assets/ffmpeg-core.js', wasmURL: 'http://localhost/assets/ffmpeg-core.wasm', classWorkerURL: 'http://localhost/assets/ffmpeg-worker.js' }
  const ffmpeg = {
    on(event, callback) { calls.push(['on', event]); listeners.set(event, callback) },
    off(event, callback) { calls.push(['off', event]); if (listeners.get(event) === callback) listeners.delete(event) },
    async load(config) { calls.push(['load', config]); return true },
    async writeFile(path, bytes) { calls.push(['write', path, [...bytes]]); return true },
    async exec(args, timeout) { calls.push(['exec', args, timeout]); listeners.get('progress')?.({ progress: .5 }); return 0 },
    async readFile(path) { calls.push(['read', path]); return mp4Bytes },
    async deleteFile(path) { calls.push(['delete', path]); return true },
    terminate() { calls.push(['terminate']) },
  }
  return { calls, ffmpeg, loadConfig, createRuntime: () => ({ ffmpeg, loadConfig }) }
}

test('native video/mp4 wins even when every WebM encoder is supported', () => {
  const checked = []
  const mime = chooseMime({ isTypeSupported(type) { checked.push(type); return true } })
  assert.match(mime, /^video\/mp4(?:;|$)/)
  assert.equal(checked.some(type => type.startsWith('video/webm')), false)
})

test('plain MP4 is selected before considering WebM', () => {
  assert.equal(chooseMime({ isTypeSupported: type => type === 'video/mp4' || type === 'video/webm;codecs=vp9' }), 'video/mp4')
})

test('WebM fallback prefers VP9, then VP8, then generic WebM', () => {
  for (const mime of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    assert.equal(chooseMime({ isTypeSupported: type => type === mime }), mime)
  }
})

test('missing, unsupported or throwing recorder capabilities return null without guessing', () => {
  for (const recorder of [null, {}, { isTypeSupported: () => false }, { isTypeSupported() { throw new Error('unavailable') } }]) {
    assert.equal(chooseMime(recorder), null)
  }
})

test('one rejected MIME capability probe does not hide a later supported type', () => {
  assert.equal(chooseMime({ isTypeSupported(type) { if (type !== 'video/webm') throw new Error('bad codec'); return true } }), 'video/webm')
})

test('MP4 and WebM filename extensions match their actual MIME including codec parameters', () => {
  for (const [mime, extension] of [['video/mp4', 'mp4'], ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'], [' VIDEO/WEBM ; codecs=vp9,opus ', 'webm'], ['video/webm', 'webm']]) {
    assert.equal(extensionFor(mime), extension)
  }
  for (const mime of ['', null, undefined, 'video/quicktime', 'video/mp4-not-real', 'audio/mp4']) assert.equal(extensionFor(mime), null)
})

test('conversion uses the local single-thread core, H264 yuv420p, cleans both files and terminates', async () => {
  const harness = runtimeHarness()
  const progress = []
  const result = await transcode(webmBlob(), { onProgress: value => progress.push(value), createRuntime: harness.createRuntime })
  assert.equal(result.type, 'video/mp4')
  assert.deepEqual([...new Uint8Array(await result.arrayBuffer())], [...mp4Bytes])
  assert.deepEqual(harness.calls.filter(([action]) => ['load', 'write', 'exec', 'read'].includes(action)).map(([action, ...args]) => [action, ...args]), [
    ['load', harness.loadConfig], ['write', 'input.webm', [...webmBytes]],
    ['exec', ['-i', 'input.webm', '-map', '0:v:0', '-map', '0:a?', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', 'output.mp4'], -1],
    ['read', 'output.mp4'],
  ])
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  assert.equal(harness.calls.some(([action]) => action === 'terminate'), true)
  assert.deepEqual(progress, [0, .5, 1])
})

test('odd-sized window recordings pad their edges to even H264 yuv420p dimensions instead of cropping', async () => {
  const harness = runtimeHarness()
  await transcode(webmBlob(), { createRuntime: harness.createRuntime })
  const args = harness.calls.find(([action]) => action === 'exec')[1]
  const filterIndex = args.indexOf('-vf')
  assert.ok(filterIndex >= 0, '4:2:0 encoding needs an even-dimension padding filter for 801x601 windows')
  assert.equal(args[filterIndex + 1], 'pad=ceil(iw/2)*2:ceil(ih/2)*2')
})

test('failed execution deletes partial input/output files and terminates the worker', async () => {
  const error = new Error('ffmpeg failed')
  const harness = runtimeHarness()
  harness.ffmpeg.exec = async () => { throw error }
  await assert.rejects(transcode(webmBlob(), { createRuntime: harness.createRuntime }), error)
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  assert.equal(harness.calls.some(([action]) => action === 'terminate'), true)
})

test('a nonzero FFmpeg exit is a conversion failure, not a disguised MP4', async () => {
  const harness = runtimeHarness()
  harness.ffmpeg.exec = async () => 1
  await assert.rejects(transcode(webmBlob(), { createRuntime: harness.createRuntime }), /FFmpeg conversion failed/)
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  assert.equal(harness.calls.some(([action]) => action === 'terminate'), true)
})

test('FFmpeg output without a valid MP4 ftyp box cannot pass as a converted video', async () => {
  const harness = runtimeHarness()
  harness.ffmpeg.readFile = async () => webmBytes
  await assert.rejects(transcode(webmBlob(), { createRuntime: harness.createRuntime }), /did not produce a valid MP4/)
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  assert.equal(harness.calls.some(([action]) => action === 'terminate'), true)
})

test('conversion abort terminates an actually running FFmpeg job once and ignores late progress', async () => {
  const pending = deferred(), started = deferred(), progress = []
  const harness = runtimeHarness()
  let progressCallback
  harness.ffmpeg.on = (_event, callback) => { progressCallback = callback }
  harness.ffmpeg.exec = () => { started.resolve(); return pending.promise }
  const controller = new AbortController()
  const conversion = transcode(webmBlob(), { signal: controller.signal, onProgress: value => progress.push(value), createRuntime: harness.createRuntime })
  await started.promise
  progressCallback({ progress: .4 })
  controller.abort()
  progressCallback({ progress: .9 })
  await assert.rejects(conversion, error => error.name === 'AbortError')
  assert.equal(harness.calls.filter(([action]) => action === 'terminate').length, 1)
  assert.deepEqual(progress, [0, .4])
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  pending.resolve(0)
})

test('native MP4 is passed through without loading FFmpeg or changing its bytes', async () => {
  const blob = new Blob([mp4Bytes], { type: 'video/mp4;codecs=avc1.42E01E' })
  let created = 0
  const result = await transcode(blob, { createRuntime() { created++; throw new Error('must not start FFmpeg for MP4') } })
  assert.equal(result, blob)
  assert.equal(created, 0)
})

test('empty, unknown and mismatched containers reject before importing FFmpeg', async () => {
  for (const blob of [null, {}, new Blob([], { type: 'video/webm' }), new Blob([webmBytes], { type: 'video/mp4' }), new Blob([mp4Bytes], { type: 'video/webm' }), new Blob([webmBytes], { type: 'video/quicktime' }), new Blob([webmBytes])]) {
    let created = 0
    await assert.rejects(transcode(blob, { createRuntime() { created++; return runtimeHarness().createRuntime() } }), /Blob|empty|container|MIME|format/i)
    assert.equal(created, 0)
  }
})

test('progress is bounded, monotonic and completes only after output validation and cleanup', async () => {
  const progress = [], harness = runtimeHarness()
  let callback
  harness.ffmpeg.on = (_event, value) => { callback = value }
  harness.ffmpeg.exec = async () => {
    for (const value of [-1, .2, .1, NaN, Infinity, undefined, '0.5', .7, 4]) callback({ progress: value })
    return 0
  }
  const nativeTerminate = harness.ffmpeg.terminate
  harness.ffmpeg.terminate = () => { assert.notEqual(progress.at(-1), 1); nativeTerminate() }
  await transcode(webmBlob(), { createRuntime: harness.createRuntime, onProgress: value => progress.push(value) })
  assert.deepEqual(progress, [0, .2, .99, 1])
  callback({ progress: .8 })
  assert.deepEqual(progress, [0, .2, .99, 1])
})

test('abort during Blob reading rejects promptly without starting the runtime', async () => {
  const pending = deferred(), started = deferred(), controller = new AbortController()
  const blob = webmBlob()
  blob.arrayBuffer = () => { started.resolve(); return pending.promise }
  let created = 0
  const conversion = transcode(blob, { signal: controller.signal, createRuntime() { created++; return runtimeHarness().createRuntime() } })
  await started.promise
  controller.abort()
  await assert.rejects(conversion, error => error.name === 'AbortError')
  assert.equal(created, 0)
  pending.resolve(webmBytes.buffer)
})

test('abort before conversion does not create a runtime or allocate files', async () => {
  let created = 0
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(transcode(webmBlob(), { signal: controller.signal, createRuntime() { created++; return runtimeHarness().createRuntime() } }), error => error.name === 'AbortError')
  assert.equal(created, 0)
})

test('a runtime arriving after cancellation is terminated without loading or retaining it', async () => {
  const pending = deferred(), started = deferred(), stopped = deferred()
  let terminated = 0
  const controller = new AbortController()
  const conversion = transcode(webmBlob(), { signal: controller.signal, createRuntime() { started.resolve(); return pending.promise } })
  await started.promise
  controller.abort()
  await assert.rejects(conversion, error => error.name === 'AbortError')
  pending.resolve({ ffmpeg: { terminate() { terminated++; stopped.resolve() } }, loadConfig: {} })
  await stopped.promise
  assert.equal(terminated, 1)
})

test('one file-delete error does not prevent the remaining cleanup or valid conversion result', async () => {
  const harness = runtimeHarness()
  harness.ffmpeg.deleteFile = async path => {
    harness.calls.push(['delete', path])
    if (path === 'input.webm') throw new Error('unlink failed')
  }
  const result = await transcode(webmBlob(), { createRuntime: harness.createRuntime })
  assert.equal(result.type, 'video/mp4')
  assert.deepEqual(harness.calls.filter(([action]) => action === 'delete').map(([, path]) => path), ['input.webm', 'output.mp4'])
  assert.equal(harness.calls.some(([action]) => action === 'terminate'), true)
})
