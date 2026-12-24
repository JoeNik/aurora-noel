/*! Aurora Noël / 极光圣诞树 | Original project: https://github.com/wdaaaa/aurora-noel | MIT License | Modified distribution: https://github.com/JoeNik/aurora-noel */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Aperture, ArrowUpRight, Check, CircleHelp, Copy, Gift, Hand, ImagePlus, Images,
  Loader2, Mouse, Music2, Pause, PenLine, Play, Settings2, Share2, Snowflake, Sparkles, Trash2,
  TreePine, Upload, X, Clapperboard, Film, SkipForward, Square, ChevronLeft, ChevronRight,
} from 'lucide-react'
import { dateCountdown, localRead, localWrite, photoStorage } from './data'
import { christmasPhotos } from './christmas-demo'
import { defaultTrack, silentMode, useSound } from './sound'
import { HandController } from './hand'
import { Intro } from './intro'
import { createShareLink, loadGift, loadGiftAudio } from './share'
import { coverCrop, normalizeAdjustment, photoRatio, photoShapes } from './photo-adjustment'
import { filmPaces, filmTimeline } from './film-timeline'
import { planFilmExport } from './film-export'
import { createExportSession, waitForFrames } from './export-session'
import { createBurstHold } from './burst-control'
import { chooseRecordingMime, extensionForMime, transcodeToMp4 } from './mp4-transcode'
import './styles.css'

const staticOnly=import.meta.env.VITE_STATIC==='1'
const lite=new URLSearchParams(location.search).has('lite')
const initialSettings={
  particles:lite?1500:6000,boxes:lite?80:220,bells:lite?80:220,
  primary:'#ffd98a',accent:'#ff5964',box1:'#a02a41',box2:'#2d7561',bellColor:'#f2c14e',glow:.42,sky:'#ffffff',
}
const presets=[
  {id:'original',name:'原始布置',settings:initialSettings},
  {id:'warm',name:'暖金烛光',settings:{primary:'#ffd98a',accent:'#ff9a68',particles:6200,boxes:260,bells:280,box1:'#8f2639',box2:'#3e7059',bellColor:'#f7c86f',glow:.46,sky:'#173344'}},
  {id:'ice',name:'冰雪水晶',settings:{primary:'#a8e8ff',accent:'#c9b8ff',particles:8500,boxes:130,bells:360,box1:'#8ebbc9',box2:'#d4e4e5',bellColor:'#d9f5ff',glow:.62,sky:'#102b50'}},
  {id:'retro',name:'复古红绿',settings:{primary:'#f6c56e',accent:'#ef5360',particles:5400,boxes:360,bells:340,box1:'#a52637',box2:'#286447',bellColor:'#e9b856',glow:.34,sky:'#23332c'}},
  {id:'rose',name:'玫瑰金梦境',settings:{primary:'#ffd0cb',accent:'#f5a4c3',particles:7000,boxes:210,bells:300,box1:'#a85165',box2:'#79607d',bellColor:'#f3c2ab',glow:.52,sky:'#35233c'}},
  {id:'night',name:'极夜霓虹',settings:{primary:'#8bfff0',accent:'#bd8bff',particles:9500,boxes:160,bells:390,box1:'#622c73',box2:'#176d72',bellColor:'#68e8df',glow:.7,sky:'#101d49'}},
]
const frameChoices=[
  {id:'细金线',label:'冰透取景框',material:'ice',description:'冰晶薄边，冷光沿窗沿轻亮'},
  {id:'无框悬浮',label:'彩墨泼彩',material:'ink',description:'暖红、金与松绿短笔触与墨点停在画外'},
  {id:'曜石黑',label:'圣诞松针',material:'pine',description:'松针绿、暖金与少量浆果红点缀框外'},
  {id:'拍立得',label:'奶油拍立得',material:'polaroid',description:'柔暖纸面与更宽的签名留白'},
  {id:'雾面银',label:'红金雪夜',material:'night',description:'酒红薄框，金色星点落在四边'},
]
const emptyHand={x:.5,y:.5,present:false,gesture:'idle'}
const defaultDirectorOptions={style:'极光造树',pace:'normal',photoSeconds:4.5,sceneSeconds:12,shuffle:false,photos:true,codePanel:true,music:false,showName:false,presets:['retro']}
const storageKeys={name:'aurora-noel:name',message:'aurora-noel:message',removed:'ct_removed_defaults'}
let sceneModule
const loadScene=()=>sceneModule??=import('./scene')

function Countdown() {
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),1000)
    return ()=>clearInterval(timer)
  },[])
  const {festive,values}=dateCountdown(now)
  return <div className="countdown" aria-label="圣诞倒计时">
    <div className="countdown-label"><span/>{festive?'今天是圣诞节':'距离圣诞节'}<span/></div>
    <div className="countdown-digits">
      {values.map((value,index)=><div className="countdown-unit" key={index}>
        <strong>{String(value).padStart(2,'0')}</strong><span>{['天','时','分','秒'][index]}</span>
      </div>)}
    </div>
  </div>
}

function FileButton({ accept, multiple, onFiles, children, className='' }) {
  const input=useRef(null)
  return <>
    <button type="button" className={'secondary '+className} onClick={()=>input.current?.click()}>{children}</button>
    <input tabIndex={-1} hidden type="file" ref={input} accept={accept} multiple={multiple} onChange={event=>{
      onFiles(Array.from(event.target.files??[]))
      event.target.value=''
    }}/>
  </>
}

function Color({label,value,onChange}) {
  return <label className="color-control">
    <span>{label}</span>
    <input type="color" aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/>
  </label>
}
function Range({label,value,min,max,step,onChange}) {
  const id=useId()
  return <div className="range-control">
    <span><label htmlFor={id}>{label}</label><output htmlFor={id}>{value.toLocaleString('zh-CN')}</output></span>
    <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/>
  </div>
}

