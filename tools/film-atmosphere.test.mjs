import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import * as atmosphereModule from '../src/film-atmosphere.js'
import { filmDirection, filmDirectionStyles } from '../src/film-direction.js'

const options = { sceneSeconds: 10, photoSeconds: 4 }
const create = lite => {
  assert.equal(typeof atmosphereModule.makeFilmAtmosphere, 'function')
  return atmosphereModule.makeFilmAtmosphere({ lite })
}
const sceneAt = (style, clock, settings = {}) => filmDirection(style, clock, { ...options, ...settings }).scene
const draw = (effect, style, clock, settings = {}) => effect.frame(sceneAt(style, clock, settings), { active: true, ...settings })
const drawables = effect => effect.root.children.filter(object => object.geometry && object.material)
const activeObjects = effect => drawables(effect).filter(object => object.visible)
const uniformValue = value => value?.toArray?.() ?? value
const snapshot = effect => ({
  root: { visible: effect.root.visible, position: effect.root.position.toArray(), rotation: effect.root.rotation.toArray(), scale: effect.root.scale.toArray() },
  elements: drawables(effect).map(object => ({
    type: object.type, name: object.name, visible: object.visible,
    position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(),
    geometry: Array.from(object.geometry.attributes.position.array),
    color: object.material.color?.getHex(), opacity: object.material.opacity,
    uniforms: Object.fromEntries(Object.entries(object.material.uniforms || {}).map(([key, uniform]) => [key, uniformValue(uniform.value)])),
  })),
})
const positionSignature = effect => activeObjects(effect).map(object => [object.type, Array.from(object.geometry.attributes.position.array)])

function assertFinite(value) {
  if (typeof value === 'number') assert(Number.isFinite(value), `non-finite value: ${value}`)
  else if (Array.isArray(value)) value.forEach(assertFinite)
  else if (value && typeof value === 'object') Object.values(value).forEach(assertFinite)
}

test('one reusable root selects genuinely different 3D geometry for the five styles', () => {
  const effect = create(true), signatures = []
  assert(effect.root instanceof T.Group)
  assert.equal(effect.root.visible, false, 'the module starts hidden until a generic direction is active')
  for (const style of filmDirectionStyles) {
    draw(effect, style, 6.7)
    const elements = activeObjects(effect)
    assert(elements.length >= 2 && elements.length <= 4, `${style} has a lightweight recognizable scene`)
    assert(elements.some(object => object.isPoints || object.isLine || object.isMesh))
    assert(elements.every(object => object.userData.kind === sceneAt(style, 6.7).kind))
    signatures.push(JSON.stringify(positionSignature(effect)))
  }
  assert.equal(new Set(signatures).size, 5)
  draw(effect, '温柔慢镜', 6.7)
  assert(activeObjects(effect).filter(object => object.isPoints).length >= 1, 'gentle candles carry floating dust')
  draw(effect, '经典环绕', 6.7)
  assert(activeObjects(effect).filter(object => object.isLine).length >= 2, 'classic has physical orbit tracks and lights')
  draw(effect, '产品橱窗', 6.7)
  assert(activeObjects(effect).some(object => object.isMesh), 'product adds a world-space side-light plane')
  draw(effect, '动感快切', 6.7)
  assert(activeObjects(effect).some(object => object.isLine) && activeObjects(effect).some(object => object.isMesh))
  draw(effect, '星河梦境', 6.7)
  assert(activeObjects(effect).some(object => object.isLine) && activeObjects(effect).some(object => object.isPoints), 'dream stars form warm-white groups with constellation links')
  effect.dispose()
})

test('all materials are transparent depth-tested background layers with central and UI projection guards', () => {
  const effect = create(true)
  for (const object of drawables(effect)) {
    assert.equal(object.material.transparent, true)
    assert.equal(object.material.depthWrite, false)
    assert.equal(object.material.depthTest, true)
    assert(object.renderOrder < 0, 'photos and tree render over the atmosphere, not beneath it')
    assert.match(object.material.fragmentShader || '', /compositionMask/, 'projected center, title and control bands stay clear at every orbit angle')
    assert.match(object.material.fragmentShader || '', /gl_PointCoord|vUv/, 'points and light planes have soft shapes, not solid rectangles')
  }
  effect.dispose()
})

