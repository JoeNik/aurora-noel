import * as T from 'three'
import { auroraFilmState } from './film-aurora.js'

const WIDTH = 960, HEIGHT = 1100, DISTANCE = 7
const MONO = '"Cascadia Code", Consolas, "SFMono-Regular", monospace'
const DISPLAY = 'Cormorant, Georgia, serif'
const SANS = '"Microsoft YaHei", "PingFang SC", sans-serif'
const COLORS = {
  text: '#c9dfce', gold: '#e8cd91', green: '#a8ccb4',
  muted: '#799b87', punctuation: '#8caa96', string: '#c4d7a4',
  active: 'rgba(232, 205, 145, .075)', track: 'rgba(168, 204, 180, .18)',
}
const STAGES = { build: '由根至冠', orbit: '环绕与星尘', gallery: '弹出与回枝' }
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// These are captions of the film's choreography, never executable source.
// Both widths retain the same seven construction beats and four/six loop beats.
function program(compact, photoIndex) {
  if (compact) return {
    build: [
      'const t = new Tree();',
      't.growFromRoot();',
      'branches.rise();',
      'needles.weave();',
      'lights.thread();',
      'star.ignite();',
      'tree.complete();',
    ],
    orbit: [
      'camera.orbit(.34);',
      'particles.spread();',
      'lights.breathe();',
      'photos.ready();',
    ],
    gallery: [
      `p=photos.at(${photoIndex});`,
      'p.pop({spring:.76});',
      'p.hold(1.3);',
      'p.returnToBranch();',
      'camera.orbit(.34);',
      'particles.spread();',
    ],
  }
  return {
    build: [
      'const tree = new AuroraTree();',
      'tree.grow({ from: "root" });',
      'branches.rise({ to: "crown" });',
      'needles.weave({ tint: "pine" });',
      'lights.thread({ hue: "gold" });',
      'star.ignite({ at: "crown" });',
      'tree.complete();',
    ],
    orbit: [
      'camera.orbit({ speed: 0.34 });',
      'particles.spread({ drift: true });',
      'lights.breathe({ hue: "gold" });',
      'await photos.ready();',
    ],
    gallery: [
      `const photo = photos.at(${photoIndex});`,
      'photo.pop({ spring: 0.76 });',
      'await photo.hold(1.3);',
      'photo.returnTo("branch");',
      'camera.orbit({ speed: 0.34 });',
      'particles.spread({ drift: true });',
    ],
  }
}

function sampleCode(state, compact) {
  const source = program(compact, state.photoIndex)
  const current = source[state.codeStage]
  const step = state.codeStep
  // Finish typing before each beat ends, giving completed statements a short hold.
  const fraction = clamp((state.codeProgress * current.length - step) / .78, 0, 1)
  const prefix = state.codeStage === 'build' ? [] : source.build
  const lines = prefix.concat(current.map((line, index) => index < step ? line : index > step ? '' : line.slice(0, Math.floor(line.length * fraction))))
  const activeLine = prefix.length + step
  // Five larger rows keep the 42%-width mobile panel legible without shrinking
  // the complete program into the upper-right corner.
  const start = compact ? clamp(activeLine - 3, 0, Math.max(0, lines.length - 5)) : 0
  return { lines: compact ? lines.slice(start, start + 5) : lines, activeLine, start }
}

function drawCode(context, line, x, y) {
  const tokens = line.match(/"(?:\\.|[^"\\])*"?|\/\/.*$|\b(?:const|new|await|return)\b|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*|./g) || []
  let offset = 0
  for (const token of tokens) {
    const rest = line.slice(offset + token.length).trimStart()
    context.fillStyle = token.startsWith('//') ? COLORS.muted
      : token.startsWith('"') ? COLORS.string
        : /^(const|new|await|return)$/.test(token) || /^\d/.test(token) || rest.startsWith('(') && /^[\w$]+$/.test(token) ? COLORS.gold
          : /^[\w$]+$/.test(token) ? COLORS.text : COLORS.punctuation
    context.fillText(token, x, y)
    x += context.measureText(token).width
    offset += token.length
  }
  return x
}

