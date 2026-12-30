import {stoneMaterial,weatherTexture,fractureTexture,laminaTexture} from '../src/webgpu.js'
import {texture,mix,uniform} from 'three/tsl'
import * as T from 'three/webgpu'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {waterRocks} from '../src/index.js'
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
scene.add(sky,sun)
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
const detail={weather:weatherTexture(256),fractures:fractureTexture(256),laminae:laminaTexture(256)}
function group(lod){
  if(cache.has(lod))return cache.get(lod)
  const {site,slate}=waterRocks({place:place.value,seed,lod})
  const rocks=new T.Group()
  for(const data of [...site.cells,...(slate?[slate]:[])]){
    const item=mesh(data,stoneMaterial(data.material??'granite',{...detail,occlusion:!!data.visibility}))
    item.receiveShadow=item.castShadow=true
    rocks.add(item)
  }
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
  const cloudy=light.selectedIndex===1
  sky.intensity=cloudy?2.95:1.46
  sun.intensity=cloudy?.9:4.15
  sun.position.set(-23,cloudy?36:11,18)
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
  output.textContent=[renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2','Seed '+seed,current.name,current.children.length+' batches'].join('  ·  ')
}
function view(mode){
  const coast=place.value==='coast'
  camera.fov=mode==='far'?14:44
  camera.updateProjectionMatrix()
  controls.target.set(0,4,0)
  camera.position.set(7,14,30)
  if(mode==='far')camera.position.set(24,33,Math.sqrt(10000-24**2-29**2))
  if(mode==='near'){
    controls.target.set(...(coast?[-1,2.45,3.8]:[-1,2.5,4]))
    camera.position.copy(controls.target).add(new T.Vector3(.36,.68,.64))
  }
  controls.update()
  draw()
}
function reset(){
  for(const g of cache.values()){
    scene.remove(g)
    for(const m of g.children){m.geometry.dispose();m.material.dispose()}
  }
  cache.clear()
  current=previous=null
  view('mid')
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
