import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmPose, filmStyles } from '../src/film-choreography.js'

// Independently project all front/back corners of the modeled outer frame through
// Three's real perspective camera, including the scene's viewOffset matrix.
function project(pose, aspect, ratio, fov = 40, viewOffset = {}) {
  const camera = new T.PerspectiveCamera(fov, aspect, .1, 150)
  if (viewOffset.enabled) camera.setViewOffset(viewOffset.width, viewOffset.height, viewOffset.offsetX, viewOffset.offsetY, viewOffset.width, viewOffset.height)
  camera.updateProjectionMatrix()
  const height = 2 * pose.depth * Math.tan(T.MathUtils.degToRad(fov / 2))
  const card = new T.Object3D()
  card.position.set(pose.x * height * aspect, pose.y * height, -pose.depth)
  card.rotation.y = pose.rotation
  card.scale.setScalar(height * pose.size / 1.12)
  card.updateMatrixWorld(true)
  const width = 1.12 * ratio * 1.18 + .20, frameHeight = 1.12 * 1.30 + .20
  const rect = [Infinity, Infinity, -Infinity, -Infinity]
  for (const x of [-width / 2, width / 2]) for (const y of [-frameHeight / 2, frameHeight / 2]) for (const z of [-.07, .07]) {
    const point = new T.Vector3(x, y, z).applyMatrix4(card.matrixWorld).project(camera)
    rect[0] = Math.min(rect[0], point.x); rect[1] = Math.min(rect[1], point.y)
    rect[2] = Math.max(rect[2], point.x); rect[3] = Math.max(rect[3], point.y)
  }
  return rect
}
const overlaps = (a, b, gap = .012) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap
const viewports = [[390, 844], [640, 560], [1024, 768], [1280, 720], [1260, 540], [800, 450]]
const ratios = [.65, 1, 1.5, 2.2, 4]
const mixedRatios = [.65, 1, 1.5, 2.2, 4, 1]

function assertPose(style, aspect, ratio, heroAspect, role, height, count, allRatios, time = 3.6, slot = 0, previous) {
  const pose = filmPose(style, slot, time, aspect, ratio, role, heroAspect, height, count, {}, allRatios)
  const context = `${style} role ${role}, ${aspect}, photo ${ratio}, t=${time.toFixed(3)}, slot ${slot}`
  for (const field of ['x', 'y', 'size', 'depth', 'rotation', 'opacity', 'halfWidth', 'halfHeight']) assert(Number.isFinite(pose[field]), `${context}: non-finite ${field}`)
  assert(pose.size > 0 && pose.depth > 0 && pose.opacity >= 0 && pose.opacity <= 1, `${context}: invalid pose`)
  const rect = project(pose, aspect, ratio)
  assert(rect[0] >= -1 + 1e-7 && rect[2] <= 1 - 1e-7 && rect[1] >= -1 + 1e-7 && rect[3] <= 1 - 1e-7, `${context}: full projected frame outside viewport: ${rect}`)
  assert(rect[1] >= -.72 - 1e-7, `${context}: frame enters controls: ${rect}`)
  assert(Math.abs(pose.targetX)<1e-8,`${style}: the hero photograph target remains at the center`)
  const minSize = Math.max(60 / Math.min(1, ratio), 96 / Math.max(1, ratio)) / height
  assert(pose.size >= minSize - 1e-7, `${context}: image below 60/96px edges (${pose.size * height * Math.min(1, ratio)}/${pose.size * height * Math.max(1, ratio)}px)`)
  if (previous) {
    assert(Math.hypot(pose.x - previous.x, pose.y - previous.y) < .04, `${context}: position discontinuity`)
    assert(Math.abs(pose.rotation - previous.rotation) < .04, `${context}: rotation discontinuity`)
  }
  return { pose, rect }
}

