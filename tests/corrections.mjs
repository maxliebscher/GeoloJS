import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {uniform} from 'three/tsl'
import {compile,Corridor,createGorgeQuery,formation,gorge,hull} from '../src/index.js'
import {geometry} from '../src/three.js'
import {stoneMaterial,weatherTexture} from '../src/webgpu.js'
import {GeologyWorker} from '../src/client.js'
import {planLandscaping,normalizeLandscapingSettings,createSplineTerrainModifier} from '../src/landscaping-planner.js'
import {compileLandscapingV10} from '../src/landscaping-compiler.js'
import {serializeLandscaping,hydrateLandscaping} from '../src/landscaping-transfer.js'
import {addTriplanarProjection} from '../src/landscaping-materials.js'

const reach={lod:'far',stations:[
  {id:'a',center:[0,0,6],width:6,left:8,right:7},
  {id:'b',center:[0,0,0],width:6,left:8,right:7}
]}

test('a shallow tsingy corridor builds blades on both sides or says why not',()=>{
  const shape=formation({kind:'tsingy',form:'corridor',size:[8.6,4.8,3],lod:'far'})
  const sides=new Set(shape.parts.map(({vertex})=>Math.sign(shape.positions[3*vertex+2])))
  assert.deepEqual([...sides].sort(),[-1,1])
  assert.throws(()=>formation({kind:'tsingy',form:'corridor',size:[8.6,4.8,1.4]}),
    {name:'RangeError',message:/no room for blades/})
})

test('pieces on an excluded support are left out with it',()=>{
  const result=compile({lod:'far',pieces:[{id:'a',size:[2,1,2]},{id:'b',x:.9,size:[.3,.2,.3],restOn:['a']},
    {id:'c',x:.9,size:[.2,.1,.2],restOn:['b']},{id:'d',x:6}],
    exclude:[[[-2,-.5],[-1.2,-.5],[-1.2,.5],[-2,.5]]]})
  assert.deepEqual(result.objects.map(o=>o.id),['d'])
  assert.throws(()=>compile({pieces:[{id:'b',restOn:['missing']}]}),/Missing earlier support/)
})

test('a section lining keeps its own rock',()=>{
  const section={id:'s',line:[[0,0],[4,0]],count:0,rock:'sandstone',lining:{rock:'granite',
    stations:[{toe:[0,0,-1],crest:[0,2,-2]},{toe:[4,0,-1],crest:[4,2,-2]}]}}
  const material=result=>result.objects.find(o=>o.id==='s/lining').material
  assert.equal(material(compile({sections:[section]})),'granite')
  assert.equal(material(new Corridor().update({sections:[section]}).batches.get('s')),'granite')
})

test('hull leaves its input loop in order',()=>{
  const outline=[[0,0],[2,0],[2,2],[0,2]],copy=structuredClone(outline)
  assert.equal(hull(outline).length,4)
  assert.deepEqual(outline,copy)
})

test('the gorge bed carries source coordinates for the gorge material',()=>{
  const {bed}=gorge(reach).sections[0]
  assert.equal(bed.rockPositions,bed.positions)
  const shape=geometry(bed)
  assert.equal(shape.getAttribute('rockPosition').array,bed.positions)
  shape.dispose()
})

test('waterStage moves a constant waterline',()=>{
  const stage=uniform(.5),weather=weatherTexture(64)
  const material=stoneMaterial('granite',{weather,waterline:0,waterStage:stage})
  let found=false
  material.colorNode.traverse(node=>{if(node===stage)found=true})
  assert.ok(found)
  material.dispose();weather.dispose()
})

test('gorge and cliff requests without a revision follow the newest one',async()=>{
  const sent=[]
  const client=new GeologyWorker(()=>({terminate(){},postMessage(input){
    sent.push(input.revision)
    queueMicrotask(()=>this.onmessage({data:{result:{}}}))
  }}))
  await client.build({revision:3})
  assert.deepEqual(await client.cliffLine({}),{})
  await client.build({revision:4})
  client.gorge({}).catch(()=>{})
  assert.deepEqual(sent,[3,3,4,4])
  assert.equal(await client.gorge({},2),null)
})