test('atmosphere state is reproducible across new instances, pause and arbitrary seeks', () => {
  const first = create(true), second = create(true)
  for (const style of filmDirectionStyles) {
    for (const clock of [100, 0, 4.2, 18.5]) draw(first, style, clock)
    draw(first, style, 7.125); draw(second, style, 7.125)
    assert.deepEqual(snapshot(first), snapshot(second), `${style} is independent of render history`)
    const held = snapshot(first)
    for (let frame = 0; frame < 10; frame++) draw(first, style, 7.125, { paused: true })
    assert.deepEqual(snapshot(first), held)
  }
  first.dispose(); second.dispose()
})

test('each style moves actual geometry as the logical clock changes', () => {
  const effect = create(true)
  for (const style of filmDirectionStyles) {
    draw(effect, style, 5.2)
    const before = positionSignature(effect)
    draw(effect, style, 8.2)
    assert.notDeepEqual(positionSignature(effect), before, `${style} consumes clock-driven spatial motion`)
  }
  effect.dispose()
})

test('each scene uses a clearly legible material profile instead of near-invisible accent geometry',()=>{
  const effect=create(true),samples=[]
  for(const style of filmDirectionStyles){
    draw(effect,style,6.7)
    samples.push(drawables(effect).filter(object=>object.visible).map(object=>({name:object.name,size:object.material.uniforms.size?.value,opacity:object.material.uniforms.opacity?.value})))
  }
  for(const [style,needle,minimum] of [['温柔慢镜','candle-floating-dust',.5],['经典环绕','orbit-travelling-lights',.8],['产品橱窗','showcase-pedestal-outline',.65],['动感快切','rhythm-flash-streaks',.7],['星河梦境','dream-warm-star-groups',.8]]){
    const item=samples[filmDirectionStyles.indexOf(style)].find(value=>value.name===needle)
    assert(item&&item.opacity>=minimum,`${style} ${needle} needs a readable frame-level signature`)
  }
  effect.dispose()
})

test('descriptor palette, radius, depth and height are consumed at a held clock', () => {
  const effect = create(true), original = sceneAt('温柔慢镜', 7.1)
  effect.frame(original, { active: true })
  const before = snapshot(effect), originalPositions = positionSignature(effect)
  const palette = { primary: '#cafeba', accent: '#aabbcc', secondary: '#ffffff' }
  effect.frame({ ...original, palette }, { active: true })
  assert.notDeepEqual(snapshot(effect), before)
  assert.deepEqual(positionSignature(effect), originalPositions, 'a color edit does not move the dust')
  for (const key of ['radius', 'depth', 'height']) {
    effect.frame({ ...original, space: { ...original.space, [key]: original.space[key] * 1.5 } }, { active: true })
    assert.notDeepEqual(positionSignature(effect), originalPositions, `${key} controls actual world geometry`)
  }
  effect.dispose()
})

test('reduced motion is static even when given moving unreduced descriptors', () => {
  const effect = create(true)
  for (const style of filmDirectionStyles) {
    effect.frame(sceneAt(style, 5.2), { active: true, reduce: true })
    const reduced = snapshot(effect)
    for (const clock of [0, 9.5, 1000]) effect.frame(sceneAt(style, clock), { active: true, reduce: true })
    assert.deepEqual(snapshot(effect), reduced, `${style} never integrates time in reduced mode`)
  }
  effect.dispose()
})

