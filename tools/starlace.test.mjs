import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({ resolve(specifier, context, next) { return next(specifier.startsWith('.') && !/\.[cm]?js$/.test(specifier) ? `${specifier}.js` : specifier, context) } })

const module = await import('../src/starlace.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes('starlace.js')) return {}
  throw error
})
const config = { primary: '#ffd98a', accent: '#ff5964' }
const create = lite => {
  assert.equal(typeof module.makeStarlace, 'function', 'the real-time starlace layer must exist')
  return module.makeStarlace(lite, config)
}
const snapshot = effect => effect.root.children.map(object => ({
  positions: Array.from(object.geometry.attributes.position.array),
  uniforms: Object.fromEntries(Object.entries(object.material.uniforms).map(([key, uniform]) => [key, uniform.value?.toArray?.() ?? uniform.value])),
  visible: object.visible,
}))
const draw = (effect, time, options = {}) => effect.frame({ time, pixels: 1, spread: 0, floating: 0, reduce: false, primaryColor: null, accentColor: null, treeScale: 1, treeOffsetY: 0, treeRotationY: 0, treeVisible: true, cycleSeconds: 18, ...options })

test('seeded light paths are identical across new scenes and arbitrary seeks', () => {
  const first = create(true), second = create(true)
  const buffers = effect => effect.root.children.map(object => Array.from(object.geometry.attributes.position.array))
  for (const time of [0, .1, 2, 8, 15]) draw(first, time)
  draw(first, 9.75); draw(second, 9.75)
  assert.deepEqual(buffers(first), buffers(second))
  assert.deepEqual(snapshot(first), snapshot(second))
  first.dispose(); second.dispose()
})

test('a held logical timestamp freezes every particle and ribbon without integrating delta time', () => {
  const effect = create(true)
  draw(effect, 6.25)
  const before = snapshot(effect)
  for (let frame = 0; frame < 60; frame++) draw(effect, 6.25)
  assert.deepEqual(snapshot(effect), before)
  effect.dispose()
})

test('the same strands open into an orbit and return to the tree without hiding the star', () => {
  const effect = create(true)
  const span = time => {
    draw(effect, time)
    const positions = effect.root.children[0].geometry.attributes.position.array
    let radial = 0
    for (let index = 0; index < positions.length; index += 3) {
      assert.ok(Number.isFinite(positions[index]) && Number.isFinite(positions[index + 1]) && Number.isFinite(positions[index + 2]))
      assert.ok(positions[index + 1] < 8.15, 'the light path leaves the full star above its tip')
      assert.ok(Math.hypot(positions[index], positions[index + 2]) < 10, 'the orbit stays near the tree')
      radial += Math.hypot(positions[index], positions[index + 2])
    }
    return radial / (positions.length / 3)
  }
  assert.ok(span(9.5) > span(2) * 1.35, 'the orbit visibly unfolds beyond the tree silhouette')
  assert.ok(span(17.5) < span(9.5) * .8, 'the orbit gathers back into the tree')
  effect.dispose()
})

test('short director scenes complete the same unfold-and-gather cycle as long scenes', () => {
  const effect = create(true)
  const radius = (time, cycleSeconds) => {
    draw(effect, time, { cycleSeconds })
    const positions = effect.root.children[0].geometry.attributes.position.array
    let sum = 0
    for (let i = 0; i < positions.length; i += 3) sum += Math.hypot(positions[i], positions[i + 2])
    return sum / (positions.length / 3)
  }
  for (const cycle of [2, 8, 10, 18]) {
    const closed = radius(cycle * .1, cycle)
    const open = radius(cycle * .55, cycle)
    const gathered = radius(cycle * .97, cycle)
    assert.ok(open > closed * 1.35, `${cycle}s scene unfolds its orbit at the middle`)
    assert.ok(gathered < open * .8, `${cycle}s scene gathers before the next scene`)
  }
  effect.dispose()
})

test('changing scene duration at a paused timestamp immediately resamples the weave', () => {
  const held = create(true), fresh = create(true)
  draw(held, 5, { cycleSeconds: 18 })
  const before = snapshot(held)
  draw(held, 5, { cycleSeconds: 8 })
  draw(fresh, 5, { cycleSeconds: 8 })
  assert.notDeepEqual(snapshot(held), before, 'a changed duration must invalidate cached geometry')
  assert.deepEqual(snapshot(held), snapshot(fresh), 'paused setting changes and fresh scenes agree')
  held.dispose(); fresh.dispose()
})

