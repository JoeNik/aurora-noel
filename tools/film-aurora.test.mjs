import test from 'node:test'
import assert from 'node:assert/strict'
import { auroraFilmState, auroraBuildSeconds } from '../src/film-aurora.js'

test('aurora tree construction progresses monotonically from the root to the star',()=>{
  const states=[0,1,2,3,4,5,auroraBuildSeconds].map(clock=>auroraFilmState(clock))
  assert.equal(states[0].buildProgress,0)
  assert.equal(states.at(-1).buildProgress,1)
  for(let index=1;index<states.length;index++)assert.ok(states[index].buildProgress>=states[index-1].buildProgress)
})

test('bloom and camera orbit follow the absolute post-build clock',()=>{
  const before=auroraFilmState(auroraBuildSeconds)
  const middle=auroraFilmState(auroraBuildSeconds+2.5)
  const later=auroraFilmState(auroraBuildSeconds+8.5)
  assert.equal(before.bloom,0)
  assert.ok(middle.bloom>.8)
  assert.ok(later.orbitAngle>middle.orbitAngle)
  assert.ok(later.bloom<1)
})

test('each aurora photo beat selects one index and returns along a normalized phase',()=>{
  const seconds=auroraBuildSeconds+4.1
  const first=auroraFilmState(seconds,{photoSeconds:4})
  const next=auroraFilmState(seconds+4,{photoSeconds:4})
  assert.equal(first.photoIndex,0)
  assert.ok(first.photoPhase>0&&first.photoPhase<1)
  assert.equal(next.photoIndex,1)
  assert.ok(next.photoPhase>0&&next.photoPhase<1)
  assert.equal(auroraFilmState(seconds+3.999,{photoSeconds:4}).photoIndex,1)
  assert.ok(auroraFilmState(seconds+3.999,{photoSeconds:4}).photoPhase<1)
})

test('code progress covers construction, orbit and photo-return phases deterministically',()=>{
  const early=auroraFilmState(1)
  const late=auroraFilmState(auroraBuildSeconds+7)
  const same=auroraFilmState(auroraBuildSeconds+7)
  assert.equal(early.codeStage,'build')
  assert.equal(late.codeStage,'gallery')
  assert.ok(late.codeStep>=0)
  assert.deepEqual(late,same)
})
