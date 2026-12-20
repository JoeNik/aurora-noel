import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { isSilentMode } from '../src/sound-mode.js'

const source=readFileSync(new URL('../src/sound.js',import.meta.url),'utf8')
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
test('ordinary Vite development is audible unless silence is explicitly requested',()=>{
  assert.equal(isSilentMode({silent:'',search:''}),false,'localhost Vite does not silently disable the user button')
  assert.equal(isSilentMode({silent:'false',search:''}),false)
  assert.equal(isSilentMode({silent:'true',search:''}),true,'the explicit build flag stays silent')
  assert.equal(isSilentMode({silent:'',search:'?silent'}),true,'the explicit browser flag stays silent')
  assert.equal(isSilentMode({silent:'',search:''}),false,'ordinary production playback remains available')
  assert.match(source,/silentMode=isSilentMode\(/,'the tested policy is the production policy')
})

test('application and intro no longer unlock music on unrelated clicks',()=>{
  assert.doesNotMatch(main,/onPointerDownCapture=/)
  assert.doesNotMatch(main,/onUnlock=\{sound\.unlock\}/)
  assert.match(main,/music:true/,'export recording defaults to including music without autoplaying on page load')
  assert.match(main,/checked=\{options\.music\} onChange=\{event=>set\('music',event\.target\.checked\)\}/,'only the explicit export checkbox controls the recording preference')
  assert.match(main,/<audio[^>]*preload="none"[^>]*muted/)
  const directorStart=main.slice(main.indexOf('  function startDirector(){'),main.indexOf('  function exitDirector(){'))
  assert.doesNotMatch(directorStart,/sound\.(toggle|unlock)\(/,'saved music preferences must not auto-play on film start')
})
function mountSound(silentMode=false){
  const effects=[],listeners=new Map()
  const audio={paused:true,src:'',playCount:0,pauseCount:0,volume:1,play(){this.playCount++;this.paused=false;return Promise.resolve()},pause(){this.pauseCount++;this.paused=true},addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name){listeners.delete(name)}}
  let first=true
  const hooks={useRef(value){if(first){first=false;return {current:audio}}return {current:value}},useState:value=>[value,()=>{}],useEffect:fn=>effects.push(fn)}
  const body=source.slice(source.indexOf('export function useSound')).replace('export function useSound','function useSound')
  const create=new Function(...Object.keys(hooks),'window','defaultTrack','fallbackTrack','silentMode','requestAnimationFrame','cancelAnimationFrame','URL',`${body};return useSound`)
  const useSound=create(...Object.values(hooks),{},'default.mp3','fallback.mp3',silentMode,()=>1,()=>{},{createObjectURL:()=> 'blob:local',revokeObjectURL(){}})
  const sound=useSound({current:0}),cleanup=effects.map(effect=>effect())
  return {audio,sound,unmount:()=>cleanup.forEach(fn=>fn?.())}
}

test('silent debugging mode blocks explicit playback and audio capture',()=>{
  const state=mountSound(true)
  try{
    state.sound.toggle()
    state.sound.unlock()
    assert.equal(state.audio.playCount,0)
    assert.equal(state.sound.captureTrack(),null)
    assert.equal(state.audio.muted,true)
  }finally{state.unmount()}
})

test('a second click while playback is pending cancels instead of requesting play again',()=>{
  const state=mountSound()
  try{
    const mountedPauseCount=state.audio.pauseCount
    state.sound.toggle()
    state.sound.toggle()
    assert.equal(state.audio.playCount,1,'the second click cannot use stale React playing state')
    assert.equal(state.audio.pauseCount,mountedPauseCount+1,'the pending play request is cancelled')
    state.sound.toggle()
    assert.equal(state.audio.playCount,2,'a later explicit click may retry')
  }finally{state.unmount()}
})

test('mount and incidental pointer unlock never start music',()=>{
  const state=mountSound()
  try{
    assert.equal(state.audio.playCount,0,'page load stays silent')
    assert.equal(state.audio.muted,false,'ordinary development does not force the element muted')
    state.sound.unlock()
    assert.equal(state.audio.playCount,0,'ordinary clicks stay silent')
  }finally{state.unmount()}
})

test('loading a shared or local track does not start it without an explicit play action',()=>{
  const state=mountSound()
  try{
    state.sound.setSource('blob:shared','Shared')
    state.sound.upload({name:'Local'})
    assert.equal(state.audio.playCount,0)
    state.sound.toggle()
    assert.equal(state.audio.playCount,1,'the music button remains an explicit opt-in')
    state.sound.pause()
    state.sound.unlock()
    assert.equal(state.audio.playCount,1,'pause survives subsequent clicks')
  }finally{state.unmount()}
})
