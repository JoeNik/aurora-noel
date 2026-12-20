import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmStyles, filmTitleRects, filmControlsRects, springAxis } from '../src/film-choreography.js'
import { filmPhotoPhase } from '../src/film-direction.js'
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
    assert.ok(silver.edge < .09, `snow-night moulding should stay under .09 world units, got ${silver.edge}`)
    assert.ok(polaroid.totalHeight < 1.32, `polaroid outer height should stay under 1.32, got ${polaroid.totalHeight}`)
  } finally { state.gallery.dispose() }
})

test('polaroid paper opening, reveal and art align across photo ratios', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1, .65, 1.5, 4] })
  try {
    state.gallery.setStyle('拍立得')
    for (const group of state.gallery.root.children) {
      const [, frame, , , reveal, , art] = group.children[0].children
      const opening = new T.Box2().setFromPoints(frame.geometry.parameters.shapes.holes[0].getPoints())
      art.geometry.computeBoundingBox(); frame.geometry.computeBoundingBox()
      const photo = art.geometry.boundingBox.clone().translate(art.position)
      assert.ok(frame.geometry.boundingBox.max.z < art.position.z, 'paper front stays behind the photograph so its opening cannot cover the crop')
      for (const edge of ['min', 'max']) for (const axis of ['x', 'y']) {
        assert.ok(Math.abs(photo[edge][axis] - opening[edge][axis]) < 1e-6,
          `${edge}.${axis}: photo ${photo[edge][axis]} does not meet paper opening ${opening[edge][axis]}`)
      }
      assert.equal(reveal.position.y, art.position.y)
      const paperXY = new T.Box2(new T.Vector2(frame.geometry.boundingBox.min.x, frame.geometry.boundingBox.min.y), new T.Vector2(frame.geometry.boundingBox.max.x, frame.geometry.boundingBox.max.y))
      assert.ok(paperXY.containsBox(new T.Box2(new T.Vector2(photo.min.x, photo.min.y), new T.Vector2(photo.max.x, photo.max.y))), 'the paper surrounds the photograph in XY without being in front of it')
      const [trim, inlay] = group.children[0].children.slice(2, 4)
      assert.equal(trim.visible, false, 'cream paper has no metallic nested border')
      assert.equal(inlay.visible, false, 'cream paper has no inset metallic outline')
      const paper = frame.geometry.boundingBox
      const topMargin = paper.max.y - photo.max.y
      const bottomMargin = photo.min.y - paper.min.y
      assert.ok(bottomMargin > topMargin * 1.8, `signature footer is visibly wider than the top edge: ${bottomMargin} vs ${topMargin}`)
    }
  } finally { state.gallery.dispose() }
})

function geometryColors(mesh) {
  const attribute = mesh.geometry.getAttribute('color'), colors = new Set()
  if (attribute) for (let vertex = 0; vertex < attribute.count; vertex++) colors.add(new T.Color().fromBufferAttribute(attribute, vertex).getHexString())
  return colors
}

function decorationSignature(pivot) {
  return pivot.children.slice(7, 9).map(mesh => ({
    visible: mesh.visible,
    positions: Array.from(mesh.geometry.getAttribute('position')?.array || []),
    colors: Array.from(mesh.geometry.getAttribute('color')?.array || []),
    material: mesh.material.type,
  }))
}

