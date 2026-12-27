import * as T from 'three/webgpu'
import {attribute,mix,positionWorld,smoothstep,texture,vec3} from 'three/tsl'
import {stream} from '../src/geology.js'
import {growthSites} from '../src/growth-sites.js'
import {gorgeAnchors} from '../src/gorge-morph.js'
import {createRockNoise} from '../src/landscaping-field.js'
import {ledges,spraySheet,woodland} from './forest.js'

// Four cutouts share one draw with the exposed root ribbons. Draw the
// foliage once, with enough empty space for the smaller mip levels.
const atlases=new Map()
function plants(detailed=false){
  let atlas=atlases.get(detailed)
  if(!atlas){
    atlas=document.createElement('canvas')
    atlas.width=1088;atlas.height=384
    const ctx=atlas.getContext('2d'),r=stream(73,'fringe','leaves')
    ctx.fillStyle='white';ctx.fillRect(1030,0,52,384)
    for(let kind=0;kind<2;kind++)for(let i=0;i<47;i++){
      const side=r()*2-1,w=(kind?5:3.2)*(.54+r()*.7),stem=r()<.105
      const x=kind*256+128+side*(6+r()*14),y=375
      const h=(stem?344:180+r()*149)*(1-(kind?.29:.56)*side*side)
      const dx=side*(33+r()*57)+15
      const tone=Math.floor(110+r()*142)
      ctx.fillStyle='rgb('+tone+','+tone+','+tone+')'
      ctx.beginPath();ctx.moveTo(x-w,y)
      ctx.quadraticCurveTo(x-w+dx*.23,y-h*.78,x+dx,y-h)
      ctx.quadraticCurveTo(x+w+dx*.26,y-h*.74,x+w,y)
      ctx.fill()
      if(stem){
        ctx.beginPath()
        ctx.ellipse(x+dx,y-h+6,1.9,10,side*.44,0,Math.PI*2);ctx.fill()
      }
    }
    if(detailed)fronds(ctx)
    else ctx.drawImage(spraySheet(true),518,9,244,369)
    ctx.drawImage(spraySheet(false),772,8,248,369)
    atlases.set(detailed,atlas)
  }
  const tex=new T.CanvasTexture(atlas)
  tex.anisotropy=4
  return tex
}

// A tapered pinna silhouette for close ground-level views. Each blade has
// separate leaflets, a curved spine and open air between neighbouring rows.
function fronds(ctx) {
  const rand=stream(73,'ravine','fronds')
  const stem=v=>644+Math.sin(v*4)*8
  ctx.lineCap='round'
  ctx.strokeStyle='#c9be77'
  ctx.lineWidth=2.1
  ctx.beginPath()
  for(let i=0;i<36;i++)ctx.lineTo(stem(i/35),380-i*10.4)
  ctx.stroke()
  for(let i=0;i<18;i++)for(let d of [-1,1]){
    const v=(i+.5)/18,x=stem(v),y=380-v*359+d*2.7
    const width=101*(.68+rand()*.32)*(1-v**2)*Math.min(.58+4*v,1)
    ctx.save();ctx.translate(x,y);ctx.scale(d,1);ctx.rotate(-.07-v*.65)
    const a=144+Math.round(98*rand())
    ctx.strokeStyle='rgb('+a+','+a+','+a*.71+')'
    ctx.lineWidth=1.6
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(width*.74,-5,width,-13);ctx.stroke()
    for(let n=0;n<12;n++)for(const side of [-1,1]){
      const t=n/12,px=t*width,py=-13*t*t
      const light=a*(.78+.22*rand())
      const tip=width*.172*(1-.67*t),reach=side*(11.2-6*t)*(1-v*.7)
      ctx.fillStyle='rgb('+light+','+light+','+light*.83+')'
      ctx.beginPath();ctx.moveTo(px,py)
      ctx.quadraticCurveTo(px+2,py+reach*.75,px+tip,py+reach-tip*.27)
      ctx.quadraticCurveTo(px+tip*.61,py+reach*.31,px+width*.054,py-1)
      ctx.fill()
    }
    ctx.restore()
  }
}

