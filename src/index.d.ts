export type Rock = 'sandstone' | 'gohrisch' | 'limestone' | 'granite' | 'basalt' | 'concretion' | 'badland' | 'karst' | 'tufa'
export type Kind = 'field' | 'chip' | 'talus' | 'menhir' | 'capstone' | 'boulder' | 'slab' | 'pebble' | 'drum'
export type Tier = 'near' | 'mid' | 'far'
export type StoneSurface = 'gneiss' | 'slate' | 'marble' | 'feldspar' | 'dune' | 'travertine' | 'lava' | 'conglomerate' | 'laterite' | 'varnish'
export const surfaceTypes: Readonly<Record<StoneSurface,Readonly<{label:string;tile:number;rock:Rock}>>>
export interface SurfaceData {
  type:StoneSurface
  size:number
  tile:number
  albedo:Uint8Array
  normalRoughness:Uint8Array
  heightRange:[number,number]
}
export function surfaceData(type:StoneSurface,options?:{size?:number;seed?:number}):SurfaceData
/** Linear RGBA8, 4 m per tile. RG: cavity and rim. BA: signed slopes. */
export function fractureData(size?:number,seed?:number):Uint8Array
export type XZ = [number, number]
export type XYZ = [number, number, number]
export interface Grid {origin: XZ; step: XZ; rows: number[][]}
export interface Patch {positions:ArrayLike<number>; indices:ArrayLike<number>}
export type Terrain=Grid|Patch
export function isPatch(grid:Terrain|null|undefined):grid is Patch
export function checkPatch(patch:Patch):void
export interface HeightfieldOptions {
  width?:number; height?:number; cellSize?:number
  [option:string]:unknown
}
export interface HeightfieldKernels {
  generateHeightfield(options:HeightfieldOptions & {width:number;height:number;cellSize:number}):ArrayLike<number>|{heights:ArrayLike<number>}
  computeHeightfieldNormals(heights:Float32Array,width:number,height:number,cellSize:number):ArrayLike<number>|{normals:ArrayLike<number>}
  hydraulicErosion?(heights:Float32Array,width:number,height:number,options:Record<string,unknown>):unknown
}
export interface HeightfieldKernelAdapter {
  generateChunk(options?:HeightfieldOptions):{heights:Float32Array;normals:Float32Array;width:number;height:number}
  erode(heights:Float32Array,width:number,height:number,options?:Record<string,unknown>):Float32Array
}
export function createHeightfieldKernelAdapter(kernels:HeightfieldKernels):HeightfieldKernelAdapter
export interface GrowthOptions {
  seed?:number
  /** Horizontal sample spacing in metres, default 0.22. */
  spacing?:number
  /** Minimum Y component of the unit face normal, default 0.52. */
  minUp?:number
  minY?:number; maxY?:number; waterLevel?:number|null
  /** Triangle numbers relative to the supplied index buffer. */
  triangles?:readonly number[]|Uint16Array|Uint32Array
}
export interface GrowthSite {
  /** Stable horizontal cell ID at a fixed spacing. Heights follow the mesh. */
  key:string; x:number; y:number; z:number; normal:XYZ
  soil:number; wet:number; fracture:number; cover:number
}
export function growthSites(shape:Patch & {masks?:Uint8Array},options?:GrowthOptions):GrowthSite[]
export interface Shape {positions: Float32Array; indices: Uint16Array | Uint32Array; rockPositions?: Float32Array; pigment?: Float32Array}
export interface Surface extends Shape {colors: Float32Array; normals: Float32Array; material: Rock}
export interface Bounds {min: XYZ; max: XYZ}
export interface Audit {boundaryEdges:number; degenerateTriangles:number; windingConflicts:number; signedVolume:number; triangles:number; vertices:number}
export interface Geology {seed?: number; rock?: Rock; lod?: Tier}
export interface Stone extends Geology {
  id:string
  kind?:Kind
  detailCap?:Tier
  segments?:number
  source?:XYZ
  size?:XYZ
  x?:number
  z?:number
  yaw?:number
  tilt?:number
  roll?:number
  embed?:number
  weathering?:number
  age?:number
  transport?:number
  toolMarks?:boolean
  /** Linear RGB factors on the rock color. */
  pigment?:XYZ
  restOn?:string[]
  mask?:boolean
  apron?:number
}
export interface Station {id?:string; toe:XYZ; crest:XYZ}
export interface Lining {id:string; stations:Station[]; depth?:number; seed?:number; rock?:Rock; mask?:boolean}
export type Formation='wall'|'shelf'|'pillar'|'alcove'
export interface Detachment extends Pick<Stone,'x'|'z'|'yaw'|'tilt'|'roll'|'embed'|'age'|'mask'|'apron'> {
  id?:string; source:XYZ; size:XYZ
}
export interface Cliff extends Geology {id?:string; cut?:boolean; form?:Formation; mask?:boolean; embed?:number; apron?:number; targetTriangles?:number; reduction?:'quadric'|'midpoint'; profile?:'game'|'full'; detach?:Detachment}
export interface Outcrop extends Shape {
  detached?:Shape & {seam:Uint32Array; wallSeam:Uint32Array; bounds:Bounds; audit:Audit}
  peak:XYZ
  profile:'game'|'full'
  rock:Rock; seed:number; lod:Tier; cut:boolean; form:Formation; bounds:Bounds; audit:Audit
  triangles:number; cellSize:number; initialTriangles:number; reductionAccepted:boolean
}
export interface Section {
  terrain?:Terrain; lining?:Omit<Lining,'id'>
  id:string; area?:XZ[]; line?:XZ[]; width?:number; count?:number
  kind?:Kind; rock?:Rock; diameter?:[number,number]
  settings?:Pick<Stone,'embed'|'weathering'|'age'|'transport'|'toolMarks'|'tilt'|'roll'|'mask'|'apron'|'detailCap'|'segments'>
}
export interface Input extends Geology {
  joints?:boolean
  occlusion?:OcclusionSettings
  revision?:number; cellSize?:number; metresPerPixel?:number
  formations?:PlacedFormation[]; water?:Water
  terrain?:Terrain; exclude?:XZ[][]; pieces?:Stone[]; sections?:Section[]; cliff?:Cliff; linings?:Lining[]
}
export type FormationKind='arch'|'landform'|'basalt'|'concretion'|'hoodoo'|'tsingy'|'tufa'
export type FormationForm='tafoni'|'fold'|'graniteTor'|'talus'|'pavement'|'mesa'|'seaStack'|'gate'|'bridge'|'seaArch'|'organ'|'rosette'|'causeway'|'whole'|'split'|'trovant'|'spires'|'goblins'|'chimneys'|'mushroom'|'corridor'|'maze'|'blade'|'lump'|'pillar'|'ledge'
export interface FormationOptions {
  kind?:FormationKind; form?:FormationForm; seed?:number; id?:string; lod?:Tier; size?:XYZ
  /** Metres of closed rock below the ground. */
  root?:number
  /** Basalt: 0 is a slow lava lake with stout columns, 1 is a chilled flow. */
  cooling?:number
  bend?:number
  /** Tufa: 0 is dense, 1 is full of caves and pits. */
  porosity?:number
  /** Concretion: opening of the shrinkage cracks. */
  shrinkage?:number
  /** Trovant: number of merged cementation centres. */
  growth?:number
  /** Hoodoos, arches and landforms: recession, joint opening or debris accumulation. */
  erosion?:number
  count?:number
  /** Tsingy: depth of the flutes and width of the joints. */
  rain?:number
}
export interface PlacedFormation extends FormationOptions,Pick<Stone,'x'|'z'|'yaw'|'tilt'|'roll'|'embed'|'age'|'restOn'|'mask'|'apron'|'detailCap'> {id:string; loose?:boolean}
export interface FormationPart {start:number;count:number;vertex:number;vertices:number}
export interface FormationShape extends Shape {
  pigment:Float32Array; rockPositions:Float32Array; fresh?:Uint32Array; parts:FormationPart[]
  /** Overlapping vertex ranges for narrow convex prisms around the arch opening. */
  collisionBands?:Array<{vertex:number;vertices:number}>
  kind:FormationKind; form:FormationForm; rock:Rock; seed:number; lod:Tier; size:XYZ; bounds:Bounds; peak:XYZ; audit:Audit; triangles:number
}
export function formation(options?:FormationOptions):FormationShape
export const formations:Record<FormationKind,{rock:Rock;materials?:Partial<Record<FormationForm,Rock>>;process:'cooling'|'shrinkage'|'erosion'|'rain';value:number;forms:Partial<Record<FormationForm,XYZ>>}>
export function processOf(kind:FormationKind,form?:FormationForm):'cooling'|'shrinkage'|'growth'|'erosion'|'rain'
export function columnWidth(cooling:number):number
export const tsingyCrest:number
export interface Water {line:XYZ[];up?:XYZ}
export function waterDistance(positions:Float32Array,water:Water):Float32Array
export interface Collider {footprint:XZ[];bottom:number;top:number}
export interface Mask {footprint:XZ[];contactFootprints?:XZ[][];depth:number;apron:number}
export interface Contact {base:string|null; x:number; y:number; z:number}
export interface Placement {
  id:string; footprint:XZ[]; collision:Bounds; bottom:number; top:number; growth:number[]
  mask?:Mask; supports:Contact[]; tilt?:number; audit?:Audit; cellSize?:number; peak?:XYZ
  /** Separate ground contact outlines for a fixed arch, in world space. */
  contactFootprints?:XZ[][]
  /** Share of the footprint above a terrain patch. */
  coverage?:number
  /** One convex prism per column, tower, blade or band of a continuous arch. */
  colliders?:Collider[]
}
export interface Part extends Placement {material:Rock; cell:string; tint?:number}
export interface Range {id:string; material:Rock; start:number; count:number; vertex:number; vertices:number}
export interface Batch extends Shape {colors:Float32Array; normals:Float32Array; ranges:Range[]}
export interface OcclusionSettings {resolution?:number;directions?:number;radius?:number;groundY?:number|null}
export function bakeOcclusion(data:Shape & {normals:Float32Array},settings?:OcclusionSettings):Float32Array
export interface Cell extends Batch {material:Rock; key:string;visibility?:Float32Array;exposure?:Uint8Array;joints?:Float32Array;waterDistance?:Float32Array}
export function visibleIndices(cell:Cell,terrain:Terrain,options?:{clearance?:number}):Pick<Cell,'indices'|'ranges'> & {removedTriangles:number}
export interface Fine {id:string; x:number; z:number; diameter:number; area:number; material:Rock; color:XYZ}
export type Grain=Pick<Fine,'material'|'diameter'>
export interface GravelOptions {seed?:number;rock?:Rock;resolution?:number;tile?:number}
export function gravelData(fines:Grain[],options?:GravelOptions):{albedo:Uint8Array;normals:Uint8Array;resolution:number;tile:number;rock:Rock}
export interface Result {
  revision:number; lod:Tier; cells:Cell[]; objects:Part[]; fines:Fine[]
  metrics:{bytes:number;triangles:number;drawCalls:number}
}
export const lithologies: Record<Rock,{color:XYZ;roughness:number;tile:number}>
export function bed(x:number,y:number,z:number):number
export function sediment(x:number,y:number,z:number):number
export function elbeBed(x:number,y:number,z:number):number
export function laminaData(size?:number,seed?:number):Uint8Array
export function sandstonePores(size?:number,seed?:number):Uint8Array
export function grain(rock:Rock,x:number,y:number,z:number):number
export function stream(seed:number,id:string,channel:string):()=>number
export function outcrop(options?:Cliff):Outcrop
export function piece(options?:Partial<Stone>):Shape
export function finish(shape:Shape,rock?:Rock,tint?:number):Surface
export function batch(parts:(Surface & {id:string})[]):Batch
export function compile(input?:Input):Result
export function auditMesh(p:Float32Array,i:Uint16Array|Uint32Array):Audit
/** NaN outside a patch or in one of its holes. */
export function heightAt(grid:Terrain|undefined,x:number,z:number):number
export function hull(points:XZ[]):XZ[]
export function inside(x:number,z:number,polygon:XZ[]):boolean
export function excluded(x:number,z:number,radius:number,polygons:XZ[][]):boolean
export function settle(raw:Shape,spec:Stone,grid?:Terrain,parents?:(Shape & {id:string})[]):Placement
export function fixedSurface(raw:Shape,spec:{id:string;mask?:boolean;embed?:number;apron?:number},grid?:Terrain):Placement
export function sampleMask(mask:Mask,x:number,z:number):{depression:number;gravel:number}
export function scatter(section:Section,world?:Input):Stone[]
export function talusFan(fan:Section & {origin:XZ;length:number;width:number;yaw?:number},world?:Input):Stone[]
export function lining(options:Lining):Shape
export interface SectionPlan {signature:string;pieces:Stone[]}
export function planSections(input:Input,cache?:Map<string,SectionPlan>):{pieces:Stone[];changed:string[];removed:string[]}
export class Corridor {
  plans:Map<string,SectionPlan>
  batches:Map<string,Result>
  update(input:Input):{changed:string[];removed:string[];batches:Map<string,Result>}
}
/** A length in metres, or a function of the distance along the path and the place in XZ. */
export type AlongPath=number|((s:number,x:number,z:number,normal?:[number,number])=>number)
export interface SlateSpot {position:XYZ; normal:XYZ}
export interface SlateOptions {
  /** XZ points. The open side lies to the right of the path seen from above. */
  path:[number,number][]; foot?:AlongPath; top?:AlongPath; out?:number|((s:number)=>number)
  sheer?:boolean; dip?:XYZ; rough?:number; joint?:number; lod?:Tier; step?:number; plate?:number; seed?:number; id?:string
}
export interface SlateFace {
  id:string; lod:Tier; seed:number; positions:Float32Array; normals:Float32Array; colors:Float32Array; indices:Uint32Array
  triangles:number; bounds:Bounds; ledges:SlateSpot[]; cracks:SlateSpot[]
}
export function slateFace(options:SlateOptions):SlateFace