test('five saved frame ids resolve to distinct ice, ink, pine, cream and snow-night designs', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] }), signatures = []
  try {
    const pivot = state.gallery.root.children[0].children[0]
    const [, frame, trim, inlay, , mat, art, needles, accents] = pivot.children
    for (const style of frameStyles) {
      state.gallery.setStyle(style)
      frame.geometry.computeBoundingBox()
      const size = frame.geometry.boundingBox.getSize(new T.Vector3())
      signatures.push(JSON.stringify({ color: frame.material.color.getHexString(), size: size.toArray(), details: decorationSignature(pivot) }))
      assert.equal(trim.visible, false, `${style}: no nested metal perimeter`)
      assert.equal(inlay.visible, false, `${style}: no inset metallic outline`)
      if (style === '细金线') {
        assert.ok(size.x - 1.12 < .06, 'ice-viewfinder keeps a narrow rim')
        assert.ok(frame.material.transparent && frame.material.opacity > .15 && frame.material.opacity < .85, 'ice-viewfinder rim is genuinely translucent')
        assert.ok(accents.visible && accents.geometry.getAttribute('position').count >= 24, 'four corner reticles have real geometry')
        const colors = geometryColors(accents)
        assert.ok(colors.has('b7e5eb') && colors.has('f4fcff'), 'ice reticles carry cyan and icy-white highlights')
        assert.equal(mat.visible, false)
      } else if (style === '无框悬浮') {
        assert.equal(frame.visible, false, 'ink surrounds a floating print, not another heavy rim')
        assert.ok(art.material.alphaMap, 'ink print retains its independent soft photo silhouette')
        assert.ok(accents.visible && accents.material.isMeshBasicMaterial && accents.material.vertexColors, 'pigment uses real, unlit multicolour geometry')
        const colors = geometryColors(accents)
        for (const color of ['e75156', 'e4b85e', '287259']) assert.ok(colors.has(color), `ink contains its approved warm-red, gold and pine-green pigments: ${color}`)
        const pigmentArea = new Map(), positions = accents.geometry.getAttribute('position'), pigment = accents.geometry.getAttribute('color')
        for (let vertex = 0; vertex < positions.count; vertex += 3) {
          const a = new T.Vector3().fromBufferAttribute(positions, vertex), b = new T.Vector3().fromBufferAttribute(positions, vertex + 1), c = new T.Vector3().fromBufferAttribute(positions, vertex + 2)
          const color = new T.Color().fromBufferAttribute(pigment, vertex).getHexString()
          pigmentArea.set(color, (pigmentArea.get(color) || 0) + b.sub(a).cross(c.sub(a)).length() / 2)
        }
        const area = [...pigmentArea.values()].reduce((sum, value) => sum + value, 0), coreArea = ['e75156', 'e4b85e', '287259', 'f5a640'].reduce((sum, color) => sum + (pigmentArea.get(color) || 0), 0)
        assert.ok(coreArea > area * .8, 'wide paint strokes are predominantly warm red, gold and pine green rather than cyan/purple')
      } else if (style === '曜石黑') {
        assert.equal(frame.material.color.getHexString(), '173e33', 'pine-green replaces the old dark-wood finish')
        assert.ok(needles.visible && needles.isMesh && needles.geometry.getAttribute('position').count > 120, 'pine has tapered needle triangles, not a wood-grain outline')
        assert.ok(geometryColors(needles).size >= 3, 'pine needles have dimensional green colour variation')
        const colors = geometryColors(accents)
        for (const color of ['b8334a', 'e5bf71', 'f9f2da']) assert.ok(colors.has(color), `pine includes berry, gold and snow pigments: ${color}`)
      } else if (style === '拍立得') {
        assert.equal(frame.material.color.getHexString(), 'f5f0e4')
        assert.ok(size.y < 1.32 && art.position.y > .06, 'cream paper has a clear, film-compatible footer')
        assert.equal(needles.visible, false)
        assert.equal(accents.visible, false, 'paper stays uncluttered')
      } else {
        assert.equal(frame.material.color.getHexString(), '641f32', 'snow-night uses wine-red paper')
        assert.ok(frame.material.roughness >= .72 && frame.material.metalness <= .05)
        assert.ok(accents.visible && accents.geometry.getAttribute('position').count > 100, 'snowflakes and stars are actual corner decorations')
        const colors = geometryColors(accents)
        assert.ok(colors.has('e9c578') && colors.has('fff4df'), 'snow-night combines gold stars and pale snowflakes')
      }
    }
    assert.equal(new Set(signatures).size, 5, 'persisted IDs have different material and ornament geometry, not labels alone')
  } finally { state.gallery.dispose() }
})

test('frame ornament geometry and colours regenerate deterministically after aspect and style changes', () => {
  const first = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [.4, 1, 4] })
  const second = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [.4, 1, 4] })
  try {
    for (const style of frameStyles.filter(style => style !== '拍立得')) {
      first.gallery.setStyle(style)
      const expected = first.gallery.root.children.map(group => decorationSignature(group.children[0]))
      assert.ok(expected.every(details => details.some(detail => detail.visible && detail.positions.length > 0)), `${style}: deterministic output is nonempty geometry`)
      first.gallery.update(first.items.map(item => ({ ...item, adjustment: { shape: 'square' } })))
      first.gallery.setStyle('拍立得')
      first.gallery.update(first.items)
      first.gallery.setStyle(style)
      second.gallery.setStyle(style)
      for (const [index, group] of first.gallery.root.children.entries()) {
        assert.deepEqual(decorationSignature(group.children[0]), expected[index], `${style}: rebuilding cannot reshuffle decorations`)
        assert.deepEqual(decorationSignature(second.gallery.root.children[index].children[0]), expected[index], `${style}: fresh galleries share deterministic decoration`)
      }
    }
  } finally { first.gallery.dispose(); second.gallery.dispose() }
})

