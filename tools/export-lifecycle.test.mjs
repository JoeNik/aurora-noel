import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import * as T from 'three'
import { createExportSession, createRenderCapture, waitForFrames } from '../src/export-session.js'
import { planFilmExport } from '../src/film-export.js'
import { filmPaces, filmTimeline } from '../src/film-timeline.js'
import { chooseRecordingMime, extensionForMime, transcodeToMp4 as validateMp4 } from '../src/mp4-transcode.js'

// Execute the actual app functions with CPU-only adapters at browser boundaries.
// These tests do not encode, play audio, or claim that a browser produced a video.
const mainSource = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
const mainStart = mainSource.indexOf('  function updateDirectorOptions(')
const exportStart = mainSource.indexOf('  async function startExport()', mainStart)
const mainEnd = mainSource.indexOf('  function startDirector()', exportStart)
assert.ok(mainStart >= 0 && exportStart > mainStart && mainEnd > exportStart)
const appFunctions = mainSource.slice(mainStart, mainEnd)

function appHarness(options = {}) {
  const calls = [], frames = new Map(), timers = new Map(), instances = [], files = [], conversions = []
  let audioCaptureCalls=0,startForCaptureCalls=0
  let id = 0, now = 0, captures = 0, disconnects = 0, restores = 0, downloads = 0
  const ref = current => ({ current })
  const presets = [{ id: 'warm', settings: { glow: .5 } }, { id: 'ice', settings: { glow: .7 } }]
  const originalOptions = { style: '星河梦境', pace: 'slow', photoSeconds: 7, sceneSeconds: 16, photos: false, shuffle: true, presets: ['ice', 'warm'] }
  const originalWorldOptions = { ...originalOptions, enabled: !!options.director, paused: !!options.paused, presets: [presets[1], presets[0]] }
  let director = { ...originalWorldOptions }, clock = 28.75
  const states = { settings: { glow: .3 }, showcase: { enabled: true, seconds: 8 }, exporting: false, notice: '', progress: 0, directorUi: !!options.director, directorPaused: !!options.paused, directorClock: clock, directorOptions: originalOptions }
  const video = { kind:'video', readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended' } }
  const audio = { kind:'audio', readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended' } }
  const tracks = [video]
  const stream = { getTracks: () => tracks.slice(), getAudioTracks: () => tracks.filter(track=>track.kind==='audio'), addTrack(track) { if (options.audioAddThrows) throw new Error('audio add failed'); tracks.push(track) } }
  const audioCapture = { stream: { getTracks: () => [audio], getAudioTracks: () => [audio] }, disconnect() { disconnects++; if (options.disconnectThrows) throw new Error('audio disconnect failed'); audio.stop() } }
  const canvas = { captureStream() { captures++; if (options.captureThrows) throw new Error('capture failed'); return stream } }
  const trackPreferences={audio:Boolean(options.initialMusicPlaying),paused:false}
  let capturePaused
  const world = {
    setExportAudio(value){trackPreferences.audio=value},
    getDirectorState() { return { enabled: director.enabled, paused: !!director.paused, clock, options: { ...director }, presets: director.presets?.slice(), order: [1, 0] } },
    captureAudio(value){capturePaused=value.paused;trackPreferences.audio=value.audio;trackPreferences.paused=value.paused},
    getAudioCaptureState(){return {...trackPreferences}},
    restoreAudioCaptureState(state){trackPreferences.audio=state.audio;trackPreferences.paused=state.paused},
    restoreDirectorState(state) { calls.push('restore-director'); director = { ...state.options }; clock = state.clock },
    captureSize(width, height) { calls.push(['capture-size', width, height]); return () => { restores++; calls.push('restore-size'); if (options.restoreThrows) throw new Error('restore size failed') } },
    setDirector(value) { calls.push(['director', value.enabled]); if (value.enabled && !director.enabled) clock = 0; director = { ...director, ...value } },
    restoreDirectorClock(value) { clock = value }, pauseDirector(value) { director.paused = value },
    setExportMood(value) { calls.push('mood'); states.exportMood = value }, clearExportMood() { calls.push('clear-mood') },
    config(value) { calls.push('config'); states.worldConfig = value }, setShowcase(value) { calls.push('showcase'); states.worldShowcase = value },
  }
  class RecorderAdapter {
    static isTypeSupported(mime) { return !options.unsupported && (!options.webmOnly || mime.startsWith('video/webm')) }
    constructor(recordingStream, config) { if (options.constructorThrows) throw new Error('constructor failed'); this.mimeType = config.mimeType;this.audioTracks=recordingStream.getAudioTracks?.().length??0; this.state = 'inactive'; this.stopCalls = 0; instances.push(this) }
    start(chunkMs) { assert.equal(chunkMs, 250); if (options.startThrows) throw new Error('start failed'); this.state = 'recording' }
    stop() { this.stopCalls++; if (options.stopThrows) throw new Error('stop failed'); this.state = 'inactive' }
    data() {
      const bytes = new Uint8Array(2048)
      bytes.set(this.mimeType.startsWith('video/mp4') ? [0,0,0,24,102,116,121,112,105,115,111,109] : [0x1a,0x45,0xdf,0xa3])
      this.ondataavailable?.({ data: new Blob([bytes], { type: this.mimeType }) })
    }
    async stopped() { this.state = 'inactive'; return await this.onstop?.() }
    error() { this.onerror?.({ error: new Error('encoder failed') }) }
  }
  const deps = {
    createExportSession, waitForFrames, planFilmExport, chooseRecordingMime, extensionForMime, MediaRecorder: RecorderAdapter, Blob, AbortController,
    async transcodeToMp4(blob, config = {}) {
      conversions.push({ blob, ...config })
      if (extensionForMime(blob.type) === 'mp4') return validateMp4(blob, config)
      if (options.conversion) return options.conversion(blob, config)
      config.onProgress?.(1)
      return new Blob([new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109])], { type: 'video/mp4' })
    },
    view: ref({ clientWidth: 800, clientHeight: 600, querySelector: () => canvas }), world: ref(world),
    recorder: ref(null), exportTimer: ref(null), presetTimer: ref(null), exportStarted: ref(0), exportRestore: ref(null), exportCancelled: ref(false), exportAudio: ref(null), exportSession: ref(null), exportFinish: ref(null), conversionAbort: ref(null), exportFallback: null,
    settings: states.settings, showcase: states.showcase, directorUi: states.directorUi, directorPaused: states.directorPaused, directorClock: states.directorClock, directorOptions: originalOptions,
    liveDirector: ref({ enabled: !!options.director, paused: !!options.paused, options: originalOptions, clock }), directorOptionsRef: ref(originalOptions), lastTitleScene: ref(2), lastTitleStage: ref('playing'), filmTimeline,
    photos: Array.from({ length: options.photoCount ?? 6 }, (_, index) => ({ id: `photo-${index}` })),
    presets, exportOptions: { aspect: 'landscape', fps: 30, duration: options.duration ?? 5, content: options.content || 'film', music: options.music ?? true },
    setExportOptions(value){deps.exportOptions=typeof value==='function'?value(deps.exportOptions):value},
    trackPreferences,
    displayName: 'Test', displayMessage: 'Test message', devicePixelRatio: 1, sound: { startForCapture:()=>{startForCaptureCalls++;return Promise.resolve(true)},captureTrack: () => {audioCaptureCalls++;return audioCapture} },
    console: { error: (...args) => calls.push(['error', ...args]) }, Date: class extends Date { static now() { return now } },
    requestAnimationFrame(callback) { const next = ++id; frames.set(next, callback); return next }, cancelAnimationFrame(value) { frames.delete(value) },
    setInterval(callback) { const next = ++id; timers.set(next, callback); return next }, clearInterval(value) { timers.delete(value) },
    setTimeout(callback) { const next = ++id; timers.set(next, callback); return next }, clearTimeout(value) { timers.delete(value) },
    URL: { createObjectURL(blob) { deps.createdBlob = blob; return 'blob:cpu-test' }, revokeObjectURL() {} },
    document: { body: { append() {} }, createElement: () => ({ click() { downloads++; files.push({ href: this.href, download: this.download }) }, remove() {} }) },
    setSettings: value => { states.settings = typeof value === 'function' ? value(states.settings) : value },
    setShowcase: value => { states.showcase = typeof value === 'function' ? value(states.showcase) : value },
    setExporting: value => { states.exporting = value }, setExportProgress: value => { states.progress = value }, setExportNotice: value => { states.notice = value },
    setExportFallback: value => { deps.exportFallback = value; states.fallback = value },
    setExportOptions:value=>{deps.exportOptions={...deps.exportOptions,...value}},
    setDirectorUi: value => { states.directorUi = value }, setDirectorPaused: value => { states.directorPaused = value }, setDirectorClock: value => { states.directorClock = value }, setDirectorOptions: value => { states.directorOptions = value },
  }
  const app = vm.runInNewContext(`(()=>{${appFunctions}\nreturn {startExport,cancelExport,updateDirectorOptions,saveExportFallback}})()`, deps, { filename: 'main-export-functions.cpu.js' })
  return {
    ...app, calls, states, frames, timers, instances, video, audio, deps, files, conversions, originalOptions, originalWorldOptions,
    get captures() { return captures }, get disconnects() { return disconnects }, get restores() { return restores }, get downloads() { return downloads }, get audioCaptureCalls(){return audioCaptureCalls},
    get director() { return director }, get clock() { return clock }, get trackPreferences(){return trackPreferences}, get audioCaptureCalls(){return audioCaptureCalls},get startForCaptureCalls(){return startForCaptureCalls}, get capturePaused(){return capturePaused},
    async prepare() { const pending = app.startExport(); await this.flushFrames(); await pending },
    async flushFrames() { for (let i = 0; i < 5; i++) { const callbacks = [...frames.values()]; frames.clear(); for (const callback of callbacks) callback(); await Promise.resolve() } },
    durationElapsed() { now = (options.duration ?? 5) * 1000 + 1; for (const callback of [...timers.values()]) callback() },
  }
}

