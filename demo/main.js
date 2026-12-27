import * as T from 'three/webgpu'
import {attribute,texture,vec3,positionWorld} from 'three/tsl'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {mesh} from '../src/three.js'
import {visibleIndices} from '../src/buried.js'
import {stoneMaterial,surfaceMaps,gorgeMaterial} from '../src/webgpu.js'
import {GeologyWorker,RefinementWorker} from '../src/client.js'
import {planLandscaping} from '../src/landscaping-planner.js'
import {makePlan,setting} from './world.js'
import {mossCover} from './moss.js'
import {crownCover,crownMaterial} from './growth.js'
import {prepareAggregate} from './ground.js'
import {cases,cabinetPlan,cabinetStage,archTour} from './cabinet.js'
import {formations,surfaceTypes,lithologies} from '../src/index.js'
import {preparing,finishing,shown,unavailable} from './loading.js'
import {bindSlabDrag} from './slab-drag.js'
import {browseStudies} from './gallery.js'
import {banks,bankPlan,bankWorker,hasTrees} from './banks.js'
import {lineEditor} from './bank-editor.js'
import {bankStage} from './bank-stage.js'
import {profiles,profileWorker,profileStage} from './profiles.js'
import {gorges} from './gorges.js'
import {duration as fallDuration} from './rockfall.js'
import {gorgeWorker,prepareGorge,gorgeStage,gorgeLighting,walkControls} from './gorge-stage.js'
import {readStudy,studyURL} from './study-url.js'

