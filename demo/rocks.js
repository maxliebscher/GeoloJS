import {stoneMaterial,weatherTexture,fractureTexture,laminaTexture} from '../src/webgpu.js'
import {texture,mix,uniform,positionWorld,smoothstep,vec2} from 'three/tsl'
import * as T from 'three/webgpu'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {waterRocks,heightAt} from '../src/index.js'
import {mesh} from '../src/three.js'

const canvas=document.querySelector('canvas')
const place=document.querySelector('#place'),light=document.querySelector('#light')
const output=document.querySelector('output')
const params=new URLSearchParams(location.search)
const renderer=new T.WebGPURenderer({canvas,forceWebGL:params.has('gl'),antialias:true})
await renderer.init()
renderer.onDeviceLost=()=>{
  if(renderer.backend.isWebGPUBackend&&!params.has('gl')){
    params.set('gl','1')
    location.replace('?' + params)
  }
}
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const camera=new T.PerspectiveCamera(42,1,.03,240)
const controls=new OrbitControls(camera,canvas)
const scene=new T.Scene(),sky=new T.HemisphereLight(0xdce9ff,0xa18b77)
const sun=new T.DirectionalLight(0xffdfb5)
sun.castShadow=true
sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:.1,far:90})
sun.shadow.normalBias=.018
scene.background=new T.Color(0xbcc9cb)
scene.fog=new T.Fog(0xbcc9cb,33,270)
scene.add(sky,sun)
const pole=new T.InstancedMesh(new T.BoxGeometry(.075,.25,.075),new T.MeshBasicMaterial(),7)
const poleToggle=document.querySelector('#staff')
for(let i=0;i<7;i++){
  pole.setMatrixAt(i,new T.Matrix4().makeTranslation(0,.125+.25*i,0))
  pole.setColorAt(i,new T.Color(i%2?0xfff8dc:0xc43c20))
}
scene.add(pole)
poleToggle.onchange=draw
let seed=42,current,previous,start,frame
const cache=new Map()
// Only draw twice while crossing a tier boundary. Both buffers share
// one camera and blend in linear colour before output conversion.
const from=new T.RenderTarget(1,1,{samples:4,type:T.HalfFloatType})
const to=from.clone()
const weight=uniform(0)
const composite=new T.MeshBasicNodeMaterial()
composite.colorNode=mix(texture(from.texture),texture(to.texture),weight)
const quad=new T.QuadMesh(composite)
const detail={weather:weatherTexture(512),fractures:fractureTexture(512),laminae:laminaTexture(512)}
function group(lod){
  if(cache.has(lod))return cache.get(lod)
  const {site,tide}=waterRocks({place:place.value,seed,lod})
  const rocks=new T.Group()
  for(const data of site.cells){
    const projection=place.value==='basalt'?{}:{beddingDip:[.054,-.013],sourceCoordinates:true}
    const item=mesh(data,stoneMaterial(data.material,{...detail,...projection,formation:'pillar',occlusion:true}))
    // Only the lab visualises the signed tidal datum. Leave the host's
    // albedo and roughness buffers dry and independent of water level.
    if(tide!==null){
      const damp=smoothstep(tide-.45,tide+.33,positionWorld.y).oneMinus()
      item.material.colorNode=item.material.colorNode.mul(damp.mul(-.42).add(1))
      item.material.roughnessNode=mix(item.material.roughnessNode,.54,damp)
    }
    if(place.value==='gorge'){
      // Restrict abrasion to the plunge pool, channel and cap hollow.
      const {x,y,z}=positionWorld
      const pool=vec2(x.div(3.6),z.sub(3).div(3.3)).length()
      const lane=x.sub(z.mul(.62).sin().mul(.65)).abs()
      const worn=smoothstep(.82,1.15,pool).min(smoothstep(.85,1.95,lane)).oneMinus()
      const polish=worn.mul(smoothstep(1.8,2.4,x.abs()).oneMinus().max(smoothstep(0,1,y).oneMinus()))
      item.material.roughnessNode=mix(item.material.roughnessNode,.56,polish)
    }
    item.material.flatShading=data.material==='basalt'
    item.receiveShadow=item.castShadow=true
    rocks.add(item)
  }
  const cell=site.cells[0]
  rocks.bed={positions:cell.positions,indices:cell.indices.subarray(0,cell.ranges[0].count)}
  rocks.name=lod
  cache.set(lod,rocks)
  scene.add(rocks)
  return rocks
}
function draw(){
  cancelAnimationFrame(frame)
  const distance=controls.getDistance()
  const next=group(distance<9?'near':distance<42?'mid':'far')
  if(current!==next){
    previous=current
    current=next
    start=performance.now()
  }
  pole.visible=poleToggle.checked
  const px=place.value==='gorge'?1.65:1
  pole.position.set(px,heightAt(current.bed,px,6),6)
  const cloudy=light.selectedIndex===1
  sky.intensity=cloudy?2.85:1.68
  sun.intensity=cloudy?.9:4.15
  sun.position.set(place.value==='gorge'?-5:-19,cloudy?36:12,22)
  function paint(set,target){
    for(const g of cache.values())g.visible=g===set
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
  }
  weight.value=Math.min(1,(performance.now()-start)/420)
  if(previous&&weight.value<1){
    paint(previous,from)
    paint(current,to)
    renderer.setRenderTarget(null)
    quad.render(renderer)
    frame=requestAnimationFrame(draw)
  }else{
    previous=null
    paint(current,null)
  }
  output.textContent=[renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2','Seed '+seed,current.name,current.children.length===1?'1 rock batch':current.children.length+' rock batches'].join('  ·  ')
}
function view(mode){
  const gorge=place.value==='gorge'
  const bed=group(mode).bed
  const x=mode==='mid'&&!gorge?-2.8:gorge?1.65:1
  const z=mode==='near'?7:mode==='far'?100:gorge?15:place.value==='coast'?21:15
  const eye=heightAt(bed,x,z)+1.62
  camera.fov=mode==='far'?gorge?15:19:mode==='near'?83:65
  camera.updateProjectionMatrix()
  camera.position.set(x,eye,z)
  controls.target.set(gorge?-1:2,gorge?4.1:3.7,0)
  if(mode==='near'){
    const base=heightAt(bed,x,6)-eye
    const centre=(Math.atan(base)+Math.atan(base+1.75))/2
    controls.target.set(x,eye+Math.tan(centre),6)
  }
  controls.update()
  if(!current)draw()
}
function reset(){
  for(const g of cache.values()){
    scene.remove(g)
    for(const m of g.children){m.geometry.dispose();m.material.dispose()}
  }
  cache.clear()
  current=previous=null
  view(document.body.dataset.view||'mid')
  delete document.body.dataset.view
}
function resize(){
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  from.setSize(innerWidth,innerHeight)
  to.setSize(innerWidth,innerHeight)
  renderer.setSize(innerWidth,innerHeight)
}
resize()
reset()
controls.addEventListener('change',draw)
window.onresize=()=>{resize();draw()}
place.onchange=reset
light.onchange=draw
document.querySelector('#vary').onclick=()=>{seed++;reset()}
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>view(button.dataset.view)
