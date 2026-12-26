import * as T from 'three/webgpu'
import {positionWorld,normalWorld,cameraPosition,vec2,vec3,float,mix,smoothstep,texture,fwidth,attribute} from 'three/tsl'
import {stream,heightAt,scatter,formations,processOf} from '../src/index.js'
import {studySky} from './stage.js'

// Four cases, each with its own places. `eye` and `aim` frame the default
// size. `ends` name the two extremes of the process control.
export const cases={
  basalt:{name:'Basalt',process:'Cooling',ends:['Slow','Fast'],forms:{
    organ:{label:'Organ pipes',title:'Organ pipes',place:'after Svartifoss, Iceland',note:'Stout columns below, a chilled tangle above. Faster cooling makes them slimmer.',eye:[-6.1,2.1,12.6],aim:[-.2,2.5,0]},
    rosette:{label:'Rosette',title:'Basalt rosette',place:'after Hljóðaklettar, Iceland',note:'A curved cooling front left a fan of columns. Broken ends reveal the flow beneath.',eye:[4.1,2.55,13.2],aim:[-.48,2.39,0]},
    causeway:{label:'Causeway',title:'The causeway',place:'after Giant’s Causeway, Northern Ireland',note:'Cross joints break the columns into steps with shallow ball-and-socket faces.',eye:[-5.9,3.5,9.9],aim:[-.2,.62,-.2],water:.12}
  }},
  concretion:{name:'Concretions',process:'Shrinkage',ends:['Tight','Gaping'],forms:{
    split:{label:'Septaria',title:'Septarian boulders',place:'after Koekohe Beach, New Zealand',note:'Mud balls hardened, shrank and cracked from the inside. Calcite filled the gaps.',eye:[-2.5,1.75,6.7],aim:[-.1,.68,0],water:.02},
    trovant:{label:'Trovants',title:'Trovants',place:'after Costești, Romania',note:'Sandstone cemented outwards from several centres into swollen, merging lobes.',process:'Growth',ends:['Few lobes','Many'],eye:[-3.1,1.6,6.2],aim:[0,.66,0]}
  }},
  hoodoo:{name:'Hoodoos',process:'Erosion',ends:['Young','Old'],forms:{
    spires:{label:'Spires',title:'Hoodoo spires',place:'after Bryce Canyon, Utah',note:'Every tower cuts the same beds. The hard ones stand out and soft ones waste away.',eye:[-5.9,2.3,12.5],aim:[0,2.6,0]},
    goblins:{label:'Goblins',title:'Goblins',place:'after Goblin Valley, Utah',note:'Sandstone corners weather fastest, so the joints leave heads on narrow necks.',eye:[-3.9,1.45,9.2],aim:[0,1.17,0]},
    chimneys:{label:'Fairy chimneys',title:'Fairy chimneys',place:'after Cappadocia, Türkiye',note:'A hard cap shelters a cone of soft volcanic tuff.',eye:[-5.4,2,13.1],aim:[0,2.8,0]},
    mushroom:{label:'Mushroom',title:'Chalk mushroom',place:'after the White Desert, Egypt',note:'Wind-blown sand cuts deepest near the ground and spares the head.',eye:[-3.2,1.35,8.7],aim:[0,1.65,0]}
  }},
  tsingy:{name:'Tsingy',process:'Rain',ends:['Little','Much'],forms:{
    corridor:{label:'Corridor',title:'Tsingy corridor',place:'after Bemaraha, Madagascar',note:'Rain flutes the blades and widens their joints. The passage stays 1.1 m wide.',eye:[-7.6,3.7,9.2],aim:[0,1.8,0]},
    maze:{label:'Maze',title:'Stone forest',place:'after Bemaraha, Madagascar',note:'Water follows the joint network and isolates one limestone blade after another.',eye:[-4.6,3,10.4],aim:[0,1.9,0]},
    blade:{label:'Single blades',title:'Limestone blades',place:'after the Mulu Pinnacles, Borneo',note:'Single blades for your own layouts. Crests stay blunt for game meshes.',eye:[-2.4,1.7,8.6],aim:[0,1.55,0]}
  }},
  tufa:{name:'Tufa',process:'Porosity',ends:['Dense','Porous'],forms:{
    lump:{label:'Boulders',title:'Tufa boulders',place:'as built into garden cascades',note:'Spring water coated moss and roots with lime. The plants rotted and left the holes.',eye:[-2.5,1.6,6],aim:[0,.5,0]},
    pillar:{label:'Pillars',title:'Tufa pillars',place:'as built into garden grottoes',note:'Upright pieces with a ragged top frame a spring or a basin.',eye:[-2.7,1.6,6.4],aim:[0,.8,0]},
    ledge:{label:'Ledges',title:'Dripping ledges',place:'as built into garden cascades',note:'Water ran over the edge and grew drip stones on the underside.',eye:[-2.5,.95,5.6],aim:[0,.6,0]}
  }}
}