export type SoilType='turf'|'topsoil'|'clay'|'sand'|'gravel'|'loess'|'chalk'|'weatheredRock'|'bedrock'|'ash'|'cultural'
export interface SoilLayer {
  type:SoilType; thickness:number; waviness?:number; dip?:number; color?:XYZ
  boundary?:'sharp'|'gradual'
  lenses?:{type:SoilType; at:number; width:number; thickness:number}[]
}
export interface SoilOptions {
  id?:string; seed?:number; lod?:Tier; path:XZ[]; closed?:boolean; top?:AlongPath
  preset?:'loessOverGravel'|'clayOverChalk'|'riverTerrace'|'forestBrownEarth'
  layers?:SoilLayer[]; toolMarks?:boolean; slumps?:boolean; profile?:'game'|'full'
}
export interface SoilProfile extends Shape {
  id:string; seed:number; lod:Tier; length:number; closed:boolean; stations:number[]
  triangles:number; bounds:Bounds; normals:Float32Array; colors:Float32Array; indices:Uint32Array
  boundaries:{type:SoilType; top:XYZ[]; bottom:XYZ[]; start:number; count:number}[]
}
export function soilProfile(options:SoilOptions):SoilProfile

export type CliffLineKind='loess'|'chalk'|'sandstone'|'slate'
export interface CliffLineStation {
  id:string; toe:XYZ; crest:XYZ
}
export interface CliffLineOptions {
  id?:string; stations:CliffLineStation[]
  /** Increasing horizontal direction. Inferred from the first setback or, for vertical banks, from the end toes. */
  axis?:XZ
  kind?:CliffLineKind; seed?:number; depth?:number; erosion?:number; waterLevel?:number|null; lod?:Tier
}
export interface CliffLineSection {id:string; first:number; steps:number}
export interface CliffLine {
  id:string; kind:CliffLineKind; lod:Tier; seed:number; depth:number; waterLevel:number|null; rows:number
  sections:CliffLineSection[]; changed:string[]; removed:string[]
  positions:Float32Array; normals:Float32Array; colors:Float32Array; indices:Uint16Array|Uint32Array
  /** Four bytes per vertex for soil, wetness, cuts and green cover. */
  masks:Uint8Array
  /** One XYZ pair and bend value per sampled column. */
  toe:Float32Array; crest:Float32Array; bend:Float32Array
  bounds:Bounds; triangles:number
}
/** Use a separate cache per cliff line. Its values are owned by cliffLine. */
export type CliffLineCache=Map<string,unknown>
export function cliffLine(options:CliffLineOptions,cache?:CliffLineCache):CliffLine