test('actual startExport cancellation immediately releases recorder, audio, timers and scene without onstop', async () => {
  const app = appHarness()
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data()
  app.cancelExport()
  assert.equal(app.deps.exportSession.current, null)
  assert.equal(app.states.exporting, false)
  assert.equal(app.timers.size, 0)
  assert.equal(app.disconnects, 1)
  assert.equal(app.video.stops, 1)
  assert.equal(app.audio.stops, 1)
  assert.equal(app.restores, 1)
  assert.equal(app.downloads, 0)
  await recorder.stopped()
  assert.equal(app.downloads, 0)
})

test('actual encoder error immediately cleans up even if stop throws or onstop never arrives', async () => {
  for (const stopThrows of [false, true]) {
    const app = appHarness({ stopThrows })
    await app.prepare()
    assert.doesNotThrow(() => app.instances[0].error())
    assert.equal(app.deps.exportSession.current, null)
    assert.equal(app.restores, 1)
    assert.equal(app.disconnects, 1)
    assert.equal(app.downloads, 0)
    assert.match(app.states.notice, /编码/)
  }
})

test('actual capture, constructor, audio attachment and start failures cannot download and restore once', async () => {
  for (const failure of ['captureThrows', 'constructorThrows', 'audioAddThrows', 'startThrows']) {
    const app = appHarness({ [failure]: true })
    await app.prepare()
    assert.equal(app.deps.exportSession.current, null, failure)
    assert.equal(app.restores, 1, failure)
    assert.equal(app.timers.size, 0, failure)
    assert.equal(app.downloads, 0, failure)
    assert.equal(app.director.enabled, false, failure)
    if (failure !== 'captureThrows') assert.equal(app.disconnects, 1, failure)
  }
})