const relief=(x,z)=>.075*Math.sin(x*.52+1.2)*Math.cos(z*.44)+.034*Math.sin(x*1.3-z*.9)
const span=30,pitch=.5
function terrain(kind,form) {
  const beach=cases[kind].forms[form].water!==undefined
  return {origin:[-span/2,-span/2],step:[pitch,pitch],rows:Array.from({length:span/pitch+1},(_,j)=>Array.from({length:span/pitch+1},(_,i)=>{
    const x=i*pitch-span/2,z=j*pitch-span/2,d=Math.hypot(x,z)
    // The two shore cases slope gently below the water in front.
    return relief(x,z)+(beach?-.085*(z-.4):0)+.008*Math.max(0,d-8)**2*(z<0?1:beach?-.4:.35)
  }))}
}

export function cabinetPlan({kind,variant:form,lod,seed,process}) {
  const type=formations[kind],ground=terrain(kind,form),r=stream(seed,kind+form,'cabinet')
  const base={kind,form,[processOf(kind,form)]:process}
  const list=[],pieces=[]
  if(kind==='concretion') {
    const split=form==='split'
    const spots=split?[
      ['open',-.35,.1,1.9,'split',.17,0],['ball',1.72,-.72,1.72,'whole',.3,.5],['half',-2.45,-.75,1.36,'split',.5,-.13],
      ['far-ball',.35,-2.25,1.32,'whole',.42,1],['small',1.1,1.42,.74,'split',-.5,-.02],['tiny',-1.75,1.32,.5,'whole',.1,0],['sunk',3.2,.86,1.25,'whole',.4,0]
    ]:[['a',-.2,0,2.3,form,.3],['b',2.25,-.55,1.5,form,1.4],['c',-2.5,-.4,1.35,form,2.2],['d',1.05,1.3,.72,form,.7],['e',-1.55,1.35,.54,form,2.9],['f',.6,-2,1.7,form,1.9]]
    for(const [id,x,z,d,shape,yaw,tilt=0] of spots)list.push({...base,form:shape,id,x,z,yaw,tilt,
      size:split?[d,d*.95,d]:[d,d*.76,d*.87],embed:d*(id==='sunk'?.55:.13),age:.8,detailCap:d<.8?'mid':undefined})
  }else if(kind==='tufa') {
    const [w,h,d]=formations.tufa.forms[form]
    const spots=form==='pillar'?[['a',-.55,0,1],['b',.42,.12,.82],['c',-1.5,-.25,.7],['d',1.35,-.3,.92],['e',2.1,.3,.5]]:
      form==='lump'?[['a',-.35,0,1.05],['b',1.15,-.35,.8],['c',-1.7,-.4,.85],['d',.6,1,.4],['e',-1.1,1.05,.5],['f',2.2,.4,.5]]:[]
    for(const [id,x,z,s] of spots)list.push({...base,id,x,z,yaw:(r()-.5)*2.6,size:[w*s,h*s,d*s],embed:h*s*.1,loose:form!=='pillar',detailCap:s<.6?'mid':undefined})
    if(form==='ledge') {
      // Spring lips thicken back into their own foot. Each wider shelf
      // reaches the ground behind the one below it.
      for(const [id,x,z,yaw,width,rise,depth] of [
        ['spring',.39,-.68,-.08,1.57,3.21,1.31],
        ['spill',-.77,.18,.28,1.11,1.96,1.08],
        ['apron',.49,.89,-.21,1.34,1.08,.81],
        ['spur',1.64,.08,-.62,.65,1.51,.94]
      ])list.push({...base,id,x,z,yaw,size:[w*width,h*rise,d*depth],embed:.085,loose:true})
    }
  }else if(form==='blade') {
    for(const [k,[x,z,h]] of [[-.2,0,3.4],[1.35,-.5,2.7],[-1.75,-.3,2.4],[2.75,.2,1.7],[-3.05,.5,1.35],[.65,1.2,1.05]].entries())
      list.push({...base,id:'blade-'+k,x,z,yaw:(r()-.5)*.8,size:[1.5*(.5+h/6.8),h,.9*(.5+h/6.8)]})
  }else list.push({...base,id:form})

  const rock=type.rock
  if(kind==='basalt'&&form!=='causeway') {
    // Fallen drums collect below the undercut front.
    for(let k=0;k<17;k++) {
      const x=(r()-.5)*8.2,z=2+r()**1.4*1.9,d=(.3+.2*r())*(1.18-.42*process)
      if(pieces.some(p=>Math.hypot(p.x-x,p.z-z)<.5))continue
      pieces.push({id:'drum-'+k,kind:'drum',rock,x,z,yaw:r()*3.1,tilt:(r()-.5)*.3,size:[d*(.9+1.6*r()),d,d*.96],embed:d*.2,age:.5+.4*r(),detailCap:k>7?'mid':undefined})
    }
  }
  const apron={basalt:[3.9,1.9],concretion:[3.3,1.5],hoodoo:[3.6,1.9],tsingy:[4,2.9],tufa:[2.8,1.2]}[kind]
  const count={basalt:120,concretion:46,hoodoo:88,tsingy:64,tufa:40}[kind]
  for(const [k,s] of scatter({id:'talus',area:[[-apron[0],apron[1]*.55],[apron[0],apron[1]*.55],[apron[0]*1.1,apron[1]+1.7],[-apron[0]*1.1,apron[1]+1.7]],count,
    kind:kind==='concretion'?'pebble':'talus',diameter:[.05,kind==='hoodoo'?.34:.27],settings:{age:.5,weathering:.3,transport:kind==='concretion'?.8:0}},{seed,rock,terrain:ground}).entries())
    if(!pieces.some(p=>Math.hypot(p.x-s.x,p.z-s.z)<.35))pieces.push({...s,rock,pigment:kind==='hoodoo'?{spires:[[1.12,.78,.58],[1.4,1.3,1.15]],goblins:[[.88,.52,.38]],chimneys:[[1.4,1.4,1.42],[.6,.62,.66]],mushroom:[[1.6,1.85,2.1]]}[form].at(k%2&&-1):undefined,embed:s.size[1]*.3,detailCap:k%4?'far':'mid'})
  return {seed,rock,lod,terrain:ground,formations:list,pieces,metresPerPixel:[.05,.1,.2][['near','mid','far'].indexOf(lod)],
    occlusion:{groundY:0,radius:1.25,directions:12,resolution:256}}
}

