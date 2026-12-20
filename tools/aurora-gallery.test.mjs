import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmPose, filmStyles } from '../src/film-choreography.js'
import { setupFilmGallery, drawFilmGallery, visibleTransforms, projectGalleryGeometry, frameStyles } from './debug-film.mjs'

const style='极光造树'
const art=group=>group.children[0].children[6]
function projectedHeight(state,group){
  state.camera.updateMatrixWorld(true);state.gallery.root.updateWorldMatrix(true,true)
  const mesh=art(group)
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
  const box=mesh.geometry.boundingBox,values=[]
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])values.push(new T.Vector3(x,y,0).applyMatrix4(mesh.matrixWorld).project(state.camera).y)
  return (Math.max(...values)-Math.min(...values))*state.height/2
}

test('aurora has one hero role at every viewport and album size',()=>{
  assert.ok(filmStyles.includes(style))
  for(const [width,height] of [[390,844],[640,560],[1280,720],[800,450]])for(const count of [1,2,20])for(const phase of [0,.1,.5,.9,1]){
    const pose=filmPose(style,3,phase*7.2,width/height,1,0,1,height,count)
    assert.equal(pose.kind,'aurora')
    assert.deepEqual(pose.photos,[0])
    assert.equal(pose.count,1)
  }
})

test('aurora keeps the spring overshoot on a shallow depth axis and returns to its exact home',()=>{
  const state=setupFilmGallery(style,390,844,{ratios:Array(6).fill(1.5)})
  try{
    const group=state.gallery.root.children[0],home=group.position.clone(),scale=group.scale.x
    const sample=phase=>{
      const pose=filmPose(style,0,phase*7.2,state.camera.aspect,1.5,0,1.5,844,6)
      drawFilmGallery(state,phase,0,0)
      const view=group.getWorldPosition(new T.Vector3()).applyMatrix4(state.camera.matrixWorldInverse)
      return {pose,depth:-view.z,scale:group.scale.x}
    }
    const start=sample(0),overshoot=sample(.095),settled=sample(.5),end=sample(1)
    assert.equal(start.pose.pathProgress,0);assert.equal(end.pose.pathProgress,0)
    assert.ok(overshoot.pose.pathProgress>1.025,'the spring still overshoots')
    assert.ok(overshoot.depth>=settled.depth*.92,'overshoot must not push the photo toward the camera far beyond its foreground pose')
    assert.ok(overshoot.scale<=settled.scale*1.03,'depth spring stays bounded after perspective projection')
    assert.ok(group.position.distanceTo(home)<1e-10);assert.equal(group.scale.x,scale)
  }finally{state.gallery.dispose()}
})

test('the actual card travels from and back to its own tree home instead of fading at the display point',()=>{
  const state=setupFilmGallery(style,1280,720,{ratios:[1,1,1]})
  try{
    const group=state.gallery.root.children[0], home=group.position.clone(), scale=group.scale.x
    const second=state.gallery.root.children[1],secondHome=second.position.clone()
    drawFilmGallery(state,0)
    assert.ok(group.position.distanceTo(home)<1e-10)
    assert.equal(group.scale.x,scale)
    drawFilmGallery(state,.5)
    assert.ok(group.position.distanceTo(home)>5,'photo must actually leave its tree position')
    assert.ok(projectedHeight(state,group)>120,'one foreground hero is enlarged enough to read')
    assert.ok(second.position.distanceTo(secondHome)<1e-10,'other photos stay at home rather than becoming companions')
    drawFilmGallery(state,1)
    assert.ok(group.position.distanceTo(home)<1e-10)
    assert.ok(Math.abs(group.scale.x-scale)<1e-10)
    assert.ok(art(group).material.opacity>.4,'returned photo remains visible at its original position')
  }finally{state.gallery.dispose()}
})

function drawOrbitFrame(state,index,phase){
  const clock=10.8+(index+phase)*4.5,angle=(clock-7.2)*.34*.36
  const radius=Math.max(state.camera.aspect<.8?42:29,17.6/Math.max(.18,state.camera.aspect))
  state.tree.rotation.y=clock*.11
  state.camera.position.set(Math.sin(angle)*radius,3.6+Math.sin(clock*.25)*1.1,Math.cos(angle)*radius)
  state.camera.lookAt(Math.cos(angle)*.24,1.25,-Math.sin(angle)*.24)
  drawFilmGallery(state,phase,0,index)
}

test('aurora final spring frame stays inside the viewport with the real orbit and tree parent transform',()=>{
  const phases=[.095,0,.03,.08,.14,.28,.5,.75,.9,1]
  for(const [width,height] of [[390,844],[640,560],[1280,720]])for(const ratios of [Array(6).fill(1.5),[.65,1,1.5,2.2,4,1]]){
    const state=setupFilmGallery(style,width,height,{ratios})
    try{
      for(const frameStyle of frameStyles){
        state.gallery.setStyle(frameStyle)
        for(const index of [4,0,1,2,3,5]){
          let cycleStart=null
          for(const phase of phases){
          drawOrbitFrame(state,index,phase)
          const photo=projectGalleryGeometry(state).find(photo=>photo.id===String(index))
          assert.ok(photo,`${frameStyle} ${width}x${height} hero ${index} must be visible`)
          const group=state.gallery.root.children[index]
          if(phase===0){cycleStart={position:group.position.clone(),scale:group.scale.x}}
          if(phase===1){
            // A tree home may be outside the orbit camera's viewport. Returning
            // to it must stay exact rather than clamping the tree arrangement.
            assert.ok(group.position.distanceTo(cycleStart.position)<1e-10)
            assert.equal(group.scale.x,cycleStart.scale)
          }
          if(phase>=.08&&phase<=.75){
            const [left,top,right,bottom]=photo.rect
            assert.ok(left>=0&&top>=0&&right<=width&&bottom<=height,`${frameStyle} ${width}x${height} hero ${index} phase ${phase}: final foreground frame outside viewport: ${photo.rect}`)
          }
          }
        }
      }
    }finally{state.gallery.dispose()}
  }
})

test('changing hero ID leaves all other cards at their own home, even when seeking mid-flight',()=>{
  const first=setupFilmGallery(style),second=setupFilmGallery(style)
  try{
    for(let frame=0;frame<80;frame++)drawFilmGallery(first,frame/100,1/60,0)
    drawFilmGallery(first,.14,0,2);drawFilmGallery(second,.14,0,2)
    assert.deepEqual(visibleTransforms(first),visibleTransforms(second))
    const before=visibleTransforms(first)
    for(let frame=0;frame<30;frame++)drawFilmGallery(first,.14,0,2)
    assert.deepEqual(visibleTransforms(first),before,'pause must freeze the spring without integration')
    const enlarged=first.gallery.root.children.filter(group=>group.scale.x>1.2)
    assert.equal(enlarged.length,1)
  }finally{first.gallery.dispose();second.gallery.dispose()}
})
