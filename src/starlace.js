import * as T from 'three'
import { random } from './random.js'

const TAU = Math.PI * 2
const smooth = (value, from, to) => T.MathUtils.smoothstep(value, from, to)
const vertex = `
  uniform float time;
  uniform float pixels;
  attribute float seed;
  attribute float size;
  varying float vLight;
  varying float vTint;
  void main(){
    float pulse=pow(.5+.5*sin(time*(1.1+seed*1.7)+seed*91.),9.);
    vLight=.30+pulse*.70;
    vTint=seed;
    vec4 mv=modelViewMatrix*vec4(position,1.);
    gl_PointSize=clamp(size*pixels*39./max(2.,-mv.z),1.,15.);
    gl_Position=projectionMatrix*mv;
  }
`
const fragment = `
  uniform vec3 primary;
  uniform vec3 accent;
  uniform float opacity;
  varying float vLight;
  varying float vTint;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    float core=exp(-r*30.);
    float haze=exp(-r*6.5)*(1.-smoothstep(.5,1.,r));
    float rays=(exp(-abs(p.x)*48.-abs(p.y)*7.)+exp(-abs(p.y)*48.-abs(p.x)*7.))*step(.985,vTint);
    float alpha=(core*.8+haze*.42+rays*.18)*vLight*opacity;
    if(alpha<.008)discard;
    vec3 tint=mix(primary,accent,smoothstep(.72,1.,vTint)*.36);
    gl_FragColor=vec4(tint+core*vec3(.20,.15,.07),alpha);
    #include <colorspace_fragment>
  }
`
const ribbonVertex = `
  attribute vec2 path;
  varying vec2 vPath;
  void main(){vPath=path;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`
const ribbonFragment = `
  uniform float time;
  uniform vec3 primary;
  uniform vec3 accent;
  uniform float opacity;
  varying vec2 vPath;
  void main(){
    float edge=pow(max(0.,1.-abs(vPath.y)),1.7);
    float head=fract(time*.095);
    float distance=abs(vPath.x-head);
    float chase=exp(-min(distance,1.-distance)*26.);
    float taper=smoothstep(0.,.04,vPath.x)*(1.-smoothstep(.96,1.,vPath.x));
    float alpha=edge*(.08+chase*.38)*taper*opacity;
    if(alpha<.004)discard;
    gl_FragColor=vec4(mix(primary,accent,.14)+chase*.12,alpha);
    #include <colorspace_fragment>
  }
`

// One continuous path: a double helix opens into two tilted orbits, then gathers.
// Absolute-time sampling keeps pause, seek and export independent of render history.
function pathPoint(out, u, strand, time, orbit) {
  const angle=u*TAU*(3.25-2.25*orbit)+strand*Math.PI+time*.16
  const treeRadius=5.15*Math.pow(Math.max(0,1-u),.82)*1.07+.22
  const orbitRadius=7.1+(strand-.5)*.7+Math.sin(u*TAU*2)*.15
  const radius=T.MathUtils.lerp(treeRadius,orbitRadius,orbit)
  const treeY=-5.3+11.0*u
  const orbitY=.15+Math.sin(angle+strand*.75)*2.4+(strand-.5)*.8
  out.set(Math.cos(angle)*radius,T.MathUtils.lerp(treeY,orbitY,orbit),Math.sin(angle)*radius)
  return out
}

function dynamicGeometry(count) {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
  return geometry
}

