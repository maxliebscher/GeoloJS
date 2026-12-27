import assert from 'node:assert/strict'
import {test} from 'node:test'
import {auditMesh,gorge} from '../src/index.js'
import {gorgePlan} from '../demo/gorges.js'

const options=()=>({seed:42,material:'gohrisch',lod:'far',scree:2,stations:[
  {id:'a',center:[0,0,8],width:6,left:7,right:7,fall:'left',chock:true},
  {id:'b',center:[0,0,0],width:6,left:7,right:7},
  {id:'c',center:[0,0,-8],width:6,left:7,right:7,fall:'right'},
  {id:'d',center:[0,0,-16],width:6,left:7,right:7}
]})

const range=(mesh,id)=>{
  const r=mesh.ranges.find(r=>r.id===id)
  assert.ok(r,`Missing ${id}`)
  return r
}
const point=(p,i)=>[p[3*i],p[3*i+1],p[3*i+2]]
const near=(a,b,tol=4e-5)=>assert.ok(Math.abs(a-b)<=tol,`${a} differs from ${b}`)

// Test the reported point against actual triangles, including contacts in
// triangle interiors and along edges. A nearby vertex alone is insufficient.
function onSurface(mesh,start,count,p,tol=5e-5) {
  const {positions:q,indices:ix}=mesh
  for(let k=start;k<start+count;k+=3) {
    const a=3*ix[k],b=3*ix[k+1],c=3*ix[k+2]
    let outside=false
    for(let d=0;d<3;d++)if(p[d]<Math.min(q[a+d],q[b+d],q[c+d])-tol||p[d]>Math.max(q[a+d],q[b+d],q[c+d])+tol){outside=true;break}
    if(outside)continue
    const ux=q[b]-q[a],uy=q[b+1]-q[a+1],uz=q[b+2]-q[a+2]
    const vx=q[c]-q[a],vy=q[c+1]-q[a+1],vz=q[c+2]-q[a+2]
    const wx=p[0]-q[a],wy=p[1]-q[a+1],wz=p[2]-q[a+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const n2=nx*nx+ny*ny+nz*nz
    if(n2<1e-20||Math.abs(wx*nx+wy*ny+wz*nz)>tol*Math.sqrt(n2))continue
    const uu=ux*ux+uy*uy+uz*uz,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz
    const wu=wx*ux+wy*uy+wz*uz,wv=wx*vx+wy*vy+wz*vz
    const s=(vv*wu-uv*wv)/n2,t=(uu*wv-uv*wu)/n2
    if(s>=-2e-4&&t>=-2e-4&&s+t<=1+2e-4)return true
  }
  return false
}

function checkSolid(mesh,r) {
  const p=mesh.positions.slice(3*r.vertex,3*(r.vertex+r.vertices))
  const i=Array.from(mesh.indices.slice(r.start,r.start+r.count),v=>v-r.vertex)
  const audit=auditMesh(p,i)
  assert.equal(audit.boundaryEdges,0,`${r.id} is open`)
  assert.equal(audit.degenerateTriangles,0,`${r.id} has degenerate triangles`)
  assert.equal(audit.windingConflicts,0,`${r.id} has inconsistent winding`)
  assert.ok(audit.signedVolume>0,`${r.id} has nonpositive volume`)
}

function scarPairs(section,side) {
  const {rock,fracture}=section
  assert.equal(fracture.side,side)
  assert.ok(fracture.pairs.length>20&&fracture.pairs.length%2===0)
  const wall=range(rock,side),block=range(rock,'fall'),pairs=[]
  for(let k=0;k<fracture.pairs.length;k+=2) {
    const a=fracture.pairs[k],b=fracture.pairs[k+1]
    assert.ok(a>=wall.vertex&&a<wall.vertex+wall.vertices)
    assert.ok(b>=block.vertex&&b<block.vertex+block.vertices)
    const scar=point(rock.positions,a),source=point(rock.rockPositions,b),landed=point(rock.positions,b)
    assert.deepEqual(scar,source,'scar and block source share exact world coordinates')
    pairs.push({source,landed})
  }
  assert.ok(pairs.some(({source,landed})=>Math.hypot(...source.map((v,k)=>v-landed[k]))>.5))
  // The landing is a rigid transform of the original scar.
  for(let k=1;k<pairs.length;k+=17) {
    const a=pairs[0],b=pairs[k]
    const distance=key=>Math.hypot(...a[key].map((v,j)=>v-b[key][j]))
    near(distance('source'),distance('landed'))
  }
  return pairs
}

function checkChock(section) {
  const {rock,placements}=section,chock=range(rock,'chock')
  const placement=placements.find(p=>p.id==='chock')
  assert.ok(placement)
  assert.deepEqual(placement.supports.map(p=>p.base).sort(),['left','right'])
  for(const s of placement.supports) {
    const wall=range(rock,s.base),p=[s.x,s.y,s.z]
    assert.ok(onSurface(rock,wall.start,wall.front,p),`Chock misses ${s.base} wall triangles`)
    assert.ok(onSurface(rock,chock.start,chock.count,p),`Chock misses its ${s.base} support`)
  }
}

function checkLanding(section) {
  const {rock,bed,placements}=section,block=range(rock,'fall')
  const placement=placements.find(p=>p.id==='fall')
  assert.ok(placement?.supports.length>0,'Fallen block has no bed support')
  for(const s of placement.supports) {
    assert.equal(s.base,null)
    assert.ok(onSurface(rock,block.start,block.count,[s.x,s.y,s.z]),'Support misses fallen block')
    // The block is embedded 8.5 cm below the bed at its contact points.
    assert.ok(onSurface(bed,0,bed.indices.length,[s.x,s.y+.085,s.z]),'Support misses bed triangles')
  }
}

function bodyPositions(mesh,id) {
  const r=range(mesh,id)
  return mesh.positions.slice(3*r.vertex,3*(r.vertex+r.vertices))
}

test('scar mates, rigid landing and both chock contacts stay anchored across tiers',()=>{
  let baseline
  for(const lod of ['far','mid','near']) {
    const section=gorge({...options(),lod,active:['a']}).sections[0]
    for(const r of section.rock.ranges)checkSolid(section.rock,r)
    const pairs=scarPairs(section,'left')
    checkChock(section);checkLanding(section)
    const current={pairs,block:bodyPositions(section.rock,'fall'),chock:bodyPositions(section.rock,'chock'),
      supports:section.placements.find(p=>p.id==='chock').supports}
    if(baseline) {
      assert.equal(current.pairs.length,baseline.pairs.length)
      for(let k=0;k<current.pairs.length;k++)for(const key of ['source','landed'])
        for(let j=0;j<3;j++)near(current.pairs[k][key][j],baseline.pairs[k][key][j])
      for(const key of ['block','chock']) {
        assert.equal(current[key].length,baseline[key].length)
        for(let k=0;k<current[key].length;k++)near(current[key][k],baseline[key][k])
      }
      for(let k=0;k<2;k++)for(const axis of ['x','y','z'])near(current.supports[k][axis],baseline.supports[k][axis])
    }else baseline=current
  }
})

test('refinement reuses the bed and seat solution and matches a cold build',()=>{
  const plan=options(),cache=new Map()
  const run=patch=>gorge({...plan,active:['a'],...patch},cache).sections[0]
  const low=run({}),snapshot=structuredClone(low)
  for(const [lod,rockfall] of [['mid',true],['near',false],['far',true],['near',true]]){
    const section=run({lod,rockfall})
    assert.equal(section.bed,low.bed)
    assert.equal(section.line,low.line)
    assert.equal(section.placements.at(-1),low.placements.at(-1))
    assert.deepEqual(section,gorge({...plan,lod,rockfall,active:['a']}).sections[0])
    assert.deepEqual(snapshot,low)
  }
  assert.notEqual(run({seed:57}).bed,low.bed)
})

test('deposits stay supported, unchanged on release and independent of later scatter',()=>{
  const plan={...gorgePlan({gorge:'saxony',lod:'far'}),active:['reach-1']}
  const section=patch=>gorge({...plan,...patch}).sections[0]
  const samples=s=>s.placements.filter(p=>p.id.startsWith('scree/'))
  const first=section({}),stones=samples(first)
  assert.deepEqual(stones,samples(section({rockfall:false})))
  assert.deepEqual(stones,samples(section({lod:'near'})))
  const dense=section({scree:96})
  const crowded=samples(dense)
  assert.deepEqual(stones,crowded.slice(0,stones.length))
  assert.equal(crowded.length,96)
  for(const p of crowded){
    assert.ok(p.coverage>.99999&&p.supports.length>0)
    assert.ok(p.supports.every(s=>s.base===null))
  }
  clearFaces(dense.rock)
})

test('turning rockfall off changes only affected cached reaches',()=>{
  const input=options(),cache=new Map(),first=gorge(input,cache),snapshot=structuredClone(first)
  const off=gorge({...input,rockfall:false},cache)
  assert.deepEqual(off.changed,['a','c'])
  assert.equal(off.sections[1],first.sections[1])
  for(const s of off.sections) {
    assert.equal(s.fracture,undefined)
    assert.ok(!s.rock.ranges.some(r=>r.id==='fall'))
  }
  assert.ok(off.sections[0].rock.ranges.some(r=>r.id==='chock'))
  assert.deepEqual(first,snapshot,'previous output remains usable')
  const restored=gorge(input,cache)
  assert.deepEqual(restored.changed,['a','c'])
  assert.equal(restored.sections[1],first.sections[1])
  assert.deepEqual(restored.sections,first.sections)
  scarPairs(restored.sections[2],'right')
  checkLanding(restored.sections[2])
})

test('demo reaches retain their scar mates and physical supports',()=>{
  for(const name of ['saxony','alpine','slot']) {
    const plan=gorgePlan({gorge:name,lod:'far'})
    const result=gorge({...plan,active:['reach-1','reach-3','reach-5']})
    for(const section of result.sections) {
      for(const r of section.rock.ranges)checkSolid(section.rock,r)
      if(section.fracture) {
        scarPairs(section,section.id==='reach-1'?'left':'right')
        checkLanding(section)
      }
      if(section.placements.some(p=>p.id==='chock'))checkChock(section)
    }
    assert.ok(result.sections[0].fracture&&result.sections[2].fracture)
    assert.equal(result.sections[1].placements.some(p=>p.id==='chock'),name!=='slot')
  }
})

// A closed mesh may still fold through itself. Test strict edge / triangle
// crossings away from contacts, one-dimensional seams and shared vertices.
function crossing(a,b,t) {
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
  const [p,q,r]=t
  const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2]
  const vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2]
  const hx=y*vz-z*vy,hy=z*vx-x*vz,hz=x*vy-y*vx
  const d=ux*hx+uy*hy+uz*hz
  if(Math.abs(d)<1e-10)return false
  const ax=a[0]-p[0],ay=a[1]-p[1],az=a[2]-p[2]
  const u=(ax*hx+ay*hy+az*hz)/d
  const eps=1e-4
  if(u<eps||u>1-eps)return false
  const kx=ay*uz-az*uy,ky=az*ux-ax*uz,kz=ax*uy-ay*ux
  const v=(x*kx+y*ky+z*kz)/d
  if(v<eps||v+u>1-eps)return false
  const s=(vx*kx+vy*ky+vz*kz)/d
  return s>eps&&s<1-eps
}

