import {clamp,cross,point,rise} from './gorge-field.js'
import {mesh,vertex,strip} from './gorge-wall.js'

// The centre is the water datum. Maintain the same low-cost collision bed
// across wall LODs so that a resting block never lifts when the camera moves.
export function channel({a,b,field}) {
  const {dry,alpine,noise}=field
  const m=mesh(),n=24,rows=20
  const front=(i,j,k)=>m.tri.push(i,k,j)
  const line=[]
  let previous
  for(let i=0;i<=n;i++){
    const c=cross(a,b,i/n),col=[]
    const sway=noise.fbm2(c.x*.39,c.z*.39,2)
    const center=.18*c.width*sway
    const radius=(alpine?.52:.238)*c.width*(1+.29*noise.fbm2(c.x*.51+32,c.z*.51,2))
    line.push(...point(c,center,0),radius)
    for(let j=-rows/2;j<=rows/2;j++){
      const r=j*2/rows
      const d=c.width*.5*r+1.86*r**3
      const [x,,z]=point(c,d,0)
      const grain=noise.fbm2(3.2*x,3.2*z,2),bars=noise.fbm2(.76*x,.76*z,3)
      const dist=Math.abs(d-center)/radius
      const bank=rise(.56,1.39,dist+.33*bars)
      const apron=rise(.57,1.25,Math.abs(d)/(c.width*.5))
      // Exposed alluvium tapers towards the centre of a dry wash. On
      // the wet sites let broad shelves interrupt the V-shaped banks.
      const shelf=rise(.41,1.08,dist+.62*sway+.12*grain)*(1-apron)
      const bar=rise(.21,.76,noise.value3(x*.23+3,17,z*.39+4))
      const h=(dry?.017:alpine?-.47:-.178)+bank*(dry?.018:.29)+apron*(dry?.264:.384)
        +(dry?.078:.13)*bars+.051*grain+shelf*bar*(dry?.053:alpine?.35:.138)
      const wet=dry?0:rise(.178,-.053,h)
      const rgb=dry?[.43,.235,.133]:alpine?[.136,.16,.149]:[.186,.133,.085]
      const stain=(1-.48*wet)*(.88+.47*bars+.22*grain)
      const v=vertex(m,[x,c.y+h,z],rgb.map(v=>v*stain),[bank,wet,0,clamp(.84*apron+.34*bars)],1)
      if(!i||i===n)m.overrides.push(v,0,1,0)
      col.push(v)
    }
    if(i)strip(previous,col,front)
    previous=col
  }
  return {m,line:Float32Array.from(line)}
}

// An exposed continuation of the rock face. Sample both shoulders of
// each structural break explicitly, even at the coarsest resolution.
export function rockBed(place,level,dip){
  const coast=place==='coast',gorge=place==='gorge'
  const m=mesh(),step=[.155,.29,.55][level]
  const axis=(low,high,span)=>{
    const a=[]
    for(let x=low;x<high;x+=Math.abs(x)<span?step:Math.abs(x)<32?1:4)a.push(x)
    return a
  }
  const xs=axis(gorge?-14:-130,gorge?14:130,16),zs=axis(-15,135,20)
  const cracks=[-13,-5.7,1.8,6.6,15]
  const ledges=[-4,-1.3,1.6,5.2,6.8,10.4,15,19]
  if(coast){
    for(const x of cracks)xs.push(x-.66,x-.39,x+.39,x+.66)
    for(const z of ledges)zs.push(z,z+.032)
  }
  // Reject coincident regular and structural lines before conversion
  // to Float32. Keep the two shoulders of each 32 mm riser distinct.
  const order=a=>a.sort((a,b)=>a-b).filter((x,i)=>!i||x-a[i-1]>.0001)
  let prev
  const across=order(xs)
  for(const v of order(zs)){
    const row=[]
    for(const u of across){
      const offset=.31*Math.sin(v*.68)+.44*rise(2.7,3,v)-.7*rise(7,7.3,v)
      const x=coast?u+.12*v+offset:u,z=coast?v-.075*u+.23*Math.sin(.85*u):v
      let y=gorge||coast?dip(x,z):.032*Math.sin(x*1.6)+.012*Math.cos(z*1.3),shade=1
      if(coast){
        y+=1.02
        for(const [i,l] of ledges.entries())y-=[.19,.32,.11,.39,.07,.28,.21,.15][i]*rise(l,l+.032,v)
        for(const j of cracks){
          const hollow=(1-rise(.39,.66,Math.abs(u-j)))*(1-rise(12+j*.41,22+j*.41,v))
          y-=hollow*(.21+.26*rise(-3,6,v))
          shade-=.24*hollow
        }
      }else if(gorge){
        const lane=x-.65*Math.sin(z*.62)
        const pool=Math.hypot(x/3.6,(z-3)/3.3)
        y-=1.85*(1-rise(.38,1.14,pool))+.28*Math.exp(-lane*lane)
        for(const [a,b,r] of [[-1.6,7,.73],[.55,8,.95],[.94,10,.48],[-.4,12,.64]]){
          const rim=Math.hypot(x-a,z-b)/r
          y-=r*(1-rise(.57,1.06,rim))
        }
        shade-=.29*(1-rise(1,2.4,Math.abs(lane)))
        y+=.18*rise(2.1,2.26,Math.abs(lane))+.26*rise(3.2,3.37,Math.abs(lane))
      }
      y+=.024*Math.sin(2*u+.36*v)+.014*Math.cos(3*v-u)
      row.push(vertex(m,[x,y,z],[shade,shade,shade],[0,0,0,0],1))
    }
    if(prev)strip(prev,row,(a,b,c)=>m.tri.push(a,b,c))
    prev=row
  }
  return {positions:Float32Array.from(m.p),pigment:Float32Array.from(m.rgb),
    indices:m.p.length>196605?Uint32Array.from(m.tri):Uint16Array.from(m.tri)}
}
