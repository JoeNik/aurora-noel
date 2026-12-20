import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import * as T from 'three'
import { filmPose, filmStyles } from '../src/film-choreography.js'

// Only the DOM/texture upload is stubbed. All gallery geometry, parent transforms,
// camera matrices, raycasting and projection below use the production Three code.
registerHooks({ resolve(specifier, context, next) { return next(specifier.startsWith('.') && !/\.[cm]?js$/.test(specifier) ? `${specifier}.js` : specifier, context) } })
const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, drawImage() {} }
if (!globalThis.document) globalThis.document = {
  createElement: () => ({ width: 1, height: 1, getContext: () => context }),
  createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_value) {} }),
  querySelector: () => null,
}
const { makeGallery } = await import('../src/gallery.js')

export const filmViewports = [[390, 844], [640, 560], [1024, 768], [1280, 720], [1260, 540], [800, 450]]
export const frameStyles = ['细金线', '无框悬浮', '曜石黑', '拍立得', '雾面银']
export const mixedPhotoRatios = [.65, 1, 1.5, 2.2, 4, 1]
export function setupFilmGallery(style = '经典环绕', width = 1280, height = 720, { ratios = mixedPhotoRatios, shifted = false, fov = 40, treeYaw = .2 } = {}) {
  const camera = new T.PerspectiveCamera(fov, width / height, .3, 150)
  camera.position.set(1.2, 3.45, Math.max(44, 18 / camera.aspect))
  camera.lookAt(0, 2.1, 0)
  // Match scene.resize(): the ordinary scene has an offset; film clears it.
  if (width >= 760) camera.setViewOffset(width, height, -width * .083, -height * .005, width, height)
  else camera.setViewOffset(width, height, 0, height * .095, width, height)
  if (!shifted) camera.clearViewOffset()
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
  const gallery = makeGallery(true, { capabilities: { getMaxAnisotropy: () => 1 }, domElement: { clientWidth: width, clientHeight: height } })
  const items = ratios.map((ratio, index) => ({ id: String(index), ratio, url: 'data:unused' }))
  gallery.update(items)
  gallery.update(items)
  const tree = new T.Group()
  tree.rotation.y = treeYaw
  tree.add(gallery.root)
  gallery.setDirector({ enabled: true, style })
  return { gallery, camera, tree, items, width, height, style }
}
export function projectionOf(camera) {
  return { x: camera.projectionMatrix.elements[8], y: camera.projectionMatrix.elements[9], fov: camera.fov }
}
export function drawFilmGallery(state, phase, dt = 1 / 60, index = 0) {
  state.gallery.setFilm({ active: true, index, phase, side: -1 })
  state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, 7.2 * phase, dt, state.tree.rotation.y, projectionOf(state.camera))
  state.gallery.root.updateWorldMatrix(true, true)
}
export function poseFor(state, phase, index = 0, role = 0) {
  const count = state.items.length, hero = state.items[index % count], item = state.items[(index + role) % count]
  return filmPose(state.style, index, phase * 7.2, state.camera.aspect, item.ratio, role, hero.ratio, state.height, count, projectionOf(state.camera), state.items.map(item => item.ratio))
}
export function visibleTransforms(state) {
  return state.gallery.root.children.filter(group => group.children[0].children.some(mesh => mesh.visible && mesh.material?.opacity > .01)).map(group => ({ position: group.position.toArray(), quaternion: group.quaternion.toArray(), scale: group.scale.toArray(), pivot: group.children[0].scale.toArray(), opacity: group.children[0].children.map(mesh => mesh.material?.opacity) }))
}

// Independently project every vertex of every visible frame mesh, not just the
// art plane (nor gallery.screenLayout's own bounds calculation). Shadows are a
// transparent backdrop and are hidden by the real director path.
export function projectGalleryGeometry(state, { includeTransparent = false } = {}) {
  const { camera, gallery, width, height } = state
  camera.updateMatrixWorld(true);gallery.root.updateWorldMatrix(true, true)
  const result = [], point = new T.Vector3(), matrix = new T.Matrix4()
  for (const group of gallery.root.children) {
    const pivot = group.children[0], art = pivot.children[6], opacity = art.material.opacity
    if (!includeTransparent && opacity <= .02) continue
    const rect = [Infinity, Infinity, -Infinity, -Infinity], artRect = [Infinity, Infinity, -Infinity, -Infinity]
    let vertices = 0, meshes = 0
    for (const mesh of pivot.children) {
      if (!mesh.isMesh || !mesh.visible || (!includeTransparent && mesh.material.opacity <= .02)) continue
      const positions = mesh.geometry.getAttribute('position')
      if (!positions) continue
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld)
      for (let vertex = 0; vertex < positions.count; vertex++) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix)
        const x = (point.x + 1) * width / 2, y = (1 - point.y) * height / 2
        rect[0] = Math.min(rect[0], x);rect[1] = Math.min(rect[1], y)
        rect[2] = Math.max(rect[2], x);rect[3] = Math.max(rect[3], y)
        if (mesh === art) {
          artRect[0] = Math.min(artRect[0], x);artRect[1] = Math.min(artRect[1], y)
          artRect[2] = Math.max(artRect[2], x);artRect[3] = Math.max(artRect[3], y)
        }
      }
      vertices += positions.count;meshes++
    }
    result.push({ id: art.userData.id, rect, artRect, opacity, vertices, meshes })
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const camera = new T.PerspectiveCamera(40, 16 / 9, .3, 150)
  camera.setViewOffset(1280, 720, -1280 * .083, -720 * .005, 1280, 720)
  console.log('Three projection offset', { projection: projectionOf(camera), opticalAxisNdc: new T.Vector3(0, 0, -9.2).project(camera).toArray() })
  for (const style of filmStyles) for (const shifted of [false, true]) {
    const state = setupFilmGallery(style, 1280, 720, { shifted })
    state.gallery.setStyle('拍立得')
    drawFilmGallery(state, .08, 1 / 60, 4)
    console.log(style, shifted ? 'offset stress camera' : 'scene film camera', { pose: poseFor(state, .08, 4), cards: projectGalleryGeometry(state) })
    state.gallery.dispose()
  }
}