test('actual scene restoration errors do not skip director, mood or UI cleanup and cannot download', async () => {
  const app = appHarness({ director: true, paused: true, restoreThrows: true, webmOnly: true })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data()
  app.durationElapsed()
  await recorder.stopped()
  assert.equal(app.deps.exportSession.current, null)
  assert.equal(app.downloads, 0)
  assert.equal(app.clock, 28.75)
  assert.equal(app.director.paused, true)
  assert.equal(app.states.directorPaused, true)
  assert.equal(app.calls.includes('clear-mood'), true)
})

test('actual unsupported encoding leaves the scene untouched', async () => {
  const app = appHarness({ unsupported: true })
  await app.prepare()
  assert.equal(app.deps.exportSession.current, null)
  assert.equal(app.frames.size, 0)
  assert.equal(app.captures, 0)
  assert.equal(app.restores, 0)
  assert.equal(app.downloads, 0)
})

test('actual premature recorder stop cannot download a truncated success', async () => {
  const app = appHarness()
  await app.prepare()
  app.instances[0].data()
  await app.instances[0].stopped()
  assert.equal(app.downloads, 0)
  assert.equal(app.deps.exportSession.current, null)
  assert.match(app.states.notice, /提前|中断|失败/)
})

test('actual preparation rejects double starts and cancellation permits a clean next start', async () => {
  const app = appHarness()
  const pending = app.startExport()
  await app.startExport()
  assert.equal(app.frames.size, 1)
  app.cancelExport()
  await pending
  assert.equal(app.frames.size, 0)
  assert.equal(app.captures, 0)
  await app.prepare()
  assert.equal(app.captures, 1)
  app.cancelExport()
  assert.equal(app.restores, 2)
  assert.equal(app.downloads, 0)
})

