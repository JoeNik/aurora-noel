import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeSky } from './sky'
import { random } from './random'
import { makeTree, startY } from './tree'
import { makeGallery } from './gallery'
import { advanceFilmClock, filmTimeline, seekFilmClock } from './film-timeline'
import { makeStarlace } from './starlace'
import { createRenderCapture } from './export-session'
import { auroraFilmState } from './film-aurora'
import { makeFilmCodePanel } from './film-code-panel'
import { filmDirection } from './film-direction'
import { makeFilmAtmosphere } from './film-atmosphere'
import { createHandInteraction } from './hand-interaction'
import { createPointerBurstHold } from './burst-control'

const TAU=Math.PI*2
const fit=(a,b,speed,dt)=>T.MathUtils.damp(a,b,speed,dt)

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky=sky
    this.scene=scene
    this.camera=camera
    this.needsSwap=false
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen?null:readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene,this.sky.camera)
    renderer.clearDepth()
    renderer.render(this.scene,this.camera)
  }
}

function ground() {
  const group=new T.Group()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const gradient=ctx.createRadialGradient(128,128,10,128,128,128)
  gradient.addColorStop(0,'rgba(255,172,85,.49)')
  gradient.addColorStop(.22,'rgba(219,140,75,.36)')
  gradient.addColorStop(.49,'rgba(144,103,78,.28)')
  gradient.addColorStop(.73,'rgba(114,103,92,.1)')
  gradient.addColorStop(1,'rgba(20,20,20,0)')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,256,256)
  const rng=random(1818)
  for(let i=0;i<4300;i++){
    const a=rng()*TAU,r=Math.sqrt(rng())*124,s=.2+rng()*1.75
    ctx.fillStyle=i%5?'rgba(255,224,163,'+((1-r/124)*.29)+')':'rgba(10,25,46,'+((1-r/124)*.24)+')'
    ctx.fillRect(128+Math.cos(a)*r,128+Math.sin(a)*r,s,s*.83)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const glow=new T.Mesh(new T.PlaneGeometry(26,22),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
  glow.rotation.x=-Math.PI/2
  glow.position.y=startY-.42
  glow.renderOrder=-4
  group.add(glow)
  const ringMaterial=new T.MeshBasicMaterial({color:'#ebb278',transparent:true,opacity:.22,depthWrite:false,toneMapped:false,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(6.51,6.55,128),ringMaterial)
  ring.rotation.x=-Math.PI/2
  ring.position.y=startY-.405
  ring.renderOrder=-3
  group.add(ring)
  return { group,ringMaterial }
}

const snowVertex=`
  uniform float time; uniform float filmTime; uniform float pixels; uniform float film; uniform float rate;
  attribute float seed; attribute float size;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    float motionTime=mix(time,filmTime,film);
    p.y=mod(p.y-motionTime*(.36+seed*.77)*(1.-film*.48)*rate+32.,28.)-10.;
    p.x+=sin(motionTime*.5+seed*37.+p.y*.32)*(.38+seed*.5);
    p.z+=cos(motionTime*.39+seed*41.)*.53;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vAlpha=smoothstep(3.,11.,-mv.z)*(.24+seed*.61)*smoothstep(-9.5,-6.,p.y);
    gl_PointSize=clamp(size*pixels*(38.+film*8.)/max(2.,-mv.z),1.,14.);
    gl_Position=projectionMatrix*mv;
  }
`
const snowFragment=`
  varying float vAlpha;
  void main(){
    float r=length(gl_PointCoord-.5);
    float a=(1.-smoothstep(.07,.48,r))*vAlpha;
    if(a<.018)discard;
    gl_FragColor=vec4(.63,.81,1.,a);
    #include <colorspace_fragment>
  }
`

function snowfall(lite) {
  const rng=random(4817), points=[], sizes=[], seeds=[]
  for(let i=0;i<(lite?520:1900);i++){
    const angle=rng()*TAU,r=Math.sqrt(rng())*30
    points.push(Math.cos(angle)*r,rng()*28,Math.sin(angle)*r)
    sizes.push(.85+Math.pow(rng(),4)*4.3)
    seeds.push(rng())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
  geo.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const snow=new T.Points(geo,new T.ShaderMaterial({ uniforms:{time:{value:0},filmTime:{value:0},pixels:{value:1},film:{value:0},rate:{value:1}},
    vertexShader:snowVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false,toneMapped:false }))
  snow.frustumCulled=false
  return snow
}

  const magicVertex=`uniform float time; attribute float seed; attribute float size; varying float alpha; varying float warmth; varying float depthFade; void main(){float t=time*.22+seed*6.28318;float rise=mod(seed*17.+time*.34,13.);vec3 p=position;p.y=rise-5.;float angle=t+rise*.82;p.x+=sin(angle)*(.42+rise*.08);p.z+=cos(angle)*(.42+rise*.08);p.x+=sin(time*.16+seed*91.)*.34;vec4 mv=modelViewMatrix*vec4(p,1.);alpha=.32+.46*(.5+.5*sin(time*1.8+seed*43.));warmth=.5+.5*sin(seed*61.+time*.7);depthFade=smoothstep(2.,9.,-mv.z);gl_PointSize=clamp(size*38./max(2.,-mv.z),1.,15.);gl_Position=projectionMatrix*mv;}`
const magicFragment=`uniform float strength; varying float alpha; varying float warmth; varying float depthFade; void main(){float d=length(gl_PointCoord-.5);float a=(1.-smoothstep(.03,.5,d))*alpha*depthFade*strength;if(a<.025)discard;gl_FragColor=vec4(mix(vec3(.55,.83,1.),vec3(1.,.66,.30),warmth),a);}`
const trailVertex=`uniform float time;uniform float progress;attribute float seed;attribute float size;void main(){vec3 p=position;float a=seed*6.28318+time*1.5;float radius=(1.-progress)*(.16+.46*seed);p+=vec3(cos(a)*radius,sin(a*1.31)*radius*.7,sin(a)*radius);vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=clamp(size*36./max(2.,-mv.z),1.,14.);gl_Position=projectionMatrix*mv;}`
const trailFragment=`uniform float alpha;void main(){float d=length(gl_PointCoord-.5);float a=(1.-smoothstep(.02,.48,d))*alpha;if(a<.015)discard;float hot=1.-smoothstep(.02,.2,d);gl_FragColor=vec4(1.,mix(.34,.82,hot),mix(.16,.63,hot),a);}`
function magicDust(lite){
  const rng=random(7793),positions=[],seeds=[],sizes=[],count=lite?100:320
  for(let i=0;i<count;i++){const a=rng()*TAU,r=2.1+rng()*4.6;positions.push(Math.cos(a)*r,rng()*11-4.5,Math.sin(a)*r);seeds.push(rng());sizes.push(1.1+rng()*2.7)}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));geometry.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const material=new T.ShaderMaterial({uniforms:{time:{value:0},strength:{value:1}},vertexShader:magicVertex,fragmentShader:magicFragment,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const points=new T.Points(geometry,material);points.frustumCulled=false;return points
}

export function createWorld(element, options) {
  const { lite, config, hand, audio, onStatus, onDirectorClock }=options
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer=new T.WebGLRenderer({alpha:false,antialias:lite,powerPreference:'high-performance', preserveDrawingBuffer:true})
  renderer.autoClear=false
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  renderer.domElement.setAttribute('role','img')
  renderer.domElement.setAttribute('aria-label','极光与星雪中的三维圣诞树，拖动旋转，滚动缩放')
  element.append(renderer.domElement)
  const scene=new T.Scene()
  scene.fog=new T.Fog('#142b3b',37,72)
  const camera=new T.PerspectiveCamera(40,1,.3,150)
  camera.layers.enable(2);camera.layers.enable(3)
  const vignetteMaterial=new T.ShaderMaterial({uniforms:{amount:{value:0}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float amount;varying vec2 vUv;void main(){float radius=length((vUv-.5)*vec2(1.05,1.));float edge=smoothstep(.24,.72,radius);float alpha=amount*(.24+.52*edge);gl_FragColor=vec4(.008,.014,.027,alpha);}',transparent:true,depthTest:false,depthWrite:false,toneMapped:false})
  const tintTo=new T.Color(),tintBlend=new T.Color(),accentTo=new T.Color(),primaryTo=new T.Color(),starlacePrimary=new T.Color(),starlaceAccent=new T.Color()
  const filmWorldStart=new T.Vector3(),filmWorldEnd=new T.Vector3()
  const depthMaterial=new T.MeshDepthMaterial({depthPacking:T.BasicDepthPacking});depthMaterial.colorWrite=false
  const depthFadeMaterial=new T.ShaderMaterial({uniforms:{opacity:{value:1},time:{value:0}},vertexShader:'attribute vec2 path;varying vec2 vPath;void main(){vPath=path;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float opacity;uniform float time;varying vec2 vPath;void main(){float edge=pow(max(0.,1.-abs(vPath.y)),1.7);float head=fract(time*.095);float distance=abs(vPath.x-head);float chase=exp(-min(distance,1.-distance)*26.);float taper=smoothstep(0.,.04,vPath.x)*(1.-smoothstep(.96,1.,vPath.x));float alpha=edge*(.08+chase*.38)*taper*opacity;if(alpha<.004)discard;gl_FragColor=vec4(1.);}',colorWrite:false,side:T.DoubleSide})
  const vignette=new T.Mesh(new T.PlaneGeometry(2,2),vignetteMaterial)
  vignette.position.z=-1.5;vignette.renderOrder=20;vignette.layers.set(2);camera.add(vignette);scene.add(camera)
  const exportCanvas=document.createElement('canvas');exportCanvas.width=1920;exportCanvas.height=1080
  const exportContext=exportCanvas.getContext('2d'),exportTexture=new T.CanvasTexture(exportCanvas)
  exportTexture.colorSpace=T.SRGBColorSpace
  const exportMaterial=new T.MeshBasicMaterial({map:exportTexture,transparent:true,opacity:0,depthTest:false,depthWrite:false,toneMapped:false})
  const exportTitle=new T.Mesh(new T.PlaneGeometry(16,9),exportMaterial)
  exportTitle.position.set(0,0,-8);exportTitle.renderOrder=100;exportTitle.layers.set(2);camera.add(exportTitle)
  const filmCodePanel=makeFilmCodePanel()
  camera.add(filmCodePanel.root)
  let exportMood={active:false,elapsed:0,duration:0,name:'',message:''}
  let captureActive=false
  function fitExportTitle(){const height=16*Math.tan(T.MathUtils.degToRad(camera.fov/2));exportTitle.scale.set(camera.aspect*height/16,height/9,1)}
  let initialPosition=false
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableDamping=!reduce
  controls.dampingFactor=.085
  controls.minDistance=8
  controls.maxDistance=45
  controls.minPolarAngle=.55
  controls.maxPolarAngle=Math.PI*.55
  controls.target.set(0,.74,0)
  const sky=makeSky(lite)
  const tree=makeTree(lite,config)
  const gallery=makeGallery(reduce,renderer)
  const starlace=makeStarlace(lite,config)
  const filmAtmosphere=makeFilmAtmosphere({lite})
  scene.add(filmAtmosphere.root)
  if(typeof location!=='undefined'&&location.search.includes('debug'))window.__aurora={cards:()=>gallery.debugCards(camera),layout(){const layout=gallery.screenLayout(camera),star=new T.Vector3(0,8.15,0);tree.root.localToWorld(star);star.project(camera);layout.star=[(star.x*.5+.5)*renderer.domElement.clientWidth,(-star.y*.5+.5)*renderer.domElement.clientHeight];return layout},open:()=>gallery.isOpen(),setClock(value){directorClock=Math.max(0,Number(value)||0);director={...director,enabled:true,paused:true,style:director.style||'极光造树',photoSeconds:director.photoSeconds||4.5,sceneSeconds:director.sceneSeconds||12};gallery.setDirector(director);gallery.setFilm({active:false});tree.film({enabled:true,style:'极光造树'});onDirectorClock?.(directorClock)},getClock:()=>directorClock}
  tree.root.add(gallery.root)
  gallery.root.traverse(object=>object.layers.set(1))
  const snow=snowfall(lite)
  const magic=magicDust(lite)
  magic.position.set(0,.3,-3.8)
  const bokeh=magicDust(lite)
  bokeh.material.uniforms.time.value=0
  bokeh.position.set(0,0,-11)
  bokeh.scale.set(1.8,1.8,1)
  bokeh.visible=true
  const bokehSeeds=bokeh.geometry.attributes.seed.array,bokehPositions=bokeh.geometry.attributes.position.array
  const bokehBaseX=new Float32Array(bokehSeeds.length),bokehBaseY=new Float32Array(bokehSeeds.length)
  for(let i=0;i<bokehSeeds.length;i++){bokehBaseX[i]=bokehPositions[i*3];bokehBaseY[i]=bokehPositions[i*3+1]}
  const field=ground()
  scene.add(tree.root,starlace.root,snow,magic,bokeh,field.group)
  const trailCount=lite?90:260,trailGeometry=new T.BufferGeometry(),trailPositions=new Float32Array(trailCount*3),trailSeeds=new Float32Array(trailCount),trailSizes=new Float32Array(trailCount)
  const trailRng=random(30291)
  for(let i=0;i<trailCount;i++){trailSeeds[i]=trailRng();trailSizes[i]=1.1+trailRng()*2.8}
  trailGeometry.setAttribute('position',new T.BufferAttribute(trailPositions,3));trailGeometry.setAttribute('seed',new T.BufferAttribute(trailSeeds,1));trailGeometry.setAttribute('size',new T.BufferAttribute(trailSizes,1))
  const trailMaterial=new T.ShaderMaterial({uniforms:{time:{value:0},progress:{value:0},alpha:{value:0}},vertexShader:trailVertex,fragmentShader:trailFragment,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const trailPoints=new T.Points(trailGeometry,trailMaterial);trailPoints.frustumCulled=false;trailPoints.layers.set(0)
  const ribbonSegments=lite?180:420,ribbonGeometry=new T.BufferGeometry(),ribbonVertices=new Float32Array((ribbonSegments+1)*3)
  for(let i=0;i<=ribbonSegments;i++){
    const t=i/ribbonSegments,angle=t*TAU*3.2,radius=5.15*Math.pow(Math.max(0,1-t),.82)*(.85+.15*Math.min(1,t*10))*1.018
    ribbonVertices[i*3]=Math.cos(angle)*radius;ribbonVertices[i*3+1]=-5.5+13.1*t;ribbonVertices[i*3+2]=Math.sin(angle)*radius
  }
  ribbonGeometry.setAttribute('position',new T.BufferAttribute(ribbonVertices,3))
  const filmRibbonMaterial=new T.LineBasicMaterial({color:'#dfb86f',transparent:true,opacity:0,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const filmRibbon=new T.Line(ribbonGeometry,filmRibbonMaterial);filmRibbon.frustumCulled=false;filmRibbon.renderOrder=1
  tree.root.add(filmRibbon)
  camera.add(trailPoints,bokeh)
  bokeh.traverse(object=>object.layers.set(0))
  trailPoints.position.z=-8
  const openingComets=[]
  for(const color of ['#e8b45d','#c95268','#e1e8ef']){
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(58*3),3))
    const material=new T.LineBasicMaterial({color,transparent:true,opacity:0,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false})
    const line=new T.Line(geometry,material);line.frustumCulled=false;line.renderOrder=4;line.layers.set(0);line.position.z=-8;camera.add(line)
    const headMaterial=new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
    const head=new T.Mesh(new T.CircleGeometry(.12,16),headMaterial);head.position.z=-7.95;head.renderOrder=5;head.layers.set(0);camera.add(head);line.userData.head=head
    openingComets.push({line,geometry,material,color,head})
  }
  const openingFlareMaterial=new T.ShaderMaterial({uniforms:{intensity:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float intensity;varying vec2 vUv;void main(){vec2 p=(vUv-.5)*2.;float core=exp(-dot(p,p)*22.);float streak=exp(-abs(p.x)*70.)*exp(-abs(p.y)*4.)+exp(-abs(p.y)*70.)*exp(-abs(p.x)*4.);float halo=exp(-dot(p,p)*3.);float a=(core*.9+streak*.24+halo*.12)*intensity;if(a<.008)discard;gl_FragColor=vec4(1.,.78,.48,a);}',transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const openingFlare=new T.Mesh(new T.PlaneGeometry(1,1),openingFlareMaterial);openingFlare.position.set(0,0,-7.9);openingFlare.scale.set(8,1.4,1);openingFlare.visible=false;openingFlare.renderOrder=5;openingFlare.layers.set(0);camera.add(openingFlare)
  const openingSparkCount=lite?180:520,openingSparkPositions=new Float32Array(openingSparkCount*3),openingSparkSeeds=new Float32Array(openingSparkCount),openingSparkRadii=new Float32Array(openingSparkCount)
  const openingRng=random(70621)
  for(let i=0;i<openingSparkCount;i++){openingSparkSeeds[i]=openingRng();openingSparkRadii[i]=.18+Math.sqrt(openingRng())*3.2}
  const openingSparkGeometry=new T.BufferGeometry();openingSparkGeometry.setAttribute('position',new T.BufferAttribute(openingSparkPositions,3))
  const openingSparkMaterial=new T.PointsMaterial({color:'#f7d99a',size:.045,transparent:true,opacity:0,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false,sizeAttenuation:false})
  const openingSparks=new T.Points(openingSparkGeometry,openingSparkMaterial);openingSparks.frustumCulled=false;openingSparks.position.z=-7.8;openingSparks.renderOrder=4;openingSparks.layers.set(0);camera.add(openingSparks)
  scene.add(new T.HemisphereLight('#b0e2f4','#323b36',1.23))
  const cool=new T.DirectionalLight('#a0dfff',1.68)
  cool.position.set(-8,6,-6)
  const warm=new T.DirectionalLight('#ffe1a6',2.1)
  warm.position.set(6,5,9)
  const rim=new T.DirectionalLight('#69cba3',1.02)
  const baseWarm=warm.intensity,baseRim=rim.intensity
  rim.position.set(-6,3,7)
  cool.color.set(config.accent);warm.color.set(config.primary);rim.color.set(config.primary)
  for(const light of [scene.children.find(object=>object.isHemisphereLight),cool,warm,rim])light?.layers.enable(1)
  sky.setTint(config.sky??'#ffffff')
  scene.add(cool,warm,rim)
  const generator=new T.PMREMGenerator(renderer)
  const studio=new RoomEnvironment()
  const environment=generator.fromScene(studio,.032)
  scene.environment=environment.texture
  scene.environmentIntensity=.39
  studio.dispose()
  generator.dispose()
  const worldPass=new WorldPass(sky,scene,camera)
  const composer=lite?null:new EffectComposer(renderer)
  const bloom=lite?null:new UnrealBloomPass(new T.Vector2(1,1),.27,.48,.64)
  const output=lite?null:new OutputPass()
  if(composer) {
    composer.addPass(worldPass)
    composer.addPass(bloom)
    composer.addPass(output)
  }
  let mode='tree',floatTree=true,activeConfig=config,showcase={enabled:false,speed:.18,seconds:4},director={enabled:false},directorClock=0,lastHeroSlot=-1,lastDirectorPreset=-1,directorBurst=0,frameId=0,prev=null,time=0,spread=0,floating=0,level=0,pixels=1,burstWidth=1,burstSpin=0,status='',disposed=false,filmOpeningTime=0
  const directorOrder=[]
  const cameraTo=new T.Vector3(),targetTo=new T.Vector3()
  const gentleTargets=[[0,3.8,47],[5,4.7,46],[-5,3.4,46],[0,7,45],[0,2.5,46]],classicTargets=[[0,4,47],[8,4.7,46],[0,7,45],[-8,3.8,46],[0,2.5,47]],productTargets=[[0,4,47],[2,3.8,46],[-2,3.5,46],[0,5.5,46],[0,3,47]],fastTargets=[[0,3.8,46],[7,5,46],[-7,3.4,46],[0,7,45],[0,2.5,46]],dreamTargets=[[0,6,48],[7,8,47],[-7,5,46],[0,10,46],[0,4,48]]
  const directorRestore={position:new T.Vector3(),target:new T.Vector3(),valid:false}
  let interactionPause=0, pointerDownAt=null, pointerDownTime=0, pointerCard=null, dragged=false, pauseBeforeDirector=false,modeBeforeDirector='tree'
  const handInteraction=createHandInteraction()
  let burstStyle=0,burstGesture='idle',burstHeld=false
  let photoTimerId=null,photoLastPinchAt=0
  const pointerBurst=createPointerBurstHold(value=>{burstHeld=value},{delay:260})
  const mouse={x:0,y:0,active:false,pinch:false}
  let activePointer=null
  const surface=renderer.domElement
  function coordinates(event) {
    const rect=surface.getBoundingClientRect()
    if(!rect.width || !rect.height)return
    const x=(event.clientX-rect.left)/rect.width*2-1
    const y=1-(event.clientY-rect.top)/rect.height*2
    mouse.x=x;mouse.y=y
    if(activePointer!==null && pointerDownAt && Math.hypot(event.clientX-pointerDownAt.x,event.clientY-pointerDownAt.y)>=6)dragged=true
    mouse.active=event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom
  }
  const down=event=>{
    if(director.enabled || event.button!==0 || activePointer!==null)return
    pointerBurst.down(event)
    activePointer=event.pointerId
    coordinates(event)
    pointerDownAt={x:event.clientX,y:event.clientY};pointerDownTime=performance.now();pointerCard=gallery.hitAt(camera,mouse.x,mouse.y);dragged=false
  }
  const up=event=>{
    if(event.pointerId!==activePointer)return
    const longPress=pointerBurst.up(event)
    activePointer=null
    coordinates(event)
    if(dragged)interactionPause=3
    else if(event.type!=='pointercancel'&&!longPress&&pointerDownAt&&performance.now()-pointerDownTime<400&&pointerCard===gallery.hitAt(camera,mouse.x,mouse.y)){interactionPause=3;gallery.tap(camera,mouse.x,mouse.y)}
    pointerDownAt=null;pointerCard=null;dragged=false
    if(event.pointerType==='touch' || event.type==='pointercancel')mouse.active=false
  }
  const leave=()=>{ mouse.active=false }
  const setBurst=value=>{burstHeld=Boolean(value)}
  const blur=()=>{ pointerBurst.cancel();activePointer=null; mouse.active=false; burstHeld=false }
  const keyboard=event=>{
    if(event.key==='Escape'&&gallery.isOpen()){gallery.close();return}
    if(gallery.isOpen()&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){event.preventDefault();gallery.step(event.key==='ArrowLeft'?-1:1)}
  }
  surface.addEventListener('pointermove',coordinates)
  surface.addEventListener('pointerleave',leave)
  surface.addEventListener('pointerdown',down)
  const wheel=()=>{interactionPause=3}
  surface.addEventListener('wheel',wheel,{passive:true})
  window.addEventListener('pointerup',up)
  window.addEventListener('pointercancel',up)
  window.addEventListener('blur',blur)
  window.addEventListener('keydown',keyboard)
  function resize() {
    if(captureActive)return
    const w=element.clientWidth,h=element.clientHeight
    if(!w||!h)return
    const mobile=w<760, ratio=w/h
    burstWidth=T.MathUtils.clamp(ratio*.81,.43,1)
    pixels=Math.min(lite?1:1.45,window.devicePixelRatio||1)
    renderer.setPixelRatio(pixels)
    renderer.setSize(w,h,false)
    if(composer){composer.setPixelRatio(pixels);composer.setSize(w,h)}
    sky.resize(w,h)
    camera.aspect=ratio
    scene.fog.near=mobile?45:37
    if(!initialPosition) {
      camera.position.set(0,3.45,mobile?Math.min(44,Math.max(40,19.7/ratio)):29.5)
      camera.lookAt(controls.target)
      initialPosition=true
    }
    if(director.enabled)camera.clearViewOffset()
    else camera.setViewOffset(w,h,mobile?0:-w*.083,mobile?h*.095:-h*.005,w,h)
    camera.updateProjectionMatrix()
    fitExportTitle()
    controls.update()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(element)
  resize()

  function tick(now) {
    if(disposed)return
    frameId=requestAnimationFrame(tick)
    const elapsedDt=prev===null?1/60:Math.max(0,(now-prev)/1000)
    const wallDt=Math.min(.14,elapsedDt)
    prev=now
    const visualPaused=director.enabled&&director.paused
    const dt=visualPaused?0:wallDt
    if(!reduce&&!director.enabled)time+=dt
    if(director.enabled){
      directorClock=advanceFilmClock(directorClock,captureActive?elapsedDt:wallDt,director)
      onDirectorClock?.(directorClock)
    }
    const visualTime=director.enabled?directorClock:time
    const auroraFilm=director.enabled&&director.style==='极光造树'
    const direction=director.enabled&&!auroraFilm?filmDirection(director.style,directorClock,{...director,reduce}):null
    filmAtmosphere.frame(direction?.scene,{active:director.enabled&&!auroraFilm,reduce})
    const showAuroraCode=auroraFilm&&director.codePanel!==false
    const auroraState=auroraFilm?auroraFilmState(directorClock,director):{buildProgress:1,bloom:0}
    filmCodePanel.frame({active:showAuroraCode,time:directorClock,aspect:camera.aspect,fov:camera.fov,state:auroraState})
    const codeMirror=element.querySelector('.film-code-panel')
    if(codeMirror&&auroraFilm){codeMirror.dataset.stage=auroraState.codeStage;codeMirror.textContent=`极光造树：${auroraState.codeStage==='build'?`树体生成 ${Math.round(auroraState.buildProgress*100)}%`:auroraState.codeStage==='orbit'?'镜头环绕，粒子铺散':`第 ${auroraState.photoIndex+1} 张照片，弹出并回到原位`}`}
    if(exportMood.active){
      exportMood.elapsed+=visualPaused?0:captureActive?elapsedDt:dt
      const edge=Math.min(3.6,exportMood.duration*.28),openingDuration=edge*.58,closingStart=exportMood.duration-edge
      const opening=exportMood.elapsed<edge,closing=exportMood.elapsed>=closingStart
      const openingIn=T.MathUtils.smoothstep(exportMood.elapsed/Math.max(.1,openingDuration),0,1)
      const openingOut=1-T.MathUtils.smoothstep((exportMood.elapsed-openingDuration)/Math.max(.1,edge-openingDuration),0,1)
      const closingIn=T.MathUtils.smoothstep((exportMood.elapsed-closingStart)/Math.max(.1,edge*.68),0,1)
      exportMaterial.opacity=opening?openingIn*openingOut:closing?closingIn:0
      if(opening||closing){
        const fade=opening?openingIn:closingIn,ctx=exportContext
        ctx.clearRect(0,0,exportCanvas.width,exportCanvas.height)
        const scale=exportCanvas.width/1920,centerX=exportCanvas.width/2,centerY=exportCanvas.height/2
        const wash=ctx.createRadialGradient(centerX,centerY,45*scale,centerX,centerY,740*scale)
        wash.addColorStop(0,'rgba(9,24,35,.10)');wash.addColorStop(.64,'rgba(5,18,29,.42)');wash.addColorStop(1,'rgba(3,10,19,.86)')
        ctx.fillStyle=wash;ctx.fillRect(0,0,exportCanvas.width,exportCanvas.height)
        ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.fillStyle='rgba(238,205,151,.92)';ctx.font=`500 ${27*scale}px Georgia,serif`;ctx.letterSpacing=`${8*scale}px`
        ctx.fillText(closing?'UNTIL THE NEXT CHRISTMAS':'AURORA NOËL',centerX,opening?328*scale:326*scale)
        ctx.fillStyle='#fff0d2';ctx.shadowColor='rgba(255,207,133,.52)';ctx.shadowBlur=26*fade
        ctx.font=`500 ${68*scale}px Georgia,serif`;ctx.letterSpacing=`${2*scale}px`;ctx.fillText(exportMood.name||'Merry Christmas',centerX,430*scale)
        ctx.shadowBlur=0;ctx.fillStyle='rgba(250,229,192,.9)';ctx.font=`400 ${25*scale}px Georgia,serif`;ctx.letterSpacing=`${scale}px`
        ctx.fillText(exportMood.message||'愿今夜的星光，落在你身旁。',centerX,492*scale)
        ctx.strokeStyle='rgba(232,190,122,.55)';ctx.lineWidth=scale;ctx.beginPath();ctx.moveTo(630*scale,548*scale);ctx.lineTo(970*scale,548*scale);ctx.stroke()
        exportTexture.needsUpdate=true
      }
      if(exportMood.elapsed>=exportMood.duration){exportMood.elapsed=exportMood.duration;exportMaterial.opacity=1}
    }
    if(director.enabled){
      filmOpeningTime=directorClock
      const timeline=filmTimeline(directorClock,{...director,photoCount:gallery.count()})
      const sceneSeconds=timeline.sceneSeconds,slot=timeline.sceneIndex,phase=timeline.scenePhase
      const presets=director.presets?.length?director.presets:[{settings:activeConfig}]
      if(directorOrder.length&&director.presets?.length!==directorOrder.length){directorOrder.length=0;for(let i=0;i<presets.length;i++)directorOrder.push(i)}
      const presetIndex=directorOrder.length?directorOrder[slot%directorOrder.length]%presets.length:slot%presets.length
      const nextIndex=directorOrder.length?directorOrder[(slot+1)%directorOrder.length]%presets.length:(slot+1)%presets.length
      const from=presets[presetIndex].settings
      const to=presets[nextIndex].settings
      if(slot!==lastDirectorPreset)lastDirectorPreset=slot
      const blend=T.MathUtils.smoothstep(phase,.12,.92)
      tintBlend.set(from.sky||'#ffffff').lerp(tintTo.set(to.sky||'#ffffff'),blend)
      sky.setTint(tintBlend);cool.color.set(from.accent).lerp(accentTo.set(to.accent),blend);warm.color.set(from.primary).lerp(primaryTo.set(to.primary),blend);rim.color.copy(warm.color)
      scene.fog.color.set('#142b3b').lerp(tintBlend,.32)
      const presetGlow=T.MathUtils.lerp(from.glow??.42,to.glow??.42,blend)
      if(bloom)bloom.strength=Math.min(.34,presetGlow*.42+.12)
      warm.intensity=baseWarm+.08;rim.intensity=baseRim+.06
      const style=director.style||'温柔慢镜'
      if(!auroraFilm&&direction?.scene){
        const palette=direction.scene.palette
        sky.setTint(palette.secondary)
        cool.color.set(palette.accent)
        warm.color.set(palette.primary)
        rim.color.set(palette.secondary)
      }
      if(auroraFilm){
        const angle=reduce?.22:auroraState.orbitAngle*.36
        const radius=Math.max(camera.aspect<.8?42:29,17.6/Math.max(.18,camera.aspect))
        camera.position.set(Math.sin(angle)*radius,3.6+Math.sin(directorClock*.25)*1.1,Math.cos(angle)*radius)
        const frameOffset=showAuroraCode?.24:0
        controls.target.set(Math.cos(angle)*frameOffset,1.25,-Math.sin(angle)*frameOffset)
        camera.lookAt(controls.target)
      }else{
        cameraTo.set(direction.camera.x,direction.camera.y,direction.camera.z)
        const distance=Math.hypot(cameraTo.x,cameraTo.z)
        const fittedDistance=Math.max(distance,18/Math.max(.18,camera.aspect))
        cameraTo.x*=fittedDistance/distance;cameraTo.z*=fittedDistance/distance
        camera.position.copy(cameraTo)
        controls.target.set(0,direction.camera.targetY,0)
        camera.lookAt(controls.target)
        camera.rotateZ(direction.camera.roll)
      }
      controls.autoRotate=false
      const nextMode=auroraFilm?'tree':style==='星河梦境'?'float':style==='经典环绕'?'tree':slot%2?'float':'tree'
      if(nextMode!==mode){mode=nextMode;directorBurst=.22}
      showcase.enabled=false
      showcase.seconds=timeline.photoSeconds
      const shotSlot=timeline.photoIndex,photoPhase=timeline.photoPhase
      const showPhoto=timeline.photosVisible&&(!auroraFilm||directorClock>=timeline.photoStart)&&Boolean(gallery.count())
      const photoIndex=shotSlot
      gallery.setFilm({active:showPhoto,index:photoIndex,phase:photoPhase,rhythm:direction?.photos,side:shotSlot%2===0?-1:1,style,photoCycle:timeline.photoCycle,entranceSeed:timeline.entranceSeed,entranceVariant:timeline.entranceVariant,entranceRoll:timeline.entranceRoll})
      tree.film({enabled:true,active:true,style,phase,clock:directorClock,filmPulse:direction?.particle.pulse||0,filmFloat:direction?.tree.float||0,filmTurn:direction?.tree.turn||0,filmRoll:direction?.tree.roll||0,filmSwell:direction?.particle.swell||0})
      bokeh.visible=style!=='星河梦境'
    }else{
      filmOpeningTime=0
      gallery.setFilm({active:false});tree.film({enabled:false,active:false});bokeh.visible=false
      if(!director.enabled&&showcase.enabled&&interactionPause<=0){controls.autoRotate=true;controls.autoRotateSpeed=showcase.speed}
      else controls.autoRotate=false
    }
    if(!director.enabled){warm.intensity=fit(warm.intensity,baseWarm,2,dt);rim.intensity=fit(rim.intensity,baseRim,2,dt)}
    if(interactionPause>0)interactionPause=Math.max(0,interactionPause-dt)
    const current=director.enabled?{present:false,tracked:false,gesture:'idle'}:hand.current
    const handTracked=Boolean(current.present&&current.tracked!==false)
    const handPaused=handTracked&&current.gesture==='fist'
    if(handPaused)controls.autoRotate=false
    if(!director.enabled)controls.update()
    const viewport={width:renderer.domElement?.clientWidth||element.clientWidth||1,height:renderer.domElement?.clientHeight||element.clientHeight||1}
    const layout=gallery.screenLayout?.(camera)||{photos:[]}
    const handTargets=(layout.photos||[]).map(photo=>{
      const [left,top,right,bottom]=photo.rect||[]
      if(![left,top,right,bottom].every(Number.isFinite))return null
      const width=Math.max(0,right-left),height=Math.max(0,bottom-top)
      if(!width||!height||photo.opacity<=.02)return null
      return {id:photo.id,x:(left+right)/(2*viewport.width),y:(top+bottom)/(2*viewport.height),width:width/viewport.width,height:height/viewport.height}
    }).filter(Boolean)
    const handState=handInteraction.update?handInteraction.update(current,now,handTargets,viewport):{targetId:null,pinchStep:false,rotation:0,rotating:false,mode:'idle',x:current.x??0,y:current.y??0}
    const handCursor=element.parentElement?.querySelector?.('.hand-cursor')
    if(handCursor){
      handCursor.style.display=handTracked&&handState.mode!=='fist'?'block':'none'
      handCursor.style.left=handState.x*100+'%'
      handCursor.style.top=handState.y*100+'%'
      handCursor.dataset.snap=handState.targetId!=null?'true':'false'
      handCursor.dataset.rotate=handState.rotating&&!handState.scrolling?'true':'false'
      handCursor.dataset.scroll=handState.scrolling?'true':'false'
      handCursor.dataset.rotation=handState.rotation.toFixed(3)
    }
    const handCanRotate=!director.enabled&&activePointer===null&&!gallery.isOpen()&&handTracked&&handState.mode==='open'
    const handRotation=handCanRotate?T.MathUtils.clamp(handState.rotation,-0.12,0.12):0
    const handCanScroll=!director.enabled&&activePointer===null&&handTracked&&handState.mode==='open'
    const handScroll=handCanScroll?(handState.scroll||0):0
    if(handScroll&&handCanScroll){
      interactionPause=3
      if(gallery.isOpen())gallery.step(handScroll)
      else{
        const factor=handScroll>0?.88:1.12
        cameraTo.copy(camera.position).sub(controls.target).multiplyScalar(factor)
        cameraTo.setLength(T.MathUtils.clamp(cameraTo.length(),controls.minDistance,controls.maxDistance))
        camera.position.copy(controls.target).add(cameraTo)
        controls.update()
      }
    }
    const handBurstActive=handTracked&&current.gesture==='open'&&activePointer===null&&!director.enabled&&!handState.scrolling
    const handPinchHold=handTracked&&current.gesture==='pinch'&&activePointer===null&&!director.enabled
    if(handBurstActive&&current.gesture!==burstGesture)burstStyle=1+Math.floor((Math.max(0,now)+Math.abs(current.palmX||0)*997)%3)
    if(handBurstActive)burstGesture=current.gesture
    else if(!handPinchHold)burstGesture='idle'
    if(director.enabled)burstHeld=false
    if(handState.pinchStep&&!director.enabled&&activePointer===null){
      interactionPause=3
      gallery.popNext?.()
    }
    const pinchingNow=handTracked&&(current.gesture==='pinch'||handState.mode==='pinch')||handState.pinchStep
    const openPhotoId=director.enabled?null:gallery.openedId?.()??null
    if(pinchingNow)photoLastPinchAt=now
    if(openPhotoId!=null){
      if(openPhotoId!==photoTimerId){photoTimerId=openPhotoId;photoLastPinchAt=now}
      else if(!pinchingNow&&now-photoLastPinchAt>=5000){gallery.close?.();photoTimerId=null}
    }else photoTimerId=null
    const control=handTracked && activePointer===null
      ? {x:handState.x*2-1,y:1-handState.y*2,active:handState.mode!=='fist',pinch:false,hand:true}
      : director.enabled?{x:0,y:0,active:false,pinch:false}:mouse
    directorBurst=Math.max(0,directorBurst-dt)
    const burst=(!director.enabled&&(burstHeld||handBurstActive)) || directorBurst>0
    if(!handPinchHold)spread=fit(spread,burst?1:0,burst?7.6:5.9,dt)
    else if(spread>.0005)spread=fit(spread,1,7.6,dt)
    if(director.enabled&&directorBurst>0)spread=Math.min(spread,.14)
    if((burst||handPinchHold) && spread>.999)spread=1
    if(!burst && !handPinchHold && spread<.0007)spread=0
    floating=fit(floating,mode==='float'?1:0,2.8,dt)
    level=fit(level,audio.current,6,dt)
    const treeYaw=tree.root.rotation.y
    // Let the scattered cloud and ornaments turn with the gently rotating tree, and widen their
    // footprint by the turn angle so the slab still reaches every screen edge at any yaw.
    if(!reduce&&!director.enabled&&spread>.001)burstSpin+=dt*.12*Math.min(1,spread)
    const cameraDistance=Math.hypot(camera.position.x-controls.target.x,camera.position.y-controls.target.y,camera.position.z-controls.target.z)
    const viewHalfHeight=cameraDistance*Math.tan(T.MathUtils.degToRad(camera.fov/2)),viewHalfWidth=viewHalfHeight*camera.aspect
    const burstTurn=Math.abs(Math.sin(burstSpin)),burstFlat=Math.abs(Math.cos(burstSpin))
    const burstReachXZ=Math.max(1,1.04*viewHalfWidth/Math.max(.01,(22*burstFlat+13*burstTurn)*burstWidth))
    const burstReachY=Math.max(1,1.04*viewHalfHeight/12.9)
    const burstGrow=Math.max(1,cameraDistance/29.6,burstReachXZ,burstReachY)
    const burstYaw=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z)+burstSpin-tree.root.rotation.y
    tree.frame({time:visualTime,dt,spread,burstWidth,floating,audio:level,pixels,reduce,floatTree,snow,filmTime:directorClock,burstStyle:handBurstActive||handPinchHold?burstStyle:0,buildProgress:auroraState.buildProgress,filmBloom:auroraState.bloom,filmPulse:direction?.particle.pulse||0,filmFloat:direction?.tree.float||0,filmTurn:direction?.tree.turn||0,filmRoll:direction?.tree.roll||0,filmSwell:direction?.particle.swell||0,burstReachXZ,burstReachY,burstGrow,burstYaw})
    if(handPaused)tree.root.rotation.y=treeYaw
    else{
      if(handRotation)tree.root.rotation.y=treeYaw+handRotation
      // Scattered particles keep a slow, atmospheric auto-rotation without stacking extra speed.
      if(!reduce&&!director.enabled&&spread>.001&&(floating>=.05||handRotation))tree.root.rotation.y+=dt*.12*Math.min(1,spread)
    }
    gallery.pauseShowcase(interactionPause>0||handPaused||(director.enabled&&director.paused))
    tree.topper.flare.lookAt(camera.position)
    snow.material.uniforms.time.value=visualTime
    snow.material.uniforms.filmTime.value=directorClock
    snow.material.uniforms.pixels.value=pixels
    snow.material.uniforms.film.value=director.enabled?1:0
    snow.material.uniforms.rate.value=director.enabled?.55:1
    magic.material.uniforms.time.value=visualTime
    magic.material.uniforms.strength.value=direction?.particle? .45+direction.particle.pulse*1.8:1
    bokeh.material.uniforms.time.value=director.enabled?directorClock:time
    if(bokeh.visible){
      for(let i=0;i<bokehSeeds.length;i++){
        const seed=bokehSeeds[i],phase=(director.enabled?directorClock:time)*(.08+seed*.11)+seed*TAU
        bokehPositions[i*3]=bokehBaseX[i]+Math.sin(phase)*.55
        bokehPositions[i*3+1]=bokehBaseY[i]+Math.cos(phase*.73)*.48
      }
      bokeh.geometry.attributes.position.needsUpdate=true
    }
    bokeh.material.uniforms.strength.value=direction?.particle? .12+Math.abs(direction.particle.drift)*1.8:director.enabled?.30:.13
    sky.uniforms.time.value=visualTime
    field.ringMaterial.opacity=.18+Math.sin(visualTime*.8)*.045
    gallery.setShowcase(showcase)
    const interaction=gallery.frame(camera,control,visualTime,dt,tree.root.rotation.y,{x:director.enabled&&camera.view?.enabled?camera.projectionMatrix.elements[8]:0,y:director.enabled&&camera.view?.enabled?camera.projectionMatrix.elements[9]:0})
    const lightTimeline=director.enabled?filmTimeline(directorClock,director):null
    starlace.frame({time:lightTimeline?.contentTime??visualTime,pixels,spread,floating,reduce,primaryColor:starlacePrimary.copy(warm.color),accentColor:starlaceAccent.copy(rim.color),treeScale:tree.root.children[0].scale.x,treeOffsetY:tree.root.children[0].position.y,treeRotationY:tree.root.rotation.y,treeVisible:tree.root.children[0].visible,cycleSeconds:lightTimeline?.sceneSeconds??18,filmOrbit:direction?.particle.orbit??null})
    const trailState=gallery.trailState()
    trailPoints.visible=trailState.active
    if(trailState.active){
      const filmTime=director.enabled?directorClock:time,progress=trailState.progress
      filmWorldStart.copy(trailState.start).project(camera);filmWorldEnd.copy(trailState.end).project(camera)
      const cameraPlaneHeight=8*Math.tan(T.MathUtils.degToRad(camera.fov/2)),cameraPlaneWidth=cameraPlaneHeight*camera.aspect
      const startX=T.MathUtils.clamp(Number.isFinite(filmWorldStart.x)?filmWorldStart.x:0,-1.4,1.4)*cameraPlaneWidth/2
      const startY=T.MathUtils.clamp(Number.isFinite(filmWorldStart.y)?filmWorldStart.y:0,-1.4,1.4)*cameraPlaneHeight/2
      const endX=T.MathUtils.clamp(Number.isFinite(filmWorldEnd.x)?filmWorldEnd.x:0,-1.4,1.4)*cameraPlaneWidth/2
      const endY=T.MathUtils.clamp(Number.isFinite(filmWorldEnd.y)?filmWorldEnd.y:0,-1.4,1.4)*cameraPlaneHeight/2
      for(let i=0;i<trailCount;i++){
        const seed=trailSeeds[i],offset=i/trailCount,phase=T.MathUtils.clamp(progress+(seed-.5)*.035,0,1)
        const angle=seed*TAU+filmTime*(1.3+seed),radius=.36+seed*.43
        const swirl=phase*(1-phase)*4
        const burstRadius=trailState.burst*.95
        trailPositions[i*3]=T.MathUtils.lerp(startX,endX,phase)+Math.cos(angle)*radius*(swirl+burstRadius)
        trailPositions[i*3+1]=T.MathUtils.lerp(startY,endY,phase)+Math.sin(angle*1.2)*radius*(swirl+burstRadius)+Math.sin(offset*TAU+filmTime*3)*.08
        trailPositions[i*3+2]=0
      }
      trailGeometry.attributes.position.needsUpdate=true
      trailMaterial.uniforms.time.value=filmTime;trailMaterial.uniforms.progress.value=trailState.progress
      trailMaterial.uniforms.alpha.value=Math.max(Math.sin(Math.PI*trailState.progress),trailState.burst)*.92*(direction?.particle? .72+direction.particle.burst:1)
      trailMaterial.uniforms.progress.value=trailState.returning?1-trailState.progress:trailState.progress
    }else trailMaterial.uniforms.alpha.value=0
    const openingProgress=T.MathUtils.smoothstep(filmOpeningTime,0,2.6)
    const gather=openingProgress
    const burstAmount=director.enabled?T.MathUtils.smoothstep(filmOpeningTime,.72,1.28)*(1-T.MathUtils.smoothstep(filmOpeningTime,1.48,2.1)):0
    const cameraHeight=16*Math.tan(T.MathUtils.degToRad(camera.fov/2)),cameraWidth=cameraHeight*camera.aspect
    openingComets.forEach((comet,index)=>{
      const array=comet.geometry.attributes.position.array,seed=index*TAU/3,startAngle=seed-Math.PI/2
      const arrival=1-gather
      const headX=Math.cos(startAngle+gather*1.65)*cameraWidth*.72*(1-gather)
      const headY=Math.sin(startAngle+gather*1.65)*cameraHeight*.66*(1-gather)
      for(let point=0;point<58;point++){
        const tail=point/57,angle=startAngle+(gather-tail*.19)*1.65
        const radius=(.06+tail*.72)*Math.max(.08,arrival)
        array[point*3]=Math.cos(angle)*cameraWidth*.72*arrival+Math.cos(angle-Math.PI/2)*radius
        array[point*3+1]=Math.sin(angle)*cameraHeight*.66*arrival+Math.sin(angle-Math.PI/2)*radius
        array[point*3+2]=0
      }
      comet.geometry.attributes.position.needsUpdate=true
      comet.material.opacity=filmOpeningTime<2.45?.88*(1-T.MathUtils.smoothstep(filmOpeningTime,1.82,2.55)):.0
      comet.line.visible=director.enabled&&filmOpeningTime<2.6
      comet.line.userData.head.position.set(headX,headY,-7.95)
      comet.line.userData.head.material.opacity=comet.material.opacity
      comet.line.userData.head.scale.setScalar(1+gather*1.8)
      comet.line.userData.head.visible=comet.line.visible
    })
    const ribbonTree=T.MathUtils.smoothstep(filmOpeningTime,1.1,2.9)*(1-T.MathUtils.smoothstep(filmOpeningTime,3.3,4.6))
    const ribbonFade=1-T.MathUtils.smoothstep(filmOpeningTime,3.5,4.6)
    const ribbonStyle=director.style||'温柔慢镜'
    const ribbonColor=ribbonStyle==='星河梦境'?'#c7a4ff':ribbonStyle==='产品橱窗'?'#e7d1a5':ribbonStyle==='动感快切'?'#f09a73':'#dfb86f'
    openingComets.forEach(({material,head})=>{material.color.set(ribbonColor);head.material.color.set(ribbonColor)})
    filmRibbon.material.color.set(ribbonColor)
    filmRibbon.visible=director.enabled&&ribbonTree>.005
    filmRibbon.material.opacity=.11*ribbonTree*ribbonFade
    openingFlare.visible=director.enabled&&burstAmount>.005
    openingFlare.scale.set(5.8,1.15,1)
    openingFlareMaterial.uniforms.intensity.value=burstAmount*.42
    openingSparkMaterial.opacity=burstAmount*.32
    for(let i=0;i<openingSparkCount;i++){
      const seed=openingSparkSeeds[i],angle=seed*TAU+filmOpeningTime*(.13+seed*.12),radius=openingSparkRadii[i]*burstAmount
      openingSparkPositions[i*3]=Math.cos(angle)*radius*cameraWidth/10
      openingSparkPositions[i*3+1]=Math.sin(angle)*radius*cameraHeight/10
      openingSparkPositions[i*3+2]=0
    }
    openingSparkGeometry.attributes.position.needsUpdate=true
    openingSparks.visible=director.enabled&&burstAmount>.01
    if(auroraFilm){
      filmRibbon.visible=false;openingFlare.visible=false;openingSparks.visible=false
      for(const comet of openingComets){comet.line.visible=false;comet.line.userData.head.visible=false}
      starlace.root.visible=auroraFilm&&(reduce||auroraState.buildProgress>=.999)
    }
    const next=handPaused?'paused':handState.scrolling?'scroll':handState.pinchStep?'click':handRotation?'rotate':burst?'burst':interaction.open?'photo-open':interaction.hovered?'hover':'idle'
    if(next!==status){status=next;onStatus(next);surface.style.cursor=interaction.hovered?'pointer':burst?'grabbing':'grab'}
    if(composer)composer.render(dt)
    else {worldPass.renderToScreen=true;worldPass.render(renderer,null,null)}
    vignetteMaterial.uniforms.amount.value=fit(vignetteMaterial.uniforms.amount.value,0,1.7,dt)
    const oldMask=camera.layers.mask,oldOverride=scene.overrideMaterial
    renderer.clearDepth();scene.overrideMaterial=depthMaterial;camera.layers.set(0);renderer.render(scene,camera)
    camera.layers.set(3);scene.overrideMaterial=null
    const ribbonMaterials=[]
    for(const strand of starlace.root.children)if(strand.isMesh){ribbonMaterials.push([strand,strand.material]);depthFadeMaterial.uniforms.opacity.value=strand.material.uniforms.opacity.value;depthFadeMaterial.uniforms.time.value=strand.material.uniforms.time.value;strand.material=depthFadeMaterial}
    renderer.render(scene,camera)
    for(const [strand,material] of ribbonMaterials)strand.material=material
    scene.overrideMaterial=oldOverride;camera.layers.set(1);renderer.render(scene,camera);camera.layers.set(2);renderer.render(scene,camera);camera.layers.mask=oldMask
  }
  frameId=requestAnimationFrame(tick)
  return {
    photos: gallery.update,
    setBurst,
    treeTopScreen(){const top=new T.Vector3(0,8.15,0);tree.root.localToWorld(top);top.project(camera);return {x:top.x,y:top.y}},
    captureSize(width,height){
      if(captureActive)throw new Error('A video capture is already active')
      const size=renderer.getSize(new T.Vector2())
      const capture=createRenderCapture({width:size.x,height:size.y,camera,controls,renderer,composer,bloom,sky,fitCamera(){pixels=renderer.getPixelRatio();vignette.scale.set(Math.tan(T.MathUtils.degToRad(camera.fov/2))*3*camera.aspect,Math.tan(T.MathUtils.degToRad(camera.fov/2))*3,1);camera.updateProjectionMatrix();fitExportTitle()}})
      captureActive=true
      let restore
      try{restore=capture(width,height)}catch(error){captureActive=false;throw error}
      let restored=false
      return ()=>{
        if(restored)return
        restored=true
        try{restore()}finally{
          captureActive=false;pixels=renderer.getPixelRatio()
          if(element.clientWidth!==size.x||element.clientHeight!==size.y)resize()
        }
      }
    },
    setExportMood(value){exportMood={...value,active:true,elapsed:0}},
    clearExportMood(){exportMood.active=false;exportMood.elapsed=0;exportMaterial.opacity=0;exportContext.clearRect(0,0,exportCanvas.width,exportCanvas.height);exportTexture.needsUpdate=true},
    setMode(next){ mode=next },
    config(next){activeConfig=next;tree.update(next);starlace.update(next);cool.color.set(next.accent);warm.color.set(next.primary);rim.color.set(next.primary);sky.setTint(next.sky??'#ffffff');if(bloom)bloom.strength=next.glow??.42;scene.fog.color.set('#142b3b').lerp(new T.Color(next.sky??'#142b3b'),.32)},
    setFloatTree(value){floatTree=value},
    setShowcase(value){showcase={...showcase,...value};gallery.setShowcase(showcase)},
    pauseShowcase(value){gallery.pauseShowcase(value)},
    setFrameStyle(value){gallery.setStyle(value)},
    closePhoto(){gallery.close()},
    photoStep(direction){gallery.step(direction)},
    setDirector(value){
      const entering=value.enabled===true&&!director.enabled
      const leaving=value.enabled===false&&director.enabled
      if(entering){
        pauseBeforeDirector=showcase.enabled;modeBeforeDirector=mode
        directorRestore.position.copy(camera.position);directorRestore.target.copy(controls.target);directorRestore.valid=true
        directorClock=0;lastHeroSlot=-1;lastDirectorPreset=-1
      }
      if(leaving){
        showcase.enabled=pauseBeforeDirector;mode=modeBeforeDirector;gallery.setShowcase(showcase);tree.update(activeConfig)
        cool.color.set(activeConfig.accent);warm.color.set(activeConfig.primary);rim.color.set(activeConfig.primary)
        warm.intensity=baseWarm;rim.intensity=baseRim;sky.setTint(activeConfig.sky??'#ffffff')
        if(bloom)bloom.strength=activeConfig.glow??.42
        scene.fog.color.set('#142b3b').lerp(new T.Color(activeConfig.sky??'#142b3b'),.32)
        if(directorRestore.valid){
          camera.position.copy(directorRestore.position);controls.target.copy(directorRestore.target)
          camera.lookAt(controls.target);controls.update();directorRestore.valid=false
        }
      }
      director={...director,...value}
      if(entering||value.presets!==undefined){
        directorOrder.length=0
        if(director.presets)for(let i=0;i<director.presets.length;i++)directorOrder.push(i)
      }
      controls.enabled=!director.enabled;gallery.setDirector(director)
      if(entering||leaving)resize()
    },
    pauseDirector(value){director={...director,paused:value};if(!value)lastHeroSlot=-1},
    getDirectorState(){
      const options={...director,presets:director.presets?.slice()}
      return {enabled:director.enabled,paused:Boolean(director.paused),clock:directorClock,options,presets:options.presets,order:directorOrder.slice(),lastHeroSlot,lastDirectorPreset,directorBurst,filmOpeningTime,spread,floating,level,controlsEnabled:controls.enabled,mode,showcase:{...showcase},pauseBeforeDirector,modeBeforeDirector,restore:{position:directorRestore.position.clone(),target:directorRestore.target.clone(),valid:directorRestore.valid}}
    },
    restoreDirectorState(state){
      director={...state.options,presets:state.presets?.slice()}
      directorClock=state.clock;directorOrder.splice(0,directorOrder.length,...state.order)
      lastHeroSlot=state.lastHeroSlot;lastDirectorPreset=state.lastDirectorPreset;directorBurst=state.directorBurst;filmOpeningTime=state.filmOpeningTime
      spread=state.spread;floating=state.floating;level=state.level;controls.enabled=state.controlsEnabled
      mode=state.mode;showcase={...state.showcase};pauseBeforeDirector=state.pauseBeforeDirector;modeBeforeDirector=state.modeBeforeDirector
      directorRestore.position.copy(state.restore.position);directorRestore.target.copy(state.restore.target);directorRestore.valid=state.restore.valid
      gallery.setDirector(director);gallery.setShowcase(showcase);onDirectorClock?.(directorClock)
    },
    restoreDirectorClock(clock){directorClock=Math.max(0,Number(clock)||0);onDirectorClock?.(directorClock)},
    nextDirector(){directorClock+=Math.max(.5,(Number(director.photoSeconds)||5)*(director.pace==='extreme'?.4:director.pace==='fast'?.72:director.pace==='slow'?1.35:1))},
    seekDirector(direction){directorClock=seekFilmClock(directorClock,direction,director);onDirectorClock?.(directorClock);return directorClock},
    dispose(){
      disposed=true
      cancelAnimationFrame(frameId)
      observer.disconnect()
      controls.dispose()
      surface.removeEventListener('pointermove',coordinates)
      surface.removeEventListener('pointerleave',leave)
      surface.removeEventListener('pointerdown',down)
      pointerBurst.cancel()
      surface.removeEventListener('wheel',wheel)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointercancel',up)
      window.removeEventListener('blur',blur)
      window.removeEventListener('keydown',keyboard)
      filmCodePanel.frame({active:false})
      filmCodePanel.dispose()
      filmAtmosphere.dispose()
      gallery.dispose()
      starlace.dispose()
      for(const comet of openingComets){comet.geometry.dispose();comet.material.dispose();comet.line.userData.head.geometry.dispose();comet.line.userData.head.material.dispose()}
      openingFlare.geometry.dispose();openingFlareMaterial.dispose()
      openingSparkGeometry.dispose();openingSparkMaterial.dispose()
      sky.dispose()
      exportTexture.dispose();exportMaterial.dispose();exportTitle.geometry.dispose()
      environment.dispose()
      scene.traverse(object=>{
        if(object.isInstancedMesh)object.dispose()
        object.geometry?.dispose()
        if(Array.isArray(object.material))object.material.forEach(material=>{material.map?.dispose();material.dispose()})
        else object.material?.map?.dispose()
        object.material?.dispose()
      })
    depthMaterial.dispose();depthFadeMaterial.dispose()
    trailGeometry.dispose();trailMaterial.dispose();ribbonGeometry.dispose();filmRibbonMaterial.dispose()
    bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
