import { filmPaces } from './film-timeline.js'
import { auroraBuildSeconds, auroraOrbitSeconds } from './film-timeline.js'

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const validTime=(value,fallback,min,max)=>clamp(Number.isFinite(Number(value))?Number(value):fallback,min,max)

// Keep the user-selected wall-clock duration. Compress only the export's shot
// schedule so an aurora build/orbit leaves time for actual photo holds.
export function planFilmExport(duration, options={}, photoCount=0){
  const seconds=validTime(duration,10,1,600),pace=filmPaces[options.pace]||1
  const safeCount=Math.max(0,Math.floor(Number(photoCount)||0))
  const active=options.photos!==false&&safeCount>0
  const isAurora=options.style==='极光造树'
  const openingBase=isAurora?auroraBuildSeconds+auroraOrbitSeconds:4.2
  const openingWall=active?Math.min(openingBase/pace,seconds*.34):Math.min(openingBase/pace,seconds*.72)
  const totalOpeningClock=openingWall*pace
  const openingScale=Math.min(1,totalOpeningClock/openingBase)
  const orbitSeconds=isAurora?auroraOrbitSeconds*openingScale:0
  const openingSeconds=isAurora?auroraBuildSeconds*openingScale:totalOpeningClock
  const availableWall=Math.max(.1,seconds-(openingSeconds+orbitSeconds)/pace)
  const requestedPhotoWall=validTime(options.photoSeconds,4,.5,60)/pace
  const photoCycles=active?Math.max(1,Math.min(safeCount,Math.floor(availableWall/Math.max(2,requestedPhotoWall)))):0
  const perPhotoWall=active?availableWall/photoCycles:requestedPhotoWall
  const photoSeconds=perPhotoWall*pace
  return {
    duration:seconds,
    photoCycles,
    options:{...options,openingSeconds,orbitSeconds,photoSeconds,sceneSeconds:Math.min(validTime(options.sceneSeconds,10,2,600),Math.max(2,seconds*pace))},
  }
}
