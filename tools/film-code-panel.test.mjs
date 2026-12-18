import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { auroraFilmState, auroraBuildSeconds } from '../src/film-aurora.js'

const module = await import('../src/film-code-panel.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes('film-code-panel.js')) return {}
  throw error
})

function canvasStub() {
  const canvas = { width: 0, height: 0 }
  const context = {
    canvas, clears: 0, text: [], rectangles: [], fills: [], strokes: [], font: '10px monospace', fillStyle: '',
    textAlign: 'left', textBaseline: 'alphabetic', transform: [1, 0, 0, 1, 0, 0],
    clearRect() { this.clears++; this.text = []; this.rectangles = [] },
    setTransform(...values) { this.transform = values },
    beginPath() {}, roundRect() {}, fill() { this.fills.push(this.fillStyle) }, stroke() { this.strokes.push({ style: this.strokeStyle, width: this.lineWidth }) }, moveTo() {}, lineTo() {},
    measureText(text) { return { width: String(text).length * (Number.parseFloat(this.font) || 10) * .6 } },
    fillText(text, x, y) {
      this.text.push({ text: String(text), x, y, width: this.measureText(text).width, font: this.font, italic: this.font.startsWith('italic '), style: this.fillStyle, transform: [...this.transform] })
    },
    fillRect(x, y, width, height) { this.rectangles.push({ x, y, width, height, style: this.fillStyle }) },
  }
  canvas.getContext = kind => {
    assert.equal(kind, '2d')
    return context
  }
  return { canvas, context }
}

function create(t) {
  assert.equal(typeof module.makeFilmCodePanel, 'function', 'makeFilmCodePanel must expose the camera-attached execution screen')
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const { canvas, context } = canvasStub()
  globalThis.document = { createElement(tag) { assert.equal(tag, 'canvas'); return canvas } }
  const panel = module.makeFilmCodePanel()
  t.after(() => {
    panel.dispose()
    if (descriptor) Object.defineProperty(globalThis, 'document', descriptor)
    else delete globalThis.document
  })
  return { panel, canvas, context, texture: panel.root.material.map }
}