const dry=[.351,.255,.094],turf=[.152,.213,.042],fern=[.09,.176,.041]
const colors={gate:fern,seaArch:[.237,.236,.062],bridge:dry,chalk:[.186,.198,.052],sandstone:turf,loess:turf,slate:fern}
const sat=t=>Math.max(0,Math.min(1,t))

function habitat(seed){
  const {fbm2}=createRockNoise(seed+271)
  return (x,z)=>sat(.41+1.63*fbm2(.72*x,1.31*z,3)+.86*fbm2(3.2*x,2.4*z,2))
}

// Share the low frequencies with the actual plants. Keep this display
// attribute off the geometry supplied to the exporter or physics engine.
export function crownCover(cell,geometry,seed,form){
  const patch=habitat(seed),{positions:p,normals:n,ranges}=cell
  const cover=new Float32Array(p.length/3)
  const part=ranges.find(r=>r.id===form)
  if(part)for(let k=part.vertex;k<part.vertex+part.vertices;k++){
    const up=n[k*3+1],y=p[k*3+1]
    if(up<.02||y<(form==='seaArch'?1:.2))continue
    cover[k]=sat((up-.02)*1.61)*patch(p[k*3],p[k*3+2])
  }
  geometry.setAttribute('crownCover',new T.BufferAttribute(cover,1))
}

export function crownMaterial(mat,weather,rock){
  const p=positionWorld.xz
  const chip=texture(weather,p.mul(1.7)),silt=texture(weather,p.mul(.54))
  const dry=rock==='sandstone',gate=rock==='gohrisch'
  const mixin=chip.g.mul(.47).add(silt.r.mul(.53)).sub(.5)
  const weight=smoothstep(.22,.91,attribute('crownCover','float').add(mixin.mul(.87)))
  const roots=mix(vec3(.053,.038,.019),dry?vec3(.21,.117,.048):gate?vec3(.103,.133,.036):vec3(.163,.151,.061),
    smoothstep(.2,.76,silt.g.add(mixin)))
  const matting=roots.mul(chip.b.mul(.51).add(silt.g.mul(.74)).add(.34))
  mat.colorNode=mix(mat.colorNode,matting,weight.mul(dry?.34:.86))
  return mat
}

function groundCover(seed,kind,lod,detailed=false){
  const p=[],uv=[],rgb=[],index=[]
  const patch=habitat(seed),scale={near:1,mid:.57,far:.23}[lod]
  const vertex=(x,y,z,c,t,u=1056/1088,v=.5)=>{
    rgb.push(c[0]*t,c[1]*t,c[2]*t)
    uv.push(u,v)
    return p.push(x,y,z)/3-1
  }
  function tuft({x,y,z,normal},r,h,type,wind=0){
    const green=type===2?fern:colors[kind]
    const tint=r()<(kind==='seaArch'?.29:.13)?dry:green
    const angle=r()*Math.PI,shoots=type===2?4:2
    for(let k=0;k<shoots;k++){
      const a=angle+k*(type===2?2.4:1.55)+r()*.36
      const u=Math.cos(a),v=Math.sin(a),s=h*(.77+.41*r())
      const width=s*[.69,.64,.28,.73][type]
      const lean=type===2?.99:type===3?.46:type===1?.4:.24
      const sweep=lean*s*(.61+.62*r()),tone=.84+.55*r()
      const m=type===2&&lod!=='far'?2:1
      for(let j=0;j<=m;j++){
        const t=j/m,offset=t*sweep
        const X=x+u*offset+wind*s*t+normal[0]*s*.31*t
        const Z=z+v*offset+normal[2]*s*.31*t
        const Y=y-.015+s*(type===2?detailed?(1.71*t-1.28*t*t):(1.54*t-1.42*t*t):t)
        const light=tone*(.36+t*.97)
        const id=vertex(X-v*width,Y,Z+u*width,tint,light,(type+.013)*256/1088,t)
        vertex(X+v*width,Y,Z-u*width,tint,light,(type+.987)*256/1088,t)
        if(j)index.push(id-2,id-1,id,id,id-1,id+1)
      }
    }
  }
  function roots(x,y,z,r){
    const cortex=[.133,.075,.037],len=.13+.63*r()**2
    let x0=x,y0=y-.011,z0=z-.016
    for(let j=0;j<6;j++){
      const w=.009*(1-j/6)+.0019
      const x1=x0+(r()-.5)*.068,z1=z0+(j===0?.092:.016*(r()-.24)),y1=y0-len/6
      const q=vertex(x0-w,y0,z0,cortex,.69)
      vertex(x0+w,y0,z0,cortex,.9)
      vertex(x1-w*.8,y1,z1,cortex,.79)
      vertex(x1+w*.8,y1,z1,cortex,.98)
      index.push(q,q+1,q+2,q+2,q+1,q+3)
      if(j===1||j===3){
        const twig=vertex(x1+(r()-.5)*.21,y1-r()*.18,z1+.032,cortex,.94)
        index.push(q+2,q+3,twig)
      }
      x0=x1;y0=y1;z0=z1
    }
  }
  function finish(){
    if(!index.length)return null
    const geo=new T.BufferGeometry()
    for(const [key,data,n] of [['position',p,3],['color',rgb,3],['uv',uv,2]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,n))
    geo.setIndex(index);geo.computeVertexNormals()
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:plants(detailed),
      alphaTest:.39,alphaToCoverage:true,roughness:.96})
    const brush=new T.Mesh(geo,mat)
    brush.name='Living rim'
    brush.castShadow=brush.receiveShadow=true
    return brush
  }
  return {patch,scale,tuft,roots,finish,count:()=>index.length}
}

