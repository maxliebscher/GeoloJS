import * as T from 'three/webgpu'
import {attribute,cameraViewMatrix,float,mix,normalWorldGeometry,positionWorld,smoothstep,texture,vec2,vec3,dFdx,dFdy,uniform} from 'three/tsl'
import {gravelMaps,gravelCoverage} from '../src/three.js'
import {RefinementWorker} from '../src/client.js'

// Keep one material tile per lithology for the lifetime of the example.
// The world seed changes the positions of individual surface stones.
const gravel=new Map()
export const grading=[.012,.052]
export function prepareAggregate(rock) {
  if(!gravel.has(rock)) {
    const job=new RefinementWorker(()=>new Worker(new URL('./bake-gravel.js',import.meta.url),{type:'module'}))
    gravel.set(rock,job.build({rock,grading}).then(data=>{
      const pair=gravelMaps(data)
      pair.map.anisotropy=pair.normalMap.anisotropy=4
      return pair
    }).catch(error=>{gravel.delete(rock);throw error}))
  }
  return gravel.get(rock)
}

// Stamp each footprint only when the piece actually touches the ground.
// Two penumbras approximate occlusion at the foot and below the outer lip.
function contactMap(objects,span) {
  function sheet() {
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=768
    return canvas.getContext('2d')
  }
  const stamp=sheet(),out=sheet(),side=stamp.canvas.width,scale=side/span
  stamp.setTransform(scale,0,0,scale,side/2,side/2)
  for(const {footprint,collision,supports} of objects??[]) {
    if(!supports.some(q=>q.base===null))continue
    const {min,max}=collision
    const x=(min[0]+max[0])*.5,z=(min[2]+max[2])*.5
    stamp.beginPath()
    for(const [a,b] of footprint)stamp.lineTo(x+(a-x)*.94,z+(b-z)*.94)
    stamp.closePath()
    stamp.fill()
  }
  out.fillStyle='white'
  out.fillRect(0,0,side,side)
  for(const [amount,blur] of [[.55,.28],[.83,.061]]) {
    out.globalAlpha=amount
    out.filter='blur('+Math.max(1,blur*scale)+'px)'
    out.drawImage(stamp.canvas,0,0)
  }
  const field=new T.CanvasTexture(out.canvas)
  field.flipY=false
  return field
}

// A 30 mm chip barely covers a texel in the broad shadow map. Stamp
// short-range occlusion around actual floor contacts in a finer mask.
function grainShadows(objects) {
  const w=2048,h=1024,pitch=w/18,bytes=new Uint8Array(w*h)
  for(const {collision:{min,max},supports} of objects??[]) {
    const q=supports.find(hit=>hit.base===null)
    if(!q||Math.max(max[0]-min[0],max[2]-min[2])>.42)continue
    const cx=(.39*(min[0]+max[0])+.22*q.x+9)*pitch,cz=(.39*(min[2]+max[2])+.22*q.z)*pitch
    const rx=pitch*(max[0]-min[0])*.77+.5,rz=pitch*(max[2]-min[2])*.77+.5
    for(let y=Math.max(0,Math.floor(cz-rz));y<Math.min(h,cz+rz);y++)for(let x=Math.max(0,Math.floor(cx-rx));x<Math.min(w,cx+rx);x++) {
      const r=((x+.5-cx)/rx)**2+((y+.5-cz)/rz)**2
      if(r<1)bytes[x+y*w]=Math.max(bytes[x+y*w],Math.round(255*(1-r)**1.39))
    }
  }
  const t=new T.DataTexture(bytes,w,h,T.RedFormat)
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
  return t
}

