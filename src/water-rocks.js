import {stream} from './geology.js'
import {slateFace} from './slate.js'
import {rockSampler} from './contact.js'

// A composition of ordinary compile inputs. Fixed rock is anchored at
// the common root datum. Loose fragments name their supporting bench.
export function rockPlan(place,seed){
  const coast=place==='coast'
  if(!coast&&place!=='gorge')throw RangeError('Expected gorge or coast')
  const r=stream(seed,place,'fall'),formations=[],pieces=[]
  function bed(id,form,x,z,size,yaw=0){
    formations.push({id,form,x,z,size,yaw,kind:form==='organ'?'basalt':'landform',erosion:form==='graniteTor'?.19:.74})
  }
  if(coast){
    bed('shelf','wavePlatform',0,0,[27,2.6,17])
    bed('headland','organ',-7,-6,[14,10,7],-.26)
    bed('needle','seaStack',7,-5,[8,14,6],.42)
    bed('skerry','seaStack',13,-2,[5,6,4],-.7)
  }else{
    bed('shelf','potholes',0,3,[15,2.3,11])
    bed('lip','chute',0,-5,[14,8,11])
    bed('step','chute',-1,-10,[15,10,8],-.08)
    bed('tor','graniteTor',7,-3,[9,10,12],1.22)
    bed('spur','graniteTor',7,4,[6,4,7],.43)
    bed('ledge','mesa',-8,-4,[11,14,13],.32)
  }
  for(let i=0;i<24;i++){
    const t=i/23,s=(coast?1.85:2.1)*(.12+.88*(1-t)**2)
    const slab=!coast&&i%3===0,age=i%2?.94:.08
    let x=coast?-8+17*(1-(1-t)**3)*.57+7*t:(slab?-4.1:-2.8+6*r())
    let z=coast?.4+2*t+3.4*r():1.65+t*5.25+.46*r()
    // Keep the coarse-to-fine drift along shore. Retry across strike
    // first so neighbours have room for their rounded shoulders.
    const along=x
    let tries=0
    while(pieces.some(p=>Math.hypot(p.x-x,p.z-z)<.55*(s+p.size[0]))){
      if(++tries>36)break
      x=coast?along+.56*(r()-.5):slab?-4.5+r():-2.7+6*r()
      z=coast?-.3+5.9*r():1.5+5.1*r()
    }
    if(tries>36)continue
    pieces.push({id:'fall/'+i,rock:coast?'limestone':slab?'sandstone':'granite',
      kind:slab?'slab':s<.5?'pebble':'boulder',x,z,restOn:['shelf'],
      size:[s,s*(slab?.26:.48+.32*r()),s*(.55+.25*r())],yaw:3*r(),
      segments:slab?16:s>.55?16:undefined,tilt:slab?.36*(r()-.5):0,age,weathering:slab?age*.52:.88,transport:slab?0:.79})
  }
  return {formations,pieces}
}

export function assembleRocks(site,place,seed){
  const tide=place==='coast'?1.86:null
  const slate=place==='gorge'?slateFace({seed,lod:site.lod,path:[[-6,7],[-5,3],[-6,-2]],
    top:s=>3+.57*s,foot:-.3,rough:.73,plate:.22}):null
  const surfaces=slate?[...site.cells,slate]:site.cells
  return {site,slate,tide,sample:rockSampler(surfaces,tide)}
}
