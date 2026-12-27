import * as T from 'three/webgpu'
import {stream} from '../src/geology.js'
import {growthSites} from '../src/growth-sites.js'

// Draw one branched spray into the cutout atlas. Every leaf belongs to a
// petiole, every petiole to a twig. No downloaded forest imagery is used.
const sheets=new Map()
export function spraySheet(fern=false) {
  const cached=sheets.get(fern)
  if(cached)return cached
  const size=512,canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d'),r=stream(66,'canopy',fern?'fern':'leaf')
  ctx.lineCap='round'
  function leaf(x,y,angle,length,width) {
    ctx.save()
    ctx.translate(x,y);ctx.rotate(angle)
    const v=Math.floor(112+r()*140)
    ctx.fillStyle='rgb('+v+','+v+','+v+')'
    ctx.beginPath();ctx.moveTo(0,0)
    ctx.quadraticCurveTo(length*.5,-width,length,0)
    ctx.quadraticCurveTo(length*.47,width*.86,0,0)
    ctx.fill()
    ctx.restore()
  }
  function twig(x,y,angle,length,level) {
    const n=fern?20:5
    ctx.strokeStyle=level?'#8a8067':'#898473'
    ctx.lineWidth=fern?3:level*1.35+1
    for(let i=0;i<n;i++) {
      const t=(i+1)/n,side=i%2?1:-1
      angle+=(r()-.5)*(fern?.036:.13)
      ctx.beginPath();ctx.moveTo(x,y)
      x+=Math.cos(angle)*length/n;y+=Math.sin(angle)*length/n
      ctx.lineTo(x,y);ctx.stroke()
      const a=angle+side*(.57+r()*.65)
      if(fern) {
        const extent=154*(1-t**1.85)*(.8+r()*.25)
        for(let sign of [1,-1]){
          const A=angle+sign*(1.17-.33*t)
          for(let k=0;k<11;k++) {
            const X=x+Math.cos(A)*extent*k/11,Y=y+Math.sin(A)*extent*k/11
            leaf(X,Y,A+.41,extent*(.33-.16*k/11),7)
            leaf(X,Y,A-.43,extent*(.33-.16*k/11),7)
          }
        }
      } else if(level) twig(x,y,a,length*(.5+r()*.29)*(1-.33*t),level-1)
      else {
        leaf(x,y,a,9+r()*21,5+r()*11)
        leaf(x,y,2*angle-a,9+r()*19,6+r()*10)
      }
    }
  }
  if(fern)twig(256,510,-Math.PI/2,485,0)
  else for(let j=0;j<3;j++)twig(256,508,-1.55+(j-1)*.46,219+r()*25,2)
  sheets.set(fern,canvas)
  return canvas
}
function spray(fern){
  const map=new T.CanvasTexture(spraySheet(fern))
  map.anisotropy=4
  return map
}

function buffers(){
  const p=[],i=[],c=[],uv=[]
  const vertex=(x,y,z,tint,u,v)=>{
    p.push(x,y,z);uv.push(u,v);c.push(tint.r,tint.g,tint.b)
  }
  return {p,i,vertex,mesh(props,shadow) {
    const geo=new T.BufferGeometry()
    for(const [key,data,n] of [['position',p,3],['color',c,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(data,n))
    geo.setIndex(i);geo.computeVertexNormals()
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.98,side:T.DoubleSide,...props}))
    m.receiveShadow=true;m.castShadow=shadow
    return m
  }}
}
// The growth list is local to each rock, even when it shares a draw.
export function ledges(result,id='cliff',options={}) {
  const part=result.objects?.find(o=>o.id===id)
  if(!part)return []
  const cell=result.cells.find(c=>c.key===part.cell)
  const {start,count}=cell.ranges.find(r=>r.id===id)
  const shape={positions:cell.positions,indices:cell.indices.subarray(start,start+count)}
  return growthSites(shape,{spacing:.19,minY:.23,triangles:part.growth,...options})
}