export function makeStarlace(lite, config) {
  const root=new T.Group()
  root.name='starlace'
  const rng=random(84291),count=lite?640:1800,segments=lite?160:340
  const samples=Array.from({length:count},(_,index)=>({u:rng(),strand:index%2,angle:rng()*TAU,width:Math.pow(rng(),2)*.38,seed:rng(),size:1+rng()**4*5.2}))
  const primary={value:new T.Color()},accent={value:new T.Color()}
  const uniforms=()=>({time:{value:0},pixels:{value:1},opacity:{value:1},primary,accent})
  const materialOptions={transparent:true,blending:T.AdditiveBlending,depthTest:true,depthWrite:false,toneMapped:false}
  const geometry=dynamicGeometry(count)
  geometry.setAttribute('seed',new T.Float32BufferAttribute(samples.map(item=>item.seed),1))
  geometry.setAttribute('size',new T.Float32BufferAttribute(samples.map(item=>item.size),1))
  const dust=new T.Points(geometry,new T.ShaderMaterial({...materialOptions,uniforms:uniforms(),vertexShader:vertex,fragmentShader:fragment}))
  dust.frustumCulled=false
  root.add(dust)
  const ribbons=[0,1].map(strand=>{
    const geometry=dynamicGeometry((segments+1)*2),path=[],indices=[]
    for(let i=0;i<=segments;i++) {
      path.push(i/segments,-1,i/segments,1)
      if(i<segments){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2)}
    }
    geometry.setAttribute('path',new T.Float32BufferAttribute(path,2));geometry.setIndex(indices)
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({...materialOptions,side:T.DoubleSide,uniforms:uniforms(),vertexShader:ribbonVertex,fragmentShader:ribbonFragment}))
    mesh.frustumCulled=false;mesh.userData.strand=strand;mesh.layers.set(3);root.add(mesh)
    return mesh
  })
  const point=new T.Vector3(),next=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3(0,1,0)
  let lastTime=null,lastCycle=null,lastOrbit=null
  function update(settings) {
    primary.value.set(settings.primary||'#ffd98a')
    accent.value.set(settings.accent||'#b8444e')
  }
  function frame({time=0,pixels=1,spread=0,floating=0,reduce=false,primaryColor=null,accentColor=null,treeScale=1,treeOffsetY=0,treeRotationY=0,treeVisible=true,cycleSeconds=18,filmOrbit=null}) {
    const clock=reduce?2:Math.max(0,Number(time)||0),cycle=Math.max(2,Number(cycleSeconds)||18),phase=clock%cycle
    const orbit=reduce?0:Number.isFinite(filmOrbit)?T.MathUtils.clamp(Math.abs(filmOrbit)/.12,0,1):smooth(phase,cycle*.233,cycle*.433)*(1-smooth(phase,cycle*.667,cycle*.889))
    const opacity=(1-smooth(spread,0,.7))*(1-floating*.28)
    if(primaryColor)primary.value.copy(primaryColor)
    if(accentColor)accent.value.copy(accentColor)
    root.scale.setScalar(treeScale);root.position.set(0,treeOffsetY,0);root.rotation.y=treeRotationY
    root.visible=treeVisible&&opacity>.005
    for(const object of root.children){object.material.uniforms.time.value=clock;object.material.uniforms.pixels.value=pixels;object.material.uniforms.opacity.value=opacity}
    if(clock===lastTime&&cycle===lastCycle&&orbit===lastOrbit)return
    lastTime=clock;lastCycle=cycle;lastOrbit=orbit
    const positions=geometry.attributes.position.array
    samples.forEach((sample,index)=>{
      pathPoint(point,sample.u,sample.strand,clock,orbit)
      const swirl=sample.angle+clock*.28
      point.x+=Math.cos(swirl)*sample.width
      point.y+=Math.sin(swirl*1.3)*sample.width*.65
      point.z+=Math.sin(swirl)*sample.width
      point.toArray(positions,index*3)
    })
    geometry.attributes.position.needsUpdate=true
    for(const ribbon of ribbons) {
      const positions=ribbon.geometry.attributes.position.array,strand=ribbon.userData.strand
      for(let i=0;i<=segments;i++) {
        const u=i/segments
        pathPoint(point,u,strand,clock,orbit);pathPoint(next,u+.0003,strand,clock,orbit)
        side.subVectors(next,point).normalize().cross(up).normalize().multiplyScalar(.018+orbit*.012)
        positions.set([point.x-side.x,point.y-side.y,point.z-side.z,point.x+side.x,point.y+side.y,point.z+side.z],i*6)
      }
      ribbon.geometry.attributes.position.needsUpdate=true
    }
  }
  update(config)
  frame({time:0})
  return {root,update,frame,dispose(){for(const object of root.children){object.geometry.dispose();object.material.dispose()}}}
}
