import { useEffect, useRef, useState } from 'react'
import { isSilentMode } from './sound-mode'
import { christmasDemo, christmasTrack } from './christmas-demo'

const fallbackTrack=import.meta.env.BASE_URL+'audio/silent-night-music-box.mp3'
export const defaultTrack=christmasDemo&&christmasTrack?christmasTrack.src:import.meta.env.VITE_STATIC==='1'?fallbackTrack:'https://nobody-r.github.io/christmas-tree/audio/christmas-by-ikson.mp3'
export const silentMode=isSilentMode({silent:import.meta.env.VITE_SILENT,search:globalThis.location?.search||''})

export function useSound(level) {
  const element=useRef(null), graph=useRef(null), requested=useRef(false), revision=useRef(0), localUrl=useRef(null), playbackRequested=useRef(false)
  const bundledTrack=defaultTrack===fallbackTrack
  const demoTitle=defaultTrack.includes('/audio/christmas-')?(
    defaultTrack.includes('we-wish-you')?'We Wish You a Merry Christmas · Kevin MacLeod':
    defaultTrack.includes('christmas-silent-night')?'Silent Night · Kevin MacLeod':
    'Jingle Bells · Kevin MacLeod'
  ):null
  const [playing,setPlaying]=useState(false)
  const [blocked,setBlocked]=useState(false)
  const [title,setTitle]=useState(demoTitle||(bundledTrack?'Silent Night · Music Box':'Christmas by Ikson'))
  const [failed,setFailed]=useState(false)
  const [file,setFile]=useState(null)

  function connect() {
    const AudioContext=window.AudioContext||window.webkitAudioContext
    if(!AudioContext)return
    if(!graph.current) {
      const context=new AudioContext()
      const source=context.createMediaElementSource(element.current)
      const analyser=context.createAnalyser()
      analyser.fftSize=256
      analyser.smoothingTimeConstant=.79
      source.connect(analyser)
      analyser.connect(context.destination)
      graph.current={context,analyser,values:new Uint8Array(analyser.frequencyBinCount)}
    }
    const context=graph.current.context
    if(context.state==='suspended')context.resume().catch(()=>{})
  }
  async function play(interaction=false) {
    if(silentMode){pause();return}
    const audio=element.current
    if(!audio)return
    const id=++revision.current
    requested.current=true
    playbackRequested.current=true
    if(interaction){try{connect()}catch{}}
    try {
      await audio.play()
      if(id!==revision.current)return
      setBlocked(false)
      setFailed(false)
    } catch(error) {
      if(id!==revision.current)return
      playbackRequested.current=false
      setBlocked(error.name==='NotAllowedError')
      setFailed(error.name==='NotSupportedError')
    }
  }
  function pause() {
    revision.current++
    requested.current=false
    playbackRequested.current=false
    element.current?.pause()
    setBlocked(false)
  }
  function unlock() {
    if(!requested.current || !element.current)return
    if(element.current.paused)play(true)
    else {try{connect()}catch{}}
  }
  function upload(file) {
    if(!file)return
    if(localUrl.current)URL.revokeObjectURL(localUrl.current)
    localUrl.current=URL.createObjectURL(file)
    element.current.src=localUrl.current
    setTitle(file.name)
    setFile(file)
    setFailed(false)
    play(true)
  }
  function setSource(url,name='好友分享的音乐') {
    if(localUrl.current)URL.revokeObjectURL(localUrl.current)
    localUrl.current=url
    if(element.current)element.current.src=url
    setTitle(name)
    setFailed(false)
    play(true)
  }
  async function startForCapture(){
    if(silentMode)return false
    await play(true)
    return Boolean(element.current&&!element.current.paused)
  }
  function captureTrack() {
    if(silentMode)return null
    try {
      connect()
      const destination=graph.current.context.createMediaStreamDestination()
      graph.current.analyser.connect(destination)
      return {stream:destination.stream,disconnect:()=>{graph.current?.analyser.disconnect(destination);destination.stream.getTracks().forEach(track=>track.stop())}}
    } catch { return null }
  }

  useEffect(()=>{
    const audio=element.current
    const start=()=>{playbackRequested.current=true;setPlaying(true)}
    const stop=()=>{playbackRequested.current=false;setPlaying(false)}
    const error=()=>{
      setPlaying(false)
      if(audio.src===defaultTrack && !bundledTrack) {
        audio.src=fallbackTrack
        setTitle('Silent Night · Music Box')
        if(requested.current)play()
      }else setFailed(true)
    }
    audio.addEventListener('playing',start)
    audio.addEventListener('pause',stop)
    audio.addEventListener('error',error)
    audio.muted=Boolean(silentMode)
    audio.volume=.58
    play()
    let frame
    function analyse(){
      const chain=graph.current
      if(chain && !audio.paused){
        chain.analyser.getByteFrequencyData(chain.values)
        let sum=0
        for(let i=1;i<chain.values.length;i++)sum+=chain.values[i]
        level.current=Math.min(1,sum/((chain.values.length-1)*72))
      }else level.current=0
      frame=requestAnimationFrame(analyse)
    }
    frame=requestAnimationFrame(analyse)
    return ()=>{
      revision.current++
      audio.pause()
      audio.removeEventListener('playing',start)
      audio.removeEventListener('pause',stop)
      audio.removeEventListener('error',error)
      cancelAnimationFrame(frame)
      graph.current?.context.close().catch(()=>{})
      if(localUrl.current)URL.revokeObjectURL(localUrl.current)
    }
  },[level])

  return {element,playing,blocked,title,failed,file,upload,unlock,pause,setSource,startForCapture,captureTrack,toggle:()=>playbackRequested.current?pause():play(true)}
}
