import * as T from 'three/webgpu'
import {heightAt,stream} from '../src/index.js'

const V=T.Vector3
export const duration=1740
const hit=.715,loose=.095
const saturate=t=>Math.max(0,Math.min(1,t))
export function contactWeight(t){
  const u=saturate((t-hit+.106)/.104)
  return u*u*(3-2*u)
}
function basis(p,first,last){
  const origin=new V().fromArray(p,first)
  const x=new V().fromArray(p,first+3).sub(origin).normalize()
  const z=x.clone().cross(new V().fromArray(p,last).sub(origin)).normalize()
  return new T.Matrix4().makeBasis(x,z.clone().cross(x),z)
}

// The source and landing pose are already in the worker result. Interpolate
// a single rotation, never the individual surface vertices. This is a visual
// replay with a fixed duration. No dynamics engine runs in the viewer.
export function release(model,source,grade,proxy) {
  const block=source.rock.ranges.find(r=>r.id==='fall')
  const start=3*block.vertex,end=start+3*block.vertices
  const {positions:p,rockPositions:q,normals:n}=source.rock
  const destination=new V(),origin=new V(),v=new V()
  for(let i=start;i<end;i+=3){
    destination.add(v.fromArray(p,i))
    origin.add(v.fromArray(q,i))
  }
  origin.divideScalar(block.vertices)
  destination.divideScalar(block.vertices)
  const corner=start+3*(block.vertices/2-1)
  const basisChange=basis(q,start,corner).multiply(basis(p,start,corner).transpose())
  const rotation=new T.Quaternion().setFromRotationMatrix(basisChange).normalize()
  const rest=new T.Quaternion(),turn=new T.Quaternion(),center=new V()
  const stable=model.geometry,draw=stable.clone()
  model.userData.stable=stable
  model.geometry=draw
  draw.boundingSphere.radius+=origin.distanceTo(destination)
  const position=draw.getAttribute('position'),normal=draw.getAttribute('normal'),water=draw.getAttribute('waterDistance')
  function reflect(points){
    if(!proxy)return
    const {attribute,start:first,vertices}=proxy
    for(let i=0;i<vertices.length;i++){
      const index=start+3*vertices[i]
      attribute.setXYZ(first+i,points[index],points[index+1],points[index+2])
    }
    attribute.addUpdateRange(3*first,3*vertices.length)
    attribute.needsUpdate=true
  }
  return t=>{
    if(t>=1){
      reflect(p)
      model.geometry=stable
      delete model.userData.stable
      draw.dispose()
      return
    }
    const fall=saturate((t-loose)/(hit-loose)),bounce=saturate((t-hit)/.102)
    const flight=fall+.246*Math.sin(Math.PI*fall)
    center.lerpVectors(origin,destination,flight)
    center.y=origin.y+(destination.y-origin.y)*fall*fall+.037*Math.sin(Math.PI*bounce)
    const spin=Math.min(1,Math.max(0,(fall-.116)/.884))
    turn.slerpQuaternions(rotation,rest,spin*spin*(3-2*spin))
    for(let i=start;i<end;i+=3){
      v.fromArray(p,i).sub(destination).applyQuaternion(turn).add(center).toArray(position.array,i)
      water.array[i/3]=v.y-grade*(v.z-2)
      v.fromArray(n,i).applyQuaternion(turn).toArray(normal.array,i)
    }
    reflect(position.array)
    for(const attr of [position,normal,water]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(block.vertex*attr.itemSize,block.vertices*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}

// Short-lived flecks leave the actual tear and the edge of the footprint.
// Both falls share one fixed buffer, submitted only while something is moving.
export function fragments(sections,{seed,material},grade){
  const pool=[],dry=material==='sandstone'
  const chips=dry?[.41,.2,.11]:material==='gohrisch'?[.22,.17,.12]:[.22,.246,.25]
  const drop=[.53,.68,.71],seconds=duration/1000
  for(const {id,rock,bed,fracture,placements} of sections){
    if(!fracture)continue
    const random=stream(seed,id,'fracture flecks')
    const {footprint}=placements.find(p=>p.id==='fall')
    const block=rock.ranges.find(r=>r.id==='fall')
    const cx=footprint.reduce((s,p)=>s+p[0],0)/footprint.length
    const cz=footprint.reduce((s,p)=>s+p[1],0)/footprint.length
    const rim=[]
    for(let i=1;i<fracture.pairs.length;i+=2){
      const k=fracture.pairs[i]
      if(k<block.vertex+block.vertices/2)rim.push(3*k)
    }
    for(let i=0;i<42;i++){
      const k=rim[Math.floor(random()*rim.length)],q=rock.rockPositions
      const x=q[k],y=q[k+1],z=q[k+2],angle=Math.atan2(cz-z,cx-x)+random()-.5
      const speed=.36+random()*1.28
      pool.push({x,y,z,dx:speed*Math.cos(angle),dz:speed*Math.sin(angle),dy:random()*.56,
        start:loose+random()*.231,lifetime:Math.min(.88,.52+random()*.44),
        r:.008+.038*random()**3,spin:13+29*random(),color:chips})
    }
    for(let i=0;i<144;i++){
      const j=Math.floor(random()*footprint.length)
      const [ax,az]=footprint[j],[bx,bz]=footprint[(j+1)%footprint.length],u=random()
      const x=ax+(bx-ax)*u,z=az+(bz-az)*u
      const level=grade*(z-2),floor=heightAt(bed,x,z)
      if(!Number.isFinite(floor))continue
      const wet=!dry&&level>=floor
      if(!wet&&i%4)continue
      const speed=.42+random()*(wet?2.45:1.75)
      const angle=Math.atan2(z-cz,x-cx)+.53*(random()-.5)
      const time=.164+random()**1.3*(wet?.292:.219)
      pool.push({x,y:wet?level:floor,z,dx:speed*Math.cos(angle),dy:4.905*time,dz:speed*Math.sin(angle),
        start:hit+(wet?-.034:0)+random()*.041,lifetime:time,
        r:wet?.005+.017*random()**2:.009+.027*random()**3,spin:9+22*random(),color:wet?drop:chips})
    }
  }
  if(!pool.length)return null
  const geo=new T.BufferGeometry(),indices=[]
  const xyz=new T.BufferAttribute(new Float32Array(12*pool.length),3).setUsage(T.DynamicDrawUsage)
  const rgb=new T.BufferAttribute(new Float32Array(12*pool.length),3).setUsage(T.DynamicDrawUsage)
  for(let i=0;i<4*pool.length;i+=4)indices.push(i,i+1,i+2,i,i+2,i+3,i,i+3,i+1,i+3,i+2,i+1)
  geo.setAttribute('position',xyz);geo.setAttribute('color',rgb);geo.setIndex(indices)
  const effect=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  effect.name='Rockfall spray'
  effect.frustumCulled=false;effect.visible=false;effect.layers.set(1)
  effect.userData.pose=t=>{
    let n=0
    if(t>loose&&t<1)for(const v of pool){
      const age=(t-v.start)*seconds
      if(age<=0||age>=v.lifetime)continue
      const x=v.x+age*v.dx,y=v.y+age*(v.dy-4.905*age),z=v.z+age*v.dz
      const r=v.r*saturate((1-age/v.lifetime)*3)
      const a=Math.sin(age*v.spin)*r,b=Math.cos(age*v.spin)*r
      const h=v.color===drop?1.52:1
      xyz.setXYZ(n,x+a,y+h*r,z+b)
      xyz.setXYZ(n+1,x-a,y-.47*r,z-b)
      xyz.setXYZ(n+2,x+b,y-r,z-a)
      xyz.setXYZ(n+3,x-b,y-.73*r,z+a)
      for(let j=0;j<4;j++){
        const light=1.09-.246*j
        rgb.setXYZ(n+j,v.color[0]*light,v.color[1]*light,v.color[2]*light)
      }
      n+=4
    }
    effect.visible=!!n
    geo.setDrawRange(0,3*n)
    if(n){xyz.needsUpdate=true;rgb.needsUpdate=true}
  }
  return effect
}
