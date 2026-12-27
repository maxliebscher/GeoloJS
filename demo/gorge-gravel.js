import * as T from 'three/webgpu'
import {heightAt,stream,piece,lithologies} from '../src/index.js'

// A small top-down contact field shared by deposits and bed shading. Keep
// the millimetre grains in the tile. The scattered chips sit on real facets.
export function bars(sections,{seed,material,lod},grade,mat) {
  const dry=material==='sandstone',limestone=material==='limestone'
  const stamp=document.createElement('canvas'),out=document.createElement('canvas')
  out.width=stamp.width=512;out.height=stamp.height=2048
  const ink=stamp.getContext('2d'),shadow=out.getContext('2d')
  ink.setTransform(512/24,0,0,2048/80,256,2048*56/80)
  const p=[],indices=[],rgb=[],cuts=[0]
  const templates=Array.from({length:12},(_,k)=>piece({seed,id:'bar/'+k,rock:material,lod:'far',
    kind:k<4?'talus':'pebble',size:[1,.62,1],transport:.65}))
  const ground=lithologies[material].color
  const count=({near:9,mid:6,far:3})[lod]
  // Below a hand span, use two broken ridges and a buried, seven-point
  // skirt. Larger pieces retain the same cut templates as the headless kit.
  const cap={positions:[-.45,-.08,-.28,-.05,-.13,-.46,.38,-.11,-.29,.49,-.07,.15,.19,-.12,.47,-.28,-.09,.39,
    -.52,-.088,.08,-.22,.19,-.06,.17,.236,.07],indices:[0,7,1,1,7,8,1,8,2,2,8,3,3,8,4,4,8,5,5,8,7,5,7,6,6,7,0]}
  function footprint(obj){
    ink.beginPath()
    for(const [x,z] of obj.footprint)ink.lineTo(x,z)
    ink.closePath();ink.fill()
  }
  // Red stores the exposed bed, green the exact same bed after impact.
  // Both share the same blur, texture fetch and mip chain during playback.
  ink.fillStyle='#f00'
  for(const {placements} of sections)for(const obj of placements)if(obj.id==='fall')footprint(obj)
  ink.fillStyle='#000'
  for(const {id,line,bed,rock,placements} of sections){
    // Occlusion beneath the overhang is projected from the actual toe.
    ink.globalAlpha=.83
    for(const range of rock.ranges.slice(0,2))for(let i=range.start;i<range.start+range.front;i+=3){
      const p=rock.positions,j=3*rock.indices[i],k=3*rock.indices[i+1],l=3*rock.indices[i+2]
      if(p[j+1]-grade*(p[j+2]-2)>1.42)continue
      ink.beginPath()
      ink.moveTo(p[j],p[j+2]);ink.lineTo(p[k],p[k+2]);ink.lineTo(p[l],p[l+2])
      ink.fill()
    }
    ink.globalAlpha=1
    for(const obj of placements){
      if(obj.id!=='fall'&&obj.supports.some(v=>v.base===null))footprint(obj)
    }
    const clusters=stream(seed,id,'bars')
    for(let i=0;i<8;i++) {
      const row=Math.floor(clusters()*(line.length/4))
      const [x0,,z0,radius]=line.subarray(4*row,4*row+4)
      const side=clusters()>.5?-1:1,fall=i===0&&placements.find(s=>s.id==='fall')
      const X=fall?fall.supports[0].x:x0+radius*side*(limestone?.32+.6*clusters():.18+1.33*clusters())
      const Z=fall?fall.supports[0].z:z0
      const random=stream(seed,id+'/'+i,'gravel')
      for(let j=0;j<count;j++) {
        const angle=random()*Math.PI*2,len=(fall?1.64:.85)*Math.sqrt(random())
        const x=X+len*Math.cos(angle),z=Z+len*Math.sin(angle)
        const y=heightAt(bed,x,z)
        if(!Number.isFinite(y))continue
        const rise=y-grade*(z-2),wet=!dry&&rise<.057
        const length=Math.min(.33,(.055+.16*random()**2)*(fall?1.46:1)*(j===0?2.16:1))
        const width=length*(.42+.47*random())
        const height=length*(.38+random()*.53)*(limestone?1.16:1)
        const shape=templates[Math.floor((fall||dry?0:4)+random()*(fall||dry?5:8))]
        const base=length<.188?cap:shape
        const a=random()*6.28,cos=Math.cos(a),sin=Math.sin(a)
        const tint=(.32+random()*.59)*(wet?.76:.84)
        const offset=p.length/3,src=base.positions
        for(let k=0;k<src.length;k+=3) {
          const u=src[k]*length,v=src[k+2]*width
          const X=x+cos*u-sin*v,Z=z+sin*u+cos*v
          const at=base===cap&&src[k+1]<0?heightAt(bed,X,Z):y
          p.push(X,(Number.isFinite(at)?at:y)+src[k+1]*height-.056*height,Z)
          const light=tint*(.81+1.12*src[k+1])
          for(const channel of ground)rgb.push(light*channel)
        }
        for(const v of base.indices)indices.push(offset+v)
        ink.beginPath();ink.ellipse(x,z,.58*length,.58*width,a,0,2*Math.PI);ink.fill()
      }
    }
    cuts.push(indices.length)
  }
  shadow.fillStyle='white';shadow.fillRect(0,0,512,2048)
  for(const [opacity,radius] of [[.5,6.1],[.85,1.35]]){
    shadow.globalAlpha=opacity;shadow.filter='blur('+radius+'px)'
    shadow.drawImage(stamp,0,0)
  }
  const ao=new T.CanvasTexture(out)
  ao.flipY=false
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  // Use the host rock's projection even at the water's edge. A gravel bar
  // exposed by an oblique view must not turn into plain grey primitives.
  const countVertices=p.length/3,water=new Float32Array(countVertices)
  for(let i=0;i<countVertices;i++)water[i]=p[3*i+1]-grade*(p[3*i+2]-2)
  geo.setAttribute('waterDistance',new T.BufferAttribute(water,1))
  geo.setAttribute('rockPosition',new T.BufferAttribute(geo.getAttribute('position').array,3))
  geo.setAttribute('gorgeMask',new T.BufferAttribute(new Uint8Array(4*countVertices),4,true))
  geo.setAttribute('rockExposure',new T.BufferAttribute(new Float32Array(countVertices).fill(.77),1))
  geo.setAttribute('visibility',new T.BufferAttribute(new Float32Array(countVertices).fill(.89),1))
  const chips=new T.Mesh(geo,mat)
  chips.userData.shared=true
  chips.userData.cuts=cuts
  chips.name='Gravel bars';chips.layers.set(1);chips.receiveShadow=true
  return {ao,chips}
}
