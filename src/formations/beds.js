import {limestoneBeds} from '../rock-space.js'
import {mesh,vertex,strip,detach} from '../gorge-wall.js'
import {arch} from './arch.js'
import {remnant} from './landforms.js'
import {stream} from '../geology.js'
import {createVolumeNoise} from '../landscaping-field.js'
import {Shell,clamp,ramp} from './shell.js'

const ridge=(x,w)=>1-ramp(0,w,Math.abs(x))

// A wall is sampled in sediment coordinates. Both faces use the same
// hinges, beds and joints. Bending comes AFTER weathering, so the colour
// and the exposed shelves turn around the hinge together.
export function beds({seed,id,level,form,size:[width,height,depth],root,erosion}) {
  const mesh=new Shell(),fold=form==='fold'
  const profile=stream(seed,id,'beds/profile'),split=stream(seed,id,'beds/joints')
  const pits=stream(seed,id,'beds/cavities')
  const {fbm2,fbm3}=createVolumeNoise(profile()*4294967296)
  const hinge=-.31+.32*profile(),swing=.153+profile()*.047
  const incline=profile()*.09-.05,phase=profile()*6.28,offset=profile()*.04
  const joints=Array.from({length:6},(_,k)=>[(k+.15+.71*split())/3-1,(split()-.5)*.52,.022+.052*split(),.06+.21*split(),split()])
  // Small satellite cells share the roof of a deeper cavity. Radii are
  // chosen in the master plan and never depend on the tessellation.
  const cells=[]
  if(!fold)for(const [row,y] of [.19,.33,.495,.624,.804].entries()){
    const n=[5,9,6,12,8][row]
    for(let i=0;i<n;i++){
      if(pits()<.16)continue
      const x=-.91+1.82*(i+.22+.55*pits())/n
      const a=.91/n*(.61+.56*pits()),b=(.035+.062*pits())*(n===12?.64:1)
      const cy=y+(pits()-.5)*.055
      cells.push([x,cy,a,b,.26+.46*pits()])
      if(pits()>.28)cells.push([x+a*(pits()>.5?.79:-.78),cy+.37*b,a*.51,b*.6,.22+.21*pits()])
    }
  }

  const nx=[112,84,56][level],ny=[64,40,24][level],nz=[8,6,4][level]
  const at=(i,j,k)=>{
    const u=i*2/nx-1,t=j/ny,v=k*2/nz-1
    const base=j===0,edge=Math.abs(u),side=v<0?-1:1
    const s=t+.019*Math.sin(5.5*u+phase)+.009*Math.sin(10*u+5*t)+.014*fbm2(4*u+phase,3*t,3)
    const weather=fbm2(3.1*u+side,5.6*t+phase,3)
    const chip=fbm3(15*u,17*t,2*side,2)
    const lip=ramp(.69,1,edge),top=ramp(.84,1,t)
    let cut=0
    for(const [x,a,w,d,h] of joints){
      const crack=u-x+a*(t-.53)+.025*weather+.008*chip
      cut=Math.max(cut,d*ridge(crack,w)*ramp(h*.69-.18,h*.69+.17,t))
    }
    const bed=s+offset+.004*weather
    const lines=.85*ridge(bed-.24,.034)+ridge(bed-.54,.035)+.74*ridge(bed-.74,.043)
    const fine=Math.sin(81*bed+1.5*Math.sin(19*bed))*.031+.017*Math.cos(bed*148+phase)
    const hard=.54+.29*Math.sin(34*bed)+.16*Math.sin(53*bed+phase)
    let pocket=0,rim=0
    for(const [x,y,a,b,d] of cells){
      if(Math.abs(s-y)>.18||Math.abs(u-x)>.31)continue
      const dx=(u-x+.016*chip+.014*weather)/a,dy=(s-y+.009*chip)/b
      const r=dx*dx+dy*dy*(1+clamp(dy,-.5,.5)*.32)
      const growth=.42+erosion*.87
      pocket=Math.max(pocket,d*(1-ramp(.07,1,r/growth)))
      rim=Math.max(rim,ridge(r/growth-1,.52))
    }
    const wear=.32+.68*erosion
    const hollow=pocket*wear*(1-.46*lip)
    // Keep an intact core even if two opposing hollows line up.
    const strata=(.14*(hard-.47)+wear*(fine-.145*lines))*(1-.61*lip)
    const end=1-ramp(.63,1,edge)*(.28+.09*weather)
    const wall=clamp((.9+.20*weather+.059*chip+strata-.21*top-
      wear*1.32*cut+.034*rim-hollow)*end,.255,1.12)
    const waist=1-.12*t-.186*top-.017*lines*wear+.037*Math.sin(11*t+phase)
    const X=u*waist+.064*Math.sin(4.5*t+phase)+.088*t+.026*v
    const x=X*width*.5,z=depth*.5*v*wall
    // The fold's wavelength and dip vary along strike. The vertical map
    // stays monotone at either extreme of the erosion slider.
    const bend=fold?swing*Math.tanh(1.37*Math.cos((X-hinge)*5.35+.15*t))+.09*X:
      .043*X+.024*Math.sin(4.2*X+phase)
    const summit=.944-.131*ramp(.42,.98,Math.abs(X))+.079*fbm2(4*X,phase,3)
    const y=base?-root:height*(t*summit+(bend+incline*X)*t*(2.44-1.75*t))
    const shade=clamp(1+.15*weather+.12*chip-.31*wear*lines-.76*cut-1.03*hollow+.09*rim,.4,1.24)
    const cream=clamp(.67*ridge(bed-.369,.078)+.91*ridge(bed-.707,.041)+.62*ridge(bed-.86,.081)+.32*hard)
    const tint=fold?[1.08+cream*.256,.841+.61*cream,.93+.69*cream]:[1.28+.17*cream,1.01+.41*cream,.79+.48*cream]
    return mesh.vertex([x,y,z],tint.map(c=>c*shade),[x,base?-root:height*s+.085*x-.04*z,z])
  }

  mesh.body(()=>{
    const rings=[],caps=[]
    for(let j=0;j<=ny;j++){
      // Both caps reuse the perimeter vertices, including all four corners.
      const grid=j===0||j===ny?Array.from({length:nz+1},(_,k)=>
        Array.from({length:nx+1},(_,i)=>at(i,j,k))):null
      const add=(i,k)=>grid?grid[k][i]:at(i,j,k)
      const ring=[]
      for(let i=0;i<nx;i++)ring.push(add(i,0))
      for(let k=0;k<nz;k++)ring.push(add(nx,k))
      for(let i=nx;i>0;i--)ring.push(add(i,nz))
      for(let k=nz;k>0;k--)ring.push(add(0,k))
      rings.push(ring)
      if(grid)caps.push(grid)
    }
    // Only the 29 shared columns can own the summit. Intermediate
    // columns follow the same beds but cannot displace this landmark.
    let summit=-Infinity
    for(let i=0;i<=nx;i+=nx/28){
      const k=caps[1][nz/2][i]
      summit=Math.max(summit,mesh.positions[3*k+1])
    }
    for(let k=0;k<=nz;k++)for(let i=0;i<=nx;i++)if(k!==nz/2||i%(nx/28)){
      const p=3*caps[1][k][i]+1
      mesh.positions[p]=Math.min(mesh.positions[p],summit-.002*height)
    }
    mesh.loft(rings)
    for(const [up,grid] of caps.entries())for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
      const a=grid[k][i],b=grid[k][i+1],c=grid[k+1][i+1],d=grid[k+1][i]
      if(up){mesh.face(a,d,c);mesh.face(a,c,b)}
      else {mesh.face(a,b,c);mesh.face(a,c,d)}
    }
  })
  return mesh
}