test('a ray query builds no temporary arrays',()=>{
  const query=createGorgeQuery(gorge(reach).sections[0])
  const map=Array.prototype.map
  let calls=0,hit
  Array.prototype.map=function(...args){calls++;return map.apply(this,args)}
  try{hit=query.raycast([0,1.5,3],[0,-2,0])}finally{Array.prototype.map=map}
  assert.equal(calls,0)
  assert.equal(hit.part,'bed')
  assert.ok(Math.abs(1.5-hit.distance-hit.point[1])<1e-10)
  const again=query.raycast([0,1.5,3],[0,-2,0])
  assert.deepEqual(again,hit)
  assert.notEqual(again.point,hit.point)
})

const material=()=>new THREE.MeshStandardMaterial()
function rockfield(settings,change=plan=>plan) {
  const plan=change(planLandscaping({centerline:[{x:-2,z:0},{x:2,z:0}],settings:{preset:'rockfield',seed:7,...settings}}))
  return compileLandscapingV10(THREE,plan,{cellM:.45,groundMaterial:material(),rockMaterial:material(),stoneMaterial:material()})
}
function upward(result) {
  const ground=result.group.children.find(m=>m.userData.semanticRole==='ground-transition')
  const normals=ground.geometry.getAttribute('normal')
  for(let i=0;i<normals.count;i++)assert.ok(normals.getY(i)>.99,'normal '+i+' faces up')
}

test('ground bands face up along a line and over outlines of either winding',()=>{
  upward(rockfield())
  const outline=[{x:0,z:0},{x:4,z:0},{x:4,z:4},{x:0,z:4}]
  for(const loop of [outline,outline.slice().reverse()])
    upward(rockfield({},plan=>({...plan,groundBand:{mode:'area',outline:loop}})))
})

test('disposing a rockfield releases its instance buffers',()=>{
  const compiled=rockfield()
  const hydrated=hydrateLandscaping(THREE,serializeLandscaping(compiled),
    {groundMaterial:material(),rockMaterial:material(),stoneMaterial:material()})
  for(const result of [compiled,hydrated]) {
    const talus=result.group.children.find(m=>m.isInstancedMesh)
    let disposed=0
    talus.addEventListener('dispose',()=>disposed++)
    result.dispose()
    assert.equal(disposed,1)
  }
})

test('triplanar projection follows instance transforms',()=>{
  const patched=addTriplanarProjection(material(),{metresPerTile:2})
  const shader={uniforms:{},fragmentShader:'',vertexShader:'#include <common>\n#include <begin_vertex>'}
  patched.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/#ifdef USE_INSTANCING[\s\S]*triPosition=instanceMatrix\*triPosition[\s\S]*#endif/)
  assert.match(shader.vertexShader,/triNormal=triInstance\*triNormal/)
})

test('an empty centerline leaves the ground flat',()=>{
  for(const closed of [false,true])assert.equal(createSplineTerrainModifier([],{closed})(0,0),0)
})

test('zero is a landscaping setting and missing values take the default',()=>{
  const zero=normalizeLandscapingSettings({variation:0,terrainBlend:0,density:0})
  assert.deepEqual([zero.variation,zero.terrainBlend,zero.density],[0,0,.18])
  const missing=normalizeLandscapingSettings({variation:'',terrainBlend:null,density:'x'})
  assert.deepEqual([missing.variation,missing.terrainBlend,missing.density],[.48,.72,.72])
})

test('a planned single rock reaches the compiler',()=>{
  assert.equal(normalizeLandscapingSettings({singleRock:true}).singleRock,true)
  assert.ok(!('singleRock' in normalizeLandscapingSettings()))
})
