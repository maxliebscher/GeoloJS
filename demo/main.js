import * as T from 'three/webgpu'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {mesh} from '../src/three.js'
import {visibleIndices} from '../src/buried.js'
import {stoneMaterial,weatherTexture,laminaTexture,sandstonePoreTexture} from '../src/webgpu.js'
import {GeologyWorker,RefinementWorker} from '../src/client.js'
import {planLandscaping} from '../src/landscaping-planner.js'
import {makePlan,setting} from './world.js'
import {mossCover} from './moss.js'
import {prepareAggregate} from './ground.js'
import {cases,cabinetPlan,cabinetStage} from './cabinet.js'
import {formations,surfaceTypes,lithologies} from '../src/index.js'
import {surfaceMaps} from '../src/webgpu.js'
import {readStudy,studyURL} from './study-url.js'

const $=q=>document.querySelector(q),params=new URLSearchParams(location.search)
const state=readStudy(params)
const views={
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
const compact=matchMedia('(max-width:1299px)')
function placeStats(){
  $(compact.matches?'#title':'header').append(stats)
}
compact.addEventListener('change',placeStats)
placeStats()
const separation=$('#separation')
separation.value=state.pull
const renderer=new T.WebGPURenderer({canvas,antialias:true,forceWebGL:params.has('gl')})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,160)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=Math.PI*.493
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
const weather=weatherTexture()
let laminae,erosionMap,sandstoneRelief
let world,revision=0,frame=0,last=-Infinity,motion=null,ready=false,completed=0
let section=null,changingSurface=false
// Exploded view of the same joint at the section plane. Translation only.
// Update the contiguous range for the slice without rebuilding the wall.
function refit() {
  if(!section)return
  const {geometry,range}=section
  const {position,rockPosition}=geometry.attributes
  const start=3*range.vertex,count=3*range.vertices
  const pull=Number(separation.value)*.026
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
function invalidate() {
  if(!frame&&ready)frame=requestAnimationFrame(draw)
}
function draw(time) {
  frame=0
  if(time-last<1000/60-.6){invalidate();return}
  last=time
  if(motion) {
    // A queued frame can carry a timestamp earlier than the click.
    // Use the animation clock for both endpoints of the interval.
    motion.start??=time
    const t=Math.min(1,(time-motion.start)/(motion.eye?20100:7600))
    if(motion.eye) {
      const u=t-Math.sin(t*2*Math.PI)*.42/(2*Math.PI)
      motion.eye.getPoint(u,camera.position)
      motion.aim.getPoint(u,controls.target)
    }else{
      const a=.5-.5*Math.cos(t*2*Math.PI)
      camera.position.copy(motion.from).sub(controls.target).applyAxisAngle(new T.Vector3(0,1,0),a*.72).multiplyScalar(1-.48*a).add(controls.target)
    }
    controls.update()
    if(t>=1)stop()
    else invalidate()
  }
  // Keep the inspection volume clear when the framing has to move back
  // on a narrow screen, or the user dollies out to see the entire cut.
  if(scene.fog?.isFog&&state.view==='outcrop') {
    // A portrait camera moves well beyond the desktop fog cutoff.
    const distance=camera.position.distanceTo(controls.target)
    scene.fog.near=Math.max(11.9,distance+1.6)
    scene.fog.far=Math.max(38,scene.fog.near+21)
  }else if(scene.fog?.isFog) {
    const span=camera.position.distanceTo(controls.target)
    scene.fog.near=span+.54
    scene.fog.far=span+(state.view==='cut'?10:7)
  }
  if(motion&&world?.userData.phase)world.userData.phase.value=(time-motion.start)*.001
  renderer.render(scene,camera)
  if(completed&&completed===revision&&!changingSurface){
    canvas.dataset.ready='true'
    sessionStorage.removeItem('geolo:context-retries')
  }
  const info=renderer.info.render
  canvas.dataset.draws=info.drawCalls
  canvas.dataset.frames=Number(canvas.dataset.frames||0)+1
}
function setMotion(active){
  const button=$('#move')
  button.setAttribute('aria-pressed',String(active))
  button.title=active?'Stop camera tour':'Play a short camera tour'
  button.querySelector('span').textContent=active?'Stop':'Tour'
}
function stop(){motion=null;setMotion(false)}
function turnSection() {
  if(state.view!=='cut')return
  stop()
  const {target}=controls
  camera.position.sub(target).applyAxisAngle(new T.Vector3(0,1,0),Math.PI).add(target)
  controls.update()
  invalidate()
}
$('#turn').onclick=turnSection
function reset() {
  stop()
  const place=cases[state.kind].forms[state.variant]
  const [,,eye,target]=state.view==='cabinet'?[,,place.eye,place.aim]:views[state.view]
  camera.fov=camera.aspect<1.1&&state.view==='field'?45:36
  controls.maxDistance=state.view==='field'?95:70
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
  }else if(camera.aspect<1.28&&state.view==='cabinet'){
    camera.position.sub(controls.target).multiplyScalar(Math.min(3.2,1.5/camera.aspect)).add(controls.target)
  }else if(camera.aspect<1.28) camera.position.sub(controls.target).multiplyScalar(Math.min(2.2,1.28/camera.aspect)).add(controls.target)
  if(!params.has('clean')&&camera.aspect>=1.28){
    const scale={cabinet:1.08,outcrop:1.15,cut:1.07}[state.view]
    if(scale)camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target)
  }
  controls.update()
  invalidate()
}
function resize() {
  const portrait=camera.aspect<1.1
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight)
  camera.aspect=width/height
  camera.updateProjectionMatrix()
  const budget=camera.aspect<.93?1120000:2250000
  renderer.setPixelRatio(Math.min(1.75,devicePixelRatio,Math.max(1,Math.sqrt(budget/(width*height)))))
  renderer.setSize(width,height,false)
  if(world&&portrait!==(camera.aspect<1.1))reset()
  invalidate()
}
const asset=name=>'./assets/rock-materials/'+name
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
  const tex=new T.DataTexture(new Uint8Array(data.buffer),width,height)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.anisotropy=anisotropy
  tex.needsUpdate=true
  return tex
}
function loadMaps(rock) {
  const source={gohrisch:'sandstone',basalt:'granite',concretion:'limestone',badland:'limestone',karst:'limestone',tufa:'limestone'}[rock]??rock
  const files=scans&&source==='sandstone'?['diff','nor_gl','rough'].map(type=>'rock_face_'+type+'_1k.jpg'):
    ['albedo','normal-opengl','roughness'].map(type=>source+'-'+type+'.webp')
  if(rock==='gohrisch')sandstoneRelief??=sandstonePoreTexture(768)
  else if(scans)erosionMap??=packSurface('rock_pitted_mossy_nor_gl_1k.jpg','rock_pitted_mossy_disp_1k.jpg',0,2)
  if(!textures.has(source))textures.set(source,Promise.all([
    new T.TextureLoader().loadAsync(asset(files[0])).then(tex=>{
      tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=4
      return tex
    }),
    packSurface(files[1],files[2],1,2)
  ]))
  return Promise.all([textures.get(source),rock==='gohrisch'?sandstoneRelief:erosionMap])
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
  const key=[rock,wild,waterline,cabinet,occlusion,sourceCoordinates,formation,finish].join('/')
  if(!materials.has(key)) materials.set(key,(async()=>{
    const joints=occlusion&&!cabinet&&(formation==='wall'||rock==='gohrisch')
    if(finish){
      const surface=await loadFinish(finish)
      const dry=['varnish','laterite','dune'].includes(finish)
      const mat=stoneMaterial(rock,{surface,weather,waterline,sourceCoordinates,occlusion,joints,
        moss:wild&&!dry?.38:0,debug:params.get('debug')})
      mat.userData.surfaceMean=surface.mean
      return mat
    }
    const [map,normalRoughness,normalHeight]=await loadMaps(rock)
    const erosion=normalHeight?{normalHeight,tile:rock==='gohrisch'?.72:1,strength:{granite:.65,basalt:.5,concretion:.34,badland:.62,karst:.5}[rock]??(rock==='gohrisch'?1.14:.89),
      stochastic:occlusion&&params.has('stochastic')}:null
    if(rock==='sandstone')laminae??=laminaTexture()
    return stoneMaterial(rock,{strength:cabinet?{basalt:.4,karst:.35}[rock]??.55:.87,map,normalRoughness,weather,erosion,waterline,
      tile:scans&&sandstone?2.38:undefined,faceScan:scans&&sandstone,
      moss:cabinet?({basalt:.52,karst:.3,concretion:.5,tufa:.4}[rock]??0):wild?(rock==='gohrisch'?.52:.94):occlusion?0:.32,debug:params.get('debug'),occlusion,sourceCoordinates,
      joints,formation,laminae:rock==='sandstone'?laminae:null})
  })().catch(error=>{materials.delete(key);throw error}))
  return materials.get(key)
}
function dispose(root) {
  if(!root)return
  scene.remove(root)
  root.traverse(m=>{
    if(!m.isMesh)return
    m.geometry.dispose()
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
async function build(home=false) {
  const token=++revision
  changingSurface=false
  worker.cancel()
  delete canvas.dataset.ready
  const {view,rock,lod,environment}=state
  const stage=view==='outcrop'&&environment==='graybox'
  section=null
  $('#export').disabled=true
  stats.textContent='Preparing scene…'
  canvas.setAttribute('aria-busy','true')
  const cabinet=view==='cabinet'
  document.body.classList.toggle('cabinet',cabinet)
  $('#kinds').hidden=$('#variant').hidden=$('#process').hidden=$('#export').hidden=!cabinet
  $('#palette').hidden=cabinet
  $('#finish').hidden=cabinet||params.has('legacy')||params.has('raw')
  $('#surface').value=state.surface
  if(cabinet)labels()
  $('#terrain').hidden=view!=='field'
  $('#backdrop').hidden=view!=='outcrop'
  $('#environment').value=environment
  $('#profile').hidden=!['outcrop','cut'].includes(view)||params.has('legacy')
  $('#profile').value=state.profile
  $('.mode').hidden=!cabinet&&$('#profile').hidden
  $('#turn').hidden=view!=='cut'
  const elbe=rock==='gohrisch'
  const forms=elbe?['wall','alcove']:rock==='sandstone'?['wall','shelf','pillar']:['wall']
  if(!forms.includes(state.form))state.form='wall'
  for(const opt of $('#form').options) {
    opt.hidden=!forms.includes(opt.value)
    if(opt.value==='wall')opt.textContent=elbe?'Ledges':'Wall'
  }
  $('#form').hidden=(!elbe&&rock!=='sandstone')||!['outcrop','cut'].includes(view)||params.has('legacy')
  $('#form').value=state.form
  for(const key of ['view','rock','kind']) for(const el of document.querySelectorAll('[data-'+key+']'))
    el.setAttribute('aria-pressed',el.dataset[key]===state[key])
  $('#number').textContent=state.seed
  $('#seed').title='Generate a new variation (current seed '+state.seed+')'
  $('#seed').setAttribute('aria-label','New variation, current seed '+state.seed)
  separation.value=state.pull
  $('#lod').value=lod;$('#slope').value=state.slope
  const mat=material(cabinet?formations[state.kind].rock:rock)
  const gravel=view==='outcrop'?prepareAggregate(rock):null
  const game=['outcrop','cut'].includes(view)&&state.profile==='game'
  const tiers=!game&&home&&['outcrop','cut'].includes(view)&&lod!=='far'&&!params.has('legacy')?['far',lod]:[lod]
  for(const tier of tiers) {
    const plan=cabinet?cabinetPlan(state):makePlan({...state,lod:tier})
    const slice=view==='cut'&&plan.cliff?.detach&&!params.has('legacy')
    $('#refit').hidden=!slice
    $('#try-slab').hidden=view!=='cut'||slice||params.has('legacy')
    updateGuide()
    if(plan.cliff&&params.has('dense'))plan.cliff.targetTriangles=0
    plan.joints=!cabinet&&view!=='field'&&!params.has('legacy')&&!params.has('raw')&&
      (rock!=='sandstone'||view==='stones'||state.form==='wall')
    if(view!=='field'&&!cabinet)plan.occlusion={groundY:view==='outcrop'?-.15:0,resolution:game?192:tier==='far'?192:256,radius:.84,directions:game?10:tier==='near'?15:tier==='mid'?11:8}
    const t=performance.now()
    const [result,surface,aggregate]=await Promise.all([params.has('legacy')?legacy():worker.build({...plan,revision:token}),mat,gravel])
    if(!result||token!==revision)return
    const elapsed=performance.now()-t
    if(slice) {
      // The exploded slab does not touch the studio ground. Remove the
      // placement shadow and preserve even illumination on its cut face.
      result.objects[0].supports=[]
      const {visibility,normals,ranges}=result.cells[0]
      for(let j=0;j<ranges[0].vertices;j++)visibility[j]=.5+.5*normals[3*j+1]
    }
    const next=cabinet?cabinetStage(plan,state,weather):setting(plan,view,result,weather,aggregate,camera,environment)
    if(view==='outcrop')tintGravel(next,surface,rock)
    if(view==='outcrop'&&!elbe&&!game&&!params.has('debug')&&!params.has('raw')&&!params.has('flatMoss')) {
      const moss=mossCover(plan,result,weather)
      if(moss){moss.layers.set(1);next.add(moss)}
    }
    let hidden=0
    for(const cell of result.cells) {
      // Physics, growth surfaces and the section all retain the closed mesh.
      // Only a terrain-bound draw may substitute the conservative index set.
      const render=view==='outcrop'&&cell.ranges&&!params.has('closed')?visibleIndices(cell,plan.terrain):null
      hidden+=render?.removedTriangles??0
      const m=mesh(render?{...cell,...render}:cell,surface)
      if(view==='outcrop'&&cell.ranges) {
        m.layers.set(1)
        // Fill depth before shading the terrain behind the wall.
        m.renderOrder=-2
      }
      if(slice) {
        section={geometry:m.geometry,range:cell.ranges[0]}
        refit()
      }
      m.castShadow=m.receiveShadow=true;m.userData.shared=!params.has('raw')
      next.add(m)
    }
    const field=view==='field'
    const range=cabinet?7.4:field?25:view==='stones'?4.2:9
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
    }
    rim.visible=stage||cabinet
    if(cabinet){scene.fog=null;scene.background.set(0x8d9aa4)}
    if(stage){
      scene.fog=new T.Fog(0x84919b,camera.aspect<1.1?20:12.1,38)
      scene.background.set(0xa6b6bf)
    }
    dispose(world)
    world=next;scene.add(next)
    if(home&&tier===tiers[0])reset()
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
    if(tier===lod) {
      completed=token
      canvas.setAttribute('aria-busy','false')
      $('#export').disabled=!cabinet
      canvas.dataset.rockTriangles=triangles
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
  try {do{waiting=false;await build()}while(waiting)}
  catch(e){fail(e)}
  finally{running=false}
}
$('#process input').addEventListener('input',e=>{state.process=e.target.valueAsNumber;rebuild()})
$('#process input').addEventListener('change',remember)
function show(kind,variant) {
  select({kind,variant:variant??Object.keys(cases[kind].forms)[0],
    process:kind===state.kind?state.process:formations[kind].value})
}
for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>show(b.dataset.kind)
$('#variant').onchange=e=>show(state.kind,e.target.value)
$('#export').onclick=async()=>{
  const token=revision
  try {
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    if(token!==revision||token!==completed)return
    const filename=['geolojs',state.kind,state.variant,state.seed,state.lod].join('-')+'.glb'
    const group=new T.Group()
    for(const m of world.children)if(m.userData.ranges) {
      const g=new T.BufferGeometry()
      for(const name of ['position','normal','color'])g.setAttribute(name,m.geometry.getAttribute(name))
      g.setIndex(m.geometry.index)
      const part=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}))
      part.name=m.name;group.add(part)
    }
    group.name='GeoloJS '+state.kind+' '+state.variant
    const data=await new GLTFExporter().parseAsync(group,{binary:true})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
    link.download=filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),4000)
  }catch(e){fail(e)}
}
function fail(e){
  canvas.setAttribute('aria-busy','false')
  stats.textContent=e.message
  console.error(e)
}
// Commit one entry per choice, never per frame or pointer movement.
function remember(){
  const url=studyURL(location.href,state)
  if(url.href!==location.href)history.pushState(null,'',url)
}
function select(next,fromHistory=false) {
  const keys=Object.keys(next).filter(key=>next[key]!==state[key])
  if(!keys.length)return
  Object.assign(state,next)
  if(keys.every(key=>key==='pull'||key==='surface')){
    separation.value=state.pull
    if(keys.includes('pull'))refit()
    if(keys.includes('surface')){
      $('#surface').value=state.surface
      changeSurface()
    }
  }else{
    stop()
    // A choice made during a drag supersedes any queued slider rebuild.
    waiting=false
    build(keys.some(key=>['view','rock','seed','form','kind','variant'].includes(key))).catch(fail)
  }
  if(!fromHistory)remember()
}
window.addEventListener('popstate',()=>select(readStudy(new URLSearchParams(location.search)),true))

