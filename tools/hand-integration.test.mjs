import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { createHandInteraction } from '../src/hand-interaction.js'
import { createBurstHold, createPointerBurstHold } from '../src/burst-control.js'

const scene = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
const hand = readFileSync(new URL('../src/hand.jsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('the canvas long-press path is independent of drag rotation and short photo taps', () => {
  assert.match(scene, /createPointerBurstHold/)
  const downBlock=scene.slice(scene.indexOf('  const down=event=>'),scene.indexOf('  const up=event=>'))
  const upBlock=scene.slice(scene.indexOf('  const up=event=>'),scene.indexOf('  const leave='))
  assert.match(downBlock,/pointerBurst\.down\(event\)/)
  assert.match(upBlock,/pointerBurst\.up\(event\)/)
  assert.match(upBlock,/event\.type!=='pointercancel'&&\s*!longPress[\s\S]*gallery\.tap/)
  const leaveBlock=scene.slice(scene.indexOf('  const leave='),scene.indexOf('  const setBurst='))
  assert.doesNotMatch(leaveBlock,/pointerBurst\.cancel\(\)/,'dragging beyond the canvas boundary cannot stop a held burst')
  const bursts=[],timers=[]
  const pointer=createPointerBurstHold(value=>bursts.push(value),{delay:250,setTimer:fn=>{timers.push(fn);return timers.length},clearTimer(){}})
  assert.equal(pointer.down({button:0,pointerId:1}),true)
  assert.equal(pointer.up({pointerId:1}),false,'short tap remains eligible for Gallery tap')
  assert.deepEqual(bursts,[])
  pointer.down({button:0,pointerId:2});timers[1]()
  assert.equal(pointer.isActive(),true)
  assert.equal(pointer.up({pointerId:2}),true,'a held drag is still an OrbitControls gesture')
  assert.deepEqual(bursts,[true,false])
})

