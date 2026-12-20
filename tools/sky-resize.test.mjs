import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({resolve(specifier,context,next){return next(specifier.startsWith('.')&&!/\.[cm]?js$/.test(specifier)?`${specifier}.js`:specifier,context)}})
const { makeSky } = await import('../src/sky.js')

// Real Three.js texture lifecycle; only the Canvas2D drawing surface is replaced.
const context=new Proxy({createLinearGradient:()=>({addColorStop(){}})}, {get(target,key){return key in target?target[key]:()=>{}}})
test('terrain reallocates immutable GPU texture storage only when its pixel dimensions change',()=>{
  const previousDocument=globalThis.document,previousRatio=globalThis.devicePixelRatio
  globalThis.document={createElement:()=>({width:300,height:150,getContext:()=>context})}
  globalThis.devicePixelRatio=1
  const sky=makeSky(true),texture=sky.scene.children[1].material.uniforms.image.value
  let releases=0
  texture.addEventListener('dispose',()=>releases++)
  try{
    sky.resize(1280,720)
    const initial=releases
    sky.resize(1280,720)
    assert.equal(releases,initial,'unchanged dimensions keep the current GPU allocation')
    for(const [width,height] of [[390,844],[1920,1080],[1440,900]]){
      const before=releases
      sky.resize(width,height)
      assert.equal(releases,before+1,`${width}x${height} must discard the old immutable allocation`)
      assert.equal(texture.image.width,width)
      assert.equal(texture.image.height,height)
      assert.equal(sky.scene.children[1].material.uniforms.image.value,texture,'material retains the owned texture')
    }
  }finally{sky.dispose();globalThis.document=previousDocument;globalThis.devicePixelRatio=previousRatio}
})
