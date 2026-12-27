import * as T from 'three/webgpu'
import {attribute,reflector,positionWorld,cameraPosition,vec2,vec3,float,mix,smoothstep,uniform,texture} from 'three/tsl'
import {stream} from '../src/geology.js'

// Two directional spectra in one mip chain. Integer windings keep the
// slopes periodic. Separate phase on each band avoids a sliding sine grid.
// The CPU builds this small tile only on the first wet study.
let waves
function ripples(){
  const n=128
  if(!waves){
    const sum=new Float32Array(4*n*n),rand=stream(729,'water','slopes')
    for(let band=0;band<2;band++)for(let k=0;k<32;k++){
      const angle=(band?.48:1.28)+(rand()-.5)*(band?2.16:1.5)
      const length=3.1+18.6*rand()**1.64
      const u=Math.round(Math.cos(angle)*length),v=Math.round(Math.sin(angle)*length)
      const seed=2*Math.PI*rand(),gain=(.47+.53*rand())/Math.hypot(u,v)
      const s=[],c=[]
      for(let x=0;x<n;x++){
        const a=seed+x*u*2*Math.PI/n
        s.push(Math.sin(a)*gain);c.push(Math.cos(a)*gain)
      }
      for(let y=0;y<n;y++){
        const a=y*v*2*Math.PI/n,ca=Math.cos(a),sa=Math.sin(a)
        for(let x=0,j=4*n*y+band*2;x<n;x++,j+=4){
          const w=s[x]*ca+c[x]*sa
          sum[j]+=u*w;sum[j+1]+=v*w
        }
      }
    }
    waves=Uint8Array.from(sum,t=>Math.max(0,Math.min(255,Math.round(127.5+t*16))))
  }
  const map=new T.DataTexture(waves,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}

// A flat surface only needs two triangles. Keep depth and flow direction in
// a small filterable RGBA8 field derived from the exact bed under the stones.
export function river({flow,u,v,origin,step},camera,level,coast,lift,toe){
  const packed=new Uint8Array(u*v*4)
  for(let i=0;i<flow.length;i++){
    const a=255*Math.min(1,Math.max(0,.5+flow[i]/(i%2?4:8)))
    packed[2*i]=Math.floor(a)
    packed[2*i+1]=Math.round(255*(a-Math.floor(a)))
  }
  const map=new T.DataTexture(packed,u,v)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const uv=positionWorld.xz.sub(vec2(...origin)).div(step).add(.5).div(vec2(u,v))
  const texel=texture(map,uv)
  const sample=texel.rb.add(texel.ga.div(255)).sub(.5).mul(vec2(8,4))
  const plane=new T.PlaneGeometry(130,130).rotateX(-Math.PI/2).translate(0,level,0)
  const water=streamSurface(plane,camera,level,coast,lift,sample,toe&&[toe[0],toe.at(-3)])
  water.material.addEventListener('dispose',()=>map.dispose())
  return water
}

// Layer 0 is common to both views. The main view sees the detailed bank
// on layer 1. Its reflected camera sees a low-frequency proxy on layer 2.
export function streamSurface(geometry,camera,level=-.095,coast=false,lift=null,sample=null,ends=null,reach=null) {
  const phase=uniform(0)
  const mat=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false})
  const reflection=reflector({resolutionScale:.36,bounces:false,samples:0})
  const at=positionWorld
  const p=at.xz
  const flow=sample??attribute('flow','vec2')
  const depth=(lift?flow.y.add(lift):flow.y).clamp(0,1)
  const map=ripples()
  const x=p.x,z=p.y.sub(flow.x.mul(sample?.22:.49))
  const local=reach?vec2(p.y.negate(),x.sub(flow.x.mul(.73))):vec2(x,z)
  const drift=texture(map,local.mul(vec2(.019,.032)).sub(phase.mul(vec2(.005,.0013)))).rg.sub(.5)
  const current=local.add(drift.mul(.21))
  const swell=texture(map,current.mul(vec2(.135,.217)).sub(phase.mul(vec2(.043,.026)))).rg.sub(.5)
  const chop=texture(map,current.mul(vec2(.42,.55)).sub(phase.mul(vec2(.132,-.037)))).ba.sub(.5)
  const cap=texture(map,local.yx.mul(vec2(.91,1.31)).add(drift.mul(.36))
    .sub(phase.mul(vec2(.082,.27)))).gr.sub(.5)
  const shallow=smoothstep(.032,.19,depth).oneMinus()
  let bank=null
  if(ends){
    const dist=p.y.sub(flow.x),along=x.sub(ends[0]).min(x.negate().add(ends[1]))
    const contact=smoothstep(-.7,.32,along).mul(smoothstep(-1.54,-.54,dist))
    bank=mix(float(1),smoothstep(-.21,.46,dist),contact)
  }
  const wind=drift.y.mul(1.48).add(.78).clamp(.24,1.25).add(shallow.mul(.3))
  const reachSpeed=reach?.alpine?1.84:1
  const slope=swell.mul(.183).add(chop.mul(.194)).add(cap.mul(.109)).mul(wind)
    .add(drift.mul(.059)).mul(coast?1.27:sample?.84:1.07*reachSpeed)
  const nx=reach?slope.y:slope.x,nz=reach?slope.x.negate():slope.y
  const normal=vec3(nx,1,nz).normalize()
  const eye=cameraPosition.sub(at).normalize()
  const cosine=eye.dot(normal).clamp(0,1)
  const fresnel=cosine.oneMinus().pow(5).mul(.98).add(.02)
  const path=depth.div(cosine.mul(.31).add(.68))
  const absorb=path.mul(-1.51).exp().oneMinus()
  const sun=vec3(.681,.58,.449)
  const glitter=eye.add(sun).normalize().dot(normal).clamp(0,1).pow(574).mul(1.48)
  const offset=vec2(nx.mul(.106),nz.mul(.144)).mul(smoothstep(.002,.17,depth).mul(.81).add(.19))
  reflection.uvNode=reflection.uvNode.add(bank?offset.mul(bank):offset)
  reflection.target.rotation.x=-Math.PI/2-Math.atan(reach?.grade??0)
  reflection.target.position.y=level
  const tint=reach?.alpine?mix(vec3(.091,.236,.192),vec3(.014,.092,.098),smoothstep(.064,.63,depth)):coast?mix(vec3(.135,.199,.176),vec3(.036,.105,.126),smoothstep(.025,.52,depth)):
    mix(vec3(.081,.128,.097),vec3(.021,.071,.061),smoothstep(.015,.19,depth))
  const bounce=fresnel.mul(reach?reach.alpine?.56:.69:sample?.72:.805).add(reach?.alpine?.083:sample?.14:.182)
  const opacity=bounce.add(bounce.oneMinus().mul(absorb)).clamp(.04,1)
  // Near a vertical face the camera can sample beyond the clipped mirror.
  // Fade that narrow band to water in shade instead of leaking the sky.
  const reflected=bank?mix(tint.mul(vec3(.79,.65,.56)),reflection.rgb.mul(1.28),bank):reflection.rgb.mul(1.34)
  mat.colorNode=mix(tint,reflected,bounce.div(opacity)).add(vec3(1,.907,.74).mul(glitter))
  if(reach){
    // White water is tied to shallows and the lee of real stones. A
    // longer downstream trail distinguishes a rapid from the quiet creek.
    const bankUV=p.div(vec2(24,80)).add(vec2(.5,.7))
    const wakeAt=offset=>{
      const ground=texture(reach.ao,bankUV.add(offset))
      return mix(ground.r,ground.g,reach.impact).oneMinus()
    }
    const rock=wakeAt(vec2(0,.0013)),lee=wakeAt(vec2(.0008,.0059))
    const driftUV=local.mul(vec2(.44,1.42)).sub(phase.mul(vec2(reach.alpine?.55:.132,0)))
    const rush=texture(map,driftUV.add(swell.mul(.315)).add(chop.mul(.13))).rg
    const wake=rock.mul(.73).add(lee.mul(.54)).add(shallow.mul(.32))
    const white=smoothstep(.57,.84,rush.r.mul(.62).add(rush.g.mul(.38)).add(cap.g.mul(.42)).add(swell.r.mul(.48)))
    const channel=mix(float(.33),float(1.23),smoothstep(.021,.34,depth))
    const bores=smoothstep(.41,.64,drift.r.mul(.68).add(drift.g).add(.33).add(swell.g.mul(.73)))
    const turbulence=reach.alpine?bores.mul(.58).add(wake.mul(1.27)).add(.083):wake.mul(.52)
    const foam=white.mul(turbulence).mul(channel).mul(smoothstep(.009,.058,depth)).min(.95)
    mat.colorNode=mix(mat.colorNode,vec3(.69,.78,.77),foam)
    mat.opacityNode=mix(opacity,float(.97),foam)
  }
  if(!reach)mat.opacityNode=opacity
  mat.addEventListener('dispose',()=>{reflection.dispose();map.dispose()})
  const water=new T.Mesh(geometry,mat)
  water.name='Creek'
  water.add(reflection.target)
  water.userData.phase=phase
  if(camera) {
    camera.layers.enable(1)
    const mirror=reflection.reflector.getVirtualCamera(camera)
    mirror.layers.set(0)
    mirror.layers.enable(2)
  }
  return water
}

