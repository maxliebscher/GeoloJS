import assert from 'node:assert/strict'
import {test} from 'node:test'
import {auditMesh,gorge,gorgeAnchors,gorgeMorph} from '../src/index.js'

const options=(xs=[0,0,0])=>({seed:42,material:'gohrisch',lod:'far',
  stations:xs.map((x,i)=>({id:String.fromCharCode(97+i),center:[x,0,8*(1-i)],width:6,left:7,right:7}))})

function attributes(mesh) {
  const {positions:p,indices:i,normals,colors}=mesh
  assert.ok(p.length>0&&i.length>0)
  assert.equal(p.length%3,0)
  assert.equal(i.length%3,0)
  assert.equal(normals.length,p.length)
  assert.equal(colors.length,p.length)
  for(const a of [p,normals,colors])assert.ok(a.every(Number.isFinite))
  assert.ok(i.every(v=>Number.isInteger(v)&&v>=0&&v<p.length/3))
}

function checkSection(section) {
  const {rock,bed}=section
  attributes(rock);attributes(bed)
  assert.equal(rock.rockPositions.length,rock.positions.length)
  assert.ok(rock.rockPositions.every(Number.isFinite))
  assert.deepEqual(rock.ranges.map(r=>r.id).filter(id=>id==='left'||id==='right').sort(),['left','right'])
  for(const r of rock.ranges) {
    const positions=rock.positions.slice(3*r.vertex,3*(r.vertex+r.vertices))
    const indices=rock.indices.slice(r.start,r.start+r.count)
    assert.ok(indices.length>0&&indices.every(v=>v>=r.vertex&&v<r.vertex+r.vertices))
    const local=Array.from(indices,v=>v-r.vertex)
    const audit=auditMesh(positions,local)
    assert.equal(audit.boundaryEdges,0,`${section.id}/${r.id} is open`)
    assert.equal(audit.degenerateTriangles,0,`${section.id}/${r.id} has degenerate triangles`)
    assert.equal(audit.windingConflicts,0,`${section.id}/${r.id} has inconsistent winding`)
    assert.ok(audit.signedVolume>0,`${section.id}/${r.id} has nonpositive volume`)
  }
  const bedAudit=auditMesh(bed.positions,bed.indices)
  assert.ok(bedAudit.boundaryEdges>0,'bed is an open surface')
  assert.equal(bedAudit.degenerateTriangles,0)
  assert.equal(bedAudit.windingConflicts,0)
}

function rangePoints(mesh,id) {
  const r=mesh.ranges.find(r=>r.id===id)
  assert.ok(r)
  return Array.from({length:r.vertices},(_,i)=>Array.from(mesh.positions.slice(3*(r.vertex+i),3*(r.vertex+i)+3)))
}

function seam(mesh,id,z) {
  return [...new Set(rangePoints(mesh,id).filter(p=>Math.abs(p[2]-z)<2e-5)
    .map(p=>p.map(v=>Math.round(v*1e4)).join(',')))].sort()
}

test('gorge produces deterministic closed walls and an open bed for each geology',()=>{
  for(const material of ['gohrisch','limestone','sandstone']) {
    const input={...options(),material}
    const a=gorge(input),b=gorge(input)
    assert.deepEqual(a.sections.map(s=>s.id),['a','b'])
    assert.deepEqual(a.changed,['a','b'])
    assert.deepEqual(a.removed,[])
    for(const [i,s] of a.sections.entries()) {
      checkSection(s)
      for(const field of ['positions','indices','normals','colors','rockPositions'])
        assert.deepEqual(s.rock[field],b.sections[i].rock[field])
      assert.deepEqual(s.bed.positions,b.sections[i].bed.positions)
    }
    assert.notDeepEqual(a.sections[0].rock.positions,gorge({...input,seed:43}).sections[0].rock.positions)
  }
})