const $=q=>document.querySelector(q),params=new URLSearchParams(location.search)
const state=readStudy(params)
const views={
  gorge:['Gorges & rockfall',''],
  bank:['Banks & cuts',''],soil:['Soil profiles',''],
  cabinet:['Rock formations','',[0,2,12],[0,2,0]],
  outcrop:['Cliff & creek','Bedded cliff, fresh falls and river gravel',[-5.51,1.84,11.06],[-.59,1.54,1.36]],
  cut:['Cross-section','A vertical cut exposes the inside of the rock.',[-7.46,3.54,-11.93],[0,1.45,.1]],
  stones:['Individual stones','Standing stone, capstone, slab and river cobble',[2.33,2.96,7.99],[-.36,.93,.22]],
  field:['Field edge','Six runs with a clear farm entrance',[-16,22,33],[-2.25,1,-6]]
}
const names={sandstone:'Red sandstone',gohrisch:'Gohrisch sandstone',limestone:'Limestone',granite:'Granite'}
for(const [id,{label}] of Object.entries(surfaceTypes))$('#surface').add(new Option(label,id))
if(params.has('legacy'))$('[data-rock=gohrisch]').hidden=true
const canvas=$('canvas'),stats=$('#stats')
const compact=matchMedia('(max-width:1579px)')
function placeStats(){
  $(compact.matches?'#title':'header').append(stats)
}
compact.addEventListener('change',placeStats)
placeStats()
const separation=$('#separation')
separation.value=state.pull
const restoring=Number(sessionStorage.getItem('geolo:context-retries')||0)
const renderer=new T.WebGPURenderer({canvas,antialias:true,forceWebGL:params.has('gl')||restoring>0})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,160)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=Math.PI*.493
controls.rotateSpeed=.68
controls.minDistance=.5
controls.maxDistance=70
scene.background=new T.Color(0x9caea7)
scene.fog=new T.FogExp2(0xd2d8ca,.021)
const sun=new T.DirectionalLight(0xffebd3,3.46)
const rim=new T.DirectionalLight(0xc8e1ff,1.42)
rim.position.set(-5.3,6.1,-8.7)
scene.add(rim)
sun.position.set(-7,10,5)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.006
sun.shadow.bias=-.000015
sun.shadow.autoUpdate=false
const skyLight=new T.HemisphereLight(0xd3e7ff,0xbdb6b0,2.23)
scene.add(sun,sun.target,skyLight)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.03
const worker=new GeologyWorker(),materials=new Map(),textures=new Map()
const scans=!params.has('synthetic')
const fields=new Map()
let weather,graphics,erosionMap,weatherReady
// Use the full mesh and its baked visibility for the first interactive
// frame. These two light materials never depend on external textures.
const previews=new Map()
function previewMaterial(occlusion){
  if(!previews.has(occlusion)){
    const mat=new T.MeshStandardNodeMaterial({roughness:.92})
    const uv=positionWorld.xy.add(positionWorld.zx.mul(.57))
    const grain=texture(weather,uv.mul(.93)).r.sub(.5)
    let color=attribute('color','vec3').mul(grain.mul(.43).add(.87))
    if(occlusion)color=color.mul(attribute('visibility','float').mul(.6).add(.61))
    mat.colorNode=color.max(vec3(.002))
    previews.set(occlusion,mat)
  }
  return previews.get(occlusion)
}
let world,revision=0,frame=0,last=-Infinity,motion=null,ready=false,completed=0
let section=null,changingSurface=false,displayed=0,needsFraming=true,surfaceSettled=false
// Exploded view of the same joint at the section plane. Translation only.
// Update the contiguous range for the slice without rebuilding the wall.
function refit() {
  if(!section)return
  const {geometry,range}=section
  const {position,rockPosition}=geometry.attributes
  const start=3*range.vertex,count=3*range.vertices
  const pull=Number(separation.value)*section.travel/100
  for(let k=start;k<start+count;k+=3) {
    position.array[k]=rockPosition.array[k]
    position.array[k+1]=rockPosition.array[k+1]
    position.array[k+2]=rockPosition.array[k+2]-pull
  }
  position.clearUpdateRanges()
  position.addUpdateRange(start,count)
  position.needsUpdate=true
  sun.shadow.needsUpdate=true
  invalidate()
}
separation.addEventListener('input',()=>{
  state.pull=separation.valueAsNumber
  refit()
})
separation.addEventListener('change',remember)
bindSlabDrag(canvas,camera,controls,separation,()=>section,stop)
function invalidate() {
  if(!frame&&ready&&world)frame=requestAnimationFrame(draw)
}
// A driver may accept the first commands but present an empty canvas.
// Verify the first completed view once, never during camera movement.
let confirmed=false,emptyFrames=0
function visibleFrame(){
  try{
    const tile=document.createElement('canvas')
    tile.width=tile.height=8
    const ctx=tile.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(canvas,0,0,8,8)
    const p=ctx.getImageData(0,0,8,8).data
    for(let i=0;i<p.length;i+=4)if(p[i]||p[i+1]||p[i+2])return true
    return false
  }catch{
    // A browser can disallow canvas readback while rendering correctly.
    return true
  }
}
function draw(time) {
  frame=0
  if(!ready)return
  if(time-last<1000/(motion?.highlight?30:60)-.6){invalidate();return}
  last=time
  if(motion) {
    // A queued frame can carry a timestamp earlier than the click.
    // Use the animation clock for both endpoints of the interval.
    motion.start??=time
    const t=Math.min(1,(time-motion.start)/(motion.duration??(motion.highlight?4960:motion.eye?20100:7600)))
    if(motion.fall){
      world.userData.release(t)
      sun.shadow.needsUpdate=true
    }else if(motion.walk){
      const u=t-Math.sin(t*2*Math.PI)*.34/(2*Math.PI)
      walk(motion.from+(motion.to-motion.from)*u,true)
    }else if(motion.highlight){
      // A slow inspection, only during user-initiated highlights. The slider
      // demonstration never writes the user's position or browser history.
      const progress=t*t*(3-2*t)
      camera.position.copy(motion.from).sub(controls.target).applyAxisAngle(camera.up,progress*.115)
        .multiplyScalar(1-.087*progress).add(controls.target)
      if(section){
        const pct=Math.round(state.pull*(.5+.5*Math.cos(t*2*Math.PI)))
        if(separation.valueAsNumber!==pct){separation.value=pct;refit()}
      }
    }else if(motion.eye) {
      const u=t-Math.sin(t*2*Math.PI)*.42/(2*Math.PI)
      motion.eye.getPoint(u,camera.position)
      motion.aim.getPoint(u,controls.target)
    }else{
      const a=.5-.5*Math.cos(t*2*Math.PI)
      camera.position.copy(motion.from).sub(controls.target).applyAxisAngle(new T.Vector3(0,1,0),a*.72).multiplyScalar(1-.48*a).add(controls.target)
    }
    if(!motion.walk&&!motion.fall)controls.update()
    if(t>=1)stop()
    else invalidate()
  }
  if(state.view==='cabinet'&&state.kind==='arch'&&camera.position.y<.64){
    camera.position.y=.64
    controls.update()
  }
  // Keep the inspection volume clear when the framing has to move back
  // on a narrow screen, or the user dollies out to see the entire cut.
  if(scene.fog?.isFog&&['outcrop','bank'].includes(state.view)) {
    // A portrait camera moves well beyond the desktop fog cutoff.
    const distance=camera.position.distanceTo(controls.target)
    scene.fog.near=Math.max(11.9,distance+1.6)
    scene.fog.far=Math.max(38,scene.fog.near+21)
  }else if(scene.fog?.isFog&&state.view!=='gorge') {
    const span=camera.position.distanceTo(controls.target)
    scene.fog.near=span+.54
    scene.fog.far=span+(state.view==='cut'?10:7)
  }
  if(world?.userData.animate?.(time))invalidate()
  if(motion&&world?.userData.phase){
    world.userData.phase.value+=(time-(motion.previous??time))*.001
    motion.previous=time
  }
  try{renderer.render(scene,camera)}
  catch(error){stop();fail(error);return}
  // Reveal only a rendered frame from the current revision. Do not write to
  // storage or the live region during camera motion.
  const arriving=displayed===revision&&!canvas.dataset.ready
  if(arriving&&surfaceSettled&&!confirmed){
    if(!visibleFrame()){
      if(++emptyFrames<3)invalidate()
      else restoreGraphics()
      return
    }
    confirmed=true
  }
  if(arriving&&surfaceSettled)shown()
  else if(arriving&&!changingSurface)finishing(state.view==='cabinet'?cases[state.kind].name:names[state.rock])
  if(arriving&&!changingSurface&&completed===revision&&surfaceSettled){
    canvas.setAttribute('aria-busy','false')
    canvas.dataset.ready='true'
    gallery.settled()
    sessionStorage.removeItem('geolo:context-retries')
  }
  editor.project()
  const info=renderer.info.render
  canvas.dataset.draws=info.drawCalls
  canvas.dataset.frames=Number(canvas.dataset.frames||0)+1
}
function setMotion(active){
  const button=$('#move')
  button.setAttribute('aria-pressed',String(active))
  const gate=state.view==='cabinet'&&state.kind==='arch'
  button.title=active?(motion?.fall?'Finish the rockfall':'Stop camera tour'):state.view==='gorge'?'Walk along the gorge':gate?'Travel through the arch':'Play a short camera tour'
  button.querySelector('span').textContent=active?'Stop':state.view==='gorge'?'Walk':'Tour'
}
function stop(){
  if(motion?.fall){
    world?.userData.release?.(1)
    sun.shadow.needsUpdate=true
    invalidate()
  }
  if(motion?.highlight&&section&&separation.valueAsNumber!==state.pull){
    separation.value=state.pull
    refit()
  }
  motion=null
  setMotion(false)
}
function replay(frameFall=true){
  if(displayed!==revision||!world?.userData.release)return
  stop()
  if(frameFall&&state.walk>12&&(state.walk<49||state.walk>68)){
    walk(state.walk<34?1:59,true)
    remember()
  }
  motion={fall:true,duration:fallDuration}
  setMotion(true)
  invalidate()
}
function present(){
  motion=state.view==='gorge'?{highlight:true,walk:true,from:state.walk,to:Math.min(state.walk+17,100)}:{highlight:true,from:camera.position.clone()}
  invalidate()
}
function turnSection() {
  if(state.view!=='cut')return
  stop()
  const {target}=controls
  camera.position.sub(target).applyAxisAngle(new T.Vector3(0,1,0),Math.PI).add(target)
  controls.update()
  invalidate()
}
$('#turn').onclick=turnSection
const framing=new T.Vector3()
function reset() {
  stop()
  const place=activeStudy()
  if(state.view==='gorge'){
    camera.fov=camera.aspect<.94?76:61
    camera.updateProjectionMatrix()
    walk(state.walk,true)
    return
  }
  const [,,eye,target]=['cabinet','bank','soil'].includes(state.view)?[,,place.eye,place.aim]:views[state.view]
  camera.fov=camera.aspect<1.1&&state.view==='field'?45:36
  controls.maxDistance=state.view==='field'?95:70
  controls.maxPolarAngle=state.view==='cabinet'&&state.kind==='arch'?Math.PI*.79:Math.PI*.493
  camera.updateProjectionMatrix()
  camera.position.fromArray(eye)
  controls.target.fromArray(target)
  if(state.view==='outcrop'&&state.rock==='granite'){
    camera.position.set(-7.49,3.54,13.85)
    controls.target.set(-.55,1.94,.97)
  }
  if(state.rock==='gohrisch'&&['outcrop','cut'].includes(state.view)){
    const cut=state.view==='cut',alcove=state.form==='alcove'
    camera.position.fromArray(alcove?(cut?[-3,2.7,-9.6]:[-.69,2.72,10.65]):
      (cut?[-3,2.28,-7.7]:[-2.09,1.64,8.29]))
    controls.target.set(alcove?-.55:-.14,alcove?2.03:1.04,cut?0:.58)
  }
  if(state.rock==='sandstone'&&['outcrop','cut'].includes(state.view)){
    const cut=state.view==='cut'
    if(state.form==='shelf'){
      camera.position.fromArray(cut?[-3,1.98,-7.25]:[-1.46,1.19,7.21])
      controls.target.set(-.23,.86,cut?0:1.04)
    }else if(state.form==='pillar'){
      camera.position.fromArray(cut?[-3.2,2.61,-9.6]:[-3.49,1.72,8.88])
      controls.target.set(.1,1.95,.35)
    }
  }
  if(camera.aspect<1.1&&state.view==='field'){
    camera.position.set(-54,54,-.6)
    controls.target.set(-4.15,2.2,-6)
  }else if(camera.aspect<.93&&state.view==='cut'&&state.rock==='sandstone'&&state.form==='wall'){
    camera.position.set(-6.43,3.54,-13.3)
    controls.target.set(-1.86,1.5,-.4)
  }else if(camera.aspect<1.28&&['stones','cut'].includes(state.view)){
    camera.position.sub(controls.target).multiplyScalar(Math.min(3.7,1.38/camera.aspect)).add(controls.target)
  }else if(camera.aspect<1.66&&state.view==='soil'){
    // Keep both ends and the metre rod within the portrait frame.
    controls.target.x=.25
    camera.position.sub(controls.target).multiplyScalar(Math.min(4.25,1.77/camera.aspect)).add(controls.target)
  }else if(camera.aspect<1.28&&state.view==='cabinet'){
    const scale=state.kind==='arch'?Math.min(4.1,1.42/camera.aspect):Math.min(3.2,1.5/camera.aspect)
    camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target)
  }else if(camera.aspect<1.28&&state.view==='bank') camera.position.sub(controls.target).multiplyScalar(Math.min(1.33,1.14/camera.aspect)).add(controls.target)
  else if(camera.aspect<1.28) camera.position.sub(controls.target).multiplyScalar(Math.min(2.2,1.28/camera.aspect)).add(controls.target)
  if(!params.has('clean')&&camera.aspect>=1.28){
    const scale={cabinet:1.08,outcrop:1.15,cut:1.07}[state.view]
    if(scale)camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target)
  }
  controls.update()
  framing.copy(camera.position)
  invalidate()
}
const box={}
function resize() {
  const portrait=camera.aspect<1.1,vertical=camera.aspect<.94
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight)
  const budget=width/height<.93?1120000:2250000
  const ratio=Math.min(1.75,devicePixelRatio,Math.max(1,Math.sqrt(budget/(width*height))))
  // ResizeObserver reports the initial box again on the next frame.
  if(ready&&width===box.width&&height===box.height&&ratio===box.ratio)return
  Object.assign(box,{width,height,ratio})
  camera.aspect=width/height
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(ratio)
  renderer.setSize(width,height,false)
  const home=state.view==='cabinet'&&!motion&&camera.position.distanceToSquared(framing)<1e-8
  const reframe=state.view==='gorge'?vertical!==(camera.aspect<.94):portrait!==(camera.aspect<1.1)
  if(world&&(home||reframe))reset()
  invalidate()
}
const asset=name=>'./assets/rock-materials/'+name
// Keep the generator and its seeds identical to the standalone material helpers.
// DataTexture adopts the worker's transferred buffer without a second copy.
function loadField(kind,size){
  if(!fields.has(kind)){
    const job=new RefinementWorker(()=>new Worker(new URL('./bake-field.js',import.meta.url),{type:'module'}))
    fields.set(kind,job.build({kind,size}).then(bytes=>{
      const tex=tile(bytes,size,size)
      if(kind==='pores')tex.userData.sandstoneRims=true
      return tex
    }).catch(error=>{fields.delete(kind);throw error}))
  }
  return fields.get(kind)
}
function tile(bytes,width,height,anisotropy=1){
  const tex=new T.DataTexture(bytes,width,height)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.anisotropy=anisotropy
  tex.needsUpdate=true
  return tex
}
// The optional originals stay separate on disk. Keep two linear maps on
// the GPU, with normal XY in RG and roughness or height in B.
async function packSurface(normal,scalar,channel,anisotropy) {
  const loader=new T.ImageLoader()
  const [basis,detail]=await Promise.all([normal,scalar].map(file=>loader.loadAsync(asset(file))))
  const {width,height}=basis,canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.setTransform(1,0,0,-1,0,height)
  const pixels=image=>{
    ctx.drawImage(image,0,0,width,height)
    return ctx.getImageData(0,0,width,height).data
  }
  const data=pixels(basis),values=pixels(detail)
  for(let k=0;k<data.length;k+=4)data[k+2]=values[k+channel]
  return tile(new Uint8Array(data.buffer),width,height,anisotropy)
}
function loadMaps(rock) {
  const source={gohrisch:'sandstone',basalt:'granite',concretion:'limestone',badland:'limestone',karst:'limestone',tufa:'limestone'}[rock]??rock
  const files=scans&&source==='sandstone'?['diff','nor_gl','rough'].map(type=>'rock_face_'+type+'_1k.jpg'):
    ['albedo','normal-opengl','roughness'].map(type=>source+'-'+type+'.webp')
  if(rock!=='gohrisch'&&scans)erosionMap??=packSurface('rock_pitted_mossy_nor_gl_1k.jpg','rock_pitted_mossy_disp_1k.jpg',0,2).catch(error=>{erosionMap=null;throw error})
  if(!textures.has(source))textures.set(source,Promise.all([
    new T.TextureLoader().loadAsync(asset(files[0])).then(tex=>{
      tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=4
      return tex
    }),
    packSurface(files[1],files[2],1,2)
  ]).catch(error=>{textures.delete(source);throw error}))
  return Promise.all([textures.get(source),rock==='gohrisch'?loadField('pores',768):erosionMap])
    .then(([[map,normal],surface])=>[map,normal,surface])
}
// Only bake selected surfaces. Share the pair across views and all LODs.
const finishes=new Map()
function loadFinish(type) {
  if(!finishes.has(type)){
    const job=new RefinementWorker(()=>new Worker(new URL('./bake-surface.js',import.meta.url),{type:'module'}))
    finishes.set(type,job.build({type,size:512,seed:421}).then(data=>{
      const maps=surfaceMaps(data),mean=[0,0,0]
      for(let j=0;j<data.albedo.length;j+=4)for(let i=0;i<3;i++)mean[i]+=data.albedo[j+i]
      maps.mean=mean.map(sum=>sum/(255*data.size*data.size))
      return maps
    }).catch(error=>{finishes.delete(type);throw error}))
  }
  return finishes.get(type)
}
function tintGravel(group,mat,rock) {
  const mean=mat.userData.surfaceMean
  for(const item of group.children) {
    const tint=item.material?.userData.gravelTint
    if(tint)tint.value.set(...(mean?mean.map((v,i)=>v/lithologies[rock].color[i]):[1,1,1]))
  }
}
async function material(rock) {
  if(params.has('raw'))return new T.MeshStandardMaterial({vertexColors:true,roughness:.92})
  const wild=state.view==='outcrop',cabinet=state.view==='cabinet'
  const occlusion=state.view!=='field'&&!params.has('legacy')
  const sourceCoordinates=(wild||cabinet||state.view==='stones'||(state.view==='cut'&&state.rock==='sandstone'&&state.form==='wall'))&&!params.has('legacy')
  const sandstone=rock==='sandstone'||rock==='gohrisch'
  const formation=sandstone&&(wild||state.view==='cut')?state.form:'wall'
  const waterline=cabinet?cases[state.kind].forms[state.variant].water??null:wild?-.09:null
  const finish=cabinet||params.has('legacy')?'':state.surface
  const arch=cabinet&&state.kind==='arch',landform=cabinet&&state.kind==='landform'
  const key=[rock,wild,waterline,cabinet,arch,landform,occlusion,sourceCoordinates,formation,finish].join('/')
  if(!materials.has(key)) materials.set(key,(async()=>{
    const joints=occlusion&&(!cabinet||arch||landform&&['sandstone','limestone'].includes(rock))&&(formation==='wall'||rock==='gohrisch')
    const fissures=(joints||landform)&&!finish?loadField('fractures',768):null
    if(finish){
      const [surface]=await Promise.all([loadFinish(finish),weatherReady])
      const dry=['varnish','laterite','dune'].includes(finish)
      const mat=stoneMaterial(rock,{surface,weather,waterline,sourceCoordinates,occlusion,joints,
        moss:wild&&!dry?.38:0,debug:params.get('debug')})
      mat.userData.surfaceMean=surface.mean
      return mat
    }
    const [[map,normalRoughness,normalHeight],laminae,fractures]=await Promise.all([
      loadMaps(rock),rock==='sandstone'?loadField('beds',768):null,fissures,weatherReady
    ])
    const erosion=normalHeight?{normalHeight,tile:rock==='gohrisch'?.72:1,strength:{granite:.65,basalt:.5,concretion:.34,badland:.62,karst:.5}[rock]??(rock==='gohrisch'?1.14:.89),
      stochastic:occlusion&&params.has('stochastic')}:null
    const mat=stoneMaterial(rock,{strength:landform?.82:cabinet?{basalt:.4,karst:.35}[rock]??.55:.87,map,normalRoughness,weather,erosion,waterline,
      tile:scans&&sandstone?2.38:undefined,faceScan:scans&&sandstone,
      moss:landform?({basalt:.65,karst:.55,granite:.77,limestone:.27}[rock]??0):cabinet?({gohrisch:.87,sandstone:.035,limestone:.34,basalt:.52,karst:.3,concretion:.5,tufa:.4}[rock]??0):wild?(rock==='gohrisch'?.52:.94):occlusion?0:.32,debug:params.get('debug'),occlusion,sourceCoordinates,
      fractures,joints,formation,laminae:rock==='sandstone'?laminae:null})
    return arch?crownMaterial(mat,weather,rock):mat
  })().catch(error=>{materials.delete(key);throw error}))
  return materials.get(key)
}
function dispose(root) {
  if(!root)return
  scene.remove(root)
  root.traverse(m=>{
    if(!m.isMesh)return
    m.geometry.dispose()
    m.userData.stable?.dispose()
    if(!m.userData.shared){m.material.map?.dispose();m.material.dispose()}
  })
}
async function legacy() {
  const centerline=[[-5,-1],[5,-1],[5,1],[-5,1]].map(([x,z])=>({x,z}))
  const plan=planLandscaping({centerline,closed:true,settings:{preset:'cliff',quality:'high',seed:state.seed}})
  const c=await new RefinementWorker().build({plan,terrain:'flat',options:{rockType:state.rock,cellM:.16,targetTriangles:12500}})
  const raw=c.meshes[0]
  raw.colors=new Float32Array(raw.positions.length).fill(.42)
  return {cells:[raw],metrics:{triangles:raw.indices.length/3,drawCalls:1},fines:[]}
}
// Share the camera, renderer, history, demand-driven frames and lighting rig
// across the rock gallery, the line editor and the soil study.
function activeStudy(){
  if(state.view==='gorge')return gorges[state.gorge]
  if(state.view==='bank')return banks[state.bank]
  if(state.view==='soil')return {...profiles[state.preset],place:'Soil profile'}
  return cases[state.kind].forms[state.variant]
}
function surveyControls(view){
  const bank=view==='bank',soil=view==='soil',gorge=view==='gorge'
  $('#gorges').hidden=$('#collapse').hidden=$('#walk').hidden=!gorge
  controls.enabled=!gorge
  $('#distance').value=state.walk
  $('#landforms').hidden=$('#wear').hidden=$('#shape-line').hidden=!bank
  $('#horizons').hidden=$('#profile-note').hidden=!soil
  $('#grove').hidden=!bank
  $('#grove').setAttribute('aria-pressed',String(hasTrees(state)))
  $('#level').hidden=!bank||banks[state.bank].water===null
  $('#restore-line').hidden=!bank||!state.edits
  $('#water').value=state.water
  $('#erosion').value=state.erosion
  if(!bank&&!soil&&!gorge)return
  $('#refit').hidden=$('#try-slab').hidden=true
  const place=activeStudy()
  $('h1').textContent=place.title??place.label
  $('#eyebrow').textContent=place.place
  $('#caption').textContent=place.note
  updateGuide()
}
async function canyon(token){
  const start=performance.now(),rock=activeStudy().material
  const key='gorge/'+rock
  weatherReady??=loadField('weather',512).then(tile=>{weather=tile})
  if(!materials.has(key))materials.set(key,(async()=>{
    if(params.has('raw'))return new T.MeshStandardMaterial({vertexColors:true,roughness:.92})
    const [[map,normalRoughness,pores],fractures]=await Promise.all([loadMaps(rock),loadField('fractures',768),weatherReady])
    return gorgeMaterial(rock,{map,normalRoughness,pores,weather,fractures,
      faceScan:scans&&rock!=='limestone',waterDistance:true,debug:params.get('debug')})
  })().catch(error=>{materials.delete(key);throw error}))
  const [ready,mat,aggregate]=await Promise.all([prepareGorge(state,token),materials.get(key),prepareAggregate(rock),graphics,weatherReady])
  if(token!==revision||!ready)return
  let elapsed=0
  function report({triangles,draws,closed}){
    canvas.dataset.rockTriangles=triangles
    canvas.dataset.closedTriangles=closed
    canvas.dataset.hidden=closed-triangles
    stats.textContent=triangles.toLocaleString('en-US')+' tris · '+draws+' draws\n'+canvas.dataset.backend+' · '+elapsed+' ms'
    sun.shadow.needsUpdate=true
    stats.title='Rock meshes before frustum culling. Water, gravel and plants are separate. Download includes the closed backs.'
  }
  const opening=world?.userData.gorge?.rockfall===false&&ready.plan.rockfall&&!needsFraming
  const next=gorgeStage(ready,{mat,aggregate,weather,camera,invalidate,report,fail,live:()=>token===revision})
  gorgeLighting({sun,rim,skyLight,scene},ready.plan)
  dispose(world)
  world=next
  scene.add(next)
  surfaceSettled=true
  canvas.dataset.surface='full'
  completed=displayed=token
  elapsed=Math.round(performance.now()-start)
  report(next.userData)
  if(needsFraming){reset();needsFraming=false}
  else walk(state.walk)
  if(opening&&!matchMedia('(prefers-reduced-motion: reduce)').matches)replay(false)
  $('#export').disabled=false
  invalidate()
}

