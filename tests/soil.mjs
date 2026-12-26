import {test} from 'node:test'
import assert from 'node:assert/strict'
import {soilProfile} from '../src/index.js'
import {mesh,soilMaterial} from '../src/three.js'

const make=options=>soilProfile({path:[[0,0],[1,0],[1.5,.4]],lod:'mid',...options})
const flat={type:'cultural',thickness:.32,waviness:0}

test('soil profiles are reproducible, finite and indexed across tiers',()=>{
  for(const preset of ['loessOverGravel','clayOverChalk','riverTerrace','forestBrownEarth']) {
    let count=Infinity
    for(const lod of ['near','mid','far']) {
      const wall=make({preset,lod})
      for(const field of ['positions','normals','colors'])assert.ok(wall[field].every(Number.isFinite))
      assert.equal(wall.indices.length,wall.triangles*3)
      assert.ok(wall.indices.every(i=>i<wall.positions.length/3))
      assert.ok(wall.triangles<count)
      count=wall.triangles
      assert.equal(wall.boundaries.reduce((n,b)=>n+b.count,0),wall.indices.length)
      for(const [i,b] of wall.boundaries.entries()) {
        assert.equal(b.top.length,wall.stations.length)
        if(i)assert.deepEqual(b.top,wall.boundaries[i-1].bottom)
        assert.ok(b.top.every((p,j)=>p[1]>b.bottom[j][1]))
      }
    }
  }
  assert.deepEqual(make(),make())
  assert.notDeepEqual(make().positions,make({seed:43}).positions)
  const item=mesh(make(),soilMaterial())
  assert.ok(item.geometry.boundingBox&&item.material.vertexColors)
})

test('placement samples follow a sloping top, dip and the actual cut vertices',()=>{
  const wall=make({path:[[0,0],[2,0]],top:s=>2+s*.1,layers:[{...flat,dip:.05},{type:'ash',thickness:.04,waviness:0}]})
  const [a,b]=wall.boundaries
  const p=wall.positions
  const vertices=new Set()
  for(let i=0;i<p.length;i+=3)vertices.add(p.slice(i,i+3).join())
  for(const [i,s] of wall.stations.entries()) {
    assert.ok(Math.abs(a.bottom[i][1]-(2+s*.1-.32-.05*(s-1)))<1e-8)
    assert.ok(vertices.has(Float32Array.from(b.top[i]).join()))
  }
})

test('a pit closes the final strip and faces inward for either path winding',()=>{
  const path=[[0,0],[2,0],[2,2],[0,2]]
  const options={closed:true,layers:[flat],slumps:false}
  const wall=make({...options,path})
  assert.deepEqual(wall,make({...options,path:[path[0],...path.slice(1).reverse()]}))
  assert.equal(wall.length,8)
  assert.deepEqual(wall,make({...options,path:[...path,path[0]]}))
  const {indices,positions,normals}=wall
  const size=6*Math.ceil(flat.thickness/.025)
  const start=indices.length-size*wall.stations.length
  const strip=indices.slice(start,start+size)
  assert.ok(strip.includes(0))
  assert.ok(strip.some(i=>i>0&&positions[3*i+2]>positions[2]))
  assert.ok(normals[2]>0&&normals[0]>0)
})

test('lenses, graded contacts, tool strokes and slumps alter the cut',()=>{
  const layers=[flat,{type:'sand',thickness:.7}]
  const wall=make({layers})
  assert.notDeepEqual(make({layers,toolMarks:true}).positions,wall.positions)
  assert.notDeepEqual(make({layers,slumps:false}).positions,wall.positions)
  assert.notDeepEqual(make({layers:[{...flat,boundary:'gradual'},layers[1]]}).colors,wall.colors)
  const lens={type:'gravel',at:.8,width:.7,thickness:.2}
  assert.ok(make({layers:[{...flat,lenses:[lens]},layers[1]]}).triangles>wall.triangles)
})

test('malformed paths, layers, lenses and oversized cuts fail early',()=>{
  for(const o of [{path:[[0,0],[0,0]]},{closed:true,path:[[0,0],[1,0]]},{layers:[]},
    {layers:[{...flat,type:'missing'}]},{layers:[{...flat,thickness:0}]},{layers:[{...flat,lenses:[{}]}]},
    {seed:NaN},{top:()=>Infinity},{top:1e28},{path:[[0,0],[1e6,0]]}])assert.throws(()=>make(o),RangeError)
})