test('actual existing paused director records from zero and recovers its options, order, pause and clock', async () => {
  const app = appHarness({ director: true, paused: true })
  await app.prepare()
  assert.ok(app.clock < .1, 'recording an existing director must restart at the opening')
  app.cancelExport()
  assert.equal(app.director.enabled, true)
  assert.equal(app.director.paused, true)
  assert.equal(app.clock, 28.75)
  assert.equal(app.director.style, app.originalWorldOptions.style)
  assert.equal(app.director.photoSeconds, 7)
  assert.deepEqual(app.director.presets.map(value => value.id), ['ice', 'warm'])
  assert.equal(app.deps.liveDirector.current.paused, true)
  assert.equal(app.deps.liveDirector.current.clock, 28.75)
  assert.equal(app.calls.some(value => Array.isArray(value) && value[0] === 'director' && value[1] === false), false)
})

test('actual film export uses the latest panel options and photo count while preserving the previous director', async () => {
  for (const duration of [5, 10]) for (const director of [false, true]) {
    const app = appHarness({ director, paused: director, duration, photoCount: 6 })
    app.updateDirectorOptions(previous => ({ ...previous, style: '极光造树', pace: 'normal', photos: true, photoSeconds: 4.5, presets: ['warm', 'ice'] }))
    const latest = app.deps.directorOptionsRef.current
    app.deps.photos = app.deps.photos.slice(0, 1)
    const plan = planFilmExport(duration, latest, app.deps.photos.length)
    await app.prepare()
    assert.equal(app.instances.length, 1, 'real planning must reach the recorder')
    assert.equal(app.director.style, latest.style, 'an enabled director must not override the export panel style')
    assert.equal(app.director.pace, latest.pace, 'use the latest panel pace')
    for (const key of ['openingSeconds', 'orbitSeconds', 'photoSeconds', 'sceneSeconds']) assert.equal(app.director[key], plan.options[key], key)
    assert.deepEqual(Array.from(app.director.presets, preset => preset.id), ['warm', 'ice'])
    assert.equal(app.states.exportMood.duration, plan.duration)
    const firstPhoto = filmTimeline(0, app.director).photoStart / filmPaces[latest.pace]
    assert(firstPhoto < duration, `${duration}s film must show its first photo before recording ends`)
    assert.equal(app.states.directorOptions, latest, 'do not persist the shortened recording options')
    if (duration === 10) {
      app.instances[0].data()
      app.durationElapsed()
      await app.instances[0].stopped()
    } else app.cancelExport()
    assert.equal(app.director.enabled, director)
    assert.equal(app.director.style, director?latest.style:app.originalWorldOptions.style)
    assert.equal(app.director.pace, director?latest.pace:app.originalWorldOptions.pace)
    assert.equal(app.director.photoSeconds,director?latest.photoSeconds:app.originalWorldOptions.photoSeconds)
    assert.deepEqual(Array.from(app.director.presets, preset => preset.id), director?['warm','ice']:['ice','warm'])
    assert.equal(app.clock, 28.75)
    assert.equal(app.states.directorOptions, latest, 'restore the latest panel options, not the recording plan')
    assert.equal(app.deps.directorOptionsRef.current, latest)
  }
})

