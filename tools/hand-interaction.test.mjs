import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandInteraction } from '../src/hand-interaction.js'

const viewport = { width: 1280, height: 720 }
const photos = [
  { id: 'photo-a', x: .25, y: .5, width: .2, height: .3 },
  { id: 'photo-b', x: .73, y: .48, width: .24, height: .36 },
]

function hand(x = .25, y = .5, gesture = 'hover', options = {}) {
  return {
    x, y, palmX: options.palmX ?? x, palmY: options.palmY ?? y,
    present: true, tracked: true, lastSeen: options.lastSeen ?? 0, gesture,
    pinchGap: options.pinchGap ?? null, openedId: options.openedId ?? null,
  }
}

test('selects a real target and snaps cursor to its normalized centre', () => {
  const interaction = createHandInteraction()
  const result = interaction.update(hand(.22, .48), 0, photos, viewport)
  assert.equal(result.targetId, 'photo-a')
  assert.equal(result.clickId, null)
  assert.equal(result.mode, 'hover')
  assert.equal(result.x, .25)
  assert.equal(result.y, .5)
})

test('expanded photo bounds let a near-edge pinch click the locked photo once', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.22, .48), 0, photos, viewport)
  const clicked = interaction.update(hand(.25 + .1 + .055, .5, 'pinch'), 100, photos, viewport)
  assert.equal(clicked.targetId, 'photo-a')
  assert.equal(clicked.clickId, 'photo-a')
  assert.equal(clicked.x, .25)
})

test('pinch lifts a photo out, then a new pinch retracts the open photo instead of zooming it', () => {
  const interaction=createHandInteraction()
  interaction.update(hand(.25,.5,'hover'),0,photos,viewport)
  assert.equal(interaction.update(hand(.25,.5,'pinch'),50,photos,viewport).clickId,'photo-a','the first pinch opens the aimed photo')
  assert.equal(interaction.update(hand(.25,.5,'pinch',{openedId:'photo-a'}),66,photos,viewport).clickId,null,'holding the same pinch cannot immediately close it')
  interaction.update(hand(.25,.5,'hover',{openedId:'photo-a'}),82,photos,viewport)
  const closed=interaction.update(hand(.9,.9,'pinch',{openedId:'photo-a'}),400,photos,viewport)
  assert.equal(closed.clickId,'photo-a','a fresh pinch anywhere retracts the open photo')
  assert.equal(interaction.update(hand(.9,.9,'pinch',{openedId:'photo-a'}),416,photos,viewport).clickId,null,'holding cannot emit another close')
  interaction.update(hand(.9,.9,'hover',{openedId:null}),432,photos,viewport)
  assert.equal(interaction.update(hand(.25,.5,'pinch'),900,photos,viewport).clickId,'photo-a','after closing, a fresh pinch opens the aimed photo again')
})

test('pinch never emits zoom while a photo is open', () => {
  const interaction=createHandInteraction()
  interaction.update(hand(.25,.5,'hover'),0,photos,viewport)
  interaction.update(hand(.25,.5,'pinch',{pinchGap:.2}),50,photos,viewport)
  const held=interaction.update(hand(.25,.5,'pinch',{pinchGap:.6,openedId:'photo-a'}),66,photos,viewport)
  assert.equal(held.clickId,null)
  assert.equal(held.zoomId??null,null)
  assert.equal(held.zoomFactor??1,1)
})

test('pinch level held over multiple frames produces exactly one rising-edge click', () => {
  const interaction = createHandInteraction()
  assert.equal(interaction.update(hand(.25, .5), 0, photos, viewport).clickId, null)
  assert.equal(interaction.update(hand(.25, .5, 'pinch'), 50, photos, viewport).clickId, 'photo-a')
  for (const now of [80, 150, 300, 600]) assert.equal(interaction.update(hand(.25, .5, 'pinch'), now, photos, viewport).clickId, null)
})

test('released pinch cools down for about 400ms before another click edge', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.25, .5), 0, photos, viewport)
  assert.equal(interaction.update(hand(.25, .5, 'pinch'), 50, photos, viewport).clickId, 'photo-a')
  interaction.update(hand(.25, .5, 'hover'), 100, photos, viewport)
  assert.equal(interaction.update(hand(.25, .5, 'pinch'), 499, photos, viewport).clickId, null)
  interaction.update(hand(.25, .5, 'hover'), 500, photos, viewport)
  assert.equal(interaction.update(hand(.25, .5, 'pinch'), 899, photos, viewport).clickId, null)
  interaction.update(hand(.25, .5, 'hover'), 900, photos, viewport)
  assert.equal(interaction.update(hand(.25, .5, 'pinch'), 1300, photos, viewport).clickId, 'photo-a')
})