// Elevations above a common dipping datum, in metres. Thin recessive
// siltstone partings persist even where a joint terminates at the next bed.
export const dip=(x,z)=>.054*x-.013*z

// Sample a single rock face in arc length and stratigraphic elevation.
// The two banks turn into the headwall along a semicircle. The local
// radius always exceeds the maximum projection of the cap.
export function escarpment({seed,level,coast}){
  const shell=new Shell(),falls=[],m=mesh()
  const plan=stream(seed,'mass','fractures')
  const noise=createVolumeNoise(plan()*4294967296),{fbm2}=noise
  const radius=6.4,turn=radius*Math.PI/2
  const limit=coast?92:128,stations=[]
  for(let s=0;s<limit-.02;){
    stations.push(s)
    s+=Math.abs(s)<26?[.16,.25,.4][level]:[.63,.88,1.35][level]
  }
  stations.push(limit)
  const axis=stations.slice(1).reverse().map(v=>-v).concat(stations)
  const joints=[]
  for(let u=-limit;u<limit;u+=1.3+4.4*plan()){
    joints.push({u,lean:(plan()-.5)*.51,centre:1+18*plan(),span:2+6*plan(),
      width:.19+.57*plan(),loss:.47+1.48*plan()})
  }
  const ceiling=coast?17.32:23.1
  const layers=[]
  for(let h=-2;h<ceiling;h+=.69+plan()*2.38)
    layers.push({h,width:.2+.66*plan(),strength:.18+.54*plan(),phase:plan()*6.28})
  // Beds change thickness and pinch out. Their phase is shared by the
  // wall, the arch and the stack in the same dipping reference frame.
  function relief(x,z,h){
    const u=.61*x+.36*z
    let loss=0
    for(const bed of layers){
      const offset=h-bed.h
      if(Math.abs(offset)>1.65)continue
      const lens=.5+.5*Math.sin(.53*u+bed.phase+.47*Math.sin(.81*z))
      const t=offset+.28*Math.sin(.79*u+bed.phase)+.19*Math.sin(.82*z+bed.phase)
      loss+=bed.strength*ridge(t,bed.width*(.5+lens)) * ramp(.12,.76,lens)
    }
    return loss
  }
  const heights=[-2.7,4.54,4.855,5.17,8.35,8.65,9.37,10.36,ceiling]
  // Retain both shoulders of hard ledges even at the coarsest tier.
  function bench(s,h){
    let out=0
    for(const [i,y] of limestoneBeds.entries()){
      const t=h-y
      if(t<-.72||t>1.3)continue
      const strength=.48+.22*Math.sin(.31*s+i*7)+.13*Math.sin(.84*s-i)
      out+=strength*(ramp(-.1,.04,t)*ramp(1.3,.4,t)-.52*ridge(t+.15,.52))
    }
    return out
  }
  if(coast)for(const y of limestoneBeds)heights.push(y-.1,y+.04,y+.28)
  for(let h=-1;h<ceiling-.12;h+=(coast?[.255,.42,.89]:[.205,.29,.45])[level])
    if(heights.every(y=>Math.abs(h-y)>.095)&&!(h>4.54&&h<5.17))heights.push(h)
  heights.sort((a,b)=>a-b)
  const cols=axis.map(s=>{
    const a=clamp(s/radius,-Math.PI/2,Math.PI/2)
    const nx=coast?0:-Math.sin(a),nz=coast?1:Math.cos(a)
    const x=coast?s:-radius*nx,z=coast?-9:radius*(1-nz)+Math.max(0,Math.abs(s)-turn)
    const near=joints.filter(j=>Math.abs(j.u-s)<8)
    const crest=2.7*fbm2(.13*s,36,3)+.8*fbm2(.6*s,9,2)-1.12
    const cap=coast?0:1-ramp(3.2,9,Math.abs(s))
    const face=heights.map(base=>{
      const upper=coast?ceiling:ceiling-cap*(12.74+.61*ridge(s,1.7)+.21*Math.sin(s*1.41))
      const end=clamp((Math.abs(Math.abs(s)-turn-1.1)-.69)/.58)
      const chip=!coast&&base>=4.54&&base<=5.17?
        (4.855-base)*(.49*end+.12*Math.abs(Math.sin(5*s+base))):0
      const h=base+chip+(upper-ceiling+crest*(1-cap))*(coast?ramp(12,ceiling,base):clamp((base-8.7)/(ceiling-8.7)))
      const plane=h+.23*fbm2(s*.49,h*.51,2)
      const grain=fbm2(s*1.8,h*2.15,3)
      const swell=fbm2(s*.196,plane*.26,3)
      const bed=relief(x,z,plane)
      let fracture=0
      for(const j of near){
        const dt=h-j.centre
        if(coast){
          const width=Math.abs(s-j.u+.32*j.lean*dt+.045*grain)
          const aperture=clamp(1.7-Math.abs(dt)/(j.span+2))
          fracture=Math.max(fracture,j.loss*aperture*clamp(1.36-width/(.26+.5*j.width)))
          continue
        }
        if(Math.abs(dt)>=j.span)continue
        const gap=s-j.u+j.lean*dt+.15*swell+.08*grain
        const open=ramp(j.span,.38*j.span,Math.abs(dt))
        fracture=Math.max(fracture,j.loss*open*ridge(gap,j.width*(.48+open)))
      }
      const notch=coast?ridge(h+dip(x,z)-.55-.23*swell,1.18):0
      const lip=cap*(1.9*ramp(8.35,8.9,h)-1.4*ridge(plane-7.83,1.41))
      // A plucked corner retreats abruptly at one short cross joint.
      const spall=ramp(.22,.38,swell-.32*grain)*ramp(.06,.18,bed)*.41
      const scar=clamp(2.4-2*Math.abs((s+.17*h+63)%6.3-3)-.64*Math.abs(h-7-4*Math.sin(s*.46)))
      const reliefDepth=coast?bench(s,h)+.49*swell+.11*grain-.23*bed-fracture-.89*notch-.82*scar:1.36*swell+.27*grain-bed-fracture-.78*notch-spall
      const d=(1-cap)*(.87*Math.sin(s*.37)+.81*fbm2(s*.081,h*.094,3))
        +reliefDepth*(1-.65*cap)+lip
      const X=x+d*nx,Z=z+d*nz
      const p=[X,h+dip(X,Z),Z]
      const shade=clamp(.99+(coast?.28*scar+.38*bench(s,h):0)+.12*swell-.32*bed-.31*fracture+.11*grain,.39,1.2)
      const rgb=[shade,shade,shade],mask=[0,0,0,0]
      const index=vertex(m,p,rgb,mask,1)
      return {p,index,skin:index,d:-d,h,c:{x,y:0,z,nx,nz},rgb,mask,ao:1}
    })
    return {face,x,z,nx,nz}
  })
  const holes=[]
  if(!coast)for(const side of [-1,1]){
    const center=axis.findIndex(v=>v>=side*(turn+1.1))
    const half=Math.round(1.24/(axis[center+1]-axis[center]))
    const cut={i0:center-half,i1:center+half,j0:heights.indexOf(4.54),j1:heights.indexOf(5.17)}
    holes.push(cut)
    const {slab}=detach({...cut,seed,field:{noise},a:{id:'bank/'+side},dip},'left',cols,m)
    const positions=Float32Array.from(slab.p)
    falls.push({side,z:cols[center].z,raw:{positions,rockPositions:positions.slice(),
      indices:Uint16Array.from(slab.tri),pigment:Float32Array.from(slab.rgb)}})
  }
  const quad=(a,b,c,d)=>m.tri.push(a,b,c,a,c,d)
  const back=cols.map(({x,z,nx,nz,face})=>[face[0],face.at(-1)].map(v=>
    vertex(m,[x-6*nx,v.p[1],z-6*nz],v.rgb,v.mask,1)))
  for(let i=0;i<cols.length-1;i++){
    const a=cols[i].face,b=cols[i+1].face
    const hole=holes.find(q=>i>=q.i0&&i<q.i1)
    const join=(lo,hi)=>strip(a.slice(lo,hi).map(v=>v.skin),b.slice(lo,hi).map(v=>v.skin),
      (u,v,w)=>m.tri.push(u,v,w),null,null,m.p)
    if(hole){join(0,hole.j0+1);join(hole.j1)}else join(0)
    const [l,h]=back[i],[r,t]=back[i+1]
    quad(l,h,t,r)
    quad(l,r,b[0].skin,a[0].skin)
    quad(h,a.at(-1).skin,b.at(-1).skin,t)
  }
  for(const k of [0,cols.length-1])
    strip(back[k],cols[k].face.map(v=>v.skin),(a,b,c)=>k?m.tri.push(a,c,b):m.tri.push(a,b,c))
  shell.body(()=>{
    for(let i=0;i<m.p.length;i+=3)shell.vertex(m.p.slice(i,i+3),m.rgb.slice(i,i+3))
    for(const k of m.tri)shell.indices.push(k)
  })
  if(coast){
    const gate=arch({seed,id:'reef',level,form:'seaArch',reef:true,size:[12,9,6.6],root:1.55,erosion:.79})
    const fin=remnant({seed,id:'fin',level,form:'seaStack',size:[12,12,7],root:1.4,erosion:.73})
    for(const body of [gate,fin]){
      const offset=shell.positions.length/3,west=body===gate
      for(let j=0;j<body.positions.length;j+=3){
        const [u,h,v]=body.positions.slice(j,j+3)
        const foot=west?1:1+.18*ramp(4,.3,h)
        const ledge=bench((west?-7.85:9.55)+u,h)
        const x=(west?-7.85:9.55)+u*(foot+.044*ledge)+(west?.025:.23)*h
        const z=(west?4.7:3.3)+v*(foot+.24*ledge-.19*ridge(h+dip(x,west?4.7:3.3)-.55,.74))+(west?.12:-.38)*u
        const lee=ramp(0,1.9,v)*ramp(1,3,h)
        const bite=west?0:ramp(6.6,9.5,h)*(.33+.37*Math.sin(u*2.7)+.28*Math.sin(v*2.3))
        const y=h+dip(x,z)-bite-(west?0:lee)*(.56*ramp(3,3.8,h)+.62*ramp(5.4,6,h))
        const shade=1+.68*ledge-.14*relief(x,z,h)
        shell.vertex([x,y,z],body.pigment.slice(j,j+3).map(c=>c*shade))
      }
      for(const k of body.indices)shell.indices.push(offset+k)
      for(const part of body.parts)shell.parts.push({...part,vertex:part.vertex+offset,
        start:part.start+shell.indices.length-body.indices.length})
    }
  }
  return {mass:shell.build(),falls}
}