test('actual non-film exports keep the existing director snapshot without applying panel options or a film plan', async () => {
  for (const content of ['current', 'warm', 'all']) {
    const app = appHarness({ director: true, paused: true, content })
    app.updateDirectorOptions(previous => ({ ...previous, style: '极光造树', pace: 'fast', photos: true, presets: ['warm'] }))
    const latest = app.deps.directorOptionsRef.current
    await app.prepare()
    assert.equal(app.instances.length, 1)
    for (const key of ['style', 'pace', 'photos', 'photoSeconds', 'sceneSeconds']) assert.equal(app.director[key], app.deps.liveDirector.current.options[key], key)
    assert.equal(app.director.openingSeconds, undefined, 'do not shorten the existing director for non-film content')
    assert.equal(app.director.orbitSeconds, undefined)
    assert.deepEqual(Array.from(app.director.presets, preset => preset.id), ['warm'])
    app.cancelExport()
    assert.equal(app.states.directorOptions, latest)
  }
})

test('actual WebM recordings convert to a verified MP4 locally and report transcode progress', async () => {
  let resolveConversion, reportProgress
  const app = appHarness({ webmOnly: true, conversion: (_blob, { onProgress }) => {
    reportProgress = onProgress
    return new Promise(resolve => { resolveConversion = resolve })
  } })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data();app.durationElapsed()
  const stopping = recorder.stopped()
  assert.equal(app.states.exporting, true)
  assert.equal(app.files.length, 0)
  assert.match(app.states.notice, /本机转换/)
  reportProgress(.42)
  app.durationElapsed()
  assert.equal(app.states.progress, .42, 'expired recording timers cannot replace conversion progress with 100%')
  assert.match(app.states.notice, /42%/)
  assert.equal(app.timers.size, 0, 'stop recording timers before waiting for the converter')
  resolveConversion(new Blob([new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109])], { type: 'video/mp4' }))
  await stopping
  assert.equal(app.conversions.length, 1)
  assert.equal(app.conversions[0].blob.type, 'video/webm;codecs=vp9')
  assert.equal(app.files.length, 1)
  assert.match(app.files[0].download, /\.mp4$/)
  assert.equal(app.states.exporting, false)
  assert.equal(app.states.fallback, null)
})

test('conversion cancellation aborts the local worker and does not save a partial file', async () => {
  let conversionSignal
  const app = appHarness({ webmOnly: true, conversion: (_blob, { signal }) => {
    conversionSignal = signal
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true }))
  } })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data();app.durationElapsed()
  const stopping = recorder.stopped()
  assert.ok(conversionSignal, 'the WebM recorder must enter the local conversion phase')
  app.cancelExport()
  await stopping
  assert.equal(conversionSignal.aborted, true)
  assert.equal(app.files.length, 0)
  assert.equal(app.states.exporting, false)
  assert.equal(app.restores, 1)
})