function Settings({settings,setSettings,mode,setMode,sound,floatTree,setFloatTree,showcase,setShowcase,frameStyle,setFrameStyle}) {
  const set=(key,value)=>setSettings(previous=>({...previous,[key]:value}))
  return <>
    <section className="panel-section">
      <h3>圣诞音乐</h3>
      <div className="track">
        <button type="button" className="track-play" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle}>
          {sound.playing?<Pause size={17}/>:<Play size={17}/>}
        </button>
        <div className="track-meta"><span>当前曲目</span><strong title={sound.title}>{sound.title}</strong></div>
      </div>
      {sound.failed&&<p className="notice" role="status">曲目无法播放，请试试其他音频文件。</p>}
      <FileButton accept="audio/*" onFiles={files=>sound.upload(files[0])}><Upload size={15}/> 上传本地音乐</FileButton>
    </section>
    <section className="panel-section">
      <h3>相框样式</h3>
      <div className="frame-picker" role="group" aria-label="相框样式">
        {frameChoices.map(option=><button type="button" className="frame-choice" key={option.id} aria-pressed={frameStyle===option.id} onClick={()=>setFrameStyle(option.id)}>
          <span className={'frame-sample '+option.material} aria-hidden="true"><svg className="frame-sample-art" viewBox="0 0 90 60" preserveAspectRatio="xMidYMid slice"><path fill="#d7c49c" d="M0 60 35 22l17 17 12-12 26 33z"/><path fill="#284538" d="M0 60V40l22-21 31 41z"/><circle cx="66" cy="16" r="7" fill="#f0d7a4"/></svg></span>
          <Check className="frame-choice-check" size={14} aria-hidden="true"/>
          <strong>{option.label}</strong><span>{option.description}</span>
        </button>)}
      </div>
    </section>
    <section className="panel-section">
      <h3>展示模式</h3>
      <div className="segmented" aria-label="展示模式">
        <button onClick={()=>setMode('tree')} aria-pressed={mode==='tree'}><TreePine size={15}/> 圣诞树</button>
        <button onClick={()=>setMode('float')} aria-pressed={mode==='float'}><Sparkles size={15}/> 星光漂浮</button>
      </div>
      {mode==='float'&&<label className="check-control"><input type="checkbox" checked={floatTree} onChange={e=>setFloatTree(e.target.checked)}/> 漂浮时显示圣诞树</label>}
    </section>
    <section className="panel-section">
      <h3>圣诞布置</h3>
      <div className="preset-grid">{presets.map(preset=><button key={preset.id} className="secondary" onClick={()=>setSettings(previous=>({...previous,...preset.settings}))}>{preset.name}</button>)}</div>
    </section>
    <section className="panel-section">
      <h3>星光粒子</h3>
      <Range label="粒子数量" min={1000} max={10000} step={500} value={settings.particles} onChange={value=>set('particles',value)}/>
      <div className="colors">
        <Color label="主色" value={settings.primary} onChange={value=>set('primary',value)}/>
        <Color label="点缀色" value={settings.accent} onChange={value=>set('accent',value)}/>
      </div>
    </section>
    <section className="panel-section">
      <h3>礼物盒与彩球</h3>
      <Range label="礼物盒数量" min={0} max={600} step={1} value={settings.boxes} onChange={value=>set('boxes',value)}/>
      <Range label="彩球数量" min={0} max={600} step={1} value={settings.bells} onChange={value=>set('bells',value)}/>
      <div className="colors">
        <Color label="礼盒主色" value={settings.box1} onChange={value=>set('box1',value)}/>
        <Color label="礼盒点缀" value={settings.box2} onChange={value=>set('box2',value)}/>
        <Color label="彩球主色" value={settings.bellColor} onChange={value=>set('bellColor',value)}/>
      </div>
    </section>
    <section className="panel-section">
      <h3>自动展示</h3>
      <label className="check-control"><input type="checkbox" checked={showcase.enabled} onChange={e=>setShowcase(v=>({...v,enabled:e.target.checked}))}/> 开启自动展示</label>
      <Range label="旋转速度" min={0.05} max={0.8} step={0.05} value={showcase.speed} onChange={value=>setShowcase(v=>({...v,speed:value}))}/>
      <Range label="每张照片（秒）" min={2} max={12} step={1} value={showcase.seconds} onChange={value=>setShowcase(v=>({...v,seconds:value}))}/>
    </section>
  </>
}

const titles={settings:'圣诞布置',gallery:'回忆相册',name:'祝福与分享',help:'操作指南',export:'导出视频',director:'氛围大片设置'}
function Panel({kind,close,children}) {
  const ref=useRef(null)
  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  return <dialog className="panel" ref={ref} aria-labelledby="panel-title"
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="panel-inner">
      <header className="panel-heading">
        <h2 id="panel-title">{kind==='name'&&staticOnly?'祝福':titles[kind]}</h2>
        <button type="button" className="icon-button" aria-label="关闭面板" onClick={close}><X size={19}/></button>
      </header>
      <div className="panel-content">{children}</div>
    </div>
  </dialog>
}

function BlessingForm({name,message,photos,removed,audioFile,audioTitle,onSave,onClose,staticOnly}) {
  const [draftName,setDraftName]=useState(name)
  const [draftMessage,setDraftMessage]=useState(message)
  const [link,setLink]=useState('')
  const [sharedAudio,setSharedAudio]=useState(false)
  const [busy,setBusy]=useState(false)
  const [progress,setProgress]=useState('')
  const [notice,setNotice]=useState('')
  const [copied,setCopied]=useState(false)
  const field=useRef(null)
  useEffect(()=>{field.current?.focus()},[])
  const nextName=()=>draftName.trim().replace(/\s+/g,' ')
  const nextMessage=()=>draftMessage.trim().replace(/\s+/g,' ')||'愿今夜的星光，落在你身旁。'
  const preview=(nextName()?nextName()+'，':'')+nextMessage()
  async function generate() {
    setBusy(true); setNotice(''); setLink(''); setCopied(false); setSharedAudio(false)
    const payload={name:nextName(),message:nextMessage()}
    onSave(payload)
    try {
      const result=await createShareLink({
        ...payload,removed,photos,audioFile,
        onProgress:(index,total)=>setProgress(`正在压缩照片 ${index}/${total}`),
        onAudioProgress:message=>setProgress(message),
      })
      setLink(result.url)
      setSharedAudio(result.hasAudio)
      setProgress('')
    } catch(error) {
      const messages={
        unavailable:'分享服务未启用：请通过 Netlify 部署（需 Functions）后再试。',
        network:'网络连接失败，请稍后重试。',
        'photo-too-large':'有照片体积过大，请换一张再试。',
        'too-large':'照片总大小超出限制，请减少照片数量。',
        'audio-too-large':'音乐文件超过 5MB，无法同步。请换一首更小的文件。',
        'audio-failed':'音乐上传失败，链接未生成，请重试。',
        failed:'生成失败，请稍后重试。',
      }
      setNotice(messages[error.message]||'生成失败，请稍后重试。')
      setProgress('')
    } finally {
      setBusy(false)
    }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(()=>setCopied(false),1800) }
    catch { setNotice('复制失败，请手动选中链接复制。') }
  }
  async function shareLink() {
    if(!navigator.share)return copyLink()
    try { await navigator.share({title:'我的圣诞树',text:preview,url:link}) } catch {}
  }
  return <div className="blessing-form">
    <section className="panel-section">
      <h3>祝福对象</h3>
      <input ref={field} className="text-field" value={draftName} maxLength={24}
        placeholder="输入名字（可留空）" autoComplete="off" onChange={event=>setDraftName(event.target.value)}/>
      <h3 className="field-title">祝福语</h3>
      <textarea className="text-field" value={draftMessage} maxLength={60} rows={3}
        placeholder="写下想对朋友说的话" onChange={event=>setDraftMessage(event.target.value)}/>
      <p className="name-preview">{preview}</p>
      <div className="name-actions">
        <button type="button" className="secondary" onClick={()=>{onSave({name:nextName(),message:nextMessage()});onClose()}}>
          保存祝福
        </button>
      </div>
    </section>
    {!staticOnly&&<section className="panel-section">
      <h3>分享给朋友</h3>
      <p className="share-hint">把祝福语和相册里的 {photos.length} 张照片打包成一个链接，朋友点开就能看到你的圣诞树。链接 30 天内有效。</p>
      <p className="share-hint">{audioFile?`会同步当前音乐：${audioTitle}${audioFile.size>5*1024*1024?'（超过 5MB，无法同步）':''}`:'没有上传自定义音乐，朋友会听到默认曲目。'}</p>
      <button type="button" className="primary share-generate" onClick={generate} disabled={busy}>
        {busy?<Loader2 className="share-spin" size={16}/>:<Share2 size={16}/>}{busy?'正在生成…':'生成分享链接'}
      </button>
      {progress&&<p className="notice">{progress}</p>}
      {link&&<div className="share-result">
        <input readOnly value={link} onFocus={event=>event.target.select()} aria-label="分享链接"/>
        <button type="button" className="secondary" onClick={copyLink}>
          {copied?<Check size={15}/>:<Copy size={15}/>}{copied?'已复制':'复制'}
        </button>
        {navigator.share&&<button type="button" className="secondary" onClick={shareLink}><Share2 size={15}/>分享</button>}
      </div>}
      {link&&<p className="notice">已包含 {photos.length} 张照片{sharedAudio?'和 1 首音乐':''}。</p>}
      {notice&&<p className="notice">{notice}</p>}
      {!photos.length&&<p className="notice">相册里还没有照片，链接只会带上祝福语。</p>}
    </section>}
  </div>
}

