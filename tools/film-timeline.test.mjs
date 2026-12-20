import test from 'node:test'
import assert from 'node:assert/strict'
import { filmTimeline, advanceFilmClock, seekFilmClock, filmPaces } from '../src/film-timeline.js'

test('the opening establishes the tree before photographs arrive', () => {
  assert.equal(filmTimeline(0, {}).stage, 'opening')
  assert.equal(filmTimeline(2, {}).photosVisible, false)
  assert.equal(filmTimeline(4.5, {}).photosVisible, true)
})

test('pausing freezes the one clock used by environment, titles and cards', () => {
  assert.equal(advanceFilmClock(8, 1, { paused: true }), 8)
  assert.equal(advanceFilmClock(8, 1, { pace: 'normal' }), 9)
  assert.equal(advanceFilmClock(8, 1, { pace: 'fast' }), 9.45)
  assert.equal(advanceFilmClock(8, 1, { pace: 'slow' }), 8.7)
})

test('changing pace cannot change the already elapsed shot phase', () => {
  const a = filmTimeline(8, { pace: 'slow', photoSeconds: 4, sceneSeconds: 10 })
  const b = filmTimeline(8, { pace: 'fast', photoSeconds: 4, sceneSeconds: 10 })
  assert.equal(a.photoPhase, b.photoPhase)
  assert.equal(a.scenePhase, b.scenePhase)
})

test('photo cadence honors the configured duration independently of scene duration', () => {
  const options = { photoSeconds: 1, sceneSeconds: 10 }
  assert.equal(filmTimeline(4.7, options).photoSeconds, 1)
  assert.equal(filmTimeline(5.2, options).photoIndex, 1)
})

test('next and previous seek to exact scene boundaries using the same clock', () => {
  const options = { sceneSeconds: 10 }
  const next = seekFilmClock(6, 1, options)
  assert.equal(filmTimeline(next, options).sceneIndex, 1)
  assert.equal(filmTimeline(next, options).scenePhase, 0)
  assert.equal(filmTimeline(seekFilmClock(next, -1, options), options).sceneIndex, 0)
  assert.equal(seekFilmClock(0, -1, options), 0)
  assert.equal(seekFilmClock(2, 1, options), 4.2)
  assert.equal(seekFilmClock(15, -1, options), 4.2)
  assert.equal(seekFilmClock(5, -1, options), 0)
})

test('each photo has a single continuous entrance, hold, and departure', () => {
  const options = { photoSeconds: 4, sceneSeconds: 10 }
  let previous = -1
  for (let t = 4.2; t < 8.19; t += .01) {
    const state = filmTimeline(t, options)
    assert(state.photoPhase >= previous - 1e-8)
    previous = state.photoPhase
  }
  assert.equal(filmTimeline(8.21, options).photoIndex, 1)
})

test('aurora shares its longer construction, photo start and configured cadence with scene navigation',()=>{
  const options={style:'极光造树',photoSeconds:1,sceneSeconds:6}
  assert.equal(filmTimeline(5,options).stage,'opening')
  assert.equal(filmTimeline(8,options).photosVisible,false)
  assert.equal(filmTimeline(10.9,options).photoIndex,0)
  assert.ok(Math.abs(filmTimeline(11.9,options).photoPhase-.1)<1e-8)
  assert.equal(filmTimeline(11.9,options).photoIndex,1)
  assert.equal(seekFilmClock(2,1,options),7.2)
  assert.equal(seekFilmClock(9,1,options),13.2)
  assert.equal(seekFilmClock(13.2,-1,options),7.2)
})

test('photo sequence yields one ordered photo at a time and wraps only after the final full cycle', () => {
  const options = { style: '温柔慢镜', photos: true, photoSeconds: 6, photoCount: 3 }
  const states = [0, 6, 12, 18].map(offset => filmTimeline(4.2 + offset, options))
  assert.deepEqual(states.map(state => state.photoIndex), [0, 1, 2, 0])
  assert.deepEqual(states.map(state => state.photoCycle), [0, 0, 0, 1])
  assert.deepEqual(states.map(state => state.visiblePhotoIndex), [0, 1, 2, 0])
  assert.deepEqual(states.map(state => state.photoPhase), [0, 0, 0, 0])
})

test('film timeline exposes only one current photo and a deterministic per-photo entrance seed', () => {
  const options = { style: '星河梦境', photos: true, photoSeconds: 6, photoCount: 5 }
  const first = filmTimeline(4.2 + 2.3, options)
  const repeated = filmTimeline(4.2 + 2.3, options)
  assert.deepEqual(first.visiblePhotoIndices, [first.photoIndex])
  assert.equal(first.visiblePhotoIndex, first.photoIndex)
  assert.equal(first.entranceSeed, repeated.entranceSeed)
  assert.equal(first.entranceVariant, repeated.entranceVariant)
  assert.equal(first.entranceRoll, repeated.entranceRoll)
  assert.notEqual(first.entranceSeed, filmTimeline(4.2 + 2.3 + 30, options).entranceSeed)
  assert.notEqual(first.entranceRoll, filmTimeline(4.2 + 2.3 + 30, options).entranceRoll)
})

test('disabled photos and the Aurora build/orbit opening never claim a visible photo', () => {
  const disabled = filmTimeline(30, { style: '经典环绕', photos: false, photoCount: 4 })
  const auroraBuild = filmTimeline(6, { style: '极光造树', photos: true, photoCount: 4 })
  const auroraOrbit = filmTimeline(8, { style: '极光造树', photos: true, photoCount: 4 })
  assert.equal(disabled.visiblePhotoIndex, null)
  assert.deepEqual(disabled.visiblePhotoIndices, [])
  assert.equal(auroraBuild.visiblePhotoIndex, null)
  assert.equal(auroraOrbit.visiblePhotoIndex, null)
})

test('empty albums never expose a visible index and raw-index callers stay compatible',()=>{
  assert.deepEqual(filmTimeline(30,{photoCount:0}).visiblePhotoIndices,[])
  assert.equal(filmTimeline(30,{photoCount:0}).visiblePhotoIndex,null)
  assert.equal(filmTimeline(30,{photoSeconds:4}).photoIndex,6)
})

test('all supported speeds advance forward without multiplying the timeline twice', () => {
  for (const pace of Object.keys(filmPaces)) {
    const clock = advanceFilmClock(0, 2, { pace })
    assert.equal(clock, 2 * filmPaces[pace])
    assert(Number.isFinite(filmTimeline(clock, { pace }).photoPhase))
  }
})
