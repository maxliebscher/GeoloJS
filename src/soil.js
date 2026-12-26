import {stream} from './geology.js'
import {clamp,mix,createRockNoise} from './landscaping-field.js'
import {TIERS} from './formations/shell.js'

// Linear RGB in diffuse light.
const palette={
  turf:[.083,.058,.024],topsoil:[.104,.052,.026],clay:[.34,.138,.059],
  sand:[.54,.355,.175],gravel:[.256,.19,.132],loess:[.49,.301,.124],
  chalk:[.79,.742,.613],weatheredRock:[.313,.205,.135],bedrock:[.171,.157,.14],
  ash:[.051,.045,.041],cultural:[.161,.089,.056]
}
const cover=[{type:'turf',thickness:.085},{type:'topsoil',thickness:.28,boundary:'gradual'}]
const presets={
  loessOverGravel:[...cover,{type:'loess',thickness:1.04,waviness:.12},{type:'gravel',thickness:.61}],
  clayOverChalk:[...cover,{type:'clay',thickness:.89,waviness:.14},{type:'chalk',thickness:.75}],
  riverTerrace:[...cover,{type:'clay',thickness:.32,boundary:'gradual'},
    {type:'sand',thickness:.54,dip:.03,lenses:[{type:'gravel',at:1.6,width:1.9,thickness:.18}]},
    {type:'gravel',thickness:.78}],
  forestBrownEarth:[{type:'topsoil',thickness:.19,boundary:'gradual'},
    {type:'clay',thickness:.45,boundary:'gradual',color:[.235,.112,.04]},
    {type:'weatheredRock',thickness:.82,waviness:.18},{type:'bedrock',thickness:.55}]
}
const positive=x=>Number.isFinite(x)&&x>0
function horizons(layers,step) {
  if(!Array.isArray(layers)||!layers.length)throw RangeError('Expected soil layers')
  return layers.map(({type,thickness,waviness=.065,dip=0,boundary='sharp',lenses=[],color=palette[type]})=>{
    if(!Object.hasOwn(palette,type)||!positive(thickness)||!Number.isFinite(waviness)||waviness<0||
       !Number.isFinite(dip)||!['sharp','gradual'].includes(boundary)||!Array.isArray(lenses)||
       !Array.isArray(color)||color.length!==3||!color.every(Number.isFinite))throw RangeError('Invalid soil layer')
    for(const lens of lenses)if(!Object.hasOwn(palette,lens.type)||!positive(lens.width)||
      !Number.isFinite(lens.at)||!positive(lens.thickness)||lens.thickness>thickness)throw RangeError('Invalid soil lens')
    return {type,thickness,waviness,dip,boundary,lenses,color,rows:Math.max(3,Math.ceil(thickness/step))}
  })
}

// Sample each segment separately to keep the control points. Blend directions
// near bends so that neighbouring offset columns do not cross at a corner.
function stations(path,closed,step,rows) {
  if(!Array.isArray(path)||path.length<(closed?3:2)||
    !path.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw RangeError('Expected XZ path')
  const points=path.slice()
  if(closed) {
    const area=points.reduce((a,[x,z],i)=>{
      const [u,v]=points[(i+1)%points.length]
      return a+x*v-z*u
    },0)
    if(!area)throw RangeError('Empty pit')
    if(area<0)points.splice(1,points.length-1,...points.slice(1).reverse())
    points.push(points[0])
  }
  const columns=[]
  let length=0
  for(let i=1;i<points.length;i++) {
    const [x,z]=points[i-1],[u,v]=points[i],span=Math.hypot(u-x,v-z)
    const n=Math.ceil(span/step)
    if(span<1e-6||!Number.isFinite(span)||(columns.length+n+1)*rows>1200000)throw RangeError('Repeated point or oversized profile')
    for(let j=0;j<n;j++)columns.push({s:length+span*j/n,x:mix(x,u,j/n),z:mix(z,v,j/n)})
    length+=span
  }
  const [x,z]=points.at(-1)
  if(!closed)columns.push({x,z,s:length})
  const count=columns.length,reach=Math.min(Math.ceil(.24/step),Math.max(1,Math.floor(count/5)))
  const at=i=>columns[closed?(i+count)%count:clamp(i,0,count-1)]
  columns.forEach((c,i)=>{
    const a=at(i-reach),b=at(i+reach),d=Math.hypot(b.x-a.x,b.z-a.z)
    if(!d)throw RangeError('Path doubles back')
    c.nx=(a.z-b.z)/d
    c.nz=(b.x-a.x)/d
  })
  return {columns,length}
}
