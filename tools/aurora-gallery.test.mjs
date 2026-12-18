import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmPose, filmStyles } from '../src/film-choreography.js'
import { setupFilmGallery, drawFilmGallery, visibleTransforms } from './debug-film.mjs'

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

test('aurora spring overshoots before holding then returns to exact path origin',()=>{
  const poses=Array.from({length:241},(_,frame)=>filmPose(style,0,frame/240*7.2,16/9,1))
  assert.equal(poses[0].pathProgress,0)
  assert.equal(poses.at(-1).pathProgress,0)
  assert.equal(poses[120].pathProgress,1)
  assert.ok(Math.max(...poses.map(pose=>pose.pathProgress))>1.025,'a real overshoot, not clipped easing')
  assert.ok(Math.max(...poses.map(pose=>pose.pathProgress))<1.12)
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