function updateGuide(){
  const {view}=state
  const slab=!$('#refit').hidden
  const hint={
    cabinet:'Drag the slider to reshape the rock. New variation generates another example. Download 3D saves a GLB file.',
    cut:slab?'Drag the Move slab slider to fit the piece back into the wall. Flip shows the other side.':
      'Choose Try sandstone slab to pull a piece out of the wall. Flip shows the other side.',
    outcrop:'Pick a rock for its shape and natural color. Surface changes only the finish. Choose a rock again to restore its own surface.',
    stones:'Compare the same rock as a boulder, a slab and river pebbles. Surface changes the finish on every piece.',
    field:'Slope changes the ground. Measured uses the original heights. Compare the stones on flat or steeper ground.'
  }
  $('#tip').textContent=hint[view]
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
  const before=revision,type=state.surface
  changingSurface=true
  delete canvas.dataset.ready
  try {
    const mat=await material(state.rock)
    if(before!==revision||type!==state.surface)return
    for(const item of world.children)if(item.userData.ranges)item.material=mat
    tintGravel(world,mat,state.rock)
    surfaceTitle()
    changingSurface=false
    invalidate()
  }catch(error){
    if(before===revision&&type===state.surface){changingSurface=false;fail(error)}
  }
}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>select({view:b.dataset.view})
for(const b of document.querySelectorAll('[data-rock]'))b.onclick=()=>select({rock:b.dataset.rock,surface:''})
for(const key of ['lod','slope','form','environment','profile','surface'])$('#'+key).onchange=e=>select({[key]:e.target.value})
$('#seed').onclick=()=>select({seed:state.seed===Number.MAX_SAFE_INTEGER?0:state.seed+1})
$('#try-slab').onclick=()=>{
  select({rock:'sandstone',form:'wall',surface:'',pull:74})
  separation.focus({preventScroll:true})
}
$('#reset').onclick=reset
$('#move').onclick=()=>{
  if(motion){stop();return}
  motion={from:camera.position.clone()}
  if(state.view==='outcrop'&&camera.position.z>4&&state.rock!=='gohrisch') {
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
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  ready=false
  canvas.dataset.lost='true'
  delete canvas.dataset.ready
  worker.cancel()
  const tries=Number(sessionStorage.getItem('geolo:context-retries')||0)
  if(tries>=2){stats.textContent='Graphics unavailable. Reload to retry.';return}
  sessionStorage.setItem('geolo:context-retries',String(tries+1))
  stats.textContent='Restoring graphics…'
  setTimeout(()=>location.reload(),350)
})
async function start(){
  if(params.has('clean'))document.body.classList.add('clean')
  await renderer.init()
  canvas.dataset.backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  resize()
  ready=true
  layout.observe(canvas)
  if(params.has('qa'))window.study={scene,camera,renderer,controls,state,build,reset,invalidate,T,sun,loadMaps,weather,stoneMaterial}
  await build(true)
}
start().catch(fail)
