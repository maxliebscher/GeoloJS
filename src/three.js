import {DoubleSide,BufferAttribute,BufferGeometry,Mesh,MeshStandardMaterial,DataTexture,RGBAFormat,RedFormat,RepeatWrapping,LinearMipmapLinearFilter,LinearFilter} from 'three'
import {gravelData} from './gravel.js'
export {addTriplanarProjection} from './landscaping-materials.js'

export function geometry(data) {
  const geo=new BufferGeometry()
  for(const [name,source] of [['position','positions'],['normal','normals'],['color','colors']])
    if(data[source]) geo.setAttribute(name,new BufferAttribute(data[source],3))
  geo.setIndex(new BufferAttribute(data.indices,1))
  if(data.masks&&data.crest&&data.toe)geo.setAttribute('bankMask',new BufferAttribute(data.masks,4,true))
  if(data.masks&&!(data.crest&&data.toe))geo.setAttribute('gorgeMask',new BufferAttribute(data.masks,4,true))
  if(data.joints)geo.setAttribute('jointTrace',new BufferAttribute(data.joints,2))
  if(data.rockPositions)geo.setAttribute('rockPosition',new BufferAttribute(data.rockPositions,3))
  if(data.waterDistance)geo.setAttribute('waterDistance',new BufferAttribute(data.waterDistance,1))
  if(data.visibility)geo.setAttribute('visibility',new BufferAttribute(data.visibility,1))
  // WebGPU has no standalone normalized 8-bit scalar vertex format.
  // Keep the worker transfer compact and expand only at the GPU boundary.
  if(data.exposure)geo.setAttribute('rockExposure',new BufferAttribute(Float32Array.from(data.exposure,v=>v/255),1))
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}
export function mesh(data,material=new MeshStandardMaterial({vertexColors:true,roughness:.92})) {
  const item=new Mesh(geometry(data),material)
  item.name=data.key??data.id??'GeoloJS'
  item.userData.ranges=data.ranges
  return item
}

// A local coverage mask preserves the position and projected area of each
// unresolved grain. Integrate an equal-area square against the texel grid
// before quantization. The result also works across adjacent tile borders.
export function gravelCoverage(fines,{origin,span,resolution,rock=fines[0]?.material}={}) {
  const pair=(v,ok)=>Array.isArray(v)&&v.length===2&&v.every(ok)
  if(!pair(origin,Number.isFinite)||!pair(span,x=>Number.isFinite(x)&&x>0)||
     !pair(resolution,x=>Number.isSafeInteger(x)&&x>0))throw RangeError('Expected XZ origin, positive span and pixel dimensions')
  const [w,h]=resolution,sx=w/span[0],sz=h/span[1]
  if(!Number.isSafeInteger(w*h)||w*h>16777216)throw RangeError('resolution must contain at most 16777216 pixels')
  const sum=new Float32Array(w*h)
  for(const fine of fines) {
    if(fine.material!==rock)continue
    const r=Math.sqrt(fine.area)*.5
    const x=fine.x-origin[0],z=fine.z-origin[1]
    const x0=Math.max(0,(x-r)*sx),x1=Math.min(w,(x+r)*sx)
    const z0=Math.max(0,(z-r)*sz),z1=Math.min(h,(z+r)*sz)
    if(x1<=x0||z1<=z0)continue
    for(let j=Math.floor(z0);j<z1;j++)for(let i=Math.floor(x0);i<x1;i++) {
      const du=Math.min(x1,i+1)-Math.max(x0,i)
      const dv=Math.min(z1,j+1)-Math.max(z0,j)
      sum[j*w+i]+=du*dv
    }
  }
  const bytes=new Uint8Array(sum.length)
  for(let i=0;i<sum.length;i++)bytes[i]=Math.round(255*Math.min(sum[i],1))
  const map=new DataTexture(bytes,w,h,RedFormat)
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.userData.origin=origin.slice()
  map.userData.span=span.slice()
  map.needsUpdate=true
  return map
}

function tileTexture(data,{resolution,tile}) {
  const map=new DataTexture(data,resolution,resolution,RGBAFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.needsUpdate=true
  map.userData.metresPerTile=tile
  return map
}

export function gravelTexture(fines,options) {
  const data=gravelData(fines,options)
  return tileTexture(data.albedo,data)
}

export function gravelMaps(fines,options) {
  const data=Array.isArray(fines)?gravelData(fines,options):fines
  return {map:tileTexture(data.albedo,data),normalMap:tileTexture(data.normals,data)}
}

// Object coordinates measured in metres. Avoid UV seams on returns and roots.
export function soilMaterial() {
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.96,side:DoubleSide})
  material.customProgramCacheKey=()=>'geolojs-soil-v1'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 soilPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsoilPoint=position;')
    shader.fragmentShader=`
      varying vec3 soilPoint;
      float soilHash(vec3 p) {
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float soilNoise(vec3 p) {
        vec3 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec3 a=vec3(1.,0.,0.);
        return mix(mix(mix(soilHash(i),soilHash(i+a),f.x),
                       mix(soilHash(i+a.yxz),soilHash(i+a.xxy),f.x),f.y),
                   mix(mix(soilHash(i+a.yzx),soilHash(i+a.xyx),f.x),
                       mix(soilHash(i+a.yxx),soilHash(i+1.),f.x),f.y),f.z)-.5;
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float footprint=length(fwidth(soilPoint));
      vec3 q=mat3(.36,.48,-.8,-.8,.60,0.,.48,.64,.60)*soilPoint;
      float grains=soilNoise(q*485.)*(1.-smoothstep(.001,.004,footprint));
      float grit=soilNoise((q.zxy+soilPoint.yzx)*873.)*(1.-smoothstep(.00045,.0023,footprint));
      float fleck=soilNoise(q.yzx*158.)*(1.-smoothstep(.004,.012,footprint));
      float inclusion=smoothstep(.22,.39,grains+grit*.46);
      diffuseColor.rgb*=max(.12,1.+grains*.84+grit*1.08+fleck*.48);
      diffuseColor.rgb+=vec3(.18,.139,.085)*inclusion;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float height=.0016*fleck+.0008*grains+.00029*grit;
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal),ry=cross(normal,dx);
      float det=dot(dx,rx);
      normal=normalize(normal-sign(det)*(dFdx(height)*rx+dFdy(height)*ry)/max(abs(det),1.e-10));
    `)
  }
  return material
}