function clearFaces(rock) {
  const p=Array.from({length:rock.positions.length/3},(_,i)=>point(rock.positions,i))
  const a=[]
  for(const r of rock.ranges){
    for(let i=r.start;i<r.start+r.count;i+=3) {
      const t=Array.from(rock.indices.subarray(i,i+3),j=>p[j])
      const min=t[0].map((x,k)=>Math.min(x,t[1][k],t[2][k]))
      const max=t[0].map((x,k)=>Math.max(x,t[1][k],t[2][k]))
      a.push({t,min,max,id:r.id})
    }
  }
  a.sort((a,b)=>a.min[1]-b.min[1])
  for(let i=0;i<a.length;i++){
    const u=a[i]
    for(let j=i+1;j<a.length&&a[j].min[1]<u.max[1];j++){
      const v=a[j]
      if(u.id===v.id&&(u.id==='left'||u.id==='right'))continue
      if(u.max[0]<v.min[0]||v.max[0]<u.min[0]||u.max[2]<v.min[2]||v.max[2]<u.min[2])continue
      if(u.t.some(p=>v.t.includes(p)))continue
      for(let k=0;k<3;k++){
        if(crossing(u.t[k],u.t[(k+1)%3],v.t)||crossing(v.t[k],v.t[(k+1)%3],u.t))
          assert.fail(rock.key+' '+u.id+' crosses '+v.id)
      }
    }
  }
}

test('fracture rims, opposing walls, chocks and loose debris stay separate in the regression seeds',()=>{
  for(const [gorgeName,seed] of [['saxony',42],['saxony',43],['saxony',48],['saxony',49],['alpine',13],['slot',42]]){
    const plan=gorgePlan({gorge:gorgeName,seed,lod:'far'})
    for(const s of gorge({...plan,active:['reach-1','reach-3','reach-5']}).sections)clearFaces(s.rock)
  }
})
