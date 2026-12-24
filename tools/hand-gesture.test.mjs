import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandTracker, idleHand } from '../src/hand-gesture.js'

const palmIndices = [0, 5, 9, 13, 17]
const fingerIndices = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]

function landmarks(gesture = 'hover', pinchRatio = .3) {
  const marks = Array.from({ length: 21 }, () => ({ x: .5, y: .8, z: 0 }))
  marks[0] = { x: .5, y: .8, z: 0 }
  marks[3] = { x: .25, y: .6, z: 0 }
  marks[4] = { x: .2, y: .4, z: 0 }
  const bases = [[.38, .6], [.48, .55], [.58, .59], [.67, .66]]
  fingerIndices.forEach(([base, joint, tip], index) => {
    const [x, y] = bases[index]
    marks[base] = { x, y, z: 0 }
    marks[joint] = { x, y: y - .13, z: 0 }
    marks[tip] = { x, y: gesture === 'open' || index === 0 ? y - .36 : y + .03, z: 0 }
  })
  if (gesture === 'pinch') {
    const palm = Math.max(Math.hypot(.5 - .48, .8 - .55), Math.hypot(.38 - .67, .6 - .66) * .96)
    marks[8] = { x: marks[4].x + pinchRatio * palm, y: marks[4].y, z: 0 }
  }
  if (gesture === 'fist') {
    fingerIndices.forEach(([base, , tip]) => { marks[tip] = { ...marks[base], y: marks[base].y + .03 } })
    marks[4] = { x: .46, y: .58, z: 0 }
  }
  return marks
}

