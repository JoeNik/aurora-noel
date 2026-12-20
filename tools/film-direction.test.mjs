import test from 'node:test'
import assert from 'node:assert/strict'
import * as directionModule from '../src/film-direction.js'
const { filmDirection, filmDirectionStyles } = directionModule
import { filmTimeline } from '../src/film-timeline.js'
import { filmPose } from '../src/film-choreography.js'

const finiteValues = value => {
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(finiteValues)
  if (value && typeof value === 'object') return Object.values(value).every(finiteValues)
  return true
}
const close = (a, b, epsilon = 1e-9) => Math.abs(a - b) <= epsilon

const options = { sceneSeconds: 10, photoSeconds: 4, pace: 'normal' }

test('exposes the five non-Aurora direction styles with distinct signatures', () => {
  assert.deepEqual(filmDirectionStyles, ['温柔慢镜', '经典环绕', '产品橱窗', '动感快切', '星河梦境'])
  const directions = filmDirectionStyles.map(style => filmDirection(style, 2.75, options))
  assert.equal(new Set(directions.map(direction => direction.signature)).size, filmDirectionStyles.length)
  assert.equal(new Set(directions.map(direction => JSON.stringify(direction.camera))).size, filmDirectionStyles.length)
})

test('film looks keep independent movement and color signatures at one shared paused clock', () => {
  const sampleClock=7.2
  const directions=filmDirectionStyles.map(style=>filmDirection(style,sampleClock,options))
  assert.equal(new Set(directions.map(direction=>direction.signature)).size,5)
  assert.equal(new Set(directions.map(direction=>direction.scene.kind)).size,5)
  assert.equal(new Set(directions.map(direction=>direction.scene.palette.primary)).size,5)
  assert.ok(directions.find(direction=>direction.style==='经典环绕').scene.space.radius<20,'the classic track is kept close enough to remain in the camera field')
  const cameras=directions.map(direction=>JSON.stringify(direction.camera))
  assert.equal(new Set(cameras).size,5,'each preset gives a different composition at the same timestamp')
  const poses=filmDirectionStyles.map(style=>filmPose(style,0,sampleClock,16/9,1,0,1,720,3,{},[1,1.5,2]))
  assert.equal(new Set(poses.map(pose=>pose.signature)).size,5)
  assert.equal(new Set(poses.map(pose=>pose.depth)).size,5,'photo depth reinforces the scene profile')
  assert.equal(new Set(poses.map(pose=>pose.hold)).size,5,'photo hold rhythm reinforces the scene profile')
})

test('returns the same fully deterministic sample for the same clock and options', () => {
  const first = filmDirection('经典环绕', 3.125, { ...options, pace: 'fast' })
  const second = filmDirection('经典环绕', 3.125, { ...options, pace: 'fast' })
  assert.deepEqual(first, second)
})

test('direction consumes the shared logical clock without applying pace twice', () => {
  const expected = filmDirection('动感快切', 6.7, options)
  for (const pace of ['slow', 'normal', 'fast', 'extreme']) {
    assert.deepEqual(filmDirection('动感快切', 6.7, { ...options, pace }), expected)
  }
})

test('photo rhythm uses the same post-opening phase as the gallery timeline', () => {
  for (const pace of ['slow', 'normal', 'fast', 'extreme']) {
    const configured = { ...options, pace }
    for (const clock of [0, 4.2, 5.2, 8.2, 19.9]) {
      const sample = filmDirection('产品橱窗', clock, configured)
      assert(close(sample.photos.phase, filmTimeline(clock, configured).photoPhase))
    }
  }
})

test('periodic camera, particle, and tree values meet at the scene boundary', () => {
  for (const style of filmDirectionStyles) {
    const start = filmDirection(style, 4.2, options)
    const end = filmDirection(style, 4.2 + options.sceneSeconds, options)
    for (const group of ['camera', 'particle', 'tree']) assert.deepEqual(end[group], start[group], `${style} ${group}`)
  }
})

test('photo phase and photo rhythm meet at the photo boundary', () => {
  for (const style of filmDirectionStyles) {
    const start = filmDirection(style, 4.2, options)
    const end = filmDirection(style, 4.2 + options.photoSeconds, options)
    assert(close(end.photos.phase, 0))
    for (const field of ['hold', 'beat', 'lead', 'trail']) assert(close(end.photos[field], start.photos[field]), `${style} ${field}`)
  }
})

