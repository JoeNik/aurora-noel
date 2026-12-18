const styles={
  '温柔慢镜':{kind:'lantern',entry:'low-orbit',size:.225,depth:8.4,rotation:.018},
  '经典环绕':{kind:'orbit',entry:'side-sweep',size:.225,depth:9.2,rotation:.025},
  '产品橱窗':{kind:'gallery',entry:'curtain-rise',size:.19,depth:8.8,rotation:.012},
  '动感快切':{kind:'kinetic',entry:'diagonal-whip',size:.15,depth:7.2,rotation:.102},
  '星河梦境':{kind:'constellation',entry:'starfall',size:.14,depth:10,rotation:.02},
  '极光造树':{kind:'aurora',entry:'branch-spring',size:.245,depth:7.8,rotation:.034},
}
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const defaultRatios=[.65,1,1.5,2.2]
const stages=new Map()
const row=(count,bottom=-.68,top=.16)=>Array.from({length:count},(_,index)=>{
  const step=1.88/count
  return [-.94+index*step+.018,bottom,-.94+(index+1)*step-.018,top]
})
const stacked=[[-.92,-.30,.92,.14],[-.92,-.72,.92,-.34]]
function candidates(style,aspect){
  const narrow=aspect<.8,portrait=aspect<1.25
  const single=[[-.92,-.68,.92,.22]]
  if(style.kind==='aurora')return [single]
  if(style.kind==='lantern')return [single]
  if(style.kind==='orbit'){
    if(narrow)return [[[-.92,-.68,.92,.22]]]
    if(portrait)return [row(2),[[-.90,-.68,.90,.16]]]
    if(aspect<1.5)return [row(2,-.68,.16),[[-.90,-.68,.90,.16]]]
    return [row(3),row(2),[[-.90,-.68,.90,.16]]]
  }
  if(style.kind==='gallery')return [narrow?stacked:row(2,-.68,.22),[[-.90,-.68,.90,.22]]]
  if(style.kind==='kinetic'){
    const diagonal=Array.from({length:4},(_,role)=>[-.94+role*.47+.012,-.39-role*.08,-.94+(role+1)*.47-.012,.19-role*.08])
    const pair=[[-.92,-.48,-.04,.22],[.04,-.68,.92,.02]]
    return narrow?[[[-.92,-.68,.92,.22]]]:aspect<1.5?[pair,single]:[diagonal,pair,single]
  }
  const constellation=Array.from({length:3},(_,index)=>{const step=1.88/3;return [-.94+index*step+.018,-.36,-.94+(index+1)*step-.018,.08]})
  return narrow?[stacked,single]:[constellation,row(2),single]
}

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

export function filmPose(styleName,slot,time,cameraAspect,photoAspect,role=0,compositionAspect=photoAspect,viewportHeight=720,photoCount=Infinity,projectionShift={},photoRatios=[]){
  const style=styles[styleName]||styles['温柔慢镜'],aspect=Math.max(.1,Number(cameraAspect)||1),ratio=Math.max(.1,Number(photoAspect)||1),height=Math.max(1,Number(viewportHeight)||720)
  const available=Math.max(0,Math.floor(Number(photoCount))),shiftX=Number(projectionShift.x)||0,shiftY=Number(projectionShift.y)||0,baseStage=stageFor(styleName,style,aspect,height,available,compositionAspect,40,shiftX,shiftY,photoRatios)
  const stage=available>0&&available<baseStage.cells.length?{...baseStage,cells:baseStage.cells.slice(0,available),photos:baseStage.photos.slice(0,available)}:baseStage
  const cell=stage.cells[role%stage.cells.length],sizeKey=`${role}:${ratio}`
  if(!stage.sizes.has(sizeKey)){
    if(stage.sizes.size>=128)stage.sizes.clear()
    stage.sizes.set(sizeKey,Math.min(Math.max(style.size,readableSize(ratio,height)*1.02),cellSize(cell,style,aspect,ratio,40,shiftX,shiftY)))
  }
  const size=stage.sizes.get(sizeKey),cycle=clamp(time/7.2,0,1),phase=cycle+slot*.173
  const entranceRaw=clamp(cycle/.18,0,1),exitRaw=clamp((cycle-.82)/.18,0,1)
  const entrance=clamp(springProgress(entranceRaw),0,1),exit=clamp(1-springProgress(exitRaw),0,1)
  const wave=Math.sin(phase*Math.PI*2+role*.73),centerRole=(stage.photos.length-1)/2,direction=Math.sign(role-centerRole)
  const rotation=style.kind==='kinetic'?(role%2===0?-1:1)*(.09+wave*.012):style.kind==='gallery'?direction*.012:wave*style.rotation
  const targetX=(cell[0]+cell[2])/4,targetY=(cell[1]+cell[3])/4
  const offset=style.kind==='lantern'?[0,-.035]:style.kind==='orbit'?[direction*.045,.012]:style.kind==='gallery'?[direction*.025,0]:style.kind==='kinetic'?[direction*.045,-.028]:[direction*.025,.040]
  const pathProgress=exitRaw>0?exit:entrance,route=1-pathProgress,drift=style.kind==='orbit'?.003:.002
  const x=targetX+offset[0]*route+Math.cos(phase*Math.PI*2+role)*drift/2
  const y=targetY+offset[1]*route+Math.sin(phase*Math.PI*2+role)*.0015
  const half=frameExtents(aspect,ratio,size,rotation,x*2,y*2,40,0,0)
  const depth=style.depth+(style.kind==='constellation'?role*1.1:style.kind==='orbit'?role*.18:role*.06)
  const opacity=clamp(Math.min(entrance,exit),0,1)
  if(style.kind==='aurora'){
    const pop=clamp(cycle/.28,0,1),returning=clamp((cycle-.70)/.30,0,1)
    const settle=springProgress(pop),returnEase=returning*returning*(3-2*returning)
    const progress=returning>0?1-returnEase:settle
    return {x,y,targetX,targetY,startX:targetX+offset[0],startY:targetY+offset[1],pathProgress:progress,size,depth,rotation,opacity:1,entrance:clamp(settle,0,1),exit:1-returnEase,entry:style.entry,count:1,kind:style.kind,photos:[0],halfWidth:half.x,halfHeight:half.y,signature:style.kind}
  }
  return {x,y,targetX,targetY,startX:targetX+offset[0],startY:targetY+offset[1],pathProgress, size,depth,rotation,opacity,entrance,exit,entry:style.entry,count:stage.photos.length,kind:style.kind,photos:stage.photos,halfWidth:half.x,halfHeight:half.y,signature:style.kind}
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
