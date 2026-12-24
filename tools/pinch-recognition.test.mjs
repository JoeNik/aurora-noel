import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandTracker } from '../src/hand-gesture.js'
import { createHandInteraction } from '../src/hand-interaction.js'

const viewport = { width: 1280, height: 720 }
const photos = [{ id: 'photo-a', x: .25, y: .5, width: .2, height: .3 }]

function landmarks(gesture = 'hover', pinchRatio = .3) {
  const marks = Array.from({ length: 21 }, () => ({ x: .5, y: .8, z: 0 }))
  marks[0] = { x: .5, y: .8, z: 0 }
  marks[3] = { x: .25, y: .6, z: 0 }
  marks[4] = { x: .2, y: .4, z: 0 }
  const bases = [[.38, .6], [.48, .55], [.58, .59], [.67, .66]]
  ;[[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]].forEach(([base, joint, tip], index) => {
    const [x, y] = bases[index]
    marks[base] = { x, y, z: 0 }
    marks[joint] = { x, y: y - .13, z: 0 }
    marks[tip] = { x, y: gesture === 'open' || index === 0 ? y - .36 : y + .03, z: 0 }
  })
  if (gesture === 'pinch') {
    const palm = Math.max(Math.hypot(.5 - .48, .8 - .55), Math.hypot(.38 - .67, .6 - .66) * .96)
    marks[8] = { x: marks[4].x + pinchRatio * palm, y: marks[4].y, z: 0 }
  }
  return marks
}

test('one 75ms pinch frame pops a photo and holding it never zooms or re-pops', () => {
  const tracker = createHandTracker()
  const interaction = createHandInteraction()
  const feed = (gesture, ratio, now, openedId = null) => {
    const hand = tracker(landmarks(gesture, ratio), 1, now)
    return interaction.update({ ...hand, x: .25, y: .5, openedId }, now, photos, viewport)
  }
  assert.equal(feed('pinch', .1, 0).pinchStep, true, 'a single processed tight pinch frame pops the next photo without aiming')
  const held = feed('pinch', .55, 75, 'photo-a')
  assert.equal(held.pinchStep, false, 'holding the pinch does not pop again')
  assert.equal('zoomId' in held, false, 'holding a pinch never zooms the photo inside the frame')
  assert.equal('zoomFactor' in held, false)
  assert.equal(feed('open', null, 150, 'photo-a').pinchStep, false, 'one open camera frame releases the pinch')
  assert.equal(feed('pinch', .1, 400, 'photo-a').pinchStep, true, 'a fresh pinch after release pops the next photo again')
})