test('album frame rims have no nested outlines or reveal covering the cropped photograph', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [.4, .65, 1, 1.5, 4] })
  try {
    for (const style of frameStyles) {
      state.gallery.setStyle(style)
      for (const group of state.gallery.root.children) {
        const [, frame, trim, inlay, reveal, mat, art] = group.children[0].children
        assert.equal(trim.visible, false, `${style}: no second perimeter trim`)
        assert.equal(inlay.visible, false, `${style}: no inset metallic outline`)
        assert.equal(reveal.visible, false, `${style}: no grey reveal at the photograph edge`)
        art.geometry.computeBoundingBox()
        const photo = art.geometry.boundingBox.clone().translate(art.position)
        if (style === '无框悬浮') {
          assert.equal(frame.visible, false)
          assert.equal(mat.visible, true, 'frameless print keeps a discreet paper backing')
          mat.geometry.computeBoundingBox()
          const backing = mat.geometry.boundingBox.clone().translate(mat.position)
          assert.ok(backing.min.x >= photo.min.x && backing.max.x <= photo.max.x)
          assert.ok(backing.min.y >= photo.min.y && backing.max.y <= photo.max.y)
          assert.ok(backing.max.z < photo.min.z)
          continue
        }
        assert.equal(frame.geometry.parameters.options.bevelEnabled, false, `${style}: bevel cannot extend across the photo opening`)
        const opening = new T.Box2().setFromPoints(frame.geometry.parameters.shapes.holes[0].getPoints())
        for (const edge of ['min', 'max']) for (const axis of ['x', 'y']) {
          assert.ok(Math.abs(photo[edge][axis] - opening[edge][axis]) < 1e-6, `${style}: opening meets the crop exactly`)
        }
        frame.geometry.computeBoundingBox()
        assert.ok(frame.geometry.boundingBox.max.z < photo.min.z, `${style}: photograph is the front face`)
        assert.ok(photo.min.z - frame.geometry.boundingBox.max.z <= .001, `${style}: almost-flush print prevents a parallax slit at the opening`)
        assert.ok(frame.geometry.boundingBox.getSize(new T.Vector3()).z <= .04, `${style}: thin album material, not a deep metal box`)
      }
    }
  } finally { state.gallery.dispose() }
})

test('album material finishes stay warm and restrained rather than polished metal', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] })
  try {
    for (const [style, color, roughness, metalness] of [
      ['细金线', 'd8e9e8', .72, .05], ['曜石黑', '173e33', .8, .05],
      ['拍立得', 'f5f0e4', .9, 0], ['雾面银', '641f32', .72, .05],
    ]) {
      state.gallery.setStyle(style)
      const material = state.gallery.root.children[0].children[0].children[1].material
      assert.equal(material.color.getHexString(), color, `${style}: real material matches picker sample`)
      assert.ok(material.roughness >= roughness, `${style}: restrained roughness`)
      assert.ok(material.metalness <= metalness, `${style}: no generic shiny finish`)
    }
  } finally { state.gallery.dispose() }
})

