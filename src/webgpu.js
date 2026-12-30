import {MeshStandardNodeMaterial,DataTexture,RepeatWrapping,LinearMipmapLinearFilter,LinearFilter} from 'three/webgpu'
import {grainAxes,limestoneBeds} from './rock-space.js'
import {mx_noise_float,vec2,vec3,vec4,texture,positionWorld,normalWorldGeometry,cameraPosition,cameraViewMatrix,attribute,mix,smoothstep,float,dFdx,dFdy} from 'three/tsl'
import {lithologies} from './geology.js'
import {spallBeds} from './gohrisch.js'
import {fractureData} from './fracture-data.js'
import {fractureRelief} from './fracture-relief.js'
import {weatherData} from './weather.js'
import {laminaData} from './laminae.js'
import {sandstonePores} from './sandstone-pores.js'

export function weatherTexture(size=512,seed=357) {
  return periodic(weatherData(size,seed),size)
}

export function fractureTexture(size=768,seed=157) {
  return periodic(fractureData(size,seed),size)
}

export function laminaTexture(size=768,seed=421) {
  return periodic(laminaData(size,seed),size)
}

export function sandstonePoreTexture(size=512,seed=217) {
  const map=periodic(sandstonePores(size,seed),size)
  map.userData.sandstoneRims=true
  return map
}

// Pair the data maps without a copy. Both are linear and share metric UVs.
export function surfaceMaps({type,size,tile,albedo,normalRoughness}) {
  if(!(Number.isFinite(tile)&&tile>0&&Number.isInteger(size)&&size>0)||
    ![albedo,normalRoughness].every(a=>a instanceof Uint8Array&&a.length===size*size*4))
    throw RangeError('Expected two square RGBA surface maps and a positive tile size')
  const map=periodic(albedo,size),packed=periodic(normalRoughness,size)
  map.anisotropy=packed.anisotropy=4
  map.userData.metresPerTile=packed.userData.metresPerTile=tile
  return {type,map,normalRoughness:packed,tile}
}

function periodic(bytes,size) {
  const field=new DataTexture(bytes,size,size)
  field.wrapS=field.wrapT=RepeatWrapping
  field.generateMipmaps=true
  field.minFilter=LinearMipmapLinearFilter
  field.magFilter=LinearFilter
  field.needsUpdate=true
  return field
}

function frame(p) {
  const u=dFdx(p).normalize(),n=u.cross(dFdy(p)).normalize()
  return [u,n.cross(u),n]
}
function rotate(v,from,to) {
  return to[0].mul(from[0].dot(v)).add(to[1].mul(from[1].dot(v))).add(to[2].mul(from[2].dot(v)))
}

// Three offset samples on a triangular lattice. The normal and erosion
// height share every offset, barycentric weight and pre-offset mip gradient.
function rockDetail(uv,material) {
  const sample=(t,du,dv)=>{
    const fetch=map=>du?texture(map,t).grad(du,dv):texture(map,t)
    if(material.normalHeight)return fetch(material.normalHeight)
    return vec4(fetch(material.normalMap).xy,fetch(material.heightMap).r,0)
  }
  if(!material.stochastic)return sample(uv)
  const p=vec2(uv.x.sub(uv.y.mul(.57735027)),uv.y.mul(1.15470054)).mul(1.35)
  const f=p.fract(),upper=f.x.add(f.y).floor()
  const origin=p.floor().add(upper),dir=upper.mul(-2).add(1)
  const w=f.sub(upper).abs()
  const a=vec3(w.x.add(w.y).oneMinus().max(0),w.x,w.y).pow(3.1)
  const weights=a.div(a.x.add(a.y).add(a.z))
  const du=dFdx(uv),dv=dFdy(uv)
  const patch=id=>{
    const h=id.mul(vec2(.4117,.3617)).add(id.yx.mul(vec2(.2561,.1203))).fract()
    const offset=h.add(2.73).mul(h.yx.add(6.39)).fract()
    return sample(uv.add(offset),du,dv)
  }
  return patch(origin).mul(weights.x)
    .add(patch(origin.add(vec2(dir,0))).mul(weights.y))
    .add(patch(origin.add(vec2(0,dir))).mul(weights.z))
}