test('inactive, missing, Aurora and unknown descriptors hide every generic element without stale state', () => {
  const effect = create(true)
  const invisible = (scene, frameOptions) => {
    effect.frame(scene, frameOptions)
    assert.equal(effect.root.visible, false)
    assert.equal(activeObjects(effect).length, 0)
  }
  draw(effect, '动感快切', 6.7)
  invisible(sceneAt('温柔慢镜', 5), { active: false })
  invisible(null, { active: true })
  invisible(undefined, { active: true })
  invisible(sceneAt('极光造树', 12), { active: true })
  invisible({ kind: 'aurora-build' }, { active: true })
  invisible({ kind: 'nonexistent' }, { active: true })
  draw(effect, '温柔慢镜', 6.7)
  assert(effect.root.visible && activeObjects(effect).length > 0)
  effect.dispose()
})

test('all active geometry remains finite outside the tree and photo ring in peripheral world space', () => {
  const effect = create(true)
  for (const style of filmDirectionStyles) {
    for (const clock of [0, 5.2, 6.7, 9.5, 13.9]) {
      draw(effect, style, clock)
      effect.root.updateMatrixWorld(true)
      for (const object of activeObjects(effect)) {
        const positions = object.geometry.attributes.position
        let near = Infinity, far = -Infinity
        for (let i = 0; i < positions.count; i++) {
          const world = new T.Vector3().fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld)
          assertFinite(world.toArray())
          assert(Math.hypot(world.x, world.z) >= 12, `${style} ${object.name} intrudes into the central tree/photo ring`)
          assert(world.y > -6.5 && world.y < 6.5, `${style} ${object.name} reaches the topper/title or control band`)
          near = Math.min(near, world.z); far = Math.max(far, world.z)
        }
        if (object.isPoints) assert(far - near > 3, 'points occupy world-space depth, not a flat overlay')
      }
    }
  }
  effect.dispose()
})

test('frame reuses every GPU resource across style changes and uses no independent randomness or timer', () => {
  const effect = create(true), objects = drawables(effect)
  const resources = objects.map(object => [object, object.geometry, object.material, object.geometry.attributes.position.array])
  const originalRandom = Math.random, originalTimeout = globalThis.setTimeout, originalInterval = globalThis.setInterval
  const forbidden = () => { throw new Error('frame must sample the descriptor, not independent time or random state') }
  try {
    Math.random = forbidden; globalThis.setTimeout = forbidden; globalThis.setInterval = forbidden
    for (const style of filmDirectionStyles) {
      draw(effect, style, 0); draw(effect, style, 11.3)
      assert.deepEqual(objects.map(object => [object, object.geometry, object.material, object.geometry.attributes.position.array]), resources)
    }
  } finally {
    Math.random = originalRandom; globalThis.setTimeout = originalTimeout; globalThis.setInterval = originalInterval
    effect.dispose()
  }
})

test('lite mode reduces particle counts while retaining all five scene kinds', () => {
  const lite = create(true), full = create(false)
  const count = effect => drawables(effect).filter(object => object.isPoints).reduce((total, object) => total + object.geometry.attributes.position.count, 0)
  assert(count(lite) > 0 && count(lite) < count(full))
  assert.equal(new Set(drawables(lite).map(object => object.userData.kind)).size, 5)
  lite.dispose(); full.dispose()
})

test('dispose releases every owned resource exactly once and detaches the root', () => {
  const effect = create(false), parent = new T.Group(), releases = new Map()
  parent.add(effect.root)
  for (const object of drawables(effect)) {
    for (const resource of [object.geometry, object.material]) {
      releases.set(resource, 0)
      resource.addEventListener('dispose', () => releases.set(resource, releases.get(resource) + 1))
    }
  }
  effect.dispose(); effect.dispose()
  assert(releases.size > 0)
  for (const count of releases.values()) assert.equal(count, 1)
  assert.equal(effect.root.parent, null)
  assert.equal(effect.root.children.length, 0)
  assert.equal(effect.root.visible, false)
  effect.frame(sceneAt('温柔慢镜', 5), { active: true })
  assert.equal(effect.root.visible, false)
})