test('wall sides follow travel direction and mixed tiers meet at the station',()=>{
  for(const reverse of [false,true]) {
    const input=options()
    if(reverse)input.stations.reverse()
    const full=gorge({...input,levels:{[input.stations[0].id]:'near'}})
    const [first,second]=full.sections
    assert.deepEqual(full.sections.map(s=>s.id),input.stations.slice(0,-1).map(s=>s.id))
    assert.equal(first.lod,'near')
    assert.equal(second.lod,'far')
    checkSection(first);checkSection(second)
    for(const s of full.sections)for(const side of ['left','right']) {
      const points=rangePoints(s.rock,side)
      const sign=(side==='left'?-1:1)*(reverse?-1:1)
      assert.ok(points.reduce((sum,p)=>sum+sign*p[0],0)/points.length>0,`${side} follows travel direction`)
    }
    const z=input.stations[1].center[2]
    for(const side of ['left','right']) {
      const a=seam(first.rock,side,z),b=seam(second.rock,side,z)
      assert.ok(a.length>3&&b.length>3,`${side} has a shared cross section`)
      assert.deepEqual(a,b,`${side} agrees across a mixed-tier seam`)
    }
  }
})

const sub=(a,b)=>a.map((v,k)=>v-b[k])
const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0)
function segmentDistanceSquared(p,a,b) {
  const ab=sub(b,a),ap=sub(p,a),d=dot(ab,ab)
  const t=d?Math.max(0,Math.min(1,dot(ap,ab)/d)):0
  return ap.reduce((s,v,k)=>s+(v-t*ab[k])**2,0)
}
function triangleDistanceSquared(p,a,b,c) {
  const u=sub(b,a),v=sub(c,a),w=sub(p,a)
  const uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),wu=dot(w,u),wv=dot(w,v),det=uu*vv-uv*uv
  if(det>1e-18) {
    const s=(vv*wu-uv*wv)/det,t=(uu*wv-uv*wu)/det
    if(s>=0&&t>=0&&s+t<=1)return w.reduce((sum,x,k)=>sum+(x-s*u[k]-t*v[k])**2,0)
  }
  return Math.min(segmentDistanceSquared(p,a,b),segmentDistanceSquared(p,b,c),segmentDistanceSquared(p,c,a))
}

test('gentle bends leave a 30 cm eye-route margin',()=>{
  for(const xs of [[0,.6,1.2,1.8,2.4],[0,.6,0,-.6,0],[0,-.6,-1.2,-.6,0]]) {
    const input=options(xs),result=gorge(input)
    for(const [j,s] of result.sections.entries()) {
      const {positions:p,indices:i}=s.rock
      const a=input.stations[j].center,b=input.stations[j+1].center
      for(let sample=0;sample<=8;sample++) {
        const t=sample/8,eye=a.map((v,k)=>v+(b[k]-v)*t+(k===1?1.65:0))
        const point=n=>Array.from(p.slice(3*n,3*n+3))
        for(let k=0;k<i.length;k+=3) {
          // A triangle outside the eye's 30 cm box cannot touch the route.
          let outside=false
          for(let axis=0;axis<3;axis++) {
            const u=p[3*i[k]+axis],v=p[3*i[k+1]+axis],w=p[3*i[k+2]+axis]
            if(Math.min(u,v,w)>eye[axis]+.3||Math.max(u,v,w)<eye[axis]-.3) {outside=true;break}
          }
          if(outside)continue
          const d=triangleDistanceSquared(eye,point(i[k]),point(i[k+1]),point(i[k+2]))
          assert.ok(d>=.3**2,`${s.id} obstructs the eye route at ${t}`)
        }
      }
    }
  }
})

test('triangle budgets decrease across tiers',()=>{
  const count=lod=>gorge({...options(),lod}).sections.reduce((n,s)=>n+(s.rock.indices.length+s.bed.indices.length)/3,0)
  const [near,mid,far]=['near','mid','far'].map(count)
  assert.ok(near>mid&&mid>far,`${near} > ${mid} > ${far}`)
})