export function woodland(seed,height,river,trail,result,bank,lod='near',rimSites=null) {
  const far=bank&&lod==='far',mid=bank&&lod==='mid'
  const r=stream(seed,'ravine','trees'),wood=buffers(),foliage=buffers(),ferns=buffers()
  const V=T.Vector3,up=new V(0,1,0),group=new T.Group()
  function twig(start,end,r0,r1,color,segments,emit=true) {
    // Preserve all tree positions and lean across tiers. A culled branch
    // consumes the same random color samples as its visible counterpart.
    if(!emit){for(let j=0;j<segments;j++)r();return}
    const d=end.clone().sub(start).normalize(),side=new V().crossVectors(d,Math.abs(d.y)<.9?up:new V(1,0,0)).normalize()
    const axis=new V().crossVectors(d,side)
    let k=wood.p.length/3
    for(let j=0;j<segments;j++){
      const a=j*6.283185/segments
      const dir=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(axis,Math.sin(a))
      const A=start.clone().addScaledVector(dir,r0),B=end.clone().addScaledVector(dir,r1)
      const tone=color.clone().multiplyScalar(.62+.52*r())
      wood.vertex(A.x,A.y,A.z,tone,0,0);wood.vertex(B.x,B.y,B.z,tone,0,1)
      const m=k+2*j,n=k+2*((j+1)%segments)
      wood.i.push(m,n,m+1,n,n+1,m+1)
    }
  }
  function frond(buf,origin,angle,width,length,lift,droop,tint,steps=2) {
    const dx=Math.cos(angle),dz=Math.sin(angle)
    const first=buf.p.length/3
    for(let j=0;j<=steps;j++) {
      const t=j/steps
      const x=origin.x+dx*length*t,z=origin.z+dz*length*t,y=origin.y+lift*t-droop*t*t
      const color=tint.clone().multiplyScalar(.43+.83*t)
      buf.vertex(x+dz*width,y,z-dx*width,color,0,t)
      buf.vertex(x-dz*width,y,z+dx*width,color,1,t)
      const a=first+j*2
      if(j)buf.i.push(a-2,a-1,a,a,a-1,a+1)
    }
  }
  const trees=[]
  if(rimSites)trees.push(...rimSites.map(s=>[s.x,s.z,s.y]))
  else if(bank){
    // Leave occasional windows above the bank. Every tree is rooted on
    // the same sampled crest or on the shoulder behind it.
    for(const [x,back] of [[-10.2,1.3],[-8.6,.69],[-6.84,1.65],[-4.8,2.4],[2.43,1.23],[4.3,.76],[7.18,1.13],[8.95,2.44],[10.13,.97]])
      trees.push([x,bank(x)-back])
    for(let n=0;n<39;n++)trees.push([(r()-.5)*24,-5.7-r()*8.2])
  }else for(let n=0;n<165;n++){
    const x=(r()-.5)*53,z=-3.1-r()*19
    trees.push([x,z])
  }
  if(!bank&&!rimSites)for(let n=0;n<44;n++)trees.push([(n%2?1:-1)*(13.5+r()*8),-3+r()*6])
  for(const [i,[x,z,elevation]] of trees.entries()){
    const retained=i<9||(!far&&!mid)||(far?i%4===0:i%2===0)
    const near=!rimSites&&Math.abs(x)<10&&z>-8
    const Y=(elevation??height(x,z))-.35, H=rimSites?3.4+r()*4.83:bank?3.7+r()*5.28:4.2+r()*8.8
    const radius=H*(.011+.017*r()),leanX=(r()-.5)*1.25,leanZ=(r()-.5)*1.5
    const bark=new T.Color(0x443329).multiplyScalar(.49+r()*.87)
    const green=new T.Color().setHSL(.175+r()*.076,.34+r()*.34,.118+r()*.156)
    if(bank)green.setHSL(.154+r()*.087,.26+r()*.37,.067+r()*.092)
    let o=new V(x,Y,z)
    for(let k=0;k<5;k++){
      const t=(k+1)/5
      const end=new V(x+leanX*t+(r()-.5)*radius,Y+H*t,z+leanZ*t+(r()-.5)*radius)
      twig(o,end,radius*(1.2-t),radius*Math.max(.055,1-t),bark,near?8:4,retained)
      if(k>=1){
        const branches=near?3:2
        for(let b=0;b<branches;b++){
          const a=(b+r()*.67)/branches*6.28+k*1.78,span=H*(.07+r()*.21)*(1.36-t)
          const base=o.clone().lerp(end,(b+r())/branches)
          const tip=base.clone().add(new V(Math.cos(a)*span,H*(.04+r()*.11),Math.sin(a)*span))
          twig(base,tip,radius*.34,radius*.041,bark,3,retained&&(!far||b===0))
          for(let q=0;q<(near?6:3);q++){
            const angle=a+q*2.39
            const length=(.84+r()*.93)*(near?1:1.75)
            const color=green.clone().multiplyScalar((.68+r())*(.62+t*.61))
            const lift=length*(.6+r())
            if(retained&&(!far||q%2===0))
              frond(foliage,tip,angle,length*(far?1.06:.78),length*.85,lift,length*.43,color,1)
          }
        }
      }
      o=end
    }
  }
  // Bracken at the rock toe and along the high-water mark.
  for(let j=0;j<(rimSites||far?0:mid?25:bank?50:235);j++){
    const x=(r()-.5)*(bank?23:17),z=bank?bank(x)-.045-r()*.49:1.2+r()*5.45
    if(!bank&&(Math.abs(z-river(x))<1.06||Math.abs(z-trail(x))<.8))continue
    const size=bank?.12+.39*r()**2:.16+.64*r()**2
    const o=new V(x,height(x,z)-.018,z)
    const tint=new T.Color().setHSL(.18+r()*.09,.36+r()*.35,.105+r()*.107)
    for(let k=0;k<(bank?5:9);k++){
      const a=k*2.39+r()*.4,f=size*(.5+.6*r())
      frond(ferns,o,a,f*.28,f*.87,f*(.93+r()*.63),f*.96,tint,5)
    }
  }
  for(const {key,x,y,z} of ledges(result)) {
    const rand=stream(seed,key,'ledge')
    const patch=Math.sin(x*3.4+z*2.7)*.34+Math.cos(z*5.9-x*.9)*.26+Math.sin(z*1.62+x*.83)*.21
    if(rand()>.15+patch*.65)continue
    const o=new V(x,y-.023,z),fern=rand()<.49
    const color=new T.Color().setHSL(.176+.088*rand(),.46+rand()*.28,.154+rand()*.116)
    const size=.092+rand()**2*.26
    for(let j=0;j<(fern?6:5);j++) {
      const L=size*(.67+rand()*.58)
      frond(fern?ferns:foliage,o,j*2.4+rand()*.6,L*(fern?.24:.5),L*.7,
        L*(.85+rand()*.77),L*(fern?.88:.51),color,fern?4:2)
    }
  }
  const hedge=stream(seed,'ravine','understory')
  for(let j=0;j<(rimSites?0:far?39:mid?72:bank?113:390);j++){
    const x=(hedge()-.5)*(bank?23.6:34),z=bank?bank(x)-.1-hedge()**1.5*4:-8+hedge()*11
    if(!bank&&Math.abs(x)<6.25&&z>-2.25)continue
    const o=new V(x,height(x,z)-.06,z),span=.24+hedge()**2*1.18
    const tint=new T.Color().setHSL(.15+.11*hedge(),.39+hedge()*.32,.07+.14*hedge())
    for(let k=0;k<8;k++){
      const L=span*(.61+hedge()*.76)
      frond(foliage,o,k*2.39+hedge()*.8,L*.65,L*.83,L*(.8+hedge()*.68),L*.35,tint,far||mid?1:2)
    }
  }
  const trunks=wood.mesh({},true),leaves=foliage.mesh({map:spray(),alphaTest:.43},true)
  trunks.name='Trunks'
  leaves.name='Canopy'
  group.add(trunks,leaves)
  if(ferns.i.length)group.add(ferns.mesh({map:spray(true),alphaTest:.4},true))
  return group
}