// Same graph for WebGPU and Three's WebGL 2 fallback. Maps are caller-owned.
export function stoneMaterial(rock,{
  surface,map,normalMap,roughnessMap,normalRoughness,tile,strength=.87,weather,erosion,laminae,fractures,formation='wall',faceScan=false,
  waterline=null,waterDistance=null,waterStage=0,moss=0,debug,occlusion=false,sourceCoordinates=false,joints=false,beddingDip
}={}) {
  if(typeof rock!=='string'||!Object.hasOwn(lithologies,rock))throw RangeError('Unknown rock '+rock)
  if(tile===undefined)tile=surface?.tile??lithologies[rock].tile
  const finiteFloat=value=>Number.isFinite(value)&&Number.isFinite(Math.fround(value))
  if(!(finiteFloat(tile)&&tile>0))throw RangeError('tile must be positive and fit within the finite Float32 range')
  if(!finiteFloat(strength))throw RangeError('strength must fit within the finite Float32 range')
  if(waterline!==null&&!finiteFloat(waterline))throw RangeError('waterline must be finite or null')
  if(typeof waterStage==='number'&&!finiteFloat(waterStage))throw RangeError('waterStage must be a finite Float32 value or a node')
  if(!Number.isFinite(moss)||moss<0||moss>1)throw RangeError('moss must range from 0 to 1')
  if(erosion){
    const repeat=erosion.tile??1,erosionStrength=erosion.strength??1
    if(!(finiteFloat(repeat)&&repeat>0))throw RangeError('erosion.tile must be positive and fit within the finite Float32 range')
    if(!finiteFloat(erosionStrength))throw RangeError('erosion.strength must fit within the finite Float32 range')
  }
  const mat=new MeshStandardNodeMaterial()
  if(surface){
    if(!(Number.isFinite(tile)&&tile>0))throw RangeError('Choose a positive surface tile size in metres')
    map=surface.map
    normalRoughness=surface.normalRoughness
  }
  const world=positionWorld,n=normalWorldGeometry.normalize()
  const p=sourceCoordinates?attribute('rockPosition','vec3'):world
  const stoneFrame=sourceCoordinates?frame(p):null,worldFrame=sourceCoordinates?frame(world):null
  const stoneNormal=sourceCoordinates?rotate(n,worldFrame,stoneFrame):n
  if(beddingDip&&(!Array.isArray(beddingDip)||beddingDip.length!==2||!beddingDip.every(finiteFloat)))
    throw RangeError('beddingDip must contain two finite slopes')
  const h=beddingDip?p.y.sub(p.x.mul(beddingDip[0])).sub(p.z.mul(beddingDip[1])):p.y.sub(p.x.mul(.085)).add(p.z.mul(.04))
    .add(p.x.mul(.82).add(p.z.mul(.63)).sin().mul(.035))
    .add(p.x.mul(2.4).sub(p.z.mul(.71)).sin().mul(.011))
  const bedding=h.add(h.mul(3.1).add(p.x.mul(.79)).add(p.z.mul(.66)).sin().mul(.022))
    .add(p.x.mul(2.2).add(p.z.mul(1.41)).sin().mul(.014))
  const elbe=!surface&&rock==='gohrisch'
  // Bank and moisture read one signed height above the water. A stage node
  // raises or lowers a whole stream without touching the geometry.
  const above=waterDistance?(waterDistance===true?attribute('waterDistance','float'):waterDistance).sub(waterStage):
    waterline===null?null:world.y.sub(waterline)
  const y=elbe?p.y.sub(p.x.mul(.045)).add(p.z.mul(.023))
    .add(p.x.mul(1.7).sub(p.z.mul(.51)).sin().mul(.037))
    .add(p.x.mul(3.9).add(p.z.mul(.93)).sin().mul(.011)):rock==='sandstone'||beddingDip?bedding:p.y
  // Keep the original metric on detached pieces in bedded studies.
  // Keep the third coordinate on horizontal exposures. Collapsing
  // strike and depth to one coordinate stretches a seam over the shelf.
  const q=beddingDip?p:surface?p.add(p.yzx.mul(1.37).add(p.zxy.mul(.81)).sin().mul(vec3(.087,.043,.071))):null
  const coords=q?[q.zy.div(tile),q.xz.div(tile),q.xy.div(tile)]:
    [vec3(p.z,y,p.x).xy.div(tile),p.xz.div(tile),vec3(p.x,y,p.z).xy.div(tile)]
  const powers=stoneNormal.abs().pow(elbe?3.2:4),w=powers.div(powers.dot(vec3(1)))
  const blend=(a,b,c)=>a.mul(w.x).add(b.mul(w.y)).add(c.mul(w.z))
  const sample=m=>coords.map(uv=>texture(m,uv))
  const age=occlusion?attribute('rockExposure','float'):float(1)
  let color=attribute('color','vec3')
  const baseColor=color
  if(surface) {
    // Replace the parent hue but keep large-scale differences in exposure
    // and mineral concentration carried by vertex colours.
    const relative=color.div(vec3(...lithologies[rock].color)).dot(vec3(.32,.54,.14))
    const base=blend(...sample(map)).rgb
    // Varnish is a coating. A new fracture exposes buff sandstone.
    const finish=surface.type==='varnish'?mix(vec3(.39,.177,.084),base,smoothstep(.02,.74,age)):base
    color=finish.mul(relative.clamp(.35,1.9).mul(.59).add(.41))
  }else if(map) {
    const albedo=blend(...sample(map)).rgb
    // The optional face scan is a dark iron-rich stone. Normalize channels
    // against its mean in linear space before reapplying local iron content.
    const modulation=elbe&&faceScan?vec3(albedo.r.mul(5.58).add(.368).clamp(.43,1.62)):
      faceScan?albedo.mul(vec3(4.77,8.48,11.67)).add(vec3(.396,.476,.58)).clamp(.32,2.12):rock==='sandstone'?
      mix(vec3(albedo.r.mul(1.25).add(.43)),albedo.mul(1.82).add(.36),.37):
      rock==='granite'?albedo.mul(1.61).add(.37):rock==='basalt'?vec3(albedo.g.mul(.9).add(.62)):
      rock==='concretion'||rock==='badland'||rock==='karst'||rock==='tufa'?vec3(albedo.g.mul(1.24).add(.49)):albedo.mul(2.18).add(.17)
    color=color.mul(modulation)
  }
  const visibility=occlusion?attribute('visibility','float'):float(1)
  // Gohrisch reads its finish from the form itself: bed tops, the roofs
  // of overhanging beds, and openness with the sky-facing term divided out.
  const up=stoneNormal.y
  const roof=elbe?smoothstep(.08,.6,up.negate()):null
  const tread=elbe?smoothstep(.34,.86,up):null
  const open=!elbe?null:occlusion?visibility.div(n.y.mul(.5).add(.5).max(.15)).min(1):float(.72)
  // Only tangent X and Y enter the perturbation. With packed maps the
  // third channel carries the scalar at the same UV and mip level.
  const normalSamples=normalRoughness||normalMap?sample(normalRoughness??normalMap):null
  const roughness=normalRoughness?blend(...normalSamples).b:roughnessMap?blend(...sample(roughnessMap)).g:null
  let rough=surface?roughness:roughness?roughness.mul(.4).add(.53):float(.86)
  if(surface?.type==='varnish')rough=mix(float(.92),rough,smoothstep(.02,.74,age))
  let wet=float(0),matte=float(0),crust=float(0),variation=float(.5),bump=vec3(0)
  let exposed=float(0),poresNormal=vec3(0),freshRim=float(0),pocket=float(0),scarred=float(0)
  let fissure=float(0),seep=float(0)
  if(joints&&rock!=='granite') {
    const trace=attribute('jointTrace','vec2')
    const etch=weather?texture(weather,vec2(p.x.add(p.z.mul(.37)),y).mul(1.34)).r:float(.5)
    const offset=trace.x.add(etch.sub(.5).mul(.023))
    const radius=trace.y.mul(.0059).add(.0007)
    const pixel=dFdx(trace.x).abs().add(dFdy(trace.x).abs()).max(.0003)
    // Integrate a subpixel hairline over the local pixel footprint.
    const edge=radius.add(pixel.mul(.53))
    const coverage=smoothstep(radius.sub(pixel.mul(.53)),edge,offset.abs()).oneMinus()
    fissure=coverage.mul(trace.y).mul(radius.mul(2).div(pixel).min(1)).mul(age.mul(.64).add(.36))
    seep=smoothstep(.011,.102,offset.abs()).oneMinus().mul(trace.y).mul(age)
    if(elbe) {
      // Iron hydroxide soaks a few centimetres into the joint walls. The
      // lining narrows and fades with the aperture towards the joint tip.
      // The crack itself is a broken brown shadow, not an inked line.
      const reach=trace.y.mul(.105).add(.02).mul(etch.mul(.9).add(.55))
      const lining=smoothstep(reach.mul(.15),reach,offset.abs()).oneMinus()
        .mul(smoothstep(.07,.6,trace.y)).mul(etch.mul(.9).add(.36).min(1)).mul(age)
      color=color.mul(mix(vec3(1),vec3(1.33,.85,.56),lining.mul(.62)))
        .mul(mix(vec3(1),vec3(.66,.55,.47),fissure.mul(etch.mul(1.5).sub(.18).clamp(0,1))))
    } else {
      const margin=smoothstep(.003,.012,offset.abs()).mul(smoothstep(.012,.036,offset.abs()).oneMinus()).mul(trace.y)
      color=color.mul(vec3(.33,.51,.64).mul(margin).add(1))
      color=color.mul(fissure.mul(-.94).add(1)).mul(seep.mul(-.49).add(1))
    }
  }
  if(erosion) {
    const repeat=erosion.tile??1
    // Surface erosion has its own metric scale. Use undistorted rock space
    // across bedding boundaries, with a slow spatial warp to suppress tiling.
    const q=p.add(p.yzx.mul(2.07).add(p.zxy.mul(.97)).sin().mul(elbe?vec3(.096,.028,.072):.058))
    const uv=[q.zy.div(repeat),q.xz.div(repeat),q.xy.div(repeat)]
    const samples=uv.map(t=>rockDetail(t,erosion))
    const detail=blend(...samples)
    const depth=detail.z
    const pit=smoothstep(.15,.43,depth).oneMinus()
    if(elbe&&erosion.normalHeight?.userData?.sandstoneRims) {
      freshRim=detail.a
      pocket=pit
      scarred=smoothstep(.31,.5,depth).oneMinus()
    }
    exposed=age.mul(.56).add(.19).mul(erosion.strength??1)
    // Granular loss is strongest out of the rain. Open, case-hardened
    // crust keeps a tighter surface than a recess or the back of a roof.
    if(elbe)exposed=exposed.mul(open.oneMinus().mul(.8).add(roof.mul(.16)).add(.66).min(1.2))
    const [a,b,c]=samples.map(t=>t.xy.mul(2).sub(1))
    poresNormal=blend(vec3(0,a.y,a.x),vec3(b.x,0,b.y),vec3(c.x,c.y,0))
    const wear=elbe?depth.sub(.51).mul(1.15).sub(pit.mul(.2)).clamp(-.68,.5):
      depth.sub(.51).mul(.44).sub(pit.mul(.4))
    color=color.mul(wear.mul(exposed).add(1))
  }
  if(weather) {
    // Independent horizontal and dip coordinates prevent the virtual
    // sediment from shearing when a wall turns through a fracture.
    const weatherAt=(uv)=>texture(weather,uv)
    const project=(scale,aspect=1)=>blend(...coords.map((uv,i)=>
      weatherAt(uv.mul(vec2(scale,i===1?scale:scale*aspect)))))
    const large=beddingDip?project(.21):weatherAt(vec2(p.x.add(p.z.mul(.57)),p.y.mul(.57).add(p.z.mul(.37))).mul(.157))
    const medium=blend(...coords.map(uv=>weatherAt(uv.mul(.57))))
    const small=blend(...coords.map(uv=>weatherAt(uv.mul(2.81))))
    variation=medium.r.mul(.43).add(large.r.mul(.37)).add(small.r.mul(.20))
    const pores=small.b.sub(.5)
    const spalls=smoothstep(.55,.74,medium.g.add(pores.mul(.2)))
    // Sampled slopes stay stable across 2x2 pixel quads at grazing angles.
    // Differencing high-frequency heights in screen space leaves a grid.
    bump=vec3(medium.g,medium.r,small.r).sub(.5).mul(.17)
    const runoff=beddingDip?project(.38,.47).r:weatherAt(vec2(world.x.add(world.z.mul(.65)).mul(.46),world.y.mul(.048))).r
    const film=runoff.mul(.56).add(large.r.mul(.31)).add(medium.r.mul(.13))
    const streak=smoothstep(.51,.76,film.add(seep.mul(.14))).mul(n.y.abs().oneMinus()).mul(age)
    color=color.mul(variation.mul(elbe?.42:.58).add(elbe?.82:.77)).mul(streak.mul(elbe?-.2:-.36).add(1))
    color=color.mul(pores.mul(elbe?.2:.32).add(1)).mul(spalls.mul(elbe?-.1:-.175).add(1))

    if(!surface&&rock==='sandstone') {
      const strike=p.x.add(p.z.mul(.6))
      const ledge=formation==='shelf'
      const tor=formation==='pillar'
      const weathering=age.mul(.81).add(.075)
      // The pale bar is thickest at the toe and thins down-dip. Its base
      // cuts diagonally across the ferruginous cross-bed sets above it.
      const u=p.x.add(p.z.mul(.46))
      const level=y.sub(u.mul(.82).add(.65).sin().mul(ledge?.114:.048))
        .add(large.r.sub(.5).mul(.039)).add(small.g.sub(.5).mul(.011))
      const band=y.add(y.mul(1.91).add(u.mul(.71)).sin().mul(ledge?.126:.061))
        .sub(p.x.mul(ledge?.057:.018)).add(medium.r.sub(.5).mul(.036))
      const patch=smoothstep(.235,.71,large.g.mul(.59).add(variation.mul(.41)))
      const crest=level.sub(u.mul(.64).sin().mul(.105))
      const bar=ledge?smoothstep(.435,.894,crest.add(u.mul(.081)).sub(pores.mul(.059))).oneMinus():
        smoothstep(.032,.225,crest.sub(2.61).abs().add(medium.r.sub(.5).mul(.16))).oneMinus().mul(patch)
      const facing=stoneNormal.y.abs().oneMinus().clamp(0,1)
      const crossUV=vec2(strike.mul(.324).add(y.mul(.039)),band.mul(.648))
      const record=!laminae?null:beddingDip?blend(...coords.map((uv,i)=>
        texture(laminae,i===1?uv.mul(.48):uv.mul(vec2(.39,.78))))):texture(laminae,crossUV)
      const silt=record?record.b:weatherAt(crossUV).a
      const lightGrains=record?record.r:silt.mul(.5)
      const iron=record?record.g:silt.oneMinus().mul(.4)
      const strata=patch.mul(.53).add(ledge?1.09:tor?.45:.74).mul(facing.mul(.65).add(.35))
      const relief=record?record.a.sub(.5):silt.sub(.5)
      const bleached=lightGrains.mul(strata).add(bar.mul(ledge?.92:.37)).mul(.94)
        .add(small.g.sub(.5).mul(.12)).clamp(0,1)
      const ferric=iron.mul(strata).mul(1.27).clamp(0,1)
      const fleck=smoothstep(.62,.85,small.b.add(small.g.sub(.49).mul(.28)))
      const patchy=smoothstep(.295,.68,film.add(pores.mul(.112)).add(seep.mul(.077)))
      const blackening=smoothstep(.51,.76,film.add(large.r.sub(.5).mul(.21)).add(spalls.mul(.061)))
        .mul(facing).mul(weathering)
      color=color.mul(vec3(1.01,1.003,.94))
      const quartz=color.mul(vec3(1.26,1.94,2.32)).add(vec3(.085,.07,.049))
      color=mix(color,quartz,bleached)
      color=mix(color,color.mul(vec3(.76,.415,.194)),ferric.mul(.87))
      color=color.mul(silt.sub(.48).mul(strata).mul(.81).add(1))
      color=color.mul(fleck.mul(-.29).add(1))
      color=mix(color,color.mul(vec3(.53,.758,.97)),patchy.mul(weathering).mul(tor?.32:.61))
      color=mix(color,color.mul(vec3(.38,.47,.54)),blackening.mul(.68))
      // Salt and iron move along the open pores at inclined contacts.
      // The pale rind ends in a dark, broken lip where it has flaked off.
      const rind=large.r.mul(.43).add(medium.g.mul(.38)).add(small.r.mul(.19))
        .add(fleck.mul(.036)).add(pores.mul(.061)).sub(silt.sub(.5).mul(.087))
        .add(level.mul(8.27).sin().mul(.047)).add(seep.mul(.069))
      const veil=smoothstep(.555,.638,rind).mul(weathering).mul(tor?.49:.93)
      const rim=smoothstep(.548,.566,rind).mul(smoothstep(.566,.584,rind).oneMinus()).mul(weathering)
      const ash=color.mul(vec3(.74,1.23,1.53)).add(vec3(.079,.094,.107))
      color=mix(color,ash,veil).mul(rim.mul(-.17).add(1))
      const line=level.sub(band.mul(.18)).add(medium.r.sub(.5).mul(.021))
      const seam=smoothstep(.016,.047,line.sub(ledge?.41:1.021).abs()).oneMinus().mul(patch)
      color=mix(color,color.mul(vec3(1.39,1.71,1.94)),seam)
      bump=bump.add(vec3(-.085,1,.04).mul(relief).mul(strata).mul(.93))
    }
    if(elbe) {
      // Grey-black case hardening survives on open, convex crust. Rain
      // strips bed tops and noses to pale ash and the roofs of overhanging
      // beds keep a grey film. Iron stays in the joints and the chamber.
      const ledges=formation!=='alcove'
      const mature=age.mul(1.18).clamp(0,1)
      const cliffFace=smoothstep(.22,.85,up.abs()).oneMinus()
      // Occlusion is baked per vertex. Wide ramps and a grain-scale jitter
      // keep its masks from tracing the triangles of a coarse mesh.
      const air=open.add(medium.g.sub(.45).mul(.2))
      const shelter=smoothstep(.45,.97,air).oneMinus()
      const nose=smoothstep(.4,1,air).mul(roof.oneMinus())
      const drift=medium.r.sub(.5).mul(.093).add(small.r.sub(.5).mul(.041))
      const h=y.add(drift).add(large.g.sub(.5).mul(.11))
      const throat=ledges?h:h.sub(p.x.mul(.82)).add(p.x.mul(p.x).mul(.119)).sub(1.19)
      const channel=smoothstep(.017,.197,throat.sub(1.35).abs()).oneMinus()
      const recess=ledges?smoothstep(.018,.138,h.sub(1.03).abs()).oneMinus()
        .max(smoothstep(.035,.197,h.sub(.598).abs()).oneMinus()):float(0)
      const roughPatch=medium.g.mul(.47).add(small.r.mul(.26)).add(small.g.mul(.27))
      const breakUp=roughPatch.sub(.5).mul(.3).add(pores.mul(.07)).sub(freshRim.mul(.04))
      // The dry left cheek sheds its dark rind in scales. In the
      // sheltered interior iron stains the exposed sand and the breaks
      // in the crust. All masks follow the stone through a rigid move.
      const cheek=ledges?float(0):smoothstep(-1.18,-.21,p.x.add(drift.mul(1.8))).oneMinus()
        .mul(smoothstep(.36,1.93,h)).mul(smoothstep(.26,.86,p.z))
      const sheltered=ledges?float(0):smoothstep(.15,.98,p.z).oneMinus()
        .mul(smoothstep(.31,.9,h)).mul(smoothstep(2.17,2.88,h).oneMinus())
      const capRock=ledges?float(0):smoothstep(-.46,1.05,p.x.add(drift))
        .mul(smoothstep(1.21,2.95,h)).mul(sheltered.oneMinus())
      // Below the roof of a resistant bed the crust comes away in short
      // runs. Shelter on a riser finds the place. The bed levels of the
      // geometry only bias what normals and occlusion find, and a slow
      // patch field breaks the run into separate lengths of fresh sand.
      const hung=spallBeds[ledges?'wall':'alcove'].map(b=>smoothstep(b-.34,b-.12,h).mul(smoothstep(b-.03,b+.07,h).oneMinus()))
        .reduce((a,b)=>a.max(b))
      const bound=ledges?hung:hung.mul(smoothstep(-.74,-.36,p.x).oneMinus())
      const lost=smoothstep(.1,.55,shelter.mul(cliffFace).mul(bound.mul(.75).add(.25)))
        .mul(smoothstep(.43,.58,medium.r.mul(.6).add(large.g.mul(.4)).add(scarred.mul(.07)))).mul(mature)
      const fresh=lost.mul(scarred.mul(.62).add(.38))
      const grime=film.mul(.36).add(large.r.mul(.34)).add(medium.r.mul(.3)).sub(.5)
      const soot=grime.mul(.74).add(breakUp).add(seep.mul(.05))
        .add(roof.mul(.2)).sub(tread.mul(.17)).sub(nose.mul(.06)).sub(shelter.mul(roof.oneMinus()).mul(.08))
        .add(channel.mul(ledges?.1:.12)).add(recess.mul(.05))
        .sub(cheek.mul(.25)).sub(sheltered.mul(.09)).add(capRock.mul(.27)).sub(lost.mul(.2))
        .add(ledges?.59:.57)
      const skin=smoothstep(.43,.65,soot).mul(mature)
      // Roofs keep a neutral grey film. Blue-black belongs to the hardened
      // shoulder of the tor and to open faces of the wall. Rind that has
      // thinned without breaking away is a cool mineral grey.
      const dark=mix(vec3(.34,.325,.315),vec3(.2,.226,.268),ledges?roof.oneMinus().mul(.6).add(.1):capRock.mul(.55).add(.35))
        .mul(variation.mul(.5).add(.75))
      const shell=vec3(.61,.67,.77).mul(medium.r.mul(.38).add(.81))
      const bare=vec3(1.5,1.4,1.22)
      const worn=mix(bare,mix(shell,dark,skin),mature)
      const wash=nose.mul(ledges?.5:.34).add(tread.mul(.22)).sub(grime.mul(1.7)).add(breakUp.mul(1.1)).sub(roof.mul(.5))
        .add(ledges?smoothstep(.056,.2,h.sub(1.25).abs()).oneMinus().mul(.1):cheek.mul(.14).sub(capRock.mul(.4))).add(.15)
      const bleach=smoothstep(.46,.92,wash).mul(skin.mul(-.88).add(1)).mul(mature)
      const rust=smoothstep(.418,.587,medium.g.mul(.78).add(large.r.mul(.22)).add(pores.mul(.14)))
        .mul(smoothstep(.014,.128,h.sub(.704).abs()).oneMinus().mul(ledges?.22:.03)
          .max(seep.mul(.3)).max(sheltered.mul(.38))).mul(mature)
      const quartz=smoothstep(.62,.85,small.b.add(spalls.mul(.145))).mul(bleach.add(.19))
      const record=weatherAt(vec2(p.x.add(p.z.mul(.67)).mul(.27),h.mul(.526))).a
      const bedding=record.sub(.5).mul(ledges?.44:.3).mul(cliffFace)
      const speckle=small.b.sub(.49).mul(.5).add(small.g.sub(.5).mul(.2))
      const cap=ledges?float(0):smoothstep(2.4,3.5,h).mul(smoothstep(-1.38,.67,p.x).oneMinus())
      // Sand swept from the face lies pale on the flared foot, in patches
      // between the grime that the same runoff leaves behind.
      const foot=(ledges?smoothstep(.03,1.17,h).oneMinus().mul(tread.mul(.3).add(.62)):
        smoothstep(.33,1.04,h).oneMinus().mul(smoothstep(1.15,1.8,p.z)).mul(tread.mul(.2).add(.52)))
        .mul(grime.mul(-1.6).add(.62).clamp(.2,1))
      // Stripped stone is ash grey. Only the dry chamber keeps a warm cast.
      const crownWash=mix(vec3(1),vec3(1.22,1.22,1.2),cap.max(cheek.mul(.54))
        .max(shelter.mul(roof.oneMinus()).mul(ledges?.3:.5)).mul(mature))
        .mul(mix(vec3(1),vec3(1.36,1.06,.8),sheltered.mul(.62).mul(mature)))
      const tone=mix(mix(mix(worn,vec3(1.7,1.8,1.94),bleach),vec3(1.58,1.66,1.74),foot),vec3(2.02,1.9,1.62),fresh)
      color=color.mul(tone).mul(crownWash)
        .mul(mix(vec3(1),vec3(1.28,.74,.4),rust)).mul(roof.mul(mature).mul(-.12).add(1))
        .mul(quartz.mul(.3).add(1)).mul(bedding.add(1)).mul(speckle.add(1))
      // Alpha stores the broken perimeter in the same mip chain as
      // height and slope. This keeps small chips from flashing at distance.
      // Pale lips only show where crust has recently come away.
      const flaking=smoothstep(.322,.635,roughPatch.add(cheek.mul(.22)).add(sheltered.mul(.18))
        .add(shelter.mul(.14)).add(lost.mul(.3))).mul(mature)
      const rim=freshRim.mul(flaking).mul(smoothstep(.417,.676,small.r.add(pores.mul(.21))))
        .mul(lost.mul(.5).add(shelter.mul(.2)).add(.22))
      color=mix(color,color.mul(vec3(1.28,1.24,1.14)).add(vec3(.016,.015,.012)),rim)
      color=color.mul(pocket.mul(flaking).mul(fresh.oneMinus()).mul(-.2).add(1))
      const ironFront=smoothstep(.423,.535,roughPatch.add(pocket.mul(.175)))
        .mul(smoothstep(.53,.63,soot).oneMinus()).mul(1.12).clamp(0,1)
        .mul(mature).mul(seep.mul(.6).max(sheltered.mul(.48)).max(recess.mul(.14)).max(lost.mul(.1)))
      color=mix(color,color.mul(vec3(1.36,1,.8)),ironFront)
      // A thin algal film dapples damp stone out of sun and rain: open
      // shelter and the foot of a face, never a roof, the dry chamber or
      // freshly stripped sand.
      const damp=shelter.mul(.7).add(smoothstep(.25,1.5,h).oneMinus().mul(.45)).min(1)
        .mul(sheltered.oneMinus()).mul(roof.oneMinus()).mul(cliffFace.mul(.6).add(.4))
      const algae=smoothstep(.56,.72,large.g.mul(.42).add(medium.r.mul(.3)).add(small.g.mul(.28)).add(damp.mul(.08)))
        .mul(damp).mul(mature).mul(fresh.oneMinus()).mul(bleach.mul(-.6).add(1))
      color=mix(color,color.mul(vec3(.8,.97,.58)).add(vec3(.005,.008,.001)),algae.mul(.7))
      poresNormal=poresNormal.mul(flaking.mul(.63).add(.86))
      // Fine interbeds weather back only where the crust is already
      // open. The lamina record is aperiodic, so no two partings repeat.
      if(ledges){
        const parting=smoothstep(.61,.8,record.add(medium.g.sub(.5).mul(.3))).mul(cliffFace).mul(mature)
          .mul(skin.oneMinus().mul(.6).add(lost).min(1)).mul(smoothstep(.34,.59,roughPatch))
        color=color.mul(vec3(.2,.22,.25).mul(parting).oneMinus())
        bump=bump.add(vec3(-.045,1,.023).mul(parting).mul(.3))
      }
      rough=rough.add(.123).sub(skin.mul(.076))
      bump=bump.add(vec3(-.045,1,.023).mul(bedding).mul(.86))
        .add(vec3(small.g,small.b,small.r).sub(.5).mul(.3))
    }
    if(!surface&&rock==='granite') {
      // Separate centimetre-scale oxidation from feldspar and dark mica.
      // Mipmapped crystal noise keeps distant corestones free of speckle.
      const minerals=blend(...coords.map(uv=>weatherAt(uv.mul(1.09))))
      const quartz=smoothstep(.64,.84,minerals.b.add(pores.mul(.23)))
      const mica=smoothstep(.63,.82,small.b.add(minerals.g.sub(.5).mul(.39)))
      const veins=smoothstep(.487,.506,medium.r).mul(smoothstep(.515,.54,medium.r).oneMinus())
      const quartzVein=veins.mul(smoothstep(.52,.67,large.g))
      const rust=smoothstep(.53,.71,variation.add(large.g.sub(.5).mul(.29)))
      color=mix(color,color.mul(vec3(1.19,.87,.61)),rust)
      color=color.mul(mica.mul(-.65).add(1)).add(vec3(.21,.195,.179).mul(quartz)).add(vec3(.11,.105,.094).mul(quartzVein))
      rough=rough.sub(quartz.mul(.175)).sub(mica.mul(.086))
      if(formation==='rocheMoutonnee'){
        // Long, intermittent scratches follow the former ice flow. Only
        // upward, abraded faces take a polish. The lee stays rough.
        const track=p.z.add(large.r.mul(.093)).add(p.x.mul(.027))
        const scuff=weatherAt(vec2(p.x.mul(.062),track.mul(1.73)))
        const polish=smoothstep(.35,.91,stoneNormal.y).mul(smoothstep(1.13,3.8,p.x).oneMinus())
        const line=scuff.r.sub(.5).mul(polish)
        const scratch=smoothstep(.593,.757,scuff.r.add(medium.g.sub(.5).mul(.18))).mul(polish)
        color=color.mul(line.mul(.48).add(1)).add(vec3(.108,.113,.108).mul(scratch))
        bump=bump.add(vec3(0,0,1).mul(line.mul(.53))).mul(polish.mul(-.53).add(1))
        rough=mix(rough,float(.37),polish)
      }
    }
    if(!surface&&rock==='limestone') {
      const veins=beddingDip?project(.58,1.36).a:weatherAt(vec2(p.x.add(p.z.mul(.69)).mul(.46),bedding.mul(.561).add(medium.r.mul(.025)))).a
      const seams=smoothstep(.57,.76,veins.add(small.g.sub(.5).mul(.32))).mul(smoothstep(.24,.57,large.r))
      const soot=smoothstep(.44,.67,film.add(pores.mul(.135))).mul(age)
      color=color.mul(seams.mul(-.27).add(1)).mul(soot.mul(-.36).add(1))
      const oxidation=smoothstep(.56,.74,large.g.mul(.61).add(medium.r.mul(.39)))
      color=mix(color,color.mul(vec3(.98,.74,.57)),oxidation)
      bump=bump.add(vec3(-.085,1,.04).mul(veins.sub(.5).mul(.24)))
    }
    if(!surface&&rock==='basalt') {
      // Each advance of a cooling crack leaves one band across the face.
      // Fade the bands before they fall below the size of a pixel.
      const side=smoothstep(.45,.85,stoneNormal.y.abs()).oneMinus()
      const beat=p.y.add(medium.r.sub(.5).mul(.11)).add(large.r.sub(.5).mul(.21)).mul(2*Math.PI/.105)
      const near=smoothstep(.012,.034,dFdx(p.y).abs().add(dFdy(p.y).abs())).oneMinus()
      const chisel=side.mul(near).mul(smoothstep(.36,.68,medium.g.mul(.6).add(large.g.mul(.4))))
      const fronts=chisel.mul(smoothstep(.42,.69,large.r.add(medium.g.sub(.5).mul(.6))))
      color=color.mul(beat.sin().mul(fronts).mul(.068).add(1))
      bump=bump.add(vec3(0,1,0).mul(beat.cos()).mul(fronts).mul(.091))
      // Local cooling coordinates turn with each drum. Mineral stains
      // stop at the column edge, even where two shafts meet at an angle.
      const iron=smoothstep(.515,.713,medium.b.mul(.34).add(large.g.mul(.4)).add(small.g.mul(.26)))
      const stain=smoothstep(.407,.697,film.add(large.b.sub(.5).mul(.61))).mul(iron).mul(side)
      color=mix(color,color.mul(vec3(1.69,1.08,.72)),stain.mul(.82))
      const ochre=smoothstep(.55,.74,film.mul(.62).add(medium.g.mul(.38))).mul(age).mul(side)
      color=mix(color,color.mul(vec3(1.55,1.2,.82)),ochre.mul(.18))
      const bloom=smoothstep(.57,.72,large.g.mul(.5).add(medium.r.mul(.3)).add(small.g.mul(.2))).mul(age)
      color=mix(color,color.mul(1.35).add(vec3(.046,.048,.046)),bloom.mul(.72))
      if(formation==='organ'){
        // A parting crosses a single cooling shaft. Vary its dip and
        // interruption with the same mineral fields as the stains. Filter
        // the recessed centre and its lighter lip at screen resolution.
        const level=p.y.mul(1.47).add(p.x.mul(.154)).sub(p.z.mul(.083))
          .add(large.r.mul(.172)).add(medium.g.mul(.046))
        const dist=level.fract().sub(.5),pixel=dFdx(level).abs().add(dFdy(level).abs())
        const edge=dist.abs().div(pixel.mul(.89).add(.009))
        const split=smoothstep(.35,.68,medium.r.mul(.59).add(large.g.mul(.41)))
          .mul(side).mul(smoothstep(.021,.072,pixel).oneMinus())
        const groove=smoothstep(.12,1.22,edge).oneMinus().mul(split)
        const lip=smoothstep(.32,1,edge).mul(smoothstep(1,2.1,edge).oneMinus()).mul(split)
        color=color.mul(groove.mul(-.61).add(1)).mul(lip.mul(.17).add(1))
        bump=bump.add(vec3(0,1,0).mul(dist.sign()).mul(groove).mul(.34))
      }
      if(formation==='potholes'){
        const wear=smoothstep(.32,.85,large.r.add(medium.g.mul(.21))).mul(visibility)
        const sand=vec3(.183,.142,.093).mul(small.r.add(.46))
        color=mix(color,sand,wear.mul(.38))
        rough=mix(rough,float(.54),wear)
      }
    }
    if(!surface&&rock==='concretion') {
      // Vertex color marks the calcite. Its cleavage faces catch the light.
      const spar=smoothstep(.34,.56,attribute('color','vec3').r)
      const glint=smoothstep(.56,.82,small.b)
      color=color.mul(mix(vec3(1),vec3(1.1,1.06,1).mul(glint.mul(.3).add(.88)),spar))
      rough=mix(rough.add(.05),float(.42).sub(glint.mul(.16)),spar)
      const grit=weatherAt(p.xz.add(p.y).mul(1.7)).b.sub(.5).mul(spar.oneMinus())
      color=color.mul(grit.mul(.24).add(1))
      bump=bump.add(vec3(small.g,small.b,small.r).sub(.5).mul(spar.mul(.5).add(.12)))
    }
    if(!surface&&rock==='badland') {
      // Thin partings and dried mud curtains over the broad vertex bands.
      const lamina=weatherAt(vec2(p.x.add(p.z.mul(.63)).mul(.043),p.y.add(medium.r.sub(.5).mul(.06)).mul(1.13))).r.sub(.5)
      const facing=stoneNormal.y.abs().oneMinus().clamp(0,1)
      const curtain=weatherAt(vec2(p.x.sub(p.z.mul(.7)).mul(.93),p.y.mul(.061))).r.sub(.5)
      const erodedBed=lamina.mul(facing).mul(smoothstep(.27,.65,large.g))
      const rill=smoothstep(.02,.224,curtain.add(medium.g.sub(.5).mul(.34))).mul(facing)
      const wash=smoothstep(.42,.73,large.r.mul(.53).add(small.b.mul(.23)).add(medium.r.mul(.24)))
      const stain=rill.mul(wash.mul(.8).add(.18))
      color=color.mul(erodedBed.mul(.66).add(1)).mul(curtain.mul(facing).mul(.51).add(1))
      color=mix(color,color.mul(vec3(.69,.57,.45)),stain)
      bump=bump.add(vec3(0,1,0).mul(erodedBed).mul(.37)).add(vec3(1,0,-.7).mul(curtain.sub(rill.mul(.15))).mul(facing).mul(.49))
      rough=rough.add(.12)
    }
    if(!surface&&rock==='tufa') {
      // Dissolution follows the porous patches. Use the filtered grain
      // already sampled in rock space instead of adding another texture.
      const pores=smoothstep(.56,.75,small.g.mul(.57).add(small.b.mul(.31)).add(medium.r.mul(.12)))
      const rim=pores.mul(pores.oneMinus())
      color=color.mul(pores.mul(-.61).add(rim.mul(.39)).add(1))
      bump=bump.add(vec3(small.b,small.r,small.g).sub(.5).mul(rim.mul(2.15).add(.21)))
      rough=rough.add(.1)
    }
    if(!surface&&rock==='karst') {
      const facing=stoneNormal.y.abs().oneMinus().clamp(0,1)
      const rill=weatherAt(vec2(p.x.add(p.z.mul(.81)).mul(1.31),p.y.mul(.092))).r.sub(.5)
      const fine=weatherAt(vec2(p.x.mul(.77).sub(p.z).mul(2.9),p.y.mul(.17))).g.sub(.5)
      color=color.mul(rill.mul(.62).add(fine.mul(.3)).mul(facing).add(1))
      const film2=smoothstep(.43,.66,film.add(large.g.sub(.5).mul(.3))).mul(age)
      color=mix(color,color.mul(vec3(.5,.54,.58)),film2.mul(.58))
      color=color.mul(smoothstep(.6,.78,small.b.add(medium.b.sub(.5).mul(.5))).mul(-.32).add(1))
      bump=bump.add(vec3(1,0,.81).mul(rill.mul(.34).add(fine.mul(.2))).mul(facing))
    }
    if(above!==null){
      wet=smoothstep(-.05,.26,above.add(medium.r.sub(.5).mul(.16))).oneMinus()
      color=color.mul(wet.mul(-.42).add(1))
      rough=mix(rough,float(.23),wet)
    }
    const exposure=smoothstep(.18,.92,n.y)
    const bank=above===null?float(0):smoothstep(.15,1.17,above).oneMinus()
    const source=variation.mul(.73).add(exposure.mul(.194)).add(visibility.oneMinus().mul(.071))
      .add(bank.mul(elbe?.064:.235)).add(large.g.sub(.5).mul(.31)).add(seep.mul(.045))
    const eroded=source.add(pores.mul(.1)).add(small.g.sub(.5).mul(.26))
    matte=smoothstep(elbe?.64:.598,elbe?.79:.708,eroded).mul(moss).mul(wet.oneMinus()).mul(age.mul(1.23).min(1))
    crust=smoothstep(.645,.736,medium.r.mul(.33).add(small.r.mul(.34)).add(large.g.mul(.33)).add(pores.mul(.17))).mul(moss).mul(wet.oneMinus()).mul(age)
    // Dry Elbe sandstone carries moss only in damp shelter and on treads.
    if(elbe){
      matte=matte.mul(open.oneMinus().mul(.9).add(tread.mul(.2)).add(.28).min(1))
      crust=crust.mul(.72)
    }
    const lichen=(elbe?vec3(.225,.227,.157):rock==='basalt'?vec3(.27,.285,.262):rock==='karst'?vec3(.33,.33,.29):vec3(.44,.411,.283)).mul(small.g.mul(1.2).add(.47))
    color=mix(color,lichen,crust.mul(.43))
    const mossColor=mix(elbe?vec3(.018,.021,.009):vec3(.008,.015,.003),
      elbe?vec3(.115,.139,.058):vec3(.089,.136,.021),smoothstep(.24,.81,small.g.add(pores.mul(.44))))
    const grazing=n.dot(cameraPosition.sub(world).normalize()).abs().oneMinus().clamp(0,1).pow(3)
    // Fine shoots resolve as height variation nearby. A soft grazing
    // response remains when those heights collapse to one filtered sample.
    const fleece=mossColor.mul(large.g.add(.37)).add(vec3(.105,.142,.051).mul(grazing))
    color=mix(color,fleece,matte)
    bump=bump.add(vec3(small.r,pores.add(.5),small.g).sub(.5).mul(matte.mul(.32).add(crust.mul(.17))))
    rough=mix(rough,float(.98),matte)
  }
  if(!surface&&rock==='sandstone') {
    const oxidized=smoothstep(.42,.68,variation.add(y.mul(12.4).sin().mul(.09)))
    color=mix(color.mul(vec3(.77,.91,1.14)),color.mul(vec3(1.03,1.01,.92)),oxidized)
  }
  if(beddingDip){
    const lattice=vec3(...grainAxes.map(axis=>p.dot(vec3(...axis))))
    const footprint=dFdx(lattice).length().max(dFdy(lattice).length())
    const [sand,grit,chips,oxide]=[1,.23,.041,.009].map(scale=>
      mx_noise_float(lattice.mul(scale)).mul(smoothstep(.22,.91,footprint.mul(scale)).oneMinus()))
    const bedTop=smoothstep(.33,.9,stoneNormal.y.abs())
    const stain=oxide.add(chips.mul(.6)).add(grit.mul(.31))
    const matrix=baseColor.mul(rock==='sandstone'?vec3(.96,1.16,1.31):vec3(.86,.84,.83))
    const crust=mix(matrix,matrix.mul(vec3(.48,.56,.67)),smoothstep(-.19,.46,stain))
    color=mix(color,crust,bedTop.mul(.82))
      .mul(sand.mul(.42).add(grit.mul(.39)).add(chips.mul(.33)).add(1))
    bump=mix(bump,vec3(grit,sand,chips).mul(.17),bedTop)
    if(rock==='limestone'){
      const level=h.add(chips.mul(.046))
      const split=limestoneBeds.reduce((gap,y)=>gap.min(level.sub(y).abs()),float(1))
      const parting=level.mul(6.1).sin().sub(smoothstep(.02,.16,split).oneMinus().mul(3.9))
      color=color.mul(parting.mul(.115).mul(bedTop.oneMinus()).add(1))
    }
  }
  if(fractures&&beddingDip){
    // Two joint sets. Fade subpixel cuts and offset the downstream lip.
    for(const axis of [vec3(.94,.11,.32),vec3(-.44,.16,.88)]){
      const cross=p.dot(vec3(axis.z,.53,axis.x.negate()))
      const plane=p.dot(axis).add(cross.mul(3).sin().mul(.026)).add(cross.mul(19).sin().mul(.004))
      const dist=plane.mul(.57).fract().sub(.5).div(.57)
      const pixel=dFdx(plane).abs().add(dFdy(plane).abs())
      const width=pixel.mul(.5).add(.004)
      const open=smoothstep(.47,.78,variation.add(cross.mul(2.4).sin().mul(.32)))
        .mul(smoothstep(.006,.055,pixel).oneMinus())
      const core=smoothstep(0,width,dist.abs()).oneMinus().mul(open)
      const lip=smoothstep(0,width.mul(3.1),dist.abs()).oneMinus().mul(open)
      color=color.mul(core.mul(-.72).add(lip.mul(dist.sign().mul(.15).sub(.11))).add(1))
      bump=bump.add(axis.mul(lip).mul(dist.sign().add(.35)).mul(.38))
      fissure=fissure.max(core)
    }
  }else if(fractures) {
    // Let minor branches survive where the major joints admit water.
    // The local bed height stays continuous through a broken-off piece.
    const film=variation.sub(.5)
    const warp=p.yzx.mul(1.69).add(p.zxy.mul(.79)).sin().mul(vec3(.073,.021,.062))
    const sample=vec3(p.x,y,p.z).add(warp)
    const amount=film.mul(1.9).add(.81).add(seep.mul(.56)).clamp(.24,1)
      .mul(matte.mul(-.87).add(1)).mul(age.mul(.4).add(.6))
    const split=fractureRelief(fractures,sample,w,amount,elbe?.045:rock==='sandstone'?.085:0)
    color=color.mul(split.tint)
    rough=rough.add(split.core.mul(.135))
    bump=bump.add(split.normal.mul(1.51))
    fissure=fissure.max(split.core)
  }
  mat.colorNode=color.mul(elbe?visibility.mul(.364).add(.758):visibility.mul(.202).add(.84))
  if(occlusion)mat.aoNode=visibility.mul(.64).add(.36)
  mat.roughnessNode=rough.clamp(.18,1)
  const diagnostic={moisture:wet,lichen:crust,moss:matte,roughness:rough,accessibility:visibility,grain:variation,joints:fissure.add(seep.mul(.4))}
  if(diagnostic[debug]) mat.outputNode=vec4(vec3(diagnostic[debug]),1)
  mat.roughness=lithologies[rock].roughness
  if(normalSamples||erosion||weather||fractures) {
    let detail=poresNormal.mul(exposed.mul(1.13)).add(bump)
    if(normalSamples){
      const [x,y,z]=normalSamples.map(t=>t.xy.mul(2).sub(1).mul(strength))
      detail=detail.add(blend(vec3(0,x.y,x.x),vec3(y.x,0,y.y),vec3(z.x,z.y,0)).mul(exposed.mul(elbe?-.22:-.65).add(1)))
    }
    const perturb=sourceCoordinates?rotate(detail,stoneFrame,worldFrame):detail
    const tangent=perturb.sub(n.mul(perturb.dot(n)))
    const faceted=beddingDip&&rock==='limestone'
    const plane=faceted?dFdx(world).cross(dFdy(world)).normalize():n
    const base=faceted?mix(n,plane.mul(n.dot(plane).sign()),.39):n
    const shaded=base.add(tangent.mul(matte.mul(-.5).add(1)))
    mat.normalNode=cameraViewMatrix.transformDirection(shaded.normalize())
  }
  return mat
}