// Clip actual triangles against the aperture: vertices alone would miss a large
// triangle whose edges bridge the photo even though its three corners are outside.
function triangleOpeningArea(triangle, photo) {
  let polygon = triangle.map(point => [point.x, point.y])
  for (const [axis, edge, sign] of [[0, photo.min.x + 1e-6, 1], [0, photo.max.x - 1e-6, -1], [1, photo.min.y + 1e-6, 1], [1, photo.max.y - 1e-6, -1]]) {
    const output = []
    for (let index = 0; index < polygon.length; index++) {
      const a = polygon[index], b = polygon[(index + 1) % polygon.length]
      const insideA = (a[axis] - edge) * sign >= 0, insideB = (b[axis] - edge) * sign >= 0
      if (insideA) output.push(a)
      if (insideA !== insideB) {
        const t = (edge - a[axis]) / (b[axis] - a[axis])
        output.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    polygon = output
  }
  return Math.abs(polygon.reduce((area, a, index) => {
    const b = polygon[(index + 1) % polygon.length]
    return area + a[0] * b[1] - a[1] * b[0]
  }, 0)) / 2
}

test('all visible decoration triangles avoid photo openings and stay inside the existing film envelope at extreme ratios', () => {
  const ratios = [.05, .25, .4, .75, 1, 4 / 3, 4, 12]
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios })
  try {
    state.gallery.setDirector({ enabled: false })
    for (const style of frameStyles) {
      state.gallery.setStyle(style)
      for (const group of state.gallery.root.children) {
        const pivot = group.children[0], [, , , , , backing, art] = pivot.children
        art.geometry.computeBoundingBox()
        const photo = art.geometry.boundingBox.clone().translate(art.position)
        const width = art.geometry.parameters.width, height = art.geometry.parameters.height
        const limitX = (width * 1.18 + .20) / 2, limitY = (height * 1.30 + .20) / 2
        let decorations = 0
        for (const mesh of pivot.children) {
          if (!mesh.visible || mesh === art || mesh === backing || mesh === pivot.children[0]) continue
          const positions = mesh.geometry.getAttribute('position')
          assert.ok(positions?.count > 0, `${style}: visible decoration is not an empty tag`)
          mesh.updateMatrix()
          const points = Array.from({ length: positions.count }, (_, index) => new T.Vector3().fromBufferAttribute(positions, index).applyMatrix4(mesh.matrix))
          for (const point of points) {
            assert.ok(Number.isFinite(point.x + point.y + point.z), `${style}: finite geometry at ${width / height}:1`)
            assert.ok(Math.abs(point.x) <= limitX + 1e-6 && Math.abs(point.y) <= limitY + 1e-6, `${style}: ornament exceeds pre-existing film envelope at ${point.toArray()}`)
            assert.ok(!(point.x > photo.min.x + 1e-6 && point.x < photo.max.x - 1e-6 && point.y > photo.min.y + 1e-6 && point.y < photo.max.y - 1e-6), `${style}: ornament vertex enters the photo at ${point.toArray()}`)
          }
          const indices = mesh.geometry.getIndex(), count = indices?.count ?? points.length
          for (let index = 0; index < count; index += 3) {
            const triangle = [0, 1, 2].map(offset => points[indices ? indices.getX(index + offset) : index + offset])
            assert.ok(triangleOpeningArea(triangle, photo) < 1e-11, `${style}: a decoration triangle crosses the photo opening`)
          }
          decorations++
        }
        assert.ok(decorations >= 1, `${style}: verified real visible geometry`)
        if (style !== '拍立得') assert.ok(pivot.children.slice(7, 9).some(mesh => mesh.visible && mesh.geometry.getAttribute('position')?.count > 0), `${style}: dedicated ornament mesh, not just a recoloured frame`)
      }
    }
  } finally { state.gallery.dispose() }
})

test('all saved frame ids keep adjusted crop ratios and photo UV intact', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [.4, .65, 1, 1.5, 4] })
  try {
    for (const [shape, expectedRatio] of [['original', null], ['portrait', .75], ['landscape', 4 / 3], ['square', 1]]) {
      state.gallery.update(state.items.map(item => ({ ...item, adjustment: { shape, zoom: 2.3, offsetX: .67, offsetY: -.82 } })))
      for (const style of frameStyles) {
        state.gallery.setStyle(style)
        for (const [index, group] of state.gallery.root.children.entries()) {
          const art = group.children[0].children[6]
          const ratio = expectedRatio ?? state.items[index].ratio
          assert.ok(Math.abs(art.geometry.parameters.width / art.geometry.parameters.height - ratio) < 1e-12, `${style} keeps ${shape} crop ratio ${ratio}`)
          assert.deepEqual(Array.from(art.geometry.getAttribute('uv').array), [0, 1, 1, 1, 0, 0, 1, 0])
          assert.equal(art.material.isMeshBasicMaterial, true)
          assert.equal(art.material.toneMapped, false)
          assert.equal(art.material.fog, false)
        }
      }
    }
  } finally { state.gallery.dispose() }
})