test('the light weave inherits the tree transform and leaves clearance below the topper star', () => {
  const effect = create(true)
  for (const time of [0, 6.25, 13, 17.5]) {
    draw(effect, time, { treeScale: .72, treeOffsetY: -.126, treeRotationY: .43, treeVisible: true })
    assert.ok(Math.abs(effect.root.scale.x - .72) < 1e-12, 'floating tree scale applies to the light layer')
    assert.ok(Math.abs(effect.root.position.y + .126) < 1e-12, 'floating tree offset applies to the light layer')
    assert.ok(Math.abs(effect.root.rotation.y - .43) < 1e-12, 'tree rotation applies to the light layer')
    const positions = effect.root.children[0].geometry.attributes.position.array
    for (let i = 1; i < positions.length; i += 3) assert.ok(positions[i] < 6.35, `particle ${i / 3} clears the topper silhouette at ${time}s`)
  }
  draw(effect, 6, { treeScale: .72, treeOffsetY: -.126, treeRotationY: .43, treeVisible: false })
  assert.equal(effect.root.visible, false, 'the weave disappears when the floating tree body is absent')
  effect.dispose()
})

test('director orbit changes real particle and ribbon geometry even at a held timestamp', () => {
  const effect = create(true), fresh = create(true)
  const radius = () => {
    const positions = effect.root.children[0].geometry.attributes.position.array
    let sum = 0
    for (let i = 0; i < positions.length; i += 3) sum += Math.hypot(positions[i], positions[i + 2])
    return sum / (positions.length / 3)
  }
  draw(effect, 3, { filmOrbit: .018 })
  const before = snapshot(effect), restrained = radius()
  draw(effect, 3, { filmOrbit: .12 })
  draw(fresh, 3, { filmOrbit: .12 })
  const expanded = snapshot(effect)
  assert(radius() > restrained * 1.4, 'classic orbit expands the actual light points beyond the product silhouette')
  for (let i = 0; i < expanded.length; i++) assert.notDeepEqual(expanded[i].positions, before[i].positions, `geometry ${i} consumes the orbit`)
  assert.deepEqual(expanded, snapshot(fresh), 'a paused style change resamples without stale geometry')
  draw(effect, 3, { filmOrbit: .12 })
  assert.deepEqual(snapshot(effect), expanded, 'a repeated logical timestamp remains stable')
  draw(effect, 3, { filmOrbit: .018, reduce: true })
  const reduced = snapshot(effect)
  draw(effect, 13, { filmOrbit: .12, reduce: true })
  assert.deepEqual(snapshot(effect), reduced, 'reduced motion ignores animated orbit changes')
  effect.dispose(); fresh.dispose()
})

test('director color interpolation reaches both light ribbons in the same frame', () => {
  const effect = create(true), Color = effect.root.children[0].material.uniforms.primary.value.constructor
  const primary = new Color('#c9b8ff'), accent = new Color('#a8e8ff')
  draw(effect, 6, { primaryColor: primary, accentColor: accent })
  for (const object of effect.root.children) {
    assert.equal(object.material.uniforms.primary.value.getHex(), primary.getHex())
    assert.equal(object.material.uniforms.accent.value.getHex(), accent.getHex())
  }
  effect.dispose()
})

test('lite mode reduces geometry while both paths keep natural foreground occlusion', () => {
  const lite = create(true), full = create(false)
  assert.ok(lite.root.children[0].geometry.attributes.position.count < full.root.children[0].geometry.attributes.position.count)
  for (const effect of [lite, full]) {
    assert.equal(effect.root.children.length, 3, 'one particle cloud and two fine ribbons')
    for (const object of effect.root.children) {
      assert.equal(object.material.depthTest, true)
      assert.equal(object.material.depthWrite, false)
    }
    effect.dispose()
  }
})

test('reduced motion is static and hand bursts fade the woven layer rather than covering the tree', () => {
  const effect = create(true)
  draw(effect, 1, { reduce: true })
  const before = snapshot(effect)
  draw(effect, 14, { reduce: true })
  assert.deepEqual(snapshot(effect), before)
  draw(effect, 1, { spread: 1 })
  assert.equal(effect.root.visible, false)
  draw(effect, 1, { spread: 0 })
  assert.equal(effect.root.visible, true)
  effect.dispose()
})

test('palette changes reuse buffers and disposal releases all owned GPU resources', () => {
  const effect = create(true)
  const geometries = effect.root.children.map(object => object.geometry)
  effect.update({ primary: '#f6e5bf', accent: '#b8444e' })
  assert.deepEqual(effect.root.children.map(object => object.geometry), geometries)
  let released = 0
  for (const object of effect.root.children) {
    object.geometry.addEventListener('dispose', () => released++)
    object.material.addEventListener('dispose', () => released++)
  }
  effect.dispose()
  assert.equal(released, 6)
})