// A gorge uses the shared bedding on the source rock and the wet edge in
// the present world. The two coincide everywhere except on a fallen block.
// All fields are optional, repeat-wrapped and supplied by the host.
export function gorgeMaterial(rock,{map,normalRoughness,weather,fractures,pores,laminae,faceScan=false,waterDistance=false,debug}={}) {
  if(!['gohrisch','limestone','sandstone'].includes(rock))throw RangeError('Invalid gorge material')
  const mat=new MeshStandardNodeMaterial()
  const elbe=rock==='gohrisch',dry=rock==='sandstone'
  const mask=attribute('gorgeMask','vec4'),age=attribute('rockExposure','float')
  const p=attribute('rockPosition','vec3'),n=normalWorldGeometry.normalize()
  const local=frame(p),world=frame(positionWorld)
  const front=rotate(n,world,local)
  const sharp=front.abs().pow(3.2),w=sharp.div(sharp.dot(vec3(1)).max(.0001))
  const blend=(a,b,c)=>a.mul(w.x).add(b.mul(w.y)).add(c.mul(w.z))
  const layer=p.y.sub(p.x.mul(elbe?.045:dry?.085:.44)).add(p.z.mul(elbe?.023:dry?.04:.23))
  const bend=p.z.mul(.17).add(p.x.mul(.16)).sin().mul(1.15)
  const bed=elbe||dry?layer:layer.add(bend)
  const s=p.x.mul(.59).sub(p.z.mul(.81)),r=p.x.mul(.81).add(p.z.mul(.59))
  const plane=vec2(s.add(r.mul(.28)),bed.add(r.mul(.31)))
  const large=weather?texture(weather,vec2(s.add(r.mul(.43)),p.y.add(r.mul(.34))).mul(vec2(.245,.144))):vec4(.5)
  const grain=weather?texture(weather,plane.mul(vec2(1.76,2.52))):vec4(.5)
  const sand=weather?texture(weather,vec2(r.sub(s.mul(.46)),bed.sub(s.mul(.24))).mul(5.83)
    .add(large.rg.mul(1.37)).add(grain.rg.mul(.72))):vec4(.5)
  const variation=large.r.mul(.46).add(grain.g.mul(.34)).add(sand.b.mul(.2))
  const tone=variation.sub(.5)
  const drift=large.g.sub(.5).mul(elbe?.123:.068).add(grain.r.sub(.5).mul(elbe?.031:.013))
  const q=p.add(vec3(drift,drift.mul(.35),drift.mul(.81)))
  const sample=(tex,k)=>[q.zy,q.xz,q.xy].map(v=>texture(tex,v.mul(k)))
  const slope=([a,b,c])=>blend(vec3(0,a.g,a.r),vec3(b.r,0,b.g),vec3(c.r,c.g,0))
  const gradient=values=>slope(values.map(v=>v.rg.mul(2).sub(1)))
  const ao=attribute('visibility','float')
  const patina=age.mul(1.19).min(1)
  const seam=mask.b.mul(patina)
  let color=attribute('color','vec3'),detail=vec3(0),rough=float(.9),crack=seam
  if(map){
    const scan=blend(...sample(map,faceScan?.443:.94)).rgb
    const light=faceScan?scan.r.mul(6.12).add(.346):scan.g.mul(1.86).add(.27)
    color=color.mul(mix(float(1),light.clamp(.29,1.93),dry?.53:elbe?.86:.91))
  }
  if(normalRoughness) {
    const normals=sample(normalRoughness,faceScan?.443:.94)
    detail=gradient(normals).mul(elbe?.84:dry?.46:1.04)
    rough=blend(...normals).b.mul(.34).add(.548)
  }
  const strata=bed.add(drift).add(layer.mul(1.34).cos().mul(.07))
  // Very thin laminae fade out at grazing incidence rather than sparkling.
  const footprint=dFdx(strata).abs().add(dFdy(strata).abs())
  const bands=strata.mul(67).add(grain.b.mul(2.36)).sin()
    .mul(smoothstep(.008,.048,footprint).oneMinus())
  const joints=smoothstep(.23,.71,seam.add(tone.mul(.72))).mul(patina)
  const stain=smoothstep(.36,.74,large.g.mul(.6).add(grain.g.mul(.4)).add(mask.g.mul(.18)))
  let moss=float(0)
  if(elbe){
    const roof=smoothstep(.09,.68,front.y.negate())
    const rind=smoothstep(.416,.7,mask.g.mul(.33).add(large.r.mul(.45)).add(grain.r.mul(.22))
      .add(sand.g.mul(.12)).add(roof.mul(.092))).mul(patina)
    const ash=smoothstep(.176,.279,color.g.add(tone.mul(.26)).add(front.y.mul(.042)))
    color=color.mul(mix(vec3(1.21,1.155,1.035),vec3(.373,.396,.421),rind))
    color=color.add(vec3(.113,.128,.132).mul(ash).mul(rind.oneMinus()))
    color=mix(color,color.mul(vec3(1.49,.846,.514)),joints.mul(stain))
    if(pores){
      const holes=sample(pores,1.33)
      const poreField=blend(...holes)
      const pit=smoothstep(.125,.438,poreField.b).oneMinus()
      const amount=smoothstep(.15,.64,stain.add(joints.mul(.34))).mul(patina)
      const crust=smoothstep(.29,.64,large.g.mul(.47).add(grain.r.mul(.53)).add(pit.mul(.22)))
      const spall=poreField.a.mul(crust).mul(amount)
      const broken=smoothstep(.596,.748,grain.r.mul(.36).add(sand.r.mul(.37)).add(large.g.mul(.27)).add(tone.mul(.19)).add(joints.mul(.12))).mul(patina)
      const shelter=smoothstep(.27,.93,ao).oneMinus()
      const bleach=broken.mul(shelter.mul(.62).add(.45))
      const face=mix(vec3(.28,.26,.23),vec3(.31,.211,.116),seam)
      color=mix(color,face.mul(variation.add(.359)),bleach.mul(.33))
      color=color.mul(poreField.b.sub(.51).mul(amount).mul(1.3).add(1))
        .mul(pit.mul(amount).mul(-.49).add(1)).add(vec3(.13,.105,.071).mul(spall))
      detail=detail.add(gradient(holes).mul(amount).mul(1.51))
    }
    // Indirect light returned by pale sand and water reaches the lower
    // side of a lodged stone. Deep bearing crevices remain occluded.
    const reflected=roof.mul(smoothstep(.22,.74,ao)).mul(patina).mul(variation.add(.53))
    color=color.add(vec3(.04,.04,.031).mul(reflected).mul(variation.add(.34)))
  }else if(dry){
    // Local dune foresets are cut by the next flood. The sediment tile
    // records quartz, iron, relief and slope. Read it in pre-fall space
    // so the cut, the block and the wall tell the same story.
    const strike=s.add(r.mul(.19))
    const fold=bed.add(strike.mul(.433).sub(p.y.mul(.21)).sin().mul(.36))
      .add(p.x.mul(.78).add(p.z.mul(.27)).sin().mul(.21)).add(drift.mul(.58))
    const uv=vec2(strike.mul(.171).add(p.y.mul(.043)),fold.mul(.337))
    const record=laminae?texture(laminae,uv):vec4(.15,.16,.47,.5)
    const lee=front.y.abs().oneMinus().mul(.57).add(.43)
    const load=lee.mul(smoothstep(.24,.77,large.r).mul(.42).add(.21))
    const quartz=record.r.mul(load).mul(1.19).min(1)
    const iron=record.g.mul(load).mul(.89)
    const edge=record.b.sub(.46).mul(load)
    const wash=smoothstep(.34,.75,large.g.mul(.61).add(grain.r.mul(.19)).add(fold.mul(1.52).sin().mul(.13)).add(.084))
    const varnish=weather?texture(weather,vec2(strike.mul(.91),p.y.mul(.077)).add(grain.rg.mul(.042))).r:float(.5)
    const streak=smoothstep(.55,.744,varnish.mul(.62).add(large.g.mul(.31)).add(tone.mul(.21)).add(joints.mul(.16)))
      .mul(smoothstep(1.3,5.6,p.y)).mul(patina)
    color=color.mul(mix(vec3(1.09,1.36,1.13),vec3(.65,.62,.87),wash.mul(patina)))
      .mul(mix(vec3(1),vec3(.42,.52,.65),streak))
    color=mix(color,color.mul(vec3(1.31,1.94,1.98)).add(vec3(.024,.024,.016)),quartz)
    color=color.mul(mix(vec3(1),vec3(.73,.41,.27),iron))
    color=color.mul(edge.mul(.58).add(1)).mul(joints.mul(-.25).add(1))
    const shadow=smoothstep(.24,.87,ao).oneMinus()
    color=color.mul(mix(vec3(1),vec3(1.15,.88,.95),shadow))
    detail=detail.add(vec3(-.085,1,.04).mul(record.a.sub(.5)).mul(load).mul(.84))
  }else{
    // Irregular carbonate seams split and pinch out where two dipping
    // planes meet. Use their screen footprint to retire subpixel veins.
    const offset=bed.add(r.mul(.29)).add(large.g.mul(.51)).add(grain.r.mul(.068))
    const trace=offset.mul(2.16).sin().abs()
    const width=large.r.mul(.027).add(.006)
    const vein=smoothstep(width,width.add(footprint.mul(2.1)).add(.019),trace).oneMinus()
      .mul(smoothstep(.006,.053,footprint).oneMinus()).mul(stain)
    const slick=smoothstep(.48,.93,mask.g.mul(.53).add(stain.mul(.37)).add(tone)).mul(patina)
    const rust=smoothstep(.593,.758,large.g.mul(.4).add(grain.r.mul(.26)).add(large.r.mul(.31)).add(joints.mul(.137)))
    color=color.mul(mix(vec3(.97,1,1.025),vec3(.68,.69,.68),joints))
    color=mix(color,color.mul(vec3(1.35,.93,.66)),rust.mul(patina))
    color=color.mul(mix(vec3(1),vec3(.55,.65,.68),slick)).add(vec3(.092,.091,.087).mul(vein))
    if(pores){
      const holes=sample(pores,.938)
      const pit=blend(...holes).b.sub(.48)
      const amount=smoothstep(.39,.73,large.g.mul(.51).add(grain.g.mul(.47)).add(joints.mul(.21)))
        .mul(slick.oneMinus()).mul(patina)
      color=color.mul(pit.mul(amount).mul(.86).add(1))
      detail=detail.add(gradient(holes).mul(amount).mul(.81))
    }
    detail=detail.mul(slick.mul(-.49).add(1))
  }
  // The last grain stays on a stable metric projection. Avoid feeding
  // a second domain warp into the mip derivatives at a grazing angle.
  const grit=weather?texture(weather,vec2(p.x.mul(.73).sub(p.z.mul(.96)),p.y.add(r.mul(.54))).mul(2.83)):vec4(.5)
  const chips=grit.b.sub(.5).mul(.61).add(grit.g.sub(.5).mul(.39))
  const value=tone.mul(dry?.91:1.32).add(chips.mul(elbe?.49:dry?.29:.56))
  color=color.mul(value.add(bands.mul(elbe?.042:0)).add(1).max(.24))
  detail=detail.add(vec3(sand.gr.sub(.5),chips).mul(dry?.148:.26)).add(vec3(0,1,0).mul(bands.mul(elbe?.051:0)))
  if(fractures) {
    const strength=seam.mul(.65).add(variation.mul(1.26)).add(.16).min(1).mul(dry?.54:elbe?1:.76)
    const part=fractureRelief(fractures,vec3(q.x,bed.add(drift),q.z),w,strength,elbe?.045:dry?.085:.44)
    color=color.mul(part.tint)
    detail=detail.add(part.normal.mul(1.37))
    crack=part.core.max(seam)
  }
  let wet=float(0)
  if(!dry) {
    const damp=mask.g.mul(stain.mul(.64).add(.16)).mul(patina)
    wet=waterDistance?smoothstep(.017,elbe?.213:.41,attribute('waterDistance','float').add(tone.mul(.19)).add(drift)).oneMinus().max(damp):damp
    const soil=mask.a.mul(.74).add(mask.r.mul(.32)).add(n.y.mul(.29))
    moss=smoothstep(.54,.779,soil.add(grain.g.mul(.24)).add(sand.g.mul(.17)).add(tone.mul(.78)))
      .mul(wet.oneMinus()).mul(patina).mul(elbe?.88:.51)
    const green=mix(vec3(.022,.035,.012),vec3(.115,.148,.037),smoothstep(.29,.65,variation))
    color=mix(color,green.mul(grain.b.mul(1.46).add(.36)),moss)
    color=color.mul(wet.mul(elbe?-.32:-.36).add(1))
    rough=mix(rough,float(.266),wet)
  }
  const perturb=rotate(detail,local,world)
  const tangent=perturb.sub(n.mul(perturb.dot(n)))
  mat.normalNode=cameraViewMatrix.transformDirection(n.add(tangent.mul(moss.mul(-.46).add(1))).normalize())
  mat.colorNode=color.mul(ao.mul(dry?.45:.43).add(dry?.59:.617))
  mat.aoNode=ao.mul(.74).add(.26)
  mat.roughnessNode=rough.add(moss.mul(.24)).clamp(.19,1)
  const channel={moisture:wet,moss,accessibility:ao,grain:variation,joints:crack,roughness:rough}
  if(Object.hasOwn(channel,debug))mat.outputNode=vec4(vec3(channel[debug]),1)
  return mat
}
