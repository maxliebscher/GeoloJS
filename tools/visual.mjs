import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='output/playwright'
await mkdir(dir,{recursive:true})
const args=process.argv.slice(2)
const modes=args.filter(arg=>arg!=='--dist')
if(!modes.length)modes.push('quick')
const server=args.includes('--dist')?await (await import('vite')).preview({
  preview:{host:'127.0.0.1',port:0,open:false}
}):null
const url=server?'http://127.0.0.1:'+server.httpServer.address().port+'/':(process.env.DEMO_URL||'http://127.0.0.1:8796/')
const browser=await chromium.launch({headless:true,channel:'chromium',args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader']})
try{
  for(const mode of modes)await run(mode)
} catch(error) {
  console.error(error)
  process.exitCode=1
}
// Headless Chromium can hang on shutdown after WebGPU work. The checks
// are complete at this point, so do not wait for it indefinitely.
await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))])
process.exit()

async function run(mode){
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message,e.stack?.slice(0,400))})
  page.on('console',m=>{
    if(['warning','error'].includes(m.type()))console.log(m.type(),m.text().slice(0,650))
    if(m.type()==='error'&&!m.text().includes('WebGL Device Lost'))errors.push(m.text())
  })
  const gpu=mode==='gpu'||mode==='cabinet'||mode==='explore'||mode==='gorge'
  let resume
  if(mode==='cabinet'){
    const gate=new Promise(resolve=>{resume=resolve})
    await page.route(url=>/\/worker(?:-[\w-]+)?\.js$/.test(url.pathname),async route=>{
      await gate
      await route.continue()
    },{times:1})
  }
  const arch=mode.startsWith('arch-')?mode.slice(5):null
  const startView=mode.startsWith('gorge')?'&view=gorge':arch?'&kind=arch&variant='+arch:mode.startsWith('cabinet')||mode.startsWith('explore')?'':['bank','motion','portrait'].includes(mode)?'&view=field':mode==='section'?'&view=cut':
    mode==='gohrisch'?'&rock=gohrisch':'&view=outcrop'
  await page.goto(url+'?qa&'+(gpu?'':'gl')+(mode==='raw'?'&raw':'')+(mode==='closed-motion'?'&closed':'')+startView)
  if(resume){
    try{
      await page.locator('#rock-preview').waitFor({state:'visible'})
      await page.locator('#rock-preview').evaluate(img=>img.decode())
      assert.equal(await page.locator('#load-status').innerText(),'Preparing scene')
      assert.equal(await page.locator('#specimen').innerText(),'Organ pipes')
      assert.ok(await page.locator('#load-status').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=20))
      await page.screenshot({path:dir+'/loading.jpg',quality:90})
      // An impatient first gesture supersedes the worker that set the camera.
      await page.locator('#process input').press('ArrowRight')
    }finally{resume()}
  }
  async function ready(){
    await page.waitForSelector('canvas[data-ready]',{timeout:90000})
    assert.ok(await page.locator('#loading').isHidden())
    assert.equal(await page.locator('canvas').getAttribute('aria-busy'),'false')
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
    assert.ok(await page.evaluate(()=>{
      const {renderer,camera,scene}=study
      const check=document.createElement('canvas')
      check.width=16;check.height=10
      const ctx=check.getContext('2d')
      renderer.render(scene,camera)
      ctx.drawImage(renderer.domElement,0,0,16,10)
      const pixels=ctx.getImageData(0,0,16,10).data
      return new Set(pixels.filter((_,k)=>k%4===0)).size>3
    }),'Empty or uniform framebuffer')
  }
  async function shot(name){
    await ready()
    console.log(name,await page.locator('#stats').innerText(),await page.locator('canvas').getAttribute('data-draws'))
    assert.equal(await page.locator('canvas').getAttribute('data-backend'),gpu?'WebGPU':'WebGL 2')
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:90})
  }
  await shot(mode)
  if(resume)assert.ok(await page.evaluate(()=>{
    const eye=study.camera.position.clone()
    study.reset()
    return eye.distanceTo(study.camera.position)<1e-6
  }),'A slider move during startup must keep the opening camera')
  if(mode==='all'||mode==='gpu'||mode==='quick'){
    const current=()=>page.evaluate(()=>{
      const body=study.scene.children.at(-1).children.find(m=>m.userData.ranges)
      return [body.geometry.uuid,study.camera.position.toArray(),body.material.uuid]
    })
    const before=await current()
    // A cold worker result must never restore a finish the user skipped.
    await page.evaluate(()=>{
      const menu=document.querySelector('#surface')
      for(const value of ['travertine','gneiss']){
        menu.value=value
        menu.dispatchEvent(new Event('change'))
      }
    })
    await ready()
    const after=await current()
    assert.deepEqual(after.slice(0,2),before.slice(0,2))
    assert.notEqual(after[2],before[2])
    assert.equal(await page.locator('h1').innerText(),'Banded gneiss')
    await page.click('[data-rock=sandstone]')
    await ready()
    assert.equal(await page.locator('#surface').inputValue(),'')
    assert.deepEqual(await current(),before)
    await page.selectOption('#surface','slate')
    await ready()
    await page.selectOption('#surface','')
    await ready()
    assert.deepEqual(await current(),before)
  }
  if(mode==='all'||mode==='gpu'||mode==='detail'){
    const before=await page.evaluate(()=>study.camera.position.toArray())
    await page.click('#move')
    await page.waitForFunction(p=>study.camera.position.distanceTo(new study.T.Vector3(...p))>.08,before)
    if(mode==='detail'){
      await page.waitForFunction(()=>document.querySelector('#move').getAttribute('aria-pressed')==='false',null,{timeout:45000})
      assert.ok(await page.evaluate(p=>study.camera.position.distanceTo(new study.T.Vector3(...p))<1e-5,before))
    }else{
      await page.click('#move')
      assert.equal(await page.locator('#move').getAttribute('aria-pressed'),'false')
    }
    await page.click('#reset')
    await ready()
    assert.equal(errors.length,0)
  }
  if(mode.startsWith('gorge')){
    const position=()=>page.evaluate(()=>study.camera.position.toArray())
    const before=await position()
    // Reverse the trip during a blend. Pause just the viewer's interpolation
    // clock so the worker can finish without a frame-rate-dependent race.
    await page.evaluate(async()=>{
      const group=study.scene.children.at(-1),d=group.userData,tick=d.animate
      const model=()=>group.getObjectByName('reach-1')
      const points=()=>model().geometry.getAttribute('position').array
      const jump=async pct=>{
        const old=d.changed,start=performance.now()
        d.walk(pct,0,0,study.camera.position.clone(),study.controls.target.clone())
        while(d.changed===old){
          if(performance.now()-start>12000)throw Error('Missing gorge refinement')
          await new Promise(resolve=>setTimeout(resolve,16))
        }
      }
      d.animate=()=>false
      try{
        const near=points().slice()
        await jump(40)
        tick(0);tick(215)
        const partial=points().slice()
        if(!partial.some((v,i)=>Math.abs(v-near[i])>.001))throw Error('Expected an intermediate wall')
        await jump(0)
        const back=points()
        if(back.length!==partial.length||partial.some((v,i)=>Math.abs(v-back[i])>1e-6))throw Error('A reversed tier change jumped')
        tick(240);tick(770)
        const final=points()
        if(model().userData.stable||!near.every((v,i)=>v===final[i]))throw Error('Tier change left stale geometry')
      }finally{d.animate=tick}
    })
    await page.click('[data-collapse=intact]');await ready()
    assert.deepEqual(await position(),before)
    const details=()=>page.evaluate(()=>{
      const group=study.scene.children.at(-1)
      return {fall:group.children.filter(c=>c.userData.ranges?.some(r=>r.id==='fall')).length,
        changed:group.userData.changed,walk:study.state.walk}
    })
    assert.equal((await details()).fall,0)
    await page.click('[data-collapse=fallen]');await ready()
    assert.equal((await details()).fall,2)
    assert.deepEqual((await details()).changed,['reach-1','reach-5'])
    assert.deepEqual(await position(),before)
    await page.evaluate(()=>{
      const group=study.scene.children.at(-1),d=group.userData
      document.querySelector('#move[aria-pressed=true]')?.click()
      for(const model of group.children)if(model.userData.ranges?.some(r=>r.id==='fall')){
        const block=model.userData.ranges.find(r=>r.id==='fall'),stable=model.geometry
        d.release(0)
        const p=model.geometry.getAttribute('position').array,q=stable.getAttribute('rockPosition').array
        for(let i=3*block.vertex;i<3*(block.vertex+block.vertices);i++){
          if(Math.abs(p[i]-q[i])>1e-4)throw Error('Replay starts off the wall')
        }
        d.release(.69)
        if(model.userData.stable!==stable)throw Error('Replay mutated the export source')
        d.release(1)
        if(model.geometry!==stable||model.userData.stable)throw Error('Replay did not restore the seated pose')
      }
    })
    await page.click('[data-collapse=fallen]')
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
    const bytes=await readFile(await download.path())
    const file=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    assert.equal(file.meshes.length,13,'One mesh of closed rock bodies per reach plus the open bed')
    const plan=file.nodes.find(n=>n.extras?.geolojs).extras.geolojs.gorge
    assert.equal(plan.stations.length,13)
    assert.equal(plan.material,'gohrisch')
    const names=new Set(plan.stations.slice(0,-1).map(s=>s.id))
    assert.equal(file.nodes.filter(n=>names.has(n.name)).length,names.size)
    const closed=file.nodes.filter(n=>names.has(n.name))
      .reduce((n,node)=>n+file.accessors[file.meshes[node.mesh].primitives[0].indices].count,0)
    assert.equal(closed,3*Number(await page.locator('canvas').getAttribute('data-closed-triangles')))
    await page.keyboard.press('w')
    assert.ok((await details()).walk>0)
    await page.click('#move')
    await page.waitForFunction(()=>study.state.walk>2)
    await page.click('#move')
    assert.equal(await page.locator('#move').getAttribute('aria-pressed'),'false')
    await page.locator('#distance').evaluate(el=>{el.value=30;el.dispatchEvent(new Event('input'))})
    await shot(mode+'-chock')
    assert.notDeepEqual(await position(),before)
    await page.click('#reset')
    assert.deepEqual(await position(),before)
    for(const preset of ['alpine','slot']){
      await page.click('[data-gorge='+preset+']');await shot(mode+'-'+preset)
      assert.equal((await details()).walk,0)
    }
    await page.click('[data-view=cabinet]');await ready()
    assert.ok(await page.evaluate(()=>study.controls.enabled))
    assert.equal(errors.length,0)
    console.log('PASS gorge walk, exact reset, rockfall edit, full solid GLB and three materials')
  }else if(mode.startsWith('explore')){
    const state=()=>page.evaluate(()=>({...study.state}))
    await page.click('#browse')
    await page.locator('#shelves button',{hasText:'Banks'}).click()
    await page.locator('#catalogue button',{hasText:'River bluff'}).click()
    await ready()
    assert.equal((await state()).view,'bank')
    const scene=()=>page.evaluate(()=>[study.scene.children.at(-1).uuid,study.camera.position.toArray()])
    const before=await scene()
    await page.locator('#water').press('End')
    await ready()
    assert.equal((await state()).water,100)
    assert.equal(await page.evaluate(()=>study.scene.getObjectByName('River surface').position.y),.5)
    assert.deepEqual(await scene(),before)
    await page.click('#shape-line')
    await page.locator('.crest-handle').nth(3).press('ArrowUp')
    await shot(mode+'-bend')
    assert.equal((await state()).edits,'4.5.0')
    assert.deepEqual((await scene())[1],before[1])
    await page.keyboard.press('Escape')
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
    assert.equal(download.suggestedFilename(),'geolojs-bank-loess-42-near.glb')
    const bytes=await readFile(await download.path())
    const file=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    assert.equal(file.meshes.length,1)
    const prim=file.meshes[0].primitives[0],meta=file.nodes.find(n=>n.extras?.geolojs).extras.geolojs
    assert.ok(prim.attributes._BANKMASK!==undefined)
    assert.equal(file.accessors[prim.indices].count,3*Number(await page.locator('canvas').getAttribute('data-rock-triangles')))
    assert.equal(meta.cliffLine.stations[4].crest[1],4.52+.05)
    assert.equal(meta.visibleWaterLevel,.405)
    await page.goBack();await ready()
    assert.equal((await state()).edits,'')
    await page.click('#next');await ready()
    assert.equal((await state()).view,'cut')
    assert.ok(await page.locator('#refit').isVisible())
    await page.keyboard.press('ArrowLeft');await ready()
    assert.equal((await state()).view,'bank')
    await page.click('[data-view=soil]');await ready()
    await page.click('[data-preset=riverTerrace]');await shot(mode+'-terrace')
    assert.equal((await state()).preset,'riverTerrace')
    if(mode==='explore'){
      await page.setViewportSize({width:390,height:844})
      await page.click('[data-view=cabinet]');await ready()
      const touch=await page.context().newCDPSession(page)
      const box=await page.locator('#browse-rail').boundingBox()
      for(const [type,offset] of [['touchStart',83],['touchMove',53],['touchMove',23],['touchEnd',null]]){
        const touchPoints=offset===null?[]:[{x:box.x+offset,y:box.y+box.height/2}]
        await touch.send('Input.dispatchTouchEvent',{type,touchPoints})
      }
      await ready()
      assert.equal((await state()).view,'bank')
      assert.ok(await page.locator('#gallery').isHidden())
      await touch.detach()
    }
    await page.click('#browse')
    await page.locator('#shelves button',{hasText:'Formations'}).click()
    await page.locator('#catalogue button',{hasText:'Sandstone gate'}).click()
    await shot(mode+'-gate')
    assert.equal((await state()).variant,'gate')
    const [archFile]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
    assert.equal(archFile.suggestedFilename(),'geolojs-arch-gate-42-near.glb')
    const model=await readFile(await archFile.path())
    const arch=JSON.parse(model.toString('utf8',20,20+model.readUInt32LE(12)))
    assert.equal(arch.meshes.length,1,'Exclude foliage, water and the scale pole')
    const extras=arch.nodes.find(n=>n.extras?.geolojs).extras.geolojs
    assert.equal(extras.formation.form,'gate')
    assert.equal(extras.colliders.length,16)
    assert.equal(extras.contactFootprints.length,2)
    assert.equal(extras.material,'gohrisch')
    assert.equal(arch.accessors[arch.meshes[0].primitives[0].indices].count,3*Number(await page.locator('canvas').getAttribute('data-rock-triangles')))
    for(const variant of ['bridge','seaArch']){
      await page.click('[data-kind=arch]')
      await shot(mode+'-'+variant)
      assert.equal((await state()).variant,variant)
      assert.equal(await page.locator('#variant').inputValue(),variant)
    }
    assert.ok(await page.evaluate(()=>study.scene.getObjectByName('Tidal water')?.geometry.index.count===6))
    await page.goBack();await ready()
    assert.equal((await state()).variant,'bridge')
    assert.deepEqual(errors,[])
    await page.click('[data-kind=landform]');await ready()
    assert.equal((await state()).variant,'tafoni')
    await page.click('[data-kind=landform]');await ready()
    const original=await state()
    assert.equal(original.variant,'fold')
    await page.click('#random');await ready()
    const picked=await state()
    assert.notEqual(picked.seed,original.seed)
    assert.equal(picked.lod,original.lod)
    assert.notEqual(picked.view,'cabinet')
    await page.goBack();await ready()
    assert.equal((await state()).variant,original.variant)
    assert.equal((await state()).seed,original.seed)
    assert.deepEqual(errors,[])
    console.log('PASS gallery, water, edited bank GLB, Back, slab, soil, arches, landforms and Random')
  }else if(mode.startsWith('cabinet')) {
    const count=()=>page.locator('canvas').getAttribute('data-rock-triangles').then(Number)
    const settled=async()=>{await page.waitForFunction(()=>canvasReady(),null,{timeout:60000});await ready()}
    await page.evaluate(()=>{window.canvasReady=()=>{const c=document.querySelector('canvas');return c.dataset.ready&&/tris/.test(document.querySelector('#stats').textContent)}})
    assert.equal(await page.locator('h1').innerText(),'Organ pipes')
    // The slider changes the actual rock. Keys send several quick steps.
    const slider=page.locator('#process input'),before=await count()
    await slider.focus()
    await slider.press('End');await slider.press('ArrowLeft');await slider.press('End')
    await page.waitForFunction(n=>+document.querySelector('canvas').dataset.rockTriangles!==n,before,{timeout:60000})
    await settled()
    assert.equal(await page.evaluate(()=>study.state.process),1)
    for(const kind of ['concretion','hoodoo','tsingy','landform','basalt']) {
      await page.click('[data-kind='+kind+']')
      await settled()
      assert.equal(await page.evaluate(()=>study.state.kind),kind)
      const draws=await page.evaluate(()=>study.scene.children.at(-1).children.filter(m=>m.userData.ranges).length)
      assert.equal(draws,1)
      const near=await count()
      await page.selectOption('#lod','far')
      await page.waitForFunction(n=>+document.querySelector('canvas').dataset.rockTriangles<n*.5,near,{timeout:60000})
      await settled()
      await shot(mode+'-'+kind+'-far')
      await page.selectOption('#lod','near')
      await page.waitForFunction(n=>+document.querySelector('canvas').dataset.rockTriangles===n,near,{timeout:60000})
      await settled()
    }
    console.log('PASS slider, four cases and tiers')
    // The exported file is a real binary glTF with the visible triangles.
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
    assert.match(download.suggestedFilename(),/^geolojs-basalt-organ-42-near\.glb$/)
    const glb=await readFile(await download.path())
    assert.equal(glb.toString('ascii',0,4),'glTF')
    assert.equal(glb.readUInt32LE(8),glb.length)
    const gltf=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
    assert.ok(gltf.meshes.length>0&&gltf.meshes[0].primitives[0].attributes.COLOR_0!==undefined)
    console.log('PASS export '+(glb.length/1e6).toFixed(1)+' MB')
    // Nothing renders while the scene rests.
    const idle=await page.evaluate(async()=>{
      const {renderer}=study,render=renderer.render
      let n=0
      await new Promise(r=>setTimeout(r,600))
      renderer.render=(...a)=>{n++;return render.apply(renderer,a)}
      await new Promise(r=>setTimeout(r,700))
      renderer.render=render
      return n
    })
    assert.ok(idle<=1,'static scenes do not redraw, saw '+idle)
    await page.setViewportSize({width:390,height:844})
    await shot(mode+'-phone')
    await page.click('#info')
    assert.ok(await page.locator('#title #stats').isVisible())
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#title').isHidden())
    const boxes=await page.evaluate(()=>['nav','#kinds','#variant','#process','#seed','#export','#camera','#info'].map(q=>{
      const r=document.querySelector(q).getBoundingClientRect()
      return {q,left:r.left,right:r.right,top:r.top,bottom:r.bottom}
    }))
    const top=await page.locator('canvas').evaluate(c=>c.getBoundingClientRect().top)
    assert.ok(top<=165,'phone controls stay in four rows')
    for(const b of boxes)assert.ok(b.right-b.left>20&&b.left>=0&&b.right<=390&&b.top>=0&&b.bottom<=top,b.q+' stays above the phone viewport')
    console.log('PASS idle and phone layout')
    // Links from earlier releases still open the outcrop.
    await page.setViewportSize({width:1280,height:800})
    await page.goto(url+'?qa&rock=granite'+(gpu?'':'&gl'))
    await ready()
    assert.equal(await page.evaluate(()=>study.state.view),'outcrop')
    assert.deepEqual(errors,[])
  } else if(mode==='section') {
    const side=()=>page.evaluate(()=>study.camera.position.z-study.controls.target.z)
    const cutSide=await side()
    await page.click('#turn')
    assert.ok(Math.abs((await side())+cutSide)<1e-5)
    await page.click('#turn')
    assert.ok(Math.abs((await side())-cutSide)<1e-5)
    assert.equal(await page.locator('canvas').getAttribute('data-hidden'),'0')
    const slider=page.locator('#separation')
    // A straight pull on the visible slab moves it, while the camera stays put.
    const box=await page.locator('canvas').boundingBox()
    const eye=await page.evaluate(()=>study.camera.position.toArray())
    const x=box.x+.545*box.width,y=box.y+.54*box.height
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x,y+128,{steps:5})
    await page.mouse.up()
    await ready()
    assert.equal(await slider.inputValue(),'100')
    assert.deepEqual(await page.evaluate(()=>study.camera.position.toArray()),eye)
    await page.goBack()
    await ready()
    assert.equal(await slider.inputValue(),'74')
    await slider.focus()
    for (const [key,label,distance] of [['Home','refitted',0],['End','separated',2.6]]) {
      await slider.press(key)
      await shot(label)
      const maxError=await page.evaluate(distance=>{
        const m=study.scene.children.at(-1).children.find(m=>m.userData.ranges)
        const {position,rockPosition}=m.geometry.attributes
        let error=0
        for(let i=0;i<m.userData.ranges[0].vertices;i++){
          error=Math.max(error,Math.abs(position.getX(i)-rockPosition.getX(i)),Math.abs(position.getY(i)-rockPosition.getY(i)),
            Math.abs(position.getZ(i)+distance-rockPosition.getZ(i)))
        }
        return error
      },distance)
      assert.ok(maxError<1e-6,'rigid fracture separation')
    }
    await page.setViewportSize({width:390,height:844})
    await shot('phone-section')
    assert.ok(await page.evaluate(()=>{
      const {renderer,camera,scene}=study
      renderer.render(scene,camera)
      const frame=document.createElement('canvas')
      frame.width=60;frame.height=96
      const ctx=frame.getContext('2d')
      ctx.drawImage(renderer.domElement,0,0,60,96)
      const p=ctx.getImageData(0,0,60,96).data
      let red=0
      for(let k=0;k<p.length;k+=4)if(p[k]-p[k+1]>18&&p[k+1]-p[k+2]>5)red++
      return red>220
    }),'The sandstone section must remain visible in portrait')
    await page.click('[data-view=stones]')
    await shot('phone-stones')
    // A visitor can reach the moving slab from any other rock in one click.
    await page.click('[data-rock=granite]')
    await ready()
    await page.click('[data-view=cut]')
    await ready()
    await page.selectOption('#surface','gneiss')
    await ready()
    assert.ok(await page.locator('#try-slab').isVisible())
    const beforeSlab=page.url()
    await page.click('#try-slab')
    await ready()
    assert.ok(await slider.isVisible())
    assert.equal(await page.locator('#surface').inputValue(),'')
    assert.equal(await page.locator('#form').inputValue(),'wall')
    assert.equal(await page.locator('[data-rock=sandstone]').getAttribute('aria-pressed'),'true')
    assert.ok(await slider.evaluate(el=>document.activeElement===el))
    await page.goBack()
    await ready()
    assert.equal(page.url(),beforeSlab)
    assert.equal(await page.locator('#surface').inputValue(),'gneiss')
    assert.ok(await page.locator('#try-slab').isVisible())
    await page.goForward()
    await ready()
    await slider.press('Home')
    await page.click('#seed')
    await ready()
    const saved=await page.evaluate(()=>study.state)
    assert.equal(saved.seed,43)
    assert.equal(saved.pull,0)
    await page.reload()
    await ready()
    assert.deepEqual(await page.evaluate(()=>study.state),saved)
    assert.equal(await slider.inputValue(),'0')
    // Test sharing without touching the workstation clipboard.
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedScene=text}}})
    })
    await page.click('#info')
    await page.click('#copy')
    assert.equal(await page.evaluate(()=>window.copiedScene),page.url())
    await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Denied')}})
    await page.click('#copy')
    assert.equal(await page.locator('#share-url').inputValue(),page.url())
    await page.keyboard.press('Escape')
    console.log('PASS slab shortcut, Back, Forward, reload and copy fallback')
    assert.equal(errors.length,0)
  } else if(mode==='gohrisch') {
    assert.equal(await page.locator('#form').inputValue(),'wall')
    assert.equal(await page.locator('h1').innerText(),'Gohrisch sandstone')
    assert.ok(+await page.locator('canvas').getAttribute('data-rock-triangles')<=17565)
    await page.evaluate(()=>{
      const {renderer,camera,scene}=study
      camera.position.set(-.53,.975,2.65)
      camera.lookAt(.826,1.19,1.035)
      renderer.render(scene,camera)
    })
    await shot('gohrisch-lip')
    await page.selectOption('#form','alcove')
    await shot('gohrisch-alcove')
    const check=await page.evaluate(()=>{
      const stones=study.scene.children.at(-1).children.filter(m=>m.userData.ranges)
      const wall=stones[0].userData.ranges.find(r=>r.id==='cliff')
      return {draws:stones.length,wall:wall.count/3,total:stones[0].geometry.index.count/3}
    })
    assert.equal(check.draws,1)
    assert.ok(check.wall>0&&check.wall<=8960&&check.total<=19808)
    await page.click('[data-view=cut]')
    await shot('gohrisch-cut')
    assert.equal(await page.locator('canvas').getAttribute('data-hidden'),'0')
    await page.click('[data-view=stones]')
    await shot('gohrisch-specimens')
    await page.click('[data-view=outcrop]')
    await ready()
    await page.setViewportSize({width:390,height:844})
    await shot('gohrisch-phone')
    assert.ok(await page.evaluate(()=>document.querySelector('#palette').getBoundingClientRect().right<=innerWidth))
    await page.click('[data-rock=sandstone]')
    await ready()
    assert.equal(await page.locator('#form').inputValue(),'wall')
    assert.equal(errors.length,0)
  } else if(mode==='bank') {
    await page.click('[data-view=field]')
    await ready()
    await page.evaluate(()=>document.body.classList.add('clean'))
    for (const [j,pose] of [
      [-17.2,.88,-2.36,-12.1,.65,-5.62],
      [4.1,1.93,-1.34,4.1,.66,-6.11],
      [-9.12,1.93,-3.15,-7.07,.54,-6.04]
    ].entries()) {
      await page.evaluate(pose=>{
        const {camera,controls,invalidate}=study
        camera.position.fromArray(pose)
        controls.target.fromArray(pose,3)
        controls.update()
        invalidate()
      },pose)
      await shot('run-'+j)
    }
    assert.equal(errors.length,0)
  } else if(mode==='forms') {
    for (const form of ['shelf','pillar']) {
      await page.selectOption('#form',form)
      await shot(form)
      await page.click('[data-view=cut]')
      await shot(form+'-section')
      await page.click('[data-view=outcrop]')
      await ready()
    }
    await page.setViewportSize({width:390,height:844})
    await shot('phone-pillar')
    await page.selectOption('#form','wall')
    await shot('phone-wall')
    assert.equal(errors.length,0)
  } else if(mode==='detail') {
    await page.evaluate(()=>document.body.classList.add('clean'))
    for(const [name,pose] of Object.entries({
      fall:[-3.63,1.42,5.71,-1.62,.75,1.75],
      water:[-1.87,.76,5.46,-.62,.08,3.84],
      pebbles:[-.41,.65,5.8,1.13,.077,4.87],
      aggregate:[1.51,.59,7.53,2.91,.02,6.52],
      approach:[4.1,1.32,8.48,3.2,.36,5.67],
      ridge:[-3.68,1.74,4.01,-2.14,1.81,1.1],
      pool:[-5.01,.54,4.48,-3.76,.17,3.13]
    })){
      await page.evaluate(([x,y,z,tx,ty,tz])=>{
        const {controls,camera,invalidate}=study
        controls.target.set(tx,ty,tz);camera.position.set(x,y,z);controls.update();invalidate()
      },pose)
      await shot(name)
    }
    assert.equal(errors.length,0)
  } else if(mode==='portrait') {
    await page.setViewportSize({width:390,height:844})
    await page.click('[data-view=field]')
    await ready()
    await page.selectOption('#slope','steep')
    await shot('mobile')
    assert.equal(errors.length,0)
  } else if(mode==='hero') {
    await page.setViewportSize({width:1600,height:900})
    await page.evaluate(()=>{
      const {camera,controls,invalidate}=study
      document.body.classList.add('clean')
      camera.position.set(-5.64,2.15,10.41)
      controls.target.set(-.83,1.48,1.52)
      controls.update()
      invalidate()
    })
    await ready()
    await mkdir('docs/media',{recursive:true})
    await page.screenshot({path:'docs/media/sandstone.jpg',quality:92})
    assert.equal(errors.length,0)
  } else if(mode==='matrix') {
    await page.setViewportSize({width:768,height:480})
    for(const seed of [42,73,937]) {
      await page.evaluate(async seed=>{
        Object.assign(study.state,{seed,lod:'near'})
        await study.build(false)
        document.body.classList.add('clean')
      },seed)
      const sheet=await page.evaluate(async()=>{
        const {camera,controls,scene,sun,renderer,T}=study
        const mosaic=document.createElement('canvas')
        mosaic.width=1200;mosaic.height=500
        const ctx=mosaic.getContext('2d')
        const views=[[6.4,4.25,13.9],[-1.3,1.3,5.5],[10,3.8,1.8],[0,19,.1],[7,7,23],[-7,2.4,9]]
        for(const [j,pos] of views.entries()) {
          camera.position.fromArray(pos)
          camera.lookAt(...(j===1?[-.82,1.19,.48]:[.2,1.3,1.2]))
          if(j===5){sun.position.set(6,5,-8);sun.shadow.needsUpdate=true}
          renderer.render(scene,camera)
          ctx.drawImage(renderer.domElement,(j%3)*400,Math.floor(j/3)*250,400,250)
        }
        return mosaic.toDataURL('image/jpeg',.91)
      })
      await (await import('node:fs/promises')).writeFile(dir+'/seed-'+seed+'.jpg',Buffer.from(sheet.split(',')[1],'base64'))
    }
    assert.equal(errors.length,0)
  } else if(arch||['motion','outcrop-motion','closed-motion'].includes(mode)) {
    if(mode==='motion')await page.click('[data-view=field]')
    await ready()
    const report=await page.evaluate(async ({wall,arch})=>{
      const {T,scene,camera,renderer,state,build}=study
      const variants=[]
      const matte=new T.MeshBasicMaterial({color:0xffffff})
      for(const lod of ['near','mid','far']) {
        if(state.lod!==lod){
          state.lod=lod
          await build(false)
        }
        const object=scene.children.at(-1).children.find(m=>m.userData.ranges)
        const copy=object.clone();copy.geometry=object.geometry.clone()
        copy.castShadow=copy.receiveShadow=false
        if(wall){
          const cliff=copy.userData.ranges.find(r=>r.id===(arch??'cliff'))
          copy.geometry.setDrawRange(cliff.start,cliff.count)
        }
        variants.push(copy)
      }
      const test=new T.Scene()
      test.background=new T.Color(0)
      test.add(new T.HemisphereLight(0xffffff,0xbbbbaa,2))
      const surface=document.createElement('canvas');surface.width=960;surface.height=600
      const ctx=surface.getContext('2d',{willReadFrequently:true})
      function boundaryDelta(a,b){
        const w=surface.width,h=surface.height,deltas=[]
        function edges(pixels) {
          const mask=new Uint8Array(w*h),out=new Uint8Array(w*h)
          for(let k=0;k<mask.length;k++)mask[k]=pixels[k*4]>4
          for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++) {
            const i=x+y*w
            if(mask[i]&&!(mask[i-1]&&mask[i+1]&&mask[i-w]&&mask[i+w]))out[i]=1
          }
          return out
        }
        const u=edges(a),v=edges(b)
        for(const [source,target] of [[u,v],[v,u]])for(let k=0;k<source.length;k++)if(source[k]){
          let best=81
          const x=k%w,y=Math.floor(k/w)
          for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++) {
            if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue
            if(target[k+dy*w+dx])best=Math.min(best,dx*dx+dy*dy)
          }
          deltas.push(Math.sqrt(best))
        }
        deltas.sort((a,b)=>a-b)
        return deltas[Math.ceil(deltas.length*.95)-1]
      }
      const samples=[]
      // The canvas can add a full-screen colour conversion triangle. Measure
      // that pass on the same empty scene before counting geometry draws.
      renderer.info.reset()
      renderer.render(test,camera)
      const {drawCalls:postDraws,triangles:postTriangles}=renderer.info.render
      if(postDraws>1||postTriangles>1)throw Error('Unexpected non-rock work on the empty scene')
      // Draw-only culling assumes the actual terrain is in the depth buffer.
      // Otherwise the test compares two different sets of buried triangles.
      // The closed-motion pass also checks the entire shell in isolation.
      let ground=null,groundTriangles=0
      if(wall&&!arch&&!new URLSearchParams(location.search).has('closed')) {
        const grid=scene.children.at(-1).children.find(m=>m.geometry?.attributes.trailDistance)
        ground=new T.Mesh(grid.geometry,new T.MeshBasicMaterial({color:0}))
        groundTriangles=ground.geometry.index.count/3
        ground.renderOrder=-1
        test.add(ground)
      }
      let total=0,frames=0
      for(let j=0;j<=32;j++) {
        const d=wall?9+2.7*j:6+1.23*j
        if(arch){
          camera.position.set(-.29*d,.12*d+2,d)
          camera.lookAt(0,3.2,0)
        }else if(wall) {
          camera.position.set(-.31*d,.2*d+1.3,d)
          camera.lookAt(-.2,1.71,0)
        }else{
          camera.position.set(-5-d*.26,.48*d+1,d-6)
          camera.lookAt(-5,.6,-6)
        }
        const pick=j<10?0:j<22?1:2
        function frame(k,silhouette=false) {
          const shaded=variants[k].material
          if(silhouette)variants[k].material=matte
          test.add(variants[k])
          renderer.info.reset()
          const t=performance.now()
          renderer.render(test,camera)
          const stats=renderer.info.render
          const expected=Math.min(variants[k].geometry.index.count,variants[k].geometry.drawRange.count)/3
          if(stats.drawCalls-postDraws-Number(!!ground)!==1||stats.triangles-postTriangles-groundTriangles!==expected)
            throw Error('Expected one rock draw and '+expected+' triangles, received '+JSON.stringify(stats))
          if(!silhouette) {
            frames++
            total+=performance.now()-t
          }
          ctx.drawImage(renderer.domElement,0,0,960,600)
          test.remove(variants[k])
          variants[k].material=shaded
          return ctx.getImageData(0,0,960,600).data
        }
        const pixels=frame(pick)
        if(j===10||j===22) {
          const prior=frame(pick-1)
          // A dark fissure can have the same red value as the background.
          // Use two unlit masks for position and retain the actual material
          // renders for the independent shading comparison.
          const currentMask=frame(pick,true),priorMask=frame(pick-1,true)
          let diff=0,silhouette=0,covered=0
          for(let k=0;k<pixels.length;k+=4) {
            if(currentMask[k]>4||priorMask[k]>4)covered++
            if((currentMask[k]>4)!==(priorMask[k]>4))silhouette++
            diff+=Math.abs(pixels[k]-prior[k])
          }
          samples.push({distance:d,covered,edgeChange:silhouette/covered,edgeP95px:boundaryDelta(currentMask,priorMask),meanRedDelta:diff/covered})
        }
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      variants.forEach(m=>m.geometry.dispose())
      matte.dispose()
      ground?.material.dispose()
      study.reset()
      return {samples,cpuSubmissionMs:total/frames,frames,postDraws,postTriangles,groundTriangles}
    },{wall:mode!=='motion',arch})
    console.log(report)
    assert.equal(report.frames,35)
    for(const s of report.samples) {
      assert.ok(s.covered>500)
      assert.ok(s.edgeChange<.05)
      assert.ok(s.edgeP95px<=2)
      assert.ok(s.meanRedDelta<18)
    }
    await page.waitForTimeout(300)
    const count=await page.locator('canvas').getAttribute('data-frames')
    await page.waitForTimeout(450)
    assert.equal(await page.locator('canvas').getAttribute('data-frames'),count)
    assert.equal(errors.length,0)
  } else if(mode==='gpu') {
    await page.selectOption('#lod','far')
    await shot('gpu-far')
    for(const rock of ['limestone','granite','gohrisch']){
      await page.click('[data-rock='+rock+']')
      await shot('gpu-'+rock)
    }
    await page.selectOption('#form','alcove')
    await shot('gpu-alcove')
    assert.equal(errors.length,0)
  } else if(mode==='quick'||mode==='raw') {
    assert.equal(errors.length,0)
  } else {
    const rockCount=async()=>Number(await page.locator('canvas').getAttribute('data-rock-triangles'))
    const game=await rockCount()
    assert.ok(game<30000)
    await page.selectOption('#environment','woodland')
    await shot('woodland')
    assert.equal(await rockCount(),game,'surroundings must not change the stone budget')
    await page.selectOption('#profile','full')
    await shot('full')
    assert.ok(await rockCount()>game)
    await page.selectOption('#environment','graybox')
    await page.selectOption('#profile','game')
    await ready()
    assert.equal(await rockCount(),game)
    for(const view of ['cut','stones','field']) {
      await page.click('[data-view='+view+']')
      await shot(view)
    }
    await page.selectOption('#slope','steep')
    await shot('slope')
    await page.selectOption('#slope','reverse')
    await shot('reverse')
    for(const lod of ['mid','far','near']) {
      await page.selectOption('#lod',lod)
      await ready()
      const measure=await page.evaluate(()=>{
        const {scene,renderer,camera,T}=study,world=scene.children.at(-1),hidden=world.children.filter(m=>!m.userData.ranges)
        hidden.forEach(m=>m.visible=false)
        const target=new T.RenderTarget(320,200)
        renderer.setRenderTarget(target)
        renderer.shadowMap.enabled=false
        renderer.render(scene,camera)
        const {drawCalls,triangles}=renderer.info.render
        renderer.setRenderTarget(null)
        target.dispose()
        renderer.shadowMap.enabled=true
        hidden.forEach(m=>m.visible=true)
        study.invalidate()
        return {drawCalls,triangles}
      })
      console.log(measure)
      assert.equal(measure.drawCalls,1)
      assert.equal(measure.triangles,+await page.locator('canvas').getAttribute('data-rock-triangles'))
    }
    await page.setViewportSize({width:390,height:844})
    await shot('mobile')
    await page.setViewportSize({width:1280,height:800})
    await page.click('[data-view=outcrop]')
    await ready()
    for(const rock of ['limestone','granite']){
      await page.click('[data-rock='+rock+']')
      await shot(rock)
    }
    assert.equal(errors.length,0)
  }
  await page.close()
}