// Project the bank into the small, rippled reflection in one extra draw.
// Weld only in this throwaway view. No change to source topology, contacts,
// materials or physics. Grain smaller than a reflection texel stays in soil.
export function reflectedBank(cell,game=false) {
  const {indices:i,positions:p,normals:n,colors:rgb,visibility:ao,exposure}=cell
  const elbe=cell.material==='gohrisch'
  const xyz=[],color=[],tri=[],cuts=[],mirrors=new Map(),m=new Map(),vertex=new Int32Array(p.length/3).fill(-1)
  for(const part of cell.ranges) {
    if(cell.gorge&&part.id==='left')cuts.push(tri.length)
    if(part.id.startsWith('path/')||part.id.startsWith('shore/')||part.id.startsWith('flakes/'))continue
    const cliff=part.id==='cliff'||part.id==='seaArch'||part.id==='left'||part.id==='right'
    if(game&&part.vertices<40)continue
    const fall=cell.gorge&&part.id==='fall'
    const proxy=fall?{start:xyz.length/3,vertices:[]}:null
    if(fall)mirrors.set(part.section,proxy)
    const step=cell.gorge?(cliff?.52:.16):game?(cliff?.31:.127):cliff?.168:part.vertices>128?.066:.044
    m.clear()
    const end=part.start+part.count
    for(let k=part.start;k<end;k+=3) {
      const a=i[k],b=i[k+1],c=i[k+2]
      if(Math.max(p[3*a+1],p[3*b+1],p[3*c+1])<(cell.gorge?-1.35:-.116))continue
      function index(v) {
        if(vertex[v]!==-1)return vertex[v]
        const t=v*3
        const key=Math.floor(p[t]/step)+2048*(Math.floor(p[t+1]/step)+2048*Math.floor(p[t+2]/step))
        let id=m.get(key)
        if(id===undefined){
          id=xyz.length/3
          m.set(key,id)
          xyz.push(p[t],p[t+1],p[t+2])
          if(fall)proxy.vertices.push(v-part.vertex)
          const sun=(elbe?-.585:.598)*n[t]+.632*n[t+1]+.489*n[t+2]
          const light=(.46+.87*Math.max(0,sun))*(.33+.67*(ao?.[v]??1))
          // Project the same subdued crust into the water. Bright green
          // on every upward facet reads as foliage in the low banks.
          const moss=cell.material!=='limestone'&&exposure?.[v]>122&&n[t+1]>.51
          if(elbe)color.push(rgb[t]*light*(moss?.63:.741),rgb[t+1]*light*.736,rgb[t+2]*light*(moss?.549:.781))
          else color.push(rgb[t]*light*(moss?.36:.85),rgb[t+1]*light*(moss?.84:.88),rgb[t+2]*light*(moss?.29:.84))
        }
        vertex[v]=id
        return id
      }
      const A=index(a),B=index(b)
      if(A===B)continue
      const C=index(c)
      if(A!==C&&B!==C)tri.push(A,B,C)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setIndex(tri)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  if(cell.gorge){
    mesh.userData.cuts=[...cuts,tri.length]
    for(const proxy of mirrors.values())proxy.attribute=geo.getAttribute('position')
    mesh.userData.mirrors=mirrors
  }
  mesh.name='Reflected bank'
  mesh.layers.set(2)
  return mesh
}