test('conversion failure keeps the original WebM as an explicit user-triggered fallback', async () => {
  const app = appHarness({ webmOnly: true, conversion: async () => { throw new Error('codec unavailable') } })
  await app.prepare()
  app.instances[0].data();app.durationElapsed();await app.instances[0].stopped()
  assert.equal(app.files.length, 0, 'do not silently download a different container')
  assert.equal(app.states.fallback.blob.type, 'video/webm;codecs=vp9')
  assert.match(app.states.fallback.filename, /\.webm$/)
  assert.match(mainSource, /下载原始 WebM/)
  app.saveExportFallback()
  assert.equal(app.files.length, 1)
  assert.equal(app.deps.createdBlob, app.states.fallback.blob)
  assert.match(app.files[0].download, /\.webm$/)
})

test('recording MIME selection prefers native MP4 and always maps containers to honest extensions', () => {
  assert.equal(chooseRecordingMime({ isTypeSupported: mime => mime.startsWith('video/mp4') }), 'video/mp4;codecs=avc1.42E01E,mp4a.40.2')
  assert.equal(chooseRecordingMime({ isTypeSupported: mime => mime.startsWith('video/webm') }), 'video/webm;codecs=vp9')
  assert.equal(extensionForMime('video/mp4;codecs=avc1'), 'mp4')
  assert.equal(extensionForMime('video/webm;codecs=vp8'), 'webm')
  assert.equal(extensionForMime('video/unknown'), null)
})

test('export audio preference is enabled only for recording and passes capture audio to MediaRecorder',async()=>{
  for(const music of [true,false]){
    const app=appHarness({music,initialMusicPlaying:music})
    app.deps.exportOptions.music=music
    await app.prepare()
    assert.equal(app.startForCaptureCalls,music?1:0,'recording starts the interactive track only for an audio export')
    assert.equal(app.instances[0].audioTracks, music ? 1 : 0, 'MediaRecorder receives an audio track only when requested')
    if(music){assert.equal(app.audioCaptureCalls,1,'the music graph is connected to the export stream')}
    else assert.equal(app.audioCaptureCalls,0,'silent exports do not create an audio capture stream')
    app.cancelExport()
  }
})

test('actual successful completion downloads once and late callbacks cannot touch a newer session', async () => {
  const app = appHarness({ director: true })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data()
  app.durationElapsed()
  assert.equal(recorder.stopCalls, 1)
  await recorder.stopped()
  assert.equal(app.downloads, 1)
  assert.equal(app.restores, 1)
  await app.prepare()
  const next = app.deps.exportSession.current
  recorder.error()
  await recorder.stopped()
  assert.equal(app.deps.exportSession.current, next)
  assert.equal(app.downloads, 1)
  app.cancelExport()
})

