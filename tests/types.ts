import { createGorgeQuery, type GorgeHit, gorge, gorgeAnchors, gorgeMorph, type GorgeCache, type GorgeOptions, fractureData, growthSites, soilProfile, compile, Corridor, outcrop, visibleIndices, elbeBed, sandstonePores, formation, formations, processOf, waterDistance, heightAt, slateFace, cliffLine, type CliffLineCache, type CliffLineOptions, type Input, type Patch } from 'geolojs'
import { soilMaterial, mesh,gravelTexture,gravelCoverage,gravelMaps } from 'geolojs/three'
import { gorgeMaterial, fractureTexture, stoneMaterial, weatherTexture, laminaTexture, sandstonePoreTexture } from 'geolojs/webgpu'
import { GeologyWorker } from 'geolojs/client'
import { surfaceTypes,surfaceData } from 'geolojs'
import { surfaceMaps } from 'geolojs/webgpu'
import {checkPatch,isPatch,createHeightfieldKernelAdapter,type Terrain} from 'geolojs'
const terrainInput:Terrain={origin:[0,0],step:[1,1],rows:[[0,0],[0,0]]}
if(isPatch(terrainInput))checkPatch(terrainInput)
const heightfield=createHeightfieldKernelAdapter({
  generateHeightfield:({width,height})=>({heights:new Float32Array(width*height)}),
  computeHeightfieldNormals:(heights,width,height,cellSize)=>({normals:new Float32Array(width*height*3)}),
  hydraulicErosion:(heights,width,height,options)=>heights
})
const chunk=heightfield.generateChunk({width:4,height:3,cellSize:1,seed:42})
const eroded:Float32Array=heightfield.erode(chunk.heights,chunk.width,chunk.height,{iterations:2})
const surface=surfaceMaps(surfaceData('gneiss',{size:128,seed:42}))
stoneMaterial(surfaceTypes.gneiss.rock,{surface})
surface.map.dispose();surface.normalRoughness.dispose()
const plan:Input={revision:1,sections:[{id:'bank',line:[[0,0],[4,2]],width:1,kind:'chip'}]}
const result=compile(plan)
gravelMaps(result.fines,{resolution:128})
gravelCoverage(result.fines,{origin:[0,0],span:[2,4],resolution:[128,256]}).dispose()
const wall=outcrop({detach:{id:'plate',source:[-1.72,1.48,.61],size:[1.67,.33,3.18],x:1,z:2}})
outcrop({profile:'game',form:'pillar',lod:'mid',reduction:'quadric'})
outcrop({rock:'gohrisch',profile:'game',form:'alcove',lod:'near'})
const height:number=elbeBed(1,2,3)
const pores:Uint8Array=sandstonePores(256)
stoneMaterial('gohrisch',{formation:'alcove',erosion:{normalHeight:sandstonePoreTexture(),tile:.72}})
if (wall.detached) wall.detached.wallSeam.forEach(i=>wall.positions[i*3])
new Corridor().update(plan)
const material=stoneMaterial('sandstone',{map:gravelTexture(result.fines),laminae:laminaTexture(512),formation:'pillar'})
const packed=gravelTexture(result.fines)
stoneMaterial('basalt',{formation:'organ',sourceCoordinates:true,weather:weatherTexture()})
stoneMaterial('granite',{normalRoughness:packed,erosion:{normalHeight:packed}})
stoneMaterial('granite',{normalMap:packed,roughnessMap:packed,erosion:{heightMap:packed,normalMap:packed}})
if(plan.terrain)for(const cell of result.cells)mesh({...cell,...visibleIndices(cell,plan.terrain)},material)
for(const batch of result.cells)mesh(batch,material)
new GeologyWorker().build(plan).then(result=>result?.metrics.triangles)
const detail=compile({pieces:[{id:'bench',source:[1,2.4,.7],segments:16,detailCap:'mid'}],
  cliff:{form:'shelf',targetTriangles:30000},joints:true,occlusion:{groundY:0,radius:1}})