export function makeFilmCodePanel() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH; canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.minFilter = T.LinearFilter; texture.magFilter = T.LinearFilter
  texture.generateMipmaps = false
  const geometry = new T.PlaneGeometry(1, 1)
  const material = new T.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  const root = new T.Mesh(geometry, material)
  root.name = 'film-code-panel'
  root.position.z = -DISTANCE; root.renderOrder = 120; root.layers.set(2)
  root.frustumCulled = false; root.visible = false
  let lastDraw = null, disposed = false

  function paint(state, code, compact, percent) {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, WIDTH, HEIGHT)
    context.textAlign = 'left'; context.textBaseline = 'alphabetic'
    const write = (value, x, y, color) => { context.fillStyle = color; context.fillText(value, x, y) }

    context.font = `italic 64px ${DISPLAY}`
    write('Merry Christmas', 32, compact ? 112 : 110, COLORS.gold)

    const fontSize = compact ? 54 : 28, lineHeight = compact ? 124 : 49, top = compact ? 242 : 210
    const codeX = compact ? 120 : 114
    code.lines.forEach((line, index) => {
      const number = code.start + index, y = top + index * lineHeight
      const active = number === code.activeLine
      if (active) {
        context.fillStyle = COLORS.active; context.fillRect(32, y - fontSize - 9, WIDTH - 64, fontSize + 27)
        context.fillStyle = COLORS.gold; context.fillRect(32, y - fontSize - 9, 3, fontSize + 27)
      }
      context.font = `${compact ? 26 : 22}px ${MONO}`
      write(String(number + 1).padStart(2, '0'), 48, y, active ? COLORS.gold : COLORS.muted)
      context.font = `${fontSize}px ${MONO}`
      const end = drawCode(context, line, codeX, y)
      if (active) {
        // A steady caret also freezes exactly during pause; no wall-clock blink.
        context.fillStyle = COLORS.gold; context.fillRect(end + 5, y - fontSize + 4, 3, fontSize)
      }
    })

    context.font = `42px ${SANS}`
    write(STAGES[state.codeStage], 44, 958, COLORS.green)
    context.font = `40px ${MONO}`
    const progress = `${percent}%`
    write(progress, WIDTH - 44 - context.measureText(progress).width, 958, COLORS.gold)
    context.fillStyle = COLORS.track; context.fillRect(44, 994, WIDTH - 88, 7)
    context.fillStyle = COLORS.gold; context.fillRect(44, 994, (WIDTH - 88) * percent / 100, 7)
    context.font = `24px ${MONO}`
    const note = state.codeStage === 'build' ? 'root → crown'
      : state.codeStage === 'orbit' ? 'camera + particles'
        : compact ? `照片 ${state.photoIndex + 1} · 回枝循环` : `photo ${state.photoIndex + 1} / spring → branch`
    write(note, 44, 1055, COLORS.muted)
    texture.needsUpdate = true
  }

  function frame({ active = false, time = 0, aspect = 16 / 9, fov = 40, state = null } = {}) {
    if (disposed) return
    root.visible = Boolean(active)
    if (!active) return
    const ratio = Number.isFinite(Number(aspect)) && Number(aspect) > 0 ? Number(aspect) : 16 / 9
    const angle = Number.isFinite(Number(fov)) && Number(fov) > 0 ? clamp(Number(fov), 1, 179) : 40
    const compact = ratio < 1.15
    const height = 2 * DISTANCE * Math.tan(T.MathUtils.degToRad(angle / 2)), width = height * ratio
    const panelWidth = width * (compact ? .42 : .28), panelHeight = height * (compact ? .25 : .55)
    root.scale.set(panelWidth, panelHeight, 1)
    // Keep a 0.5% right gutter; the narrow panel ends above centre while the wide
    // code stays aligned to the outside edge, leaving the tree unobstructed.
    root.position.set(width * .495 - panelWidth / 2, height * (compact ? .37 : .395) - panelHeight / 2, -DISTANCE)
    const clock = Number.isFinite(Number(time)) ? Math.max(0, Number(time)) : 0
    // The scene's sample owns configured photo/scene durations. Only standalone
    // callers without a sample fall back to the default choreography.
    state ??= auroraFilmState(clock)
    const code = sampleCode(state, compact)
    const percent = Math.floor(state.codeProgress * 100)
    const key = JSON.stringify([compact, state.codeStage, code.start, code.activeLine, code.lines, percent, state.codeStage === 'gallery' ? state.photoIndex : 0])
    if (key === lastDraw) return
    lastDraw = key
    paint(state, code, compact, percent)
  }

  function dispose() {
    if (disposed) return
    disposed = true; root.visible = false; root.removeFromParent()
    texture.dispose(); geometry.dispose(); material.dispose()
  }

  return { root, frame, dispose }
}
