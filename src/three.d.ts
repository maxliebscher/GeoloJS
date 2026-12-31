import type {BufferGeometry,DataTexture,Mesh,Material,MeshStandardMaterial} from 'three'
import type {Shape,Fine,Grain,GravelOptions,Rock,XZ,gravelData} from './index.js'
export function geometry(data:Shape):BufferGeometry
export function mesh(data:Shape,material?:Material):Mesh
export function gravelCoverage(fines:Fine[],options:{origin:XZ;span:XZ;resolution:XZ;rock?:Rock}):DataTexture
export function gravelTexture(fines:Grain[],options?:GravelOptions):DataTexture
export function gravelMaps(fines:Grain[]|ReturnType<typeof gravelData>,options?:GravelOptions):{map:DataTexture;normalMap:DataTexture}
export function addTriplanarProjection(material:MeshStandardMaterial,options:{metresPerTile:number;normalStrength?:number;strata?:number}):MeshStandardMaterial
/** Shader patch for WebGLRenderer. WebGPURenderer draws the vertex colors only. */
export function soilMaterial():MeshStandardMaterial
