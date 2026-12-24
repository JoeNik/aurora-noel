import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { setupFilmGallery } from './debug-film.mjs'

const input={active:false,x:0,y:0}
const settle=state=>{for(let frame=0;frame<180;frame++)state.gallery.frame(state.camera,input,frame/60,1/60,state.tree.rotation.y)}

test('an opened photo stays at its original crop with no texture zoom inside the fixed frame',()=>{
  for(const [width,height] of [[1280,720],[390,844]]){
    const state=setupFilmGallery('温柔慢镜',width,height,{ratios:[1,.65],shifted:true})
    const {gallery}=state
    try{
      assert.equal(typeof gallery.setPhotoZoom,'undefined','pinch no longer exposes texture zoom')
      gallery.setDirector({enabled:false});gallery.tapById('0');settle(state)
      assert.equal(gallery.openedId(),'0')
      const group=gallery.root.children[0],art=group.children[0].children[6]
      const map=new T.Texture();art.material.map=map
      const uvs=Array.from(art.geometry.getAttribute('uv').array)
      assert.deepEqual(map.repeat.toArray(),[1,1],'opened photo keeps its original texture scale')
      assert.deepEqual(map.offset.toArray(),[0,0],'opened photo keeps its original crop offset')
      gallery.frame(state.camera,input,4,1/60,state.tree.rotation.y)
      const photo=gallery.screenLayout(state.camera).photos.find(photo=>photo.open)
      assert.ok(photo.rect[0]>=0&&photo.rect[1]>=0&&photo.rect[2]<=width&&photo.rect[3]<=height,`fixed frame remains on screen: ${photo.rect}`)
      assert.deepEqual(Array.from(art.geometry.getAttribute('uv').array),uvs,'saved photo geometry and crop data stay unchanged')
      gallery.step(1);settle(state)
      assert.equal(gallery.openedId(),'1')
      assert.deepEqual(map.repeat.toArray(),[1,1],'switching photos keeps the original scale')
      gallery.close();assert.equal(gallery.openedId(),null)
      gallery.tapById('0');settle(state)
      assert.deepEqual(map.repeat.toArray(),[1,1],'reopening still shows the original crop')
    }finally{gallery.dispose()}
  }
})
