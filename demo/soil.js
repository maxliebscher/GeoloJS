import {Scene,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight} from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {soilProfile} from '../src/index.js'
import {mesh,soilMaterial} from '../src/three.js'

const renderer=new WebGLRenderer({antialias:true})
renderer.setClearColor(0xe6e5dc)
document.body.append(renderer.domElement)
const scene=new Scene(),camera=new PerspectiveCamera(45,1,.01,60)
const controls=new OrbitControls(camera,renderer.domElement)
const sun=new DirectionalLight(0xffefd7,2.4)
sun.position.set(-4,5,3)
scene.add(sun,new HemisphereLight(0xe8f2ff,0xffd7af,1.42))
const params=new URLSearchParams(location.search),select=document.querySelector('select')
if(params.has('preset'))select.value=params.get('preset')
const view=params.get('view')
camera.position.set(...(view==='roots'?[0,2,.4]:view==='toe'?[1,.27,.68]:view==='close'?[0,1.7,.4]:view==='far'?[2,2.8,7]:[.4,1.7,3.2]))
controls.target.set(view==='toe'?1:0,view==='roots'?2:view==='toe'?.24:view==='close'?1.7:1,0)
controls.update()
const material=soilMaterial()
let wall
function render() {renderer.render(scene,camera)}
function resize() {
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth,innerHeight)
  render()
}
function build() {
  if(wall) {
    scene.remove(wall)
    wall.geometry.dispose()
  }
  const start=performance.now()
  const profile=soilProfile({path:[[-2.2,.35],[-1,0],[1,0],[2.2,.22]],top:2.08,preset:select.value})
  const ms=performance.now()-start
  wall=mesh(profile,material)
  scene.add(wall)
  resize()
  console.info({ms,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls})
}
select.onchange=build
controls.addEventListener('change',render)
window.addEventListener('resize',resize)
build()
