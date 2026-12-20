import * as T from 'three'

const TAU = Math.PI * 2
const kinds = ['candle-dust', 'orbit-lights', 'showcase-rim', 'rhythm-flashes', 'warm-constellations']
const fallbackPalette = { primary: '#fff4dc', accent: '#e5cda6', secondary: '#fffaf0' }
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

// A world-space ring can still project over the tree during a full camera orbit.
// This shared fragment guard leaves the central photo/tree, title and control bands clear.
const composition = `
  varying vec4 vClip;
  varying vec2 vUv;
  float compositionMask(){
    vec2 ndc=vClip.xy/max(.0001,vClip.w);
    float wings=smoothstep(.50,.68,abs(ndc.x));
    float bottom=smoothstep(-.76,-.64,ndc.y);
    float top=1.-smoothstep(.10,.20,ndc.y);
    return wings*bottom*top;
  }
`
const pointVertex = `
  uniform float size;
  attribute float tint;
  varying float vTint;
  varying vec4 vClip;
  varying vec2 vUv;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);
    vClip=projectionMatrix*mv;
    vTint=tint;
    vUv=vec2(0.);
    gl_Position=vClip;
    gl_PointSize=clamp(size*260./max(4.,-mv.z),1.,16.);
  }
`
const pointFragment = `
  uniform vec3 primary;
  uniform vec3 accent;
  uniform vec3 secondary;
  uniform float opacity;
  uniform float flame;
  varying float vTint;
  ${composition}
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    p*=mix(vec2(1.),vec2(1.7,.85),flame);
    float r=dot(p,p);
    float core=exp(-r*22.);
    float halo=exp(-r*5.)*(1.-smoothstep(.55,1.,r));
    float alpha=(core*.8+halo*.46)*opacity*compositionMask();
    if(alpha<.004)discard;
    vec3 color=mix(primary,accent,vTint*.28);
    gl_FragColor=vec4(mix(color,secondary,core*.32),alpha);
    #include <colorspace_fragment>
  }
`
const surfaceVertex = plane => `
  varying vec4 vClip;
  varying vec2 vUv;
  void main(){
    vUv=${plane ? 'uv' : 'vec2(0.)'};
    vClip=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_Position=vClip;
  }
`
const surfaceFragment = plane => `
  uniform vec3 primary;
  uniform float opacity;
  ${composition}
  void main(){
    float shape=${plane ? 'pow(max(0.,1.-abs(vUv.x*2.-1.)),2.)*pow(max(0.,1.-abs(vUv.y*2.-1.)),1.5)' : '1.'};
    float alpha=shape*opacity*compositionMask();
    if(alpha<.004)discard;
    gl_FragColor=vec4(primary,alpha);
    #include <colorspace_fragment>
  }
`

// Samples are cylindrical coordinates (azimuth, normalized height, radial offset).
// No random source or wall clock is involved, including during construction.
function dustSamples(count, seed, height = .46) {
  const samples = []
  for (let i = 0; i < count; i++) {
    samples.push([i * 2.3999632297 + seed, Math.sin(i * 1.71 + seed) * height, ((i * 37 + seed * 19) % count) / count * .32 - .12])
  }
  return samples
}

function ringSamples(count, radial, y) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = i / count * TAU
    return [angle, typeof y === 'function' ? y(angle) : y, radial]
  })
}

function planeSamples(angle, y, radial, width, height, slant = 0) {
  return [
    [angle - width / 2 + slant / 2, y + height / 2, radial],
    [angle + width / 2 + slant / 2, y + height / 2, radial],
    [angle - width / 2 - slant / 2, y - height / 2, radial],
    [angle + width / 2 - slant / 2, y - height / 2, radial],
  ]
}