test('each film style moves one real frame through entrance, hold and exit', () => {
  const aspect = 4 / 3, ratios = [.65, 1.5, 4]
  for (let frame = 0; frame <= 120; frame++) {
    const previousTime = Math.max(0, frame - 1) / 120 * 7.2, time = frame / 120 * 7.2
    const roles = filmPose('经典环绕', 3, time, aspect, ratios[0], 0, ratios[0], 768, ratios.length, {}, ratios).photos
    assert.deepEqual(roles,[0])
    const poses = roles.map(role => assertPose('经典环绕', aspect, ratios[role], ratios[0], role, 768, ratios.length, ratios, time, 3,
      frame ? filmPose('经典环绕', 3, previousTime, aspect, ratios[role], role, ratios[0], 768, ratios.length, {}, ratios) : null))
    for (let a = 0; a < poses.length; a++) for (let b = a + 1; b < poses.length; b++) assert(!overlaps(poses[a].rect, poses[b].rect), `roles ${a}/${b} overlap at frame ${frame}`)
  }
})

test('mixed real photo ratios share one stage and stay legible and collision-free across viewports', () => {
  for (const style of filmStyles) for (const [width, height] of viewports) {
    const aspect = width / height, heroAspect = mixedRatios[0]
    const first = filmPose(style, 0, 3.6, aspect, heroAspect, 0, heroAspect, height, mixedRatios.length, {}, mixedRatios)
    for (const role of first.photos) {
      const rolePoses = mixedRatios.map(ratio => assertPose(style, aspect, ratio, heroAspect, role, height, mixedRatios.length, mixedRatios).pose)
      for (const pose of rolePoses) assert.deepEqual(pose.photos, first.photos, `${style}: actual ratio changed the shared stage`)
    }
    for (let frame = 0; frame <= 80; frame++) {
      const time = frame / 80 * 7.2, all = first.photos.flatMap(role => mixedRatios.map(ratio => ({ role, ratio, ...assertPose(style, aspect, ratio, heroAspect, role, height, mixedRatios.length, mixedRatios, time).pose })))
      for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (all[a].role !== all[b].role) assert(!overlaps(project(all[a], aspect, all[a].ratio), project(all[b], aspect, all[b].ratio)), `${style}: mixed ${all[a].ratio}/${all[b].ratio}, roles ${all[a].role}/${all[b].role} collide at ${width}x${height} frame ${frame}`)
    }
  }
})

test('16:9 dream style reserves one readable frame and no companion images', () => {
  for (const height of [720, 1080]) {
    const first = filmPose('星河梦境', 2, 3.6, 16 / 9, mixedRatios[0], 0, mixedRatios[0], height, mixedRatios.length, {}, mixedRatios)
    assert.deepEqual(first.photos, [0], `${height}p dream scene shows one current photo`)
    const poses = first.photos.flatMap(role => mixedRatios.map(ratio => ({ role, ratio, pose: filmPose('星河梦境', 2, 3.6, 16 / 9, ratio, role, mixedRatios[0], height, mixedRatios.length, {}, mixedRatios) })))
    for (const item of poses) assert.deepEqual(item.pose.photos, first.photos, `ratio ${item.ratio} cannot alter the 16:9 constellation roles`)
    for (let a = 0; a < poses.length; a++) for (let b = a + 1; b < poses.length; b++) if (poses[a].role !== poses[b].role) for (const fov of [40, 58]) assert(!overlaps(project(poses[a].pose, 16 / 9, poses[a].ratio, fov), project(poses[b].pose, 16 / 9, poses[b].ratio, fov)), `photos ${poses[a].ratio}/${poses[b].ratio}, roles ${poses[a].role}/${poses[b].role} collide at ${fov} degrees`)
  }
})

