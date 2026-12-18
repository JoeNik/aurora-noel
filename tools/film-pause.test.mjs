import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { advanceFilmClock, filmTimeline } from '../src/film-timeline.js'
import { auroraFilmState } from '../src/film-aurora.js'

const source = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')
const start = source.indexOf('  function tick(now) {')
const end = source.indexOf('\n  frameId=requestAnimationFrame(tick)', start)
assert.ok(start >= 0 && end > start, 'exercise the real scene tick')
const tickSource = source.slice(start, end)
const uniforms = values => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]))
const dust = () => ({ visible: true, material: { uniforms: uniforms({ time: 0, strength: 0 }) }, geometry: { attributes: { position: {} } } })
const layer = () => ({ mesh: true, isMesh: true, material: { uniforms: { opacity: { value: .8 }, time: { value: 0 } } } })

// GPU-free collaborators; camera maths and the entire production tick stay real.
function sceneFrame({clock=9,reduce=false,style='产品橱窗',aspect=16/9,showCode=true}={}) {
  const camera = new T.PerspectiveCamera(40, aspect, .3, 150)
  camera.position.set(0, 4, 47)
  const preset = { sky: '#b8d3df', accent: '#82b1c6', primary: '#edc286' }
  const director = { enabled: true, paused: false, style, codePanel: showCode, presets: [{ settings: preset }], sceneSeconds: 10, photoSeconds: 4 }
  const audio = { current: .1 }, hand = { current: { present: false, gesture: 'idle' } }
  const treeBody=new T.Group()
  const tree = { root: new T.Group(), topper: { flare: new T.Object3D() }, film() {}, frame(value) { this.last = value;this.body.scale.setScalar(.72);this.body.position.y=-.126;this.body.visible=value.floatTree },body:treeBody }
  tree.root.add(treeBody)
  const starlaceRoot=new T.Group()
  for(let index=0;index<2;index++){const ribbon=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({uniforms:uniforms({opacity:.8,time:0})}));ribbon.layers.set(3);starlaceRoot.add(ribbon)}
  const starlace = { root:starlaceRoot, frame(value) { this.last = value;for(const ribbon of starlaceRoot.children){ribbon.material.uniforms.time.value=value.time;ribbon.material.uniforms.opacity.value=1} } }
  const gallery = { count: () => 3, setFilm() {}, setShowcase() {}, pauseShowcase() {}, frame(_camera, _input, time, dt) { this.last = { time, dt }; return { hovered: false, open: false } }, trailState: () => ({ active: false }) }
  const light = () => ({ color: new T.Color(), intensity: 2 })
  const bindings = {
    T, TAU: Math.PI * 2, fit: T.MathUtils.damp, advanceFilmClock, filmTimeline, auroraFilmState,
    filmCodePanel: { frame(value) { this.last=value } },element:{querySelector(){return null}},

    disposed: false, requestAnimationFrame: () => 1, frameId: 0, prev: 1000,
    reduce, time: 3, directorClock: clock, director, onDirectorClock: () => {}, mode:'tree',floatTree:true,activeConfig:preset,filmOpeningTime:0,
    exportMood: { active: true, elapsed: 10, duration: 60 }, exportMaterial: { opacity: 0 },
    directorOrder: [], lastDirectorPreset: -1, activeConfig: preset,
    tintBlend: new T.Color(), tintTo: new T.Color(), accentTo: new T.Color(), primaryTo: new T.Color(),
    sky: { setTint() {}, uniforms: uniforms({ time: 0 }) }, cool: light(), warm: light(), rim: light(), starlacePrimary: new T.Color(), starlaceAccent: new T.Color(),
    scene: { fog: { color: new T.Color() } }, bloom: null, baseWarm: 2, baseRim: 1,depthMaterial: {},
    ...Object.fromEntries(['gentleTargets', 'classicTargets', 'productTargets', 'fastTargets', 'dreamTargets'].map(key => [key, Array.from({ length: 5 }, () => [0, 4, 47])])),
    camera, cameraTo: new T.Vector3(), targetTo: new T.Vector3(),
    // Residual OrbitControls damping must not run after pausing or fight the film camera.
    controls: { target: new T.Vector3(0, 2, 0), update() { camera.position.x += .01 }, autoRotate: false },
    mode: 'tree', directorBurst: .2, showcase: { enabled: false }, gallery, tree, starlace,
    bokeh: dust(), magic: dust(), bokehSeeds: [], bokehPositions: [], bokehBaseX: [], bokehBaseY: [],
    interactionPause: 0, hand, mouse: { x: 0, y: 0, active: false, pinch: false },
    lastHandGesture: 'idle', burstGesture: 'idle', burstStyle: 0, lastHandX: null, lastHandY: null, lastGesture: 'idle',
    spread: .05, burstWidth: 1, floating: .2, level: .1, audio, pixels: 1, floatTree: true,
    snow: { material: { uniforms: uniforms({ time: 0, filmTime: 0, pixels: 1, film: 0, rate: 0 }) } },
    field: { ringMaterial: { opacity: 0 } }, trailPoints: { visible: false }, trailMaterial: { uniforms: uniforms({ alpha: 0 }) },depthFadeMaterial:{uniforms:uniforms({opacity:1,time:0})},
    filmOpeningTime: 0, openingComets: [], filmRibbon: { visible: false, material: { color: new T.Color(), opacity: 0 } },depthMaterial: {},depthFadeMaterial:{uniforms:uniforms({opacity:1,time:0})},ribbonMaterials:[],
    openingFlare: new T.Object3D(), openingFlareMaterial: { uniforms: uniforms({ intensity: 0 }) },
    openingSparkMaterial: { opacity: 0 }, openingSparkCount: 0, openingSparkGeometry: { attributes: { position: {} } }, openingSparks: { visible: false },
    status: '', onStatus() {}, surface: { style: {} }, composer: null, worldPass: { render() {} },
    renderer: { clearDepth() {}, render() {} }, depthMaterial: {}, vignetteMaterial: { uniforms: uniforms({ amount: .3 }) },
  }
  const make = new Function(...Object.keys(bindings), `${tickSource}\nreturn { tick, snapshot() { return {
    clock: directorClock, exportTime: exportMood.elapsed, spread, floating, level,
    camera: [...camera.position.toArray(), ...camera.quaternion.toArray(), ...controls.target.toArray()],
    ambient: [magic.material.uniforms.time.value, sky.uniforms.time.value, field.ringMaterial.opacity, vignetteMaterial.uniforms.amount.value],
    bokeh: bokeh.visible, tree: { ...tree.last, dt: undefined, snow: undefined }, gallery: { ...gallery.last, dt: undefined }, starlace: starlace.last,
    dt: tree.last.dt, depthFade: [depthFadeMaterial.uniforms.opacity.value,depthFadeMaterial.uniforms.time.value],
  } } }`)
  return { ...make(...Object.values(bindings)), director, audio, hand, camera, starlace }
}

