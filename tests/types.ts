import { soilProfile, compile, Corridor, outcrop, visibleIndices, elbeBed, sandstonePores, formation, formations, processOf, waterDistance, heightAt, slateFace, type Input, type Patch } from 'geolojs'
import { soilMaterial, mesh,gravelTexture,gravelCoverage,gravelMaps } from 'geolojs/three'
import { stoneMaterial, weatherTexture, laminaTexture, sandstonePoreTexture } from 'geolojs/webgpu'
import { GeologyWorker } from 'geolojs/client'
import { surfaceTypes,surfaceData } from 'geolojs'
import { surfaceMaps } from 'geolojs/webgpu'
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
