const styles={
  '温柔慢镜':{kind:'lantern',entry:'low-orbit',size:.225,depth:8.4,rotation:.018,photos:{hold:.78,beat:.18,lead:.22,trail:.24}},
  '经典环绕':{kind:'orbit',entry:'side-sweep',size:.225,depth:9.2,rotation:.025,photos:{hold:.62,beat:.28,lead:.34,trail:.32}},
  '产品橱窗':{kind:'gallery',entry:'curtain-rise',size:.19,depth:8.8,rotation:.012,photos:{hold:.94,beat:.08,lead:.12,trail:.14}},
  '动感快切':{kind:'kinetic',entry:'diagonal-whip',size:.15,depth:7.2,rotation:.102,photos:{hold:.24,beat:.88,lead:.84,trail:.76}},
  '星河梦境':{kind:'constellation',entry:'starfall',size:.14,depth:10,rotation:.02,photos:{hold:.70,beat:.20,lead:.27,trail:.31}},
  '极光造树':{kind:'aurora',entry:'branch-spring',size:.245,depth:7.8,rotation:.034},
}
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const defaultRatios=[.65,1,1.5,2.2]
const stages=new Map()
// Only one photograph leaves the tree. Album length must not select a smaller,
// off-centre cell left over from the old simultaneous-photo compositions.
function candidates(){return [[[ -.92,-.68,.92,.22 ]]]}
const entranceKinds=['gentle-rise','side-glide','soft-turn','snow-catch','spring-pop']

export function springProgress(progress){
  const t=clamp(progress,0,1)
  if(t===0||t===1)return t
  const damping=.68,frequency=8.5,dampedFrequency=frequency*Math.sqrt(1-damping*damping),seconds=t*1.45
  return 1-Math.exp(-damping*frequency*seconds)*(Math.cos(dampedFrequency*seconds)+damping/Math.sqrt(1-damping*damping)*Math.sin(dampedFrequency*seconds))
}
export function springAxis(position,velocity,target,dt,frequency=12,damping=.72){
  const elapsed=Math.max(0,dt),dampedFrequency=frequency*Math.sqrt(1-damping*damping)
  const displacement=position-target,sineCoefficient=(velocity+damping*frequency*displacement)/dampedFrequency
  const decay=Math.exp(-damping*frequency*elapsed),angle=dampedFrequency*elapsed,cosine=Math.cos(angle),sine=Math.sin(angle)
  const nextDisplacement=decay*(displacement*cosine+sineCoefficient*sine)
  const nextVelocity=decay*((-damping*frequency)*(displacement*cosine+sineCoefficient*sine)+(-displacement*dampedFrequency*sine+sineCoefficient*dampedFrequency*cosine))
  return {position:target+nextDisplacement,velocity:nextVelocity}
}