test('film viewport removes the ordinary scene framing offset', () => {
  const start = source.indexOf('  function resize() {')
  const end = source.indexOf('\n  const observer=', start)
  for (const enabled of [false, true]) {
    const camera = new T.PerspectiveCamera(40, 1, .3, 150)
    const noop = () => {}
    const bindings = { T, captureActive: false, element: { clientWidth: 1280, clientHeight: 720 }, burstWidth: 1, pixels: 1, lite: true, window: { devicePixelRatio: 1 }, renderer: { setPixelRatio: noop, setSize: noop }, composer: null, sky: { resize: noop }, camera, scene: { fog: {} }, initialPosition: true, controls: { update: noop }, fitExportTitle: noop, director: { enabled } }
    new Function(...Object.keys(bindings), `${source.slice(start, end)}\nresize()`)(...Object.values(bindings))
    assert.equal(Boolean(camera.view?.enabled), !enabled)
  }
})

test('film playback advances the ambient effects on its logical clock', () => {
  const frame = sceneFrame()
  frame.tick(1016)
  const state = frame.snapshot()
  assert.ok(state.clock > 9)
  assert.equal(state.ambient[0], state.clock, 'magic dust follows film time instead of a frozen free-play clock')
  assert.equal(state.ambient[1], state.clock, 'aurora follows film time')
  assert.equal(state.tree.time, state.clock, 'tree topper and particles follow film time')
  assert.equal(state.starlace.time, filmTimeline(state.clock, frame.director).contentTime, 'starlace starts on the shared content clock after the opening')
  assert.equal(state.starlace.cycleSeconds, filmTimeline(state.clock, frame.director).sceneSeconds, 'each light orbit follows the current scene duration')
  assert.equal(state.gallery.time, state.clock)
})

test('short scene durations reach the light weave without an independent minimum', () => {
  const frame = sceneFrame()
  frame.director.sceneSeconds = 2
  frame.tick(1016)
  assert.equal(frame.snapshot().starlace.cycleSeconds, filmTimeline(frame.snapshot().clock, frame.director).sceneSeconds)
})

test('photo depth uses the same alpha envelope and clock as the visible ribbon', () => {
  const depthShader=source.match(/const depthFadeMaterial=new T\.ShaderMaterial\(\{[\s\S]*?\}\)/)?.[0]
  assert.ok(depthShader, 'layer-three depth shader exists')
  assert.match(depthShader,/edge\*\(\.08\+chase\*\.38\)\*taper\*opacity/,'depth discard threshold matches ribbon alpha')
  assert.match(depthShader,/float head=fract\(time\*\.095\);float distance=abs\(vPath\.x-head\);float chase=exp\(-min\(distance,1\.-distance\)\*26\.\);/,'depth shader follows the visible ribbon light pulse')
  assert.match(source,/depthFadeMaterial\.uniforms\.time\.value=strand\.material\.uniforms\.time\.value/,'depth and color passes use the same animation phase')
  const frame=sceneFrame()
  frame.tick(1016)
  const state=frame.snapshot()
  assert.equal(state.depthFade[1],state.starlace.time,'depth-only ribbon uses the visible ribbon time')
})