test('repeating the same clock naturally pauses without a pause flag', () => {
  const pausedA = filmDirection('星河梦境', 5.5, { ...options, pace: 'extreme' })
  const pausedB = filmDirection('星河梦境', 5.5, { ...options, pace: 'extreme' })
  assert.deepEqual(pausedA, pausedB)
})

test('style profiles produce visibly different camera travel, light pulses, and tree motion', () => {
  const start = Object.fromEntries(filmDirectionStyles.map(style => [style, filmDirection(style, 4.2, options)]))
  const middle = Object.fromEntries(filmDirectionStyles.map(style => [style, filmDirection(style, 9.2, options)]))
  const spread = Object.fromEntries(filmDirectionStyles.map(style => [style, filmDirection(style, 5.2, options)]))

  const cameraTravel = style => Math.hypot(
    middle[style].camera.x - start[style].camera.x,
    middle[style].camera.y - start[style].camera.y,
    middle[style].camera.z - start[style].camera.z,
  )
  assert(cameraTravel('经典环绕') > 45, 'classic orbit must move around the tree, not only change settings labels')
  assert(cameraTravel('温柔慢镜') > 2, 'gentle style must make a deliberate, slow camera push')
  assert(cameraTravel('产品橱窗') > .4 && cameraTravel('产品橱窗') < 4, 'product style must keep a restrained lateral parallax')
  assert(cameraTravel('动感快切') > 6, 'kinetic style must travel between distinct shot compositions')
  assert(cameraTravel('星河梦境') > 2, 'dream style must rise and drift visibly')

  assert(middle['经典环绕'].particle.orbit !== start['经典环绕'].particle.orbit)
  assert(spread['动感快切'].particle.burst > spread['产品橱窗'].particle.burst * 4)
  assert(Math.abs(middle['星河梦境'].camera.roll) < .1)
  assert(Math.abs(middle['星河梦境'].particle.drift) < .2)
  assert(Math.abs(middle['星河梦境'].tree.float) < .2)
})

test('kinetic camera holds a shot then cuts at its boundary instead of panning between shots', () => {
  const camera = clock => filmDirection('动感快切', clock, options).camera
  const position = value => [value.x, value.y, value.z]
  assert.deepEqual(position(camera(4.2 + 1.6)), position(camera(4.2 + .4)), 'the composition holds until the cut')
  const before = camera(4.2 + 2 - 1 / 120), after = camera(4.2 + 2 + 1 / 120)
  assert(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) > 6, 'adjacent frames cross distinct camera compositions at the cut')
})

test('photo lead, trail and beat each change the actual transition phase without moving boundaries', () => {
  const remap = directionModule.filmPhotoPhase, rhythm = { hold: .65, lead: .2, trail: .2, beat: .2 }
  assert.notEqual(remap(.05, rhythm), remap(.05, { ...rhythm, lead: .9 }), 'lead controls the arrival window')
  assert.notEqual(remap(.95, rhythm), remap(.95, { ...rhythm, trail: .9 }), 'trail controls the return window')
  assert.notEqual(remap(.04, rhythm), remap(.04, { ...rhythm, beat: .9 }), 'beat changes acceleration inside a transition')
  for (const phase of [0, 1]) assert.equal(remap(phase, rhythm), phase)
})

test('photo timing keeps exact boundaries while giving each style a distinct readable hold', () => {
  assert.equal(typeof directionModule.filmPhotoPhase, 'function')
  const remap = directionModule.filmPhotoPhase
  const product = filmDirection('产品橱窗', 6.7, options).photos
  const kinetic = filmDirection('动感快切', 6.7, options).photos
  for (const rhythm of [product, kinetic]) {
    assert.equal(remap(0, rhythm), 0)
    assert.equal(remap(1, rhythm), 1)
    let previous = 0
    for (let step = 0; step <= 100; step++) {
      const phase = remap(step / 100, rhythm)
      assert(phase >= previous && phase >= 0 && phase <= 1)
      previous = phase
    }
  }
  assert.notEqual(remap(.1, product), remap(.1, kinetic))
})

test('reduced motion keeps the camera and tree steady across logical time', () => {
  for (const style of filmDirectionStyles) {
    const first = filmDirection(style, 5, { ...options, reduce: true })
    const later = filmDirection(style, 9.5, { ...options, reduce: true })
    assert.deepEqual(first.camera, later.camera)
    assert.deepEqual(first.tree, later.tree)
  }
})