function confirmed(tracker, marks, start = 0) {
  let hand
  for (const elapsed of [0, 40, 80, 120]) hand = tracker(marks, 1, start + elapsed)
  return hand
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} should equal ${expected}`)
}

test('idle output explicitly distinguishes no observation from a tracked hand', () => {
  assert.equal(idleHand.present, false)
  assert.equal(idleHand.tracked, false)
  assert.equal(idleHand.lastSeen, null)
  assert.equal(idleHand.palmX, .5)
  assert.equal(idleHand.palmY, .5)
  const hand = createHandTracker()(null, 1, 0)
  assert.equal(hand.tracked, false)
  assert.equal(hand.lastSeen, null)
})

test('fresh landmarks expose mirrored palm-centroid coordinates and their observation time', () => {
  const marks = landmarks()
  const hand = createHandTracker()(marks, 1, 120)
  assert.equal(hand.present, true)
  assert.equal(hand.tracked, true)
  assert.equal(hand.lastSeen, 120)
  close(hand.x, 1 - marks[8].x)
  close(hand.y, marks[8].y)
  close(hand.palmX, 1 - palmIndices.reduce((sum, i) => sum + marks[i].x, 0) / palmIndices.length)
  close(hand.palmY, palmIndices.reduce((sum, i) => sum + marks[i].y, 0) / palmIndices.length)
})

test('palm coordinates ignore fingertip articulation and smooth whole-palm movement', () => {
  const tracker = createHandTracker()
  const marks = landmarks()
  const first = tracker(marks, 1, 0)
  const bent = structuredClone(marks)
  bent[8].x += .08
  bent[8].y += .12
  bent[4].x -= .05
  const articulated = tracker(bent, 1, 20)
  close(articulated.palmX, first.palmX)
  close(articulated.palmY, first.palmY)
  const moved = bent.map(point => ({ ...point, x: point.x + .1, y: point.y - .06 }))
  const smoothed = tracker(moved, 1, 40)
  assert.ok(smoothed.palmX < first.palmX && smoothed.palmX > first.palmX - .1)
  assert.ok(smoothed.palmY < first.palmY && smoothed.palmY > first.palmY - .06)
})

test('missing frames retain the gesture during grace but are immediately untracked', () => {
  const tracker = createHandTracker()
  const live = confirmed(tracker, landmarks('pinch'))
  assert.equal(live.gesture, 'pinch')
  for (const now of [150, 200, 300, 500]) {
    const grace = tracker(null, 1, now)
    assert.equal(grace.present, true)
    assert.equal(grace.gesture, 'pinch')
    assert.equal(grace.tracked, false)
    assert.equal(grace.lastSeen, 120)
    close(grace.palmX, live.palmX)
    close(grace.palmY, live.palmY)
  }
  assert.equal(live.tracked, true, 'publishing a missing frame must not mutate the previous observation')
  const expired = tracker(null, 1, 821)
  assert.equal(expired.present, false)
  assert.equal(expired.gesture, 'idle')
  assert.equal(expired.tracked, false)
  assert.equal(expired.lastSeen, 120)
})

test('grace still requires four missing observations as well as the 700ms timeout', () => {
  const tracker = createHandTracker()
  confirmed(tracker, landmarks())
  for (const now of [1000, 1001, 1002]) assert.equal(tracker(null, 1, now).present, true)
  assert.equal(tracker(null, 1, 1003).present, false)
})

test('reacquisition resets palm smoothing so an old anchor cannot cause a catch-up rotation', () => {
  const tracker = createHandTracker()
  const marks = landmarks()
  const first = tracker(marks, 1, 0)
  tracker(null, 1, 40)
  const moved = marks.map(point => ({ ...point, x: point.x + .18 }))
  const recovered = tracker(moved, 1, 80)
  assert.equal(recovered.tracked, true)
  assert.equal(recovered.lastSeen, 80)
  close(recovered.palmX, first.palmX - .18)
  close(tracker(moved, 1, 120).palmX, recovered.palmX)
})

test('a tight pinch confirms on the first camera frame while a loose pinch waits for a second', () => {
  const tight = createHandTracker()
  assert.equal(tight(landmarks('pinch', .2), 1, 0).gesture, 'pinch')
  const loose = createHandTracker()
  assert.equal(loose(landmarks('pinch', .32), 1, 0).gesture, 'hover')
  assert.equal(loose(landmarks('pinch', .32), 1, 75).gesture, 'pinch')
})

test('tracked pinch exposes palm-normalized gap for continuous zoom without changing gesture thresholds', () => {
  const tracker=createHandTracker()
  const closed=confirmed(tracker,landmarks('pinch',.3))
  const wide=confirmed(tracker,landmarks('pinch',.38),200)
  assert.ok(Number.isFinite(closed.pinchGap)&&closed.pinchGap>0)
  assert.ok(Number.isFinite(wide.pinchGap)&&wide.pinchGap>closed.pinchGap)
  const relaxed=createHandTracker()
  const held=confirmed(relaxed,landmarks('pinch'))
  assert.ok(Number.isFinite(held.pinchGap))
  const loss=relaxed(null,1,500)
  assert.equal(loss.pinchGap,null)
})

test('a loose pinch enters below .42, while hysteresis holds a relaxing pinch below .52', () => {
  assert.equal(createHandTracker()(landmarks('pinch', .2), 1, 0).gesture, 'pinch')
  const loose = createHandTracker()
  assert.equal(loose(landmarks('pinch', .38), 1, 0).gesture, 'hover', 'a loose approach needs a second sample')
  assert.equal(loose(landmarks('pinch', .38), 1, 75).gesture, 'pinch')
  assert.equal(createHandTracker()(landmarks('pinch', .44), 1, 0).gesture, 'hover')
  const tracker = createHandTracker()
  for (const now of [0, 40, 80]) tracker(landmarks('pinch', .3), 1, now)
  assert.equal(tracker(landmarks('pinch', .45), 1, 160).gesture, 'pinch', 'a slight opening holds the pinch')
  assert.equal(tracker(landmarks('pinch', .58), 1, 240).gesture, 'hover', 'opening further releases it')
})

test('one open camera frame releases pinch so the next pinch is a fresh gesture', () => {
  const tracker = createHandTracker()
  assert.equal(tracker(landmarks('pinch', .2), 1, 0).gesture, 'pinch')
  assert.equal(tracker(landmarks('open'), 1, 75).gesture, 'open')
  assert.equal(tracker(landmarks('pinch', .2), 1, 150).gesture, 'open', 'the gap smooths back before a new pinch registers')
  assert.equal(tracker(landmarks('pinch', .2), 1, 225).gesture, 'pinch')
})

test('closing the palm with the thumb resting on a tucked index is not a pinch', () => {
  const marks = landmarks('open')
  marks[6] = { x: marks[5].x + .01, y: marks[5].y - .06, z: 0 }
  marks[8] = { x: marks[5].x + .02, y: marks[5].y + .03, z: 0 }
  marks[4] = { x: marks[8].x + .03, y: marks[8].y - .02, z: 0 }
  const tracker = createHandTracker()
  for (const now of [0, 75, 150, 225]) assert.notEqual(tracker(marks, 1, now).gesture, 'pinch')
  assert.equal(tracker(landmarks('pinch', .2), 1, 300).gesture, 'pinch', 'a real thumb-index pinch still enters')
})

test('a thumb and index meeting near the palm instead of reaching forward is not a pinch', () => {
  const marks = landmarks('pinch')
  marks[6] = { x: .40, y: .58, z: 0 }
  marks[8] = { x: .42, y: .55, z: 0 }
  marks[4] = { x: .44, y: .54, z: 0 }
  const tracker = createHandTracker()
  for (const now of [0, 75, 150, 225]) assert.notEqual(tracker(marks, 1, now).gesture, 'pinch')
})

test('a thumb-index pinch still works while the other fingers curl into the palm', () => {
  const marks = landmarks('pinch', .2)
  for (const [base, , tip] of fingerIndices.slice(1)) marks[tip] = { x: marks[base].x, y: marks[base].y + .03, z: 0 }
  assert.equal(createHandTracker()(marks, 1, 0).gesture, 'pinch')
})

test('fist recognition still requires three observations and 100ms confirmation', () => {
  const tracker = createHandTracker()
  const marks = landmarks('fist')
  assert.equal(tracker(marks, 1, 0).gesture, 'hover')
  assert.equal(tracker(marks, 1, 150).gesture, 'hover')
  assert.equal(tracker(marks, 1, 151).gesture, 'fist')
})

test('open-hand confirmation and world-landmark classification remain intact', () => {
  const tracker = createHandTracker()
  const screenMarks = landmarks('pinch')
  const worldMarks = landmarks('open')
  assert.equal(tracker(screenMarks, 1.8, 0, worldMarks).gesture, 'hover')
  assert.equal(tracker(screenMarks, 1.8, 39, worldMarks).gesture, 'hover')
  assert.equal(tracker(screenMarks, 1.8, 40, worldMarks).gesture, 'open')
})

test('very small palms cannot be classified as pinch or fist', () => {
  for (const gesture of ['pinch', 'fist']) {
    const tiny = landmarks(gesture).map(point => ({ ...point, x: .5 + (point.x - .5) * .08, y: .5 + (point.y - .5) * .08 }))
    const hand = confirmed(createHandTracker(), tiny)
    assert.notEqual(hand.gesture, 'pinch')
    assert.notEqual(hand.gesture, 'fist')
  }
})