function addElement(root, kind, name, samples, { type = 'points', color = 'primary', opacity = .6, size = .4, flame = false } = {}) {
  const plane = type === 'plane', points = type === 'points'
  const geometry = plane ? new T.PlaneGeometry(1, 1) : new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(samples.length * 3), 3).setUsage(T.DynamicDrawUsage))
  if (points) geometry.setAttribute('tint', new T.Float32BufferAttribute(samples.map((_, i) => (i * .61803398875) % 1), 1))
  const material = new T.ShaderMaterial({
    uniforms: {
      primary: { value: new T.Color() }, accent: { value: new T.Color() }, secondary: { value: new T.Color() },
      opacity: { value: 0 }, size: { value: size }, flame: { value: flame ? 1 : 0 },
    },
    vertexShader: points ? pointVertex : surfaceVertex(plane),
    fragmentShader: points ? pointFragment : surfaceFragment(plane),
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
    side: T.DoubleSide, blending: T.AdditiveBlending,
  })
  const object = points ? new T.Points(geometry, material) : plane ? new T.Mesh(geometry, material)
    : type === 'segments' ? new T.LineSegments(geometry, material) : new T.Line(geometry, material)
  object.name = name
  object.userData = { kind, samples, color, opacity, type }
  object.renderOrder = -5
  object.frustumCulled = false
  object.visible = false
  root.add(object)
  return object
}

function buildElements(root, lite) {
  addElement(root, 'candle-dust', 'candle-floating-dust', dustSamples(lite ? 88 : 176, 1), { size: .62, opacity: .86 })
  const candles = ringSamples(8, .03, -.36).slice(0, 8)
  addElement(root, 'candle-dust', 'candle-flames', candles, { size: .95, opacity: .85, flame: true, color: 'secondary' })
  addElement(root, 'candle-dust', 'candle-stems', candles.flatMap(([a, y, r]) => [[a, y - .08, r], [a, y - .01, r]]), { type: 'segments', opacity: .25 })

  addElement(root, 'orbit-lights', 'orbit-track-inner', ringSamples(88, -.12, a => .12 * Math.sin(a * 2)), { type: 'line', opacity: .2 })
  addElement(root, 'orbit-lights', 'orbit-track-outer', ringSamples(100, .14, a => .2 * Math.sin(a * 3 + .4)), { type: 'line', color: 'accent', opacity: .16 })
  const lamps = Array.from({ length: lite ? 28 : 60 }, (_, i) => {
    const a = i * 2.3999632297
    return [a, (i % 2 ? .2 * Math.sin(a * 3 + .4) : .12 * Math.sin(a * 2)), i % 2 ? .14 : -.12]
  })
  addElement(root, 'orbit-lights', 'orbit-travelling-lights', lamps, { size: .95, opacity: 1 })

  addElement(root, 'showcase-rim', 'showcase-pedestal-outline', ringSamples(96, -.1, -.72), { type: 'line', opacity: .95 })
  addElement(root, 'showcase-rim', 'showcase-pedestal-lip', ringSamples(80, -.02, -.68), { type: 'line', color: 'accent', opacity: .54 })
  addElement(root, 'showcase-rim', 'showcase-side-key', planeSamples(.17, -.08, .04, .075, .82, .12), { type: 'plane', opacity: .58 })
  addElement(root, 'showcase-rim', 'showcase-side-fill', planeSamples(Math.PI - .24, -.1, .08, .032, .6, -.08), { type: 'plane', color: 'secondary', opacity: .19 })

  addElement(root, 'rhythm-flashes', 'rhythm-flash-streaks', [
    [.22, -.38, .02], [.41, -.14, .06], [2.65, .1, -.04], [2.88, -.18, .06],
    [3.8, -.3, -.02], [4.01, -.08, .04], [5.4, .18, .02], [5.56, -.03, .12],
  ], { type: 'segments', opacity: 1 })
  addElement(root, 'rhythm-flashes', 'rhythm-accent-streaks', [
    [1.22, -.2, .08], [1.36, .03, .04], [4.5, -.28, .01], [4.62, -.08, .1],
  ], { type: 'segments', color: 'accent', opacity: .6 })
  addElement(root, 'rhythm-flashes', 'rhythm-sparks', dustSamples(lite ? 22 : 44, 11, .38), { size: .7, opacity: .85 })
  addElement(root, 'rhythm-flashes', 'rhythm-light-slice', planeSamples(3.2, -.12, .02, .25, .02, .14), { type: 'plane', opacity: .3 })

  const stars = [], links = [], beacons = [], perCluster = lite ? 7 : 15
  for (let cluster = 0; cluster < 6; cluster++) {
    const angle = cluster * TAU / 6 + .3, y = Math.sin(cluster * 1.67) * .26 - .04
    const group = Array.from({ length: perCluster }, (_, i) => [
      angle + Math.cos(i * 2.399963) * (.05 + i * .006),
      y + Math.sin(i * 2.13) * (.04 + i * .003),
      Math.sin(cluster * 2 + i * .71) * .15,
    ])
    stars.push(...group); beacons.push(group[0])
    for (let i = 1; i < 5; i++) links.push(group[i - 1], group[i])
  }
  addElement(root, 'warm-constellations', 'dream-warm-star-groups', stars, { size: .92, opacity: 1 })
  addElement(root, 'warm-constellations', 'dream-constellation-links', links, { type: 'segments', color: 'accent', opacity: .56 })
  addElement(root, 'warm-constellations', 'dream-warm-beacons', beacons, { size: .9, color: 'secondary', opacity: .85 })
}

