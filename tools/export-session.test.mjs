import test from 'node:test'
import assert from 'node:assert/strict'
import { createExportSession, createRenderCapture, waitForFrames } from '../src/export-session.js'

test('export completion releases each resource and restores the scene once', () => {
  const calls = []
  const session = createExportSession({ clearTimer: id => calls.push(`timer:${id}`) })
  const track = { stop: () => calls.push('track') }
  session.trackStream({ getTracks: () => [track] })
  session.trackStream({ getTracks: () => [track] })
  session.trackRelease(() => calls.push('audio'))
  session.trackRelease(() => calls.push('scene'))
  session.trackTimer(7)
  assert.equal(session.finish(), true)
  assert.equal(session.finish(), false)
  assert.deepEqual(calls, ['timer:7', 'track', 'scene', 'audio'])
  assert.equal(session.finished, true)
})

test('cancelled and failed sessions clean up without allowing a download', () => {
  for (const reason of ['cancel', 'fail']) {
    let restored = 0
    const session = createExportSession()
    session.trackRelease(() => restored++)
    session[reason]()
    assert.equal(session.finish(), false)
    assert.equal(restored, 1)
  }
})

test('one cleanup error cannot prevent tracks and scene restoration', () => {
  let restored = 0
  const errors = []
  const session = createExportSession({ onError: error => errors.push(error.message) })
  session.trackStream({ getTracks: () => [{ stop() { throw new Error('ended') } }] })
  session.trackRelease(() => restored++)
  session.trackRelease(() => { throw new Error('disconnected') })
  session.finish()
  assert.equal(restored, 1)
  assert.deepEqual(errors, ['ended', 'disconnected'])
})

test('resources acquired after cancellation are released immediately', () => {
  const session = createExportSession()
  session.cancel()
  session.finish()
  const calls = []
  session.trackStream({ getTracks: () => [{ stop: () => calls.push('track') }] })
  session.trackRelease(() => calls.push('release'))
  assert.deepEqual(calls, ['track', 'release'])
})

test('registering the same resource again after completion never releases it twice', () => {
  const calls = []
  const session = createExportSession({ clearTimer: id => calls.push(`timer:${id}`) })
  const track = { stop: () => calls.push('track') }
  const stream = { getTracks: () => [track] }
  const restore = () => calls.push('restore')
  session.trackStream(stream)
  session.trackRelease(restore)
  session.trackTimer(7)
  session.finish()
  session.trackStream(stream)
  session.trackRelease(restore)
  session.trackTimer(7)
  assert.deepEqual(calls, ['timer:7', 'track', 'restore'])
})

test('animation frames and intervals can share a numeric ID without losing cleanup', () => {
  const calls = []
  const session = createExportSession()
  session.trackTimer(1, id => calls.push(`frame:${id}`))
  session.trackTimer(1, id => calls.push(`interval:${id}`))
  session.finish()
  assert.deepEqual(calls, ['frame:1', 'interval:1'])
})

test('a cleanup error forbids successful completion but still runs every release', () => {
  const session = createExportSession()
  let restored = false
  session.trackRelease(() => { restored = true })
  session.trackRelease(() => { throw new Error('restore failed') })
  assert.equal(session.finish(), false)
  assert.equal(session.failed, true)
  assert.equal(restored, true)
})

test('audio capture owns its stream even when disconnect fails before stopping tracks', () => {
  const session = createExportSession()
  let disconnects = 0, stops = 0
  const capture = {
    stream: { getTracks: () => [{ stop: () => stops++ }] },
    disconnect() { disconnects++; throw new Error('already disconnected') },
  }
  session.trackAudioCapture(capture)
  session.trackAudioCapture(capture)
  assert.equal(session.finish(), false)
  session.trackAudioCapture(capture)
  assert.equal(disconnects, 1)
  assert.equal(stops, 1)
})

test('a successful audio disconnect does not stop ended audio tracks again', () => {
  let stops = 0
  const track = { readyState: 'live', stop() { stops++; this.readyState = 'ended' } }
  const session = createExportSession()
  session.trackAudioCapture({
    stream: { getTracks: () => [track] },
    disconnect() { track.stop() },
  })
  assert.equal(session.finish(), true)
  assert.equal(stops, 1)
})

test('a cancelled preparation frame releases its outstanding callback', async () => {
  const callbacks = new Map(), calls = []
  const session = createExportSession()
  let nextId = 0
  const wait = waitForFrames(session, callback => {
    const id = ++nextId
    callbacks.set(id, callback)
    return id
  }, id => { if (callbacks.has(id)) calls.push(id); callbacks.delete(id) }, 2)
  const first = callbacks.get(1)
  callbacks.delete(1)
  first()
  assert.equal(callbacks.has(2), true)
  session.cancel()
  session.finish()
  await wait
  assert.deepEqual(calls, [2])
  assert.equal(callbacks.size, 0)
})

