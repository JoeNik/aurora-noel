import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import * as T from 'three'

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
const scene=readFileSync(new URL('../src/scene.js',import.meta.url),'utf8')
const updateStart=main.indexOf('  function updateDirectorOptions(next)')
const updateEnd=main.indexOf('  function startDirector()',updateStart)
assert.ok(updateStart>=0&&updateEnd>updateStart)

function optionsHarness(enabled){
  const calls=[]
  const options={style:'温柔慢镜',sceneSeconds:12,photoSeconds:4.5,codePanel:true,pace:'normal',music:false,presets:['retro']}
  const state={options}
  const bindings={
    directorOptionsRef:{current:options},
    liveDirector:{current:{enabled,options}},
    presets:[{id:'retro',settings:{sky:'#23332c',accent:'#ef5360',primary:'#f6c56e'}},{id:'ice',settings:{sky:'#102b50',accent:'#c9b8ff',primary:'#a8e8ff'}},{id:'night',settings:{sky:'#101d49',accent:'#bd8bff',primary:'#8bfff0'}}],
    directorPaused:true,
    setDirectorOptions(value){state.options=typeof value==='function'?value(state.options):value},
    world:{current:{setDirector(value){calls.push(value)}}},
  }
  const update=vm.runInNewContext(`(()=>{${main.slice(updateStart,updateEnd)};return updateDirectorOptions})()`,bindings)
  return {update,bindings,calls,state}
}

test('director checkbox updater sends a concrete live visibility value and keeps the remaining options',()=>{
  const app=optionsHarness(true)
  app.update(previous=>({...previous,codePanel:false}))
  assert.equal(app.calls.length,1)
  assert.equal(app.calls[0].codePanel,false,'the scene receives false, not the updater function or undefined')
  assert.equal(app.bindings.liveDirector.current.options,app.state.options)
  assert.equal(app.bindings.directorOptionsRef.current,app.state.options)
  assert.equal(app.state.options.pace,'normal')
  assert.equal(app.state.options.music,false)
  app.update(previous=>({...previous,codePanel:true}))
  assert.equal(app.calls.length,2)
  assert.equal(app.calls[1].codePanel,true,'a second update uses the latest options even before a rerender')
  app.update(previous=>({...previous,pace:'slow'}))
  assert.equal(app.calls.length,3,'pace changes are forwarded while playback is active')
  assert.equal(app.calls[2].pace,'slow')
  app.update(previous=>({...previous,style:'经典环绕'}))
  assert.equal(app.calls.length,4,'style changes are forwarded while playback is active')
  assert.equal(app.calls[3].style,'经典环绕')
  assert.equal(app.calls[3].sceneSeconds,12,'partial changes preserve untouched timeline options')
  app.update(previous=>({...previous,presets:['ice','night']}))
  assert.deepEqual(Array.from(app.calls[4].presets,item=>item.id),['ice','night'])
  assert.equal(app.calls[4].photoSeconds,4.5,'partial changes preserve untouched photo cadence')
})

test('director checkbox saves its value before playback without starting the scene',()=>{
  const app=optionsHarness(false)
  app.update(previous=>({...previous,codePanel:false}))
  assert.equal(app.state.options.codePanel,false)
  assert.equal(app.bindings.liveDirector.current.options.codePanel,false)
  assert.equal(app.calls.length,0)
})

test('partial director visibility updates preserve the playing camera, clock, restore state and preset order',()=>{
  const start=scene.indexOf('    setDirector(value){')
  const end=scene.indexOf('    pauseDirector(value)',start)
  assert.ok(start>=0&&end>start)
  const calls=[]
  const light=()=>({color:new T.Color(),intensity:2})
  const camera=new T.PerspectiveCamera(40,16/9,.3,150)
  camera.position.set(8,4,29)
  const bindings={
    T,director:{enabled:true,paused:true,style:'极光造树',codePanel:true,presets:[{id:'one'},{id:'two'}]},
    directorClock:26.5,directorOrder:[1,0],lastHeroSlot:4,lastDirectorPreset:2,
    directorRestore:{position:new T.Vector3(1,2,35),target:new T.Vector3(0,.74,0),valid:true},
    pauseBeforeDirector:true,modeBeforeDirector:'float',mode:'tree',
    camera,controls:{target:new T.Vector3(.2,1.25,0),enabled:false,update(){calls.push('controls')}},
    showcase:{enabled:false},gallery:{setShowcase(){calls.push('showcase')},setDirector(value){calls.push(['director',value.enabled,value.codePanel])}},
    tree:{update(){calls.push('tree')}},activeConfig:{accent:'#aabbcc',primary:'#ddbb88'},
    cool:light(),warm:light(),rim:light(),baseWarm:2,baseRim:1,
    sky:{setTint(){calls.push('sky')}},bloom:null,scene:{fog:{color:new T.Color()}},
    resize(){calls.push('resize')},
  }
  const api=vm.runInNewContext(`({${scene.slice(start,end)}})`,bindings)
  for(const codePanel of [false,true]){
    calls.length=0
    api.setDirector({codePanel})
    assert.equal(bindings.director.enabled,true)
    assert.equal(bindings.director.paused,true)
    assert.equal(bindings.director.codePanel,codePanel)
    assert.equal(bindings.directorClock,26.5)
    assert.deepEqual(bindings.camera.position.toArray(),[8,4,29],'only the next film frame should adjust framing')
    assert.deepEqual(bindings.controls.target.toArray(),[.2,1.25,0])
    assert.equal(bindings.directorRestore.valid,true,'the eventual exit must retain the original camera')
    assert.equal(bindings.mode,'tree')
    assert.deepEqual(bindings.directorOrder,[1,0],'a visibility toggle cannot reorder the film')
    assert.ok(!calls.includes('tree')&&!calls.includes('showcase')&&!calls.includes('controls'),'partial settings do not execute exit cleanup')
    assert.ok(calls.some(value=>Array.isArray(value)&&value[0]==='director'&&value[1]===true&&value[2]===codePanel))
  }
  api.setDirector({enabled:false})
  assert.equal(bindings.director.enabled,false)
  assert.equal(bindings.directorRestore.valid,false)
  assert.deepEqual(bindings.camera.position.toArray(),[1,2,35],'explicit exit still restores the original camera')
})
