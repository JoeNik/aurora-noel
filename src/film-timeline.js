// One logical clock for the camera, environment, cards, titles and recording.
export const filmPaces = { slow: .7, normal: 1, fast: 1.45, extreme: 2.2 }
export const filmOpeningSeconds = 4.2
export const auroraBuildSeconds = 7.2
export const auroraOrbitSeconds = 3.6
const openingFor=options=>options.style==='极光造树'?auroraBuildSeconds:filmOpeningSeconds

export function advanceFilmClock(clock, dt, options = {}) {
  return clock + (options.paused ? 0 : Math.max(0, dt) * (filmPaces[options.pace] || 1))
}

export function filmTimeline(clock, options = {}) {
  const elapsed = Math.max(0, clock),openingSeconds=openingFor(options)
  const contentTime = Math.max(0, elapsed - openingSeconds)
  const sceneSeconds = Math.max(2, Number(options.sceneSeconds) || 10)
  const photoSeconds = Math.max(.5, Number(options.photoSeconds) || 4)
  const photoStart=openingSeconds+(options.style==='极光造树'?auroraOrbitSeconds:0)
  const photoTime=Math.max(0,elapsed-photoStart)
  const sceneIndex = Math.floor(contentTime / sceneSeconds+1e-10)
  const photoIndex = Math.floor(photoTime / photoSeconds+1e-10)
  return {
    clock: elapsed,
    stage: elapsed < openingSeconds ? 'opening' : 'playing',
    photosVisible: elapsed+1e-10 >= photoStart && options.photos !== false,
    contentTime, sceneIndex, photoIndex,
    scenePhase: Math.max(0,contentTime - sceneIndex * sceneSeconds) / sceneSeconds,
    photoPhase: Math.max(0,photoTime - photoIndex * photoSeconds) / photoSeconds,
    sceneSeconds, photoSeconds,
  }
}

export function seekFilmClock(clock, direction, options = {}) {
  const step = Math.sign(direction)
  if (step === 0) return Math.max(0, clock)
  const state = filmTimeline(clock, options)
  if (state.stage === 'opening') return step > 0 ? openingFor(options) : 0
  if (step < 0 && state.sceneIndex === 0) return 0
  const index = state.sceneIndex + step
  return openingFor(options) + Math.max(0, index) * state.sceneSeconds
}
