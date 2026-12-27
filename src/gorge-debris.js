import {fitAcross,heightAt,settle,fixedSurface} from './contact.js'
import {stream,finish} from './geology.js'
import {piece} from './piece.js'
import {cross,point,clamp} from './gorge-field.js'

// Seat a piece on the same triangles that supply the rendered bed. Retain the
// untransformed coordinates for the exact fit of the scar and for shading.
export function land(slab,cfg,bed){
  const c=cross(cfg.a,cfg.b,.5),p=slab.positions,mean=[0,0,0]
  slab.rockPositions=p.slice()
  for(let i=0;i<p.length;i++)mean[i%3]+=p[i]*3/p.length
  const side=cfg.fall==='left'?-1:1,theta=Math.atan2(c.nz,c.nx)
  const random=stream(cfg.seed,cfg.a.id,'landing')
  const yaw=theta+side*(.075+random()*.185)
  const cos=Math.cos(theta),sin=Math.sin(theta),dx=Math.cos(yaw),dz=Math.sin(yaw)
  const s=Math.sin(yaw-theta),t=Math.cos(yaw-theta)
  const local=new Float64Array(p.length)
  for(let j=0;j<p.length;j+=3){
    const x=p[j]-mean[0],z=p[j+2]-mean[2]
    local[j]=cos*x+sin*z;local[j+1]=p[j+1]-mean[1];local[j+2]=cos*z-sin*x
  }
  // Seek a low centre of mass in two degrees of freedom. Only the winning
  // rigid pose needs the exact edge / edge support query in settle().
  function pose(a,b) {
    const u=Math.cos(a),v=Math.sin(a),l=Math.cos(b),m=Math.sin(b)
    let nearest=Infinity
    for(let j=0;j<p.length;j+=3){
      const x=local[j],y=local[j+1],z=local[j+2],h=x*v+y*u
      p[j]=x*u-y*v;p[j+1]=h*l-z*m;p[j+2]=h*m+z*l
      nearest=Math.min(nearest,side*(p[j]*t-p[j+2]*s))
    }
    const span=Math.max(.57-nearest,c.width*.5-1.12)
    const [x,,z]=point(c,side*span/Math.hypot(c.nx,c.nz),0)
    let cost=-Infinity
    // All rear vertices are in the second half of the source range.
    for(let j=p.length/2;j<p.length;j+=6){
      const y=heightAt(bed,x+dx*p[j]-dz*p[j+2],z+dz*p[j]+dx*p[j+2])
      if(Number.isFinite(y))cost=Math.max(cost,y-p[j+1])
    }
    return {a,b,x,z,span,cost:cost+Math.max(0,span-c.width*.5)*3}
  }
  let best=pose(-side*1.41,0)
  for(let step=.295;step>.012;step*=.51) {
    const {a,b}=best
    for(const [i,j] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]) {
      const probe=pose(a+i*step,b+j*step)
      if(probe.cost<best.cost)best=probe
    }
  }
  const {x,z,span}=pose(best.a,best.b)
  if(span>c.width*.5+.48)throw RangeError('Widen the landing or shorten the rockfall span at '+cfg.a.id)
  return settle(slab,{id:'fall',x,z,yaw,embed:.085,mask:true},bed)
}

export function chockSize(c,material){
  const size=clamp(.53*c.width,1.36,2.38)
  const height=Math.min(c.left,c.right,4.76)-size*.49
  return {size,height,lean:material==='limestone'?-.205:.215}
}

