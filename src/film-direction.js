import { filmTimeline } from './film-timeline.js'

const profiles = {
  '温柔慢镜': {
    signature: 'gentle-slow-motion',
    camera: { roll: .012 },
    particle: { pulse: .055, drift: .018, orbit: .035, burst: .02 },
    motion: { camera: 'slow-push', distance: 5.2, height: .22, treeRoll: .014 },
    photos: { hold: .78, beat: .18, lead: .22, trail: .24 },
    tree: { float: .025, turn: .018 },
    scene: {
      kind: 'candle-dust',
      palette: { primary: '#ffd9a0', accent: '#bb6c54', secondary: '#fff2c8' },
      space: { radius: 15.5, depth: 9.8, height: 7.4 },
      lift: .50, glow: .92, flash: .08, pulseRate: .5,
    },
  },
  '经典环绕': {
    signature: 'classic-orbit',
    camera: { roll: .018 },
    particle: { pulse: .11, drift: .028, orbit: .12, burst: .035 },
    motion: { camera: 'full-orbit', radius: 28, height: .9, treeRoll: .025 },
    photos: { hold: .62, beat: .28, lead: .34, trail: .32 },
    tree: { float: .04, turn: .09 },
    scene: {
      kind: 'orbit-lights',
      palette: { primary: '#f5c974', accent: '#86c8d5', secondary: '#fff0c9' },
      space: { radius: 15.5, depth: 6, height: 8.2 },
      lift: .34, glow: .98, flash: .2, pulseRate: 1,
    },
  },
  '产品橱窗': {
    signature: 'product-showcase',
    camera: { roll: .006 },
    particle: { pulse: .025, drift: .008, orbit: .018, burst: .006 },
    motion: { camera: 'product-track', distance: 1.4, height: 1.15, treeRoll: .006 },
    photos: { hold: .94, beat: .08, lead: .12, trail: .14 },
    tree: { float: .015, turn: .012 },
    scene: {
      kind: 'showcase-rim',
      palette: { primary: '#e5cda6', accent: '#a8c6d2', secondary: '#fff5e1' },
      space: { radius: 19, depth: 9, height: 6.5 },
      lift: .20, glow: .96, flash: .08, pulseRate: .38,
    },
  },
  '动感快切': {
    signature: 'kinetic-cut',
    camera: { roll: .045 },
    particle: { pulse: .32, drift: .065, orbit: .08, burst: .24 },
    motion: { camera: 'cut', shots: [[0, 3.8, 31], [8, 5.8, 30], [-7, 3.5, 31], [3, 7, 30], [-4, 4.3, 32]], treeRoll: .07 },
    photos: { hold: .24, beat: .88, lead: .84, trail: .76 },
    tree: { float: .09, turn: .18 },
    scene: {
      kind: 'rhythm-flashes',
      palette: { primary: '#ffb962', accent: '#ff526e', secondary: '#fff0d1' },
      space: { radius: 15, depth: 13, height: 8.4 },
      lift: .82, glow: 1, flash: 1, pulseRate: 1.8,
    },
  },
  '星河梦境': {
    signature: 'starlit-dream',
    camera: { roll: .028 },
    particle: { pulse: .08, drift: .095, orbit: .085, burst: .045 },
    motion: { camera: 'dream-drift', distance: 2.4, height: 1.4, treeRoll: .018 },
    photos: { hold: .70, beat: .20, lead: .27, trail: .31 },
    tree: { float: .085, turn: .045 },
    scene: {
      kind: 'warm-constellations',
      palette: { primary: '#fff4dc', accent: '#f4d8a2', secondary: '#fffaf0' },
      space: { radius: 16.5, depth: 12, height: 8.8 },
      lift: .72, glow: .96, flash: .14, pulseRate: .62,
    },
  },
}

export const filmDirectionStyles = Object.freeze(Object.keys(profiles))