test('ordinary 58-degree framing reserves the same collision-free role set as the real 40-degree camera', () => {
  for (const style of filmStyles) for (const [width, height] of viewports) for (const fov of [40, 58]) {
    const aspect = width / height, roles = filmPose(style, 0, 3.6, aspect, 1, 0, 1, height, mixedRatios.length, {}, mixedRatios).photos
    for (const role of roles) for (const ratio of mixedRatios) {
      const pose = filmPose(style, 0, 3.6, aspect, ratio, role, 1, height, mixedRatios.length, {}, mixedRatios)
      const rect = project(pose, aspect, ratio, fov)
      assert(rect[0] >= -1 && rect[2] <= 1 && rect[1] >= -.72 && rect[3] <= 1, `${style} ${width}x${height} ${ratio} at ${fov}°: projected frame outside bounds ${rect}`)
      assert(pose.size >= Math.max(60 / Math.min(1, ratio), 96 / Math.max(1, ratio)) / height - 1e-7, `${style}: frame reserve failed the readable size floor`)
    }
    for (let a = 0; a < roles.length; a++) for (let b = a + 1; b < roles.length; b++) for (const ratioA of mixedRatios) for (const ratioB of mixedRatios) {
      const poseA = filmPose(style, 0, 3.6, aspect, ratioA, roles[a], 1, height, mixedRatios.length, {}, mixedRatios)
      const poseB = filmPose(style, 0, 3.6, aspect, ratioB, roles[b], 1, height, mixedRatios.length, {}, mixedRatios)
      assert(!overlaps(project(poseA, aspect, ratioA, fov), project(poseB, aspect, ratioB, fov)), `${style} ${width}x${height} ${fov}° mixed ${ratioA}/${ratioB}, roles ${roles[a]}/${roles[b]} collide`)
    }
  }
})

test('every film composition reserves one photo slot on landscape and portrait screens', () => {
  const ratios = [1]
  assert.deepEqual(filmStyles.map(style => filmPose(style, 0, 3.6, 16 / 9, .65, 0, .65, 720, mixedRatios.length, {}, mixedRatios).count), [1, 1, 1, 1, 1, 1])
  assert.deepEqual(filmStyles.map(style => filmPose(style, 0, 3.6, 4 / 3, .65, 0, .65, 768, mixedRatios.length, {}, mixedRatios).count), [1, 1, 1, 1, 1, 1])
  assert.equal(filmPose('星河梦境', 0, 3.6, 16 / 9, 1, 0, 1, 720, 1).count, 1, 'a one-photo album must still produce its single-card hero')
})

test('available photo count caps roles and chooses a fitting one-card layout', () => {
  const hero = filmPose('经典环绕', 0, 3.6, 16 / 9, 1, 0, 1, 720, 1)
  assert.deepEqual(hero.photos, [0]);assert(hero.x < 0.02)
  assert.deepEqual(filmPose('经典环绕', 0, 3.6, 16 / 9, 1, 0, 1, 720, 2).photos, [0])
})

test('kinetic exit keeps its wide outer frame inside the two-percent safe gutter', () => {
  const ratios = [.65, 1, 1.5, 2.2, 4], aspect = 4 / 3
  for (const time of [6.84, 6.93, 7.02, 7.11]) {
    const pose = filmPose('动感快切', 3, time, aspect, 4, 1, ratios[0], 768, ratios.length, {}, ratios)
    const rect = project(pose, aspect, 4, 58)
    assert.ok(rect[0] >= -.98 && rect[2] <= .98, `quick-cut exit at ${time}: ${rect}`)
  }
})

test('entry and exit use one reversible path instead of freezing at the hero target', () => {
  const opening = filmPose('经典环绕', 0, 0, 16 / 9, 1, 0, 1, 720), held = filmPose('经典环绕', 0, 3.6, 16 / 9, 1, 0, 1, 720), closing = filmPose('经典环绕', 0, 7.2, 16 / 9, 1, 0, 1, 720)
  assert.equal(opening.pathProgress, 0);assert.equal(held.pathProgress, 1);assert.equal(closing.pathProgress, 0)
  assert.equal(opening.x, closing.x);assert.equal(opening.y, closing.y);assert.notEqual(opening.x, held.x)
})