async function survey(token){
  const bank=state.view==='bank',start=performance.now()
  // Keep the long-term scour level separate from the water visible now.
  const geometry=bank?bankWorker.build(bankPlan({...state,water:50})):
    profileWorker.build({preset:state.preset,lod:state.lod,seed:state.seed,profile:state.profile})
  weatherReady??=loadField('weather',512).then(tile=>{weather=tile})
  const detail=bank?loadFinish({chalk:'travertine',slate:'slate',loess:'laterite',sandstone:'dune'}[state.bank]):null
  const gravel=bank?prepareAggregate({chalk:'limestone',slate:'granite'}[state.bank]??'sandstone'):null
  const fractures=bank&&state.bank!=='loess'?loadField('fractures',768):null
  const [raw,skin,chips,cracks]=await Promise.all([geometry,detail,gravel,fractures,weatherReady,graphics])
  if(token!==revision||!raw)return
  const next=bank?bankStage(raw,weather,camera,params.get('debug'),skin,chips,hasTrees(state),cracks):profileStage(raw,weather)
  next.userData.setWater?.(state.water)
  const range=bank?13.5:3.85
  Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,near:.1,far:90})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.needsUpdate=true
  sun.shadow.radius=bank?1.34:2.5
  sun.shadow.normalBias=bank?.012:.003
  sun.target.position.set(0,bank?2:1,0)
  const coast=bank&&state.bank==='chalk'
  sun.position.set(bank?(coast?13.6:-14.8):-6,bank?10.3:8,bank?6.28:7)
  sun.intensity=bank?3.7:3.2
  skyLight.intensity=bank?1.68:1.88
  skyLight.color.set(0xd9e9ff)
  skyLight.groundColor.set(0xe4c6a9)
  rim.visible=true
  rim.position.set(4,5,-5)
  rim.intensity=bank?1.78:1.45
  scene.background.set(bank?0x9cadb5:0x21292b)
  scene.fog=bank?new T.Fog(0x9cadb5,17,36):new T.Fog(0x21292b,7,13)
  dispose(world)
  world=next
  scene.add(next)
  surfaceSettled=true
  canvas.dataset.surface='full'
  completed=displayed=token
  if(needsFraming){reset();needsFraming=false}
  const tris=bank?raw.wall.triangles:raw.triangles
  canvas.dataset.rockTriangles=tris
  delete canvas.dataset.closedTriangles
  delete canvas.dataset.hidden
  $('#export').disabled=!bank
  stats.title=bank?'Cut bank mesh only. The river bed, loose rocks, water and plants are separate.':'Front soil section only. The display stand and sides are separate.'
  stats.textContent=tris.toLocaleString('en-US')+' tris · 1 draw\n'+canvas.dataset.backend+' · '+Math.round(performance.now()-start)+' ms'
  invalidate()
}
function beginLoad(surfaceOnly=false){
  const {view,rock,surface}=state
  delete canvas.dataset.ready
  canvas.setAttribute('aria-busy','true')
  preparing({state,legacy:params.has('legacy'),place:activeStudy(),rock:names[rock],scene:views[view][0],
    finish:$('#finish').hidden?null:surfaceTypes[surface]},surfaceOnly)
}
async function build(home=false,waitForSurface=true) {
  // A slider or detail change can supersede a scene before its first frame.
  // Keep the new camera request until that scene actually replaces the old one.
  needsFraming||=home
  const token=++revision
  changingSurface=false
  const {view,rock,lod,environment}=state
  worker.cancel();profileWorker.cancel()
  if(view!=='bank')bankWorker.cancel()
  if(view!=='gorge')gorgeWorker.cancel()
  const stage=view==='outcrop'&&environment==='graybox'
  section=null
  $('#export').disabled=true
  stats.textContent=''
  const cabinet=view==='cabinet',land=view==='bank'||view==='soil'||view==='gorge'
  document.body.dataset.scene=view
  document.body.classList.toggle('cabinet',cabinet)
  $('#kinds').hidden=$('#variant').hidden=$('#process').hidden=!cabinet
  $('#export').hidden=!cabinet&&view!=='bank'&&view!=='gorge'
  $('#export').title=view==='gorge'?'Download the closed gorge walls, bed, blocks and station plan as GLB':view==='bank'?'Download the bank wall with vertex colors and its editable line as GLB':'Download the rock formation with vertex colors as a GLB file'
  stats.title='Triangle count and draw calls for the rocks, renderer and scene build time'
  $('#palette').hidden=cabinet||land
  $('#finish').hidden=cabinet||land||params.has('legacy')||params.has('raw')
  $('#surface').value=state.surface
  if(cabinet)labels()
  $('#terrain').hidden=view!=='field'
  $('#backdrop').hidden=view!=='outcrop'
  $('#environment').value=environment
  $('#profile').hidden=!['outcrop','cut','soil'].includes(view)||params.has('legacy')
  $('#profile').value=state.profile
  $('.mode').hidden=!cabinet&&$('#profile').hidden&&view!=='bank'&&view!=='gorge'
  $('#turn').hidden=view!=='cut'
  const elbe=rock==='gohrisch'
  const forms=elbe?['wall','alcove']:rock==='sandstone'?['wall','shelf','pillar']:['wall']
  if(!forms.includes(state.form))state.form='wall'
  beginLoad()
  for(const opt of $('#form').options) {
    opt.hidden=!forms.includes(opt.value)
    if(opt.value==='wall')opt.textContent=elbe?'Ledges':'Wall'
  }
  $('#form').hidden=(!elbe&&rock!=='sandstone')||!['outcrop','cut'].includes(view)||params.has('legacy')
  $('#form').value=state.form
  surveyControls(view)
  editor.refresh()
  gallery.sync()
  for(const key of ['view','rock','kind','bank','preset','gorge','collapse']) for(const el of document.querySelectorAll('[data-'+key+']'))
    el.setAttribute('aria-pressed',el.dataset[key]===state[key])
  $('#number').textContent=state.seed
  $('#seed').title='Keep this scene and generate another variation · Seed '+state.seed
  $('#seed').setAttribute('aria-label','New variation, current seed '+state.seed)
  separation.value=state.pull
  $('#lod').value=lod;$('#slope').value=state.slope
  if(view==='gorge')return canyon(token).catch(error=>{if(token===revision)throw error})
  if(land)return survey(token).catch(error=>{if(token===revision)throw error})
  sun.shadow.normalBias=.006
  const game=['outcrop','cut'].includes(view)&&state.profile==='game'
  const tiers=!game&&needsFraming&&['outcrop','cut'].includes(view)&&lod!=='far'&&!params.has('legacy')?['far',lod]:[lod]
  for(const tier of tiers) {
    const plan=cabinet?cabinetPlan(state):makePlan({...state,lod:tier})
    const slice=view==='cut'&&plan.cliff?.detach&&!params.has('legacy')
    $('#refit').hidden=!slice
    $('#try-slab').hidden=view!=='cut'||slice||params.has('legacy')
    updateGuide()
    if(plan.cliff&&params.has('dense'))plan.cliff.targetTriangles=0
    plan.joints=!params.has('legacy')&&!params.has('raw')&&(cabinet?state.kind==='arch'||state.kind==='landform':
      view!=='field'&&(rock!=='sandstone'||view==='stones'||state.form==='wall'))
    if(view!=='field'&&!cabinet)plan.occlusion={groundY:view==='outcrop'?-.15:0,resolution:game?192:tier==='far'?192:256,radius:.84,directions:game?10:tier==='near'?15:tier==='mid'?11:8}
    const t=performance.now()
    // Start the geometry worker before other requests, especially surface images.
    const geometry=params.has('legacy')?legacy():worker.build({...plan,revision:token})
    weatherReady??=loadField('weather',512).then(tile=>{weather=tile})
    const gravel=view==='outcrop'?prepareAggregate(rock):null
    // A cold color map and the geometry can travel independently. Attach
    // both rejection handlers immediately, even for superseded requests.
    const maps=params.has('raw')?null:material(cabinet?plan.rock:rock)
      .then(full=>({full}),error=>({error}))
    const batch=await Promise.all([geometry,gravel,weatherReady,graphics]).catch(error=>{
      if(token===revision)throw error
    })
    if(token!==revision||!batch?.[0])return
    const [result,aggregate]=batch
    const surface=params.has('raw')?await material(rock):previewMaterial(!!result.cells[0]?.visibility)
    if(token!==revision)return
    const elapsed=performance.now()-t
    if(slice) {
      // The exploded slab does not touch the studio ground. Remove the
      // placement shadow and preserve even illumination on its cut face.
      result.objects[0].supports=[]
      const {visibility,normals,ranges}=result.cells[0]
      for(let j=0;j<ranges[0].vertices;j++)visibility[j]=.5+.5*normals[3*j+1]
    }
    const next=cabinet?cabinetStage(plan,state,weather,result,camera):setting(plan,view,result,weather,aggregate,camera,environment)
    if(view==='outcrop')tintGravel(next,surface,rock)
    if(view==='outcrop'&&!elbe&&!game&&!params.has('debug')&&!params.has('raw')&&!params.has('flatMoss')) {
      const moss=mossCover(plan,result,weather)
      if(moss){moss.layers.set(1);next.add(moss)}
    }
    let hidden=0
    const rockMeshes=[]
    for(const cell of result.cells) {
      // Physics, growth surfaces and the section all retain the closed mesh.
      // Only a terrain-bound draw may substitute the conservative index set.
      const render=view==='outcrop'&&cell.ranges&&!params.has('closed')?visibleIndices(cell,plan.terrain):null
      hidden+=render?.removedTriangles??0
      const m=mesh(render?{...cell,...render}:cell,surface)
      if(cabinet&&state.kind==='arch'){
        crownCover(cell,m.geometry,plan.seed,state.variant)
      }
      if(cabinet&&(state.variant==='seaArch'||state.variant==='seaStack'))m.layers.set(1)
      if(view==='outcrop'&&cell.ranges) {
        m.layers.set(1)
        // Fill depth before shading the terrain behind the wall.
        m.renderOrder=-2
      }
      if(slice) {
        section={object:m,geometry:m.geometry,range:cell.ranges[0],travel:2.6}
        // The raycast bounds must include both extremes of the slider.
        m.geometry.boundingBox.min.z-=section.travel
        m.geometry.boundingBox.getBoundingSphere(m.geometry.boundingSphere)
        refit()
      }
      m.castShadow=m.receiveShadow=true;m.userData.shared=!params.has('raw')
      next.add(m)
      rockMeshes.push(m)
    }
    const field=view==='field'
    const range=cabinet?(state.kind==='arch'||state.kind==='landform'?9.5:7.4):field?25:view==='stones'?4.2:9
    Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,near:.1,far:90})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.needsUpdate=true
    sun.shadow.radius=view==='stones'?4:2.1
    sun.target.position.set(0,0,field?-6:0)
    sun.position.set(view==='cut'?10:11.9,10.15,view==='cut'?-9:7.85).multiplyScalar(field?2:1)
    const studio=view==='stones'||view==='cut'
    if(studio)sun.position.x=-6
    const soft=elbe&&view==='outcrop'
    if(soft)sun.position.set(-9.57,7.63,6.82)
    sun.intensity=soft?3.26:3.46
    skyLight.intensity=soft?2.48:2.23
    skyLight.color.set(soft?0xe5edfa:0xd3e7ff)
    skyLight.groundColor.set(soft?0xcebcad:0xbdb6b0)
    if(soft)rim.position.set(6.43,3.98,6.3)
    else rim.position.set(-5.3,6.1,-8.7)
    rim.intensity=soft?.78:1.42
    scene.fog=view==='outcrop'?new T.Fog(0x9aaca1,camera.aspect<1.1?20:11.83,39):field?new T.FogExp2(0xd2d8ca,.005):new T.Fog(0x282e2d,view==='cut'?14:8.46,view==='cut'?23:15)
    scene.background.set(view==='outcrop'?0xdce9ef:studio?0x282e2d:0x333e39)
    if(cabinet) {
      // Low raking light reads the relief. The cool rim separates dark
      // basalt from the horizon.
      sun.position.set(-9.8,8.1,6.9);sun.intensity=3.9
      rim.position.set(7.2,5.1,-7.4);rim.intensity=state.kind==='basalt'?2.6:1.5
      skyLight.intensity=1.95;skyLight.color.set(0xd6e4f5);skyLight.groundColor.set(0x9b948d)
      if(state.kind==='landform'){
        sun.position.set(-7.8,9.43,5.4)
        sun.intensity=3.64
        rim.intensity=2.24
        skyLight.intensity=2.28
        skyLight.groundColor.set(0xb9a993)
      }
      if(state.kind==='arch'){
        // Reflected daylight reaches the underside from the pale ground.
        const gate=state.variant==='gate'
        skyLight.intensity=gate?2.82:2.08
        skyLight.groundColor.set(gate?0xeed7bd:0xc2bdb2)
        rim.position.set(6.7,gate?-8.1:2.49,-8.7)
        rim.intensity=gate?3.11:1.28
        sun.intensity=gate?3.43:3.64
      }
    }
    rim.visible=stage||cabinet
    if(cabinet){scene.fog=null;scene.background.set(0x8d9aa4)}
    if(stage){
      scene.fog=new T.Fog(0x84919b,camera.aspect<1.1?20:12.1,38)
      scene.background.set(0xa6b6bf)
    }
    dispose(world)
    world=next;scene.add(next)
    surfaceSettled=params.has('raw')
    canvas.dataset.surface=surfaceSettled?'raw':'preview'
    displayed=token
    if(needsFraming){reset();needsFraming=false}
    if(!cabinet)surfaceTitle()
    const captions={shelf:'Thin beds and a projecting ledge',pillar:'An isolated pillar split by steep joints'}
    if(!cabinet)$('#caption').textContent=slice?'The broken faces fit together tooth for tooth.':view!=='outcrop'?views[view][1]:
      elbe?(state.form==='alcove'?'A sheltered alcove with honeycomb weathering':'Dark ledges and pale, undercut beds'):
      rock==='sandstone'?captions[state.form]??views[view][1]:'Jointed rock, fresh falls and river gravel'
    const {drawCalls}=result.metrics,triangles=result.metrics.triangles-hidden
    canvas.dataset.hidden=hidden
    canvas.dataset.closedTriangles=result.metrics.triangles
    stats.textContent=tier!==lod?'Preview · refining…':triangles.toLocaleString('en-US')+' tris · '+drawCalls+' draw'+(drawCalls===1?'':'s')+'\n'+canvas.dataset.backend+' · '+Math.round(elapsed)+' ms'
    invalidate()
    let finalSurface
    if(maps){
      const type=state.surface
      // Keep the same geometry visible and orbitable while the PBR maps load.
      const current=()=>token===revision&&world===next&&type===state.surface
      finalSurface=maps.then(({full,error})=>{
        if(!current())return
        if(error)throw error
        for(const item of rockMeshes)item.material=full
        if(view==='outcrop')tintGravel(next,full,rock)
        surfaceSettled=true
        canvas.dataset.surface='full'
        invalidate()
      }).catch(error=>{
        if(!current())return
        surfaceSettled=true
        stats.textContent+='\nSurface unavailable · preview'
        console.warn('Using the interactive preview surface',error)
        invalidate()
      })
    }
    if(tier===lod) {
      completed=token
      $('#export').disabled=!cabinet
      canvas.dataset.rockTriangles=triangles
      if(waitForSurface)await finalSurface
    }
  }
}
function labels() {
  const entry=cases[state.kind],place=entry.forms[state.variant]
  $('h1').textContent=place.title
  $('#caption').textContent=place.note
  $('#eyebrow').textContent=entry.name+' · '+place.place
  const select=$('#variant')
  select.replaceChildren(...Object.entries(entry.forms).map(([value,{label}])=>new Option(label,value)))
  select.value=state.variant
  const [name,low,input,high]=$('#process').children
  const title=place.process??entry.process,ends=place.ends??entry.ends
  name.textContent=title;low.textContent=ends[0];high.textContent=ends[1]
  input.value=state.process;input.setAttribute('aria-label',title)
}
// Dragging queues one rebuild at a time. The latest value always wins.
let running=false,waiting=false
async function rebuild() {
  if(running){waiting=true;return}
  running=true
  try {do{waiting=false;await build(false,false)}while(waiting)}
  catch(e){fail(e)}
  finally{running=false}
}
$('#process input').addEventListener('input',e=>{state.process=e.target.valueAsNumber;rebuild()})
$('#process input').addEventListener('change',remember)
function show(kind,variant) {
  select({kind,variant:variant??Object.keys(cases[kind].forms)[0],
    process:kind===state.kind?state.process:formations[kind].value})
}
for(const b of document.querySelectorAll('[data-kind]')){
  b.title+=' · Select again for the next example'
  b.onclick=()=>{
    const kind=b.dataset.kind
    if(kind!==state.kind)return show(kind)
    const variants=Object.keys(cases[kind].forms)
    show(kind,variants[(variants.indexOf(state.variant)+1)%variants.length])
  }
}
$('#variant').onchange=e=>show(state.kind,e.target.value)
$('#export').onclick=async()=>{
  const token=revision
  try {
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    if(token!==revision||token!==completed)return
    const bank=state.view==='bank',gorge=state.view==='gorge',name=gorge?'gorge-'+state.gorge+'-'+state.collapse:bank?'bank-'+state.bank:state.kind+'-'+state.variant
    const filename=['geolojs',name,state.seed,state.lod].join('-')+'.glb'
    const group=new T.Group()
    for(const m of world.children)if(bank?m.userData.rails:m.userData.ranges||gorge&&m.userData.bed) {
      const g=new T.BufferGeometry(),source=m.userData.stable??m.geometry
      for(const name of ['position','normal','color'])g.setAttribute(name,source.getAttribute(name))
      if(bank)g.setAttribute('bankMask',m.geometry.getAttribute('bankMask'))
      g.setIndex(gorge&&m.userData.full?new T.BufferAttribute(m.userData.full,1):m.geometry.index)
      const part=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}))
      part.name=m.name;group.add(part)
    }
    group.name='GeoloJS '+name
    if(gorge)group.userData.geolojs={gorge:world.userData.gorge}
    if(!bank&&(world.userData.arch||world.userData.landform))group.userData.geolojs=world.userData.arch??world.userData.landform
    if(bank){
      group.userData.geolojs={
        cliffLine:bankPlan({...state,water:50}),
        visibleWaterLevel:bankPlan(state).waterLevel,
        maskChannels:['soil','wetness','fracture','cover']
      }
    }
    const data=await new GLTFExporter().parseAsync(group,{binary:true})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
    link.download=filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),4000)
  }catch(e){fail(e)}
}
function fail(e){
  gallery.finish()
  canvas.setAttribute('aria-busy','false')
  if(!canvas.dataset.ready){
    displayed=0
    unavailable()
  }
  stats.textContent=e.message
  console.error(e)
}
// Commit one entry per choice, never per frame or pointer movement.
function remember(){
  const url=studyURL(location.href,state)
  if(url.href!==location.href)history.pushState(null,'',url)
}
const walk=walkControls({canvas,camera,controls,state,current:()=>displayed===revision?world?.userData:null,stop,invalidate,remember})
const editor=lineEditor({camera,canvas,state,current:()=>displayed===revision?world:null,select,invalidate,stop})
const gallery=browseStudies({state,select,stop,present})
function select(next,fromHistory=false) {
  const keys=Object.keys(next).filter(key=>next[key]!==state[key])
  if(!keys.length)return
  Object.assign(state,next)
  if(state.view==='gorge'&&keys.length===1&&keys[0]==='walk'){
    stop();walk(state.walk,true)
  }else if(state.view==='bank'&&keys.length===1&&keys[0]==='water'){
    $('#water').value=state.water
    setWater()
  }else if(keys.every(key=>key==='pull'||key==='surface')){
    separation.value=state.pull
    if(keys.includes('pull'))refit()
    if(keys.includes('surface')){
      gallery.sync()
      $('#surface').value=state.surface
      changeSurface()
    }
  }else{
    stop()
    // A choice made during a drag supersedes any queued slider rebuild.
    waiting=false
    build(keys.some(key=>['view','rock','seed','form','kind','variant','bank','preset','gorge'].includes(key))).catch(fail)
  }
  if(!fromHistory)remember()
}
window.addEventListener('popstate',()=>select(readStudy(new URLSearchParams(location.search)),true))