test('target identity may switch after leaving the prior sticky target', () => {
  const interaction = createHandInteraction()
  assert.equal(interaction.update(hand(.25, .5), 0, photos, viewport).targetId, 'photo-a')
  assert.equal(interaction.update(hand(.73, .48), 50, photos, viewport).targetId, 'photo-a')
  assert.equal(interaction.update(hand(.73, .48), 301, photos, viewport).targetId, 'photo-b')
  assert.equal(interaction.update(hand(.02, .1), 400, photos, viewport).targetId, null)
})

test('palm opening rotates in drag direction with a dead zone and bounded angular delta', () => {
  const interaction = createHandInteraction()
  const anchored = interaction.update(hand(.4, .5, 'open', { palmX: .4 }), 0, [], viewport)
  assert.equal(anchored.rotation, 0)
  assert.equal(anchored.rotating, true)
  assert.equal(anchored.targetId, null)
  const insideDeadZone = interaction.update(hand(.405, .5, 'open', { palmX: .405 }), 16, [], viewport)
  assert.equal(insideDeadZone.rotation, 0)
  const movedRight = interaction.update(hand(.48, .5, 'open', { palmX: .48 }), 32, [], viewport)
  assert.ok(movedRight.rotation > 0)
  assert.equal(movedRight.targetId, null)
  const jump = interaction.update(hand(.95, .5, 'open', { palmX: .95 }), 48, [], viewport)
  assert.ok(jump.rotation > 0 && jump.rotation <= .12)
  assert.equal(jump.clickId, null)
})

test('slow open-palm movement accumulates across sub-dead-zone frames', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.4, .5, 'open'), 0, [], viewport)
  for (const [index, x] of [.404, .408, .411].entries()) {
    assert.equal(interaction.update(hand(x, .5, 'open'), (index + 1) * 16, [], viewport).rotation, 0)
  }
  const moved = interaction.update(hand(.416, .5, 'open'), 64, [], viewport)
  assert.ok(moved.rotation > 0, 'cumulative palm travel crosses the dead zone even when each frame moves less than it')
  assert.ok(Math.abs(moved.rotation - (.416 - .4) * 2.4) < 1e-10)
  assert.equal(interaction.update(hand(.416, .5, 'open'), 80, [], viewport).rotation, 0, 'effective movement resets the anchor without catch-up rotation')
})

test('open hand anchors its first frame and does not rotate on gesture entry', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.2, .5), 0, [], viewport)
  const opened = interaction.update(hand(.8, .5, 'open', { palmX: .8 }), 50, [], viewport)
  assert.equal(opened.rotation, 0)
  assert.equal(opened.rotating, true)
  const next = interaction.update(hand(.82, .5, 'open', { palmX: .82 }), 66, [], viewport)
  assert.ok(next.rotation > 0)
})

test('a short tracked loss disables actions and requires a new open-hand anchor', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.3, .5, 'open', { palmX: .3 }), 0, [], viewport)
  assert.ok(interaction.update(hand(.38, .5, 'open', { palmX: .38 }), 20, [], viewport).rotation > 0)
  const missing = { ...hand(.7, .5, 'open', { palmX: .7, lastSeen: 20 }), tracked: false }
  const lost = interaction.update(missing, 30, photos, viewport)
  assert.equal(lost.rotation, 0)
  assert.equal(lost.clickId, null)
  assert.equal(lost.targetId, null)
  assert.equal(lost.rotating, false)
  const recovered = interaction.update(hand(.9, .5, 'open', { palmX: .9 }), 50, [], viewport)
  assert.equal(recovered.rotation, 0)
  assert.equal(recovered.rotating, true)
})

test('gesture grace cannot select, click, or rotate until a fresh tracked frame arrives', () => {
  const interaction = createHandInteraction()
  const grace = { ...hand(.25, .5, 'pinch'), tracked: false, lastSeen: 0 }
  const lost = interaction.update(grace, 250, photos, viewport)
  assert.equal(lost.targetId, null)
  assert.equal(lost.clickId, null)
  assert.equal(lost.rotation, 0)
  const recovered = interaction.update(hand(.25, .5, 'pinch'), 280, photos, viewport)
  assert.equal(recovered.clickId, null, 'reacquiring an already pinched gesture cannot synthesize an edge')
  assert.equal(recovered.targetId, 'photo-a')
})

