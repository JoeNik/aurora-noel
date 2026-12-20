import * as T from 'three'
import { coverCrop, normalizeAdjustment, photoRatio } from './photo-adjustment'
import { filmPose, springAxis } from './film-choreography'
import { filmPhotoPhase } from './film-direction'
import { resolveGalleryInteraction, resolveGalleryStep } from './gallery-interaction'

const TAU=Math.PI*2

const styles={
  '细金线':{frame:'#d8e9e8',highlight:'#f4fcff',mat:'#f6efdf',reveal:'#8a673a',kind:'ice',metalness:.03,roughness:.72,profile:.008,matBorder:0},
  '无框悬浮':{frame:'#eee8dc',highlight:'#ffffff',mat:'#f4eedf',reveal:'#d5cdbf',kind:'ink',metalness:0,roughness:.8,profile:.008,matBorder:0},
  '曜石黑':{frame:'#173e33',highlight:'#e5bf71',mat:'#fffdf7',reveal:'#9b7658',kind:'pine',metalness:.02,roughness:.84,profile:.022,matBorder:0,grain:'#2a6949'},
  '拍立得':{frame:'#f5f0e4',highlight:'#fffdf7',mat:'#fffdf8',reveal:'#cfc0a9',kind:'polaroid',metalness:0,roughness:.93,profile:.024,matBorder:0},
  '雾面银':{frame:'#641f32',highlight:'#e9c578',mat:'#f8eee6',reveal:'#687681',kind:'snow',metalness:.02,roughness:.78,profile:.024,matBorder:0,hardware:'#e9c578'},
}

function shadowTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128
  const context=canvas.getContext('2d'),gradient=context.createRadialGradient(64,64,17,64,64,63)
  gradient.addColorStop(0,'rgba(0,0,0,.28)');gradient.addColorStop(.58,'rgba(0,0,0,.16)');gradient.addColorStop(1,'rgba(0,0,0,0)')
  context.fillStyle=gradient;context.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}