function updateGuide(){
  const {view}=state
  const slab=!$('#refit').hidden
  const hint={
    gorge:'Use Next stop to jump to a viewpoint. Scroll or press W and S to walk. Drag to look around. Before restores the wall. After shows the fall. Select After again to replay it. Download 3D saves the gorge as a GLB file.',
    bank:'Choose Edit line. Drag the upper points to change the height and the lower points to shift a bend. Restore returns to the original path. Download saves the bank wall and its line in a GLB file.',
    soil:'Compare the exposed layers and zoom in to see roots, stones and fine grain. The survey rod is one metre tall.',
    cabinet:state.kind==='arch'?'Play the camera tour to travel through the opening. Select Natural arches again to see the next shape. Download 3D saves the stone alone.':
      'Select the same family again to step through its examples. Drag the slider to reshape the rock. Download 3D saves a GLB file.',
    cut:slab?'Drag the slab itself or use Move slab. Drag the wall to rotate it. Flip shows the other side.':
      'Choose Try sandstone slab to pull a piece out of the wall. Flip shows the other side.',
    outcrop:'Pick a rock for its shape and natural color. Surface changes only the finish. Choose a rock again to restore its own surface.',
    stones:'Compare the same rock as a boulder, a slab and river pebbles. Surface changes the finish on every piece.',
    field:'Slope changes the ground. Measured uses the original heights. Compare the stones on flat or steeper ground.'
  }
  $('#tip').textContent=hint[view]
  const walking=view==='gorge'
  $('#drag-label').textContent=walking?'Look':'Rotate'
  $('#drag-tip').textContent=walking?'Drag to turn your head.':slab?'Drag the wall.':'Drag the rock.'
  $('#scroll-label').textContent=walking?'Walk':'Zoom'
  $('#scroll-tip').textContent=walking?'Scroll, press W or S, or use Walk.':'Scroll or pinch.'
  canvas.setAttribute('aria-label',walking?'Walk through the gorge. Drag to look around. Scroll or press W and S to move.':
    'Interactive rock study. Drag to rotate and scroll or pinch to zoom.')
  $('.hint span').classList.toggle('slab-hint',slab)
  $('.hint span').firstChild.textContent=view==='gorge'?'Drag to look around ':slab?'Drag slab to move ':'Drag to rotate '
  $('.hint span').lastChild.textContent=view==='gorge'?' Scroll to walk':slab?' Drag wall to rotate':' Scroll to zoom'
  $('#detail-tip').textContent=$('#profile').hidden?
    'Low detail uses fewer triangles.':'Low detail uses fewer triangles. Try Light mesh for games or Full mesh for close-ups.'
  $('#finish').classList.toggle('custom',!!state.surface)
}
$('#title').addEventListener('beforetoggle',()=>{
  $('#copy span').textContent='Copy scene link'
  $('#share-url').hidden=true
})
$('#copy').onclick=async()=>{
  const link=studyURL(location.href,state).href
  try{
    await navigator.clipboard.writeText(link)
    $('#copy span').textContent='Link copied'
  }catch{
    const input=$('#share-url')
    input.hidden=false
    input.value=link
    input.select()
    $('#copy span').textContent='Select and copy below'
  }
}
function surfaceTitle(){
  const finish=$('#finish').hidden?null:surfaceTypes[state.surface]
  $('h1').textContent=finish?.label??names[state.rock]
  $('#eyebrow').textContent=views[state.view][0]+(finish?' · '+names[state.rock].toUpperCase()+' FORM':'')
}
// A material change must not re-extract the cliff or reset the camera.
async function changeSurface(){
  updateGuide()
  if(!world||completed!==revision)return build().catch(fail)
  const before=revision,type=state.surface,target=world
  const current=()=>before===revision&&type===state.surface&&world===target
  changingSurface=true
  surfaceSettled=false
  beginLoad(true)
  try {
    const mat=await material(state.rock)
    if(!current())return
    for(const item of target.children)if(item.userData.ranges)item.material=mat
    tintGravel(target,mat,state.rock)
    surfaceTitle()
    canvas.dataset.surface='full'
  }catch(error){
    if(!current())return
    stats.textContent+='\nSurface unavailable · preview'
    console.warn('Using the interactive preview surface',error)
  }finally{
    if(current()){
      surfaceSettled=true
      changingSurface=false
      invalidate()
    }
  }
}
for(const b of document.querySelectorAll('[data-gorge]'))b.onclick=()=>select({gorge:b.dataset.gorge,walk:0,collapse:'fallen'})
for(const b of document.querySelectorAll('[data-collapse]'))b.onclick=()=>{
  if(b.dataset.collapse==='fallen'&&state.collapse==='fallen')replay()
  else select({collapse:b.dataset.collapse})
}
for(const b of document.querySelectorAll('[data-bank]'))b.onclick=()=>{
  const bank=b.dataset.bank
  if(bank!==state.bank)select({bank,edits:'',water:50,erosion:Math.round(banks[bank].erosion*100)})
}
for(const b of document.querySelectorAll('[data-preset]'))b.onclick=()=>select({preset:b.dataset.preset})
function setWater(){
  if(displayed===revision)world?.userData.setWater?.(state.water)
  editor.refresh()
  invalidate()
}
$('#water').oninput=e=>{state.water=e.target.valueAsNumber;setWater()}
$('#erosion').oninput=e=>{state.erosion=e.target.valueAsNumber;rebuild()}
$('#water').onchange=$('#erosion').onchange=remember
$('#restore-line').onclick=()=>select({edits:''})
$('#grove').onclick=()=>select({trees:hasTrees(state)?'off':'on'})
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>select({view:b.dataset.view})
for(const b of document.querySelectorAll('[data-rock]'))b.onclick=()=>select({rock:b.dataset.rock,surface:''})
for(const key of ['lod','slope','form','environment','profile','surface'])$('#'+key).onchange=e=>select({[key]:e.target.value})
$('#seed').onclick=()=>select({seed:state.seed===Number.MAX_SAFE_INTEGER?0:state.seed+1})
$('#try-slab').onclick=()=>{
  select({rock:'sandstone',form:'wall',surface:'',pull:74})
  separation.focus({preventScroll:true})
}
$('#reset').onclick=()=>{
  if(state.view==='gorge')state.walk=0
  reset()
  if(state.view==='gorge')remember()
}
$('#move').onclick=()=>{
  if(motion){stop();return}
  if(state.view==='gorge'){
    if(!world?.userData.walk||displayed!==revision)return
    if(state.walk>98)state.walk=0
    motion={walk:true,from:state.walk,to:100,duration:Math.max(1200,(100-state.walk)*279)}
    setMotion(true);invalidate();return
  }
  const arch=state.view==='cabinet'&&state.kind==='arch'
  // A visitor can be looking at a joint from centimetres away. Start the
  // track from a known clear approach if either entrance is out of view.
  if(arch&&(Math.abs(camera.position.z)<5.4||Math.abs(camera.position.x)>14))reset()
  motion={from:camera.position.clone()}
  if(arch)Object.assign(motion,archTour(state.variant,camera.position,controls.target))
  else if(state.view==='bank'){
    const path=(start,points)=>new T.CatmullRomCurve3([start.clone(),...points.map(p=>new T.Vector3(...p)),start.clone()])
    const h=activeStudy().aim[1]
    motion.eye=path(camera.position,[[-6.3,h+3.1,10.4],[-4.8,2.4,6.23],[-1.4,1.23,4.76],[2.67,1.28,5.48],[6.36,h+1.38,7.69],[5.16,h+4.4,12.4]])
    motion.aim=path(controls.target,[[-3.1,h+.38,.42],[-2.1,h,-.5],[-.26,1.1,-.8],[3.58,.61,1.12],[3.1,h,1.24],[.14,h+.32,0]])
  }else if(state.view==='outcrop'&&camera.position.z>4&&state.rock!=='gohrisch') {
    // Trace the deposit down to the actual slab, across the creek and
    // onto the crushed path. Keep focus and camera on separate splines.
    const path=(start,points)=>new T.CatmullRomCurve3([start.clone(),...points.map(p=>new T.Vector3(...p)),start.clone()])
    motion.eye=path(camera.position,[[-4.7,1.85,8.05],[-3.63,1.42,5.71],[-1.87,.76,5.46],
      [-.41,.65,5.8],[1.51,.59,7.53],[3.23,.86,8.28],[4.1,1.58,9.43],[2.5,2.16,11.5],[-1.75,2.39,11.68]])
    motion.aim=path(controls.target,[[-1.55,1.35,1.46],[-1.62,.75,1.75],[-.62,.08,3.84],
      [1.13,.077,4.87],[2.91,.02,6.52],[3.46,.14,6.29],[2.88,.62,3.83],[.74,1.4,1.44],[-.59,1.56,1.32]])
  }
  setMotion(true)
  invalidate()
}
controls.addEventListener('change',invalidate)
controls.addEventListener('start',stop)
const layout=new ResizeObserver(()=>{if(ready)resize()})
// Three forwards both WebGL context loss and WebGPU device loss here.
function restoreGraphics(){
  if(canvas.dataset.lost)return
  ready=false
  canvas.dataset.lost='true'
  delete canvas.dataset.ready
  worker.cancel();bankWorker.cancel();profileWorker.cancel();gorgeWorker.cancel()
  const tries=Number(sessionStorage.getItem('geolo:context-retries')||0)
  if(tries>=2){unavailable();stats.textContent='Graphics unavailable. Reload to retry.';return}
  unavailable(true)
  sessionStorage.setItem('geolo:context-retries',String(tries+1))
  stats.textContent='Restoring graphics…'
  setTimeout(()=>location.reload(),350)
}
renderer.onDeviceLost=restoreGraphics
async function initGraphics(){
  await renderer.init()
  if(canvas.dataset.lost)return
  canvas.dataset.backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  resize()
  ready=true
  layout.observe(canvas)
}
// Renderer startup, geometry, material fields and texture fetches are independent.
graphics=initGraphics()
if(params.has('qa'))window.study={scene,camera,renderer,controls,state,build,reset,invalidate,T,sun,loadMaps,get weather(){return weather},stoneMaterial}
build(true).catch(fail)