test('cache reuses unaffected intervals and removes inactive ones',()=>{
  const input=options([0,.6,0,-.6,0,.6,0]),cache=new Map()
  const first=gorge(input,cache),snapshot=structuredClone(first),cached=new Map(cache)
  assert.deepEqual(gorge(input,cache).changed,[])
  for(const [id,value] of cached)assert.equal(cache.get(id),value)
  const edited=structuredClone(input)
  edited.stations[3].center[0]+=.4
  const next=gorge(edited,cache)
  assert.ok(next.changed.length>0&&next.changed.length<next.sections.length)
  for(const [id,value] of cached)if(!next.changed.includes(id))assert.equal(cache.get(id),value)
  assert.deepEqual(next.sections,gorge(edited).sections)
  assert.deepEqual(first,snapshot,'old results remain usable')
  const subset=gorge({...edited,active:['a','e']},cache)
  assert.deepEqual(subset.sections.map(s=>s.id),['a','e'])
  assert.ok(subset.removed.length>0)
  for(const id of subset.removed)assert.ok(!cache.has(id))
})

test('invalid input is rejected without modifying the cache',()=>{
  const input=options(),cache=new Map()
  gorge(input,cache)
  const before=new Map(cache)
  const duplicate=structuredClone(input.stations);duplicate[1].id=duplicate[0].id
  const nonfinite=structuredClone(input.stations);nonfinite[1].center[0]=NaN
  for(const patch of [{stations:[]},{stations:duplicate},{stations:nonfinite},{seed:Infinity},
    {material:'marble'},{lod:'ultra'},{levels:{a:'ultra'}},{active:['missing']}]) {
    assert.throws(()=>gorge({...input,...patch},cache),RangeError)
    assert.deepEqual([...cache.keys()],[...before.keys()])
    for(const [id,value] of before)assert.equal(cache.get(id),value)
  }
  assert.throws(()=>gorge(null),RangeError)
  assert.throws(()=>gorge(input,{}),RangeError)
})

test('morph targets retain the shared station, coarse samples and the loose block',()=>{
  const plan=options()
  plan.stations[0].fall='left'
  plan.stations[1].recess='right'
  const fine=gorge({...plan,lod:'near'}).sections[0],low=gorge(plan).sections[0]
  const before=structuredClone(fine.rock)
  const morph=gorgeMorph(fine,low)
  assert.deepEqual(fine.rock,before)
  assert.equal(morph.indices,fine.rock.indices)
  assert.notDeepEqual(morph.positions,fine.rock.positions)
  const block=morph.ranges.find(r=>r.id==='fall')
  assert.deepEqual(morph.positions.slice(3*block.vertex),fine.rock.positions.slice(3*block.vertex))
  for(const id of ['left','right']){
    const vertices=new Set(rangePoints(morph,id).map(p=>p.join(',')))
    for(const p of rangePoints(low.rock,id))assert.ok(vertices.has(p.join(',')),id+' dropped a retained sample')
    assert.deepEqual(seam(morph,id,0),seam(low.rock,id,0))
  }
  assert.throws(()=>gorgeMorph(low,fine),RangeError)
})

test('shelf anchors keep their positions and avoid the loose panel through all three tiers',()=>{
  const plan=options([.4,-.6,.1])
  plan.stations[0].fall='left'
  plan.stations[0].recess='right'
  for(const material of ['gohrisch','limestone','sandstone']){
    let first
    for(const lod of ['far','mid','near']){
      const section=gorge({...plan,material,lod,active:['a']}).sections[0]
      const sites=gorgeAnchors(section)
      const unique=new Map()
      for(const {key,x,y,z,vertex,side,soil} of sites){
        assert.ok(!unique.has(key))
        assert.ok(['left','right'].includes(side))
        assert.deepEqual([...section.rock.positions.slice(3*vertex,3*vertex+3)],[x,y,z])
        assert.ok(section.rock.exposure[vertex]>0)
        unique.set(key,[x,y,z,soil])
      }
      assert.ok(unique.size>200)
      if(first)assert.deepEqual(unique,first)
      first=unique
    }
  }
})
