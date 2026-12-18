import * as T from 'three'
import { coverCrop, normalizeAdjustment, photoRatio } from './photo-adjustment'
import { filmPose, springAxis } from './film-choreography'
import { resolveGalleryInteraction, resolveGalleryStep } from './gallery-interaction'

const TAU=Math.PI*2

const styles={
  '细金线':{frame:'#ad8242',highlight:'#f2d99e',mat:'#f6efdf',reveal:'#745b37',kind:'mat',metalness:.86,roughness:.2,profile:.006,matBorder:.012},
  '无框悬浮':{frame:'#eee8dc',highlight:'#ffffff',mat:'#ffffff',reveal:'#d5cdbf',kind:'none',metalness:.16,roughness:.28,profile:.012,matBorder:0},
  '曜石黑':{frame:'#121519',highlight:'#d0b276',mat:'#fffdf7',reveal:'#c0a66d',kind:'black',metalness:.58,roughness:.19,profile:.044,matBorder:.052},
  '拍立得':{frame:'#eee7da',highlight:'#ffffff',mat:'#fffdf8',reveal:'#d0c5b3',kind:'polaroid',metalness:.03,roughness:.64,profile:.014,matBorder:.04},
  '雾面银':{frame:'#929eac',highlight:'#eef4fb',mat:'#f7f9fc',reveal:'#586473',kind:'silver',metalness:.84,roughness:.22,profile:.01,matBorder:.012},
}

function shadowTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128
  const context=canvas.getContext('2d'),gradient=context.createRadialGradient(64,64,17,64,64,63)
  gradient.addColorStop(0,'rgba(0,0,0,.28)');gradient.addColorStop(.58,'rgba(0,0,0,.16)');gradient.addColorStop(1,'rgba(0,0,0,0)')
  context.fillStyle=gradient;context.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}
function ring(width,height,innerWidth,innerHeight,z,depth,bevel=.012){
  const shape=new T.Shape(),x=width/2,y=height/2,ix=innerWidth/2,iy=innerHeight/2
  shape.moveTo(-x,-y);shape.lineTo(x,-y);shape.lineTo(x,y);shape.lineTo(-x,y);shape.closePath()
  const hole=new T.Path();hole.moveTo(-ix,-iy);hole.lineTo(-ix,iy);hole.lineTo(ix,iy);hole.lineTo(ix,-iy);hole.closePath();shape.holes.push(hole)
  const geometry=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSegments:3,bevelSize:bevel,bevelThickness:bevel,curveSegments:1})
  geometry.translate(0,0,z);return geometry
}