export function isPatch(grid:Terrain|null|undefined):grid is Patch
export function checkPatch(patch:Patch):void

export interface HeightfieldChunkOptions {
  width?:number
  height?:number
  cellSize?:number
  [key:string]:unknown
}
export interface HeightfieldChunk {
  heights:Float32Array
  normals:Float32Array
  width:number
  height:number
}
export interface HeightfieldKernels {
  generateHeightfield(options:HeightfieldChunkOptions & {width:number;height:number;cellSize:number}):Float32Array|{heights:ArrayLike<number>}|ArrayLike<number>
  computeHeightfieldNormals(heights:Float32Array,width:number,height:number,cellSize:number):Float32Array|{normals:ArrayLike<number>}|ArrayLike<number>
  hydraulicErosion?(heights:Float32Array,width:number,height:number,opts?:Record<string,unknown>):unknown
}
export interface HeightfieldKernelAdapter {
  generateChunk(options?:HeightfieldChunkOptions):HeightfieldChunk
  erode(heights:Float32Array,width:number,height:number,opts?:Record<string,unknown>):Float32Array
}
export function createHeightfieldKernelAdapter(kernels:HeightfieldKernels):HeightfieldKernelAdapter

export type GorgeMaterial='gohrisch'|'limestone'|'sandstone'
export interface GorgeStation {
  id:string
  /** River datum in metres, Y up. Left and right follow the direction of travel. */
  center:XYZ
  width:number; left:number; right:number
  /** Options on the interval starting here. */
  fall?:'left'|'right'
  /** A linked group of erosion hollows at the foot of the selected wall. */
  recess?:'left'|'right'
  chock?:boolean
}
export interface GorgeOptions {
  stations:GorgeStation[]
  material?:GorgeMaterial; seed?:number; lod?:Tier
  /** Tier overrides by outgoing station ID. */
  levels?:Record<string,Tier>
  /** Whitelist of outgoing station IDs, in any order. */
  active?:readonly string[]
  /** Reconstruct the unbroken wall when false. */
  rockfall?:boolean
  /** Loose stones per reach, 0 to 96. */
  scree?:number
}
export interface GorgeRange extends Range {
  /** Index counts at the start of this range, face only and face plus rim. */
  front:number; visible:number
  grid?:{columns:number[];levels:number[];rows:number;lip:number[]}
}
export interface GorgeSection {
  id:string; lod:Tier
  rock:Omit<Cell,'ranges'> & {ranges:GorgeRange[];rockPositions:Float32Array;masks:Uint8Array;visibility:Float32Array;exposure:Uint8Array}
  bed:Surface & {masks:Uint8Array}
  /** Interleaved x, y, z, half width of the channel. */
  line:Float32Array
  placements:Placement[]
  /** Interleaved global wall and fallen block vertex IDs in rock. */
  fracture?:{side:'left'|'right';pairs:Uint32Array}
}
export interface GorgeResult {
  sections:GorgeSection[]; changed:string[]; removed:string[]
  metrics:Result['metrics']
}
export type GorgeCache=Map<string,{signature:string;layout:string;section:GorgeSection}>
export function gorge(options:GorgeOptions,cache?:GorgeCache):GorgeResult
/** The fine topology projected onto the corresponding lower-detail wall. */
export function gorgeMorph(fine:GorgeSection,coarse:GorgeSection):GorgeSection['rock']
export interface GorgeAnchor extends GrowthSite {
  /** Stable station, wall and lattice address. Only the vertex index and normal depend on the tier. */
  key:string; side:'left'|'right'; vertex:number
}
export function gorgeAnchors(section:GorgeSection):GorgeAnchor[]