const sceneSource = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')
test('capture restoration catches a container resize that was ignored while recording or converting', () => {
  const resizeStart = sceneSource.indexOf('  function resize() {')
  const resizeEnd = sceneSource.indexOf('\n  const observer=', resizeStart)
  const captureStart = sceneSource.indexOf('    captureSize(width,height){')
  const captureEnd = sceneSource.indexOf('    setExportMood(', captureStart)
  assert.ok(resizeStart >= 0 && resizeEnd > resizeStart && captureStart >= 0 && captureEnd > captureStart)
  for (const changed of [false, true]) {
    const element = { clientWidth: 1280, clientHeight: 720 }
    const camera = new T.PerspectiveCamera(40, 1280 / 720, .3, 150)
    camera.position.set(1.2, 3.45, 29.5);camera.lookAt(0, .74, 0)
    const renderer = {
      width: 1280, height: 720, ratio: 1,
      getSize(vector) { return vector.set(this.width, this.height) },
      getPixelRatio() { return this.ratio }, setPixelRatio(value) { this.ratio = value },
      setSize(width, height) { this.width = width;this.height = height },
    }
    const bindings = {
      T, createRenderCapture, element, camera, renderer, controls: { target: new T.Vector3(0, .74, 0), update() {} },
      captureActive: false, composer: null, bloom: null, sky: { resize() {} }, vignette: new T.Object3D(),
      pixels: 1, burstWidth: 1, scene: { fog: {} }, lite: true, window: { devicePixelRatio: 1 },
      initialPosition: true, director: { enabled: false }, fitExportTitle() {},
    }
    const api = new Function(...Object.keys(bindings), `${sceneSource.slice(resizeStart, resizeEnd)}\nreturn {resize,${sceneSource.slice(captureStart, captureEnd)}}`)(...Object.values(bindings))
    api.resize()
    const beforePosition = camera.position.clone(), beforeQuaternion = camera.quaternion.clone()
    const restore = api.captureSize(1920, 1080)
    if (changed) { element.clientWidth = 390;element.clientHeight = 844 }
    api.resize()
    assert.equal(renderer.width, 1920, 'ResizeObserver must not alter an active capture')
    restore();restore()
    assert.equal(renderer.width, element.clientWidth, 'restore must synchronize to the latest container width')
    assert.equal(renderer.height, element.clientHeight, 'restore must synchronize to the latest container height')
    assert.equal(camera.aspect, element.clientWidth / element.clientHeight)
    assert.ok(camera.position.distanceTo(beforePosition) < 1e-10, 'restoring size cannot move the saved camera')
    assert.ok(camera.quaternion.angleTo(beforeQuaternion) < 1e-7)
  }
})

const apiStart = sceneSource.indexOf('    getDirectorState()')
const apiEnd = sceneSource.indexOf('    nextDirector()', apiStart)
assert.ok(apiStart >= 0 && apiEnd > apiStart)

test('actual scene director snapshot preserves every runtime option, order and clock independently', () => {
  const deps = { T, onDirectorClock() {}, gallery: { setDirector() {}, setShowcase() {} }, director: { enabled: true, paused: true, style: '产品橱窗', pace: 'slow', photos: false, showName: false, photoSeconds: 6, sceneSeconds: 14, presets: [{ id: 'ice' }, { id: 'warm' }] }, directorClock: 38.5, directorOrder: [1, 0], lastHeroSlot: 4, lastDirectorPreset: 3, directorBurst: .15, filmOpeningTime: 38.5, spread: .25, floating: .75, level: .12, controls: { enabled: false }, mode: 'float', showcase: { enabled: false, seconds: 6 }, pauseBeforeDirector: true, modeBeforeDirector: 'tree', directorRestore: { position: new T.Vector3(1, 2, 3), target: new T.Vector3(0, 1, 0), valid: true } }
  const api = vm.runInNewContext(`({${sceneSource.slice(apiStart, apiEnd)}})`, deps)
  const saved = api.getDirectorState()
  deps.director = { enabled: false, paused: false, presets: [] }
  deps.directorOrder.splice(0, 2, 0, 1)
  deps.directorClock = 0
  deps.spread = 1; deps.floating = 1; deps.level = 1; deps.controls.enabled = true
  assert.equal(typeof api.restoreDirectorState, 'function')
  api.restoreDirectorState(saved)
  assert.equal(deps.director.enabled, true)
  assert.equal(deps.director.paused, true)
  assert.equal(deps.director.photos, false)
  assert.equal(deps.director.showName, false)
  assert.deepEqual(Array.from(deps.director.presets, value => value.id), ['ice', 'warm'])
  assert.deepEqual(Array.from(deps.directorOrder), [1, 0])
  assert.equal(deps.directorClock, 38.5)
  assert.equal(deps.spread, .25)
  assert.equal(deps.floating, .75)
  assert.equal(deps.level, .12)
  assert.equal(deps.controls.enabled, false)
})
