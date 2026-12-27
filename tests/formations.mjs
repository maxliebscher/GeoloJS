import assert from 'node:assert/strict'
import {test} from 'node:test'
import {formation,formations,processOf,compile,auditMesh,columnWidth,piece} from '../src/index.js'
import {geometry} from '../src/three.js'

const tiers=['near','mid','far']
const forms=Object.entries(formations).flatMap(([kind,t])=>Object.keys(t.forms).map(form=>[kind,form]))
const closed=a=>a.boundaryEdges+a.windingConflicts+a.degenerateTriangles===0&&a.signedVolume>0

test('every form is closed, bounded and lighter at distance',()=>{
  assert.equal(forms.length,26)
  for(const [kind,form] of forms) {
    let last=Infinity,box
    for(const lod of tiers) {
      const shape=formation({kind,form,lod,seed:42})
      assert.ok(closed(shape.audit),kind+' '+form+' '+lod)
      assert.ok(shape.triangles<last&&shape.triangles<=[38000,18000,7600][tiers.indexOf(lod)],form+' '+lod+' '+shape.triangles)
      last=shape.triangles
      assert.equal(shape.pigment.length,shape.positions.length)
      assert.ok(shape.pigment.every(v=>v>=0&&v<3.2))
      // The silhouette stays put when a game swaps tiers.
      box??=shape.bounds
      for(let k=0;k<3;k++)for(const side of ['min','max'])
        assert.ok(Math.abs(shape.bounds[side][k]-box[side][k])<.09*shape.size[k]+.05,form+' '+lod+' moves its outline')
      // Each part is its own closed body, so hosts can split or collide it.
      for(const p of shape.parts)assert.ok(closed(auditMesh(shape.positions,shape.indices.slice(p.start,p.start+p.count))))
    }
  }
})

test('seed, id and process change the shape. Equal input does not',()=>{
  for(const [kind,form] of forms) {
    const key=processOf(kind,form),make=o=>formation({kind,form,lod:'far',seed:7,id:'a',...o}).positions
    const a=make()
    assert.deepEqual(a,make())
    assert.notDeepEqual(a,make({seed:8}))
    assert.notDeepEqual(a,make({id:'b'}))
    for(const value of [0,1]) {
      const shape=formation({kind,form,lod:'mid',seed:73,[key]:value})
      assert.ok(closed(shape.audit))
      assert.equal(shape[key],value)
    }
    assert.throws(()=>make({[key]:1.1}),RangeError)
    assert.throws(()=>make({[key]:NaN}),RangeError)
  }
  assert.throws(()=>formation({kind:'geyser'}),RangeError)
  assert.throws(()=>formation({kind:'basalt',form:'spires'}),RangeError)
  assert.throws(()=>formation({size:[1,0,1]}),RangeError)
  assert.throws(()=>formation({size:[1e12,1,1]}),/32 metres/)
  assert.throws(()=>formation({seed:NaN}),/seed/)
  assert.throws(()=>formation({root:1e100}),/root/)
  assert.throws(()=>formation({kind:'hoodoo',count:0}),RangeError)
})

test('landform summits stay fixed and the exposed limestone bed faces up',()=>{
  for(const form of Object.keys(formations.landform.forms)){
    for(const [seed,erosion] of [[42,.64],[937,1],[73,0]]){
      let peak
      for(const [k,lod] of tiers.entries()){
        const rock=formation({kind:'landform',form,lod,seed,erosion})
        assert.ok(closed(rock.audit),form+' '+seed+' '+lod)
        peak??=rock.peak
        assert.deepEqual(rock.peak,peak,form+' summit '+seed+' '+lod)
        if(form!=='pavement')continue
        const {positions:p,indices:i}=rock
        // Every top face must have positive area in the XZ projection,
        // even at the concave margins between two limestone blocks.
        const triangles=2*44*32*(3-k)**2
        for(let l=0;l<3*triangles;l+=3){
          const a=i[l]*3,b=i[l+1]*3,c=i[l+2]*3
          const up=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])
          assert.ok(up>0)
        }
      }
    }
  }
})

test('sea stack contacts respect the water gaps between its separate roots',()=>{
  const {objects:[stack],cells}=compile({formations:[{kind:'landform',form:'seaStack',id:'coast',yaw:.58,mask:true}]})
  assert.equal(stack.material,'basalt')
  assert.equal(stack.contactFootprints.length,8)
  assert.deepEqual(stack.mask.contactFootprints,stack.contactFootprints)
  assert.equal(cells.length,1)
  assert.ok(stack.supports.length>8)
})

test('basalt keeps every column and break plane when switching detail',()=>{
  for(const form of ['rosette','organ','causeway']) {
    const plan=lod=>{
      const {parts,rockPositions:p}=formation({kind:'basalt',form,lod,seed:73})
      // Column cap centres are written last, in unbent rock coordinates.
      return parts.map(({vertex,vertices})=>Array.from(p.subarray(3*(vertex+vertices-2),3*(vertex+vertices))))
    }
    const near=plan('near')
    for(const lod of ['mid','far'])assert.deepEqual(plan(lod),near)
  }
})

test('fast cooling makes slimmer and more columns',()=>{
  assert.ok(columnWidth(0)>columnWidth(.5)&&columnWidth(.5)>columnWidth(1))
  const count=cooling=>formation({form:'causeway',lod:'far',cooling}).parts.length
  assert.ok(count(1)>1.8*count(0))
})

