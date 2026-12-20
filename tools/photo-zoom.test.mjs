import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { setupFilmGallery } from './debug-film.mjs'

const input={active:false,x:0,y:0}
const settle=state=>{for(let frame=0;frame<180;frame++)state.gallery.frame(state.camera,input,frame/60,1/60,state.tree.rotation.y)}

test('opened-photo zoom magnifies image pixels inside the fixed frame and resets on switch or close',()=>{
  for(const [width,height] of [[1280,720],[390,844]]){
    const state=setupFilmGallery('温柔慢镜',width,height,{ratios:[1,.65],shifted:true})
    const {gallery}=state
    try{
      gallery.setDirector({enabled:false});gallery.tapById('0');settle(state)
      assert.equal(gallery.openedId(),'0')
      const group=gallery.root.children[0],base=group.scale.x,art=group.children[0].children[6]
      const map=new T.Texture();art.material.map=map
      const uvs=Array.from(art.geometry.getAttribute('uv').array)
      gallery.setPhotoZoom('wrong',3)
      assert.deepEqual(map.repeat.toArray(),[1,1],'another card cannot be zoomed')
      gallery.setPhotoZoom('0',2)
      assert.ok(Math.abs(map.repeat.x-.5)<1e-12&&Math.abs(map.repeat.y-.5)<1e-12)
      assert.ok(Math.abs(map.offset.x-.25)<1e-12&&Math.abs(map.offset.y-.25)<1e-12,'zoom stays centred in the crop')
      gallery.frame(state.camera,input,4,1/60,state.tree.rotation.y)
      const photo=gallery.screenLayout(state.camera).photos.find(photo=>photo.open)
      assert.ok(photo.rect[0]>=0&&photo.rect[1]>=0&&photo.rect[2]<=width&&photo.rect[3]<=height,`fixed frame remains on screen: ${photo.rect}`)
      gallery.setPhotoZoom('0',3.5)
      assert.ok(Math.abs(map.repeat.x-1/3.5)<1e-12)
      assert.ok(Math.abs(group.scale.x-base)<1e-6,'the photo frame stays fixed while its image zooms inside')
      assert.deepEqual(Array.from(art.geometry.getAttribute('uv').array),uvs,'saved photo geometry and crop data stay unchanged')
      gallery.step(1);settle(state)
      assert.equal(gallery.openedId(),'1')
      assert.deepEqual(map.repeat.toArray(),[1,1],'switching photos clears prior temporary zoom')
      gallery.close();assert.equal(gallery.openedId(),null)
      gallery.tapById('0');settle(state)
      assert.deepEqual(map.repeat.toArray(),[1,1],'reopening starts at saved crop scale')
    }finally{gallery.dispose()}
  }
})