test('rebuilding and removing album frames releases every replaced frame geometry', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] })
  const pivot = state.gallery.root.children[0].children[0], watched = []
  const watch = () => {
    for (const mesh of pivot.children.slice(1, 9)) {
      const entry = { geometry: mesh.geometry, count: 0 }
      entry.geometry.addEventListener('dispose', () => { entry.count++ })
      watched.push(entry)
    }
  }
  try {
    for (const style of [...frameStyles, '拍立得']) { watch(); state.gallery.setStyle(style) }
    watch()
  } finally { state.gallery.dispose() }
  for (const entry of watched) assert.equal(entry.count, 1, 'release hidden compatibility meshes exactly once too')
})

test('geometry, shared materials and GPU textures are each released once across rebuild and card removal', () => {
  const originalLoad = T.TextureLoader.prototype.load, pending = [], watched = new Map()
  T.TextureLoader.prototype.load = function (_url, loaded) { pending.push(loaded); return new T.Texture() }
  const watch = resource => {
    if (!resource || watched.has(resource)) return
    const entry = { type: resource.type || resource.constructor.name, count: 0 }
    resource.addEventListener('dispose', () => entry.count++)
    watched.set(resource, entry)
  }
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] })
  const capture = () => state.gallery.root.traverse(object => {
    watch(object.geometry)
    for (const material of object.material ? [object.material].flat() : []) {
      watch(material)
      for (const value of Object.values(material)) if (value?.isTexture) watch(value)
    }
  })
  try {
    const texture = new T.Texture({ naturalWidth: 1800, naturalHeight: 1200 })
    watch(texture)
    pending[0](texture)
    capture()
    for (const style of frameStyles) {
      state.gallery.setStyle(style)
      capture()
      state.gallery.update(state.items.map(item => ({ ...item, adjustment: { shape: 'portrait', zoom: 2.1 } })))
      capture()
    }
    state.gallery.update([])
    assert.ok(watched.size > 50, 'exercise actual replaced GPU resources, not only mesh names')
    for (const entry of watched.values()) assert.equal(entry.count, 1, `${entry.type} is released exactly once after rebuild/removal`)
    state.gallery.dispose()
    for (const entry of watched.values()) assert.equal(entry.count, 1, 'repeated final dispose cannot release resources twice')
    const late = new T.Texture({ naturalWidth: 500, naturalHeight: 500 })
    watch(late)
    pending[0](late)
    assert.equal(watched.get(late).count, 1, 'an image finishing after removal is disposed too')
  } finally { state.gallery.dispose(); T.TextureLoader.prototype.load = originalLoad }
})

