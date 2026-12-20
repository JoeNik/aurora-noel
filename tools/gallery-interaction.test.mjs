import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { resolveGalleryInteraction, resolveGalleryStep } from '../src/gallery-interaction.js'
import { setupFilmGallery } from './debug-film.mjs'

const gallerySource = readFileSync(new URL('../src/gallery.js', import.meta.url), 'utf8')

// Exercise the real scoped picking functions without starting a browser or renderer.
function galleryFunction(name, bindings = {}) {
  const start = gallerySource.indexOf(`  function ${name}(`)
  assert.notEqual(start, -1, `gallery function ${name} must exist`)
  const end = gallerySource.indexOf('\n  function ', start + 1)
  assert.notEqual(end, -1, `gallery function ${name} must have a following declaration`)
  return new Function(...Object.keys(bindings), `return (${gallerySource.slice(start, end).trim()})`)(...Object.values(bindings))
}

function pickingContext() {
  const root = new T.Group(), ray = new T.Raycaster(), pointer = new T.Vector2()
  const camera = new T.PerspectiveCamera(60, 1, .1, 100)
  camera.position.z = 5
  camera.updateMatrixWorld(true)
  ray.layers.set(1)
  return { root, ray, pointer, camera, hitTargets: [], cards: new Map(), opened: null }
}

function addPickingCard(context, id, z, layer) {
  const group = new T.Group()
  group.position.z = z
  const art = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial())
  art.userData.id = id
  group.add(art)
  group.traverse(object => object.layers.set(layer))
  context.root.add(group)
  context.hitTargets.push(art)
  const card = { group, home: group.position.clone(), homeScale: 1, savedPosition: new T.Vector3(), savedQuaternion: new T.Quaternion(), savedScale: new T.Vector3() }
  context.cards.set(id, card)
  return card
}

test('opens the actual hit when no photo is open', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: null, actualHitId: 'photo-a' }), { type: 'open', id: 'photo-a' })
})

test('opens from a stable home hit if the animated card missed', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: null, actualHitId: null, homeHitId: 'photo-b' }), { type: 'open', id: 'photo-b' })
})

test('clicking the opened photo closes it even if a home card is behind it', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: 'photo-a', actualHitId: 'photo-a', homeHitId: 'photo-b' }), { type: 'close', id: 'photo-a' })
})

test('clicking another visible photo switches the opened photo', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: 'photo-a', actualHitId: 'photo-b' }), { type: 'switch', id: 'photo-b' })
})

test('clicking blank space closes an open photo even when a home card lies behind it', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: 'photo-a', actualHitId: null, homeHitId: 'photo-b' }), { type: 'close', id: 'photo-a' })
})

test('clicking blank space with no open photo does nothing', () => {
  assert.deepEqual(resolveGalleryInteraction({ openedId: null, actualHitId: null }), { type: 'none' })
})

test('stepping an empty gallery leaves selection empty', () => {
  assert.equal(resolveGalleryStep([], null, 1), null)
})

test('stepping always wraps to an ID in the current photo list', () => {
  const ids = ['photo-a', 'photo-b', 'photo-c']
  assert.equal(resolveGalleryStep(ids, 'photo-c', 1), 'photo-a')
  assert.equal(resolveGalleryStep(ids, 'photo-a', -1), 'photo-c')
  assert.equal(resolveGalleryStep(ids, 'stale-photo', 1), null)
  assert.equal(resolveGalleryStep(ids, null, -1), null)
})

test('promotion and demotion assign exactly one render layer per card object', () => {
  const group = new T.Group()
  group.add(new T.Group())
  const setCardLayer = galleryFunction('setCardLayer')
  setCardLayer({ group }, 2)
  group.traverse(object => assert.equal(object.layers.mask, 1 << 2))
  setCardLayer({ group }, 1)
  group.traverse(object => assert.equal(object.layers.mask, 1 << 1))
})

test('visible picking includes layers 1 and 2 even after a home-only raycast', () => {
  const context = pickingContext()
  addPickingCard(context, 'home-card', 0, 1)
  addPickingCard(context, 'opened-card', 1, 2)
  assert.equal(galleryFunction('visibleHit', context)(context.camera, 0, 0), 'opened-card')
  assert.equal(context.ray.layers.mask, (1 << 1) | (1 << 2))
})

test('an actually intersected opened card wins over a closer returning card', () => {
  const context = pickingContext()
  context.ray.layers.enable(2)
  context.opened = 'opened-card'
  addPickingCard(context, 'returning-card', 1, 1)
  addPickingCard(context, 'opened-card', 0, 2)
  assert.equal(galleryFunction('visibleHit', context)(context.camera, 0, 0), 'opened-card')
})

test('opened priority cannot invent a hit outside the opened card bounds', () => {
  const context = pickingContext()
  context.ray.layers.enable(2)
  context.opened = 'opened-card'
  addPickingCard(context, 'visible-card', 0, 1)
  addPickingCard(context, 'opened-card', 1, 2).group.position.x = 10
  assert.equal(galleryFunction('visibleHit', context)(context.camera, 0, 0), 'visible-card')
})

test('tapById opens the visible target rather than recasting an overlapping frame near its edge', () => {
  const state = setupFilmGallery('经典环绕', 390, 844, { ratios: [1, 1] })
  try {
    const { gallery, camera } = state
    gallery.setDirector({ enabled: false })
    const [front, target] = gallery.root.children
    state.tree.rotation.set(0, 0, 0)
    camera.position.set(0, 0, 5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true)
    for (const group of [front, target]) { group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1) }
    front.position.z = .3
    target.position.x = .18
    gallery.root.updateWorldMatrix(true, true)
    const edge = new T.Vector3(-.54, 0, .016).applyMatrix4(target.matrixWorld).project(camera)
    assert.equal(gallery.hitAt(camera, edge.x, edge.y), '0', 'a second raycast would select the overlapping front photo')
    assert.equal(typeof gallery.tapById, 'function')
    assert.equal(gallery.tapById('1'), true)
    assert.equal(gallery.isOpen(), true)
    const assertLayer = (group, layer) => group.traverse(object => assert.equal(object.layers.mask, 1 << layer))
    assertLayer(target, 2); assertLayer(front, 1)
    assert.equal(target.children[0].children[0].visible, false, 'opened target keeps its transparent shadow hidden')
    for (const invalid of [false, null, undefined, '', 'missing']) {
      assert.equal(gallery.tapById(invalid), false)
      assert.equal(gallery.isOpen(), true)
      assertLayer(target, 2)
    }
    assert.equal(gallery.tapById('0'), true)
    assertLayer(target, 1); assertLayer(front, 2)
    assert.equal(target.children[0].children[0].visible, true)
    assert.equal(gallery.tapById('0'), true)
    assert.equal(gallery.isOpen(), false)
    assertLayer(front, 1)
    assert.equal(front.children[0].children[0].visible, true)
  } finally { state.gallery.dispose() }
})

test('home picking resets the ray to layer 1 and excludes opened layer 2', () => {
  const context = pickingContext()
  context.ray.layers.enable(2)
  addPickingCard(context, 'home-card', 0, 1)
  addPickingCard(context, 'opened-card', 1, 2)
  assert.equal(galleryFunction('hitTest', context)(context.camera, 0, 0), 'home-card')
  assert.equal(context.ray.layers.mask, 1 << 1)
})
