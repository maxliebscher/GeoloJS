import {BufferAttribute,BufferGeometry,Mesh,MeshStandardMaterial,DataTexture,RGBAFormat,RedFormat,RepeatWrapping,LinearMipmapLinearFilter,LinearFilter} from 'three'
import {gravelData} from './gravel.js'
export {addTriplanarProjection} from './landscaping-materials.js'

export function geometry(data) {
  const geo=new BufferGeometry()
  for(const [name,source] of [['position','positions'],['normal','normals'],['color','colors']])
    if(data[source]) geo.setAttribute(name,new BufferAttribute(data[source],3))
  geo.setIndex(new BufferAttribute(data.indices,1))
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