test('scene feeds visible gallery targets into the pure hand interaction parser', () => {
  assert.match(scene, /createHandInteraction/)
  assert.match(scene, /gallery\.screenLayout(?:\?\.)?\(camera\)/)
  assert.match(scene, /handInteraction\.update\(/)
})

test('a parser click id is wired to gallery selection without a second raycast', () => {
  assert.match(scene, /gallery\.tapById\(handState\.clickId\)/)
  assert.match(scene, /gallery\.tap\(camera/)
  assert.match(scene, /pinch:false/)
  assert.doesNotMatch(scene, /gallery\.frame\([\s\S]*input\.hand&&input\.pinch/)
})

test('an open palm keeps the scene auto-rotating until it moves, then turns from that exact angle', () => {
  const state = handScene()
  const start = state.frame(tracked('open', .4, .5), 0).yaw
  const idle = state.frame(tracked('open', .4, .5), 16).yaw
  assert.ok(idle > start, 'a still open palm does not stop the scene auto-rotation')
  const moved = state.frame(tracked('open', .48, .5), 32)
  assert.ok(Math.abs(moved.yaw - (idle + .12)) < 1e-9, 'manual turning continues from the auto-rotated angle without adding a second auto turn')
  const resumed = state.frame(tracked('open', .48, .5), 48).yaw
  assert.ok(resumed > moved.yaw, 'auto-rotation resumes after the palm stops moving')
})

test('open-palm rotation is bounded and guarded against competing controls', () => {
  assert.match(scene, /tree\.root\.rotation\.y=treeYaw\+handRotation/)
  assert.match(scene, /T\.MathUtils\.clamp\([^\n]*\.12/)
  assert.match(scene, /activePointer\s*===\s*null/)
  assert.match(scene, /!gallery\.isOpen\(\)/)
  assert.match(scene, /handState\.mode\s*===\s*['"]open['"]/)
})

test('mouse footer and help explain canvas hold-to-burst and drag-to-rotate',()=>{
  assert.match(main,/左键拖动旋转 · 长按绽放/)
  assert.match(main,/左键拖动旋转并长按绽放/)
})

test('hand UI exposes direct instructions and interaction cursor state', () => {
  assert.match(hand, /指向相框 · 捏合打开或收回/)
  assert.match(hand, /张掌左右旋转 · 上下滚动 · 握拳暂停/)
  assert.match(hand, /data-snap/)
  assert.match(hand, /data-rotate/)
  assert.match(hand, /data-rotation/)
  assert.match(styles, /hand-cursor\[data-snap=true\]/)
  assert.match(styles, /hand-cursor\[data-rotate=true\]/)
  assert.match(hand, /data-scroll/)
  assert.match(scene, /handCursor\.dataset\.scroll=handState\.scrolling/)
  assert.match(styles, /hand-cursor\[data-scroll=true\]::after\{content:'↕'/)
  assert.match(styles, /\.hand-instructions\{[^}]*max-width:calc\(100% - 32px\)/)
  assert.doesNotMatch(styles, /\.hand-instructions\{[^}]*white-space:nowrap/)
})

test('main help, footer hints, and status labels describe actionable hand controls', () => {
  assert.match(main, /指向相框[，· ]+捏合打开或收回/)
  assert.match(main, /张掌(?:[左右移动 ]*旋转圣诞树|左右旋转)/)
  assert.match(main, /上下滚动(?:照片或缩放)?/)
  assert.match(main, /握拳暂停/)
  assert.match(main, /rotate:['"]旋转圣诞树['"]/)
  assert.match(main, /click:['"]打开照片['"]/)
  assert.match(main, /paused:['"]握拳暂停['"]/)
})

test('canvas pointer presses request a particle burst only after the hold threshold',()=>{
  const start=scene.indexOf('  const down=event=>'),end=scene.indexOf('  const up=event=>',start)
  assert.doesNotMatch(scene.slice(start,end),/mouse\.pinch\s*=\s*true/)
  assert.match(scene,/setBurst=/)
  assert.match(scene,/createPointerBurstHold/)
  assert.match(scene,/delay:260/)
  assert.match(main,/className="burst-hold"/)
  assert.match(scene,/current\.gesture==='open'&&activePointer===null&&!director\.enabled/)
  assert.doesNotMatch(scene,/current\.gesture==='pinch'\|\|current\.gesture==='open'/)
  assert.ok(main.indexOf('world=useRef(null)')<main.indexOf('const burstControl=useMemo('), 'the world ref exists before creating the React hold controller')
  assert.match(main,/createBurstHold\(value=>\{setBurstHeld\(value\);world\.current\?\.setBurst\(value\)\}/)
  assert.doesNotMatch(scene,/createBurstHold\(/,'the scene only receives the held state, never constructs UI controls')
})

test('scene disposal never calls the React-only burst hold controller', () => {
  const start = scene.indexOf('    dispose(){')
  assert.ok(start >= 0)
  assert.doesNotMatch(scene.slice(start), /\bburstControl\b/, 'scene teardown must not reference a controller owned by main.jsx')
})

test('pointer photo clicks retain movement and duration guards', () => {
  assert.match(scene, /if\(dragged\)[\s\S]*performance\.now\(\)-pointerDownTime/)
  assert.match(scene, /pointerCard===gallery\.hitAt\(camera,mouse\.x,mouse\.y\)/)
})

test('pinching an open photo retracts it and never hands the gesture to zoom',()=>{
  const state=handScene(),zooms=[],clicks=[]
  state.gallery.openedId=()=> 'opened'
  state.gallery.isOpen=()=>true
  state.gallery.setPhotoZoom=(id,factor)=>{zooms.push([id,factor]);throw Error('pinch must not zoom an open photo')}
  state.gallery.tapById=id=>{clicks.push(id);return true}
  state.frame({...tracked('pinch'),pinchGap:.2},0)
  state.frame({...tracked('pinch'),pinchGap:.55},30)
  assert.deepEqual(clicks,['opened'],'one pinch gesture closes the opened photo exactly once')
  assert.deepEqual(zooms,[],'pinch close must never be interpreted as zoom')
})

// Exercise the real hand-to-tree section without creating WebGL or camera devices.
function handScene() {
  const start = scene.indexOf('    const current=director.enabled?')
  const end = scene.indexOf('    tree.topper.flare.lookAt(camera.position)', start)
  assert.ok(start >= 0 && end > start, 'real scene hand integration block is available')
  const hand = { current: { x: .5, y: .5, present: false, tracked: false, gesture: 'idle' } }
  const tree = { root: { rotation: { y: .7 } }, frame(value) { this.root.rotation.y += value.dt * .12; this.last = value } }
  const gallery = { screenLayout: () => ({ photos: [] }), isOpen: () => false, tap() {}, pauseShowcase(value) { this.paused = value } }
  const controls = { autoRotate: true, target: new T.Vector3(0, 1, 0), minDistance: 8, maxDistance: 45, update() {} }
  const camera = new T.PerspectiveCamera(40, 1280 / 720, .3, 150)
  camera.position.set(0, 4, 30)
  const bindings = {
    T, fit: T.MathUtils.damp, hand, tree, gallery, controls, camera, cameraTo: new T.Vector3(),
    handInteraction: createHandInteraction(), director: { enabled: false, paused: false }, activePointer: null,
    renderer: { domElement: { clientWidth: 1280, clientHeight: 720 } }, element: {}, mouse: { x: 0, y: 0, active: false, pinch: false },
    now: 0, dt: 1 / 60, visualTime: 0, reduce: false, pixels: 1,
    interactionPause: 0, burstStyle: 0, burstGesture: 'idle', burstHeld:false,
    directorBurst: 0, directorClock: 0, mode: 'tree', spread: 0, burstWidth: 1, floating: 0, level: 0, audio: { current: 0 }, floatTree: true, snow: {}, auroraState: { buildProgress: 1, bloom: 0 }, direction: null,
  }
  const run = new Function(...Object.keys(bindings), `return function frame(value, clock) { hand.current=value; now=clock; ${scene.slice(start, end)}; return {spread,burst,yaw:tree.root.rotation.y,handPaused,showcasePaused:gallery.paused,autoRotate:controls.autoRotate,handRotation,handScroll,handBurstActive,burstStyle,treeBurstStyle:tree.last.burstStyle} }`)(...Object.values(bindings))
  return { frame: run, hand, tree, gallery, controls, camera }
}

const tracked = (gesture, x = .5, y = .5) => ({ x, y, palmX: x, palmY: y, present: true, tracked: true, gesture })

test('a snapped pinch opens its exact ID once even if the raycast would hit another frame', () => {
  const state = handScene(), selected = []
  state.gallery.screenLayout = () => ({ photos: [
    { id: 'target', rect: [600, 300, 680, 420], opacity: 1 },
    { id: 'overlapping', rect: [580, 290, 740, 430], opacity: 1 },
  ] })
  state.gallery.tap = () => assert.fail('the snapped target must not be raycast again')
  state.gallery.tapById = id => { selected.push(id); return true }
  state.frame(tracked('hover'), 0)
  for (let frame = 1; frame <= 8; frame++) state.frame(tracked('pinch'), frame * 16)
  assert.deepEqual(selected, ['target'])
})

test('pinching only selects or zooms photos while a tracked open palm controls particles', () => {
  const scene = handScene()
  let held
  for (let frame = 0; frame < 15; frame++) held = scene.frame(tracked('pinch'), frame * 16)
  assert.equal(held.burst, false, 'pinching cannot scatter particles')
  assert.equal(held.spread, 0)

  const scattered = scene.frame(tracked('open'), 280)
  assert.equal(scattered.burst,true)
  assert.ok(scattered.spread>0)
  assert.ok(scene.tree.last.burstStyle > 0)
  const released = scene.frame(tracked('fist'), 300)
  assert.equal(released.burst, false)
  assert.ok(released.spread < scattered.spread, 'fist gathers particles back toward the tree')
  assert.equal(scene.frame({...tracked('open'),tracked:false},320).burst,false,'tracking loss gathers particles')

  const open = handScene()
  const idle = open.frame(tracked('hover'), 0)
  const rotating = open.frame(tracked('open'), 50)
  assert.equal(idle.burst, false, 'hover alone does not trigger the gesture burst')
  assert.equal(rotating.handRotation, 0, 'open-palm entry frame only anchors the rotation')
  assert.equal(rotating.burst, true, 'the original open-palm burst gesture remains available')
})

test('vertical palm swipes change the open photo without rotating or re-triggering the burst', () => {
  const state = handScene(), steps = []
  state.gallery.screenLayout = () => ({ photos: [{ id: 'visible-photo', rect: [0, 0, 1280, 720], opacity: 1 }] })
  state.gallery.isOpen = () => true
  state.gallery.step = direction => steps.push(direction)
  state.frame(tracked('open', .5, .7), 0)
  const up = state.frame(tracked('open', .51, .54), 50)
  const held = state.frame(tracked('open', .51, .54), 100)
  const repeated = state.frame(tracked('open', .52, .38), 600)
  const down = state.frame(tracked('open', .52, .55), 1100)
  assert.deepEqual(steps, [1, 1, -1], 'up advances, repeated up advances again, down goes back')
  for (const frame of [up, held, repeated, down]) {
    assert.equal(frame.handRotation, 0)
    assert.equal(frame.burst, false, 'a latched scroll gesture does not flash between steps')
  }
})

test('an empty album still supports hand zoom with camera distance limits', () => {
  const state = handScene(), cameraDistance = () => state.camera.position.distanceTo(state.controls.target)
  const before = cameraDistance()
  state.frame(tracked('open', .5, .7), 0)
  const first = state.frame(tracked('open', .5, .54), 50)
  assert.ok(cameraDistance() < before, 'upward swipes zoom toward the tree even without photos')
  assert.equal(first.handRotation, 0)
  assert.equal(first.burst, false)
  for (let step = 1; step <= 20; step++) {
    state.frame(tracked('hover', .5, .7), step * 1000)
    state.frame(tracked('open', .5, .7), step * 1000 + 50)
    state.frame(tracked('open', .5, .54), step * 1000 + 100)
  }
  assert.ok(Math.abs(cameraDistance() - state.controls.minDistance) < 1e-9)
  for (let step = 21; step <= 50; step++) {
    state.frame(tracked('hover', .5, .4), step * 1000)
    state.frame(tracked('open', .5, .4), step * 1000 + 50)
    state.frame(tracked('open', .5, .58), step * 1000 + 100)
  }
  assert.ok(Math.abs(cameraDistance() - state.controls.maxDistance) < 1e-9)
})

test('fist freezes ordinary tree yaw and showcase while other visual deltas continue', () => {
  const scene = handScene()
  const before = scene.frame(tracked('hover'), 0).yaw
  const first = scene.frame(tracked('fist'), 16)
  assert.equal(first.yaw, before, 'a fist cancels the normal yaw added by tree.frame')
  assert.equal(first.showcasePaused, true)
  assert.equal(first.autoRotate, false, 'a fist also cancels showcase orbit controls')
  assert.equal(scene.tree.last.dt, 1 / 60, 'do not freeze the film/ambient clock to stop yaw')
  assert.equal(scene.frame(tracked('fist'), 32).yaw, before)
  assert.ok(scene.frame(tracked('hover'), 48).yaw > before, 'releasing the fist resumes ordinary yaw')
})