const draw = (panel, time, options = {}) => panel.frame({ active: true, time, aspect: 16 / 9, ...options })
const text = context => context.text.map(item => item.text).join('')
const snapshot = context => ({ text: context.text, rectangles: context.rectangles })
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} should equal ${expected}`)

test('the execution screen is a transparent, sRGB camera HUD mesh on layer 2', t => {
  const { panel, canvas, texture } = create(t)
  assert.ok(panel.root instanceof T.Mesh)
  assert.equal(typeof panel.frame, 'function')
  assert.equal(typeof panel.dispose, 'function')
  assert.equal(panel.root.layers.mask, 1 << 2)
  assert.equal(panel.root.position.z, -7)
  assert.equal(panel.root.renderOrder, 120)
  assert.equal(panel.root.visible, false)
  assert.equal(panel.root.material.transparent, true)
  assert.equal(panel.root.material.depthTest, false)
  assert.equal(panel.root.material.depthWrite, false)
  assert.equal(panel.root.material.toneMapped, false)
  assert.ok(texture instanceof T.CanvasTexture)
  assert.equal(texture.colorSpace, T.SRGBColorSpace)
  assert.equal(texture.generateMipmaps, false)
  assert.equal(canvas.width, 960)
  assert.equal(canvas.height, 1100)
})

test('the code panel is a borderless edge-aligned Merry Christmas overlay', t => {
  const { panel, context } = create(t)
  draw(panel, 3)
  assert.equal(context.strokes.length, 0, 'the holographic panel has no border or divider strokes')
  assert.ok(context.text.some(item => item.text === 'Merry Christmas' && item.italic && item.font === 'italic 64px Cormorant, Georgia, serif'), 'the heading uses the festive italic display face')
  assert.ok(!context.text.some(item => item.text === '极光造树'), 'the engineering label is removed')
  assert.ok(context.rectangles.some(rectangle => rectangle.style === '#e8cd91'), 'the gold active-line and progress accents remain')
  const height = 14 * Math.tan(40 * Math.PI / 360), width = height * (16 / 9)
  const right = panel.root.position.x + panel.root.scale.x / 2
  close((width / 2 - right) / width, .005, 'wide overlay sits 0.5% inside the screen edge')
})

test('a zero/default clock opens on empty code before typing the tree from root to crown', t => {
  const { panel, context } = create(t)
  panel.frame({ active: true })
  const empty = text(context)
  assert.match(empty, /0%/)
  assert.doesNotMatch(empty, /const tree|tree\.grow|star\.ignite|tree\.complete/)
  draw(panel, 1)
  const beginning = text(context)
  assert.notEqual(beginning, empty)
  assert.doesNotMatch(beginning, /tree\.complete\(\)/)
  draw(panel, 4.5)
  assert.match(text(context), /tree\.grow/)
  assert.match(text(context), /branches\.rise/)
  assert.doesNotMatch(text(context), /tree\.complete\(\)/)
  draw(panel, auroraBuildSeconds)
  assert.match(text(context), /tree\.complete\(\);/)
})

test('characters type between line steps instead of appearing as complete blocks', t => {
  const { panel, context, texture } = create(t)
  draw(panel, 1)
  const first = text(context), version = texture.version
  draw(panel, 1.12)
  assert.equal(auroraFilmState(1).codeStep, auroraFilmState(1.12).codeStep)
  assert.notEqual(text(context), first)
  assert.equal(texture.version, version + 1)
})

test('orbit, spreading particles, spring photos and return code follow the supplied film clock', t => {
  const { panel, context } = create(t)
  draw(panel, 10.6)
  assert.match(text(context), /camera\.orbit/)
  assert.match(text(context), /particles\.spread/)
  draw(panel, 14)
  const firstPhoto = text(context)
  assert.match(firstPhoto, /photos\.at\(0\)/)
  assert.match(firstPhoto, /photo\.pop/)
  assert.match(firstPhoto, /photo\.returnTo\("branch"\)/)
  draw(panel, 18.5)
  assert.match(text(context), /photos\.at\(1\)/)
  assert.notEqual(text(context), firstPhoto)
})

test('the footer samples auroraFilmState for the stage and integer progress', t => {
  const { panel, context } = create(t)
  const labels = { build: '由根至冠', orbit: '环绕与星尘', gallery: '弹出与回枝' }
  for (const time of [0, 2.35, 6.8, 7.2, 8.9, 10.8, 12.7, 15.4, 23.9]) {
    draw(panel, time)
    const state = auroraFilmState(time)
    assert.match(text(context), new RegExp(labels[state.codeStage]))
    assert.ok(context.text.some(item => item.text === `${Math.floor(state.codeProgress * 100)}%`))
  }
})

test('an injected director state controls photo selection, phase and stage without resampling the default clock', t => {
  const { panel, context, texture } = create(t)
  const labels = { build: '由根至冠', orbit: '环绕与星尘', gallery: '弹出与回枝' }
  for (const sceneSeconds of [4, 8, 19]) {
    for (const photoSeconds of [1, 2, 3.25, 12]) {
      const time = 10.8 + photoSeconds * 3.82
      const state = Object.freeze(auroraFilmState(time, { sceneSeconds, photoSeconds }))
      assert.notEqual(state.photoIndex, auroraFilmState(time).photoIndex)
      draw(panel, 0, { state })
      assert.match(text(context), new RegExp(`photos\\.at\\(${state.photoIndex}\\)`))
      assert.match(text(context), /photo\.returnTo\("branch"\)/)
      assert.match(text(context), new RegExp(labels[state.codeStage]))
      assert.ok(context.text.some(item => item.text === `${Math.floor(state.codeProgress * 100)}%`))
      const draws = context.clears, version = texture.version
      draw(panel, 99, { state: { ...state } })
      assert.equal(context.clears, draws, 'equivalent injected states share their rendered texture')
      assert.equal(texture.version, version)
    }
  }
  for (const time of [2.35, 8.9, 14.6]) {
    const state = auroraFilmState(time, { sceneSeconds: 6.5, photoSeconds: 2.5 })
    draw(panel, 99, { state })
    assert.match(text(context), new RegExp(labels[state.codeStage]))
    assert.ok(context.text.some(item => item.text === `${Math.floor(state.codeProgress * 100)}%`))
  }
  draw(panel, 2.35)
  assert.match(text(context), /由根至冠/, 'omitting state preserves the original time-based API')
})

test('paused and sub-tick frames do not redraw or upload the texture', t => {
  const { panel, context, texture } = create(t)
  draw(panel, 4.234)
  const draws = context.clears, version = texture.version, before = snapshot(context)
  for (let frame = 0; frame < 60; frame++) draw(panel, 4.234)
  draw(panel, 4.23400001)
  assert.equal(context.clears, draws)
  assert.equal(texture.version, version)
  assert.deepEqual(snapshot(context), before)
  draw(panel, 4.234, { fov: 55 })
  assert.equal(context.clears, draws, 'a projection-only FOV change needs no canvas upload')
  assert.equal(texture.version, version)
})

test('arbitrary seeks produce the same visible code as a fresh frame', t => {
  const { panel, context } = create(t)
  for (const time of [0, 1, 13.8, 29, 8.2]) draw(panel, time)
  draw(panel, 5.12)
  const sought = snapshot(context)
  panel.dispose()
  draw(panel, 99)
  const fresh = create(t)
  draw(fresh.panel, 5.12)
  assert.deepEqual(snapshot(fresh.context), sought)
})

test('inactive frames hide the panel without drawing and resuming samples the current time', t => {
  const { panel, context } = create(t)
  panel.frame({ active: false, time: 5, aspect: 16 / 9 })
  assert.equal(panel.root.visible, false)
  assert.equal(context.clears, 0)
  draw(panel, 2)
  assert.equal(panel.root.visible, true)
  const draws = context.clears
  panel.frame({ active: false, time: 14, aspect: 16 / 9 })
  assert.equal(panel.root.visible, false)
  assert.equal(context.clears, draws)
  draw(panel, 14)
  assert.equal(panel.root.visible, true)
  assert.match(text(context), /photo\.returnTo/)
  panel.frame({ active: false, time: 14, aspect: 16 / 9 })
  draw(panel, 14)
  assert.equal(context.clears, draws + 1, 'showing a cached timestamp should reuse its texture')
})

test('wide and narrow layouts reserve the tree centre and the bottom control area', t => {
  const { panel, canvas } = create(t)
  for (const [aspect, fov] of [[16 / 9, 40], [21 / 9, 50], [1, 40], [9 / 16, 40], [9 / 19.5, 55]]) {
    draw(panel, 14, { aspect, fov })
    const height = 14 * Math.tan(fov * Math.PI / 360), width = height * aspect
    const compact = aspect < 1.15
    close(panel.root.scale.x / width, compact ? .42 : .28)
    close(panel.root.scale.y / height, compact ? .25 : .55)
    const left = panel.root.position.x - panel.root.scale.x / 2
    const right = panel.root.position.x + panel.root.scale.x / 2
    const bottom = panel.root.position.y - panel.root.scale.y / 2
    const top = panel.root.position.y + panel.root.scale.y / 2
    assert.ok(left > width * .035, 'the entire screen stays right of the tree centreline')
    assert.ok(right < width / 2)
    assert.ok(top < height / 2)
    assert.ok(bottom > -height * .28, 'the bottom controls retain at least 22% of screen height')
    if (compact) assert.ok(bottom > height * .1, 'the narrow screen stays in the upper-right quadrant')
    close(panel.root.position.z, -7)
    assert.equal(canvas.width, 960)
    assert.equal(canvas.height, 1100)
  }
})

test('compact code fits its fixed canvas and resize redraws only when layout changes', t => {
  const { panel, context, texture, canvas } = create(t)
  draw(panel, 14)
  const wide = text(context)
  draw(panel, 14, { aspect: 9 / 16 })
  const compact = text(context), draws = context.clears, version = texture.version
  assert.notEqual(compact, wide)
  assert.match(compact, /p\.returnToBranch\(\)/)
  for (const time of [0, 5, 7.2, 10.6, 14, 18.5]) {
    draw(panel, time, { aspect: 9 / 16 })
    for (const item of context.text) {
      const [scaleX, , , scaleY, dx, dy] = item.transform
      assert.ok(item.x * scaleX + dx >= 0)
      assert.ok((item.x + item.width) * scaleX + dx <= canvas.width, `text exceeds the canvas: ${item.text}`)
      assert.ok(item.y * scaleY + dy >= 0)
      assert.ok(item.y * scaleY + dy <= canvas.height, `text exceeds the canvas vertically: ${item.text}`)
    }
  }
  draw(panel, 14, { aspect: 9 / 16 })
  const after = context.clears, uploaded = texture.version
  draw(panel, 14, { aspect: 9 / 16 })
  assert.equal(context.clears, after)
  assert.equal(texture.version, uploaded)
  assert.ok(after > draws)
  assert.ok(uploaded > version)
})

test('compact code is at least nine CSS pixels on a 390 by 844 screen with at most five visible rows', t => {
  const { panel, canvas, context } = create(t)
  const screenWidth = 390, screenHeight = 844, aspect = screenWidth / screenHeight
  const viewWidth = 14 * Math.tan(40 * Math.PI / 360) * aspect
  for (const time of [1, 5, 7.2, 10.6, 14.6, 459.9]) {
    draw(panel, time, { aspect, state: auroraFilmState(time, { photoSeconds: 2, sceneSeconds: 6 }) })
    const code = context.text.filter(item => item.y > 166 && item.y < 894 && item.x >= 114 && item.text.trim())
    assert.ok(code.length > 0)
    assert.ok(new Set(code.map(item => item.y)).size <= 5)
    for (const item of code) {
      const cssSize = Number.parseFloat(item.font) * panel.root.scale.x / viewWidth * screenWidth / canvas.width
      assert.ok(cssSize >= 9, `${item.font} produces only ${cssSize}px on a 390px screen`)
      assert.ok(item.x + item.width <= canvas.width - 32, `code exceeds the inner edge: ${item.text}`)
    }
    for (const item of context.rectangles) {
      assert.ok(item.x >= 0 && item.y >= 0)
      assert.ok(item.x + item.width <= canvas.width)
      assert.ok(item.y + item.height <= canvas.height)
    }
  }
})

test('disposal releases each owned GPU resource once and detaches the camera mesh', t => {
  const { panel, context, texture } = create(t)
  const camera = new T.PerspectiveCamera()
  camera.add(panel.root)
  draw(panel, 3)
  const released = { geometry: 0, material: 0, texture: 0 }
  panel.root.geometry.addEventListener('dispose', () => released.geometry++)
  panel.root.material.addEventListener('dispose', () => released.material++)
  texture.addEventListener('dispose', () => released.texture++)
  const draws = context.clears, version = texture.version
  panel.dispose()
  panel.dispose()
  draw(panel, 20)
  assert.deepEqual(released, { geometry: 1, material: 1, texture: 1 })
  assert.equal(panel.root.parent, null)
  assert.equal(panel.root.visible, false)
  assert.equal(context.clears, draws)
  assert.equal(texture.version, version)
})