function frameExtents(aspect,ratio,size,rotation,x,y,fov=40,shiftX=0,shiftY=0){
  const width=1.12*ratio*1.18+.20,height=1.12*1.30+.20
  const c=Math.abs(Math.cos(rotation)),s=Math.abs(Math.sin(rotation)),tangent=Math.tan(fov*Math.PI/360)
  const near=(width*s+.14*c)*size*tangent/1.12,divisor=Math.max(.01,1-near)
  return {x:((width*c+.14*s)*size/(1.12*aspect)+Math.abs(x+shiftX)*near)/divisor,y:(height*size/1.12+Math.abs(y+shiftY)*near)/divisor}

}
function projectedFrameBounds(aspect,ratio,size,rotation,x,y,depth,fov=40,shiftX=0,shiftY=0){
  const width=1.12*ratio*1.18+.20,height=1.12*1.30+.20,tangent=Math.tan(fov*Math.PI/360)
  const worldHeight=2*depth*tangent,scale=worldHeight*size/1.12,centerX=x*worldHeight*aspect,centerY=y*worldHeight
  const c=Math.cos(rotation),s=Math.sin(rotation),bounds=[Infinity,Infinity,-Infinity,-Infinity]
  for(const localX of [-width/2,width/2])for(const localY of [-height/2,height/2])for(const localZ of [-.07,.07]){
    const px=centerX+(c*localX+s*localZ)*scale,py=centerY+localY*scale,pz=-depth+(-s*localX+c*localZ)*scale
    const ndcX=px/(-pz*tangent*aspect),ndcY=py/(-pz*tangent)
    const shiftedX=ndcX-shiftX,shiftedY=ndcY-shiftY
    bounds[0]=Math.min(bounds[0],shiftedX);bounds[1]=Math.min(bounds[1],shiftedY);bounds[2]=Math.max(bounds[2],shiftedX);bounds[3]=Math.max(bounds[3],shiftedY)
  }
  return bounds
}
function cellSize(cell,style,aspect,ratio,fov=40,shiftX=0,shiftY=0){
  const x=(cell[0]+cell[2])/2,y=(cell[1]+cell[3])/2,halfX=(cell[2]-cell[0])/2-.050,halfY=(cell[3]-cell[1])/2-.016
  let low=0,high=.42
  for(let step=0;step<24;step++){
    const size=(low+high)/2,half=frameExtents(aspect,ratio,size,style.rotation,Math.abs(x)+.060,Math.abs(y)+.016,fov,shiftX,shiftY)
    if(half.x<=halfX&&half.y<=halfY)low=size;else high=size
  }
  return low
}
const readableSize=(ratio,height)=>Math.max(60/Math.min(1,ratio),96/Math.max(1,ratio))/height
function stageFor(styleName,style,aspect,height,available=Infinity,photoAspect=1,viewFov=40,shiftX=0,shiftY=0,photoRatios=[]){
  const ratioSet=[...new Set([...defaultRatios,Math.max(.1,Math.min(12,photoAspect)),...photoRatios.map(value=>Math.max(.1,Math.min(12,Number(value)||1)))])].sort((a,b)=>a-b)
  const key=`${styleName}:${aspect}:${height}:${available}:${photoAspect}:${viewFov}:${shiftX}:${shiftY}:${ratioSet.join(',')}`
  if(stages.has(key))return stages.get(key)
  const choices=candidates(style,aspect)
  const ratios=ratioSet
  const fovs=[viewFov,Math.max(viewFov,58)]
  const safe=choices.filter(group=>group.every(cell=>fovs.every(fov=>ratios.every(ratio=>cellSize(cell,style,aspect,ratio,fov,shiftX,shiftY)>=readableSize(ratio,height)*1.01))))
  const allowed=Number.isFinite(available)?Math.max(1,Math.floor(available)):Infinity
  const cells=safe.filter(group=>group.length<=allowed).sort((a,b)=>b.length-a.length)[0]||[[[-.90,-.68,.90,.16]]]
  const stage={cells,photos:cells.map((_,role)=>role),sizes:new Map()}
  if(stages.size>=128)stages.clear()
  stages.set(key,stage)
  return stage
}

