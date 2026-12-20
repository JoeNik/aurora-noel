import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import * as T from 'three'
import { treeGrowthTransform, treeRevealTier } from '../src/tree-build.js'

registerHooks({resolve(specifier,context,next){return next(specifier.startsWith('.')&&!/\.[cm]?js$/.test(specifier)?`${specifier}.js`:specifier,context)}})
const {makeTree}=await import('../src/tree.js')
const config={particles:8,primary:'#edc286',accent:'#82b1c6',boxes:4,bells:4,box1:'#9c2841',box2:'#285841',bellColor:'#f2bb69'}
const smallConfig={...config,boxes:4,bells:4,particles:8}
const snow={material:{uniforms:{film:{value:0},rate:{value:1}}}}
const draw=(effect,options={})=>effect.frame({time:1,dt:0,spread:0,burstWidth:1,floating:.65,audio:0,pixels:1,reduce:false,floatTree:true,snow,filmTime:3,buildProgress:.5,...options})
const dispose=effect=>effect.root.traverse(object=>{if(object.isInstancedMesh)object.dispose();object.geometry?.dispose();object.material?.dispose()})

const tree=readFileSync(new URL('../src/tree.js',import.meta.url),'utf8')
const scene=readFileSync(new URL('../src/scene.js',import.meta.url),'utf8')
const growth=readFileSync(new URL('../src/tree-build.js',import.meta.url),'utf8')

test('tree growth stays anchored at the lowest branch and reaches exact full size',()=>{
  assert.deepEqual(treeGrowthTransform(0),{progress:0,scaleY:0,offsetY:-5.5})
  assert.deepEqual(treeGrowthTransform(.5),{progress:.5,scaleY:.5,offsetY:-2.75})
  assert.deepEqual(treeGrowthTransform(1),{progress:1,scaleY:1,offsetY:0})
  assert.deepEqual(treeGrowthTransform(9),treeGrowthTransform(1))
})

test('branches and decorations reveal from the base toward the star by fixed tiers',()=>{
  assert.equal(treeRevealTier(-5.5),0)
  assert.ok(treeRevealTier(1)<treeRevealTier(7))
  assert.equal(treeRevealTier(7.6),1)
  assert.equal(treeRevealTier(-7),1.05,'ground gift boxes appear with the finished tree')
})

test('live build state reaches tree growth and bloom shader uniforms on the shared director clock',()=>{
  assert.match(tree,/uniform float treeGrowth/)
  assert.match(tree,/uniform float filmBloom/)
  assert.match(growth,/if\(vBuildHeight>treeGrowth\)discard/)
  assert.match(tree,/if\(vBuildVisible<\.5\)discard/)
  assert.match(scene,/tree\.frame\(\{[\s\S]*?buildProgress:auroraState\.buildProgress[\s\S]*?filmBloom:auroraState\.bloom/)
})

test('scene disposal releases InstancedMesh buffers through its dispose event',()=>{
  assert.match(scene,/object\.isInstancedMesh[\s\S]*?object\.dispose\(\)/)
})

test('decorative points share branch transforms and keep their existing local positions',()=>{
  const effect=makeTree(true,config)
  try{
    const body=effect.root.children[0]
    const points=()=>{let result;effect.root.traverse(object=>{if(object.isPoints&&object.geometry.attributes.position.count===config.particles)result=object});return result}
    const first=points()
    draw(effect)
    assert.equal(first.parent.uuid,body.uuid,'decorative points share the floating body')
    assert.deepEqual(first.position.toArray(),[0,0,0],'particle geometry already contains its body-local height')
    const local=new T.Vector3().fromBufferAttribute(first.geometry.attributes.position,0)
    assert.ok(first.localToWorld(local.clone()).distanceTo(body.localToWorld(local.clone()))<1e-10)
    effect.update({...config,primary:'#f0d395'})
    assert.equal(first.parent,null,'replaced particles leave their old parent')
    assert.equal(points().parent.uuid,body.uuid)
  }finally{dispose(effect)}
})

test('ground gifts grow from their own bases instead of appearing as one full-size group',()=>{
  const effect=makeTree(true,config)
  try{
    effect.film({enabled:true,style:'极光造树'})
    const boxes=effect.root.children[0].children[5]
    const wrap=boxes.children[0],matrix=new T.Matrix4(),position=new T.Vector3(),quaternion=new T.Quaternion(),scale=new T.Vector3()
    assert.match(tree,/target\.y,spread\).*rise\*lift/)
    const sample=(progress,index=0)=>{
      draw(effect,{buildProgress:progress,floating:0})
      wrap.getMatrixAt(index,matrix);matrix.decompose(position,quaternion,scale)
      return {y:position.y,height:scale.y,base:position.y-scale.y/2}
    }
    const full=Array.from({length:config.boxes},(_,index)=>sample(1,index))
    const early=sample(.06),first=sample(.16,0),later=sample(.16,3)
    assert.ok(early.height<full[0].height*.01,'gift starts below the growth front')
    assert.ok(first.height>full[0].height*.05&&first.height<full[0].height*.95,'gift is visibly forming at a middle timestamp')
    assert.ok(first.height/full[0].height>later.height/full[3].height,'nearby gift boxes assemble in staggered beats')
    assert.ok(Math.abs(first.base-full[0].base)<1e-6,'wrapping grows upward from the same ground point')
    assert.deepEqual(Array.from({length:config.boxes},(_,index)=>sample(1,index)),full,'seeking restores exact gift matrices')
  }finally{dispose(effect)}
})

test('directed tree transforms sample absolute motion in both tree and floating layouts and reset on exit',()=>{
  const effect=makeTree(true,config)
  try{
    effect.film({enabled:true,style:'星河梦境'})
    effect.root.rotation.y=1.5
    draw(effect,{filmFloat:.08,filmTurn:.12,filmPulse:.2,floating:.8})
    assert.equal(effect.root.rotation.y,.12,'floating mode cannot retain a previous yaw')
    assert.equal(effect.root.position.y,.08)
    draw(effect,{filmFloat:.08,filmTurn:.12,filmPulse:.2,floating:.8})
    assert.equal(effect.root.rotation.y,.12,'repeating one logical sample must not integrate rotation')
    draw(effect,{filmFloat:.08,filmTurn:.12,reduce:true})
    assert.equal(effect.root.position.y,0,'reduced motion removes directed sway')
    effect.film({enabled:false})
    draw(effect)
    assert.equal(effect.root.position.y,0,'ordinary play cannot inherit a film vertical offset')
  }finally{dispose(effect)}
})

test('reduced-motion opening reveals the tree and orbit weave on the same frame',()=>{
  assert.match(scene,/starlace\.root\.visible=auroraFilm&&\(reduce\|\|auroraState\.buildProgress>=\.999\)/)
})