function CropEditor({item,onClose,onSave}) {
  const [draft,setDraft]=useState(()=>normalizeAdjustment(item.adjustment))
  const surface=useRef(null),drag=useRef(null),pointers=useRef(new Map()),pinch=useRef(null)
  const sourceRatio=item.ratio||1
  const frameRatio=photoRatio(draft,sourceRatio)
  const crop=coverCrop(draft,sourceRatio,frameRatio)
  function zoom(value){setDraft(current=>({...current,zoom:Math.max(1,Math.min(4,value))}))}
  function pointerDown(event){
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId,{x:event.clientX,y:event.clientY})
    if(pointers.current.size===2){
      const [a,b]=[...pointers.current.values()]
      pinch.current={distance:Math.hypot(a.x-b.x,a.y-b.y),zoom:draft.zoom}
      drag.current=null
      return
    }
    drag.current={x:event.clientX,y:event.clientY,offsetX:draft.offsetX,offsetY:draft.offsetY}
  }
  function pointerMove(event){
    if(pointers.current.has(event.pointerId))pointers.current.set(event.pointerId,{x:event.clientX,y:event.clientY})
    if(pinch.current&&pointers.current.size===2){
      const [a,b]=[...pointers.current.values()]
      zoom(pinch.current.zoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.current.distance))
      return
    }
    if(!drag.current||!surface.current)return
    const bounds=surface.current.getBoundingClientRect()
    const visibleX=Math.min(1,frameRatio/sourceRatio)/draft.zoom
    const visibleY=Math.min(1,sourceRatio/frameRatio)/draft.zoom
    setDraft(current=>({...current,
      offsetX:Math.max(-1,Math.min(1,drag.current.offsetX-(event.clientX-drag.current.x)/bounds.width*2/Math.max(.001,1-visibleX))),
      offsetY:Math.max(-1,Math.min(1,drag.current.offsetY-(event.clientY-drag.current.y)/bounds.height*2/Math.max(.001,1-visibleY))),
    }))
  }
  function pointerUp(event){pointers.current.delete(event.pointerId);if(pointers.current.size<2)pinch.current=null;drag.current=null}
  return <div className="crop-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}>
    <section className="crop-editor" role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <header><h3 id="crop-title">调整位置</h3><button type="button" className="icon-button" aria-label="关闭" onClick={onClose}><X size={18}/></button></header>
      <div ref={surface} className="crop-preview" style={{aspectRatio:frameRatio}} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onWheel={event=>{event.preventDefault();zoom(draft.zoom+(event.deltaY<0?.1:-.1))}}>
        <img draggable="false" src={item.url} alt="照片裁切预览" style={{width:`${crop.width}%`,height:`${crop.height}%`,left:`${crop.left}%`,top:`${crop.top}%`}}/>
      </div>
      <div className="crop-shapes" aria-label="相框比例">{photoShapes.map(shape=><button type="button" key={shape.id} aria-pressed={draft.shape===shape.id} onClick={()=>setDraft(current=>({...current,shape:shape.id}))}>{shape.label}</button>)}</div>
      <label className="crop-zoom">缩放 <input type="range" min="1" max="4" step=".01" value={draft.zoom} onChange={event=>zoom(Number(event.target.value))}/><output>{draft.zoom.toFixed(1)}×</output></label>
      <footer><button type="button" className="secondary" onClick={()=>setDraft(normalizeAdjustment(null))}>重置</button><button type="button" className="primary" onClick={()=>onSave(draft)}>完成</button></footer>
    </section>
  </div>
}

