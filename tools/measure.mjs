// Screenshot helper (no network needed). Usage: node tools/shot.mjs   -> writes PNGs to tools/shots/
// Edit the STEPS section freely. Build first: npm run build. Software WebGL: each screenshot can take ~1 min.
import { chromium } from '/home/hatch/workspace/tools/pw/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'; import path from 'node:path'
const root=path.resolve(process.argv[2]||'dist'), out=path.resolve('tools/shots'); fs.mkdirSync(out,{recursive:true})
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.mp3':'audio/mpeg','.wasm':'application/wasm','.svg':'image/svg+xml'}
const W=+(process.env.W||800),H=+(process.env.H||450),TAG=process.env.TAG||'m'
const b=await chromium.launch({executablePath:'/home/hatch/workspace/tools/pw/chs/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const p=await b.newPage({viewport:{width:W,height:H}})
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='app.local')return r.abort();let f=path.join(root,decodeURIComponent(u.pathname));if(u.pathname==='/')f=path.join(root,'index.html');return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''})})
p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,300)))
p.setDefaultTimeout(180000);const T=ms=>p.waitForTimeout(ms), S=n=>p.screenshot({path:path.join(out,n+'.png'),timeout:240000}).then(()=>console.log('shot',n))
const dock=async t=>{for(const x of await p.$$('.dock button'))if((await x.innerText()).includes(t))return x.click({timeout:120000})}
await p.goto('http://app.local/?debug'+(process.env.LITE?'&lite':''));await T(2500);await p.click('.intro-skip',{timeout:120000}).catch(e=>console.log('skip fail'));await T(5000)
await dock('回忆相册');await T(1200)
const [ch]=await Promise.all([p.waitForEvent('filechooser',{timeout:120000}),p.getByText('上传照片').click({timeout:120000})])
await ch.setFiles(fs.readdirSync('tools/sample-photos').map(f=>'tools/sample-photos/'+f))
await p.waitForSelector('.adjust-photo',{timeout:120000});await p.click('[aria-label="关闭面板"]').catch(()=>{});await T(6000)
// ---- STEPS: numeric layout measurement (needs window.__aurora.layout()) ----
const L=()=>p.evaluate(()=>window.__aurora?.layout?.()??null)
const ov=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]))
const area=r=>Math.max(0,r[2]-r[0])*Math.max(0,r[3]-r[1])
const judge=l=>{const ph=(l.photos||[]).filter(x=>(x.opacity??1)>.5);const o={n:ph.length,maxH:0,outside:0,onTitle:0,onControls:0,pair:0,star:!!(l.star&&l.star[0]>=0&&l.star[0]<=W&&l.star[1]>=0&&l.star[1]<=H)}
  ph.forEach((x,i)=>{const r=x.rect,a=area(r)||1;o.maxH=Math.max(o.maxH,(r[3]-r[1])/H);o.outside=Math.max(o.outside,1-ov(r,[0,0,W,H])/a);if(l.title)o.onTitle=Math.max(o.onTitle,ov(r,l.title)/a);if(l.controls)o.onControls=Math.max(o.onControls,ov(r,l.controls)/a);ph.slice(i+1).forEach(y=>o.pair=Math.max(o.pair,ov(r,y.rect)/Math.min(a,area(y.rect)||1)))});return o}
const R={viewport:[W,H],note:'rect=[left,top,right,bottom] css px. fractions are of the photo area. samples are sparse because this machine renders <1fps.'}
if(!(await L())){R.error='window.__aurora.layout() missing';}
else{
await p.mouse.move(W*.88,H*.13);await p.mouse.down();await p.mouse.move(W*.65,H*.15,{steps:6});await p.mouse.up();await T(2500)
if(process.env.SHOTS)await S(TAG+'-everyday');const l0=await L();const c=(l0.photos||[]).filter(x=>!x.open&&x.opacity>.5&&x.rect.every(Number.isFinite)&&x.rect[0]>0&&x.rect[2]<W&&x.rect[1]>0&&x.rect[3]<H).sort((a,b)=>((b.rect[2]-b.rect[0])*(b.rect[3]-b.rect[1]))-((a.rect[2]-a.rect[0])*(a.rect[3]-a.rect[1])))[0]
if(c){await p.mouse.click((c.rect[0]+c.rect[2])/2,(c.rect[1]+c.rect[3])/2);await T(6000);const l1=await L();const o=(l1.photos||[]).find(x=>x.open);R.opened=o?{rect:o.rect.map(Math.round),heightFrac:+((o.rect[3]-o.rect[1])/H).toFixed(2),widthFrac:+((o.rect[2]-o.rect[0])/W).toFixed(2)}:'NO PHOTO OPENED';if(process.env.SHOTS)await S(TAG+'-opened');await p.keyboard.press('Escape');await T(2500)}
R.film={}
const styles=['温柔慢镜','经典环绕','产品橱窗','动感快切','星河梦境']
for(const st of styles){
  await dock('氛围大片');await T(1000)
  await p.locator('.director-setup select').nth(0).selectOption({label:st})
  await p.getByText('开始播放',{exact:true}).click()
  const samp=off=>p.evaluate(off=>new Promise(res=>{const out=[],t0=performance.now();const f=()=>{const t=performance.now()-t0;out.push([Math.round(t+off),window.__aurora.layout()]);t<9000?requestAnimationFrame(f):res(out)};f()}),off)
  let r=[];for(let h=0;h<3;h++){r=r.concat(await samp(h*13000));if(process.env.SHOTS)await S(TAG+'-film'+styles.indexOf(st)+'-'+'abc'[h])}
  const js=r.map(([t,l])=>({t,...judge(l)}));const w={samples:js.length,maxPhotosAtOnce:0,biggestPhotoHeightFrac:0,worstOutsideFrac:0,worstOnTitleFrac:0,worstOnControlsFrac:0,worstPairOverlapFrac:0,starVisibleShare:0,samplesWithNoPhoto:0}
  for(const j of js){w.maxPhotosAtOnce=Math.max(w.maxPhotosAtOnce,j.n);w.biggestPhotoHeightFrac=Math.max(w.biggestPhotoHeightFrac,j.maxH);w.worstOutsideFrac=Math.max(w.worstOutsideFrac,j.outside);w.worstOnTitleFrac=Math.max(w.worstOnTitleFrac,j.onTitle);w.worstOnControlsFrac=Math.max(w.worstOnControlsFrac,j.onControls);w.worstPairOverlapFrac=Math.max(w.worstPairOverlapFrac,j.pair);w.starVisibleShare+=j.star/js.length;if(!j.n)w.samplesWithNoPhoto++}
  for(const k in w)if(typeof w[k]==='number')w[k]=+w[k].toFixed(2)
  w.timeline=r.map(([t,l])=>({t,title:l.title&&l.title.map(Math.round),photos:(l.photos||[]).filter(x=>(x.opacity??1)>.05).map(x=>({id:String(x.id).slice(-4),rect:x.rect.map(Math.round),op:+(x.opacity??1).toFixed(2)}))}))
  R.film[st]=w
  await p.locator('.director-exit').click();await T(2000)
}}
fs.writeFileSync(process.env.OUT||'tools/measure-result.json',JSON.stringify(R,null,1));console.log('measure done');await b.close()