test('scene restoration continues when restoring one composer property throws', () => {
  const calls = []
  const camera = { aspect: 1.5, view: null, position: { clone: () => ({ copy() {} }), copy() {} }, quaternion: { clone: () => ({ copy() {} }), copy() {} }, zoom: 1, clearViewOffset() { calls.push('camera-clear') }, lookAt() {}, updateProjectionMatrix() { calls.push('camera-projection') } }
  const controls = { target: { clone: () => ({}), copy() { calls.push('controls-target') } }, update() { calls.push('controls-update') } }
  const renderer = { ratio: 1.5, getPixelRatio() { return this.ratio }, setPixelRatio(value) { calls.push(`renderer-ratio:${value}`); this.ratio = value }, setSize(width, height) { calls.push(`renderer-size:${width}x${height}`) } }
  const composer = { ratio: 1.5, setPixelRatio(value) { calls.push(`composer-ratio:${value}`); this.ratio = value; if (value === 1.5) throw new Error('composer restore failed') }, setSize(width, height) { calls.push(`composer-size:${width}x${height}`) } }
  const bloom = { strength: .5, radius: .8 }
  const session = createExportSession()
  const restore = createRenderCapture({ width: 1200, height: 800, camera, controls, renderer, composer, bloom, sky: { resize(width, height) { calls.push(`sky-size:${width}x${height}`) } }, fitCamera() { calls.push('camera-fit') } })(1920, 1080)
  session.trackRelease(restore)
  assert.equal(session.finish(), false)
  assert.equal(camera.aspect, 1.5)
  assert.equal(bloom.strength, .5)
  assert.equal(bloom.radius, .8)
  assert.equal(calls.includes('renderer-size:1200x800'), true)
  assert.equal(calls.includes('sky-size:1200x800'), true)
  assert.equal(calls.includes('camera-clear'), true)
})

test('scene render capture restores view, camera, renderer and composer exactly once', () => {
  const calls = []
  const session = createExportSession()
  const camera = {
    aspect: 1.5, view: { fullWidth: 1200, fullHeight: 800, offsetX: 8, offsetY: 2, width: 1192, height: 798 },
    clearViewOffset() { calls.push('camera-clear'); this.view = null },
    setViewOffset(...value) { calls.push(['camera-view', ...value]); this.view = { fullWidth: value[0], fullHeight: value[1], offsetX: value[2], offsetY: value[3], width: value[4], height: value[5] } },
    position: { clone() { return { copy() {} } }, copy() {} },
    quaternion: { clone() { return { copy() {} } }, copy() {} },
    zoom: 1,
    lookAt(target) { calls.push(['camera-look', target.x, target.y, target.z]) },
    updateProjectionMatrix() { calls.push('camera-projection') },
  }
  const controls = {
    target: { x: 1, y: 2, z: 3, clone() { return { x: this.x, y: this.y, z: this.z } }, copy(value) { this.x = value.x; this.y = value.y; this.z = value.z } },
    autoRotate: true, autoRotateSpeed: .2,
    update() { calls.push('controls-update') },
  }
  const renderer = { ratio: 1.5, getPixelRatio() { return this.ratio }, setPixelRatio(value) { calls.push(['renderer-ratio', value]); this.ratio = value }, setSize(...value) { calls.push(['renderer-size', ...value]) } }
  const composer = { ratio: 1.5, renderToScreen: true, setPixelRatio(value) { calls.push(['composer-ratio', value]); this.ratio = value }, setSize(...value) { calls.push(['composer-size', ...value]) } }
  const bloom = { strength: .5, radius: .8 }
  let skySize
  const capture = createRenderCapture({ width: 1200, height: 800, camera, controls, renderer, composer, bloom, sky: { resize(...value) { skySize = value } }, fitCamera: () => calls.push('fit-camera') })
  const restore = capture(1920, 1080)
  session.trackRelease(restore)
  assert.equal(camera.aspect, 1920 / 1080)
  assert.deepEqual(calls, [['renderer-ratio', 1], ['composer-ratio', 1], ['renderer-size', 1920, 1080, false], ['composer-size', 1920, 1080], 'camera-clear', 'fit-camera'])
  session.finish()
  session.trackRelease(restore)
  assert.equal(camera.aspect, 1.5)
  assert.deepEqual(camera.view, { fullWidth: 1200, fullHeight: 800, offsetX: 8, offsetY: 2, width: 1192, height: 798 })
  assert.equal(renderer.ratio, 1.5)
  assert.equal(composer.ratio, 1.5)
  assert.equal(composer.renderToScreen, true)
  assert.deepEqual(skySize, [1200, 800])
  assert.equal(camera.aspect, 1.5)
  assert.equal(controls.target.x, 1)
  assert.equal(controls.target.y, 2)
  assert.equal(controls.target.z, 3)
  assert.equal(controls.autoRotate, true)
  assert.equal(controls.autoRotateSpeed, .2)
  assert.equal(bloom.strength, .5)
  assert.equal(bloom.radius, .8)
  assert.equal(calls.filter(call => call === 'fit-camera').length, 2)
})
