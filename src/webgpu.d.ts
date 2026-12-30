import type {MeshStandardNodeMaterial,Node,Texture} from 'three/webgpu'
import type {Rock,StoneSurface,SurfaceData} from './index.js'
import type {DataTexture} from 'three/webgpu'
export interface SurfaceMaps { type:StoneSurface;map:DataTexture;normalRoughness:DataTexture;tile:number }
export function surfaceMaps(data:SurfaceData):SurfaceMaps
export function weatherTexture(size?:number,seed?:number):Texture
export function fractureTexture(size?:number,seed?:number):DataTexture
export function laminaTexture(size?:number,seed?:number):Texture
export function sandstonePoreTexture(size?:number,seed?:number):Texture
export interface StoneMaterialOptions {
  surface?:SurfaceMaps
  map?:Texture
  normalMap?:Texture
  roughnessMap?:Texture
  normalRoughness?:Texture
  tile?:number
  strength?:number
  weather?:Texture
  laminae?:Texture
  /** Finite cracks. The caller retains ownership of the optional map. */
  fractures?:Texture|null
  formation?:'wall'|'shelf'|'pillar'|'alcove'|'rocheMoutonnee'|'potholes'|'organ'
  faceScan?:boolean
  erosion?:(({heightMap:Texture;normalMap:Texture}|{normalHeight:Texture})&
    {tile?:number;strength?:number;stochastic?:boolean})|null
  waterline?:number|null
  /** Signed metres above water: the vertex attribute, or your own TSL float node. */
  waterDistance?:boolean|Node<'float'>|null
  /** Metres added to the water level. Use a uniform node to animate it. */
  waterStage?:number|Node<'float'>
  moss?:number
  occlusion?:boolean
  joints?:boolean
  /** Bed elevation change per metre along X and Z. */
  beddingDip?:[number,number]
  sourceCoordinates?:boolean
  debug?:'moisture'|'moss'|'lichen'|'roughness'|'grain'|'accessibility'|'joints'
}
export function stoneMaterial(rock:Rock,options?:StoneMaterialOptions):MeshStandardNodeMaterial

export function gorgeMaterial(rock:import('./index.js').GorgeMaterial,options?:{
  map?:Texture; normalRoughness?:Texture; weather?:Texture; fractures?:Texture; pores?:Texture; laminae?:Texture
  faceScan?:boolean; waterDistance?:boolean
  debug?:'moisture'|'moss'|'roughness'|'grain'|'accessibility'|'joints'
}):MeshStandardNodeMaterial
