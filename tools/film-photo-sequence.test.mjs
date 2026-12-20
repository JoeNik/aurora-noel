import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { filmTimeline } from '../src/film-timeline.js'
import { filmPose, filmStyles } from '../src/film-choreography.js'
import { setupFilmGallery, visibleTransforms } from './debug-film.mjs'

const art=group=>group.children[0].children[6]
const draw=(state,index,phase,sequence={})=>{
  const {entranceVariant=null,entranceSeed=null,entranceRoll=null,photoCycle=0}=sequence
  state.gallery.setFilm({active:true,index,phase,entranceVariant,entranceSeed,entranceRoll,photoCycle})
  state.gallery.frame(state.camera,{active:false,x:0,y:0},20+phase,0,state.tree.rotation.y)
  state.gallery.root.updateWorldMatrix(true,true)
}
const pose=(style,phase,sequence={})=>filmPose(style,1,phase*7.2,16/9,1,0,1,720,6,{},[],sequence)

test('all six film styles reserve exactly one foreground photograph, regardless of viewport or album size',()=>{
  for(const style of filmStyles)for(const aspect of [390/844,4/3,16/9])for(const count of [1,2,20]){
    const value=filmPose(style,1,3.6,aspect,1,0,1,844,count)
    assert.deepEqual(value.photos,[0],`${style}: no companion roles`)
    assert.equal(value.count,1)
  }
})

test('single photographs use a centered foreground stage instead of the first cell of a retired multi-photo layout',()=>{
  for(const style of filmStyles)for(const aspect of [390/844,4/3,16/9]){
    const single=filmPose(style,0,3.6,aspect,1,0,1,844,1)
    const album=filmPose(style,0,3.6,aspect,1,0,1,844,20)
    assert.ok(Math.abs(album.targetX)<.01,`${style}: current photograph is centered`)
    assert.equal(album.size,single.size,`${style}: album size cannot shrink the only foreground photo`)
    assert.equal(album.targetY,single.targetY)
  }
})

test('the five seeded entrance variants are distinct, reversible and independent of playback history',()=>{
  const kinds=new Set(),transforms=new Set()
  for(let entranceVariant=0;entranceVariant<5;entranceVariant++){
    const sequence={entranceVariant,entranceRoll:.37,photoCycle:2}
    const start=pose('温柔慢镜',0,sequence),mid=pose('温柔慢镜',.045,sequence),end=pose('温柔慢镜',1,sequence)
    assert.equal(mid.entranceVariant,entranceVariant)
    kinds.add(mid.entranceKind)
    transforms.add(JSON.stringify([mid.x,mid.y,mid.rotation,mid.pathProgress]))
    assert.equal(start.pathProgress,0)
    assert.equal(end.pathProgress,0)
    assert.deepEqual(mid,pose('温柔慢镜',.045,sequence),'seek and paused sampling use absolute phase')
  }
  assert.equal(kinds.size,5)
  assert.equal(transforms.size,5)
})

test('one card actually leaves its own tree home and returns before the next card is shown',()=>{
  for(const style of filmStyles){
    const state=setupFilmGallery(style,1280,720,{ratios:[1,1.5,.65]})
    try{
      state.gallery.setFilm({active:false})
      state.gallery.frame(state.camera,{active:false,x:0,y:0},0,0,state.tree.rotation.y)
      const homes=state.gallery.root.children.map(group=>({position:group.position.clone(),scale:group.scale.x}))
      for(const index of [0,1,2,0]){
        draw(state,index,0)
        const group=state.gallery.root.children[index]
        assert.ok(group.position.distanceTo(homes[index].position)<1e-10)
        draw(state,index,.5)
        assert.deepEqual(state.gallery.root.children.filter(item=>art(item).material.opacity>.02).map(item=>art(item).userData.id),[String(index)])
        assert.ok(group.position.distanceTo(homes[index].position)>5,`${style}: selected photo really moves out of the tree`)
        for(const [other,item] of state.gallery.root.children.entries())if(other!==index){
          assert.ok(item.position.distanceTo(homes[other].position)<1e-10,'other cards stay home')
          assert.equal(item.scale.x,homes[other].scale,`${style} selected ${index} leaves ${other} scale at home`)
        }
        draw(state,index,1)
        assert.ok(group.position.distanceTo(homes[index].position)<1e-10,`${style}: exact return position`)
        assert.equal(group.scale.x,homes[index].scale)
      }
    }finally{state.gallery.dispose()}
  }
})

test('timeline cycle seed reaches actual card transforms and replaying the same seed is exact',()=>{
  const first=setupFilmGallery('经典环绕'),second=setupFilmGallery('经典环绕')
  try{
    const options={style:'经典环绕',photoCount:6,photoSeconds:4}
    const a=filmTimeline(4.2+.15,options),b=filmTimeline(4.2+24+.15,options)
    const sample=(state,timeline)=>draw(state,timeline.photoIndex,timeline.photoPhase,timeline)
    sample(first,a)
    const original=visibleTransforms(first)
    sample(first,b)
    assert.notDeepEqual(visibleTransforms(first),original,'a new album cycle changes the entrance')
    sample(first,a);sample(second,a)
    assert.deepEqual(visibleTransforms(first),original)
    assert.deepEqual(visibleTransforms(first),visibleTransforms(second))
  }finally{first.gallery.dispose();second.gallery.dispose()}
})