test('empty and unknown styles fall back to the gentle slow-motion profile', () => {
  const expected = filmDirection('温柔慢镜', 2.4, options)
  assert.deepEqual(filmDirection('', 2.4, options), expected)
  assert.deepEqual(filmDirection('不存在的导演', 2.4, options), expected)
  assert.deepEqual(filmDirection(null, 2.4, options), expected)
})

const sceneAt = (style, clock, settings = {}) => {
  const scene = filmDirection(style, clock, { ...options, ...settings }).scene
  assert(scene && typeof scene === 'object', `${style} must describe real scene elements`)
  return scene
}

test('five styles describe distinct peripheral scene elements rather than only camera settings', () => {
  const kinds = ['candle-dust', 'orbit-lights', 'showcase-rim', 'rhythm-flashes', 'warm-constellations']
  const scenes = filmDirectionStyles.map(style => sceneAt(style, 6.7))
  assert.deepEqual(scenes.map(scene => scene.kind), kinds)
  assert.equal(new Set(scenes.map(scene => scene.signature)).size, 5)
  for (const scene of scenes) {
    assert.match(scene.signature, /\S/)
    for (const color of Object.values(scene.palette)) assert.match(color, /^#[\da-f]{6}$/i)
    assert(scene.space.radius >= 14, 'the atmosphere lives outside the tree and photo ring')
    assert(scene.space.depth > 0 && scene.space.height > 0)
    for (const key of ['phase', 'angle', 'lift', 'glow']) assert(Number.isFinite(scene.motion[key]), key)
  }
  assert.equal(scenes[4].palette.primary, '#fff4dc', 'dream stars stay warm white')
})

test('scene descriptors resample exactly after arbitrary seeks and ignore pause flags', () => {
  for (const style of filmDirectionStyles) {
    const expected = sceneAt(style, 7.125)
    for (const clock of [100, 0, 4.2, 18.5]) sceneAt(style, clock)
    assert.deepEqual(sceneAt(style, 7.125, { paused: true }), expected)
    assert.notDeepEqual(sceneAt(style, 5.2), sceneAt(style, 8.2), `${style} has clock-driven motion`)
    assert.deepEqual(sceneAt(style, 4.2), sceneAt(style, 14.2), `${style} loops without drift`)
  }
})

test('reduced scene descriptors are fixed even when logical time advances or seeks', () => {
  for (const style of filmDirectionStyles) {
    const expected = sceneAt(style, 0, { reduce: true })
    for (const clock of [3.2, 5, 9.5, 1000]) assert.deepEqual(sceneAt(style, clock, { reduce: true }), expected)
    assert.equal(expected.motion.phase, 0)
    assert.equal(expected.motion.angle, 0)
    assert.equal(expected.motion.lift, 0)
  }
})

test('Aurora keeps its dedicated opening and never receives generic atmosphere', () => {
  for (const clock of [0, 5, 12, 30]) {
    assert.equal(filmDirection('极光造树', clock, { ...options, style: '极光造树' }).scene, null)
  }
  assert.deepEqual(sceneAt('unknown', 6.2), sceneAt('温柔慢镜', 6.2))
})

test('kinetic flashes accent the five held camera shots instead of washing the whole scene', () => {
  const peak = sceneAt('动感快切', 4.2).motion.flash
  const between = sceneAt('动感快切', 5.2).motion.flash
  assert(peak > between + .25, 'the local flash has a short distinct beat')
  assert.equal(sceneAt('动感快切', 6.2).motion.flash, peak, 'the next camera cut gets the next accent')
})

test('scene values do not expose mutable profile palette or spatial parameters', () => {
  const expected = sceneAt('经典环绕', 6.2), changed = sceneAt('经典环绕', 6.2)
  changed.palette.primary = '#000000'
  changed.space.radius = 1
  changed.motion.glow = 0
  assert.deepEqual(sceneAt('经典环绕', 6.2), expected)
})

test('all returned numeric values remain finite for configured and malformed inputs', () => {
  for (const style of [...filmDirectionStyles, '', 'unknown']) {
    for (const clock of [0, -1, 1.25, Number.NaN, Number.POSITIVE_INFINITY]) {
      const direction = filmDirection(style, clock, {
        pace: 'not-a-pace',
        sceneSeconds: Number.POSITIVE_INFINITY,
        photoSeconds: Number.NaN,
      })
      assert(finiteValues(direction), `${style} at ${clock}`)
    }
  }
})
