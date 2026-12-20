import { filmTimeline, auroraBuildSeconds, auroraOrbitSeconds } from './film-timeline.js'
export { auroraBuildSeconds } from './film-timeline.js'
const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value))
const smooth=(value,from,to)=>{const t=clamp((value-from)/(to-from));return t*t*(3-2*t)}

export function auroraFilmState(clock,options={}){
  const elapsed=Math.max(0,Number(clock)||0)
  const timeline=filmTimeline(elapsed,{photoSeconds:4.5,sceneSeconds:12,...options,style:'极光造树'})
  const buildSeconds=Math.max(.1,timeline.openingSeconds),orbitSeconds=timeline.orbitSeconds||auroraOrbitSeconds
  const {contentTime,scenePhase,photoIndex,photoPhase}=timeline
  const compositionTime=contentTime
  const buildProgress=smooth(elapsed,0,buildSeconds)
  const bloom=smooth(scenePhase,.10,.22)*(1-smooth(scenePhase,.55,.72))
  const codeStage=elapsed<buildSeconds?'build':compositionTime<orbitSeconds?'orbit':'gallery'
  const codeProgress=codeStage==='build'?buildProgress:codeStage==='orbit'?clamp(compositionTime/orbitSeconds):photoPhase
  const codeSteps={build:7,orbit:4,gallery:6}
  const codeStep=codeStage==='build'
    ?Math.min(codeSteps.build-1,Math.floor(codeProgress*codeSteps.build))
    :codeStage==='orbit'
      ?Math.min(codeSteps.orbit-1,Math.floor(codeProgress*codeSteps.orbit))
      :Math.min(codeSteps.gallery-1,Math.floor(photoPhase*codeSteps.gallery))
  return {clock:elapsed,contentTime,scenePhase,buildProgress,bloom,orbitAngle:contentTime*.34,photoIndex,photoPhase,photoCycle:photoPhase,codeStage,codeStep,codeProgress,buildSeconds,orbitSeconds,photoStart:timeline.photoStart}
}