for (const cell of detail.cells) {
  const weather=weatherTexture(64)
  mesh(cell,stoneMaterial(cell.material,{weather,joints:!!cell.joints,sourceCoordinates:!!cell.rockPositions,occlusion:!!cell.visibility}))
}
const patch:Patch={positions:new Float32Array(9),indices:new Uint32Array([0,1,2])}
const ground:number=heightAt(patch,.2,.2)
const bedding=formation({kind:'landform',form:'fold',erosion:.4})
const talusControl=processOf('landform','talus')
const tower=formation({kind:'hoodoo',form:'goblins',erosion:.7,count:3,lod:'mid'})
tower.parts.forEach(part=>tower.indices.subarray(part.start,part.start+part.count))
const [w,h,d]=formations.basalt.forms.organ??[1,ground,1]
const site=compile({terrain:patch,water:{line:[[0,1,0],[w,.4,d]],up:[0,1,0]},formations:[{id:'pipes',kind:'basalt',form:'organ',[processOf('basalt')]:.6,size:[w,h,d]}],
  pieces:[{id:'drum',kind:'drum',rock:'basalt'}]})
site.objects[0].colliders?.map(c=>c.footprint.length*(c.top-c.bottom))
const damp:Float32Array=waterDistance(tower.positions,{line:[[0,0,0]]})
stoneMaterial('basalt',{waterDistance:damp.length>0,waterStage:.1})
const slate=slateFace({path:[[0,0],[4,1]],top:s=>2+.2*s,out:.9,lod:'mid'})
slate.ledges.map(l=>l.position[1])
mesh(slate)
const cut=soilProfile({path:[[0,0],[1,1]],layers:[{type:'ash',thickness:.04,boundary:'sharp'}]})
mesh(cut,soilMaterial())
const horizonPoint:[number,number,number]=cut.boundaries[0].bottom[0]
const bankOptions:CliffLineOptions={id:'bank',kind:'chalk',axis:[1,0],lod:'mid',waterLevel:.2,
  stations:[{id:'a',toe:[0,0,0],crest:[0,2,-.6]},{id:'b',toe:[2,0,0],crest:[2,2,-.6]}]}
const bankCache:CliffLineCache=new Map()
const bank=cliffLine(bankOptions,bankCache)
const bankWorker=new GeologyWorker(undefined,{reuse:true})
bankWorker.cliffLine(bankOptions,3).then(line=>line?.changed)
const river:GorgeOptions={material:'gohrisch',stations:[
  {id:'first',center:[0,0,7],width:5,left:7,right:8,fall:'left'},
  {id:'mid',center:[1,0,0],width:4,left:8,right:7,chock:true},
  {id:'last',center:[1,0,-6],width:4,left:7,right:8}
],levels:{first:'far'}}
const gorgeCache:GorgeCache=new Map()
const reach=gorge(river,gorgeCache).sections[0]
const overhang:GorgeHit|null=createGorgeQuery(reach).raycast([0,1.5,3],[0,1,0] as const,8)
overhang?.normal[1]
gorgeMaterial('sandstone',{laminae:laminaTexture(128)})
gorgeAnchors(reach).map(site=>[site.key,site.vertex,site.side])
reach.rock.ranges.map(r=>r.visible)
reach.fracture?.pairs.slice()
gorgeMorph(gorge({...river,levels:{first:'near'}}).sections[0],reach).normals
gorgeMaterial('gohrisch',{weather:weatherTexture(64),fractures:fractureTexture(128)})
bankWorker.gorge(river,4).then(result=>result?.sections[0].rock.rockPositions)
bankWorker.cancel()
const partings=fractureTexture(512)
stoneMaterial('limestone',{fractures:partings})
const tileBytes:Uint8Array=fractureData(128)
partings.dispose()
const gate=formation({kind:'arch',form:'gate',erosion:.62})
for(const {normal,key} of growthSites(gate,{minUp:.5}))key.repeat(normal.length)
for(const {soil,wet,fracture,cover} of growthSites(bank,{spacing:.18,waterLevel:.04}))Math.max(soil,wet,fracture,cover)
const bankMasks:Uint8Array=bank.masks
const bankBounds:[number,number,number]=bank.bounds.max
bank.sections.map(s=>s.first+s.steps)
bank.bend.map(v=>v+bankMasks[0]+bankBounds[0])
// @ts-expect-error Cliff stations require an ID.
cliffLine({stations:[{toe:[0,0,0],crest:[0,2,0]}]})
// @ts-expect-error Cliff materials use the cliff-line vocabulary.
cliffLine({...bankOptions,kind:'granite'})
if(processOf('tufa')==='porosity')formations.tufa.process.startsWith('porosity')
if(formations.tufa.process==='porosity')reach.bed.rockPositions.slice(reach.bed.visibility.length+reach.bed.exposure.length)
