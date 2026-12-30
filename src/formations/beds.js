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
const bedsY=[-3,1.14,1.32,2.4,4.36,4.54,5.17,6.83,7.21,8.52,10.36,10.63,12.76,13.43,13.6,15.88,17.1,17.32,19.65,21.5,23.1]

export function escarpment({seed,level,coast}){
  const shell=new Shell(),falls=[]
  // A joint-bounded block with a spalled front arris. Tight bevels keep
  // broad faces planar even with the shared normals of a closed shell.
  function block(body,a,b,lo,hi,front,back,map,r,tone,channel,stack=false){
    const chip=Math.min((b-a)*.16,.06+.38*r()**3)
    const bevel=Math.min(.14*(hi-lo),.025+.075*r())
    const slope=(r()-.5)*Math.min(.43,1.35/(b-a)),lean=(r()-.5)*.32
    const points=[[a,back],[b,back],[b,front-chip],[b-chip,front],[a+chip*.6,front],[a,front-chip*.6]]

    if(stack){
      const w=b-a,d=front-back
      points.splice(0,points.length,[a+.19*w,back],[b-.29*w,back],[b,back+.4*d],
        [b-.06*w,front-.24*d],[b-.39*w,front],[a+.14*w,front-.12*d],[a,front-.38*d])
    }
    if(channel){
      // The crest follows the chute on both sides of the bed.
      points.splice(0,points.length,...Array.from({length:39},(_,i)=>[a+(b-a)*i/38,back]),
        ...Array.from({length:39},(_,i)=>[b-(b-a)*i/38,front]))
    }
    const mid=(a+b)/2
    body.body(()=>{
      const ring=(h,inset,shade)=>points.map(([u,v],k)=>{
        const edge=v>back+.01
        const s=u+(mid-u)*inset/Math.max(.5,b-a)
        const along=channel?Math.exp(-((s/1.82)**2)):0
        // Localized chips knock a wedge from just one end of the joint.
        const bite=!channel&&!stack&&(k===3||k===4)?chip*ramp(hi-.35*(hi-lo),hi,h):0
        const depth=v+(edge?slope*(u-mid)+lean*(h-lo)/(hi-lo)-inset-bite:0)
        // One steep fracture set crosses several beds. The dip is
        // evaluated after shear so a joint cannot shift a bed vertically.
        const shear=channel||stack?0:.086*h*Math.sin(s*.14)
        const [x,z]=map(s+shear,depth)
        const y=h+dip(x,z)-along*.58
        const c=tone*shade*(edge?1:.55)
        return body.vertex([x,y,z],[c,c,c])
      })
      const rings=[ring(lo,bevel,.61),ring(lo+bevel,0,.91)]
      if(level===0&&hi-lo>1&&tone>.72)rings.push(ring(lo+.39*(hi-lo),.017,1))
      rings.push(ring(hi-bevel,0,1),ring(hi,bevel,1.03))
      if(level===2&&tone<.76&&!channel)rings.splice(1,2)
      body.loft(rings)
      // Use strips across the chute to carry the worn hollow through
      // the cap rather than spreading its profile over a triangle fan.
      for(const [row,up] of [[rings[0],false],[rings.at(-1),true]]){
        const face=(a,b,c)=>up?body.face(a,c,b):body.face(a,b,c)
        if(channel){
          for(let k=0;k<38;k++){
            face(row[k],row[k+1],row[77-k])
            face(row[k+1],row[76-k],row[77-k])
          }
        }else for(let i=1;i<row.length-1;i++)face(row[0],row[i],row[i+1])
      }
    })
  }
  function wall(id,start,end,map,reach,top,lip=false,stack=false){
    const joints=stream(seed,id,'joint planes')
    const cuts=[start]
    while(cuts.at(-1)<end-2.6){
      const x=cuts.at(-1)+1.55+3.8*joints()
      if(x>end-1.1)break
      cuts.push(x)
    }
    cuts.push(end)
    for(let i=0;i<top;i++){
      const lo=bedsY[i],hi=bedsY[i+1],weak=hi-lo<.4
      const r=stream(seed,id,'course/'+i)
      const foot=lip&&i===9?1.35:lip&&i===8?-1.35:0
      const setback=foot+(weak?-.46:0)+.48*(r()-.5)
      const tone=(weak?.52:.87)+.19*stream(seed,'mass','bed/'+i)()
      // Major joints continue, shorter cross joints terminate at a
      // parting or skip a competent bed.
      const breaks=cuts.filter((x,k)=>!k||k===cuts.length-1||k%3||Math.sin(x+lo*.74)>.18)
      const split=lip?[-8,-3.3,3.3,8]:stack?[start,end]:breaks
      for(let k=1;k<split.length;k++){
        const a=split[k-1],b=split[k],u=(a+b)/2
        if(!lip&&!stack&&i>=top-3&&Math.sin(.36*u)>.95-.45*(i-top+3))continue
        const retreat=stack?Math.max(0,hi-2)*.13:0
        const depth=Math.max(stack?.54:-Infinity,reach(u)+setback+(r()-.5)*.84-retreat)
        const back=stack?-depth:depth-1.6
        const loose=!coast&&!lip&&i===5&&a<=7&&b>7
        if(!stack){
          // A continuous inner face closes the sockets left behind when
          // an outer joint block is lost. No light through deep joints.
          const inner=Math.min(back-1,lip?-4:coast?-15:-10)
          block(shell,a-.045,b+.045,lo-.018,hi+.018,back+.12,inner,map,r,tone*.72,false)
        }
        const body=loose?new Shell():shell
        const margin=stack?Math.min(retreat,(b-a)*.31):0
        const outline=stack?(u,v)=>map(u+.115*hi+.21*v,v-.09*hi+.12*u):map
        block(body,a+.014+margin,b-.014-margin,lo,hi,depth,back,outline,r,tone,lip&&k===2&&i===9,stack)
        if(loose)falls.push({raw:body.build(),side:id==='left'?-1:1,z:u})
      }
    }
  }
  if(coast){
    wall('cliff',-95,95,(x,z)=>[x,z],x=>-9+1.6*Math.sin(x*.31)+.8*Math.sin(x*.8),17)
    for(const [x,z,w,h] of [[-6,5,3.25,12],[-8,4,1.9,7],[7,5,2.8,9],[9.3,4,2,6]]){
      wall('stack'+x,-w,w,(u,v)=>[x+u+.19*v,z+v-.14*u],()=>w,h,false,true)
    }
  }else{
    wall('drop',-8,8,(x,z)=>[x,z],()=>0,10,true)
    for(const side of [-1,1]){
      wall(side<0?'left':'right',-6,124,(u,v)=>[-side*v,u],
        z=>-6.1-.92*Math.sin(z*.29+side)-.49*Math.cos(z*.57),20)
    }
  }
  return {mass:shell.build(),falls}
}