const finiteOr = (value, fallback) => Number.isFinite(value) ? value : fallback
const positiveOr = (value, fallback, minimum) => Math.max(minimum, finiteOr(Number(value), fallback))
const wave = phase => Math.sin(phase * Math.PI * 2)
const pulse = phase => (1 + wave(phase)) / 2
const clean = value => Number(value.toPrecision(12))
const clamp01 = value => Math.min(1, Math.max(0, value))
const smooth = value => { const t = clamp01(value); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t

// Remap only the entrance/hold/return proportions; never move a cycle boundary.
export function filmPhotoPhase(phase, rhythm = {}) {
  const t = clamp01(finiteOr(phase, 0))
  const hold = clamp01(finiteOr(rhythm.hold, .65))
  const lead = clamp01(finiteOr(rhythm.lead, .3)), trail = clamp01(finiteOr(rhythm.trail, .3))
  const beat = clamp01(finiteOr(rhythm.beat, 0))
  const entry = (.09 + (1 - hold) * .18) * (1.12 - lead * .4)
  const exit = (.09 + (1 - hold) * .16) * (1.12 - trail * .4)
  const accent = progress => mix(progress, smooth(progress), beat)
  if (t <= entry) return accent(t / entry) * .18
  if (t >= 1 - exit) return .82 + accent((t - 1 + exit) / exit) * .18
  return .18 + (t - entry) / (1 - entry - exit) * .64
}

function cameraPose(profile, phase, reduce) {
  const p = reduce ? 0 : phase, angle = p * Math.PI * 2
  const { motion, camera: base } = profile
  let x = 0, y = 4, z = 32, targetY = 1.4, roll = Math.sin(angle) * base.roll * .4
  if (motion.camera === 'full-orbit') {
    x = Math.sin(angle) * motion.radius; z = Math.cos(angle) * motion.radius
    y = 4.2 + Math.sin(angle) * motion.height
  } else if (motion.camera === 'product-track') {
    x = Math.sin(angle) * motion.distance; y = 3.8 + Math.sin(angle * .5) * motion.height; z = 31.5
    targetY = 1.1
  } else if (motion.camera === 'cut') {
    const shots = motion.shots, index = Math.floor(p * shots.length + 1e-10) % shots.length
    ;[x, y, z] = shots[index]
    roll = (index % 2 ? 1 : -1) * base.roll * .5
  } else if (motion.camera === 'dream-drift') {
    x = Math.sin(angle) * motion.distance; y = 5.5 + Math.sin(angle - .4) * motion.height
    z = 33 + Math.cos(angle) * motion.distance * .62; targetY = 1.8
    roll = Math.sin(angle) * base.roll * .45
  } else if (motion.camera === 'slow-push') {
    const push = (1 - Math.cos(angle)) * .5
    x = Math.sin(angle) * .8
    y = 4.05 + Math.sin(angle - .6) * motion.height
    z = 32 - push * motion.distance
    targetY = 1.4 + Math.sin(angle) * .08
  }
  return { x, y, z, targetY, roll: reduce ? 0 : roll }
}

export function filmDirection(style, clock, options = {}) {
  const selected = profiles[style] || profiles['温柔慢镜']
  // advanceFilmClock already applies pace; camera, particles and cards share its phases.
  const timeline = filmTimeline(Math.max(0, finiteOr(Number(clock), 0)), {
    ...options,
    sceneSeconds: positiveOr(options?.sceneSeconds, 10, 2),
    photoSeconds: positiveOr(options?.photoSeconds, 4, .5),
  })
  const { scenePhase, photoPhase } = timeline
  const reduced = options?.reduce === true
  const sceneWave = reduced ? 0 : wave(scenePhase)
  const photoWave = wave(photoPhase)
  const photoPulse = pulse(photoPhase)
  const scenePulse = pulse(scenePhase)
  const scene = style === '极光造树' ? null : {
    signature: `${selected.signature}-scene`,
    kind: selected.scene.kind,
    palette: { ...selected.scene.palette },
    space: { ...selected.scene.space },
    motion: {
      phase: clean(reduced ? 0 : scenePhase),
      angle: clean(reduced ? 0 : scenePhase * Math.PI * 2),
      lift: clean(reduced ? 0 : Math.sin(scenePhase * Math.PI * 2) * selected.scene.lift),
      glow: clean(selected.scene.glow * (reduced ? 1 : .76 + .24 * pulse(scenePhase * selected.scene.pulseRate))),
      flash: clean(selected.scene.kind === 'rhythm-flashes' && !reduced ? Math.min(1,Math.max(.36,selected.scene.flash * (.18 + .82 * Math.pow(Math.max(0, Math.cos(scenePhase * Math.PI * 2 * 5)), 12)))) : selected.scene.flash),
    },
  }
  return {
    style: filmDirectionStyles.includes(style) ? style : '温柔慢镜',
    camera: cameraPose(selected, scenePhase, reduced),
    particle: {
      pulse: clean(selected.particle.pulse * (.84 + .16 * scenePulse)),
      drift: clean(selected.particle.drift * sceneWave),
      orbit: clean(selected.particle.orbit * Math.cos(scenePhase * Math.PI * 2)),
      burst: clean(selected.particle.burst * (.55 + .45 * photoPulse)),
      swell: clean(selected.particle.pulse * (.65 + .35 * scenePulse)),
    },
    photos: {
      phase: photoPhase,
      hold: selected.photos.hold,
      beat: clean(selected.photos.beat * (.72 + .28 * photoPulse)),
      lead: clean(selected.photos.lead * (.72 + .28 * photoPulse)),
      trail: clean(selected.photos.trail * (.72 + .28 * (1 - photoPulse))),
    },
    tree: {
      float: clean(selected.tree.float * sceneWave),
      turn: clean(selected.tree.turn * sceneWave),
      roll: clean(selected.motion.treeRoll * sceneWave),
    },
    scene,
    signature: selected.signature,
  }
}