// Fit a lodged boulder by scaling one axis only. Projection onto the plane
// normal to this axis is unchanged, so triangle intersections need one pass.
export function lodge(cfg,walls) {
  const {a,b,seed,material}=cfg,c=cross(a,b,.5)
  const l=Math.hypot(c.nx,c.nz),nx=c.nx/l,nz=c.nz/l
  const {size,height,lean}=chockSize(c,material)
  if(height-size*.55<2.17)throw RangeError('Insufficient headroom for a chock at '+a.id)
  const chunk=piece({id:a.id+'/chock',seed,rock:material,size:[2,2,2],kind:'boulder',weathering:.21,lod:'near'})
  // Truncate several corners against oblique joint planes. The upper half
  // is wider than the toe and the two ends carry the same bed at a tilt.
  const body=chunk.positions
  for(let i=0;i<body.length;i+=3){
    const x=body[i],y=body[i+1],z=body[i+2]
    const radius=Math.hypot(x,y,z),k=1/Math.max(
      (x**6+y**6+z**6)**(1/6),.76*x-.64*y+.38*z,-.47*x+.89*y-.39*z,
      -.55*x-.62*y+.68*z,.56*x+.38*y+.62*z)
    const X=x*k,Y=y*k,Z=z*k
    const chipped=.84+.16*radius
    body[i]=X*(.93+.156*Y)+.063*Z
    body[i+1]=(Y*chipped+.075*Z+.071*Math.sin(5.5*X+Z))*.5*size+lean*X
    body[i+2]=(Z*chipped+.19*X-.093*Y)*size*.54
  }
  const project=(raw,stone=false)=>{
    const p=raw.positions,q=new Float64Array(p.length)
    for(let i=0;i<p.length;i+=3) {
      const x=p[i]-c.x,z=p[i+2]-c.z
      q[i]=-(p[i+1]+(stone?height+c.y:0))
      q[i+1]=stone?p[i]:nx*x+nz*z
      q[i+2]=stone?p[i+2]:nx*z-nz*x
    }
    return {positions:q,indices:stone?raw.indices:raw.indices.subarray(0,raw.front)}
  }
  const stone=project(chunk,true)
  const left=project(walls[0]),right=project(walls[1])
  const fit=fitAcross(left,right,stone)
  const p=chunk.positions,q=stone.positions
  // The solve runs in double precision. Round the two contacts inward by
  // one Float32 unit in the local frame so edge-to-edge contact cannot turn
  // into a pair of crossing facets when the result reaches the GPU.
  const ulp=Math.max(1,Math.abs(c.x)+c.width,Math.abs(c.z)+size,Math.abs(c.y)+height)*2**-23
  const pad=2*ulp/(fit.right.y-fit.left.y)
  const scale=fit.scale-pad,shift=fit.shift+.5*pad*(fit.left.y+fit.right.y)
  for(let i=0;i<p.length;i+=3) {
    const d=q[i+1]*scale+shift
    p[i]=c.x+nx*d-nz*q[i+2];p[i+1]=-q[i];p[i+2]=c.z+nz*d+nx*q[i+2]
  }
  const placement=fixedSurface(chunk,{id:'chock'})
  if(placement.bottom-c.y<2.05)throw RangeError('Chock would obstruct the walk at '+a.id)
  placement.supports=['left','right'].map(base=>{
    const v=fit[base]
    return {base,x:c.x+nx*v.h-nz*v.z,y:-v.x,z:c.z+nz*v.h+nx*v.z}
  })
  // Bake the shadow at each actual bearing into both participants. The
  // roof facing down the channel receives less skylight than the top.
  for(const [side,{x,y,z}] of placement.supports.entries()){
    const {positions:p,visibility,grid}=walls[side]
    const end=grid.rows+1
    const limit=end+(grid.columns.length-2)*grid.levels.length
    for(let i=end;i<limit;i++){
      const dx=p[3*i]-x,dy=p[3*i+1]-y,dz=p[3*i+2]-z
      const d=(dx*dx+dy*dy+dz*dz)/(size*size)
      visibility[i]*=1-.68/(1+16*d)
    }
  }
  const part={...finish(chunk,material),id:'chock'}
  part.visibility=new Float32Array(p.length/3)
  part.masks=new Uint8Array(4*p.length/3)
  for(let i=0;i<p.length;i+=3){
    const j=i/3,y=q[i+1]
    const wall=heightAt(y<0?left:right,q[i],q[i+2])
    const gap=Number.isFinite(wall)?Math.abs(wall-y*fit.scale-fit.shift):1
    const top=part.normals[i+1]
    part.visibility[j]=clamp(.23+1.54*gap,.32,1)*clamp(.73+.34*top,.43,1)
    part.masks[4*j+1]=Math.round(255*clamp(.18-.15*top))
    part.masks[4*j+3]=Math.round(255*clamp(.32+.68*top))
    const band=p[i+1]-.5*y
    const tint=(material==='limestone'?.74:1.04)+.114*Math.sin(.41*p[i]+13*band+1.16*p[i+2])+.139*Math.cos(band*5.7)
    for(let k=0;k<3;k++)part.colors[i+k]*=tint
  }
  return {part,placement}
}