function Gallery({items,upload,remove,adjust,notice,readOnly}) {
  const [editing,setEditing]=useState(null)
  return <div className="gallery-panel">
    <p>{readOnly?'这是好友分享的相册，照片不会保存到你的浏览器。':'添加照片后，相框会出现在树旁。照片仅保存在当前浏览器。'}</p>
    {!readOnly&&<FileButton accept="image/jpeg,image/png,image/webp" multiple onFiles={upload}><ImagePlus size={16}/> 上传照片</FileButton>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="gallery-grid">
      {items.map(item=>{
        const ratio=item.ratio||1,frameRatio=photoRatio(normalizeAdjustment(item.adjustment),ratio),crop=coverCrop(normalizeAdjustment(item.adjustment),ratio,frameRatio)
        return <figure className="gallery-tile" key={item.id}>
        <div className="gallery-crop" style={{aspectRatio:frameRatio}}><img src={item.url} alt={item.name} loading="lazy" style={{width:`${crop.width}%`,height:`${crop.height}%`,left:`${crop.left}%`,top:`${crop.top}%`}}/></div>
        {!readOnly&&<><button type="button" className="adjust-photo" onClick={()=>setEditing(item)}>调整位置</button><button type="button" className="remove-photo" aria-label={'删除 '+item.name} onClick={()=>remove(item)}><Trash2 size={15}/></button></>}
        </figure>})}
    </div>
    {editing&&<CropEditor item={editing} onClose={()=>setEditing(null)} onSave={value=>{adjust(editing,{...value});setEditing(null)}}/>}
    {!items.length&&<p className="gallery-empty">相册里还没有照片。</p>}
  </div>
}

function ExportPanel({options,setOptions,exporting,progress,notice,start,cancel,directorOptions,setDirectorOptions,photoCount,fallback,onSaveFallback}) {
  const set=(key,value)=>setOptions(previous=>({...previous,[key]:value}))
  const plan=options.content==='film'?planFilmExport(options.duration,directorOptions,photoCount):null
  return <section className="panel-section export-panel">
    <label className="export-field">时长<select value={[5,10,15,30,60].includes(options.duration)?options.duration:'custom'} onChange={event=>set('duration',event.target.value==='custom'?Math.max(61,options.duration):Number(event.target.value))}>{[5,10,15,30,60].map(value=><option key={value} value={value}>{value} 秒</option>)}<option value="custom">自定义</option></select></label>
    {![5,10,15,30,60].includes(options.duration)&&<input className="text-field" type="number" min="1" max="600" value={options.duration} aria-label="自定义导出时长" onChange={event=>set('duration',Math.max(1,Math.min(600,Number(event.target.value)||1)))}/>}
    <label className="export-field">画面规格<select value={options.aspect} onChange={event=>set('aspect',event.target.value)}><option value="landscape">横屏 16:9 · 1920×1080</option><option value="portrait">竖屏 9:16 · 1080×1920</option><option value="square">方形 1:1 · 1080×1080</option><option value="window">当前窗口</option></select></label>
    <label className="export-field">帧率<select value={options.fps} onChange={event=>set('fps',Number(event.target.value))}><option value="30">30 fps</option><option value="60">60 fps</option></select></label>
    <label className="export-field">内容<select value={options.content} onChange={event=>set('content',event.target.value)}><option value="current">当前画面</option>{presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value="film">氛围大片自动播放</option><option value="all">依次轮播所有布置</option></select></label>
    {options.content==='film'&&<><label className="export-field">影片风格<select value={directorOptions.style} onChange={event=>setDirectorOptions(v=>({...v,style:event.target.value}))}>{['极光造树','温柔慢镜','经典环绕','产品橱窗','动感快切','星河梦境'].map(value=><option key={value}>{value}</option>)}</select></label><label className="export-field">节奏<select value={directorOptions.pace} onChange={event=>setDirectorOptions(v=>({...v,pace:event.target.value}))}>{[['slow','慢'],['normal','标准'],['fast','快'],['extreme','极快']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></>}
    {plan&&<p className="notice" role="status">本片将展示 {plan.photoCycles} / {photoCount} 张照片，保留完整进出场。</p>}
    <label className="check-control"><input type="checkbox" checked={options.music} onChange={event=>set('music',event.target.checked)}/> 导出背景音乐（需要“播放音乐”已开启）</label>
    {exporting&&<progress max="1" value={progress}/>}
    {exporting?<button className="secondary" onClick={cancel}>取消导出</button>:<button className="primary" onClick={start}>开始导出</button>}
    {fallback&&<button className="secondary" onClick={onSaveFallback}>下载原始 WebM</button>}
    {notice&&<p className="notice" role="status">{notice}</p>}
  </section>
}

function DirectorSetup({options,onChange,onStart,onClose}) {
  const set=(key,value)=>onChange(previous=>({...previous,[key]:value}))
  const available=presets.map(item=>({id:item.id,name:item.name}))
  return <div className="director-setup">
    <label className="export-field">影片风格<select value={options.style} onChange={event=>set('style',event.target.value)}>{['极光造树','温柔慢镜','经典环绕','产品橱窗','动感快切','星河梦境'].map(value=><option key={value}>{value}</option>)}</select></label>
    <label className="export-field">节奏<select value={options.pace} onChange={event=>set('pace',event.target.value)}>{[['slow','慢'],['normal','标准'],['fast','快'],['extreme','极快']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <Range label="每张照片秒数" min={1} max={12} step={.5} value={options.photoSeconds} onChange={value=>set('photoSeconds',value)}/>
    <Range label="每个场景秒数" min={2} max={30} step={1} value={options.sceneSeconds} onChange={value=>set('sceneSeconds',value)}/>
    <h3>布置</h3><div className="director-presets">{available.map(item=><label key={item.id}><input type="checkbox" checked={options.presets.includes(item.id)} onChange={event=>set('presets',event.target.checked?[...options.presets,item.id]:options.presets.filter(id=>id!==item.id))}/>{item.name}</label>)}</div>
    <label className="check-control"><input type="checkbox" checked={options.shuffle} onChange={event=>set('shuffle',event.target.checked)}/> 随机顺序</label>
    <label className="check-control"><input type="checkbox" checked={options.photos} onChange={event=>set('photos',event.target.checked)}/> 照片展示</label>
    {options.style==='极光造树'&&<label className="check-control"><input type="checkbox" checked={options.codePanel!==false} onChange={event=>set('codePanel',event.target.checked)}/> 显示极光代码框</label>}
    <label className="check-control"><input type="checkbox" checked={options.showName!==false} onChange={event=>set('showName',event.target.checked)}/> 影片中显示祝福署名</label>
    <label className="check-control"><input type="checkbox" checked={false} disabled onChange={()=>{}}/> 音乐（静音）</label>
    <div className="name-actions"><button className="secondary" onClick={onClose}>返回</button><button className="primary" onClick={onStart}>开始播放</button></div>
  </div>
}

function Help() {
  return <div className="help-list">
    <p><Mouse size={19}/><span><strong>旋转、绽放和缩放</strong>左键拖动旋转并长按绽放；滚轮或双指缩放。</span></p>
    <p><Sparkles size={19}/><span><strong>星光绽放</strong>按住“按住绽放”按钮让星光散开，松开后回到树上。</span></p>
    <p><Images size={19}/><span><strong>查看照片</strong>轻点相框可打开，悬停只会高亮。再次轻点、空白处或 Esc 可关闭，方向键切换照片。</span></p>
    <p><Hand size={19}/><span><strong>手势控制</strong>开启摄像头后，捏合弹出下一张照片；张掌左右旋转，上下滚动照片或缩放；握拳暂停。</span></p>
  </div>
}

function App() {
  const [intro,setIntro]=useState(true)
  const [revealing,setRevealing]=useState(false)
  const [name,setName]=useState(()=>localRead(storageKeys.name,''))
  const [message,setMessage]=useState(()=>localRead(storageKeys.message,'愿今夜的星光，落在你身旁。'))
  const [panel,setPanel]=useState(null)
  const [mode,setMode]=useState(()=>localRead('aurora-noel:mode','tree'))
  const [settings,setSettings]=useState(()=>({...initialSettings,...localRead('aurora-noel:settings',{})}))
  const [floatTree,setFloatTree]=useState(()=>localRead('aurora-noel:float-tree',true))
  const [showcase,setShowcase]=useState(()=>localRead('aurora-noel:showcase',{enabled:false,speed:.18,seconds:4}))
  const [frameStyle,setFrameStyle]=useState(()=>localRead('aurora-noel:frame-style','细金线'))
  const [tracking,setTracking]=useState(false)
  const [cameraStatus,setCameraStatus]=useState('off')
  const [status,setStatus]=useState('idle')
  const [burstHeld,setBurstHeld]=useState(false)
  const [error,setError]=useState(false)
  const [removed,setRemoved]=useState(()=>localRead(storageKeys.removed,[]))
  const [defaults]=useState(christmasPhotos)
  const [uploads,setUploads]=useState([])
  const [notice,setNotice]=useState('')
  const [gift,setGift]=useState(null)
  const [giftState,setGiftState]=useState('idle')
  const [directorUi,setDirectorUi]=useState(false),[directorPaused,setDirectorPaused]=useState(false),[directorSetup,setDirectorSetup]=useState(false)
  const [directorClock,setDirectorClock]=useState(0)
  const [directorOptions,setDirectorOptions]=useState(()=>({...defaultDirectorOptions,...localRead('aurora-noel:director',{} )}))
  const directorOptionsRef=useRef({...directorOptions,music:false});directorOptionsRef.current={...directorOptions,music:false}
  const liveDirector=useRef({enabled:false,paused:false,options:directorOptions})
  const directorTimeline=filmTimeline(directorClock,directorOptions)
  const filmSceneSeconds=directorTimeline.sceneSeconds
  const titlePace=filmPaces[directorOptions.pace]||1
  const lastTitleScene=useRef(0),lastTitleStage=useRef('opening')
  function handleDirectorClock(clock){
    liveDirector.current.clock=clock
    const state=filmTimeline(clock,directorOptionsRef.current)
    if(state.sceneIndex!==lastTitleScene.current||state.stage!==lastTitleStage.current){
      lastTitleScene.current=state.sceneIndex;lastTitleStage.current=state.stage;setDirectorClock(clock)
    }
  }
  function seekDirector(direction){
    const clock=world.current?.seekDirector(direction)
    if(clock===undefined)return
    liveDirector.current.clock=clock
    const state=filmTimeline(clock,directorOptionsRef.current)
    lastTitleScene.current=state.sceneIndex;lastTitleStage.current=state.stage
    setDirectorClock(clock)
  }
  const view=useRef(null), world=useRef(null), hand=useRef(emptyHand), audio=useRef(0), photoUrls=useRef(new Set()), photoReservation=useRef(0)
  const sound=useSound(audio)
  const burstControl=useMemo(()=>createBurstHold(value=>{setBurstHeld(value);world.current?.setBurst(value)}),[])
  useEffect(()=>{
    const cancel=()=>burstControl.cancel()
    window.addEventListener('blur',cancel)
    return ()=>{window.removeEventListener('blur',cancel);burstControl.cancel()}
  },[burstControl])
  const giftActive=Boolean(gift)
  const displayName=giftActive?gift.name:name
  const displayMessage=giftActive?gift.message:message
  const activeRemoved=giftActive?gift.removed:removed
  const photos=[...defaults.filter(item=>!activeRemoved.includes(item.id)),...(giftActive?gift.photos:uploads)]
  const sceneSettings=useRef(null)
  sceneSettings.current={settings,photos,mode,floatTree,showcase,frameStyle}

  useEffect(()=>{loadScene().catch(()=>{})},[])

  useEffect(()=>{
    let cancelled=false
    photoStorage('getAll').then(async items=>{
      if(cancelled)return
      setUploads(await Promise.all(items.map(async item=>{
        const url=URL.createObjectURL(item.blob)
        photoUrls.current.add(url)
        let ratio=item.ratio||1
        try{const image=new Image();image.src=url;await image.decode();ratio=image.naturalWidth/image.naturalHeight}catch{}
        return {...item,url,ratio}
      })))
    }).catch(()=>{})
    return ()=>{
      cancelled=true
      for(const url of photoUrls.current)URL.revokeObjectURL(url)
      photoUrls.current.clear()
    }
  },[])

  useEffect(()=>{
    if(!revealing)return
    let cancelled=false
    loadScene().then(({createWorld})=>{
      if(cancelled)return
      const latest=sceneSettings.current
      world.current=createWorld(view.current,{lite,config:latest.settings,hand,audio,onStatus:setStatus,onDirectorClock:handleDirectorClock})
      world.current.photos(latest.photos)
      world.current.setMode(latest.mode)
      world.current.setFloatTree(latest.floatTree)
      world.current.setShowcase(latest.showcase)
      world.current.setFrameStyle(latest.frameStyle)
    }).catch(error=>{
      if(cancelled)return
      console.error(error)
      setError(true)
    })
    return ()=>{cancelled=true;world.current?.dispose();world.current=null}
  },[revealing])
  useEffect(()=>{
    const id=new URLSearchParams(location.search).get('gift')
    if(!id||staticOnly)return
    let cancelled=false
    setGiftState('loading')
    loadGift(id).then(data=>{
      if(cancelled)return
      setGift({
        name:data.name||'',
        message:data.message||'愿今夜的星光，落在你身旁。',
        removed:Array.isArray(data.removed)?data.removed:[],
        photos:(data.photos||[]).map((photo,index)=>({
          id:'gift-'+index,name:photo.name||'照片',url:photo.data,gift:true,
        })),
      })
      setGiftState('ready')
      if(data.hasAudio) {
        loadGiftAudio(id).then(blob=>{
          if(cancelled)return
          const url=URL.createObjectURL(blob)
          sound.setSource(url,data.audioName||'好友分享的音乐')
        }).catch(()=>{})
      }
    }).catch(error=>{
      if(cancelled)return
      setGiftState(error.message==='expired'?'expired':'error')
    })
    return ()=>{cancelled=true}
  },[])
  useEffect(()=>{world.current?.config(settings)},[settings])
  useEffect(()=>{world.current?.setMode(mode)},[mode])
  useEffect(()=>{world.current?.photos(photos)},[uploads,gift,removed])
  useEffect(()=>{localWrite('aurora-noel:settings',settings)},[settings])
  useEffect(()=>{localWrite('aurora-noel:mode',mode)},[mode])
  useEffect(()=>{localWrite('aurora-noel:float-tree',floatTree)},[floatTree])
  useEffect(()=>{localWrite('aurora-noel:showcase',showcase)},[showcase])
  useEffect(()=>{world.current?.setFloatTree(floatTree)},[floatTree])
  useEffect(()=>{world.current?.setShowcase(showcase)},[showcase])
  useEffect(()=>{localWrite('aurora-noel:frame-style',frameStyle);world.current?.setFrameStyle(frameStyle)},[frameStyle])

  async function uploadPhotos(files) {
    const valid=files.filter(file=>['image/jpeg','image/png','image/webp'].includes(file.type)
      ||(!file.type&&/\.(jpe?g|png|webp)$/i.test(file.name)))
    if(!valid.length){if(files.length)setNotice('请选择 JPG、PNG 或 WEBP 格式的照片。');return}
    const selected=valid
    photoReservation.current+=selected.length
    const results=await Promise.all(selected.map(async file=>{
      const preview=URL.createObjectURL(file)
      const image=new Image()
      try{
        image.src=preview
        await image.decode()
      }catch{
        URL.revokeObjectURL(preview)
        return null
      }
      const record={id:crypto.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2),name:file.name,blob:file,ratio:image.naturalWidth/image.naturalHeight,adjustment:normalizeAdjustment(null)}
      let persisted=true
      try{await photoStorage('put',record)}catch{persisted=false}
      photoUrls.current.add(preview)
      return {...record,url:preview,persisted}
    }))
    photoReservation.current-=selected.length
    const pictures=results.filter(Boolean)
    setUploads(current=>[...current,...pictures])
    setNotice(pictures.length!==selected.length?'部分文件无法作为照片读取。':pictures.some(item=>!item.persisted)?'浏览器未能保存部分照片，刷新后可能丢失。':'')
  }
  async function deletePhoto(item) {
    if(item.default) {
      setRemoved(current=>{
        const next=[...current,item.id]
        localWrite(storageKeys.removed,next)
        return next
      })
      return
    }
    if(item.persisted!==false) {
      try{await photoStorage('delete',item.id)}
      catch{setNotice('照片未能删除，请重试。');return}
    }
    setUploads(current=>current.filter(photo=>photo.id!==item.id))
    photoUrls.current.delete(item.url)
    URL.revokeObjectURL(item.url)
  }
  async function adjustPhoto(item,adjustment) {
    const updated={...item,adjustment:normalizeAdjustment(adjustment)}
    if(item.persisted!==false){
      try{await photoStorage('put',{id:item.id,name:item.name,blob:item.blob,adjustment:updated.adjustment,ratio:item.ratio})}
      catch{setNotice('照片位置未能保存，请重试。');return}
    }
    setUploads(current=>current.map(photo=>photo.id===item.id?updated:photo))
  }
  function saveBlessing(next) {
    const value=(next.name||'').trim().replace(/\s+/g,' ')
    const wish=(next.message||'').trim().replace(/\s+/g,' ')||'愿今夜的星光，落在你身旁。'
    setName(value)
    setMessage(wish)
    localWrite(storageKeys.name,value)
    localWrite(storageKeys.message,wish)
  }
  function toggleHand() {
    setCameraStatus(tracking?'off':'loading')
    setTracking(!tracking)
  }
  const [exportOptions,setExportOptions]=useState(()=>({...localRead('aurora-noel:export',{duration:10,aspect:'landscape',fps:30,content:'current',music:true}),music:true}))
  useEffect(()=>{localWrite('aurora-noel:export',exportOptions)},[exportOptions])
  useEffect(()=>{localWrite('aurora-noel:director',directorOptions)},[directorOptions])
  useEffect(()=>{
    if(!directorUi)return
    let frame
    const placeTitle=()=>{
      const point=world.current?.treeTopScreen()
      const title=document.querySelector('.film-title')
      if(point&&title&&Number.isFinite(point.x)&&Number.isFinite(point.y)){
        title.style.left='5%'
        title.style.right='auto'
      }
      frame=requestAnimationFrame(placeTitle)
    }
    frame=requestAnimationFrame(placeTitle)
    return ()=>cancelAnimationFrame(frame)
  },[directorUi])
  const [exporting,setExporting]=useState(false),[exportProgress,setExportProgress]=useState(0),[exportNotice,setExportNotice]=useState(''),[exportFallback,setExportFallback]=useState(null)
  const recorder=useRef(null),exportTimer=useRef(null),presetTimer=useRef(null),exportStarted=useRef(0),exportSession=useRef(null),exportFinish=useRef(null),conversionAbort=useRef(null)
  const directorHideTimer=useRef(null)
  useEffect(()=>()=>{
    exportSession.current?.cancel()
    conversionAbort.current?.abort()
    exportFinish.current?.()
  },[])
  function updateDirectorOptions(next){
    const previous=directorOptionsRef.current
    next=typeof next==='function'?next(previous):next
    directorOptionsRef.current=next
    setDirectorOptions(next)
    liveDirector.current.options=next
    if(liveDirector.current.enabled){
      const changed={...next,presets:presets.filter(item=>next.presets.includes(item.id))}
      world.current?.setDirector({...changed,enabled:true,paused:directorPaused})
    }
  }
  async function startExport() {
    if(exportSession.current)return
    const canvas=view.current?.querySelector('canvas'),exportWorld=world.current
    if(!exportWorld||!canvas?.captureStream||typeof MediaRecorder==='undefined') {setExportNotice('当前浏览器不支持视频录制，请使用最新版 Chrome、Edge 或 Safari。');return}
    const mime=chooseRecordingMime(MediaRecorder)
    if(!mime){setExportNotice('当前浏览器没有可用的视频编码格式。');return}
    setExportFallback(null)
    const session=createExportSession({onError:error=>console.error('视频导出资源清理失败',error)})
    exportSession.current=session
    setExporting(true);setExportProgress(0);setExportNotice('正在准备视频画面…')
    let stream=null,activeRecorder=null,stopRequested=false
    const detachRecorder=()=>{
      if(!activeRecorder)return
      activeRecorder.ondataavailable=null;activeRecorder.onerror=null;activeRecorder.onstop=null
    }
    const complete=()=>{
      if(exportSession.current!==session||session.finished)return false
      detachRecorder()
      const valid=session.finish()
      recorder.current=null;exportTimer.current=null;presetTimer.current=null
      exportSession.current=null;exportFinish.current=null;conversionAbort.current=null
      setExporting(false);setExportProgress(0)
      return valid
    }
    const stopAndRestore=()=>{
      if(exportSession.current!==session||session.finished)return
      detachRecorder()
      conversionAbort.current?.abort()
      try {
        if(activeRecorder&&(activeRecorder.state==='recording'||activeRecorder.state==='paused'))activeRecorder.stop()
      }catch(error){session.fail();console.error('视频导出停止失败',error)}
      finally{complete()}
    }
    exportFinish.current=stopAndRestore
    try {
      const dimensions={landscape:[1920,1080],portrait:[1080,1920],square:[1080,1080]}
      const [width,height]=dimensions[exportOptions.aspect]||[Math.round(view.current.clientWidth*(window.devicePixelRatio||1)),Math.round(view.current.clientHeight*(window.devicePixelRatio||1))]
      const previousSettings=settings,previousShowcase=showcase,previousUiOptions=directorOptionsRef.current
      const previousLiveDirector={...liveDirector.current}
      const previousWorldDirector=exportWorld.getDirectorState()
      const previousDirectorOptions=previousWorldDirector?.options||liveDirector.current.options
      const previousDirectorState={
        enabled:previousWorldDirector.enabled,
        paused:previousWorldDirector.paused,
        clock:previousWorldDirector.clock,
        options:previousDirectorOptions,
        ui:directorUi,
      }
      let recorderOwnedDirector=false,directorChanged=false,restoreSize=null,restored=false,audioTrackPreferenceBefore=false
      const restore=()=>{
        if(restored)return
        restored=true
        // A renderer failure must not skip mood, director, or UI restoration.
        let restoreError
        const actions=[
          ()=>{setSettings(previousSettings);setShowcase(previousShowcase)},
          ()=>exportWorld.config(previousSettings),
          ()=>exportWorld.setShowcase(previousShowcase),
          ()=>{if(recorderOwnedDirector)exportWorld.setDirector({enabled:false})},
          ()=>{if(directorChanged)exportWorld.restoreDirectorState(previousWorldDirector)},
          ()=>exportWorld.clearExportMood(),
          ()=>restoreSize?.(),
          ()=>{
            liveDirector.current={...previousLiveDirector,enabled:previousDirectorState.enabled,paused:previousDirectorState.paused,clock:previousDirectorState.clock}
            directorOptionsRef.current=previousUiOptions
            setDirectorOptions(previousUiOptions)
            const title=filmTimeline(previousDirectorState.clock,previousUiOptions)
            lastTitleScene.current=title.sceneIndex;lastTitleStage.current=title.stage
            setDirectorClock(previousDirectorState.clock);setDirectorPaused(previousDirectorState.paused);setDirectorUi(previousDirectorState.ui)
          },
        ]
        for(const action of actions){try{action()}catch(error){restoreError??=error}}
        if(restoreError)throw restoreError
      }
      session.trackRelease(restore)
      session.trackRelease(()=>{for(const action of [
        ()=>exportWorld.config(previousSettings),
        ()=>exportWorld.setShowcase(previousShowcase),
        ()=>exportWorld.clearExportMood(),
        ()=>{
          liveDirector.current={...previousLiveDirector,enabled:previousDirectorState.enabled,paused:previousDirectorState.paused,clock:previousDirectorState.clock}
          directorOptionsRef.current=previousUiOptions;setDirectorOptions(previousUiOptions)
          const title=filmTimeline(previousDirectorState.clock,previousUiOptions)
          lastTitleScene.current=title.sceneIndex;lastTitleStage.current=title.stage
          setDirectorClock(previousDirectorState.clock);setDirectorPaused(previousDirectorState.paused);setDirectorUi(previousDirectorState.ui)
        },
      ])try{action()}catch(error){console.error('视频导出状态恢复失败',error)}})
      restoreSize=exportWorld.captureSize(width,height)
      if(exportOptions.content!=='current'&&exportOptions.content!=='all'&&exportOptions.content!=='film') {
        const chosen=presets.find(p=>p.id===exportOptions.content)
        if(chosen)setSettings(previous=>({...previous,...chosen.settings}))
      }
      if(exportOptions.content==='all') {
        let index=0
        setSettings(previous=>({...previous,...presets[0].settings}))
        presetTimer.current=setInterval(()=>{
          if(session.finished||exportSession.current!==session)return
          index=(index+1)%presets.length;setSettings(previous=>({...previous,...presets[index].settings}))
        },Math.max(800,Number(exportOptions.duration)*1000/presets.length))
        session.trackTimer(presetTimer.current,clearInterval)
      }
      setShowcase(value=>({...value,enabled:exportOptions.content==='all'}))
      const recordingFilm=exportOptions.content==='film'||previousDirectorState.enabled
      let plan
      if(recordingFilm){
        // Scene presets are already ordered objects; UI presets are IDs.
        const reuseDirector=exportOptions.content!=='film'&&previousDirectorState.enabled
        const filmOptions=reuseDirector?previousDirectorOptions:previousUiOptions
        plan=exportOptions.content==='film'
          ? planFilmExport(exportOptions.duration,filmOptions,photos.length)
          : {duration:Math.max(1,Number(exportOptions.duration)||1),options:filmOptions}
        const selected=reuseDirector
          ? previousWorldDirector.presets
          : filmOptions.presets.map(id=>presets.find(item=>item.id===id)).filter(Boolean)
        recorderOwnedDirector=!previousDirectorState.enabled;directorChanged=true
        liveDirector.current={...liveDirector.current,enabled:true,paused:false,clock:0}
        exportWorld.setDirector({...plan.options,enabled:true,paused:false,presets:selected})
        exportWorld.restoreDirectorClock(0);exportWorld.pauseDirector(false)
        lastTitleScene.current=0;lastTitleStage.current='opening'
        setDirectorClock(0);setDirectorPaused(false);setDirectorUi(true)
      }
      const duration=plan?.duration??Math.max(1,Number(exportOptions.duration)||1)
      exportWorld.setExportMood({duration,name:displayName||'Merry Christmas',message:displayMessage})
      await waitForFrames(session,requestAnimationFrame,cancelAnimationFrame,2)
      if(session.cancelled||session.finished||exportSession.current!==session)return
      if(exportOptions.music){
        const started=await sound.startForCapture()
        if(!started){session.fail();stopAndRestore();setExportNotice('请先在页面音乐开关启动音乐，再导出带音乐的视频。');return}
      }
      stream=canvas.captureStream(Number(exportOptions.fps)||30)
      session.trackStream(stream)
      if(exportOptions.music) {
        const capture=sound.captureTrack()
        session.trackAudioCapture(capture)
        capture?.stream.getAudioTracks().forEach(track=>stream.addTrack(track))
      }
      const chunks=[]
      activeRecorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:exportOptions.fps>=60?48_000_000:32_000_000})
      const recordedMime=activeRecorder.mimeType||mime
      recorder.current=activeRecorder
      activeRecorder.ondataavailable=event=>{if(!session.finished&&event.data.size)chunks.push(event.data)}
      activeRecorder.onerror=()=>{
        if(session.finished||exportSession.current!==session)return
        session.fail();stopAndRestore()
        setExportNotice('视频编码发生错误，已恢复画面；请降低帧率或更换浏览器后重试。')
      }
      activeRecorder.onstop=async()=>{
        if(session.finished||exportSession.current!==session)return
        for(const timer of [exportTimer,presetTimer]){
          if(timer.current===null)continue
          clearInterval(timer.current);session.untrackTimer(timer.current,clearInterval);timer.current=null
        }
        if(!stopRequested){session.fail();setExportNotice('视频编码提前中断，已恢复画面；请更换浏览器后重试。')}
        if(session.failed||session.cancelled){complete();chunks.length=0;return}
        const blob=chunks.length?new Blob(chunks,{type:recordedMime}):null
        chunks.length=0
        if(!blob||blob.size<1024){session.fail();complete();setExportNotice('导出未生成有效视频数据，请尝试降低帧率或使用其他浏览器。');return}
        const filename=`aurora-noel-${exportOptions.content}-${width}x${height}-${new Date().toISOString().slice(0,10)}`
        let output=blob
        const recordedExtension=extensionForMime(recordedMime)
        const controller=recordedExtension==='webm'?new AbortController():null
        if(controller)conversionAbort.current=controller
        try{
          if(recordedExtension==='webm'){setExportNotice('视频已录制，正在本机转换为 MP4…');setExportProgress(0)}
          output=await transcodeToMp4(blob,{signal:controller?.signal,onProgress:value=>{
            if(controller&&exportSession.current===session&&!session.finished){setExportProgress(value);setExportNotice(`正在本机转换 MP4：${Math.round(value*100)}%`)}
          }})
        }catch(error){
          if(controller?.signal.aborted||session.cancelled||session.finished){complete();return}
          if(recordedExtension==='webm')setExportFallback({blob,filename:`${filename}.webm`})
          complete()
          setExportNotice(recordedExtension==='webm'?`本机 MP4 转换失败：${error.message}。可下载原始 WebM。`:'录制文件未通过 MP4 容器校验，未生成下载。')
          return
        }
        if(session.finished||session.cancelled||exportSession.current!==session)return
        const outputExtension=extensionForMime(output.type)
        if(!outputExtension||(outputExtension==='mp4'&&!/^video\/mp4(?:;|$)/i.test(output.type))){session.fail();complete();setExportNotice('转码器返回了无效的视频格式，未生成文件。');return}
        const valid=complete()
        if(!valid)return
        let url,link
        try{
          url=URL.createObjectURL(output);link=document.createElement('a');link.href=url
          link.download=`${filename}.${outputExtension}`
          document.body.append(link);link.click();setExportNotice('视频已导出。')
        }catch(error){setExportNotice('视频文件无法下载，请重试。');console.error('视频下载失败',error)}
        finally{link?.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),30000)}
      }
      activeRecorder.start(250)
      if(session.finished||exportSession.current!==session)return
      setExportNotice('');exportStarted.current=Date.now()
      const durationMs=duration*1000
      exportTimer.current=setInterval(()=>{
        if(stopRequested||session.finished||exportSession.current!==session)return
        const progress=Math.min(1,(Date.now()-exportStarted.current)/durationMs);setExportProgress(progress)
        if(progress>=1&&!stopRequested){
          stopRequested=true
          try{if(activeRecorder.state==='recording'||activeRecorder.state==='paused')activeRecorder.stop()}
          catch(error){session.fail();stopAndRestore();setExportNotice('视频编码无法结束，已恢复画面；请更换浏览器后重试。')}
        }
      },100)
      session.trackTimer(exportTimer.current,clearInterval)
    }catch(error){
      session.fail();stopAndRestore()
      setExportNotice(stream?'无法启动视频编码；已恢复画面，请尝试其他浏览器。':'当前浏览器无法捕获画布视频；已恢复画面，请尝试最新版 Chrome 或 Edge。')
      console.error('视频导出启动失败',error)
    }
  }
  function cancelExport(){
    const session=exportSession.current
    if(!session)return
    session.cancel()
    exportFinish.current?.()
    setExportNotice('已取消视频导出。')
  }
  function saveExportFallback(){
    const fallback=exportFallback
    if(!fallback||fallback.blob.type.split(';',1)[0]!=='video/webm')return
    let url,link
    try{url=URL.createObjectURL(fallback.blob);link=document.createElement('a');link.href=url;link.download=fallback.filename;document.body.append(link);link.click()}
    catch(error){setExportNotice('WebM 文件无法下载，请重试。');console.error('WebM 下载失败',error)}
    finally{link?.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),30000)}
  }
  function startDirector(){
    const selectedOptions=directorOptions.presets.length?directorOptions:{...directorOptions,presets:['original']}
    liveDirector.current={...liveDirector.current,enabled:true,paused:false,options:selectedOptions}
    if(!directorOptions.presets.length)setDirectorOptions(selectedOptions)
    const selected=presets.filter(item=>directorOptions.presets.includes(item.id))
    if(directorOptions.shuffle)selected.sort(()=>Math.random()-.5)
    lastTitleScene.current=0;lastTitleStage.current='opening';setDirectorClock(0)
    liveDirector.current.clock=0
    world.current?.setDirector({enabled:true,...selectedOptions,presets:selected})
    world.current?.pauseDirector(false);setDirectorPaused(false);setDirectorSetup(false);setPanel(null);setDirectorUi(true)
  }
  function exitDirector(){world.current?.setDirector({enabled:false});world.current?.setShowcase(showcase);liveDirector.current={...liveDirector.current,enabled:false,paused:false};setDirectorUi(false);setDirectorSetup(false);setDirectorPaused(false);setPanel(null)}
  function wakeDirectorControls(){
    if(!directorUi)return
    document.body.classList.add('director-awake');clearTimeout(directorHideTimer.current)
    directorHideTimer.current=setTimeout(()=>document.body.classList.remove('director-awake'),3000)
  }
  useEffect(()=>{
    if(!directorUi)return
    document.body.classList.add('director-awake')
    directorHideTimer.current=setTimeout(()=>document.body.classList.remove('director-awake'),3000)
    const onKey=event=>{if(event.key==='Escape'&&!panel){exitDirector()}}
    const wake=()=>wakeDirectorControls()
    window.addEventListener('pointermove',wake);window.addEventListener('touchstart',wake);window.addEventListener('keydown',wake)
    window.addEventListener('keydown',onKey)
    return ()=>{window.removeEventListener('pointermove',wake);window.removeEventListener('touchstart',wake);window.removeEventListener('keydown',wake);window.removeEventListener('keydown',onKey);clearTimeout(directorHideTimer.current);document.body.classList.remove('director-awake')}
  },[directorUi,panel,showcase])
  const gestureLabel={idle:'静待星光',burst:'绽放',hover:'悬停',rotate:'旋转圣诞树',scroll:'滚动',click:'弹出照片',paused:'握拳暂停','burst-hold':'绽放','burst-release':'静待星光'}[status]
  return <div className={'app'+(directorUi?' is-director':'')+(directorUi&&directorPaused?' is-director-paused':'')+(status==='photo-open'?' is-photo-open':'')} data-lite={lite} onPointerMove={wakeDirectorControls} onPointerDownCapture={event=>{
    if(!event.target.closest('[data-sound-toggle]'))sound.unlock()
  }}>
    <audio ref={sound.element} src={defaultTrack} crossOrigin="anonymous" preload="auto" loop muted={silentMode}/>
      <div className="world" ref={view}>
        {directorUi&&directorOptions.style==='极光造树'&&directorOptions.codePanel!==false&&<output className="film-code-panel" aria-label="影片代码运行进度"/>}
      </div>
      <div className={'photo-navigation'+(status==='photo-open'?' is-open':'')} aria-label="照片切换"><button aria-label="上一张照片" onClick={()=>world.current?.photoStep(-1)}>‹</button><button aria-label="下一张照片" onClick={()=>world.current?.photoStep(1)}>›</button></div>
    {revealing&&<>
      <div className="scene-shade" aria-hidden="true"/>
      <header className="topbar">
        <div className="brand"><div className="brand-icon"><Snowflake size={23} strokeWidth={1.35}/></div><span>Aurora <em>Noël</em></span></div>
        <div className="header-actions">
          <div className="status" data-active={status!=='idle'} aria-live="polite">
            <span className="status-dot"/><span>{mode==='tree'?'圣诞树':'星光漂浮'}</span><i/><span>{gestureLabel}</span>{lite&&<small>LITE</small>}
          </div>
          <button type="button" className="icon-button music-toggle" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'}
            title={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle} aria-pressed={sound.playing}>
            {sound.playing?<Pause size={17}/>:<Music2 size={19}/>}
          </button>
        </div>
      </header>
      <main className="hero">
        <div className="hero-copy">
          {giftState==='loading'&&<p className="gift-badge">正在加载好友的祝福…</p>}
          {giftState==='error'&&<p className="gift-badge is-error">分享链接已失效或不存在</p>}
          {giftState==='expired'&&<p className="gift-badge is-error">这份分享已过期</p>}
          {giftActive&&<p className="gift-badge"><Gift size={13}/>来自 {gift.name||'朋友'} 的圣诞分享</p>}
          <h1 lang="en">Merry <em>Christmas</em></h1>
          <p className={'hero-wish'+(displayName?' is-personal':'')}>
            {displayName?<><strong>{displayName}</strong>，{displayMessage}</>:displayMessage}
          </p>
          <div className="hero-actions">
            <Countdown/>
            {giftActive
              ?<button type="button" className="name-button" onClick={()=>location.assign(location.pathname)}>
                <Gift size={13}/>我也要做一棵<ArrowUpRight size={12} className="name-arrow"/>
              </button>
              :<button type="button" className="name-button" onClick={()=>setPanel('name')}>
                <PenLine size={13}/>{name?'编辑祝福':'定制祝福'}<ArrowUpRight size={12} className="name-arrow"/>
              </button>}
          </div>
        </div>
      </main>
      {directorUi&&!(directorUi&&directorOptions.style==='极光造树')&&directorTimeline.stage==='playing'&&<section className={'film-title film-title-'+directorOptions.style} style={{'--scene-duration':`${filmSceneSeconds/titlePace}s`}} aria-live="polite" key={directorTimeline.sceneIndex}>
        <p>Aurora Noël <span>·</span> {['雪夜初临','星光漫游','炉火团圆','许愿时刻','圣诞清晨'][directorTimeline.sceneIndex%5]}</p>
        {directorOptions.showName!==false&&<><h2 className="film-script">{displayName||'今夜有你'}</h2><div className="film-wish">{displayMessage}</div></>}
      </section>}
      <nav className="dock" aria-label="场景工具">
        <button className="director-button" onClick={()=>{setDirectorSetup(true);setPanel('director')}}><Clapperboard size={20}/><span>氛围大片</span></button>
        <button className="export-button" onClick={()=>{if(directorUi)setExportOptions(value=>({...value,content:'film'}));setPanel('export')}}><Film size={20}/><span>导出视频</span></button>
        <button onClick={()=>setPanel('settings')}><Settings2 size={20}/><span>圣诞布置</span></button>
        <button onClick={()=>setPanel('gallery')}><Images size={20}/><span>回忆相册</span></button>
        <button onClick={toggleHand} aria-pressed={tracking} data-camera={cameraStatus}>
          <Hand size={20}/><span>手势控制</span>
        </button>
      </nav>
      {directorUi&&<div className="director-controls" onPointerMove={wakeDirectorControls}>
        <button onClick={()=>{setDirectorPaused(value=>{liveDirector.current.paused=!value;return !value});world.current?.pauseDirector(!directorPaused)}}>{directorPaused?'继续':'暂停'}</button>
        <button onClick={()=>seekDirector(-1)}><ChevronLeft size={15}/>上一幕</button>
        <button onClick={()=>seekDirector(1)}><ChevronRight size={15}/>下一幕</button>
        <label>节奏<select value={directorOptions.pace} onChange={event=>{const next={...directorOptions,pace:event.target.value};setDirectorOptions(next);liveDirector.current.options=next;world.current?.setDirector({pace:next.pace})}}>{[['slow','慢'],['normal','标准'],['fast','快'],['extreme','极快']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <button onClick={()=>setPanel('director')}>设置</button><button className="director-exit" onClick={exitDirector}><Square size={14}/>退出</button>
        <button className="director-export" onClick={()=>{setExportOptions(value=>({...value,content:'film'}));setPanel('export')}}><Film size={14}/>导出视频</button>
      </div>}
      <footer className="footer">
        <div className="quick-hints">
          <span><Mouse size={15}/><span className="mouse-text">左键拖动旋转 · 长按绽放 · 滚轮缩放</span><span className="touch-text">拖动旋转 · 双指缩放</span></span>
          <i/>
          <button type="button" className="burst-hold" aria-pressed={burstHeld} onPointerDown={burstControl.pointerDown} onPointerUp={burstControl.pointerUp} onPointerCancel={burstControl.cancel} onLostPointerCapture={burstControl.cancel} onPointerLeave={burstControl.pointerLeave} onKeyDown={burstControl.keyDown} onKeyUp={burstControl.keyUp} onBlur={burstControl.cancel}><Sparkles size={15}/>{burstHeld?'正在绽放 · 松开收起':'按住绽放'}</button>
          <i/>
          <span><Hand size={15}/>捏合弹出照片 · 张掌左右旋转 · 上下滚动 · 握拳暂停</span>
        </div>
        <button className="help-button" onClick={()=>setPanel('help')}><CircleHelp size={17}/><span>操作指南</span></button>
      </footer>
      {tracking&&<HandController currentHand={hand} onStatus={setCameraStatus}/>}
      {error&&<div className="world-error" role="alert"><Aperture size={21}/> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a></div>}
      {panel&&<Panel key={panel} kind={panel} close={()=>setPanel(null)}>
        {panel==='settings'&&<Settings settings={settings} setSettings={setSettings} mode={mode} setMode={setMode} sound={sound} floatTree={floatTree} setFloatTree={setFloatTree} showcase={showcase} setShowcase={setShowcase} frameStyle={frameStyle} setFrameStyle={setFrameStyle}/>}
        {panel==='gallery'&&<Gallery items={photos} upload={uploadPhotos} remove={deletePhoto} adjust={adjustPhoto} notice={notice} readOnly={giftActive}/>}
        {panel==='export'&&<ExportPanel options={exportOptions} setOptions={setExportOptions} exporting={exporting} progress={exportProgress} notice={exportNotice} start={startExport} cancel={cancelExport} directorOptions={directorOptions} setDirectorOptions={updateDirectorOptions} photoCount={photos.length} fallback={exportFallback} onSaveFallback={saveExportFallback}/>}
        {panel==='director'&&<DirectorSetup options={directorOptions} onChange={updateDirectorOptions} onClose={()=>{setPanel(null);if(directorSetup)setDirectorSetup(false);if(directorUi)setDirectorPaused(false)}} onStart={startDirector}/> }
        {panel==='name'&&<BlessingForm name={name} message={message} photos={uploads} removed={removed} audioFile={sound.file} audioTitle={sound.title} onSave={saveBlessing} onClose={()=>setPanel(null)} staticOnly={staticOnly}/>}
        {panel==='help'&&<Help/>}
      </Panel>}
    </>}
    {intro&&<Intro name={displayName} message={displayMessage} blocked={sound.blocked} onUnlock={sound.unlock} onReveal={()=>setRevealing(true)} onFinish={()=>setIntro(false)}/>}
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)