// Quiet graybox: contour lines at 10 cm and a survey pole with 20 cm bands.
export function cabinetStage(plan,{kind,variant},weather) {
  const group=new T.Group(),{water}=cases[kind].forms[variant],g=plan.terrain
  const n=g.rows.length,p=[],i=[]
  for(let j=0;j<n;j++)for(let k=0;k<n;k++) {
    p.push(g.origin[0]+k*pitch,g.rows[j][k],g.origin[1]+j*pitch)
    const a=j*n+k
    if(j<n-1&&k<n-1)i.push(a,a+n,a+1,a+1,a+n,a+n+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(i);geo.computeVertexNormals()
  const mat=new T.MeshStandardNodeMaterial({roughness:.96})
  const grain=texture(weather,positionWorld.xz.mul(.41)),wide=texture(weather,positionWorld.xz.mul(.063)).r
  const level=positionWorld.y.div(.1),line=smoothstep(.0,1.3,level.sub(.5).fract().sub(.5).abs().div(fwidth(level).max(.0001))).oneMinus()
  const distance=positionWorld.xz.length()
  const tone=vec3(.158,.166,.171).mul(grain.r.sub(.5).mul(.22).add(wide.sub(.5).mul(.3)).add(1)).mul(line.mul(.17).mul(smoothstep(6,13,distance).oneMinus()).add(1))
  const damp=water===undefined?float(0):smoothstep(-.02,.13,positionWorld.y.sub(water)).oneMinus()
  mat.colorNode=tone.mul(damp.mul(-.5).add(1))
  mat.roughnessNode=mix(float(.96),float(.4),damp)
  // The floor dissolves into the horizon instead of ending at an edge.
  mat.transparent=true
  mat.opacityNode=smoothstep(10.5,14.6,distance).oneMinus()
  const floor=new T.Mesh(geo,mat)
  floor.receiveShadow=true;floor.name='Cabinet floor'
  group.add(floor,studySky())
  if(water!==undefined) {
    const sea=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,fog:false})
    const ripple=texture(weather,positionWorld.xz.mul(vec2(.19,.43))).xy.sub(.5).add(texture(weather,positionWorld.zx.mul(vec2(.57,.31))).xy.sub(.5).mul(.6))
    const normal=vec3(ripple.x.mul(.085),1,ripple.y.mul(.085)).normalize()
    const view=cameraPosition.sub(positionWorld).normalize(),facing=view.dot(normal).max(0)
    const fresnel=facing.oneMinus().pow(4.2).mul(.86).add(.05)
    sea.colorNode=mix(vec3(.022,.037,.042),vec3(.22,.275,.32),fresnel)
    const plane=new T.PlaneGeometry(span,span,60,60).rotateX(-Math.PI/2)
    const depth=new Float32Array(plane.attributes.position.count)
    for(let k=0;k<depth.length;k++)depth[k]=water-heightAt(g,plane.attributes.position.getX(k),plane.attributes.position.getZ(k))
    plane.setAttribute('depth',new T.BufferAttribute(depth,1))
    sea.opacityNode=smoothstep(-.005,.34,attribute('depth','float')).mul(.55).add(smoothstep(0,.02,attribute('depth','float')).mul(.3))
      .mul(fresnel.mul(.6).add(.72)).min(1).mul(smoothstep(9,14.2,distance).oneMinus())
    const mesh=new T.Mesh(plane,sea)
    mesh.position.y=water;mesh.name='Water';mesh.renderOrder=2
    group.add(mesh)
  }
  const height=2,pole=new T.CylinderGeometry(.018,.018,height,10,10),c=[]
  for(let k=0;k<pole.attributes.position.count;k++)c.push(1,1,1)
  pole.setAttribute('color',new T.Float32BufferAttribute(c,3))
  const bands=new T.MeshStandardNodeMaterial({roughness:.6})
  const [x,z]={basalt:[4.75,1.55],concretion:[3.05,-1.4],hoodoo:[4.3,1.5],tsingy:[4.95,1],tufa:[2.9,-.9]}[kind]
  const y=heightAt(g,x,z)
  bands.colorNode=mix(vec3(.72,.7,.65),vec3(.52,.05,.025),positionWorld.y.sub(y).div(.4).fract().step(.5))
  const staff=new T.Mesh(pole,bands)
  staff.position.set(x,y+height/2-.03,z);staff.castShadow=staff.receiveShadow=true;staff.name='2 m survey pole'
  group.add(staff)
  return group
}
