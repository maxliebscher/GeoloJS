import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Box3,Ray,Vector3} from 'three'
import {formation,formations,processOf,compile,auditMesh,columnWidth,piece} from '../src/index.js'
import {geometry} from '../src/three.js'
import {basins} from '../demo/basins.js'

const tiers=['near','mid','far']
const forms=Object.entries(formations).flatMap(([kind,t])=>Object.keys(t.forms).map(form=>[kind,form]))
const closed=a=>a.boundaryEdges+a.windingConflicts+a.degenerateTriangles===0&&a.signedVolume>0

test('every form is closed, bounded and lighter at distance',()=>{
  assert.equal(forms.length,28)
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

// AABB overlap alone misses short upper shafts ending just clear of
// the cliff. Check real edge/triangle contacts, including through the
// interior of the lava, all the way down to the ground.
function attachedParts({positions,indices,parts}) {
  const vertices=Array.from({length:positions.length/3},(_,i)=>new Vector3().fromArray(positions,i*3))
  const bodies=parts.map(({vertex,vertices:n,start,count})=>{
    const box=new Box3().setFromPoints(vertices.slice(vertex,vertex+n)),faces=[]
    for(let i=start;i<start+count;i+=3)faces.push([0,1,2].map(j=>vertices[indices[i+j]]))
    return {box,faces}
  })
  const hit=new Vector3(),ray=new Ray()
  function enters(a,b){
    for(const t of a.faces)for(let k=0;k<3;k++){
      ray.origin.copy(t[k])
      ray.direction.subVectors(t[(k+1)%3],t[k])
      const length=ray.direction.length()
      ray.direction.normalize()
      if(!ray.intersectsBox(b.box))continue
      for(const f of b.faces)if(ray.intersectTriangle(...f,false,hit)&&ray.origin.distanceTo(hit)<=length+1e-7)return true
    }
    // A small body can also be fully contained in a larger one.
    ray.origin.copy(a.faces[0][0])
    if(!b.box.containsPoint(ray.origin))return false
    ray.direction.set(1,.421,.1225).normalize()
    return b.faces.filter(f=>ray.intersectTriangle(...f,false,hit)).length%2===1
  }
  const attached=new Set(bodies.filter(p=>p.box.min.y<=0))
  for(const a of attached)for(const b of bodies){
    if(!attached.has(b)&&a.box.intersectsBox(b.box)&&(enters(a,b)||enters(b,a)))attached.add(b)
  }
  return attached.size
}

test('the basalt core carries the short hanging drums at both cooling extremes',()=>{
  for(const lod of tiers)for(const plan of [
    {seed:5249,cooling:0,size:[5,3,2]},
    {seed:42,cooling:1,id:'organ'}
  ]){
    const rock=formation({kind:'basalt',form:'organ',...plan,lod})
    assert.equal(attachedParts(rock),rock.parts.length,`Disconnected basalt at ${plan.seed} ${lod}`)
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
    assert.ok(rock.contactFootprints.length>1)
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
  assert.ok(organ.contactFootprints.length>4&&organ.contactFootprints.length<organ.colliders.length,
    'only columns intersecting the ground leave an imprint')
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

test('a dry limestone blade still gets cheaper at distance',()=>{
  const cost=lod=>formation({kind:'tsingy',form:'blade',rain:0,lod}).triangles
  assert.ok(cost('far')<cost('mid'))
})

test('a limestone ridge retains its summit and has no vertical spikes across its crown',()=>{
  for(const form of ['corridor','maze','blade'])for(const seed of [1,42,81]){
    let peak
    for(const lod of tiers){
      const shape=formation({kind:'tsingy',form,seed,lod})
      peak??=shape.peak
      assert.deepEqual(shape.peak,peak)
      const {positions:p,indices:i}=shape
      for(const {start,count} of shape.parts){
        const top=i[start+count-3]*3
        for(let j=start+count-3;i[j]===top/3&&j>=start;j-=3){
          const rim=3*i[j+1]
          assert.ok(Math.abs(p[top+1]-p[rim+1])<.04+2.55*Math.hypot(p[top]-p[rim],p[top+2]-p[rim+2]))
        }
      }
    }
  }
})

test('ice-carved benches preserve the exposed surface and slope across detail levels',()=>{
  for(const [form,width,depth] of [['rocheMoutonnee',24,16],['potholes',28,20]]){
    const terrain={origin:[-8,-8],step:[16,16],rows:[[.21,.34],[.11,.3]]}
    const {cells,objects}=compile({formations:[{kind:'landform',id:form,form,yaw:.18}],terrain,lod:'mid'})
    assert.equal(cells.length,1)
    assert.equal(objects[0].material,form==='potholes'?'basalt':'granite')
    assert.ok(objects[0].supports.length>2)
    for(const [seed,erosion]of [[42,.64],[18,1],[403669,1],[212,0]]){
      const samples=[]
      for(const [level,lod] of tiers.entries()){
        const {positions:p,indices:i}=formation({kind:'landform',id:form,form,lod,seed,erosion})
        const stride=4>>level,nx=width*stride,nz=depth*stride
        for(let l=0;l<6*nx*nz;l+=3){
          const a=i[l]*3,b=i[l+1]*3,c=i[l+2]*3
          assert.ok((p[b+2]-p[a+2])*(p[c]-p[a])>(p[b]-p[a])*(p[c+2]-p[a+2]),form+' folded top')
        }
        const coarse=[]
        for(let row=0;row<=nz;row+=stride)for(let k=0;k<=nx;k+=stride){
          const at=3*(row*(nx+1)+k)
          coarse.push(...p.subarray(at,at+3))
        }
        if(samples.length)assert.deepEqual(coarse,samples)
        else samples.push(...coarse)
        if(form==='rocheMoutonnee'){
          const row=3*(nz/2)*(nx+1)
          assert.ok(p[row+3*nx/2+1]>p[row+3*nx/4+1],'the lee descends beyond the summit')
        }
      }
    }
  }
})

test('meltwater only fills enclosed pockets in the selected bench',()=>{
  const level=1.27
  for(const lod of tiers){
    const plan={kind:'landform',id:'potholes',form:'potholes'}
    const make=erosion=>compile({lod,formations:[{...plan,erosion}],pieces:[{id:'separate',rock:'basalt',x:7}]}).cells[0]
    const dry=make(0),wet=make(.64)
    assert.equal(basins(dry,dry.ranges[0],level).count,0)
    const raw=wet.positions.slice(),pool=basins(wet,wet.ranges[0],level)
    assert.deepEqual(wet.positions,raw)
    assert.ok(pool.count>=2&&pool.count<=7)
    assert.ok(pool.indices.length>0&&pool.indices.every(i=>i>=0&&i<pool.positions.length/3))
    assert.ok(pool.distances.slice(wet.ranges[1].vertex).every(v=>v===1))
    for(let i=0;i<pool.positions.length;i+=3){
      assert.equal(pool.positions[i+1],level)
      assert.ok(pool.flow[i/3*2+1]>=0)
    }
  }
})

test('grain volume preserves both tangent lengths and area from level to vertical',async()=>{
  const {grainAxes}=await import('../src/rock-space.js')
  const project=v=>new Vector3(...grainAxes.map(axis=>v.dot(new Vector3(...axis))))
  for(let slope=0;slope<=90;slope++)for(let strike=0;strike<360;strike+=15){
    const a=slope*Math.PI/180,b=strike*Math.PI/180
    const u=project(new Vector3(Math.cos(b),0,Math.sin(b)))
    const v=project(new Vector3(-Math.sin(b)*Math.cos(a),Math.sin(a),Math.cos(b)*Math.cos(a)))
    assert.ok(Math.abs(u.length()-80)<1e-10&&Math.abs(v.length()-80)<1e-10)
    assert.ok(Math.abs(u.cross(v).length()-6400)<1e-9)
  }
})

// Inspect the rendered triangles independently of the placement metadata.
function checkLoose(cell,range,bed,heightAt,supports){
  const {vertex,vertices,start,count,id}=range
  const p=cell.positions.slice(vertex*3,(vertex+vertices)*3)
  const indices=cell.indices.slice(start,start+count).map(j=>j-vertex)
  const bounds=new Box3().setFromArray(p)
  const span=bounds.getSize(new Vector3()).length()
  let gap=Infinity
  for(let j=0;j<p.length;j+=3){
    const y=heightAt(bed,p[j],p[j+2])
    if(Number.isFinite(y))gap=Math.min(gap,p[j+1]-y)
  }
  // An edge may rest on a ridge with both endpoints clear of it.
  if(gap>.002)for(const {x,z} of supports){
    const floor=heightAt(bed,x,z)
    if(!Number.isFinite(floor))continue
    for(let k=0;k<indices.length;k+=3){
      const a=3*indices[k],b=3*indices[k+1],c=3*indices[k+2]
      const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2]
      const det=dx*ez-dz*ex
      if(!det)continue
      const u=((x-p[a])*ez-(z-p[a+2])*ex)/det
      const v=((z-p[a+2])*dx-(x-p[a])*dz)/det
      if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)
        gap=Math.min(gap,p[a+1]*(1-u-v)+u*p[b+1]+v*p[c+1]-floor)
    }
  }
  const audit=auditMesh(p,indices)
  assert.ok(!audit.boundaryEdges&&audit.signedVolume>.004*span**3,'thin '+id)
  assert.ok(gap<=.002,'unsupported '+id+' '+gap)
}

test('loose-piece checks reject a lifted stone and a flattened shell',async()=>{
  const {heightAt}=await import('../src/contact.js')
  const cell=piece({kind:'chip',seed:42,lod:'far'})
  const range={vertex:0,vertices:cell.positions.length/3,start:0,count:cell.indices.length,id:'control'}
  const check=()=>checkLoose(cell,range,null,heightAt,[])
  check()
  for(let i=1;i<cell.positions.length;i+=3)cell.positions[i]+=2
  assert.throws(check,/unsupported/)
  for(let i=1;i<cell.positions.length;i+=3)cell.positions[i]*=.0001
  assert.throws(check,/thin/)
})

test('rock studies keep their scale, material, contacts and budgets across tiers',async()=>{
  const {waterRocks}=await import('../src/index.js')
  for(const [place,material] of [['gorge','sandstone'],['coast','limestone'],['basalt','basalt']]){
    let last=Infinity,ids
    for(const lod of tiers){
      const {site,sample,tide}=waterRocks({place,lod})
      assert.equal(site.cells.length,1)
      const [cell]=site.cells,{positions:p,indices:i}=cell
      assert.equal(cell.material,material)
      assert.ok(site.metrics.triangles<last)
      assert.ok(site.metrics.triangles<={near:360000,mid:190000,far:110000}[lod])
      last=site.metrics.triangles
      ids??=site.objects.map(o=>o.id)
      assert.deepEqual(site.objects.map(o=>o.id),ids)
      assert.ok(ids.length>=40)
      const face=cell.ranges[1]
      let top=-Infinity
      for(let j=face.vertex;j<face.vertex+face.vertices;j++)
        if(Math.abs(p[3*j])<12&&p[3*j+2]<10)top=Math.max(top,p[3*j+1])
      assert.ok(top>=(place==='gorge'?15:12)&&top<=(place==='gorge'?25:20))
      const {heightAt}=await import('../src/contact.js')
      const bed={positions:p,indices:i.subarray(0,cell.ranges[0].count)}
      for(const [j,range] of cell.ranges.slice(2).entries())
        checkLoose(cell,range,bed,heightAt,site.objects[j].supports)
      for(const o of site.objects){
        assert.ok(o.supports.length)
        for(const c of o.supports)assert.ok(Number.isFinite(c.y))
      }
      assert.equal(sample(200,2),null)
      const hit=sample(0,14)
      assert.equal(hit.tideDistance,place==='coast'?hit.height-tide:null)
      assert.ok(Math.abs(Math.hypot(...hit.normal)-1)<1e-6&&hit.normal[1]>0)
      assert.ok(Math.abs(hit.flow.reduce((a,v,j)=>a+v*hit.normal[j],0))<1e-6)
      for(const v of [hit.cavity,hit.wear])assert.ok(v>=0&&v<=1)
      const ray=new Ray(new Vector3(0,100,14),new Vector3(0,-1,0))
      const a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Vector3()
      let height=-Infinity
      for(let k=0;k<i.length;k+=3)
        if(ray.intersectTriangle(a.fromArray(p,3*i[k]),b.fromArray(p,3*i[k+1]),c.fromArray(p,3*i[k+2]),false,q))
          height=Math.max(height,q.y)
      assert.ok(Math.abs(height-hit.height)<1e-5)
    }
  }
})

test('the gorge preserves the removed shell, cap, scour and dip',async()=>{
  const {escarpment,dip}=await import('../src/formations/beds.js')
  const {waterRocks}=await import('../src/index.js')
  const {mass,falls}=escarpment({seed:42,level:2,coast:false})
  assert.ok(closed(auditMesh(mass.positions,mass.indices)))
  assert.equal(falls.length,2)
  const {site,sample}=waterRocks({lod:'far'})
  const [cell]=site.cells
  for(const [j,{raw}] of falls.entries()){
    const range=cell.ranges[j+2]
    assert.deepEqual(cell.rockPositions.slice(3*range.vertex,3*(range.vertex+range.vertices)),raw.positions)
    for(let i=0;i<raw.positions.length;i+=3){
      const p=raw.positions,h=p[i+1]-dip(p[i],p[i+2])
      assert.ok(h>=4.53999&&h<=5.17001)
    }
  }
  assert.ok(sample(0,1).height>9)
  assert.ok(sample(0,1,7).height<0)
  assert.ok(sample(0,3).height< -1.5)
})

test('basalt columns retain shared polygon edges across tiers',async()=>{
  const {basaltFace}=await import('../src/formations/basalt.js')
  const far=basaltFace(42,2),near=basaltFace(42,0)
  const sides=new Set(),edges=new Map()
  assert.equal(near.parts.length,far.parts.length)
  for(const [j,{vertex,vertices}] of far.parts.entries()){
    const n=(vertices-2)/2
    sides.add(n)
    function corner(k){
      const offset=3*(vertex+k)
      const point=far.positions.slice(offset,offset+3)
      const start=3*(near.parts[j].vertex+k)
      assert.deepEqual(near.positions.slice(start,start+3),point)
      return point.join(',')
    }
    for(let k=0;k<n;k++){
      const key=[corner(k),corner((k+1)%n)].sort().join('/')
      edges.set(key,(edges.get(key)??0)+1)
    }
  }
  assert.deepEqual([...sides].sort(),[5,6,7])
  assert.ok([...edges.values()].filter(n=>n===2).length>edges.size*.7)
})

test('the wave platform has no collapsed or reversed steps',async()=>{
  const {rockBed}=await import('../src/gorge-bed.js')
  const {dip}=await import('../src/formations/beds.js')
  for(const level of [0,1,2]){
    const {positions:p,indices:i}=rockBed('coast',level,dip)
    for(let j=0;j<i.length;j+=3){
      const a=3*i[j],b=3*i[j+1],c=3*i[j+2]
      assert.ok((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])>0)
    }
  }
})

test('both banks and the lip form one shell with matching slab sockets',async()=>{
  const {escarpment}=await import('../src/formations/beds.js')
  for(const seed of [42,43]){
    const {mass,falls}=escarpment({seed,level:2,coast:false})
    assert.equal(mass.parts.length,1)
    assert.ok(closed(auditMesh(mass.positions,mass.indices)))
    const key=(p,j)=>p[j]+','+p[j+1]+','+p[j+2]
    const wall=new Set()
    for(let i=0;i<mass.positions.length;i+=3)wall.add(key(mass.positions,i))
    for(const {raw} of falls){
      const p=raw.positions
      assert.ok(closed(auditMesh(p,raw.indices)))
      // The second half of each detached shell is the torn surface.
      for(let j=p.length/2;j<p.length;j+=3)assert.ok(wall.has(key(p,j)))
    }
  }
})

test('coastal relief is repeatable and has a closed arch and remnant',async()=>{
  const {escarpment}=await import('../src/formations/beds.js')
  const make=seed=>escarpment({seed,level:2,coast:true}).mass
  const a=make(42),b=make(43)
  assert.deepEqual(a.positions,make(42).positions)
  assert.notDeepEqual(a.positions,b.positions)
  for(const mass of [a,b]){
    assert.ok(mass.parts.length>=3)
    assert.ok(closed(auditMesh(mass.positions,mass.indices)))
  }
})