export function substrate(plan,view,result,weather,aggregate,stage=false) {
  const wild=view==='outcrop',field=view==='field'
  const span=wild?20:field?50:view==='cut'?16:10
  const shade=contactMap(result.objects,span)
  const mat=new T.MeshStandardNodeMaterial({roughness:.98})
  const p=positionWorld
  const grain=texture(weather,p.xz.mul(.86))
  const broad=texture(weather,p.xz.mul(.17))
  const light=texture(shade,p.xz.div(span).add(.5)).r
  let color=attribute('color','vec3')
  if(wild||field) {
    const grit=texture(weather,p.xz.mul(2.21)),sand=grit.b
    const value=grain.r.mul(.43).add(broad.r.mul(.37)).add(sand.mul(.20))
    color=color.mul(value.mul(1.35).add(.335))
    const loam=smoothstep(.35,.76,grain.r.mul(.36).add(broad.g.mul(.38)).add(grit.g.mul(.26)))
    color=color.mul(mix(vec3(.71,.75,.66),vec3(1.47,1.29,1.18),loam))
    if(stage) {
      // Hairline metre marks disappear before the pattern aliases.
      const grid=p.xz
      const w=dFdx(grid).abs().add(dFdy(grid).abs()).max(.0001)
      const dist=grid.add(.5).fract().sub(.5).abs()
      const stroke=smoothstep(w.mul(.28),w.mul(1.02),dist).oneMinus()
        .mul(smoothstep(.011,.079,w).oneMinus())
      const tick=stroke.x.max(stroke.y).mul(.052).add(stroke.x.mul(stroke.y).mul(.11))
      const tone=value.sub(.5).mul(.11).add(.95)
      color=(plan.rock==='gohrisch'?vec3(.103,.118,.128):vec3(.195,.229,.253)).mul(tone).mul(tick.add(1))
    }
    const relief=vec3(grain.g.sub(.5),0,grit.r.sub(.5)).mul(stage?.053:.46)
    mat.normalNode=cameraViewMatrix.transformDirection(normalWorldGeometry.add(relief).normalize())
    if(field) {
      const stubble=texture(weather,p.xz.mul(3.21).add(.21))
      const edge=light.oneMinus().mul(.89)
      color=mix(color,color.mul(vec3(.78,.55,.49)),edge)
      color=color.mul(stubble.g.mul(.63).add(.72))
    }
    if(wild) {
      // Break up the edge in metres and the individual gravel in millimetres.
      // No second strip mesh floating over the triangulated terrain.
      const distance=attribute('trailDistance','float')
      const {map,normalMap}=aggregate
      const edge=distance.add(broad.g.sub(.5).mul(.32)).add(grain.r.sub(.5).mul(.29)).add(sand.sub(.5).mul(.18))
      const path=stage?smoothstep(.48,.74,edge).oneMinus():smoothstep(.35,.8,edge).oneMinus()
      const uv=p.xz.div(map.userData.metresPerTile).add(broad.rg.sub(.5).mul(.037))
      const tint=uniform(new T.Vector3(1,1,1))
      mat.userData.gravelTint=tint
      const coarse=texture(map,uv).rgb.mul(tint)
      const slopes=texture(normalMap,uv).xy.mul(2).sub(1)
      const grit=coarse.mul(vec3(.59,.62,.65)).mul(value.mul(.92).add(.61))
      color=mix(color,grit,path.mul(stage?.84:1))
      const shore=smoothstep(-.21,.042,p.y.add(broad.r.sub(.5).mul(.125))).oneMinus()
      color=mix(color,grit.mul(.53),shore.mul(stage?.67:.85))
      // Sand and the smallest fragments collect along the base of the
      // overhang, fading out before they reach the surrounding study grid.
      let apron=float(0)
      if(plan.rock==='gohrisch') {
        const edge=p.x.abs().sub(plan.cliff.form==='alcove'?1.66:3.12)
          .max(p.z.sub(1.62)).max(p.z.negate().sub(1.27))
        apron=smoothstep(-.043,.58,edge.add(broad.r.sub(.5).mul(.74)).add(grain.r.sub(.5).mul(.531))).oneMinus()
        color=mix(color,grit.mul(vec3(.92,.878,.811)),apron.mul(.781))
      }
      const bed=path.max(shore).max(apron).add(grain.r.sub(.5).mul(.35)).clamp(0,1)
      const detail=vec3(slopes.x,0,slopes.y).mul(bed).mul(.94)
      mat.normalNode=cameraViewMatrix.transformDirection(normalWorldGeometry.add(relief).add(detail).normalize())
      if(result.fines.length) {
        const coverage=gravelCoverage(result.fines,{origin:[-9,0],span:[18,9],resolution:[512,256],rock:plan.rock})
        mat.addEventListener('dispose',()=>coverage.dispose())
        const fraction=texture(coverage,p.xz.add(vec2(9,0)).div(vec2(18,9))).r
        color=mix(color,coarse.mul(.91),fraction)
      }
      const water=smoothstep(-.097,.094,p.y).oneMinus()
      color=color.mul(water.mul(-.38).add(1))
      const shadows=grainShadows(result.objects)
      mat.addEventListener('dispose',()=>shadows.dispose())
      color=color.mul(texture(shadows,p.xz.add(vec2(9,0)).div(vec2(18,9))).r.mul(-.82).add(1))
      mat.roughnessNode=mix(float(.97),float(.48),water)
    }
  } else {
    color=color.mul(broad.r.mul(.13).add(.925)).mul(grain.b.mul(.054).add(.973))
  }
  mat.colorNode=color.mul(light.mul(.72).add(.28))
  mat.aoNode=light.mul(.61).add(.39)
  mat.addEventListener('dispose',()=>shade.dispose())
  return mat
}
