import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmStyles, filmTitleRects, filmControlsRects } from '../src/film-choreography.js'
import { setupFilmGallery, drawFilmGallery, poseFor, visibleTransforms, projectGalleryGeometry, projectionOf } from './debug-film.mjs'

const viewports = [[390, 844], [640, 560], [1024, 768], [1280, 720], [1260, 540], [800, 450]]
const frameStyles = ['细金线', '无框悬浮', '曜石黑', '拍立得', '雾面银']
const uiRect = ([left, right, bottom, top], width, height) => [(left + 1) * width / 2, (1 - top) * height / 2, (right + 1) * width / 2, (1 - bottom) * height / 2]
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))

function assertGalleryGeometry(state, context) {
  const shown = projectGalleryGeometry(state)
  for (const photo of shown) {
    const [left, top, right, bottom] = photo.rect
    assert(photo.vertices > 0 && photo.meshes >= 2, `${context} ${photo.id}: project all visible real frame geometry, including the frameless style`)
    assert(left >= 0 && top >= 0 && right <= state.width && bottom <= state.height * .92, `${context} ${photo.id}: full geometry outside viewport: ${photo.rect}`)
    for (const rect of filmControlsRects(state.width, state.height)) assert.equal(overlap(photo.rect, uiRect(rect, state.width, state.height)), 0, `${context} ${photo.id}: real geometry overlaps reserved controls`)
  }
  for (let a = 0; a < shown.length; a++) for (let b = a + 1; b < shown.length; b++) {
    assert.equal(overlap(shown[a].rect, shown[b].rect), 0, `${context} ${shown[a].id}/${shown[b].id}: real frame geometry collides`)
  }
}

test('real director camera, rotated tree and whole frame geometry stay in bounds through entrance and exit', () => {
  for (const [width, height] of viewports) for (const style of filmStyles.filter(style=>style!=='极光造树')) {
    const state = setupFilmGallery(style, width, height)
    try {
      for (const frameStyle of frameStyles) {
        state.gallery.setStyle(frameStyle)
        state.gallery.setDirector({ enabled: true, style })
        for (let step = 0; step <= 40; step++) {
          const phase = step / 40
          drawFilmGallery(state, phase, 1 / 60, 4)
          assertGalleryGeometry(state, `${style} ${frameStyle} ${width}x${height} frame ${step}`)
        }
      }
    } finally { state.gallery.dispose() }
  }
})

test('mixed photo ratios share one stage and actual frames stay clear, including 4:1 panoramas', () => {
  for (const [width, height] of viewports) for (const style of filmStyles.filter(style=>style!=='极光造树')) {
    const state = setupFilmGallery(style, width, height)
    try {
      state.gallery.setStyle('细金线')
      for (let step = 0; step <= 20; step++) {
        drawFilmGallery(state, step / 20, 1 / 60, 0)
        const poses = state.items.map((_, role) => poseFor(state, step / 20, 0, role))
        const first = poses[0]
        assert(poses.every(pose => pose.count === first.count && pose.photos.join(',') === first.photos.join(',')), `${style} ${width}x${height}: actual companion ratios selected different stages`)
        assertGalleryGeometry(state, `${style} ${width}x${height} mixed ratios frame ${step}`)
      }
    } finally { state.gallery.dispose() }
  }
})

test('classic frame trims stay fine and instant polaroids use a short, compatible footer', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] })
  try {
    const group = state.gallery.root.children[0], frame = group.children[0].children[1], art = group.children[0].children[6]
    const dimensions = style => {
      state.gallery.setStyle(style)
      frame.geometry.computeBoundingBox(); art.geometry.computeBoundingBox()
      const outer = frame.geometry.boundingBox, photo = art.geometry.boundingBox
      return { edge: outer.getSize(new T.Vector3()).x - photo.getSize(new T.Vector3()).x, totalHeight: outer.getSize(new T.Vector3()).y }
    }
    const gold = dimensions('细金线')
    const silver = dimensions('雾面银')
    const polaroid = dimensions('拍立得')
    assert.ok(gold.edge < .06, `gold moulding should stay under .06 world units, got ${gold.edge}`)
    assert.ok(silver.edge < .09, `silver moulding should stay under .09 world units, got ${silver.edge}`)
    assert.ok(polaroid.totalHeight < 1.32, `polaroid outer height should stay under 1.32, got ${polaroid.totalHeight}`)
  } finally { state.gallery.dispose() }
})

