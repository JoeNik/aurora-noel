// One logical clock for the camera, environment, cards, titles and recording.
export const filmPaces = { slow: .7, normal: 1, fast: 1.45, extreme: 2.2 }
export const filmOpeningSeconds = 4.2
export const auroraBuildSeconds = 7.2
export const auroraOrbitSeconds = 3.6
const openingFor=options=>Math.max(.1,Number(options.openingSeconds)||(options.style==='极光造树'?auroraBuildSeconds:filmOpeningSeconds))
const orbitFor=options=>Math.max(0,Number(options.orbitSeconds)||(options.style==='极光造树'?auroraOrbitSeconds:0))
function photoSeed(style,cycle,index){
  const value=`${style||'温柔慢镜'}:${cycle}:${index}`
  let hash=2166136261
  for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619)}
  return hash>>>0
}

export function advanceFilmClock(clock, dt, options = {}) {
  return clock + (options.paused ? 0 : Math.max(0, dt) * (filmPaces[options.pace] || 1))
}

export function filmTimeline(clock, options = {}) {
  const elapsed = Math.max(0, clock),openingSeconds=openingFor(options)
  const contentTime = Math.max(0, elapsed - openingSeconds)
  const sceneSeconds = Math.max(2, Number(options.sceneSeconds) || 10)
  const photoSeconds = Math.max(.5, Number(options.photoSeconds) || 4)
  const orbitSeconds=orbitFor(options)
  const photoStart=openingSeconds+orbitSeconds
  const photoTime=Math.max(0,elapsed-photoStart)
  const sceneIndex = Math.floor(contentTime / sceneSeconds+1e-10)
  const hasPhotoCount=options.photoCount!==undefined&&Number.isFinite(Number(options.photoCount))
  const photoCount=hasPhotoCount?Math.max(0,Math.floor(Number(options.photoCount))):null
  const rawPhotoIndex=Math.floor(photoTime / photoSeconds+1e-10)
  const photoCycle=photoCount?Math.floor(rawPhotoIndex/photoCount):0
  const photoIndex=photoCount?rawPhotoIndex%photoCount:rawPhotoIndex
  const photosEnabled=options.photos!==false&&(!hasPhotoCount||photoCount>0)&&elapsed+1e-10>=photoStart
  const visiblePhotoIndex=photosEnabled?photoIndex:null
  const visiblePhotoIndices=visiblePhotoIndex===null?[]:[visiblePhotoIndex]
  return {
    clock: elapsed,
    openingSeconds,orbitSeconds,photoStart,
    stage: elapsed < openingSeconds ? 'opening' : 'playing',
    photosVisible: visiblePhotoIndex!==null,
    contentTime, sceneIndex, photoIndex, rawPhotoIndex, photoCycle, photoCount,
    visiblePhotoIndex,visiblePhotoIndices,
    entranceSeed:visiblePhotoIndex===null?null:photoSeed(options.style,photoCycle,photoIndex),
    entranceVariant:visiblePhotoIndex===null?null:photoSeed(options.style,photoCycle,photoIndex)%5,
    entranceRoll:visiblePhotoIndex===null?null:((photoSeed(options.style,photoCycle,photoIndex)/4294967296*5)%1),
    scenePhase: Math.max(0,contentTime - sceneIndex * sceneSeconds) / sceneSeconds,
    photoPhase: Math.max(0,photoTime - rawPhotoIndex * photoSeconds) / photoSeconds,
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