test('pausing freezes the whole visual state despite audio and pointer changes', () => {
  const frame = sceneFrame()
  frame.tick(1016)
  frame.director.paused = true
  frame.tick(1032)
  const before = frame.snapshot()
  frame.audio.current = 1
  frame.hand.current = { present: true, gesture: 'pinch', x: .9, y: .1 }
  for (let now = 1048; now < 1800; now += 16) frame.tick(now)
  const after = frame.snapshot()
  assert.equal(after.dt, 0, 'all state integrators receive a zero visual delta')
  assert.deepEqual(after, before, 'paused camera, particles, glow, tree and export overlay must be stable')
  assert.equal(after.bokeh, true, 'pausing must not hide existing bokeh')
})

test('aurora orbit keeps the star above the root throughout a full camera revolution', () => {
  for(const clock of [7.2,20,30,40,50,60]){
    const frame=sceneFrame({clock,style:'极光造树'})
    frame.tick(1016)
    frame.camera.updateMatrixWorld(true)
    const top=new T.Vector3(0,8.15,0).project(frame.camera)
    const base=new T.Vector3(0,-5.5,0).project(frame.camera)
    const up=new T.Vector3(0,1,0).applyQuaternion(frame.camera.quaternion)
    assert.ok(top.y>base.y,`star stays above root at ${clock}s`)
    assert.ok(up.y>.9,`camera world-up is preserved at ${clock}s`)
  }
})

test('aurora keeps the crown left of the code panel throughout the orbit', () => {
  for(const aspect of [16/9,21/9,1.2,1]){
    for(const clock of [7.2,20,30,40,50,60]){
      const frame=sceneFrame({clock,style:'极光造树',aspect})
      frame.tick(1016)
      frame.camera.updateMatrixWorld(true)
      const crown=new T.Vector3(0,8.15,0).project(frame.camera)
      const right=new T.Vector3(1,0,0).applyQuaternion(frame.camera.quaternion)
      const crownEdge=new T.Vector3(0,8.15,0).addScaledVector(right,.95).project(frame.camera)
      if(aspect>1.15){
        const panelLeft=.37
        assert.ok(crownEdge.x<panelLeft-.03,`crown overlaps code panel at ${clock}s, aspect ${aspect}: ${crownEdge.x}`)
      }
      assert.ok(Math.abs(crown.x)<.035,`the tree stays near centre while the code panel is shown at ${clock}s, aspect ${aspect}: ${crown.x}`)
    }
  }
})

test('aurora code visibility preserves a centered tree without a hard aspect jump',()=>{
  for(const aspect of [.899,.9,.901,1,1.149,1.15,16/9]){
    for(const showCode of [false,true])for(const clock of [7.2,20,40]){
      const frame=sceneFrame({clock,style:'极光造树',aspect,showCode})
      frame.tick(1016)
      frame.camera.updateMatrixWorld(true)
      const crown=new T.Vector3(0,8.15,0).project(frame.camera)
      if(!showCode)assert.ok(Math.abs(crown.x)<.02,`hidden code centers the tree: ${aspect} -> ${crown.x}`)
      else assert.ok(Math.abs(crown.x)<.027,`shown code keeps the tree within a modest centre offset: ${aspect} -> ${crown.x}`)
    }
  }
  for(const aspect of [.899,.901,1.149,1.15]){
    const a=sceneFrame({clock:20,style:'极光造树',aspect,showCode:true}),b=sceneFrame({clock:20,style:'极光造树',aspect:aspect+.001,showCode:true})
    a.tick(1016);b.tick(1016);a.camera.updateMatrixWorld(true);b.camera.updateMatrixWorld(true)
    const ax=new T.Vector3(0,8.15,0).project(a.camera).x,bx=new T.Vector3(0,8.15,0).project(b.camera).x
    assert.ok(Math.abs(ax-bx)<.02,`tree x stays continuous across aspect ${aspect}: ${ax} -> ${bx}`)
  }
})

test('reduced-motion aurora shows the orbit weave together with the finished tree',()=>{
  const frame=sceneFrame({clock:0,reduce:true,style:'极光造树'})
  frame.tick(1016)
  assert.equal(frame.starlace.root.visible,true)
})

test('resuming uses the next frame delta without replaying paused wall time', () => {
  const frame = sceneFrame()
  frame.tick(1016)
  frame.director.paused = true
  frame.tick(12000)
  const clock = frame.snapshot().clock
  frame.director.paused = false
  frame.tick(12016)
  assert.ok(Math.abs(frame.snapshot().clock - clock - .016) < 1e-10)
})
