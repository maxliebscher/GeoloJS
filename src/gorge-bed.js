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
      const h=(dry?.024:alpine?-.48:-.184)+bank*(dry?.028:.32)+.41*apron+.14*bars+.066*grain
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
