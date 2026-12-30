import {stream,finish} from './geology.js'
import {bakeOcclusion} from './occlusion.js'
import {batch} from './batch.js'
import {piece} from './piece.js'
import {rockSampler,settle} from './contact.js'
import {rockBed} from './gorge-bed.js'
import {escarpment,dip} from './formations/beds.js'
import {basaltFace} from './formations/basalt.js'
import {TIERS} from './formations/shell.js'

export function waterRocks({place='gorge',seed=42,lod='near'}={}){
  const level=TIERS.indexOf(lod)
  if(level<0||!Number.isFinite(seed)||!['gorge','coast','basalt'].includes(place))
    throw RangeError('Invalid rock study, seed or tier')
  const coast=place==='coast',lava=place==='basalt'
  const material=lava?'basalt':coast?'limestone':'sandstone'
  const floor=rockBed(place,level,dip)
  const {mass,falls=[]}=lava?{mass:basaltFace(seed,level)}:escarpment({seed,level,coast})
  const parts=[],objects=[]
  function add(raw,id){
    const part={id,...finish(raw,material)}
    if(material==='sandstone'){
      for(let j=0;j<part.colors.length;j+=3){
        part.colors[j]*=.79
        part.colors[j+1]*=1.19
        part.colors[j+2]*=1.26
      }
    }
    parts.push(part)
    return part
  }
  add(floor,'bedrock')
  add(mass,'face')
  function land(raw,spec){
    // Use the exposed bench as the only support, including below y=0.
    const info=settle(raw,{...spec,tilt:spec.tilt??0},floor)
    objects.push({...info,material,cell:place})
    add(raw,spec.id)
  }
  for(const {raw,side,z} of falls){
    // Preserve the actual removed shell in rockPositions, including the
    // dip, chipped corners and both bedding contacts.
    const p=raw.positions
    for(let k=0;k<3;k++){
      let lo=Infinity,hi=-Infinity
      for(let j=k;j<p.length;j+=3){lo=Math.min(lo,p[j]);hi=Math.max(hi,p[j])}
      for(let j=k;j<p.length;j+=3)p[j]-=(lo+hi)/2
    }
    land(raw,{id:'slab/'+side,x:side*3.47,z,yaw:side*.31,roll:side*.08,tilt:side*.05})
  }
  const r=stream(seed,place,'runout')
  function debris(x,z,size,i){
    const id='talus/'+i,kind=lava?'drum':coast?'boulder':'chip'
    const raw=piece({id,seed,kind,lod,rock:material,size:[size,size*(lava?.64:.52),size*.69],
      segments:coast&&size>.65?8:undefined,transport:coast?.64:.03,weathering:coast?.66:.14})
    land(raw,{x,z,id,yaw:r()*Math.PI,tilt:(r()-.5)*.24})
  }
  if(coast){
    for(let i=0;i<42;i++){
      const x=-19+.91*i
      debris(x,-5.3+Math.sin(.31*x)+r()*.55,.66+.53*r(),i)
    }
    for(const j of [-5.7,1.8,6.6])for(let i=0;i<20;i++){
      const v=-3+.97*i-.019*i*i
      debris(j+.12*v+.31*Math.sin(v*.68)+(v>2.9?.44:0)-(v>7.15?.7:0)+.65*(r()-.5),v-.075*j,1.03-.037*i,j+'/'+i)
    }
    for(let i=0;i<27;i++){
      const side=i%2?1:-1,t=Math.floor(i/2)
      debris(side*(3.25+.71*(t%5)),7.35+.75*Math.floor(t/5)+.57*r(),1.18-.067*t,'apron/'+i)
    }
  }else if(lava){
    for(let i=0;i<92;i++){
      const x=-16+1.06*(i%31)+.72*r()
      debris(x,2.75+Math.floor(i/31)*1.12+1.32*r()+1.12*Math.sin(.63*x),.71+.55*r(),i)
    }
  }else{
    for(let i=0;i<14;i++){
      const t=Math.floor(i/2)
      debris((i%2?1:-1)*(2.3+r()),1.2+.67*t,1.3-.125*t,'pool/'+i)
    }
    for(let i=0;i<48;i++){
      const side=i%2?1:-1
      debris(side*(3.02+1.55*r()),1+i*.36+.83*r(),.23+.57*r(),i)
    }
  }
  const cell={...batch(parts),key:place,material}
  cell.visibility=bakeOcclusion(cell,{resolution:512,directions:8,radius:1.6})
  cell.exposure=new Uint8Array(cell.positions.length/3).fill(210)
  for(const {id,vertex,vertices} of cell.ranges){
    if(id.startsWith('slab/')){
      const age=id.endsWith('-1')?52:165
      cell.exposure.fill(age,vertex,vertex+vertices)
    }
  }
  const cells=[cell],tide=coast?.55:null
  const metrics={drawCalls:1,triangles:cell.indices.length/3,
    bytes:Object.values(cell).reduce((n,v)=>n+(v.byteLength??0),0)}
  return {site:{revision:0,lod,cells,objects,fines:[],metrics},tide,sample:rockSampler(cells,tide)}
}
