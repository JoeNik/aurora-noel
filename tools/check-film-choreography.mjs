import assert from 'node:assert/strict'
import * as T from 'three'
import { filmPose, filmStyles, filmTitleRects, springAxis, springProgress } from '../src/film-choreography.js'

const viewports=[[390,844],[640,560],[1024,768],[1280,720],[1260,540],[800,450]]
const photoAspects=[.65,1,1.5,2.2,4]
const frames=240,epsilon=1e-7
const expectedCounts={
  '温柔慢镜':[1,1,1,1,1,1],
  '经典环绕':[1,1,2,3,2,2],
  '产品橱窗':[1,1,2,2,2,2],
  '动感快切':[1,1,2,2,2,1],
  '星河梦境':[1,1,2,3,2,2],
  '极光造树':[1,1,1,1,1,1],
}
const signatures=new Map()
let samples=0,pairs=0
const overlaps=(a,b,gap=.008)=>a[0]<b[2]+gap&&a[2]>b[0]-gap&&a[1]<b[3]+gap&&a[3]>b[1]-gap
const rectFromExport=([left,right,bottom,top])=>[left,bottom,right,top]
function projectFrame(pose,aspect,ratio,fov=58){
  const camera=new T.PerspectiveCamera(fov,aspect,.1,100)
  const viewHeight=2*pose.depth*Math.tan(T.MathUtils.degToRad(fov/2))
  const card=new T.Object3D();card.position.set(pose.x*viewHeight*aspect,pose.y*viewHeight,-pose.depth)
  card.rotation.y=pose.rotation;card.scale.setScalar(viewHeight*pose.size/1.12);card.updateMatrixWorld(true)
  const width=1.12*ratio*1.18+.20,height=1.12*1.30+.20,rect=[Infinity,Infinity,-Infinity,-Infinity]
  for(const x of [-width/2,width/2])for(const y of [-height/2,height/2])for(const z of [-.07,.07]){
    const point=new T.Vector3(x,y,z).applyMatrix4(card.matrixWorld).project(camera)
    rect[0]=Math.min(rect[0],point.x);rect[1]=Math.min(rect[1],point.y);rect[2]=Math.max(rect[2],point.x);rect[3]=Math.max(rect[3],point.y)
  }
  return rect
}
function check(style,slot,time,width,height,ratio,role,compositionHeight,previous){
  const aspect=width/height,heroAspect=photoAspects[0],pose=filmPose(style,slot,time,aspect,ratio,role,heroAspect,compositionHeight,photoAspects.length,{},photoAspects)
  const context=`${style} role ${role}, ${width}x${height}, photo ${ratio}, t=${time.toFixed(3)}, slot ${slot}`
  for(const field of ['x','y','size','depth','rotation','opacity','halfWidth','halfHeight'])assert(Number.isFinite(pose[field]),`${context}: non-finite ${field}`)
  assert(pose.size>0&&pose.depth>0&&pose.opacity>=0&&pose.opacity<=1,`${context}: invalid pose`)
  const rect=projectFrame(pose,aspect,ratio)
  assert(rect[0]>=-.98-epsilon&&rect[2]<=.98+epsilon&&rect[1]>=-.98-epsilon&&rect[3]<=.98+epsilon,`${context}: complete frame outside viewport: ${rect}`)
  assert(rect[1]>=-.72-epsilon,`${context}: frame enters bottom controls: ${rect}`)
  if(style!=='极光造树')for(const exported of filmTitleRects(aspect,width,height))assert(!overlaps(rect,rectFromExport(exported)),`${context}: frame overlaps title`)
  const crown=[-.26,aspect<.8?.44:.30,.26,.97]
  assert(!overlaps(rect,crown),`${context}: frame covers upper tree crown`)
  const minSize=Math.max(60/Math.min(1,ratio),96/Math.max(1,ratio))/height
  assert(pose.size>=minSize-epsilon,`${context}: image below 60/96px edges (${pose.size*height*Math.min(1,ratio)}/${pose.size*height*Math.max(1,ratio)}px)`)
  if(previous){assert(Math.hypot(pose.x-previous.x,pose.y-previous.y)<.04,`${context}: position discontinuity`);assert(Math.abs(pose.rotation-previous.rotation)<.04,`${context}: rotation discontinuity`)}
  samples++;return {pose,rect}
}
for(const style of filmStyles){
  const trace=[]
  for(let viewport=0;viewport<viewports.length;viewport++){
    const [width,height]=viewports[viewport],aspect=width/height,heroAspect=photoAspects[0],first=filmPose(style,3,0,aspect,heroAspect,0,heroAspect,height,photoAspects.length,{},photoAspects)
    assert.equal(first.photos.length,expectedCounts[style][viewport],`${style}: responsive role count at ${aspect}`)
    assert.equal(first.count,first.photos.length,`${style}: count must equal active photos`)
    assert.deepEqual(first.photos,Array.from({length:first.count},(_,role)=>role),`${style}: role offsets must be stable`)
    const restOpacity=style==='极光造树'?1:0
    assert.equal(first.opacity,restOpacity,`${style}: entrance opacity matches branch/overlay mode`)
    assert.equal(filmPose(style,3,7.2,aspect,heroAspect,0,heroAspect,height,photoAspects.length,{},photoAspects).opacity,restOpacity,`${style}: exit returns to branch or transparent overlay`)
    for(const ratio of photoAspects){
      const previous=[]
      for(let frame=0;frame<=frames;frame++){
        const time=frame/frames*7.2,current=[]
        for(const role of first.photos){
          const checked=check(style,3,time,width,height,ratio,role,height,previous[role])
          assert.deepEqual(checked.pose.photos,first.photos,`${style}: real ratios changed the shared stage`)
          previous[role]=checked.pose;current.push(checked)
          if(viewport===3&&ratio===1&&role===0)trace.push(checked.pose)
        }
        for(let a=0;a<current.length;a++)for(let b=a+1;b<current.length;b++){
          assert(!overlaps(current[a].rect,current[b].rect),`${style}: roles ${a}/${b} overlap at ${aspect}, photo ${ratio}, frame ${frame}`);pairs++
        }
      }
    }
    for(const slot of [0,1,7])for(let frame=0;frame<=60;frame++){
      const time=frame/60*7.2
      for(let a=0;a<first.count;a++)for(let b=a+1;b<first.count;b++)for(const ratioA of photoAspects)for(const ratioB of photoAspects){
        const poseA=filmPose(style,slot,time,aspect,ratioA,a,heroAspect,height,photoAspects.length,{},photoAspects),poseB=filmPose(style,slot,time,aspect,ratioB,b,heroAspect,height,photoAspects.length,{},photoAspects)
        for(const fov of [40,58])assert(!overlaps(projectFrame(poseA,aspect,ratioA,fov),projectFrame(poseB,aspect,ratioB,fov)),`${style}: ${fov}° mixed ${ratioA}/${ratioB}, roles ${a}/${b} overlap at ${aspect}, frame ${frame}, slot ${slot}`);pairs++
      }
    }
  }
  signatures.set(style,trace)
}
for(let a=0;a<filmStyles.length;a++)for(let b=a+1;b<filmStyles.length;b++){
  const first=signatures.get(filmStyles[a]),second=signatures.get(filmStyles[b])
  assert.notEqual(first[0].kind,second[0].kind);assert.notEqual(first[0].entry,second[0].entry);assert.notEqual(first[0].signature,second[0].signature)
  const difference=first.reduce((sum,pose,index)=>sum+Math.hypot(pose.x-second[index].x,pose.y-second[index].y)+Math.abs(pose.rotation-second[index].rotation)+Math.abs(pose.depth-second[index].depth)*.01,0)/first.length
  assert(difference>.012,`${filmStyles[a]} / ${filmStyles[b]}: indistinguishable visual signatures`)
}
const showcase=[0,1].map(role=>filmPose('产品橱窗',3,3.6,16/9,1,role,1,720))
assert(Math.abs(showcase[0].y-showcase[1].y)<.04,'showcase remains an even two-card display')
const kinetic=[0,1,2,3].map(role=>filmPose('动感快切',3,3.6,16/9,1,role,1,720))
for(let role=1;role<kinetic.length;role++){assert(kinetic[role].x>kinetic[role-1].x&&kinetic[role].y<kinetic[role-1].y,'kinetic cards form a readable staggered sequence');assert(kinetic[role].rotation*kinetic[role-1].rotation<0,'kinetic cards alternate yaw')}
const constellation=[0,1,2].map(role=>filmPose('星河梦境',3,3.6,16/9,1,role,1,720))
assert(Math.max(...constellation.map(pose=>pose.depth))-Math.min(...constellation.map(pose=>pose.depth))>=2,'constellation requires visible depth hierarchy')
const spring=[];for(let frame=0;frame<=180;frame++)spring.push(springProgress(frame/180))
assert.equal(spring[0],0);assert.equal(spring.at(-1),1);assert(Math.max(...spring)>1.015&&Math.max(...spring)<1.09,'entrance overshoot remains gentle')
let velocity=0;for(let frame=1;frame<spring.length;frame++){const next=(spring[frame]-spring[frame-1])*180;assert(Math.abs(next-velocity)<.85,'spring velocity changes smoothly');velocity=next}
let coarse={position:0,velocity:0},fine={position:0,velocity:0};for(let frame=0;frame<30;frame++)coarse=springAxis(coarse.position,coarse.velocity,1,1/30);for(let frame=0;frame<60;frame++)fine=springAxis(fine.position,fine.velocity,1,1/60)
assert(Math.abs(coarse.position-fine.position)<1e-10&&Math.abs(coarse.velocity-fine.velocity)<1e-10,'spring is frame-rate independent')
let settled={position:0,velocity:0};for(let frame=0;frame<120;frame++)settled=springAxis(settled.position,settled.velocity,1,1/60)
assert(Math.abs(settled.position-1)<.002&&Math.abs(settled.velocity)<.02,'spring settles')
console.log(`film choreography verified: ${samples} full-frame samples; ${pairs} homogeneous / mixed-ratio pairs; 6 viewport ratios; 4 image ratios; complete projected frames; readable images; title / crown / controls clear`)