test('switching from a frameless film to silver restores opaque photo backing', () => {
  const state = setupFilmGallery('极光造树', 1280, 720, { ratios: [1] })
  try {
    state.gallery.setStyle('无框悬浮')
    state.gallery.setDirector({ enabled: false })
    state.gallery.setStyle('雾面银')
    state.gallery.update([...state.items, { id: 'new-photo', ratio: 1, url: 'data:unused' }])

    const flags = group => group.children[0].children.map(mesh => mesh.material.transparent)
    const oldPhoto = state.gallery.root.children[0]
    const newPhoto = state.gallery.root.children[1]
    assert.equal(flags(oldPhoto)[5], false, 'old photo mat must be opaque so its backing stays behind the image')
    assert.equal(flags(oldPhoto)[6], false, 'old photo art must be opaque')
    assert.equal(flags(newPhoto)[5], false)
    assert.equal(flags(newPhoto)[6], false)
  } finally { state.gallery.dispose() }
})

test('ordinary photo open keeps the springAxis contract and opens the selected card', () => {
  const state = setupFilmGallery('经典环绕', 1280, 720, { ratios: [1] })
  try {
    state.gallery.setDirector({ enabled: false })
    state.camera.updateMatrixWorld(true)
    state.gallery.root.updateWorldMatrix(true, true)
    const center = state.gallery.root.children[0].children[0].children[6]
    center.geometry.computeBoundingBox()
    const box = center.geometry.boundingBox, worldCenter = new T.Vector3().addVectors(box.min, box.max).multiplyScalar(.5).applyMatrix4(center.matrixWorld).project(state.camera)
    assert.equal(state.gallery.tap(state.camera, worldCenter.x, worldCenter.y), true)
    assert.equal(state.gallery.isOpen(), true)
    state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, 1, 1 / 60, 0)
    assert.equal(state.gallery.isOpen(), true)
    assert(state.gallery.root.children[0].scale.x > .82, 'ordinary open springs the selected frame forward')
    state.gallery.close()
    assert.equal(state.gallery.isOpen(), false)
  } finally { state.gallery.dispose() }
})

test('director hero and companion world positions match the shared Three-camera pose', () => {
  const state = setupFilmGallery('经典环绕', 1280, 720)
  try {
    const phase = .08
    drawFilmGallery(state, phase, 1 / 60, 0)
    state.camera.updateMatrixWorld(true)
    const first = poseFor(state, phase)
    for (const role of first.photos) {
      const pose = poseFor(state, phase, 0, role)
      const group = state.gallery.root.children[role]
      const world = group.getWorldPosition(new T.Vector3()), position = world.clone().applyMatrix4(state.camera.matrixWorldInverse)
      const halfHeight = pose.depth * Math.tan(state.camera.fov * Math.PI / 360)
      const projected = world.project(state.camera), shift = projectionOf(state.camera)
      assert(Math.abs(projected.x - (pose.x * 2 - shift.x)) < 1e-9, `role ${role} x follows real Three projection shift`)
      assert(Math.abs(projected.y - (pose.y * 2 - shift.y)) < 1e-9, `role ${role} y follows real Three projection shift`)
      assert(Math.abs(position.z + pose.depth) < 1e-9)
      assert(Math.abs(group.scale.x - 2 * halfHeight * pose.size / 1.12) < 1e-9, `role ${role} uses model size without accumulated opacity scaling`)
    }
  } finally { state.gallery.dispose() }
})

test('paused translucent entrance is invariant across repeated real gallery frames', () => {
  const state = setupFilmGallery()
  try {
    drawFilmGallery(state, .015)
    const before = visibleTransforms(state)
    assert(before[0].opacity[0] > 0 && before[0].opacity[0] < 1)
    for (let frame = 0; frame < 45; frame++) drawFilmGallery(state, .015, 0)
    assert.deepEqual(visibleTransforms(state), before)
  } finally { state.gallery.dispose() }
})

test('film cards have the same real transform after a seek regardless of render history', () => {
  const first = setupFilmGallery('动感快切'), second = setupFilmGallery('动感快切')
  try {
    for (let frame = 0; frame < 80; frame++) drawFilmGallery(first, frame / 160)
    drawFilmGallery(first, .52);drawFilmGallery(second, .52)
    assert.deepEqual(visibleTransforms(first), visibleTransforms(second))
  } finally { first.gallery.dispose();second.gallery.dispose() }
})

assert.deepEqual(filmStyles, ['温柔慢镜', '经典环绕', '产品橱窗', '动感快切', '星河梦境', '极光造树'])