export function filmPose(styleName,slot,time,cameraAspect,photoAspect,role=0,compositionAspect=photoAspect,viewportHeight=720,photoCount=Infinity,projectionShift={},photoRatios=[],sequence={}){
  const style=styles[styleName]||styles['温柔慢镜'],aspect=Math.max(.1,Number(cameraAspect)||1),ratio=Math.max(.1,Number(photoAspect)||1),height=Math.max(1,Number(viewportHeight)||720)
  const available=Math.max(0,Math.floor(Number(photoCount))),shiftX=Number(projectionShift.x)||0,shiftY=Number(projectionShift.y)||0,baseStage=stageFor(styleName,style,aspect,height,available,compositionAspect,40,shiftX,shiftY,photoRatios)
  const stage=available>0&&available<baseStage.cells.length?{...baseStage,cells:baseStage.cells.slice(0,available),photos:baseStage.photos.slice(0,available)}:baseStage
  const cell=stage.cells[role%stage.cells.length],sizeKey=`${role}:${ratio}`
  if(!stage.sizes.has(sizeKey)){
    if(stage.sizes.size>=128)stage.sizes.clear()
    stage.sizes.set(sizeKey,Math.min(Math.max(style.size,readableSize(ratio,height)*1.02),cellSize(cell,style,aspect,ratio,40,shiftX,shiftY)))
  }
  const size=stage.sizes.get(sizeKey),cycle=clamp(time/7.2,0,1),phase=cycle+slot*.173
  const constrainPosition=(rawX,rawY,angle,depth,route)=>{
    const progress=Number.isFinite(route)?clamp(route,0,1):1
    let x=rawX*progress,y=rawY*progress
    for(let step=0;step<5;step++){
      const projected=projectedFrameBounds(aspect,ratio,size,angle,x,y,depth,40,shiftX,shiftY)
      let correctionX=0,correctionY=0
      if(projected[0]<-.98)correctionX=-.98-projected[0]
      else if(projected[2]>.98)correctionX=.98-projected[2]
      if(projected[1]<-.98)correctionY=-.98-projected[1]
      else if(projected[3]>.98)correctionY=.98-projected[3]
      if(!correctionX&&!correctionY)break
      x+=correctionX/(2*aspect);y+=correctionY/2
    }
    return [x,y]
  }
  const rhythm=style.photos||{hold:.65},entry=.09+(1-rhythm.hold)*.18,exitWindow=.09+(1-rhythm.hold)*.16
  const entranceRaw=clamp(cycle/entry,0,1),exitRaw=clamp((cycle-(1-exitWindow))/exitWindow,0,1)
  const entrance=clamp(springProgress(entranceRaw),0,1),exit=clamp(1-springProgress(exitRaw),0,1)
  const wave=Math.sin(phase*Math.PI*2+role*.73),centerRole=(stage.photos.length-1)/2,direction=Math.sign(role-centerRole)
  const variantValue=Number.isFinite(sequence.entranceVariant)?sequence.entranceVariant:(Number(sequence.entranceSeed)||slot)
  const entranceVariant=((Math.floor(variantValue)%5)+5)%5,entranceKind=entranceKinds[entranceVariant]
  const roll=Number.isFinite(sequence.entranceRoll)?clamp(sequence.entranceRoll,0,1):.5,sign=roll<.5?-1:1
  const targetX=(cell[0]+cell[2])/4,targetY=(cell[1]+cell[3])/4
  const offset=[[0,-.035],[sign*.035,0],[sign*.018,-.012],[sign*.012,.035],[0,-.015]][entranceVariant]
  const rawEntry=entranceVariant===4?springProgress(entranceRaw):entranceRaw*entranceRaw*(3-2*entranceRaw)
  const pathProgress=exitRaw>0?exit:rawEntry,route=1-clamp(pathProgress,0,1)
  const rotation=(style.kind==='kinetic'?-.09:wave*style.rotation)+(entranceVariant===2?sign*.065*route:0)
  const drift=style.kind==='orbit'?.003:.002
  const depth=style.depth+(style.kind==='constellation'?role*1.1:style.kind==='orbit'?role*.18:role*.06)
  const proposedX=targetX+offset[0]*route+Math.cos(phase*Math.PI*2+role)*drift/2
  const proposedY=targetY+offset[1]*route+Math.sin(phase*Math.PI*2+role)*.0015
  const [x,y]=constrainPosition(proposedX,proposedY,rotation,depth)
  const half=frameExtents(aspect,ratio,size,rotation,x*2,y*2,40,shiftX,shiftY)
  const opacity=clamp(Math.min(entrance,exit),0,1)
  if(style.kind==='aurora'){
    const pop=clamp(cycle/.28,0,1),returning=clamp((cycle-.70)/.30,0,1)
    const settle=springProgress(pop),returnEase=returning*returning*(3-2*returning)
    const progress=returning>0?1-returnEase:settle
    return {x,y,targetX,targetY,startX:targetX+offset[0],startY:targetY+offset[1],pathProgress:progress,size,depth,rotation,opacity:1,entrance:clamp(settle,0,1),exit:1-returnEase,entry:style.entry,phase:cycle,entranceVariant,entranceKind,count:1,kind:style.kind,photos:[0],halfWidth:half.x,halfHeight:half.y,signature:style.kind}
  }
  return {x,y,targetX,targetY,startX:targetX+offset[0],startY:targetY+offset[1],pathProgress, size,depth,rotation,opacity,entrance,exit,entry:style.entry,phase:cycle,entranceVariant,entranceKind,count:1,kind:style.kind,photos:[0],halfWidth:half.x,halfHeight:half.y,signature:style.kind,hold:rhythm.hold}
}

export function filmTitleRects(aspect,width=aspect*720,height=720,viewportWidth=width){
  const visibleWidth=Math.min(width,viewportWidth)
  if(visibleWidth<760){const left=visibleWidth*.08,right=visibleWidth*.92,top=height*.04,bottom=height*.39;return [[left/width*2-1,right/width*2-1,1-bottom/height*2,1-top/height*2]]}
  const left=visibleWidth*.05,right=left+Math.min(visibleWidth*.27,360),top=height*.05,bottom=height*.39
  return [[left/width*2-1,right/width*2-1,1-bottom/height*2,1-top/height*2]]
}
export function filmControlsRects(width,height,bottomInset=Math.max(24,height<760?8:24),rectHeight=52,viewportWidth=width){
  const visibleWidth=Math.min(width,viewportWidth),left=(visibleWidth-Math.min(visibleWidth-20,510))/2,right=left+Math.min(visibleWidth-20,510),bottom=height-bottomInset,top=bottom-rectHeight
  return [[left/width*2-1,right/width*2-1,1-bottom/height*2,1-top/height*2]]
}
export const filmStyles=Object.keys(styles)
