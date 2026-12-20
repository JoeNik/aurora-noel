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
// ---- STEPS: film timeline ----
const cards=()=>p.evaluate(()=>window.__aurora?.cards()??[])
await dock('氛围大片');await T(1000)
await p.getByText('开始播放',{exact:true}).click()
for(let k=0;k<6;k++){await T(k?3500:3000);const o=(await cards()).filter(c=>c.d<8);console.log('film t'+k,JSON.stringify(o));await S('4'+k+'-film')}
await b.close()