export function makeGallery(reduce,renderer){
  const root=new T.Group(),cards=new Map(),ray=new T.Raycaster(),pointer=new T.Vector2()
  const desired=new T.Vector3(),preview=new T.Vector3(),facing=new T.Quaternion(),rotation=new T.Quaternion(),pitch=new T.Quaternion(),filmFacing=new T.Quaternion(),screenWorld=new T.Vector3(),screenLocal=new T.Vector3(),up=new T.Vector3(0,1,0),depthAxis=new T.Vector3(0,0,1)
  const filmWorldStart=new T.Vector3(),filmWorldEnd=new T.Vector3()
  const filmAnchor=new T.Vector3()
  const opacityMeshes=[]
  const loader=new T.TextureLoader(),maxAnisotropy=renderer.capabilities.getMaxAnisotropy()
  ray.layers.set(1)
  let hitTargets=[],hovered=null,opened=null,holdClock=0,nextPosition=0,handPinching=false
  let filmCompanions=new Map()
  let aspectWarningIssued=false
  let showcase={enabled:false,seconds:4},showcasePaused=false,showcaseIndex=0,showcaseClock=0,style='细金线',directorMode=false,directorStyle='温柔慢镜',film={active:false,index:0,phase:0,side:-1}
  const trail={active:false,progress:0,returning:false,burst:0,start:filmWorldStart,end:filmWorldEnd}
  function rebuild(card,ratio){
    const height=1.12,width=height*ratio,short=Math.min(width,height),palette=styles[style]||styles['细金线'],matBorder=short*palette.matBorder
    const kind=(styles[style]||styles['细金线']).kind
    const hasMat=['mat','silver'].includes(kind),profile=styles[style]||styles['细金线'],moulding=short*profile.profile
    const innerX=width+(hasMat?matBorder*2:0),innerY=height+(hasMat?matBorder*2:0)
    const outerX=innerX+moulding*2,outerY=innerY+moulding*2+(kind==='polaroid'?height*.12:0)
    const old=[card.frame.geometry,card.reveal.geometry,card.mat.geometry,card.art.geometry]
    card.frame.visible=kind!=='none'
    const fineLine=kind==='mat'
    const frameBevel=kind==='polaroid'?.004:fineLine?.003:.012
    card.frame.geometry=ring(outerX,outerY,innerX,innerY,-.055,.105,frameBevel)
    card.trim.geometry.dispose();card.trim.geometry=ring(outerX*.975,outerY*.975,outerX*.94,outerY*.94,.038,.012,fineLine?.002:.012)
    card.inlay.geometry.dispose();card.inlay.geometry=ring(innerX*.99,innerY*.99,width*.99,height*.99,.033,.012,hasMat?.002:.012)
    card.trim.visible=kind!=='none'
    card.inlay.visible=hasMat
    card.reveal.geometry=ring(width+.018,height+.018,width-.018,height-.018,-.004,.012)
    card.mat.geometry=new T.PlaneGeometry(innerX,innerY)
    card.mat.visible=['mat','silver'].includes(kind)
    card.mat.position.z=.001
    if(kind==='polaroid'){
      const shape=new T.Shape(),x=outerX/2,y=outerY/2,openingY=height*.06
      shape.moveTo(-x,-y);shape.lineTo(x,-y);shape.lineTo(x,y);shape.lineTo(-x,y);shape.closePath()
      const hole=new T.Path();hole.moveTo(-width/2,-height/2+openingY);hole.lineTo(-width/2,height/2+openingY);hole.lineTo(width/2,height/2+openingY);hole.lineTo(width/2,-height/2+openingY);hole.closePath();shape.holes.push(hole)
      card.frame.geometry.dispose();card.frame.geometry=new T.ExtrudeGeometry(shape,{depth:.07,bevelEnabled:true,bevelSegments:3,bevelSize:.004,bevelThickness:.004});card.frame.geometry.translate(0,0,-.05)
    }
    card.art.geometry=new T.PlaneGeometry(width,height)
    card.frame.scale.setScalar(1);card.art.position.z=.016
    card.art.position.y=kind==='polaroid'?height*.09:0;card.reveal.position.y=card.art.position.y
    old.forEach(geometry=>geometry?.dispose())
    card.shadow.scale.set(outerX*1.2,outerY*1.2,1)
    applyCrop(card)
  }
  function applyCrop(card){
    if(!card.texture)return
    const crop=coverCrop(card.adjustment,card.sourceAspect,card.aspect)
    const image=card.texture.image
    const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height
    const x=crop.offsetX*width,y=(1-crop.offsetY-crop.repeatY)*height
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d')
    canvas.width=Math.max(1,Math.round(crop.repeatX*width));canvas.height=Math.max(1,Math.round(crop.repeatY*height))
    context.drawImage(image,x,y,width*crop.repeatX,height*crop.repeatY,0,0,canvas.width,canvas.height)
    const previous=card.croppedTexture
    card.croppedTexture=new T.CanvasTexture(canvas);card.croppedTexture.colorSpace=T.SRGBColorSpace;card.croppedTexture.anisotropy=maxAnisotropy;card.croppedTexture.needsUpdate=true
    card.art.material.map=card.croppedTexture
    if(previous)previous.dispose()
  }
  function setAdjustment(card,item){card.adjustment=normalizeAdjustment(item.adjustment);card.aspect=photoRatio(card.adjustment,card.sourceAspect);rebuild(card,card.aspect)}
  function applyStyle(card){
    const palette=styles[style]||styles['细金线']
    card.frame.material.color.set(palette.frame);card.frame.material.metalness=palette.metalness;card.frame.material.roughness=palette.roughness
    card.trim.material.color.set(palette.highlight);card.inlay.material.color.set(style==='雾面银'?'#687584':style==='细金线'?'#d2b578':'#ad915d');card.reveal.material.color.set(palette.reveal);card.mat.material.color.set(palette.mat);card.art.material.alphaMap=palette.kind==='none'?card.roundMask:null
    for(const mesh of card.meshes){
      const transparent=directorMode||mesh===card.shadow||mesh===card.art&&palette.kind==='none'
      if(mesh.material.transparent!==transparent){mesh.material.transparent=transparent;mesh.material.needsUpdate=true}
    }
    card.art.material.alphaTest=palette.kind==='none'?.5:0
    card.frame.material.emissive.set(palette.frame).multiplyScalar(.055)
  }
  function makeCard(item,index){
    const angle=index*2.399963+.53,count=Math.max(1,cards.size+1),scale=Math.max(.48,Math.min(.87,.87*Math.sqrt(12/count))),radius=7.7+Math.floor(index/8)%3*.4
    const ornament=index<2
    const ornamentAngle=[-.82,0,.82][index%3]
    const home=ornament?new T.Vector3(Math.sin(ornamentAngle)*3.03,1.55+(index%2)*1.20,Math.cos(ornamentAngle)*3.03):new T.Vector3(Math.sin(angle)*radius,-3.65+(index*7%9)*.60,Math.cos(angle)*radius)
    const group=new T.Group();group.position.copy(home);group.scale.setScalar(ornament?.82:scale);if(ornament)group.rotation.y=ornamentAngle
    const homeQuaternion=group.quaternion.clone()
    const pivot=new T.Group()
    const frame=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:'#bd9859',metalness:.72,roughness:.27,envMapIntensity:1.5}))
    const trim=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:'#f4dfae',metalness:.78,roughness:.2,envMapIntensity:1.3}))
    const inlay=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:'#d2b578',metalness:.72,roughness:.25,envMapIntensity:1.1}))
    const reveal=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:'#d8c291',toneMapped:false}))
    const mat=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#fff',toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2}))
    const art=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#fff',toneMapped:false,fog:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}))
    const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:.32,depthWrite:false,toneMapped:false}))
    shadow.position.z=-.055;shadow.renderOrder=-1;art.position.z=.012;art.renderOrder=2;art.userData.id=item.id
    const roundCanvas=document.createElement('canvas');roundCanvas.width=roundCanvas.height=64
    const ctx=roundCanvas.getContext('2d');ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(0,0,64,64,2);ctx.fill()
    const roundMask=new T.CanvasTexture(roundCanvas)
    frame.userData.id=item.id;pivot.add(shadow,frame,trim,inlay,reveal,mat,art);group.add(pivot);root.add(group);group.traverse(object=>object.layers.set(1))
    const meshes=[frame,trim,inlay,reveal,mat,art,shadow]
    let hangers=[]
    if(ornament){
      const hangerMetal=new T.MeshStandardMaterial({color:'#e5bf7f',metalness:.76,roughness:.3,emissive:'#6b421d',emissiveIntensity:.18})
      const loop=new T.Mesh(new T.TorusGeometry(.075,.012,5,14),hangerMetal);loop.position.set(0,.64,-.004)
      const stem=new T.Mesh(new T.CylinderGeometry(.008,.008,.13,5),hangerMetal);stem.position.set(0,.55,-.004)
      pivot.add(loop,stem);meshes.push(loop,stem);hangers=[loop,stem]
    }
    const card={id:item.id,group,pivot,frame,trim,inlay,reveal,mat,art,shadow,meshes,hangers,home,index,angle,ornament,homeQuaternion,homeScale:ornament?.82:scale,aspect:1,sourceAspect:1,adjustment:normalizeAdjustment(item.adjustment),texture:null,roundMask,springVelocity:new T.Vector3(),springScaleVelocity:0,springing:false,filmPositionVelocity:{x:0,y:0,z:0},filmScaleVelocity:0,savedPosition:new T.Vector3(),savedQuaternion:new T.Quaternion(),savedScale:new T.Vector3()}
    rebuild(card,1);applyStyle(card);cards.set(item.id,card)
    card.sourceAspect=item.ratio||1
    loader.load(item.url,texture=>{if(cards.get(item.id)!==card){texture.dispose();return}texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=maxAnisotropy;card.sourceAspect=texture.image.naturalWidth/texture.image.naturalHeight||item.ratio||1;card.texture=texture;card.aspect=photoRatio(card.adjustment,card.sourceAspect);rebuild(card,card.aspect);card.art.material.needsUpdate=true;applyCrop(card)},undefined,()=>{})
  }
  function update(items){
    const current=new Set(items.map(item=>item.id))
    for(const [id,card] of cards){if(current.has(id))continue;root.remove(card.group);card.texture?.dispose();card.croppedTexture?.dispose();card.shadow.material.map?.dispose();card.roundMask.dispose();for(const mesh of card.meshes){mesh.geometry.dispose();mesh.material.dispose()}cards.delete(id)}
    for(const item of items){if(!cards.has(item.id))makeCard(item,nextPosition++);else setAdjustment(cards.get(item.id),item)}
    const scale=Math.max(.82,Math.min(1.12,.87*Math.sqrt(12/Math.max(1,cards.size))));for(const card of cards.values())if(!card.ornament)card.homeScale=scale
    hitTargets=[...cards.values()].map(card=>card.art)
    if(!cards.has(opened))opened=null;if(!cards.has(hovered))hovered=null
  }
  function hitTest(camera,x,y){
    root.updateWorldMatrix(true,true)
    for(const card of cards.values()){
      card.savedPosition.copy(card.group.position);card.savedQuaternion.copy(card.group.quaternion);card.savedScale.copy(card.group.scale)
      card.group.position.copy(card.home);card.group.scale.setScalar(card.homeScale)
    }
    root.updateWorldMatrix(true,true);ray.layers.set(1);ray.setFromCamera(pointer.set(x,y),camera)
    const id=ray.intersectObjects(hitTargets,false)[0]?.object.userData.id??null
    for(const card of cards.values()){card.group.position.copy(card.savedPosition);card.group.quaternion.copy(card.savedQuaternion);card.group.scale.copy(card.savedScale)}
    root.updateWorldMatrix(true,true);return id
  }
  function visibleHit(camera,x,y){
    root.updateWorldMatrix(true,true)
    ray.layers.set(1);ray.layers.enable(2)
    ray.setFromCamera(pointer.set(x,y),camera)
    const intersections=ray.intersectObjects(hitTargets,false)
    const topmost=intersections.find(hit=>hit.object.userData.id===opened)||intersections[0]
    return topmost?.object.userData.id??null
  }
  function setCardLayer(card,layer){card?.group.traverse(object=>object.layers.set(layer))}
  function promote(card){
    if(card)card.springing=true
    setCardLayer(card,2)
    if(card)card.shadow.visible=false // Muse: transparent shadow is drawn after opaque art once depthTest is off, greying the photo centre
    for(const mesh of card?.meshes||[])if(mesh.material.depthTest){mesh.material.depthTest=false;mesh.material.needsUpdate=true}
  }
  function demote(card){
    if(card)card.springing=true
    setCardLayer(card,1)
    if(card)card.shadow.visible=true
    for(const mesh of card?.meshes||[])if(!mesh.material.depthTest){mesh.material.depthTest=true;mesh.material.needsUpdate=true}
  }
  function tap(camera,x,y){
    const actualHitId=visibleHit(camera,x,y)
    const homeHitId=hitTest(camera,x,y)
    const action=resolveGalleryInteraction({openedId:opened,actualHitId,homeHitId})
    if(action.type==='none')return false
    if(action.type==='close'){close();return true}
    if(action.type==='switch')demote(cards.get(opened))
    opened=action.id
    promote(cards.get(opened))
    return true
  }
  function close(){
    const card=cards.get(opened)
    if(card)demote(card)
    opened=null
  }
  function step(direction){
    const next=resolveGalleryStep([...cards.keys()],opened,direction)
    if(next===null)return
    if(opened&&cards.has(opened))demote(cards.get(opened))
    opened=next
    promote(cards.get(opened))
  }
  function idAt(index){
    const ids=[...cards.keys()]
    if(!ids.length)return null
    const target=((index%ids.length)+ids.length)%ids.length
    return ids[target]
  }
  function setFilm(value){Object.assign(film,value)}
  function keepOnScreen(camera,card,scale,angle=0,marginY=.035){
    root.updateWorldMatrix(true,false)
    screenWorld.copy(desired);root.localToWorld(screenWorld)
    camera.updateMatrixWorld()
    const cameraPoint=camera.worldToLocal(screenWorld.clone())
    const depth=Math.max(camera.near+.1,-cameraPoint.z)
    const ratio=card?.aspect||1
    const outerWidth=(1.12*ratio*(style==='拍立得'?1.18:1.14)+.20)*scale
    const outerHeight=(1.12*(style==='拍立得'?1.30:1.14)+.20)*scale
    const halfCardHeight=(outerHeight*Math.abs(Math.cos(angle))+outerWidth*Math.abs(Math.sin(angle)))/2
    const halfCardWidth=(outerWidth*Math.abs(Math.cos(angle))+outerHeight*Math.abs(Math.sin(angle)))/2
    const halfNdcX=halfCardWidth*camera.projectionMatrix.elements[0]/depth
    const halfNdcY=halfCardHeight*camera.projectionMatrix.elements[5]/depth
    if((halfNdcX>1||halfNdcY>1)&&!aspectWarningIssued){console.warn('Photo frame exceeds the viewport at this camera aspect');aspectWarningIssued=true}
    const marginX=.025
    screenWorld.project(camera)
    const maxX=Math.max(0,1-halfNdcX-marginX),maxY=Math.max(0,1-halfNdcY-marginY)
    screenWorld.x=T.MathUtils.clamp(screenWorld.x,-maxX,maxX)
    screenWorld.y=T.MathUtils.clamp(screenWorld.y,-maxY,maxY)
    screenWorld.unproject(camera);desired.copy(screenWorld);root.worldToLocal(desired)
  }
  function applyFilmPose(card,pose,camera){
    const viewHeight=2*pose.depth*Math.tan(T.MathUtils.degToRad(camera.fov/2))
    preview.set(pose.x*viewHeight*camera.aspect,pose.y*viewHeight,-pose.depth).applyQuaternion(camera.quaternion).add(camera.position)
    root.updateWorldMatrix(true,false);root.worldToLocal(preview);desired.copy(preview)
    const scale=fitScale(camera,card,viewHeight*pose.size/1.12,pose.depth,pose.rotation)
    keepOnScreen(camera,card,scale,pose.rotation,.10)
    filmFacing.copy(facing).multiply(pitch.setFromAxisAngle(up,pose.rotation))
    if(pose.kind==='aurora'){
      const progress=pose.pathProgress
      card.group.position.copy(card.home).lerp(desired,progress)
      card.group.scale.setScalar(T.MathUtils.lerp(card.homeScale,scale,progress))
      card.group.quaternion.copy(card.ornament?card.homeQuaternion:facing).slerp(filmFacing,T.MathUtils.clamp(progress,0,1))
      const arc=Math.sin(T.MathUtils.clamp(progress,0,1)*Math.PI)
      card.group.position.y+=arc*.38
      card.group.quaternion.multiply(pitch.setFromAxisAngle(depthAxis,Math.sin(film.phase*Math.PI*4)*arc*.035))
    }else{
      card.group.position.copy(desired);card.group.quaternion.copy(filmFacing);card.group.scale.setScalar(scale)
    }
    card.pivot.scale.setScalar(1)
    return scale
  }
  function fitScale(camera,card,scale,depth,angle=0){
    const ratio=card?.aspect||1,projectionX=camera.projectionMatrix.elements[0],projectionY=camera.projectionMatrix.elements[5]
    const width=1.12*ratio*(style==='拍立得'?1.08:1.06)+.12,height=1.12*(style==='拍立得'?1.18:1.06)+.12
    const rotatedWidth=width*Math.abs(Math.cos(angle))+height*Math.abs(Math.sin(angle))
    const rotatedHeight=height*Math.abs(Math.cos(angle))+width*Math.abs(Math.sin(angle))
    return Math.min(scale,depth*1.82/(rotatedWidth*projectionX),depth*1.82/(rotatedHeight*projectionY))
  }
  function screenLayout(camera){
    camera.updateMatrixWorld(true);root.updateWorldMatrix(true,true)
    const photos=[]
    for(const card of cards.values()){
      const rect=[Infinity,Infinity,-Infinity,-Infinity]
      let included=false
      const includePoint=point=>{
        if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(point.z))return
        if(point.z< -8||point.z>1.2||Math.abs(point.x)>100||Math.abs(point.y)>100)return
        const x=(point.x*.5+.5)*renderer.domElement.clientWidth
        const y=(-point.y*.5+.5)*renderer.domElement.clientHeight
        rect[0]=Math.min(rect[0],x);rect[1]=Math.min(rect[1],y);rect[2]=Math.max(rect[2],x);rect[3]=Math.max(rect[3],y);included=true
      }
      card.group.traverse(object=>{
        if(!object.isMesh||object===card.shadow||!object.visible)return
        const geometry=object.geometry
        if(!geometry.boundingBox)geometry.computeBoundingBox()
        if(!geometry.boundingBox)return
        const box=geometry.boundingBox
        if(!Number.isFinite(box.min.x+box.min.y+box.min.z+box.max.x+box.max.y+box.max.z))return
        for(let corner=0;corner<8;corner++){
          screenWorld.set(corner&1?box.max.x:box.min.x,corner&2?box.max.y:box.min.y,corner&4?box.max.z:box.min.z)
          screenWorld.applyMatrix4(object.matrixWorld).project(camera)
          includePoint(screenWorld)
        }
      })
      if(!included){
        card.art.geometry.computeBoundingBox()
        const box=card.art.geometry.boundingBox
        for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y]){
          screenWorld.set(x,y,0).applyMatrix4(card.art.matrixWorld).project(camera)
          includePoint(screenWorld)
        }
      }
      if(!included)continue
      const opacity=directorMode?(card.art.material.opacity??1):1
      photos.push({id:card.id,rect:rect.map(value=>Number.isFinite(value)?value:null),opacity,open:card.id===opened})
    }
    const elementRect=selector=>{
      const element=document.querySelector(selector)
      if(!element)return null
      const style=window.getComputedStyle(element),bounds=element.getBoundingClientRect()
      if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)<.02||!bounds.width||!bounds.height)return null
      return [bounds.left,bounds.top,bounds.right,bounds.bottom]
    }
    return {photos,title:elementRect('.film-title'),controls:elementRect('.director-controls')}
  }
  function frame(camera,input,time,dt,orbitAngle,projectionShift={}){
    holdClock+=dt;pointer.set(input.x,input.y)
    const hit=input.active?hitTest(camera,input.x,input.y):null
    if(input.hand&&input.pinch&&!handPinching){if(opened)close();else if(hit){opened=hit;promote(cards.get(opened))}}
    handPinching=Boolean(input.hand&&input.pinch)
    hovered=hit
    if(showcase.enabled&&cards.size){if(!showcasePaused&&!directorMode)showcaseClock+=dt;if(showcaseClock>=showcase.seconds){showcaseClock=0;showcaseIndex=(showcaseIndex+1)%cards.size}}else if(!directorMode)showcaseClock=0
      const automatic=directorMode&&film.active?idAt(film.index):showcase.enabled?idAt(showcaseIndex):null
    const selected=directorMode?automatic:opened||automatic
    const side=directorMode?film.side:(Math.floor(holdClock/Math.max(1,showcase.seconds))%2===0?-1:1)
    root.getWorldQuaternion(facing).invert().multiply(camera.quaternion)
    if(selected){
      const fov=T.MathUtils.degToRad(camera.fov),viewHeight=2*5.7*Math.tan(fov/2),viewWidth=viewHeight*camera.aspect
      const card=cards.get(selected),ratio=card?.aspect||1
      const heightLimit=.44,widthLimit=directorMode?.40:.90
      const scale=Math.min(viewHeight*heightLimit/(1.12*(1+(styles[style]?.kind==='polaroid'?.18:.08))),viewWidth*widthLimit/(1.12*ratio*(1+(styles[style]?.kind==='polaroid'?.08:.06))))
      const photoRatios=[...cards.values()].map(item=>item.aspect||1)
      const pose=directorMode?filmPose(directorStyle,film.index,film.phase*7.2,camera.aspect,ratio,0,ratio,renderer.domElement.clientHeight||720,cards.size,projectionShift,photoRatios):null
      const sideOffset=directorMode?pose.x*viewWidth:0
      const verticalOffset=directorMode?pose.y*viewHeight:-.02
      preview.set(sideOffset,verticalOffset,-5.7).applyQuaternion(camera.quaternion).add(camera.position);root.updateWorldMatrix(true,false);root.worldToLocal(preview);desired.copy(preview)
      if(card){
        const poseDepth=directorMode?pose.depth:5.7
        const poseViewHeight=2*poseDepth*Math.tan(fov/2)
        card.openScale=directorMode?fitScale(camera,card,poseViewHeight*pose.size/1.12,pose.depth,pose.rotation):Math.min(scale,viewHeight*.36/1.34,viewWidth*.90/(ratio*1.34))
      }
      if(directorMode&&card)keepOnScreen(camera,card,card.openScale,0,.10)
      if(!directorMode&&opened){
        camera.updateMatrixWorld(true)
        preview.set(0,0,.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(5.7).add(camera.position)
        root.worldToLocal(preview);desired.copy(preview);keepOnScreen(camera,card,card.openScale)
      }
    }
    trail.active=false
    trail.burst=0
    filmCompanions.clear()
    if(directorMode&&film.active&&selected){
      const pose=filmPose(directorStyle,film.index,film.phase*7.2,camera.aspect,cards.get(selected)?.aspect||1,0,cards.get(selected)?.aspect||1,renderer.domElement.clientHeight||720,cards.size,projectionShift,[...cards.values()].map(item=>item.aspect||1))
      const progress=pose.pathProgress,leaving=pose.exit<1
      const card=cards.get(selected)
      for(const role of pose.photos.slice(1))if(role<cards.size)filmCompanions.set(idAt(film.index+role),role)
      if(card){
        card.filmOpacity=pose.opacity
        applyFilmPose(card,pose,camera)
        trail.active=true;trail.progress=progress;trail.returning=leaving
        root.updateWorldMatrix(true,false)
        filmWorldStart.copy(card.home);root.localToWorld(filmWorldStart)
        filmWorldEnd.copy(card.group.position);root.localToWorld(filmWorldEnd)
      }
      if(pose.entrance<.999&&card){trail.active=true;trail.progress=pose.entrance;trail.burst=1-pose.entrance}
    }
    const movement=1-Math.exp(-dt*5),alignment=1-Math.exp(-dt*8)
    for(const card of cards.values()){
      const active=card.id===selected;desired.copy(card.home)
      if(!reduce)desired.y+=Math.sin(time*.92+card.index*1.3)*(card.ornament?.045:.14)
      if(active&&!directorMode)desired.copy(preview)
      const tilt=active?0:Math.sin(orbitAngle+card.angle)*.36
      if(card.ornament)rotation.identity()
      else rotation.copy(facing).multiply(pitch.setFromAxisAngle(up,tilt))
      if(!(directorMode&&active&&film.active)){
        if(!directorMode&&(active||card.springing)){
          const values=['x','y','z']
          for(const axis of values){const next=springAxis(card.group.position[axis],card.springVelocity[axis],desired[axis],dt,11,.68);card.group.position[axis]=next.position;card.springVelocity[axis]=next.velocity}
          const targetScale=active?(card.openScale||.9):card.homeScale
          const scaleSpring=springAxis(card.group.scale.x,card.springScaleVelocity,targetScale,dt,13,.66)
          card.springScaleVelocity=scaleSpring.velocity;card.group.scale.setScalar(scaleSpring.position)
          card.springing=active||Math.abs(scaleSpring.position-targetScale)>.002||card.springVelocity.lengthSq()>.0004
          if(!card.springing){card.group.position.copy(desired);card.group.scale.setScalar(targetScale);card.springVelocity.set(0,0,0);card.springScaleVelocity=0}
        }else card.group.position.lerp(desired,movement)
        card.group.quaternion.slerp(active?facing:card.ornament?card.homeQuaternion:rotation,alignment)
      }
      const base=active?(card.openScale||.9):card.homeScale
      if(!(directorMode&&active&&film.active)&&!card.springing)card.group.scale.setScalar(T.MathUtils.damp(card.group.scale.x,base,5.6,dt))
      const highlighted=card.id===hovered&&!active
      if(!directorMode)card.pivot.scale.setScalar(T.MathUtils.damp(card.pivot.scale.x,highlighted?1.06:1,8,dt))
      card.frame.material.emissiveIntensity=highlighted?.20:.055
      if(active){
        card.shadow.renderOrder=24
        card.frame.renderOrder=25
        card.trim.renderOrder=26
        card.inlay.renderOrder=27
        card.reveal.renderOrder=28
        card.mat.renderOrder=29
        card.art.renderOrder=30
      }else for(const mesh of card.meshes)mesh.renderOrder=mesh===card.art?2:0
      if(directorMode){
        const companionRole=filmCompanions.get(card.id)
        const isCompanion=companionRole!==undefined
        const rolePose=isCompanion?filmPose(directorStyle,film.index,film.phase*7.2,camera.aspect,card.aspect||1,companionRole,cards.get(selected)?.aspect||1,renderer.domElement.clientHeight||720,cards.size,projectionShift,[...cards.values()].map(item=>item.aspect||1)):null
        const shown=film.active?(active?(card.filmOpacity??1):isCompanion?rolePose.opacity:0):0
        for(const mesh of card.meshes){
          mesh.material.opacity=shown
        }
        card.shadow.visible=false
        if(isCompanion)applyFilmPose(card,rolePose,camera)
      }else{
        card.shadow.visible=card.id!==opened
        for(const mesh of card.meshes)if(mesh.material.opacity!==1){mesh.material.opacity=T.MathUtils.damp(mesh.material.opacity,1,3,dt)}
      }
    }
    return {hovered:Boolean(hovered),open:Boolean(opened)}
  }
  return {setCapturePaused(value){showcasePaused=Boolean(value)},debugCards(camera){const v=new T.Vector3(),out=[];for(const card of cards.values()){card.group.getWorldPosition(v);const d=v.distanceTo(camera.position);v.project(camera);out.push({id:card.id,x:+v.x.toFixed(3),y:+v.y.toFixed(3),z:+v.z.toFixed(3),d:+d.toFixed(2),s:+card.group.scale.x.toFixed(2)})}return out},screenLayout,root,update,frame,tap,hitAt(camera,x,y){return visibleHit(camera,x,y)||hitTest(camera,x,y)},close,step,isOpen(){return Boolean(opened)},trailState(){return trail},setFilm,count(){return cards.size},hero(value){if(value&&cards.size){showcaseIndex=(showcaseIndex+1)%cards.size;showcaseClock=0;showcasePaused=false}},setShowcase(value){showcase={...showcase,...value}},setDirector(value){directorMode=value.enabled;directorStyle=value.style||directorStyle;for(const card of cards.values()){for(const hanger of card.hangers)hanger.visible=!directorMode;for(const mesh of card.meshes){mesh.material.transparent=directorMode||mesh===card.shadow||style==='无框悬浮';mesh.material.needsUpdate=true}}if(!directorMode){film.active=false;for(const card of cards.values()){applyStyle(card);for(const mesh of card.meshes)mesh.material.opacity=1}}},pauseShowcase(value){showcasePaused=value},setStyle(value){style=styles[value]?value:'细金线';for(const card of cards.values()){applyStyle(card);rebuild(card,card.aspect)}},dispose(){update([])}}
}
