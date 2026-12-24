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

test('entering the page unlocks the default track while explicit silence stays silent',()=>{
  assert.match(main,/onPointerDownCapture=/)
  assert.match(main,/onUnlock=\{sound\.unlock\}/,'clicking through the intro resumes a blocked default track')
  assert.match(main,/music:true/,'export recording defaults to including music')
  assert.match(main,/checked=\{options\.music\} onChange=\{event=>set\('music',event\.target\.checked\)\}/,'only the explicit export checkbox controls the recording preference')
  assert.match(main,/<audio[^>]*preload="auto"[^>]*muted/,'the default track preloads for the first gesture')
  const directorStart=main.slice(main.indexOf('  function startDirector(){'),main.indexOf('  function exitDirector(){'))
  assert.doesNotMatch(directorStart,/sound\.(toggle|unlock)\(/,'saved music preferences must not auto-play on film start')
})
function mountSound(silentMode=false,defaultTrack='default.mp3',fallbackTrack='fallback.mp3',rejectFirstPlay=false){
  const effects=[],listeners=new Map()
  let plays=0
  const audio={paused:true,src:'',playCount:0,pauseCount:0,volume:1,play(){plays++;this.playCount++;if(rejectFirstPlay&&plays===1){const error=new Error('blocked');error.name='NotAllowedError';return Promise.reject(error)}this.paused=false;return Promise.resolve()},pause(){this.pauseCount++;this.paused=true},addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name){listeners.delete(name)}}
  let first=true
  const hooks={useRef(value){if(first){first=false;return {current:audio}}return {current:value}},useState:value=>[value,()=>{}],useEffect:fn=>effects.push(fn)}
  const body=source.slice(source.indexOf('export function useSound')).replace('export function useSound','function useSound')
  const create=new Function(...Object.keys(hooks),'window','defaultTrack','fallbackTrack','silentMode','requestAnimationFrame','cancelAnimationFrame','URL',`${body};return useSound`)
  const useSound=create(...Object.values(hooks),{},defaultTrack,fallbackTrack,silentMode,()=>1,()=>{},{createObjectURL:()=> 'blob:local',revokeObjectURL(){}})
  const sound=useSound({current:0}),cleanup=effects.map(effect=>effect())
  return {audio,sound,unmount:()=>cleanup.forEach(fn=>fn?.())}
}

test('a bundled-only static track is labelled with its real title',()=>{
  const state=mountSound(false,'local.mp3','local.mp3')
  try{
    assert.equal(state.sound.title,'Silent Night · Music Box','static mode must not label the bundled track as the remote Ikson song')
  }finally{state.unmount()}
})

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
    state.sound.pause()
    const mountedPauseCount=state.audio.pauseCount,mountedPlayCount=state.audio.playCount
    state.sound.toggle()
    state.sound.toggle()
    assert.equal(state.audio.playCount,mountedPlayCount+1,'the second click cannot use stale React playing state')
    assert.equal(state.audio.pauseCount,mountedPauseCount+1,'the pending play request is cancelled')
    state.sound.toggle()
    assert.equal(state.audio.playCount,mountedPlayCount+2,'a later explicit click may retry')
  }finally{state.unmount()}
})

test('page mount starts the default track and pause survives incidental clicks',()=>{
  const state=mountSound()
  try{
    assert.equal(state.audio.playCount,1,'page load requests the default track')
    assert.equal(state.audio.muted,false,'ordinary development does not force the element muted')
    state.sound.unlock()
    assert.equal(state.audio.playCount,1,'unlock does not restart a track already requested')
    state.sound.pause()
    state.sound.unlock()
    assert.equal(state.audio.playCount,1,'a paused track stays paused for incidental clicks')
  }finally{state.unmount()}
})

test('a blocked initial play waits for the first gesture to unlock it',async()=>{
  const state=mountSound(false,'default.mp3','fallback.mp3',true)
  try{
    await Promise.resolve();await Promise.resolve()
    assert.equal(state.audio.playCount,1,'mount attempts playback once')
    assert.equal(state.audio.paused,true,'browser autoplay blocks the first attempt')
    state.sound.unlock()
    await Promise.resolve();await Promise.resolve()
    assert.equal(state.audio.playCount,2,'the first gesture retries the requested track')
    assert.equal(state.audio.paused,false,'music starts once the gesture unlocks it')
  }finally{state.unmount()}
})

test('loading a shared or local track starts the requested music and stays paused after a click',()=>{
  const state=mountSound()
  try{
    state.sound.setSource('blob:shared','Shared')
    state.sound.upload({name:'Local'})
    assert.equal(state.audio.playCount,3,'replacing the track resumes the requested music')
    state.sound.toggle()
    assert.equal(state.audio.playCount,3)
    state.sound.unlock()
    assert.equal(state.audio.playCount,3,'pause survives subsequent clicks')
  }finally{state.unmount()}
})