test('ice transparency survives director fades while pigment and photo keep their own opacity', () => {
  const state = setupFilmGallery('温柔慢镜', 1280, 720, { ratios: [1] })
  try {
    const [, frame, , , , , art, , accents] = state.gallery.root.children[0].children[0].children
    state.gallery.setStyle('细金线')
    state.gallery.setDirector({ enabled: false })
    const iceOpacity = frame.material.opacity
    assert.ok(iceOpacity > 0 && iceOpacity < .85, 'ice has a real translucent base, not only a pale label')
    assert.equal(frame.material.transparent, true)
    state.gallery.setDirector({ enabled: true, style: '温柔慢镜' })
    drawFilmGallery(state, .015)
    assert.ok(art.material.opacity > 0 && art.material.opacity < 1)
    assert.ok(Math.abs(frame.material.opacity - art.material.opacity * iceOpacity) < 1e-9, 'film opacity multiplies intrinsic glass opacity')
    state.gallery.setDirector({ enabled: false })
    assert.equal(frame.material.opacity, iceOpacity)
    assert.equal(art.material.opacity, 1)
    state.gallery.setStyle('无框悬浮')
    assert.equal(accents.material.opacity, 1, 'paint is not made glassy by the preceding frame style')
    state.gallery.setStyle('雾面银')
    assert.equal(frame.material.transparent, false, 'switching away from glass restores opaque paper')
    assert.equal(frame.material.opacity, 1)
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

test('ordinary opened frames stay centered while the tree keeps rotating in desktop and phone viewports', () => {
  for (const [width, height, distance] of [[390, 844, 29.5], [390, 844, 42.64], [1280, 720, 29.5]]) {
    const state = setupFilmGallery('经典环绕', width, height, { ratios: [.65, 1.5, 4, 12], shifted: true, treeYaw: .4 })
    try {
      // Cover both mobile cold-start and the desktop-to-phone resize, which retains camera distance.
      state.camera.position.set(0, 3.45, distance)
      state.camera.lookAt(0, .74, 0)
      state.camera.updateMatrixWorld(true)
      state.gallery.setDirector({ enabled: false })
      for (const style of frameStyles) {
        state.gallery.setStyle(style)
        for (const openedId of ['0', '1', '2']) {
          if (state.gallery.isOpen()) state.gallery.close()
          assert.equal(state.gallery.tapById(openedId), true)
          for (let frame = 0; frame < 120; frame++) {
            // Same order as scene.tick: hand-target projection, tree self-rotation, Gallery pose, render.
            state.gallery.screenLayout(state.camera)
            state.tree.rotation.y += .12 / 60
            state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, frame / 60, 1 / 60, state.tree.rotation.y)
            state.tree.updateMatrixWorld(true)
          }
          const photo = projectGalleryGeometry(state).find(photo => photo.id === openedId)
          const [left, top, right, bottom] = photo.rect
          assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height,
            `${style} ${width}x${height} camera ${distance} card ${openedId}: full opened frame is clipped: ${photo.rect}`)
          const center = state.gallery.root.children[Number(openedId)].getWorldPosition(new T.Vector3()).project(state.camera)
          assert.ok(Math.abs(center.x) * width / 2 < 2 && Math.abs(center.y) * height / 2 < 2,
            `${style} ${width}x${height} card ${openedId}: open spring drifted off screen centre: ${center.toArray()}`)
          if (openedId === '1') {
            state.gallery.close()
            for (let frame = 0; frame < 120; frame++) {
              state.gallery.screenLayout(state.camera)
              state.tree.rotation.y += .12 / 60
              state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, frame / 60, 1 / 60, state.tree.rotation.y)
              state.tree.updateMatrixWorld(true)
            }
            assert.equal(state.gallery.tapById(openedId), true, `${style}: reopen the same frame after spring reset`)
            for (let frame = 0; frame < 120; frame++) {
              state.gallery.screenLayout(state.camera)
              state.tree.rotation.y += .12 / 60
              state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, frame / 60, 1 / 60, state.tree.rotation.y)
              state.tree.updateMatrixWorld(true)
            }
            const reopened = projectGalleryGeometry(state).find(photo => photo.id === openedId)
            assert.ok(reopened.rect[0] >= 0 && reopened.rect[2] <= width,
              `${style} ${width}x${height}: reopening a reset frame drifts outside the viewport: ${reopened.rect}`)
          }
        }
      }
    } finally { state.gallery.dispose() }
  }
})

function ordinarySpringFixture() {
  const state = setupFilmGallery('经典环绕', 390, 844, { ratios: [1, 1.5, 1], shifted: true, treeYaw: .4 })
  state.camera.position.set(0, 3.45, 29.5);state.camera.lookAt(0, .74, 0);state.camera.updateMatrixWorld(true)
  state.gallery.setDirector({ enabled: false })
  state.tick = count => {
    for (let frame = 0; frame < count; frame++) {
      state.gallery.screenLayout(state.camera)
      state.tree.rotation.y += .12 / 60
      state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, frame / 60, 1 / 60, state.tree.rotation.y)
      state.tree.updateMatrixWorld(true)
    }
  }
  state.world = id => state.gallery.root.children.find(group => group.children[0].children[6].userData.id === id).getWorldPosition(new T.Vector3())
  return state
}