export function archGrowth({seed,lod,formations},result){
  const {id,form}=formations[0],bridge=form==='bridge',gate=form==='gate'
  const {patch,scale,tuft,finish}=groundCover(seed,form,lod)
  const sites=ledges(result,id,{seed,spacing:.117,minUp:.4,minY:form==='seaArch'?1.04:.2})
  for(const s of sites){
    const r=stream(seed,s.key,'crown')
    const verdure=patch(s.x,s.z)
    const foothold=s.normal[1]*.7+.3
    if(r()>scale*foothold*verdure**1.85*(bridge?.21:gate?1.13:.76))continue
    const type=bridge?0:gate&&r()<.133?2:gate&&r()<.32?3:0
    const h=(.07+.22*r()**1.22)*(.46+verdure)*(type===3?1.62:1)
    tuft(s,r,h,type,gate?.09:.47)
  }
  return finish()
}

// The crest samples own the overhang and its torn roots. Clumps farther
// back, on shelves and on the wet bar use the actual triangles instead.
export function bankGrowth(wall,ground){
  const {crest,seed,kind,lod,waterLevel}=wall
  const {patch,scale,tuft,roots,finish}=groundCover(seed,kind,lod)
  const n=crest.length/3,span=crest.at(-3)-crest[0],count=Math.floor(span*22)
  for(let k=0;k<count;k++){
    const r=stream(seed,'rim-'+k,'growth')
    const u=(k+.84*r())/count*(n-1),i=Math.floor(u)*3,t=u%1
    const at=j=>crest[i+j]*(1-t)+crest[i+j+3]*t
    const x=at(0),y=at(1),z=at(2)
    const f=patch(x,z)
    if(r()>scale*(.29+f))continue
    const h=(.058+.24*f)*(.59+r()*.86)
    tuft({x,y,z,normal:[0,1,0]},r,h,0,kind==='chalk'?.53:.14)
    if(r()<(kind==='slate'?.065:.37))roots(x,y,z,r)
  }
  for(const s of growthSites(wall,{seed,spacing:.155,minUp:.35,minY:(waterLevel??-.52)+.18})){
    const r=stream(seed,s.key,'terrace'),f=patch(s.x,s.z)
    const food=.28+.64*s.soil+.41*s.fracture+.34*s.cover
    if(r()>scale*food*(.037+f*f*.61))continue
    const wet=kind==='loess'||kind==='slate'
    const type=wet&&r()<.149?2:kind!=='chalk'&&r()<.16?3:0
    const h=(.083+.207*r()**1.13)*(.61+f)*(.66+.34*food)
    tuft(s,r,h,type,kind==='chalk'?.41:.13)
  }
  if(waterLevel!==null&&kind!=='chalk'){
    const {flow,u,v,origin,step,positions:p}=ground
    // Tint the real gravel below each colony. Sparse tiers retain the
    // soil stain even when a particular cluster drops out of the draw.
    const stain=new Float32Array(u*v)
    const sites=growthSites(ground,{seed,spacing:.145,minY:waterLevel+.014,maxY:waterLevel+.5})
    for(const s of sites){
      const i=Math.round((s.x-origin[0])/step),j=Math.round((s.z-origin[1])/step)
      const toe=flow[2*(Math.min(v-1,j)*u+Math.min(u-1,i))]
      const d=s.z-toe
      if(d<.31||d>3.1)continue
      const r=stream(seed,s.key,'sedge'),f=patch(s.x+3,s.z)
      const rank=r(),density=(f-.39)*1.59
      if(rank>density)continue
      const h=(.088+.267*r()**2)*(.48+f)
      for(let b=Math.max(0,j-2);b<=Math.min(v-1,j+2);b++)for(let a=Math.max(0,i-2);a<=Math.min(u-1,i+2);a++){
        const k=b*u+a
        const d2=(p[3*k]-s.x)**2+(p[3*k+2]-s.z)**2
        stain[k]=Math.max(stain[k],sat(1-d2/(.25+.75*h)**2))
      }
      if(rank<scale*density)tuft(s,r,h,1,.04+.24*r())
    }
    const colors=ground.colors.slice()
    for(let k=0;k<stain.length;k++)if(stain[k]){
      colors[3*k]*=1-.58*stain[k]
      colors[3*k+1]*=1-.29*stain[k]
      colors[3*k+2]*=1-.6*stain[k]
    }
    ground.colors=colors
  }
  return finish()
}

