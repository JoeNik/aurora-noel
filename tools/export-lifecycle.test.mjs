import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import * as T from 'three'
import { createExportSession, waitForFrames } from '../src/export-session.js'

// Execute the actual app functions with CPU-only adapters at browser boundaries.
// These tests do not encode, play audio, or claim that a browser produced a video.
const mainSource = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
const mainStart = mainSource.indexOf('  async function startExport()')
const mainEnd = mainSource.indexOf('  function startDirector()', mainStart)
assert.ok(mainStart >= 0 && mainEnd > mainStart)
const appFunctions = mainSource.slice(mainStart, mainEnd)

function appHarness(options = {}) {
  const calls = [], frames = new Map(), timers = new Map(), instances = []
  let id = 0, now = 0, captures = 0, disconnects = 0, restores = 0, downloads = 0
  const ref = current => ({ current })
  const presets = [{ id: 'warm', settings: { glow: .5 } }, { id: 'ice', settings: { glow: .7 } }]
  const originalOptions = { style: '星河梦境', pace: 'slow', photoSeconds: 7, sceneSeconds: 16, photos: false, shuffle: true, presets: ['ice', 'warm'] }
  const originalWorldOptions = { ...originalOptions, enabled: !!options.director, paused: !!options.paused, presets: [presets[1], presets[0]] }
  let director = { ...originalWorldOptions }, clock = 28.75
  const states = { settings: { glow: .3 }, showcase: { enabled: true, seconds: 8 }, exporting: false, notice: '', progress: 0, directorUi: !!options.director, directorPaused: !!options.paused, directorClock: clock, directorOptions: originalOptions }
  const video = { readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended' } }
  const audio = { readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended' } }
  const tracks = [video]
  const stream = { getTracks: () => tracks.slice(), addTrack(track) { if (options.audioAddThrows) throw new Error('audio add failed'); tracks.push(track) } }
  const audioCapture = { stream: { getTracks: () => [audio], getAudioTracks: () => [audio] }, disconnect() { disconnects++; if (options.disconnectThrows) throw new Error('audio disconnect failed'); audio.stop() } }
  const canvas = { captureStream() { captures++; if (options.captureThrows) throw new Error('capture failed'); return stream } }
  const world = {
    getDirectorState() { return { enabled: director.enabled, paused: !!director.paused, clock, options: { ...director }, presets: director.presets?.slice(), order: [1, 0] } },
    restoreDirectorState(state) { calls.push('restore-director'); director = { ...state.options }; clock = state.clock },
    captureSize(width, height) { calls.push(['capture-size', width, height]); return () => { restores++; calls.push('restore-size'); if (options.restoreThrows) throw new Error('restore size failed') } },
    setDirector(value) { calls.push(['director', value.enabled]); if (value.enabled && !director.enabled) clock = 0; director = { ...director, ...value } },
    restoreDirectorClock(value) { clock = value },
    pauseDirector(value) { director.paused = value },
    setExportMood() { calls.push('mood') },
    clearExportMood() { calls.push('clear-mood') },
    config(value) { calls.push('config'); states.worldConfig = value },
    setShowcase(value) { calls.push('showcase'); states.worldShowcase = value },
  }
  class RecorderAdapter {
    static isTypeSupported() { return !options.unsupported }
    constructor() { if (options.constructorThrows) throw new Error('constructor failed'); this.state = 'inactive'; this.stopCalls = 0; instances.push(this) }
    start(chunkMs) { assert.equal(chunkMs, 250); if (options.startThrows) throw new Error('start failed'); this.state = 'recording' }
    stop() { this.stopCalls++; if (options.stopThrows) throw new Error('stop failed'); this.state = 'inactive' }
    data() { this.ondataavailable?.({ data: new Blob(['x'.repeat(2048)]) }) }
    stopped() { this.state = 'inactive'; this.onstop?.() }
    error() { this.onerror?.({ error: new Error('encoder failed') }) }
  }
  const deps = {
    createExportSession, waitForFrames, MediaRecorder: RecorderAdapter, Blob,
    view: ref({ clientWidth: 800, clientHeight: 600, querySelector: () => canvas }), world: ref(world),
    recorder: ref(null), exportTimer: ref(null), presetTimer: ref(null), exportStarted: ref(0), exportRestore: ref(null), exportCancelled: ref(false), exportAudio: ref(null), exportSession: ref(null), exportFinish: ref(null),
    settings: states.settings, showcase: states.showcase, directorUi: states.directorUi, directorPaused: states.directorPaused, directorClock: states.directorClock, directorOptions: originalOptions,
    liveDirector: ref({ enabled: !!options.director, paused: !!options.paused, options: originalOptions, clock }),
    directorOptionsRef: ref(originalOptions), lastTitleScene: ref(2), lastTitleStage: ref('playing'),
    filmTimeline: (value, config) => ({ sceneIndex: Math.floor(value / config.sceneSeconds), stage: value < 4.2 ? 'opening' : 'playing' }),
    presets, exportOptions: { aspect: 'landscape', fps: 30, duration: 5, content: options.content || 'film', music: true },
    displayName: 'Test', displayMessage: 'Test message', devicePixelRatio: 1,
    sound: { captureTrack: () => audioCapture },
    console: { error: (...args) => calls.push(['error', ...args]) },
    Date: class extends Date { static now() { return now } },
    requestAnimationFrame(callback) { const next = ++id; frames.set(next, callback); return next },
    cancelAnimationFrame(value) { frames.delete(value) },
    setInterval(callback) { const next = ++id; timers.set(next, callback); return next },
    clearInterval(value) { timers.delete(value) },
    setTimeout(callback) { const next = ++id; timers.set(next, callback); return next },
    clearTimeout(value) { timers.delete(value) },
    URL: { createObjectURL: () => 'blob:cpu-test', revokeObjectURL() {} },
    document: { body: { append() {} }, createElement: () => ({ click() { downloads++ }, remove() {} }) },
    setSettings: value => { states.settings = typeof value === 'function' ? value(states.settings) : value },
    setShowcase: value => { states.showcase = typeof value === 'function' ? value(states.showcase) : value },
    setExporting: value => { states.exporting = value }, setExportProgress: value => { states.progress = value }, setExportNotice: value => { states.notice = value },
    setDirectorUi: value => { states.directorUi = value }, setDirectorPaused: value => { states.directorPaused = value }, setDirectorClock: value => { states.directorClock = value },
    setDirectorOptions: value => { states.directorOptions = value },
  }
  const app = vm.runInNewContext(`(()=>{${appFunctions}\nreturn {startExport,cancelExport}})()`, deps, { filename: 'main-export-functions.cpu.js' })
  return {
    ...app, calls, states, frames, timers, instances, video, audio, deps, originalOptions, originalWorldOptions,
    get captures() { return captures }, get disconnects() { return disconnects }, get restores() { return restores }, get downloads() { return downloads },
    get director() { return director }, get clock() { return clock },
    async prepare() { const pending = app.startExport(); await this.flushFrames(); await pending },
    async flushFrames() { for (let i = 0; i < 5; i++) { const callbacks = [...frames.values()]; frames.clear(); for (const callback of callbacks) callback(); await Promise.resolve() } },
    durationElapsed() { now = 5001; for (const callback of [...timers.values()]) callback() },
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
  recorder.stopped()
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
  const app = appHarness({ director: true, paused: true, restoreThrows: true })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data()
  app.durationElapsed()
  recorder.stopped()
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
  app.instances[0].stopped()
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

test('actual successful completion downloads once and late callbacks cannot touch a newer session', async () => {
  const app = appHarness({ director: true })
  await app.prepare()
  const recorder = app.instances[0]
  recorder.data()
  app.durationElapsed()
  assert.equal(recorder.stopCalls, 1)
  recorder.stopped()
  assert.equal(app.downloads, 1)
  assert.equal(app.restores, 1)
  await app.prepare()
  const next = app.deps.exportSession.current
  recorder.error()
  recorder.stopped()
  assert.equal(app.deps.exportSession.current, next)
  assert.equal(app.downloads, 1)
  app.cancelExport()
})

const sceneSource = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')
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