// Scene owns the root. frame() samples only the supplied descriptor, so pause,
// seek and offline export need no delta time or independent animation loop.
export function makeFilmAtmosphere({ lite = false } = {}) {
  const root = new T.Group()
  root.name = 'film-atmosphere'
  root.visible = false
  buildElements(root, lite)
  let disposed = false

  function frame(scene, { active = true, reduce = false } = {}) {
    const kind = scene?.kind
    root.visible = !disposed && active && kinds.includes(kind)
    for (const object of root.children) object.visible = root.visible && object.userData.kind === kind
    if (!root.visible) return
    const space = scene.space || {}, motion = scene.motion || {}, palette = scene.palette || fallbackPalette
    const radius = Math.max(14, finite(space.radius, 18)), depth = Math.max(1, finite(space.depth, 9))
    const height = Math.max(1, finite(space.height, 8))
    const phase = reduce ? 0 : finite(motion.phase, 0), angle = reduce ? 0 : finite(motion.angle, phase * TAU)
    const lift = reduce ? 0 : finite(motion.lift, 0), glow = reduce ? .72 : clamp(finite(motion.glow, .7), 0, 1)
    const flash = reduce ? .16 : clamp(finite(motion.flash, .1), 0, 1)
    const cut = Math.floor(phase * 5 + 1e-10) % 5
    const rotation = kind === 'orbit-lights' ? angle : kind === 'rhythm-flashes' ? cut * TAU / 5
      : Math.sin(angle) * (kind === 'showcase-rim' ? .18 : kind === 'candle-dust' ? .09 : .12)
    const trackWave = Math.sin(angle) * (kind === 'showcase-rim' ? .035 : kind === 'candle-dust' ? .018 : 0)
    for (const object of root.children) {
      if (!object.visible) continue
      const { samples, color, opacity, type } = object.userData, uniforms = object.material.uniforms
      uniforms.primary.value.set(palette[color] || fallbackPalette[color])
      uniforms.accent.value.set(palette.accent || fallbackPalette.accent)
      uniforms.secondary.value.set(palette.secondary || fallbackPalette.secondary)
      uniforms.opacity.value = opacity * glow * (kind === 'rhythm-flashes' ? .18 + Math.min(1, flash * 2.5) * .82 : .9 + flash * .1)
      const positions = object.geometry.attributes.position.array
      const showcaseSweep = kind === 'showcase-rim' ? Math.sin(angle + (object.userData.type === 'plane' ? .55 : 0)) * .018 : 0
      for (let i = 0; i < samples.length; i++) {
        const [baseAngle, baseY, radial] = samples[i]
        const a = baseAngle + rotation
        const drift = type === 'points' ? Math.sin(angle + baseAngle * 3) * .08 : 0
        const r = Math.max(12.5, radius + radial * depth + drift + trackWave * (1 + radial) + showcaseSweep * 10)
        const y = clamp((baseY + trackWave) * height + lift * (kind === 'showcase-rim' ? .2 : 1) + drift, -6.1, 6.1)
        positions[i * 3] = Math.cos(a) * r
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = Math.sin(a) * r
      }
      object.geometry.attributes.position.needsUpdate = true
    }
  }

  return {
    root,
    frame,
    dispose() {
      if (disposed) return
      disposed = true
      root.visible = false
      root.removeFromParent()
      for (const object of root.children) { object.geometry.dispose(); object.material.dispose() }
      root.clear()
    },
  }
}