// Keep a loose stone on its own side of each station plane. Reserve the
// space swept by the panel in both states, so restoring the ledge never
// changes the talus. The plan uses no tier-dependent triangles.
function deposit(cfg,preferred,u,reach,placed,random) {
  const {a,b,fall}=cfg
  const side=fall==='left'?-1:1,mid=cross(a,b,.5)
  const span=Math.hypot(a.x-b.x,a.z-b.z)
  const l=Math.hypot(mid.nx,mid.nz)
  const nx=mid.nx/l,nz=mid.nz/l
  function fits(x,z,r){
    if((x-a.x)*a.nz-(z-a.z)*a.nx<r||(b.x-x)*b.nz-(b.z-z)*b.nx<r)return false
    if(fall&&side*((x-mid.x)*nx+(z-mid.z)*nz)+r>.42&&
       Math.abs((x-mid.x)*nz-(z-mid.z)*nx)<span*.27+.39+r)return false
    for(const p of placed)if((x-p.x)**2+(z-p.z)**2<(r+p.r)**2)return false
    return true
  }
  for(let i=0;i<176;i++){
    const scale=.75**Math.floor(i/16),r=reach*scale+.005
    const c=cross(a,b,i?random():u)
    const sign=i<5?preferred:random()<.5?-1:1
    // The strongest protrusion is capped in field.face. Allow a little
    // more room on the inside of a bend for the swept frame's contraction.
    const limit=c.width*.5-.83*Math.min(1,c.width*.31)-r/Math.hypot(c.nx,c.nz)
    if(limit<0)continue
    const offset=limit*(1-(i<18?.53:1)*random()**1.41)
    const [x,,z]=point(c,sign*offset,0)
    if(!fits(x,z,r))continue
    placed.push({x,z,r})
    return {x,z,scale}
  }
  throw RangeError('Make more space for scree at '+a.id)
}

export function debris(cfg,bed,index,placed) {
  const {a,b,seed,material,fall}=cfg
  const id='scree/'+index,random=stream(seed,a.id+'/'+id,'scatter')
  const side=fall&&index%3!==2?(fall==='left'?-1:1):(random()<.5?-1:1)
  const u=index===0?.21:index===1?.81:.076+.848*random()
  const radius=Math.min(.29*cross(a,b,u).width,.26+random()**2*.65)*(index<2?1.12:.81)
  const flat=fall&&index%3===0
  const height=radius*(flat?.221+.124*random():.37+.37*random())
  const raw=piece({seed,id:a.id+'/'+id,rock:material,kind:index%3===2?'boulder':'talus',
    size:[radius,height,(.72+.41*random())*radius],weathering:flat?.073:.22,lod:index===0?'mid':'far'})
  const yaw=6.28*random(),tilt=(random()-.5)*(flat?.248:.5)
  const p=raw.positions,cos=Math.cos(tilt),sin=Math.sin(tilt)
  let reach=0
  for(let j=0;j<p.length;j+=3)reach=Math.max(reach,Math.hypot(p[j]*cos-p[j+1]*sin,p[j+2]))
  const {x,z,scale}=deposit(cfg,side,u,reach,placed,stream(seed,a.id+'/'+id,'packing'))
  if(scale<1)for(let k=0;k<p.length;k++)p[k]*=scale
  const placement=settle(raw,{id,x,z,yaw,tilt,embed:scale*Math.min(radius*.129,height*.27),mask:true},bed)
  return {part:{...finish(raw,material,.61+random()*.36),id},placement}
}
