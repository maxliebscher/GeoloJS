import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {preview,createServer} from 'vite'

// Capture every case of the cabinet. Arguments filter by kind/variant.
const args=process.argv.slice(2),flags=args.filter(a=>a.startsWith('--')),only=args.filter(a=>!a.startsWith('--'))
const dir='output/cabinet'
await mkdir(dir,{recursive:true})
const dist=flags.includes('--dist')
const server=dist?await preview({preview:{host:'127.0.0.1',port:0,open:false}}):await (await createServer({cacheDir:'node_modules/.vite-cabinet',server:{host:'127.0.0.1',port:5180+Math.floor(process.pid%700),hmr:false}})).listen()
const url='http://127.0.0.1:'+server.httpServer.address().port+'/'
const {cases}=await cabinetCases()
const browser=await chromium.launch({headless:true,channel:'chromium',args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1}),errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  page.on('console',m=>{if(m.type()==='error'&&!/Device Lost/.test(m.text()))errors.push(m.text().slice(0,300));if(m.type()==='error')console.log(m.text().slice(0,600))})
  for(const [kind,forms] of Object.entries(cases))for(const variant of forms) {
    if(only.length&&!only.some(o=>(kind+'/'+variant).includes(o)))continue
    const extra=flags.filter(f=>f.startsWith('--q=')).map(f=>'&'+f.slice(4)).join('')
    await page.goto(url+'?qa&kind='+kind+'&variant='+variant+(flags.includes('--gl')?'&gl':'')+extra)
    await page.waitForSelector('canvas[data-ready]',{timeout:20000})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const name=kind+'-'+variant
    console.log(name,(await page.locator('#stats').innerText()).replace('\n',' '),'total draws',await page.locator('canvas').getAttribute('data-draws'))
    await page.screenshot({path:dir+'/'+name+(flags.find(f=>f.startsWith('--tag='))?.slice(6)??'')+'.jpg',quality:92})
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
// Idle keep-alive sockets would otherwise hold the preview server open.
process.exit(0)

async function cabinetCases() {
  const {cases}=await import('../demo/cabinet.js')
  return {cases:Object.fromEntries(Object.entries(cases).map(([kind,c])=>[kind,Object.keys(c.forms)]))}
}
