import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {cliffLine,compile,scatter,talusFan,Corridor,heightAt,stream,inside,auditMesh,lining,bed,finish,settle,fixedSurface,planSections,sampleMask,gravelData,sandstonePores,elbeBed,createHeightfieldKernelAdapter,checkPatch} from '../src/index.js'
import {sandstonePoreTexture,stoneMaterial} from '../src/webgpu.js'
import {GeologyWorker} from '../src/client.js'
import {mesh,gravelTexture,gravelCoverage,gravelMaps} from '../src/three.js'
import {makePlan} from '../demo/world.js'
import {sharpFeatures,thinPatches} from './helpers/weathering.mjs'
import {marchingTetrahedra,taubinSmooth} from '../src/landscaping-field.js'
import {createSplineTerrainModifier} from '../src/landscaping-planner.js'

const field=makePlan({view:'field',slope:'real',rock:'sandstone',seed:42,lod:'far'})
test('Elbe sandstone uses a repeatable relief map and a gently dipping bed',()=>{
  const data=sandstonePores(128,217)
  const texture=sandstonePoreTexture(128)
  assert.deepEqual(texture.image.data,data)
  assert.equal(texture.userData.sandstoneRims,true)
  assert.equal(data.byteLength,128*128*4)
  assert.notDeepEqual(data,sandstonePores(128,218))
  assert.throws(()=>sandstonePores(32),RangeError)
  assert.ok(data.some((value,k)=>k%4===2&&value<73))
  assert.ok(data.some((value,k)=>k%4===3&&value>195))
  assert.ok(elbeBed(3,1,1)<elbeBed(-3,1,1))
  texture.dispose()
})
test('Gohrisch wall keeps its bed-bound spall plan repeatable, seed-specific, blunt and closed',()=>{
  const build=seed=>compile({rock:'gohrisch',seed,lod:'far',cliff:{form:'wall',profile:'game'}})
  const {cells:[cell],objects:[rock],metrics}=build(42)
  assert.deepEqual(build(42).cells[0].positions,cell.positions)
  assert.notDeepEqual(build(73).cells[0].positions,cell.positions)
  assert.ok(metrics.triangles<=960&&metrics.drawCalls===1)
  assert.equal(rock.audit.boundaryEdges+rock.audit.degenerateTriangles+rock.audit.windingConflicts,0)
  assert.ok(rock.audit.signedVolume>10)
  const mesh={...cell,cellSize:rock.cellSize,bounds:rock.collision}
  assert.equal(sharpFeatures(mesh).tips,0)
  for(const axis of [0,1,2])assert.equal(thinPatches(mesh,axis),0)
})
test('talus runout responds to downhill and transverse slopes in the local fan frame',()=>{
  const fan={id:'slide',origin:[0,0],width:6,length:6,count:24,diameter:[.05,.11]}
  const slide=(slope,cross=0,yaw=0)=>talusFan({...fan,yaw},{seed:53,terrain:{
    origin:[-8,-8],step:[16,16],rows:[-8,8].map(z=>[-8,8].map(x=>slope*z+cross*x))}})
  const mean=(parts,key)=>parts.reduce((sum,p)=>sum+p[key],0)/parts.length
  const up=slide(.26),down=slide(-.26),flat=slide(0)
  assert.equal(down.length,fan.count)
  assert.deepEqual(down,slide(-.26))
  assert.ok(mean(up,'z')<mean(flat,'z')&&mean(flat,'z')+.5<mean(down,'z'))
  assert.ok(mean(slide(0,.15),'x')<mean(slide(0,-.15),'x'))
  assert.ok(Math.abs(mean(slide(0,.26,Math.PI/2),'x')+mean(down,'z'))<1e-8)
  assert.throws(()=>talusFan({...fan,width:0}),RangeError)
})
function nodeWorker(){
  const worker=new Worker(new URL('./helpers/web-worker.mjs',import.meta.url),{workerData:{entry:new URL('../src/worker.js',import.meta.url).href}})
  const adapter={postMessage:input=>worker.postMessage(input),terminate:()=>worker.terminate()}
  worker.on('message',data=>adapter.onmessage({data}))
  worker.on('error',error=>adapter.onerror(error))
  return adapter
}
test('real worker: matching arrays, stale revisions, interruption and recovery',async()=>{
  const client=new GeologyWorker(nodeWorker)
  const obsolete=client.build({revision:2,cliff:{}})
  const active=client.build({...field,revision:3})
  assert.equal(await obsolete,null)
  assert.equal(await client.build({revision:1}),null)
  assert.deepEqual(await active,compile({...field,revision:3}))
  for(const plan of [{...field,lod:'mid'},{...field,lod:'near'},{cliff:{cut:true},lod:'far',occlusion:{groundY:0,directions:8}},
    {cliff:{detach:{source:[-1.72,1.48,.61],size:[1.67,.33,3.18],z:2.41}},lod:'far',joints:true,occlusion:{directions:4}},
    {cliff:{profile:'game',detach:{source:[-1.72,1.48,.61],size:[1.67,.33,3.18],z:2.41}},lod:'far',joints:true,occlusion:{directions:4}},
    {cliff:{profile:'game',cut:true,detach:{source:[-1.72,1.48,.61],size:[1.67,.33,3.18],z:-1.7}},lod:'far',joints:true},
    {rock:'gohrisch',cliff:{profile:'game',form:'alcove'},lod:'far',joints:true,occlusion:{directions:4}},
    {pieces:[{id:'block',segments:16,kind:'slab',age:.7,source:[1,.8,.2],toolMarks:true}],occlusion:{groundY:0}}]){
    const input={...plan,revision:4}
    const result=await client.build(input),sync=compile(input)
    if(plan.cliff?.detach)for(const model of [result,sync]){
      const {cells:[cell],objects:[slab,wall]}=model
      const range=cell.ranges[0]
      const volume=auditMesh(cell.rockPositions.subarray(0,3*range.vertices),cell.indices.subarray(0,range.count)).signedVolume
      assert.equal(slab.audit.signedVolume,volume)
      assert.ok(slab.audit.signedVolume<wall.audit.signedVolume)
    }
    assert.deepEqual(result,sync)
  }
  await assert.rejects(client.build({revision:5,pieces:[{}]}),/id/)
  const cancelled=client.build({revision:6,cliff:{}})
  client.cancel()
  assert.equal(await cancelled,null)
  assert.deepEqual(await client.build({revision:7}),compile({revision:7}))
})
test('a detached bench keeps its material in rock space as placement changes',()=>{
  const slab={id:'slab',kind:'slab',source:[-1,2.1,1.3],segments:8}
  const cell=p=>compile({pieces:[p,{id:'local',x:10}]}).cells[0]
  const a=cell(slab),b=cell({...slab,x:3,z:-2,tilt:.44,roll:-.3,yaw:.7})
  assert.notDeepEqual(a.positions,b.positions)
  assert.deepEqual(a.rockPositions,b.rockPositions)
  assert.deepEqual(a.colors,b.colors)
  assert.deepEqual(a.rockPositions.subarray(3*a.ranges[1].vertex),a.positions.subarray(3*a.ranges[1].vertex))
  const m=mesh(a)
  assert.equal(m.geometry.attributes.rockPosition.array,a.rockPositions)
  m.geometry.dispose();m.material.dispose()
  assert.throws(()=>cell({...slab,source:[0,Infinity,0]}),RangeError)
  assert.throws(()=>cell({...slab,roll:NaN}),RangeError)
  assert.ok(!compile(field).cells[0].rockPositions)
})
test('joint traces are metric, optional and fixed to the stone',()=>{
  const slab={id:'drop',kind:'slab',source:[-1.6,1.7,.7],size:[2,.5,1.1]}
  const make=(spec,joints=true)=>compile({pieces:[spec],joints})
  const a=make(slab),b=make({...slab,x:8,yaw:1.6,tilt:.5})
  const {joints,positions}=a.cells[0]
  assert.deepEqual(joints,b.cells[0].joints)
  assert.ok(joints.every(Number.isFinite))
  assert.ok(joints.some((t,k)=>k%2===0&&t<0)&&joints.some((t,k)=>k%2===0&&t>0))
  assert.equal(joints.length,positions.length/3*2)
  assert.equal(a.metrics.bytes-make(slab,false).metrics.bytes,joints.byteLength)
  assert.equal(make({...slab,rock:'granite'}).cells[0].joints,undefined)
  const item=mesh(a.cells[0])
  assert.equal(item.geometry.attributes.jointTrace.array,joints)
  item.geometry.dispose();item.material.dispose()
})
test('optional visibility and weathering buffers are explicit and use the same vertex domain',()=>{
  const pieces=[{id:'fresh',kind:'slab',age:0},{id:'transported',kind:'pebble',x:2},{id:'old',x:4,age:1}]
  const plain=compile({pieces}),baked=compile({pieces,occlusion:{groundY:0}})
  const c=baked.cells[0]
  assert.equal(plain.cells[0].visibility,undefined)
  assert.deepEqual(c.positions,plain.cells[0].positions)
  assert.deepEqual(c.indices,plain.cells[0].indices)
  assert.equal(baked.metrics.bytes-plain.metrics.bytes,5*c.positions.length/3)
  assert.ok(c.visibility.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
  assert.deepEqual(c.ranges.map(r=>c.exposure[r.vertex]),[0,0,255])
  const m=mesh(c)
  const attr=m.geometry.attributes.rockExposure
  assert.ok(attr.array instanceof Float32Array)
  assert.deepEqual(c.ranges.map(r=>attr.getX(r.vertex)),[0,0,1])
  assert.equal(m.geometry.attributes.visibility.count,c.positions.length/3)
  m.geometry.dispose();m.material.dispose()
})
test('the edge table detects open, reversed, repeated and invalid faces',()=>{
  const p=[0,0,0, 1,0,0, 0,1,0, 0,0,1]
  const f=[0,2,1, 0,1,3, 0,3,2, 1,2,3]
  assert.equal(auditMesh(p,f).signedVolume,1/6)
  assert.equal(auditMesh(p,f).boundaryEdges,0)
  assert.equal(auditMesh(p,f.slice(3)).boundaryEdges,3)
  assert.equal(auditMesh(p,[0,1,2,...f.slice(3)]).windingConflicts,3)
  const repeated=auditMesh(p,[...f,0,2,1])
  assert.equal(repeated.windingConflicts,3)
  assert.equal(repeated.boundaryEdges,3)
  assert.throws(()=>auditMesh(p,[0,1,20]),/index/)
})
test('corridor batches contain only section geometry and refresh revision without rebuilding',()=>{
  const road=new Corridor()
  const input={revision:1,lod:'far',formations:[{id:'gate',kind:'arch',form:'gate'}],
    pieces:[{id:'global'}],sections:[{id:'a',line:[[0,0],[2,0]],count:1},
      {id:'b',line:[[5,0],[7,0]],count:1}]}
  const first=road.update(input)
  const a=first.batches.get('a'),b=first.batches.get('b')
  assert.deepEqual(a.objects.map(o=>o.id),['a/0'])
  assert.deepEqual(b.objects.map(o=>o.id),['b/0'])
  const next=road.update({...input,revision:2})
  assert.deepEqual(next.changed,[])
  assert.notEqual(next.batches.get('a'),a)
  assert.equal(next.batches.get('a').revision,2)
  assert.equal(next.batches.get('b').revision,2)
  assert.equal(next.batches.get('a').cells,a.cells)
  assert.equal(next.batches.get('b').cells,b.cells)
  assert.equal(a.revision,1)
  const previous=next.batches.get('a')
  assert.throws(()=>road.update({...input,revision:1.5}),/revision/)
  assert.throws(()=>road.update({...input,revision:3,sections:[...input.sections,
    {id:'bad',line:[[0,0]],count:1}]}),/distinct points/)
  assert.equal(road.batches.get('a'),previous)
  assert.equal(road.batches.get('b').revision,2)
})

test('section cache keeps remote geometry and local IDs',()=>{
  const sections=[{id:'east',line:[[0,0],[4,0]],count:5},{id:'west',line:[[-8,2],[-3,1]],count:4}]
  const road=new Corridor()
  const first=road.update({sections})
  const west=first.batches.get('west')
  assert.deepEqual(first.changed,['east','west'])
  sections[0].line[1][1]=.9
  const next=road.update({sections:sections.slice().reverse()})
  assert.deepEqual(next.changed,['east'])
  assert.equal(next.batches.get('west'),west)
  assert.deepEqual(road.update({sections:[sections[1]]}).removed,['east'])
  assert.deepEqual(road.update({sections:[sections[1]]}).changed,[])
  assert.notEqual(stream(4,'a','scatter')(),stream(4,'a','fracture')())
})
test('material fallback and one draw per occupied cell and rock',()=>{
  const pieces=[{id:'a',x:1},{id:'b',x:-1},{id:'c',rock:'granite',x:2},{id:'d',size:[.01,.01,.01]}]
  const result=compile({pieces,cellSize:8,metresPerPixel:.02})
  assert.equal(result.cells.length,3)
  assert.equal(result.fines.length,1)
  const image=gravelTexture(result.fines,{resolution:32})
  assert.equal(image.image.data.length,4096)
  assert.ok(new Set(image.image.data).size>10)
  image.dispose()
  const object=mesh(result.cells[0])
  assert.equal(object.geometry.attributes.position.array,result.cells[0].positions)
  object.geometry.dispose();object.material.dispose()
})
test('gravel maps rasterize deterministic relief in the core and transfer to the renderer',()=>{
  const grains=[{material:'sandstone',diameter:.032},{material:'sandstone',diameter:.017}]
  const opts={resolution:96,tile:.28}
  const data=gravelData(grains,opts)
  assert.deepEqual(gravelData(grains,opts),data)
  assert.notDeepEqual(gravelData(grains,{...opts,seed:17}).albedo,data.albedo)
  assert.ok(new Set(data.normals).size>90)
  assert.throws(()=>gravelData(grains,{tile:0}),RangeError)
  const {map,normalMap}=gravelMaps(data)
  assert.equal(map.image.data,data.albedo)
  assert.equal(normalMap.image.data,data.normals)
  assert.equal(normalMap.userData.metresPerTile,opts.tile)
  map.dispose();normalMap.dispose()
})
test('subpixel coverage is local, conserved across a tile border and separated by rock',()=>{
  const {fines}=compile({pieces:[{id:'one',size:[.06,.02,.04],x:1,z:.264},{id:'other',size:[.03,.02,.01],x:.5,z:.5,rock:'granite'}],metresPerPixel:.07})
  const options={origin:[0,0],span:[1,1],resolution:[16,16],rock:'sandstone'}
  const left=gravelCoverage(fines,options),right=gravelCoverage(fines,{...options,origin:[1,0]})
  const area=m=>m.image.data.reduce((sum,t)=>sum+t,0)/(16*16*255)
  assert.ok(Math.abs(area(left)+area(right)-fines[0].area)<.000029)
  assert.equal(area(left),area(right))
  assert.ok(left.image.data.every((v,k)=>!v||k%16===15))
  assert.ok(right.image.data.every((v,k)=>!v||k%16===0))
  assert.throws(()=>gravelCoverage(fines,{...options,resolution:[1,0]}),RangeError)
  left.dispose();right.dispose()
})
test('a change to a road profile rebuilds its lining and local gravel atomically',()=>{
  const road=new Corridor()
  const terrain={origin:[0,0],step:[1,1],rows:Array.from({length:3},()=>Array(40).fill(0))}
  const sections=[{id:'a',line:[[0,1],[4,1]],count:3,lining:{stations:[
    {toe:[0,0,0],crest:[0,1,-1]},{toe:[4,0,0],crest:[4,1,-1]}]}},
    {id:'b',line:[[27,1],[34,1]],count:6}]
  const update=()=>road.update({sections,terrain})
  const stable=update().batches.get('b')
  terrain.rows[1][3]=.1
  assert.deepEqual(update().changed,['a'])
  sections[0].lining.stations[1].crest[1]=1.8
  assert.deepEqual(update().changed,['a'])
  assert.ok(road.batches.get('a').objects.some(o=>o.id==='a/lining'))
  const previous=road.batches.get('a')
  sections[0].lining.depth=-1
  assert.throws(update,/depth/)
  assert.equal(road.batches.get('a'),previous)
  assert.equal(road.batches.get('b'),stable)
})
test('exclusion polygons and bounded area scattering',()=>{
  const area=[[-2,-2],[2,-2],[2,2],[-2,2]],exclude=[[[-1,-1],[1,-1],[1,1],[-1,1]]]
  const pieces=scatter({id:'lot',area,diameter:[.14,.28],count:36},{exclude})
  assert.ok(pieces.length>=30)
  for(const o of compile({pieces,exclude}).objects)for(const [x,z] of o.footprint) {
    assert.ok(inside(x,z,area))
    assert.ok(!inside(x,z,exclude[0]))
  }
})
test('terrain creases, exact penetration depth and two supports',()=>{
  const grid={origin:[-1,-1],step:[1,1],rows:[[0,0,0],[0,1,0],[0,0,0]]}
  const geometry={positions:new Float32Array([-.8,0,-.8, .8,0,-.8, 0,0,.8]),indices:[0,1,2]}
  const hit=settle(geometry,{id:'plate',embed:.05,mask:true},grid)
  assert.equal(heightAt(grid,0,0),1)
  assert.ok(Math.abs(hit.bottom-.95)<1e-6)
  assert.equal(hit.mask.depth,.05)
  assert.equal(sampleMask(hit.mask,0,0).depression,.05)
  assert.ok(sampleMask(hit.mask,0,.8).gravel>.99999)
  assert.deepEqual(sampleMask(hit.mask,2,2),{depression:0,gravel:0})
  for(const rock of ['sandstone','granite','limestone']) {
    const {objects}=compile(makePlan({view:'stones',rock,seed:42,lod:'near'}))
    assert.deepEqual(new Set(objects[4].supports.map(p=>p.base)),new Set(['s2','s3']))
    assert.ok(objects.every(o=>o.growth.length&&o.top>o.bottom))
  }
})
test('a tilted fall bridges the lower slab and the bank at every tier',()=>{
  for(const lod of ['near','mid','far']) {
    const plan=makePlan({view:'outcrop',form:'shelf',rock:'sandstone',seed:42,lod})
    const stack={...plan,cliff:null,pieces:plan.pieces.slice(0,2)}
    const {objects:[support,slab]}=compile(stack)
    assert.ok(slab.tilt<-.3&&slab.tilt>-.6)
    const wall=slab.supports.find(s=>s.base===support.id)
    const ground=slab.supports.find(s=>s.base===null)
    assert.ok(wall&&ground)
    assert.ok(wall.x<stack.pieces[1].x&&ground.x>stack.pieces[1].x)
    assert.ok(Math.abs(ground.y-heightAt(plan.terrain,ground.x,ground.z))<1e-6)
    if(lod==='far'){
      const manual=compile({...stack,pieces:[stack.pieces[0],{...stack.pieces[1],tilt:0}]})
      assert.equal(manual.objects[1].tilt,0)
    }
  }
})
test('closed, outward-facing relief on an existing cut',()=>{
  const stations=[{toe:[0,0,0],crest:[0,2,-1]},{toe:[2,0,0],crest:[2,2,-1]},{toe:[4,.2,.3],crest:[4,2.1,-.8]}]
  const {positions,indices,colors,normals}=finish(lining({stations,id:'cut'}))
  const a=auditMesh(positions,indices)
  assert.ok(a.signedVolume>0 && !a.boundaryEdges&&!a.degenerateTriangles&&!a.windingConflicts)
  assert.ok(colors.every(Number.isFinite)&&normals.every(Number.isFinite))
  assert.ok(Math.abs(bed(0,0,0)-bed(0,0,1e-6))<1e-6)
})
test('large numeric inputs fail before geometry or bucket loops become unbounded',()=>{
  const stations=[{toe:[0,0,0],crest:[0,1,-1]},{toe:[2,0,0],crest:[2,1,-1]}]
  const raw=lining({id:'probe',stations})
  assert.throws(()=>finish(raw,'sandstone',NaN),/tint/)
  assert.throws(()=>finish(raw,'sandstone',Infinity),/tint/)
  assert.throws(()=>finish(raw,'sandstone',1e100),/tint/)
  assert.throws(()=>lining({id:'probe',stations,depth:Infinity}),/depth/)
  assert.throws(()=>lining(),/stations/)
  assert.throws(()=>scatter(),/section object/)
  assert.throws(()=>talusFan(),/fan object/)
  assert.throws(()=>planSections(),/input object/)
  assert.throws(()=>settle(),/geometry\.positions/)
  assert.throws(()=>fixedSurface(),/positions, indices and a surface spec/)
  assert.throws(()=>stream(NaN,'probe','probe'),/seed/)
  assert.throws(()=>stoneMaterial('sandstone',{tile:0}),/tile/)
  assert.throws(()=>stoneMaterial('sandstone',{strength:Infinity}),/strength/)
  assert.throws(()=>stoneMaterial('sandstone',{waterline:NaN}),/waterline/)
  assert.throws(()=>stoneMaterial('sandstone',{waterStage:1e100}),/waterStage/)
  assert.throws(()=>stoneMaterial('sandstone',{moss:1.1}),/moss/)
  assert.throws(()=>stoneMaterial('sandstone',{erosion:{strength:NaN}}),/erosion\.strength/)
  assert.throws(()=>compile({pieces:[{id:'large',embed:1e100}]}),/embed/)
  assert.throws(()=>compile({cellSize:'3'}),/cellSize/)
  assert.throws(()=>scatter({id:'wide',line:[[0,0],[2,0]],width:1e100,count:1,diameter:[.1,.2]}),/safe spatial buckets/)
  assert.throws(()=>talusFan({id:'long',origin:[0,0],length:1e100,width:1,count:1,diameter:[.1,.2]}),/safe spatial buckets/)
  assert.throws(()=>scatter({id:'huge',line:[[0,0],[2,0]],count:1e12,diameter:[.1,.2]}),/count/)
  assert.throws(()=>talusFan({id:'huge',origin:[0,0],length:2,width:1,count:1e12,diameter:[.1,.2]}),/count/)
  assert.throws(()=>gravelData([{material:'sandstone',diameter:.1}],{resolution:1e12}),/resolution/)
  assert.throws(()=>gravelCoverage([{material:'sandstone',x:0,z:0,area:.1}],{origin:[0,0],span:[1,1],resolution:[1e12,1]}),/pixels/)
  assert.throws(()=>settle({positions:new Float32Array([0,0,0]),indices:new Uint16Array()},{yaw:NaN}),/yaw/)
  assert.throws(()=>marchingTetrahedra({nx:1e12,ny:2,nz:2,cell:1,values:new Float32Array(27)}),/samples/)
  assert.throws(()=>createSplineTerrainModifier([{x:0,z:0},{x:1e100,z:0}]),/10000 samples/)
  const heightfield=createHeightfieldKernelAdapter({generateHeightfield:({width,height})=>new Float32Array(width*height),computeHeightfieldNormals:(h,w,ht)=>new Float32Array(w*ht*3),hydraulicErosion:()=>{}})
  assert.throws(()=>heightfield.generateChunk({width:1e12,height:2}),/samples/)
  assert.throws(()=>heightfield.erode(new Float32Array(4),1e12,2),/samples/)
  assert.throws(()=>heightfield.erode(new Float32Array(3),2,2),/Float32Array/)
  const shortKernel=createHeightfieldKernelAdapter({generateHeightfield:()=>new Float32Array(2),computeHeightfieldNormals:()=>new Float32Array(0)})
  assert.throws(()=>shortKernel.generateChunk({width:2,height:2}),/samples/)
  assert.throws(()=>checkPatch(null),RangeError)
  assert.throws(()=>checkPatch({positions:new Float32Array(9)}),RangeError)
  assert.throws(()=>checkPatch({positions:new Float32Array(9),indices:[0,0.5,2]}),RangeError)
  assert.throws(()=>stoneMaterial('not-a-rock'),RangeError)
  const p=new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]),i=new Uint16Array([0,2,1,0,1,3,0,3,2,1,2,3])
  assert.throws(()=>taubinSmooth(p,i,Infinity),/iterations/)
  assert.throws(()=>taubinSmooth(p,i,1,1e100),/lambda/)
})

test('cliff worker transfers full arrays and retains local spans until cancelled',async()=>{
  const client=new GeologyWorker(nodeWorker,{reuse:true})
  const stations=Array.from({length:8},(_,i)=>({id:String(i),toe:[i,0,0],crest:[i,2,-.4]}))
  const plan={id:'bend',stations,lod:'far',axis:[1,0]},cache=new Map()
  try{
    const first=await client.cliffLine(plan,6)
    assert.deepEqual(first,cliffLine(plan,cache))
    const rock=mesh(first)
    assert.equal(rock.geometry.getAttribute('bankMask').array,first.masks)
    assert.equal(rock.geometry.getAttribute('bankMask').normalized,true)
    rock.geometry.dispose();rock.material.dispose()
    stations[4].crest[1]+=.5
    const next=client.cliffLine(plan,7)
    assert.equal(await client.cliffLine(plan,5),null)
    const result=await next
    assert.deepEqual(result,cliffLine(plan,cache))
    assert.deepEqual(result.changed,['2','3','4','5'])
    client.cancel()
    const active=client.cliffLine(plan,8)
    client.cancel()
    assert.equal(await active,null)
    assert.deepEqual(await client.cliffLine(plan,9),cliffLine(plan))
  }finally{client.cancel()}
})