function assertFreshOpenSpring(state, id, label) {
  state.gallery.root.updateWorldMatrix(true, true)
  const start = state.world(id)
  state.camera.updateMatrixWorld(true)
  const target = new T.Vector3(0, 0, .5).unproject(state.camera).sub(state.camera.position).normalize().multiplyScalar(5.7).add(state.camera.position)
  const expected = start.clone(), velocity = new T.Vector3()
  for (let frame = 0; frame < 5; frame++) {
    if (frame === 0) {
      // The tree rotates before the first active frame seeds its world-space spring.
      state.tree.rotation.y += .12 / 60
      state.gallery.root.updateWorldMatrix(true, true)
      expected.copy(state.world(id))
      state.tree.rotation.y -= .12 / 60
    }
    for (const axis of ['x', 'y', 'z']) {
      const next = springAxis(expected[axis], velocity[axis], target[axis], 1 / 60, 11, .68)
      expected[axis] = next.position;velocity[axis] = next.velocity
    }
    state.tick(1)
    assert.ok(state.world(id).distanceTo(expected) < 1e-8,
      `${label} frame ${frame}: world spring was reset or reused stale state; actual ${state.world(id).toArray()} expected ${expected.toArray()}`)
  }
}

test('rapid photo switches preserve opened spring inertia while old cards return home', () => {
  for (const [from, to] of [['0', '1'], ['1', '0']]) {
    const state = ordinarySpringFixture()
    try {
      state.gallery.tapById(from);state.tick(20)
      state.gallery.tapById(to)
      assertFreshOpenSpring(state, to, `${from} to ${to}`)
    } finally { state.gallery.dispose() }
  }
})

test('demoting a world-space opening resets its velocity before the local return spring', () => {
  const state = ordinarySpringFixture()
  try {
    const returning=state.gallery.root.children[0],home=returning.position.clone()
    state.gallery.tapById('0');state.tick(120)
    state.gallery.tapById('1');state.tick(1)
    state.gallery.tapById('0');state.tick(1)
    state.gallery.close()
    const expected=returning.position.clone(),velocity=new T.Vector3()
    for(let frame=0;frame<5;frame++){
      for(const axis of ['x','y','z']){
        const next=springAxis(expected[axis],velocity[axis],home[axis],1/60,11,.68)
        expected[axis]=next.position;velocity[axis]=next.velocity
      }
      state.gallery.frame(state.camera,{active:false,x:0,y:0},frame/60,1/60,state.tree.rotation.y)
      assert.ok(returning.position.distanceTo(expected)<1e-8,
        `return frame ${frame}: stale world-space velocity leaked into local return: ${returning.position.toArray()} expected ${expected.toArray()}`)
      state.tree.rotation.y+=.12/60;state.tree.updateMatrixWorld(true)
    }
  } finally { state.gallery.dispose() }
})

test('leaving director playback seeds the reopened spring from its current visible world position', () => {
  const state = ordinarySpringFixture()
  try {
    state.gallery.tapById('1');state.tick(120)
    state.gallery.setDirector({ enabled: true, style: '经典环绕' })
    state.gallery.setFilm({ active: true, index: 2, phase: .5 })
    state.tick(120)
    state.gallery.setDirector({ enabled: false })
    assertFreshOpenSpring(state, '1', 'director exit')
  } finally { state.gallery.dispose() }
})

test('removing and recreating an opened photo ID cannot reuse the removed cards world spring', () => {
  const state = ordinarySpringFixture()
  try {
    state.gallery.tapById('1');state.tick(120)
    state.gallery.update([])
    state.gallery.update(state.items)
    state.gallery.update(state.items)
    state.gallery.tapById('1')
    assertFreshOpenSpring(state, '1', 'same ID recreated')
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

test('held single director hero world position matches its shared Three-camera pose', () => {
  const state = setupFilmGallery('经典环绕', 1280, 720)
  try {
    const phase = .5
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

test('gallery applies the supplied photo rhythm to the single hero pose', () => {
  const rhythm = { hold: .94 }, phase = .1, mapped = filmPhotoPhase(phase, rhythm)
  const first = setupFilmGallery('经典环绕', 1280, 720, { ratios: [1, 1, 1] })
  const expected = setupFilmGallery('经典环绕', 1280, 720, { ratios: [1, 1, 1] })
  try {
    first.gallery.setFilm({ rhythm, active: true, index: 0, phase })
    expected.gallery.setFilm({ active: true, index: 0, phase: mapped })
    for (const state of [first, expected]) {
      state.gallery.frame(state.camera, { active: false, x: 0, y: 0 }, 3, 0, state.tree.rotation.y, projectionOf(state.camera))
    }
    assert.deepEqual(visibleTransforms(first), visibleTransforms(expected))
    assert.equal(visibleTransforms(first).length, 1, 'only the current hero remains visible')
  } finally { first.gallery.dispose(); expected.gallery.dispose() }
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