function ring(width,height,innerWidth,innerHeight,z,depth,photoY=0,clip=0){
  const shape=new T.Shape(),x=width/2,y=height/2,ix=innerWidth/2,iy=innerHeight/2
  const outer=clip>0?[[-x+clip,-y],[x-clip,-y],[x,-y+clip],[x,y-clip],[x-clip,y],[-x+clip,y],[-x,y-clip],[-x,-y+clip]]:[[-x,-y],[x,-y],[x,y],[-x,y]]
  shape.moveTo(...outer[0]);for(const point of outer.slice(1))shape.lineTo(...point);shape.closePath()
  // The hole is always rectangular and shares the cropped print's exact bounds.
  const hole=new T.Path();hole.moveTo(-ix,-iy+photoY);hole.lineTo(-ix,iy+photoY);hole.lineTo(ix,iy+photoY);hole.lineTo(ix,-iy+photoY);hole.closePath();shape.holes.push(hole)
  const geometry=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1})
  geometry.translate(0,0,z);return geometry
}
// Motifs use an edge's (tangent, outward) coordinates. Keeping the outward
// coordinate positive prevents even a wide stroke's triangles bridging the crop.
function frameOrnaments(width,height,kind,needlesOnly=false){
  const positions=[],colors=[],short=Math.min(width,height),unit=short*.09
  const pigment=new T.Color()
  const edge=(side,u,v)=>side===0?[u,height/2+v]:side===1?[width/2+v,u]:side===2?[u,-height/2-v]:[-width/2-v,u]
  const polygon=(side,points,color,z=.018)=>{
    const contour=points.map(point=>new T.Vector2(...point))
    pigment.set(color)
    for(const triangle of T.ShapeUtils.triangulateShape(contour,[]))for(const index of triangle){
      positions.push(...edge(side,...points[index]),z)
      colors.push(pigment.r,pigment.g,pigment.b)
    }
  }
  const disc=(side,u,v,r,color,z=.02,segments=10)=>polygon(side,Array.from({length:segments},(_,index)=>{const a=index/segments*TAU;return [u+Math.cos(a)*r,v+Math.sin(a)*r]}),color,z)
  const stroke=(side,a,b,thickness,color,z=.018)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),x=-dy/length*thickness/2,y=dx/length*thickness/2
    polygon(side,[[a[0]+x,a[1]+y],[b[0]+x,b[1]+y],[b[0]-x,b[1]-y],[a[0]-x,a[1]-y]],color,z)
  }
  const star=(side,u,v,r,color,points=5)=>polygon(side,Array.from({length:points*2},(_,index)=>{const a=Math.PI/2+index*Math.PI/points,radius=r*(index%2?.44:1);return [u+Math.cos(a)*radius,v+Math.sin(a)*radius]}),color,.021)
  if(kind==='ice'&&!needlesOnly){
    for(const side of [0,2])for(const sign of [-1,1]){
      const end=sign*(width/2-unit*.08)
      stroke(side,[end-sign*unit*.95,unit*.12],[end,unit*.12],unit*.045,'#b7e5eb')
      stroke(side,[end,unit*.12],[end,unit*.62],unit*.045,'#f4fcff')
      polygon(side,[[end-sign*unit*.18,unit*.19],[end-sign*unit*.35,unit*.19],[end-sign*unit*.18,unit*.42]],'#b7e5eb')
    }
  }else if(kind==='ink'&&!needlesOnly){
    const paints=['#e75156','#e4b85e','#287259','#f5a640']
    for(let side=0;side<4;side++){
      const length=side%2?height:width
      for(let patch=0;patch<2;patch++){
        const direction=patch===0?-1:1,center=direction*(length*.31),span=Math.min(length*.41,unit*3.1)
        const u=(t)=>center+(t-.5)*span
        // The staggered end and split tips read as a loaded, outward brushstroke.
        polygon(side,[[u(0),unit*.16],[u(.23),unit*.04],[u(.75),unit*.10],[u(1),unit*.58],[u(.81),unit*.50],[u(.94),unit*.85],[u(.63),unit*.63],[u(.38),unit*.73],[u(.06),unit*.40]],paints[(side+patch)%4])
        polygon(side,[[u(.16),unit*.24],[u(.66),unit*.18],[u(.82),unit*.37],[u(.35),unit*.43]],paints[(side+patch+1)%4],.019)
        for(let drop=0;drop<3;drop++)disc(side,center+direction*(span*.42+drop*unit*.13),unit*(.53+drop*.15),unit*(.072-drop*.014),paints[(side+patch+drop)%4])
        stroke(side,[center-span*.33,unit*.79],[center+span*.12,unit*.91],unit*.024,paints[(side+patch+2)%4])
      }
    }
  }else if(kind==='pine'){
    const greens=['#23553d','#38764e','#5b925e']
    for(const side of [0,2])for(const sign of [-1,1]){
      const center=sign*(width/2-unit*1.16),span=Math.min(width*.38,unit*2.35)
      if(needlesOnly){
        stroke(side,[center-span/2,unit*.20],[center+span/2,unit*.39],unit*.025,'#b5a16b')
        for(let needle=0;needle<10;needle++){
          const t=needle/9,u=center+(t-.5)*span,v=unit*(.20+t*.19),reach=unit*(.44+Math.sin(t*Math.PI)*.17)
          polygon(side,[[u-unit*.025,v],[u+span*.13,v+reach],[u+unit*.035,v+unit*.026]],greens[needle%3],.019)
          polygon(side,[[u-unit*.023,v],[u-span*.13,v+unit*.095],[u-unit*.035,Math.max(unit*.045,v-unit*.12)]],greens[(needle+1)%3],.019)
        }
      }else{
        const berryU=center-sign*span*.26
        disc(side,berryU,unit*.39,unit*.094,'#b8334a')
        disc(side,berryU+unit*.13,unit*.48,unit*.078,'#b8334a')
        disc(side,berryU+unit*.15,unit*.28,unit*.084,'#b8334a')
        disc(side,berryU-unit*.026,unit*.42,unit*.023,'#f9f2da',.022,7)
        star(side,center+sign*span*.34,unit*.62,unit*.13,'#e5bf71')
        disc(side,center-sign*span*.5,unit*.67,unit*.025,'#f9f2da')
      }
    }
    if(!needlesOnly){
      // A paired gold bell is deliberately larger than the berries: its skirt,
      // clapper and suspension survive the small tree-card presentation.
      const side=2,u=Math.min(width*.31,width/2-unit*.8),v=unit*.50
      stroke(side,[u,unit*.10],[u,unit*.30],unit*.018,'#e5bf71')
      polygon(side,[[u-unit*.14,v-unit*.21],[u-unit*.20,v+unit*.07],[u-unit*.29,v+unit*.21],[u+unit*.27,v+unit*.21],[u+unit*.18,v+unit*.07],[u+unit*.13,v-unit*.21]],'#e5bf71',.023)
      stroke(side,[u-unit*.24,v+unit*.14],[u+unit*.22,v+unit*.14],unit*.035,'#b78338',.024)
      disc(side,u,v+unit*.25,unit*.052,'#e5bf71',.024)
      polygon(side,[[u-unit*.05,v-unit*.14],[u-unit*.11,v+unit*.08],[u-unit*.02,v+unit*.08],[u+unit*.015,v-unit*.14]],'#f9f2da',.024)
    }
  }else if(kind==='snow'&&!needlesOnly){
    for(const [side,sign] of [[0,-1],[2,1]]){
      const u=sign*(width/2-unit*1.12)
      // Notched ribbon, hanging star and a six-armed cut-paper snowflake.
      polygon(side,[[u-unit*.78,unit*.035],[u+unit*.62,unit*.035],[u+unit*.87,unit*.29],[u+unit*.58,unit*.24],[u+unit*.66,unit*.43],[u-unit*.72,unit*.24]],'#b9444d')
      stroke(side,[u-unit*.45,unit*.09],[u-unit*.43,unit*.45],unit*.014,'#e9c578')
      star(side,u-unit*.43,unit*.65,unit*.22,'#e9c578')
      const cx=u+unit*.40,cy=unit*.55,r=unit*.24
      for(let arm=0;arm<6;arm++){
        const a=arm*TAU/6,dx=Math.cos(a),dy=Math.sin(a)
        stroke(side,[cx,cy],[cx+dx*r,cy+dy*r],unit*.018,'#fff4df')
        for(const direction of [-1,1]){
          const branch=a+direction*.75
          stroke(side,[cx+dx*r*.58,cy+dy*r*.58],[cx+dx*r*.58+Math.cos(branch)*r*.35,cy+dy*r*.58+Math.sin(branch)*r*.35],unit*.014,'#fff4df')
        }
      }
      star(side,u+unit*.88,unit*.31,unit*.065,'#e9c578',4)
      disc(side,u-unit*.12,unit*.38,unit*.022,'#fff4df')
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals();geometry.computeBoundingBox()
  return geometry
}

export function makeGallery(reduce,renderer){
  const root=new T.Group(),cards=new Map(),ray=new T.Raycaster(),pointer=new T.Vector2()
  const desired=new T.Vector3(),preview=new T.Vector3(),facing=new T.Quaternion(),rotation=new T.Quaternion(),pitch=new T.Quaternion(),filmFacing=new T.Quaternion(),screenWorld=new T.Vector3(),screenLocal=new T.Vector3(),up=new T.Vector3(0,1,0),depthAxis=new T.Vector3(0,0,1)
  const filmWorldStart=new T.Vector3(),filmWorldEnd=new T.Vector3(),openWorldPosition=new T.Vector3(),openWorldVelocity=new T.Vector3(),openWorldTarget=new T.Vector3()
  let openSpringId=null,openZoomId=null,openZoom=1
  const filmAnchor=new T.Vector3(),filmBoundsMatrix=new T.Matrix4()
  const opacityMeshes=[]
  const loader=new T.TextureLoader(),maxAnisotropy=renderer.capabilities.getMaxAnisotropy()
  ray.layers.set(1)
  let hitTargets=[],hovered=null,opened=null,holdClock=0,nextPosition=0,handPinching=false
  let aspectWarningIssued=false
  let showcase={enabled:false,seconds:4},showcasePaused=false,showcaseIndex=0,showcaseClock=0,style='细金线',directorMode=false,directorStyle='温柔慢镜',film={active:false,index:0,phase:0,side:-1,entranceVariant:0,entranceSeed:0,entranceRoll:.5,photoCycle:0}
  const trail={active:false,progress:0,returning:false,burst:0,start:filmWorldStart,end:filmWorldEnd}
  function rebuild(card,ratio){
    const height=1.12,width=height*ratio,short=Math.min(width,height),palette=styles[style]||styles['细金线']
    const kind=palette.kind,profile=palette,moulding=short*profile.profile
    const photoY=kind==='polaroid'?height*.055:0
    const innerX=width,innerY=height
    const outerX=innerX+moulding*2,outerY=innerY+moulding*2+(kind==='polaroid'?height*.11:0)
    const old=[card.frame.geometry,card.trim.geometry,card.inlay.geometry,card.reveal.geometry,card.mat.geometry,card.art.geometry,card.grain.geometry,card.hardware.geometry]
    card.frame.visible=kind!=='ink'
    card.frame.geometry=ring(outerX,outerY,innerX,innerY,.0035,.012,photoY,kind==='snow'?moulding*.55:0)
    card.trim.geometry=new T.BufferGeometry();card.inlay.geometry=new T.BufferGeometry()
    card.trim.visible=false;card.inlay.visible=false
    card.reveal.geometry=new T.BufferGeometry();card.reveal.visible=false
    card.mat.geometry=new T.PlaneGeometry(width,height)
    card.mat.visible=kind==='ink';card.mat.position.z=-.001
    card.grain.geometry=frameOrnaments(width,height,kind,true)
    card.grain.visible=kind==='pine'
    card.hardware.geometry=frameOrnaments(width,height,kind)
    card.hardware.visible=kind!=='polaroid'
    card.art.geometry=new T.PlaneGeometry(width,height)
    card.frame.scale.setScalar(1);card.art.position.z=.016;card.art.position.y=photoY
    card.reveal.position.y=card.art.position.y
    if(card.hangers.length){
      const top=outerY/2
      card.hangers[0].position.y=top+.09
      card.hangers[1].position.y=top+.025
      card.hangers[1].scale.y=.34
    }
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
    if(card.id===openZoomId)applyPhotoZoom(card)
    if(previous)previous.dispose()
  }
  function setAdjustment(card,item){card.adjustment=normalizeAdjustment(item.adjustment);card.aspect=photoRatio(card.adjustment,card.sourceAspect);rebuild(card,card.aspect)}
  function applyStyle(card){
    const palette=styles[style]||styles['细金线']
    card.frame.material.color.set(palette.frame);card.frame.material.metalness=palette.metalness;card.frame.material.roughness=palette.roughness
    card.trim.material.color.set(palette.highlight);card.reveal.material.color.set(palette.reveal);card.mat.material.color.set(palette.mat);card.art.material.alphaMap=palette.kind==='ink'?card.roundMask:null
    for(const mesh of card.meshes){
      const baseOpacity=mesh===card.shadow?.32:mesh===card.frame&&palette.kind==='ice'?.56:1
      mesh.userData.frameOpacity=baseOpacity
      const transparent=directorMode||baseOpacity<1||mesh===card.art&&palette.kind==='ink'
      if(mesh.material.transparent!==transparent){mesh.material.transparent=transparent;mesh.material.needsUpdate=true}
      if(!directorMode)mesh.material.opacity=baseOpacity
    }
    card.art.material.alphaTest=palette.kind==='ink'?.5:0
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
    const grain=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}))
    const hardware=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}))
    grain.name='frame-grain';hardware.name='frame-corner-hardware'
    shadow.position.z=-.055;shadow.renderOrder=-1;art.position.z=.012;art.renderOrder=2;art.userData.id=item.id
    const roundCanvas=document.createElement('canvas');roundCanvas.width=roundCanvas.height=64
    const ctx=roundCanvas.getContext('2d');ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(0,0,64,64,2);ctx.fill()
    const roundMask=new T.CanvasTexture(roundCanvas)
    frame.userData.id=item.id;pivot.add(shadow,frame,trim,inlay,reveal,mat,art,grain,hardware);group.add(pivot);root.add(group)
    const meshes=[frame,trim,inlay,reveal,mat,art,shadow,grain,hardware]
    let hangers=[]
    if(ornament){
      const hangerMetal=new T.MeshStandardMaterial({color:'#e5bf7f',metalness:.76,roughness:.3,emissive:'#6b421d',emissiveIntensity:.18})
      const loop=new T.Mesh(new T.TorusGeometry(.075,.012,5,14),hangerMetal);loop.position.set(0,.64,-.004)
      const stem=new T.Mesh(new T.CylinderGeometry(.008,.008,.13,5),hangerMetal);stem.position.set(0,.55,-.004)
      pivot.add(loop,stem);meshes.push(loop,stem);hangers=[loop,stem]
    }
    group.traverse(object=>object.layers.set(1))
    const card={id:item.id,group,pivot,frame,trim,inlay,reveal,mat,art,shadow,grain,hardware,meshes,hangers,home,index,angle,ornament,homeQuaternion,homeScale:ornament?.82:scale,aspect:1,sourceAspect:1,adjustment:normalizeAdjustment(item.adjustment),texture:null,roundMask,springVelocity:new T.Vector3(),springScaleVelocity:0,springing:false,filmPositionVelocity:{x:0,y:0,z:0},filmScaleVelocity:0,savedPosition:new T.Vector3(),savedQuaternion:new T.Quaternion(),savedScale:new T.Vector3()}
    rebuild(card,1);applyStyle(card);cards.set(item.id,card)
    card.sourceAspect=item.ratio||1
    loader.load(item.url,texture=>{if(cards.get(item.id)!==card){texture.dispose();return}texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=maxAnisotropy;card.sourceAspect=texture.image.naturalWidth/texture.image.naturalHeight||item.ratio||1;card.texture=texture;card.aspect=photoRatio(card.adjustment,card.sourceAspect);rebuild(card,card.aspect);card.art.material.needsUpdate=true;applyCrop(card)},undefined,()=>{})
  }
  function update(items){
    const current=new Set(items.map(item=>item.id))
    for(const [id,card] of cards){
      if(current.has(id))continue
      root.remove(card.group)
      if(card.id===openZoomId)resetPhotoZoom()
      if(card.id===openSpringId)openSpringId=null
      const geometries=new Set(),materials=new Set(),textures=new Set([card.texture,card.croppedTexture,card.roundMask])
      for(const mesh of card.meshes){
        geometries.add(mesh.geometry);materials.add(mesh.material)
        for(const value of Object.values(mesh.material))if(value?.isTexture)textures.add(value)
      }
      for(const geometry of geometries)geometry.dispose()
      for(const material of materials)material.dispose()
      for(const texture of textures)texture?.dispose()
      cards.delete(id)
    }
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
  function resetPhotoZoom(){
    const card=cards.get(openZoomId),texture=card?.art.material.map
    if(texture){texture.offset.set(0,0);texture.repeat.set(1,1);texture.updateMatrix()}
    openZoomId=null;openZoom=1
  }
  function applyPhotoZoom(card){
    const texture=card?.art.material.map
    if(!texture)return
    const inverse=1/openZoom
    texture.repeat.set(inverse,inverse);texture.offset.set((1-inverse)/2,(1-inverse)/2);texture.updateMatrix()
  }
  function promote(card){
    resetPhotoZoom()
    openSpringId=null
    if(card)card.springing=true
    setCardLayer(card,2)
    if(card)card.shadow.visible=false // Muse: transparent shadow is drawn after opaque art once depthTest is off, greying the photo centre
    for(const mesh of card?.meshes||[])if(mesh.material.depthTest){mesh.material.depthTest=false;mesh.material.needsUpdate=true}
  }
  function demote(card){
    if(card?.id===openZoomId)resetPhotoZoom()
    if(card?.id===openSpringId){openSpringId=null;card.springVelocity.set(0,0,0)}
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
  function tapById(id){
    if(!cards.has(id))return false
    if(id===opened){close();return true}
    demote(cards.get(opened))
    opened=id
    promote(cards.get(opened))
    return true
  }
  function close(){
    resetPhotoZoom()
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
  function setPhotoZoom(id,factor){
    if(directorMode||id!==opened||!Number.isFinite(factor))return
    openZoomId=id;openZoom=T.MathUtils.clamp(factor,1,3.5);applyPhotoZoom(cards.get(id))
  }
  function keepOnScreen(camera,card,scale,angle=0,marginY=.035){
    // Tree rotation and the mobile view offset can change between layout and tap;
    // refresh the parent transform before converting a screen-space target to local.
    root.updateWorldMatrix(true,true)
    screenWorld.copy(desired);root.localToWorld(screenWorld)
    camera.updateMatrixWorld(true)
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
  function constrainFilmFrame(card,camera){
    // The branch home can sit near a screen edge. Fit the actual interpolated
    // frame, not only its eventual camera-facing destination.
    for(let pass=0;pass<4;pass++){
      root.updateWorldMatrix(true,true)
      let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
      for(const mesh of card.meshes){
        if(mesh===card.shadow||!mesh.visible)continue
        const geometry=mesh.geometry
        if(!geometry.boundingBox)geometry.computeBoundingBox()
        const box=geometry.boundingBox
        if(!box||box.isEmpty())continue
        filmBoundsMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
        for(let corner=0;corner<8;corner++){
          screenWorld.set(corner&1?box.max.x:box.min.x,corner&2?box.max.y:box.min.y,corner&4?box.max.z:box.min.z).applyMatrix4(filmBoundsMatrix)
          left=Math.min(left,screenWorld.x);right=Math.max(right,screenWorld.x)
          bottom=Math.min(bottom,screenWorld.y);top=Math.max(top,screenWorld.y)
        }
      }
      if(!Number.isFinite(left+right+bottom+top))return
      const fit=Math.min(1,1.94/(right-left),1.74/(top-bottom))
      if(fit<1){card.group.scale.multiplyScalar(fit*.995);continue}
      const x=left<-.975?-.975-left:right>.975?.975-right:0
      const y=bottom<-.80?-.80-bottom:top>.95?.95-top:0
      if(Math.abs(x)+Math.abs(y)<1e-8)return
      card.group.getWorldPosition(screenWorld);screenWorld.project(camera)
      screenWorld.x+=x;screenWorld.y+=y;screenWorld.unproject(camera)
      root.worldToLocal(screenWorld);card.group.position.copy(screenWorld)
    }
  }
  function applyFilmPose(card,pose,camera){
    const viewHeight=2*pose.depth*Math.tan(T.MathUtils.degToRad(camera.fov/2))
    preview.set(pose.x*viewHeight*camera.aspect,pose.y*viewHeight,-pose.depth).applyQuaternion(camera.quaternion).add(camera.position)
    root.updateWorldMatrix(true,false);root.worldToLocal(preview);desired.copy(preview)
    const scale=fitScale(camera,card,viewHeight*pose.size/1.12,pose.depth,pose.rotation)
    keepOnScreen(camera,card,scale,pose.rotation,.10)
    filmFacing.copy(facing).multiply(pitch.setFromAxisAngle(up,pose.rotation))
    {
      const rawProgress=pose.pathProgress,progress=T.MathUtils.clamp(rawProgress,0,1)
      card.group.position.copy(card.home).lerp(desired,progress)
      card.group.scale.setScalar(T.MathUtils.lerp(card.homeScale,scale,progress))
      card.group.quaternion.copy(card.ornament?card.homeQuaternion:facing).slerp(filmFacing,progress)
      const arc=Math.sin(progress*Math.PI),overshoot=Math.max(0,rawProgress-1)
      const lift=pose.kind==='aurora'?.38:pose.entranceVariant===3?-.20:pose.entranceVariant===0?.34:.12
      card.group.position.y+=arc*lift
      card.group.quaternion.multiply(pitch.setFromAxisAngle(depthAxis,Math.sin((pose.phase||0)*Math.PI*4)*arc*.035+overshoot*1.4))
    }
    card.pivot.scale.setScalar(1)
    if(pose.phase>0&&pose.phase<1)constrainFilmFrame(card,camera)
    return scale
  }
  function fitScale(camera,card,scale,depth,angle=0){
    const ratio=card?.aspect||1,projectionX=camera.projectionMatrix.elements[0],projectionY=camera.projectionMatrix.elements[5]
    const width=1.12*ratio*1.18+.20,height=1.12*1.30+.20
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
    const posePhase=film.rhythm?filmPhotoPhase(film.phase,film.rhythm):film.phase
    const side=directorMode?film.side:(Math.floor(holdClock/Math.max(1,showcase.seconds))%2===0?-1:1)
    // scene.tick advances the tree parent before calling Gallery.frame; refresh that
    // world transform before deriving facing and converting camera-space targets.
    root.updateWorldMatrix(true,true)
    root.getWorldQuaternion(facing).invert().multiply(camera.quaternion)
    if(selected){
      const fov=T.MathUtils.degToRad(camera.fov),viewHeight=2*5.7*Math.tan(fov/2),viewWidth=viewHeight*camera.aspect
      const card=cards.get(selected),ratio=card?.aspect||1
      const heightLimit=.44,widthLimit=directorMode?.40:.90
      const scale=Math.min(viewHeight*heightLimit/(1.12*(1+(styles[style]?.kind==='polaroid'?.18:.08))),viewWidth*widthLimit/(1.12*ratio*(1+(styles[style]?.kind==='polaroid'?.08:.06))))
      const photoRatios=[...cards.values()].map(item=>item.aspect||1)
      if(!directorMode&&opened&&card)setPhotoZoom(opened,openZoom)
      const pose=directorMode?filmPose(directorStyle,film.index,posePhase*7.2,camera.aspect,ratio,0,ratio,renderer.domElement.clientHeight||720,cards.size,projectionShift,photoRatios,film):null
      const sideOffset=directorMode?pose.x*viewWidth:0
      const verticalOffset=directorMode?pose.y*viewHeight:-.02
      preview.set(sideOffset,verticalOffset,-5.7).applyQuaternion(camera.quaternion).add(camera.position);root.updateWorldMatrix(true,false);root.worldToLocal(preview);desired.copy(preview)
      if(card){
        const poseDepth=directorMode?pose.depth:5.7
        const poseViewHeight=2*poseDepth*Math.tan(fov/2)
        card.openScale=directorMode?fitScale(camera,card,poseViewHeight*pose.size/1.12,pose.depth,pose.rotation):fitScale(camera,card,Math.min(scale,viewHeight*.36/1.34,viewWidth*.62/(ratio*1.34)),5.7)
      }
      if(!directorMode&&opened){
        camera.updateMatrixWorld(true)
        preview.set(0,0,.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(5.7).add(camera.position)
        root.updateWorldMatrix(true,true);root.worldToLocal(preview);desired.copy(preview);keepOnScreen(camera,card,card.openScale)
      }
    }
    trail.active=false
    trail.burst=0
    if(directorMode&&film.active&&selected){
      const pose=filmPose(directorStyle,film.index,posePhase*7.2,camera.aspect,cards.get(selected)?.aspect||1,0,cards.get(selected)?.aspect||1,renderer.domElement.clientHeight||720,cards.size,projectionShift,[...cards.values()].map(item=>item.aspect||1),film)
      const progress=pose.pathProgress,leaving=pose.exit<1
      const card=cards.get(selected)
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
      if(!reduce&&!directorMode)desired.y+=Math.sin(time*.92+card.index*1.3)*(card.ornament?.045:.14)
      if(active&&!directorMode)desired.copy(preview)
      const tilt=active?0:Math.sin(orbitAngle+card.angle)*.36
      if(card.ornament)rotation.identity()
      else rotation.copy(facing).multiply(pitch.setFromAxisAngle(up,tilt))
      if(!(directorMode&&active&&film.active)){
        if(!directorMode&&(active||card.springing)){
          if(active&&opened===card.id){
            // The camera target is world-space while tree yaw changes Gallery's parent each
            // tick. Integrate this spring in world coordinates so it cannot orbit behind.
            if(openSpringId!==card.id){openSpringId=card.id;openWorldPosition.copy(card.group.position).applyMatrix4(root.matrixWorld);openWorldVelocity.set(0,0,0)}
            openWorldTarget.copy(desired).applyMatrix4(root.matrixWorld)
            for(const axis of ['x','y','z']){const next=springAxis(openWorldPosition[axis],openWorldVelocity[axis],openWorldTarget[axis],dt,11,.68);openWorldPosition[axis]=next.position;openWorldVelocity[axis]=next.velocity}
            card.group.position.copy(openWorldPosition).applyMatrix4(root.matrixWorld.clone().invert())
          }else{
            for(const axis of ['x','y','z']){const next=springAxis(card.group.position[axis],card.springVelocity[axis],desired[axis],dt,11,.68);card.group.position[axis]=next.position;card.springVelocity[axis]=next.velocity}
          }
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
        const shown=film.active&&active?(card.filmOpacity??1):0
        if(!active||!film.active){card.group.position.copy(card.home);card.group.scale.setScalar(card.homeScale);card.group.quaternion.copy(card.homeQuaternion);card.pivot.scale.setScalar(1)}
        for(const mesh of card.meshes){
          mesh.material.opacity=shown*(mesh.userData.frameOpacity??1)
        }
        card.shadow.visible=false
      }else{
        card.shadow.visible=card.id!==opened
        for(const mesh of card.meshes){const opacity=mesh.userData.frameOpacity??1;if(mesh.material.opacity!==opacity)mesh.material.opacity=T.MathUtils.damp(mesh.material.opacity,opacity,3,dt)}
      }
    }
    return {hovered:Boolean(hovered),open:Boolean(opened)}
  }
  return {setCapturePaused(value){showcasePaused=Boolean(value)},debugCards(camera){const v=new T.Vector3(),out=[];for(const card of cards.values()){card.group.getWorldPosition(v);const d=v.distanceTo(camera.position);v.project(camera);out.push({id:card.id,x:+v.x.toFixed(3),y:+v.y.toFixed(3),z:+v.z.toFixed(3),d:+d.toFixed(2),s:+card.group.scale.x.toFixed(2)})}return out},screenLayout,root,update,frame,tap,tapById,hitAt(camera,x,y){return visibleHit(camera,x,y)||hitTest(camera,x,y)},close,step,setPhotoZoom,openedId(){return directorMode?null:opened},isOpen(){return Boolean(opened)},trailState(){return trail},setFilm,count(){return cards.size},hero(value){if(value&&cards.size){showcaseIndex=(showcaseIndex+1)%cards.size;showcaseClock=0;showcasePaused=false}},setShowcase(value){showcase={...showcase,...value}},setDirector(value){if(Boolean(value.enabled)!==Boolean(directorMode))openSpringId=null;directorMode=value.enabled;directorStyle=value.style||directorStyle;for(const card of cards.values()){for(const hanger of card.hangers)hanger.visible=!directorMode;applyStyle(card)}if(!directorMode)film.active=false},pauseShowcase(value){showcasePaused=value},setStyle(value){style=styles[value]?value:'细金线';for(const card of cards.values()){applyStyle(card);rebuild(card,card.aspect)}},dispose(){update([])}}
}