test('fist pauses interaction, clears target, and emits neither clicks nor rotation', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.25, .5), 0, photos, viewport)
  assert.equal(interaction.update(hand(.25, .5, 'fist'), 20, photos, viewport).mode, 'fist')
  const fist = interaction.update(hand(.8, .5, 'fist', { palmX: .8 }), 40, photos, viewport)
  assert.equal(fist.rotation, 0)
  assert.equal(fist.rotating, false)
  assert.equal(fist.targetId, null)
  assert.equal(fist.clickId, null)
  assert.equal(interaction.update(hand(.8, .5, 'open', { palmX: .8 }), 60, [], viewport).rotation, 0)
})

test('no hit target means pinching emits no automatic blank-space close ID', () => {
  const interaction = createHandInteraction()
  assert.equal(interaction.update(hand(.9, .9, 'pinch'), 0, [], viewport).clickId, null)
  assert.equal(interaction.update(hand(.9, .9, 'hover'), 20, [], viewport).clickId, null)
})

test('vertical palm swipes scroll repeatedly in the same direction without selecting a photo', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.5, .8, 'open'), 0, [], viewport)
  const first = interaction.update(hand(.51, .64, 'open'), 50, [], viewport)
  assert.equal(first.scroll, 1, 'upward swipes advance or zoom in')
  assert.equal(first.scrolling, true)
  assert.equal(first.rotation, 0, 'minor lateral drift during a scroll cannot rotate the tree')
  assert.equal(interaction.update(hand(.51, .64, 'open'), 600, [], viewport).scroll, 0, 'holding does not repeat')
  const repeated = interaction.update(hand(.52, .48, 'open'), 650, [], viewport)
  assert.equal(repeated.scroll, 1, 'another full upward stroke can scroll in the same direction')
  assert.equal(repeated.rotation, 0)
  const reverse = interaction.update(hand(.52, .65, 'open'), 1200, [], viewport)
  assert.equal(reverse.scroll, -1)
})

test('horizontal palm motion tolerates vertical drift without emitting scroll steps', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.2, .3, 'open'), 0, [], viewport)
  for (let step = 1; step <= 5; step++) {
    const state = interaction.update(hand(.2 + step * .1, .3 + step * .026, 'open'), step * 450, [], viewport)
    assert.ok(state.rotation > 0)
    assert.equal(state.scroll, 0)
    assert.equal(state.scrolling, false)
  }
})

test('scroll tracking resets after a pinch or tracking loss instead of replaying stale travel', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.3, .7, 'open'), 0, [], viewport)
  interaction.update(hand(.3, .5, 'open'), 50, [], viewport)
  interaction.update(hand(.3, .5, 'pinch'), 200, [], viewport)
  const reentered = interaction.update(hand(.85, .1, 'open'), 700, [], viewport)
  assert.equal(reentered.scroll, 0)
  assert.equal(reentered.rotation, 0)
  assert.equal(reentered.scrolling, false)
  const lost = interaction.update({ ...hand(.85, .9, 'open'), tracked: false }, 750, [], viewport)
  assert.equal(lost.scroll, 0)
  const recovered = interaction.update(hand(.2, .9, 'open'), 1200, [], viewport)
  assert.equal(recovered.scroll, 0)
  assert.equal(recovered.rotation, 0)
})

test('pixel-space hit expansion and stickiness adapt when the viewport aspect changes', () => {
  const interaction = createHandInteraction()
  interaction.update(hand(.25, .5), 0, photos, { width: 1280, height: 720 })
  const wideDistance = interaction.update(hand(.25 + .1 + .04, .5), 20, photos, { width: 1920, height: 720 })
  assert.equal(wideDistance.targetId, 'photo-a')
  assert.equal(wideDistance.x, .25)
  assert.equal(interaction.update(hand(.73, .48), 21, photos, { width: 1920, height: 720 }).targetId, 'photo-a')
  assert.equal(interaction.update(hand(.73, .48), 271, photos, { width: 1920, height: 720 }).targetId, 'photo-b')
})
