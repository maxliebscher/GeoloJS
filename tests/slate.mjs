import assert from 'node:assert/strict'
import {test} from 'node:test'
import {slateFace} from '../src/index.js'
import {geometry} from '../src/three.js'

const path=[[0,0],[4,0],[6.5,1.6]],make=o=>slateFace({path,top:3,out:.9,...o})

test('every tier is finite, bounded and lighter at distance',()=>{
  let last=Infinity
  for(const lod of ['near','mid','far']) {
    const face=make({lod})
    assert.ok(face.triangles<last&&face.triangles>50,lod+' '+face.triangles)
    last=face.triangles
    assert.equal(face.positions.length,9*face.triangles)
    for(const k of ['positions','normals','colors'])assert.ok(face[k].every(Number.isFinite),k)
    assert.ok(face.colors.every(v=>v>0&&v<1))
    const {min,max}=face.bounds
    assert.ok(min[1]>-.5&&max[1]>2&&max[1]<4,lod+' '+min+' '+max)
    assert.ok(min[0]>-1&&max[0]<8)
  }
})

test('the open side lies to the right of the path and faces outward',()=>{
  const {normals,positions,triangles,bounds}=slateFace({path:[[0,0],[6,0]],top:3,out:1})
  assert.ok(bounds.max[2]>.8)
  let front=0,all=0
  for(let i=0;i<triangles;i++) {
    const j=9*i,p=positions.subarray(j,j+9)
    const area=Math.hypot((p[4]-p[1])*(p[8]-p[2])-(p[5]-p[2])*(p[7]-p[1]),(p[5]-p[2])*(p[6]-p[0])-(p[3]-p[0])*(p[8]-p[2]),(p[3]-p[0])*(p[7]-p[1])-(p[4]-p[1])*(p[6]-p[0]))
    all+=area*normals[j+2];front+=area*Math.max(0,normals[j+2])
  }
  assert.ok(all>0&&front/all<1.35,'front '+front/all)
})

test('foot and top may follow the ground',()=>{
  const face=make({foot:s=>.2*s,top:(s,x)=>2.5+.2*x})
  for(let i=0;i<face.positions.length;i+=3)assert.ok(face.positions[i+1]>-.5)
  assert.ok(face.bounds.max[1]>2.6)
  assert.ok(face.ledges.length>20&&face.cracks.length>20)
  for(const {position,normal} of [...face.ledges,...face.cracks]) {
    assert.ok(position.every(Number.isFinite))
    assert.ok(Math.abs(Math.hypot(...normal)-1)<1e-6)
  }
})

test('seeds repeat and differ',()=>{
  assert.deepEqual(make().positions,make().positions)
  assert.notDeepEqual(make().positions,make({seed:7}).positions)
})

test('the top shelf joins the face, so the open edges lie at the back, the foot and the ends',()=>{
  const {positions:p}=make(),key=i=>[p[i],p[i+1],p[i+2]].map(v=>v.toFixed(4)).join(),id=new Map(),w=[]
  for(let i=0;i<p.length;i+=3){const k=key(i);if(!id.has(k))id.set(k,id.size);w.push(id.get(k))}
  const links=new Map(),seen=new Set([0]),stack=[0]
  for(let t=0;t<p.length/3;t+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const u=w[t+a],v=w[t+b];if(!links.has(u))links.set(u,new Set());if(!links.has(v))links.set(v,new Set());links.get(u).add(v);links.get(v).add(u)
  }
  while(stack.length)for(const v of links.get(stack.pop()))if(!seen.has(v)){seen.add(v);stack.push(v)}
  assert.equal(seen.size,links.size,'the shelf is attached to the face')
})

test('wider joints give longer slabs',()=>{
  // Neighbouring columns stand out alike more often.
  const steps=joint=>{
    const {positions:p}=make({joint,rough:.5,seed:5});let sum=0
    for(let i=0;i<p.length;i+=18)sum+=Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])
    return sum
  }
  assert.ok(steps(4)<steps(1))
})

test('level beds keep a strike, so their joints still vary along the face',()=>{
  const a=make({dip:[0,1,0],joint:1}),b=make({dip:[0,1,0],joint:4})
  assert.notDeepEqual(a.positions,b.positions)
  assert.ok(a.positions.every(Number.isFinite)&&a.triangles>50)
})

test('a closed ring of points and many seeds stay finite',()=>{
  for(let seed=0;seed<60;seed++)assert.ok(slateFace({path:[[0,0],[2,0],[2,2],[0,2]],top:.4+seed%5,out:.1+seed%3,seed,lod:'far',sheer:seed%2===0}).triangles>0)
})

test('invalid input is refused',()=>{
  for(const o of [{path:[[0,0]]},{path:[[0,0],[0,0]]},{path:[[0,0],[1e100,0]]},{path:null},{lod:'huge'},{dip:[1,0,0]},{rough:2},{plate:0},{joint:0},{step:-1},{step:Infinity},{plate:Infinity},{joint:Infinity},{seed:NaN},{top:'high'},{top:()=>NaN},{top:1e100},{out:1e100}])
    assert.throws(()=>make(o),RangeError,JSON.stringify(o))
})

test('the face goes straight into a Three.js geometry',()=>{
  const face=make({lod:'mid'}),g=geometry(face)
  assert.equal(g.attributes.position.count,3*face.triangles)
  assert.ok(g.attributes.color&&g.attributes.normal)
})
test('a cliff of 60 by 30 metres stays within the limits',()=>{
  assert.ok(slateFace({path:[[0,0],[60,0]],foot:0,top:30,grid:.3}).triangles>0)
})
