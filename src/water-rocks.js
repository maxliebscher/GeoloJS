import {stream,finish} from './geology.js'
import {bakeOcclusion} from './occlusion.js'
import {batch} from './batch.js'
import {piece} from './piece.js'
import {rockSampler,settle,heightAt} from './contact.js'
import {rockBed,shorePoint,seams} from './gorge-bed.js'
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
    const part={id,...finish(raw,material,1,id==='bedrock'&&!lava)}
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
    raw.rockPositions??=raw.positions.slice()
    const info=settle(raw,{...spec,tilt:spec.tilt??0},floor)
    objects.push({...info,material,cell:place})
    add(raw,spec.id)
  }
  function placeSlab({raw,side,z}){
    // Preserve the actual removed shell in rockPositions, including the
    // dip, chipped corners and both bedding contacts.
    const p=raw.positions
    for(let k=0;k<3;k++){
      let lo=Infinity,hi=-Infinity
      for(let j=k;j<p.length;j+=3){lo=Math.min(lo,p[j]);hi=Math.max(hi,p[j])}
      for(let j=k;j<p.length;j+=3)p[j]-=(lo+hi)/2
    }
    // Settle on the lowest reachable face, allowing for the bank slope.
    let pose,best=Infinity
    for(const tilt of [-.56,-.28,0,.28,.56]){
      const spec={id:'slab/'+side,x:side*4.95,z:z-3.12,yaw:side*.42,tilt,embed:.19}
      const trial=settle({...raw,positions:p.slice()},spec,floor)
      if(trial.top<best){best=trial.top;pose=spec}
    }
    land(raw,pose)
  }
  falls.forEach(placeSlab)
  const r=stream(seed,place,'runout')
  function drum(x,z,size,i){
    const id='talus/'+i
    const raw=piece({id,seed,kind:'drum',lod,rock:material,size:[size,size*.64,size*.69]})
    land(raw,{x,z,id,yaw:r()*Math.PI,tilt:(r()-.5)*.24})
  }
  // A coarse core catches smaller fragments. Keep the lee sector
  // open, vary runout per pocket and sink old clasts into the bed.
  function pocket(x,z,span,count,key){
    const roll=stream(seed,key,'pocket'),angle=roll()*6.28
    const used=[]
    for(let i=0;i<count+5;i++){
      const fraction=Math.min(1,i/count)
      const size=span*(i>=count?.012+.055*roll():fraction>.84?.006:(1-.91*Math.sqrt(fraction)))*(.81+.28*roll())
      let a=x,b=z
      for(let trial=0;trial<18;trial++){
        const turn=angle+(roll()-.5)*5.1
        const reach=i?span*(.46+1.65*fraction)*(.45+.64*roll()):0
        a=x+Math.sin(turn)*reach;b=z+Math.cos(turn)*reach
        if(used.every(p=>Math.hypot(a-p.x,b-p.z)>.4*(p.size+size)))break
      }
      used.push({x:a,z:b,size})
      const id='pocket/'+key+'/'+i,sharp=roll()<(key.startsWith('foot')||key==='arch'||!coast&&z>5?.93:.29)
      const kind=sharp?'chip':size<.36?'pebble':'boulder'
      const raw=piece({id,seed,kind,lod:size<.26?'far':lod,rock:material,
        size:[size,size*(.39+.29*roll()),size*(.52+.37*roll())],
        transport:sharp?.09:.74,weathering:sharp?.17:.65})
      const embed=size*(.115+.135*roll())
      let yaw=roll()*Math.PI,tilt=.4*(roll()-.5)
      // On a steep pool rim or step, lay the long axis up the fall line.
      // Measure across the footprint so a tiny lip cannot flip a boulder.
      const radius=.37*size
      const dx=heightAt(floor,a+radius,b)-heightAt(floor,a-radius,b)
      const dz=heightAt(floor,a,b+radius)-heightAt(floor,a,b-radius)
      const rise=Math.hypot(dx,dz)
      if(rise>.22*size){
        yaw=Math.atan2(dz,dx)
        tilt=Math.min(.91,Math.atan2(rise,2*radius))
      }
      land(raw,{id,x:a,z:b,embed,yaw,tilt})
    }
  }
  if(!lava)for(const [i,v] of seams.entries()){
    if(v<60)continue
    const x=1.6*Math.sin(i*2.4)
    const u=coast?x-.12*v:x
    const [a,b]=coast?shorePoint(u,v):[u,v]
    pocket(a,b+.64*Math.sin(.62*u+.12*v)+.25*Math.cos(1.7*u-.18*v),.52,19,'seam'+i)
  }
  if(coast){
    for(const [u,v] of [[-12.8,94],[-9.6,88],[-7.2,79]]){
      const [x,z]=shorePoint(u,v)
      pocket(x,z,.51,17,'cleft'+u)
    }
    pocket(-7.3,5.7,1.77,22,'arch')
    for(const x of [-14,-8,-2,5,12,17])pocket(x,-5.7+Math.sin(.31*x),1.46,14,'foot'+x)
    for(const [i,[u,v]] of [[-5.7,1],[1.8,-1.7],[1.8,4.3],[6.6,8.2],[-5.7,9],[1.8,11.7]].entries()){
      const [x,z]=shorePoint(u,v)
      pocket(x,z,1.13-.076*i,14,'gully'+i)
    }
  }else if(lava){
    for(let i=0;i<92;i++){
      const x=-16+1.06*(i%31)+.72*r()
      drum(x,2.75+Math.floor(i/31)*1.12+1.32*r()+1.12*Math.sin(.63*x),.71+.55*r(),i)
    }
  }else{
    for(const side of [-1,1]){
      pocket(side*4.86,5.32,1.08,21,'foot'+side)
      pocket(side*3.74,2.6,1.25,14,'pool'+side)
      for(const z of [6.8,13.2,21.5,47,83])
        pocket(side*(3.52+.56*r()),z+1.2*r(),.65+.54*r(),12,side+'/'+z)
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
