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
// ---- STEPS: close behaviour + film motion sampling ----
const cards=()=>p.evaluate(()=>window.__aurora?.cards()??[])
await p.mouse.move(W*.88,H*.13);await p.mouse.down();await p.mouse.move(W*.65,H*.15,{steps:6});await p.mouse.up();await T(2500)
const cs=(await cards()).filter(c=>Math.abs(c.x)<.9&&Math.abs(c.y)<.8&&c.z<1).sort((a,b)=>a.d-b.d)
const c=cs[0];await p.mouse.click((c.x+1)/2*W,(1-c.y)/2*H);await T(5000)
console.log('open?',await p.evaluate(()=>window.__aurora?.open()));await S(TAG+'-1-open')
await p.mouse.click(W*.5,H*.95);await T(5000)
console.log('after close open?',await p.evaluate(()=>window.__aurora?.open()),JSON.stringify((await cards()).find(x=>x.id===c.id)));await S(TAG+'-2-closed')
const styles=['温柔慢镜','经典环绕','产品橱窗','动感快切','星河梦境']
for(let k=0;k<styles.length;k++){
  await dock('氛围大片');await T(1000)
  await p.locator('.director-setup select').nth(0).selectOption({label:styles[k]})
  await p.getByText('开始播放',{exact:true}).click()
  const r=await p.evaluate(()=>new Promise(res=>{const out=[],t0=performance.now();const f=()=>{const t=performance.now()-t0;const h=(window.__aurora.cards()||[]).filter(c=>c.d<9).map(c=>[c.id.slice(-4),c.x,c.y,c.s]);out.push([Math.round(t),h]);t<22000?requestAnimationFrame(f):res(out)};f()}))
  let maxJump=0,maxX=0,frames=r.length,prev={},seen=new Set(),entries=[]
  for(const [t,h] of r){for(const [id,x,y] of h){if(!seen.has(id)){seen.add(id);entries.push([t,id,x,y])}maxX=Math.max(maxX,Math.abs(x));if(prev[id]){const j=Math.hypot(x-prev[id][0],y-prev[id][1]);if(j>maxJump)maxJump=j}prev[id]=[x,y]}}
  console.log('FILM',styles[k],'frames',frames,'maxJumpNDC',maxJump.toFixed(3),'maxAbsCenterX',maxX.toFixed(2),'entries',JSON.stringify(entries))
  await S(TAG+'-3'+k+'-film')
  await p.locator('.director-exit').click();await T(2000)
}
await b.close()