test('the corridor keeps a passage through its colliders',()=>{
  for(const seed of [42,73,937]) {
    const {objects:[rock]}=compile({seed,formations:[{kind:'tsingy',form:'corridor',id:'gorge',rain:.6}]})
    assert.equal(rock.colliders.length,formation({kind:'tsingy',form:'corridor',id:'gorge',seed,rain:.6}).parts.length)
    const inside=(poly,x,z)=>{
      let sign=0
      for(let k=0;k<poly.length;k++) {
        const [a,b]=poly[k],[c,d]=poly[(k+1)%poly.length],s=Math.sign((c-a)*(z-b)-(d-b)*(x-a))
        if(s&&sign&&s!==sign)return false
        sign||=s
      }
      return true
    }
    // Flood fill for a body of 0.3 m radius from one end to the other.
    const [w,,d]=[8.6,4.8,6.4],step=.1,R=.3,free=(x,z)=>!rock.colliders.some(c=>c.top>0&&
      Array.from({length:12},(_,k)=>[x+R*Math.cos(k*Math.PI/6),z+R*Math.sin(k*Math.PI/6)]).concat([[x,z]]).some(p=>inside(c.footprint,...p)))
    const cross=along=>{
      const L=along?w:d,W=along?d:w,nx=Math.ceil(L/step),nz=Math.ceil(W/step),seen=new Set(),stack=[]
      const at=(i,j)=>{const a=i*step-L/2,b=j*step-W/2;return along?free(a,b):free(b,a)}
      for(let j=8;j<nz-8;j++)if(at(0,j)){stack.push([0,j]);seen.add(j)}
      while(stack.length) {
        const [i,j]=stack.pop()
        if(i===nx-1)return true
        for(const [u,v] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]) {
          const id=u*1000+v
          if(u<0||v<8||v>=nz-8||seen.has(id)||!at(u,v))continue
          seen.add(id);stack.push([u,v])
        }
      }
      return false
    }
    assert.ok(cross(true)||cross(false),'walkable passage for seed '+seed)
  }
})

test('formations compile with colliders, contacts and one draw per rock',()=>{
  const rows=Array.from({length:25},(_,j)=>Array.from({length:25},(_,i)=>.04*i))
  const terrain={origin:[-6,-6],step:[.5,.5],rows}
  const result=compile({lod:'mid',terrain,occlusion:{directions:4},formations:[
    {kind:'basalt',form:'organ',id:'organ',yaw:.4,size:[5,3,2]},
    {kind:'concretion',form:'whole',id:'ball',x:3.6,z:3}
  ],pieces:[{id:'drum',kind:'drum',rock:'basalt',x:-2,z:4,size:[.9,.4,.4]}]})
  assert.equal(result.metrics.drawCalls,2)
  const [organ,ball,drum]=result.objects
  assert.ok(organ.colliders.length>20&&ball.colliders.length===1)
  assert.ok(ball.supports.length&&drum.supports.length&&organ.supports.length)
  for(const c of organ.colliders) {
    assert.ok(c.top>c.bottom&&c.footprint.length>2)
    for(const [x,z] of c.footprint)assert.ok(x>=organ.collision.min[0]-1e-6&&x<=organ.collision.max[0]+1e-6&&z>=organ.collision.min[2]-1e-6&&z<=organ.collision.max[2]+1e-6)
  }
  for(const cell of result.cells) {
    assert.ok([...cell.positions,...cell.colors,...cell.normals].every(Number.isFinite))
    const g=geometry(cell)
    assert.equal(g.attributes.position.count,cell.positions.length/3)
    g.dispose()
  }
  assert.throws(()=>compile({formations:[{id:'x'},{id:'x'}]}),/duplicate/)
  assert.throws(()=>compile({formations:[{}]}),/Missing/)
})

test('tufa opens with its porosity, keeps its size and lies loose',()=>{
  for(const form of ['lump','pillar','ledge'])for(const seed of [1,42,73]) {
    const make=porosity=>formation({kind:'tufa',form,seed,porosity,lod:'mid'}),dense=make(0),porous=make(1)
    for(let k=0;k<3;k++)for(const s of [dense,porous])assert.ok(Math.abs(s.bounds.max[k]-s.bounds.min[k]-s.size[k])<1e-5)
    // Pores darken the stone and roughen its skin.
    const dark=s=>s.pigment.filter(v=>v<.6).length
    assert.ok(dark(porous)>dark(dense)*2+20,form+' '+seed)
  }
  const {objects:[stone]}=compile({formations:[{kind:'tufa',form:'lump',id:'a'}]})
  assert.ok(stone.collision.min[1]<.02&&stone.collision.min[1]>-.4,'rests on the ground')
})

test('drums are closed and centred',()=>{
  for(const lod of tiers)for(const seed of [1,2,3]) {
    const raw=piece({id:'d',kind:'drum',rock:'basalt',seed,lod,size:[1.1,.5,.45]})
    assert.ok(closed(auditMesh(raw.positions,raw.indices)))
    let min=Infinity,max=-Infinity
    for(let k=0;k<raw.positions.length;k+=3){min=Math.min(min,raw.positions[k]);max=Math.max(max,raw.positions[k])}
    assert.ok(Math.abs(min+max)<1e-5)
  }
})
