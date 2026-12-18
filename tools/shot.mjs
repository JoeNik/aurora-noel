// Screenshot helper (no network needed). Usage: node tools/shot.mjs   -> writes PNGs to tools/shots/
// Edit the STEPS section freely. Build first: npm run build. Software WebGL: each screenshot can take ~1 min.
import { chromium } from '/home/hatch/workspace/tools/pw/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'; import path from 'node:path'
const root=path.resolve(process.argv[2]||'dist'), out=path.resolve('tools/shots'); fs.mkdirSync(out,{recursive:true})
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.mp3':'audio/mpeg','.wasm':'application/wasm','.svg':'image/svg+xml'}
const b=await chromium.launch({executablePath:'/home/hatch/workspace/tools/pw/chs/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const p=await b.newPage({viewport:{width:800,height:450}})
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='app.local')return r.abort();let f=path.join(root,decodeURIComponent(u.pathname));if(u.pathname==='/')f=path.join(root,'index.html');return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''})})
p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,300)))
p.setDefaultTimeout(180000);const T=ms=>p.waitForTimeout(ms), S=n=>p.screenshot({path:path.join(out,n+'.png'),timeout:240000}).then(()=>console.log('shot',n))
const dock=async t=>{for(const x of await p.$$('.dock button'))if((await x.innerText()).includes(t))return x.click({timeout:120000})}
await p.goto('http://app.local/?debug'+(process.env.LITE?'&lite':''));await T(2500);await p.click('.intro-skip',{timeout:120000}).catch(e=>console.log('skip fail'));await T(5000)
await dock('回忆相册');await T(1200)
const [ch]=await Promise.all([p.waitForEvent('filechooser',{timeout:120000}),p.getByText('上传照片').click({timeout:120000})])
await ch.setFiles(fs.readdirSync('tools/sample-photos').map(f=>'tools/sample-photos/'+f))
await p.waitForSelector('.adjust-photo',{timeout:120000});await p.click('[aria-label="关闭面板"]').catch(()=>{});await T(6000)
// ---- STEPS (edit) ----
const cards=()=>p.evaluate(()=>window.__aurora?.cards()??[])
const px=c=>({x:(c.x+1)/2*800,y:(1-c.y)/2*450})
const report=async tag=>{const cs=await cards();const o=cs.filter(c=>c.s>1.3||c.d<7);console.log(tag,'open?',await p.evaluate(()=>window.__aurora?.open()),JSON.stringify(o.length?o:cs.slice(0,3)))}
await S('01-scene')
// rotate the tree by dragging on empty sky, then open three different photos in a row
for(let k=0;k<3;k++){
  await p.mouse.move(700,60);await p.mouse.down();await p.mouse.move(520,70,{steps:6});await p.mouse.up();await T(2500)
  const cs=(await cards()).filter(c=>Math.abs(c.x)<.9&&Math.abs(c.y)<.8&&c.z<1).sort((a,b)=>a.d-b.d)
  const c=cs[k%cs.length];if(!c){console.log('no card');continue}
  const q=px(c);await p.mouse.click(q.x,q.y);await T(5000)
  await report('open#'+k+' clicked '+c.id.slice(0,6));await S('1'+k+'-open')
  await p.keyboard.press('Escape');await T(2500)
}
const styles=['温柔慢镜','经典环绕','产品橱窗','动感快切','星河梦境']
for(let k=0;k<styles.length;k++){
  await dock('氛围大片');await T(1000)
  await p.locator('.director-setup select').nth(0).selectOption({label:styles[k]})
  await p.getByText('开始播放',{exact:true}).click();await T(7000)
  await report('film '+styles[k]);await S('2'+k+'-'+['gentle','orbit','product','fast','dream'][k])
  if(k===0){await T(8000);await S('25-gentle-burst')}
  await p.locator('.director-exit').click();await T(2000)
}
await T(1200);await S('30-after-exit')
await b.close()