export function gorgeGrowth(sections,{seed,lod,material},grade){
  if(material==='sandstone')return null
  const alpine=material==='limestone'
  const {patch,scale,tuft,roots,finish,count}=groundCover(seed,'gate',lod,true)
  const rimSites=[],cuts=[0]
  for(const section of sections){
    const {bed,placements}=section
    const fall=placements.find(p=>p.id==='fall')?.collision
    // The bed is invariant. Along the wall, sample only the shared,
    // weathered lattice so that roots stay put when the rock refines.
    for(const ground of [false,true]){
      const sites=ground?growthSites(bed,{seed,spacing:.143,minUp:.44}):gorgeAnchors(section)
      for(const s of sites) {
        if(!ground&&s.normal[1]<.37)continue
        const {x,y,z}=s,h=y-grade*(z-2)
        if(!ground&&s.soil>.93&&h>4&&!alpine&&s.normal[1]>.61&&
          stream(seed,s.key,'canopy')()<.224&&!rimSites.some(v=>(v.x-x)**2+(v.z-z)**2<2.1**2))rimSites.push(s)
        if(h<.083||ground&&h>.36)continue
        const high=h>3.9
        const random=stream(seed,s.key,'ravine')
        const damp=patch(x+.3,z)*(.64+.81*s.cover+.37*s.wet)
        const rank=scale*(high?.123:ground?.38:.72)*(alpine?.27:1)
        if(random()>rank*damp*damp)continue
        if(ground&&fall&&x>fall.min[0]&&x<fall.max[0]&&z>fall.min[2]&&z<fall.max[2])continue
        const type=high?1:random()<(ground?.62:.6)?2:random()<.43?3:1
        const size=(type===2?.21:.082)+random()**1.6*(type===2?.57:.27)
        tuft(s,random,size*(ground?1.06:.92),type,.05)
        if(!ground&&!high&&random()<.12)roots(x,y,z,random)
      }
    }
    cuts.push(count())
  }
  const group=new T.Group(),herbs=finish()
  if(herbs){herbs.userData.cuts=cuts;group.add(herbs)}
  if(rimSites.length)group.add(woodland(seed,null,null,null,{},null,lod,rimSites))
  group.traverse(m=>m.layers.set(1))
  return group
}
