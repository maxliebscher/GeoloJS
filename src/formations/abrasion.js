import {stream} from '../geology.js'
import {bench} from './bench.js'
import {ramp} from './shell.js'

// Two intersecting joint sets. Retreat is strongest at the seaward
// openings. In the gorge abrasion instead follows the chute down dip.
export function abrasion(options) {
  const {size:[W,H,D],seed,id,form,erosion:e}=options
  const coast=form==='wavePlatform',random=stream(seed,id,'strike')
  const phase=random()*6.28,dip=.12+random()*.16
  const joints=[]
  for(let x=-1;x<1;x+=.21+.29*random())
    joints.push([x,.038+.034*random(),random()-.6])
  return bench(options,34,26,(u,v)=>{
    const strike=u+dip*v,bed=v-.19*u
    let crack=0
    for(const [x,width,start] of joints){
      const mouth=ramp(start-.5,start+.6,v)
      const dist=Math.abs(strike-x)
      crack=Math.max(crack,(.18+.82*mouth)*ramp(width*(.65+mouth),0,dist))
    }
    const split=Math.pow(.5+.5*Math.cos(19*bed+phase),22)
    const chute=Math.exp(-((u*4+.34*Math.sin(3*v+phase))**2))
    const wear=coast?ramp(-1,.85,v):chute
    const cut=e*(crack*(coast?.46:.14)+.058*split)*(coast?1:1-.92*wear)
    const y=1-.09*bed-cut-(coast?.12:.29)*wear*e
      +(.028*Math.sin(23*bed+phase)+.014*Math.cos(45*strike))*(1-.95*wear)
    const shade=1-.68*cut-.13*split+.08*Math.sin(24*bed+phase)
    const edge=.05*Math.sin(9*u+phase)+.032*Math.sin(17*u-phase)
    return [W*.5*u*(1-.14*v*v),y,D*.5*v*(1-.21*u*u+edge),[shade,shade,shade]]
  },(x,y,z,t)=>{
    const seam=(.5+.5*Math.cos(24*y/H+3*x/W+phase))**6
    const recess=Math.sin(Math.PI*t)*(coast?.014+.021*seam:.06+.08*seam+e*.34*ramp(0,.35,z/D))
    const shade=.92-recess-.24*seam
    return [1-recess,[shade,shade,shade]]
  })
}
