# GeoloJS guide

[Stone surfaces](#stone-surfaces) · [Strange formations](#strange-formations) · [Slate along a line](#slate-along-a-line) · [One plan, three resolutions](#one-plan-three-resolutions) · [Gohrisch weathering](#gohrisch-weathering) · [A matching break](#a-matching-break) · [Closed rock and game rendering](#closed-rock-and-game-rendering) · [Ground and contacts](#ground-and-contacts) · [Streams and moisture](#streams-and-moisture) · [Road interface](#road-interface) · [Three.js and workers](#threejs-and-workers) · [Reproducible checks](#reproducible-checks)

## Stone surfaces

The demo keeps each choice in the address bar. **Help → Copy scene link** captures the scene, variation, surface, detail, slider positions and other selections. Browser Back and Forward revisit earlier choices. The camera starts at its default angle when you reopen a link. **High**, **Mid** and **Low detail** select the `near`, `mid` and `far` meshes at the same camera distance. **Light mesh** uses the `game` profile, while **Full mesh** uses `full`.

Choose **Shape** in **Cliff & creek**, **Cross-section**, **Individual stones** or **Field edge** to load a rock with its natural appearance. Use **Surface** to compare finishes on the same shape. Picking a rock again restores its own surface. A link such as `?surface=gneiss&view=stones` selects a suggested host. Add `&rock=limestone` to choose another. The host still determines fracture, bedding, collision, placement and the underlying vertex colors.

```js
import { compile, surfaceData, surfaceTypes } from 'geolojs'
import { mesh } from 'geolojs/three'
import { surfaceMaps, stoneMaterial } from 'geolojs/webgpu'

const type = 'gneiss'
const rock = surfaceTypes[type].rock
const data = surfaceData(type, { size: 512, seed: 421 })
const surface = surfaceMaps(data)
const material = stoneMaterial(rock, { surface })
const site = compile({ rock, pieces: [{ id: 'erratic', kind: 'boulder' }] })
for (const cell of site.cells) scene.add(mesh(cell, material))
```

| Key | Surface detail | Tile width in metres |
| --- | --- | ---: |
| `gneiss` | Folded light and dark mineral bands | 1.62 |
| `slate` | Blue-grey cleavage planes and rusty edges | 1.24 |
| `marble` | Branching grey seams in pale stone | 1.74 |
| `feldspar` | Pink feldspar, quartz and dark mica | 0.68 |
| `dune` | Cross-bedded buff sandstone | 1.95 |
| `travertine` | Pores along pale carbonate beds | 1.16 |
| `lava` | Dark vesicular basalt with weathered rims | 0.84 |
| `conglomerate` | Rounded clasts in a sandy matrix | 1.38 |
| `laterite` | Rust-red nodules and cavities | 1.02 |
| `varnish` | Patchy, dark desert varnish over warm sandstone | 1.82 |

`surfaceData` runs in Node or a worker. Choose an integer side length from 32 to 2048 pixels. The two transferable RGBA8 arrays take 8 bytes per texel, or 2 MiB together at 512² before mipmaps. `albedo` stores linear RGB with opaque alpha. In `normalRoughness`, RG encode tangent normal XY in [0, 1], B stores roughness and A stores height. Decode XY with `2 * rg - 1` and take positive Z. Interpolate between `heightRange[0]` and `heightRange[1]` in metres with normalized alpha. The demo uses normals for relief and keeps every vertex in place.

`surfaceMaps` wraps the buffers in two repeating textures. Share them between materials and dispose of `surface.map`, `surface.normalRoughness` and the materials when finished. When a cell carries `rockPositions`, set `sourceCoordinates: true` to keep the surface on a moving fragment. The optional `weather` map adds exposure, water and growth. The demo tints unresolved gravel with the mean color of the selected finish. **Download 3D** in **Rock formations** exports a GLB with vertex colors only.

## Strange formations

```js
import { compile, formation } from 'geolojs'

const site = compile({
  seed: 42, lod: 'mid', terrain,
  formations: [
    { id: 'pipes', kind: 'basalt', form: 'organ', cooling: .35, size: [9, 5.4, 3] },
    { id: 'gorge', kind: 'tsingy', form: 'corridor', rain: .6, x: 14, yaw: .4 },
    { id: 'ball', kind: 'concretion', form: 'split', shrinkage: .5, x: -7, size: [1.9, 1.8, 1.9] }
  ],
  pieces: [{ id: 'drum', kind: 'drum', rock: 'basalt', x: 2, z: 3, size: [1.1, .45, .43], embed: .08 }]
})
for (const { id, colliders } of site.objects) if (colliders) addPrisms(id, colliders)

const blade = formation({ kind: 'tsingy', form: 'blade', lod: 'near' })
```

| `kind` / rock | `form` | Process, 0 to 1 | Default triangles near / mid / far |
| --- | --- | --- | ---: |
| `basalt` / basalt | `organ` | `cooling` | 27,852 / 13,368 / 6,812 |
| | `rosette` | | 25,118 / 7,484 / 3,816 |
| | `causeway` | | 28,684 / 7,818 / 4,340 |
| `concretion` / concretion | `whole` | `shrinkage` | 4,620 / 2,200 / 660 |
| | `split` | | 5,370 / 2,258 / 794 |
| | `trovant` | `growth` | 5,120 / 1,280 / 320 |
| `hoodoo` / badland | `spires` | `erosion` | 26,572 / 10,248 / 2,456 |
| | `goblins` | | 17,248 / 6,552 / 1,700 |
| | `chimneys` | | 7,984 / 3,384 / 964 |
| | `mushroom` | | 4,200 / 1,584 / 320 |
| `tsingy` / karst | `corridor` | `rain` | 16,848 / 5,616 / 1,152 |
| | `maze` | | 14,400 / 4,800 / 992 |
| | `blade` | | 648 / 216 / 192 |
| `tufa` / tufa | `lump` | `porosity` | 5,120 / 1,280 / 320 |
| | `pillar` | | 5,120 / 1,280 / 320 |
| | `ledge` | | 5,120 / 1,280 / 320 |

The counts are for seed 42. Fast cooling makes more and slimmer columns and can double the basalt counts. Rebuild cached formations and granite outcrops when upgrading from the initial 0.5 release. Basalt columns now retain the same break positions and count across tiers, including the upper tier of the organ pipes.

- A formation is a set of closed bodies in one buffer. `parts` gives the index and vertex range of each column, tower or blade. Parts overlap where rock meets rock. There is no lattice behind these shapes, so edges stay crisp at low counts.
- `compile` returns `colliders`, one convex prism per part with an XZ `footprint`, `bottom` and `top`. The prisms leave the tsingy passage free for a body of 0.3 m radius. They enclose undercuts, so use the mesh where a player should stand below a mushroom cap.
- `formations` lists the kinds, forms, default sizes and process values. `processOf(kind, form)` names the control. `columnWidth(cooling)` gives the mean column width in metres.
- Formations stand in the ground by `root` metres, 0.7 by default. Concretions and tufa lie loose and settle like other stones. Set `loose` to choose.
- Each formation dimension must be positive and at most 32 m. The standard sizes fit within 9 m.
- For a tufa cascade, use `restOn` to place a `ledge` across supporting pieces. Use `loose: false` and an `embed` for upright pillars. Pockets darken the vertex colors. The material uses the `weather` map to resolve fine pores.
- `kind: 'drum'` on a piece makes a broken column segment. Set `pigment: [r, g, b]` on a piece to tint talus like its parent formation.

## Soil profiles

```js
import { soilProfile } from 'geolojs'
import { mesh, soilMaterial } from 'geolojs/three'

const cut = soilProfile({
  path: [[0, 0], [2, 0], [4, .45]], top: 1.9, seed: 42, toolMarks: true,
  layers: [
    { type: 'turf', thickness: .08 },
    { type: 'topsoil', thickness: .28, boundary: 'gradual' },
    { type: 'clay', thickness: .65, waviness: .08, dip: .02,
      lenses: [{ type: 'sand', at: 1.4, width: 1.2, thickness: .14 }] },
    { type: 'chalk', thickness: .89 }
  ]
})
scene.add(mesh(cut, soilMaterial()))

// Seat a marker on the clay contact at the first sample past one metre.
const i = cut.stations.findIndex(s => s >= 1)
const clay = cut.boundaries.find(b => b.type === 'clay')
marker.position.set(...clay.top[i])
```

[Open the example locally](http://127.0.0.1:8796/soil.html). Choose a preset and orbit or zoom. Try `?preset=clayOverChalk&view=close` or change the view to `roots`, `toe`, `eye` or `far`. The console reports generation time, submitted triangles and calls per build.

- Pass a two-point XZ line or points sampled along a curve. The exposed side lies to the right as seen from above (+Z along +X). Set `closed: true` for the inside of a pit. Either winding works. Sampling starts at the first point and follows positive signed area in XZ around a pit. The floor, backfill and surrounding ground belong to the host. Leave space for up to .38 m of debris and avoid tight folds or self-crossing paths.
- `top` is a Y coordinate (default 0) or a function of distance, X and Z. Use local coordinates in metres and a continuous top around closed loops. The default `lod` is `near` (about 12 mm between samples), with `mid` (25 mm) and `far` (55 mm) for distance. Details are resampled per tier. A cut can contain up to 1.2 million wall grid samples before decoration.
- Omit `layers` and choose `preset` from `loessOverGravel` (default), `clayOverChalk`, `riverTerrace` or `forestBrownEarth`. Custom layers run from top to bottom. Types are `turf`, `topsoil`, `clay`, `sand`, `gravel`, `loess`, `chalk`, `weatheredRock`, `bedrock`, `ash` (burnt deposit) and `cultural`. Override `color` with linear RGB.
- Each lower boundary follows cumulative nominal `thickness`. Add `waviness` in metres (default .065) and `dip` as vertical drop per metre along the line from its midpoint, or along +X from the first point for a pit. The layer retains at least 35% of nominal thickness to keep contacts ordered. Set both to zero throughout for constant thickness. A `sharp` contact keeps distinct colours. A `gradual` contact blends them over roughly 95 mm on each side.
- A lens sits within its host, centred near path distance `at` with full `width` along the line and nominal vertical `thickness`. Its sediment changes the exposed material and relief. Small lenses need several grid samples to resolve. Set `slumps: false` for an undisturbed foot or `toolMarks: true` for a freshly cut face.
- `boundaries` follows layer order. Each entry contains `type`, XYZ polylines `top` and `bottom`, and `start` and `count` in index elements including decoration. The polylines sample the wall itself, excluding projecting stones and roots. Interpolate adjacent samples by `stations` for intermediate distances. Close a pit by joining the last sample to the first at `length`. Lenses have no separate boundary entry.

The core returns indexed geometry with linear vertex colours. The optional WebGL `soilMaterial()` adds fine, non-tiled grain in metre-scale model coordinates. Keep mesh scale at one. Use the plain `mesh(cut)` for a renderer-independent vertex colour preview in Three.js.

The presets are illustrative. For horizon order and colour contrasts, compare the [Jacobs et al. observations](https://github.com/ncss-tech/aqp/blob/master/inst/example-data/jacobs2000-hz-data.csv) (dark Ap over higher-chroma Btc) and [Bergstrom et al. profiles](https://github.com/ncss-tech/aqp/blob/master/misc/example-data/bergstrom2019/horizon-data.csv) (A, Bw and C horizons). Colours are artistic approximations.

## Slate along a line

```js
import { slateFace } from 'geolojs'
import { mesh } from 'geolojs/three'

const face = slateFace({
  path: [[0, 0], [5, .4], [9, -1]], // XZ, the open side lies to the right seen from above
  foot: (s, x, z) => ground(x, z), top: s => 2.4 + .3 * Math.sin(s),
  out: .9, dip: [.35, .86, .25], lod: 'near', seed: 42
})
scene.add(mesh(face))
```

`slateFace` builds a slate or schist face below a wall, beside a road or on a slope: tilted plates broken off at different depths, joints across them and a ragged top.

- `foot`, `top` and `out` are metres or functions of the distance `s` along the path. `out` tells how far the rock stands out at the foot. It leans back towards the top. `sheer: true` keeps it steep.
- `dip` is the upward normal of the bedding. Use the same value for all faces of a site, so the beds run through.
- `rough` is how unevenly the plates break off, `joint` scales the distance between the joints across them. `rough: .2, joint: 3` gives long, smooth slabs worn by feet and water.
- `lod` sets the column width and plate thickness: 0.16 and 0.13 m near, 0.3 and 0.24 m mid, 0.6 and 0.48 m far. `step` and `plate` override them.
- A face is limited to 4,096 path columns, 4,096 plate intervals and 50,000 column/interval intersections. Reduce `step` or `plate`, or split a longer face into sections.
- The tiers share their beds, colours and mean outline. Single plates and peaks differ, so switch tiers at a distance.
- `ledges` and `cracks` list places with a `position` and an outward `normal`, for ferns, grass and moss.
- The surface is open at the back and below. Let it meet a wall or the ground there. It has no collider and does not go through `compile`.

The six metre long and three metre high face of the tests with the default seed has 3,476, 1,120 and 328 triangles.

## One plan, three resolutions

```js
import { compile, sampleMask } from 'geolojs'

const plan = {
  seed: 42, rock: 'sandstone',
  pieces: [
    { id: 'fallen', kind: 'slab', x: -1, z: 2.4, size: [1.7, .31, .88],
      yaw: .3, age: .04, weathering: .1, embed: .05, mask: true,
      source: [-1, 1.26, 1.19], segments: 16 },
    { id: 'washed', kind: 'pebble', x: 1.5, z: 3, size: [.21, .1, .17], transport: 1 }
  ],
  cliff: { profile: 'game', form: 'wall', cut: false }
}
const result = compile({ ...plan, lod: 'near' })
const { cells, objects, metrics } = result
console.log(metrics, sampleMask(objects[0].mask, -1, 2.4))
```

All coordinates use local metres with Y up. Paths and polygons use [x, z]. Sizes and station coordinates use [x, y, z]. Angles are radians. Each object needs a unique string ID. Form, fracture, scattering, patina and tooling use independent deterministic streams. A standard piece uses 320 triangles at `near`, 110 at `mid` and 42 at `far`. Each refinement retains the preceding vertices. Set `detailCap: 'mid'` or `'far'` on individual pieces to limit the cost of smaller gravel.

- `piece(options)` returns centered positions and indices. Available kinds are `field`, `slab`, `boulder`, `talus`, `pebble`, `chip`, `menhir`, `capstone` and `drum`. Age, weathering and transport range from 0 to 1. Set `toolMarks: true` for small strike marks.
- Set `segments` to a multiple of eight between 8 and 64 for a close-up stone. Six welded charts sample intersections of sloped joint planes. At the three tiers a chart uses `segments`, `segments / 2` or `segments / 4` divisions per edge, giving 12 times the squared division count in triangles per stone. Use this selectively for large, visible pieces.
- `outcrop({ rock, seed, lod, cut, form })` returns connected bedrock, a crest landmark, metric lattice spacing, bounds and a topology audit. A vertical cut retains the positive-Z half at z = 0. Bedding continues across that face. All rock types support `wall`. Red sandstone also offers `shelf` and `pillar`. The reference wall is roughly 12 m wide.
- Use `outcrop({ rock: 'gohrisch', form: 'alcove', profile: 'game' })` for a roughly four-metre high alcove. Its near, mid and far triangle targets are 8,960 / 3,584 / 1,216. The low Gohrisch `wall` targets 7,040 / 2,816 / 960. Use the same rock key for pieces, talus, gravel and the material. `elbeBed(x,y,z)` returns height relative to the gently dipping beds.
- A positive `cliff.targetTriangles` requests a reduction pass. The default `quadric` mode collapses edges to existing vertices, checks local connectivity and face orientation, and protects the summit, cut plane and both sides of the break. Gohrisch runs a separate local rounding step after reduction. Set `reduction: 'midpoint'` for the earlier reducer. A budget can be exceeded to preserve topology. Zero disables reduction. The library defaults to `profile: 'full'` with a 63,000 triangle target for an uncut mid-tier wall.
- Supply `source: [x,y,z]` on a loose piece to preserve the original geological coordinates during placement. The source locates its centre before movement. Local `roll` around X precedes `tilt` around Z, followed by `yaw` in XZ and translation. Menhirs receive a quarter turn from their original horizontal orientation. The piece is generated separately from the wall. A source location does not subtract a matching volume from the wall.
- `finish(shape, rock)` adds linear RGB colors, unit normals and material identity. `compile` combines these arrays into one indexed buffer per occupied XZ cell and rock type. By default the entire plan occupies one cell. Set `cellSize` in metres to subdivide. Cell membership follows the piece center.
- `ranges` records each part's first index, index count, first vertex and vertex count. Positions, normals and colors are Float32 arrays. Indices use Uint16 or Uint32 according to the batch size. The byte count covers all returned mesh buffers and excludes object metadata, scratch space, textures and GPU overhead.
- A cell containing source coordinates carries `rockPositions` for all vertices at 12 extra bytes per vertex. Other pieces in that cell use their placed coordinates. Enable `occlusion: { groundY: 0, radius: .84, directions: 16, resolution: 256 }` to bake local accessibility and exposure for five additional bytes per vertex. The Three adapter expands the one-byte exposure into a scalar float for WebGPU. The default field-edge benchmark allocates neither optional channel.
- Set `joints: true` to sample the same warped primary fractures on sandstone and limestone at every tier. The optional `joints` buffer stores a signed transverse offset in metres and the local intensity per vertex, eight bytes in total. The shader resolves a filtered hairline inside each triangle. Inspect it with `?debug=joints`.
- `objects` contains convex footprints, minimum and maximum Y, an AABB, support coordinates, material IDs and local triangle numbers for upward faces above terrain. Add `range.start + 3 * triangle` to locate the first index. Growth faces are candidates. A host may need to reject surfaces occluded by other objects. The example uses these faces for ferns and also clips raised moss patches to shaded, weathered rock. These are separate demo meshes.

## Gohrisch weathering

Dipping beds split along short planes. Small cavities cluster on exposed faces, including the back of the arch. The generator removes unsupported fins before it extracts the surface. During reduction it spends more triangles on the exposed rock and rejects contractions that would fold adjacent faces together. A local pass blunts remaining tips while keeping the bounds and section fixed. Rebuild cached Gohrisch geometry when upgrading from 0.3.1.

Use [vertex colors alone](https://maxliebscher.github.io/GeoloJS/?rock=gohrisch&raw) to inspect the shape. The overhang, recesses and larger scars are part of the closed mesh used for contact. Millimetre-scale grains, short partings and chipped edges in the pore map affect shading only.

Run `npm run benchmark:gohrisch` to check both forms at three levels of detail for seeds 42, 73 and 937. Parallel rays along each axis recover solid intervals. The test flags a fin when a layer under 10 cm thick persists across a 5 × 5 neighbourhood on an 18 mm grid. This distinguishes a thin sheet from the tip of a rounded ledge. A separate test checks pointed vertices and abrupt changes of face direction. The checks cover the sampled meshes. Custom seeds and budgets can still produce thin features.

## A matching break

```js
import { outcrop, compile } from 'geolojs'

const cliff = {
  detach: {
    id: 'fall', source: [-1.72, 1.48, .61], size: [1.67, .33, 3.18],
    x: -1.67, z: 2.41, tilt: .022, yaw: -.31, embed: .16
  }
}
const wall = outcrop({ ...cliff, lod: 'mid' })
const { seam, wallSeam } = wall.detached
const placed = compile({ cliff, lod: 'mid', occlusion: { groundY: 0 } })
```

`cliff.detach` carves one bedding-aligned block from the same scalar field as the outcrop. The size describes the cutting volume in metres. The actual outline follows the existing rock face and joints. Choose a volume crossing a free face, thick enough to resolve at the coarsest tier. A cut that misses the rock or is completely enclosed raises a range error.

`outcrop` returns the wall and `detached` in the same source frame. Vertex `seam[i]` on the slab matches `wallSeam[i]` on the wall. The two sides of the break have opposite winding. `compile` instead places the slab before other loose pieces so they can rest on it. It keeps original positions in `rockPositions` and marks fresh faces in the optional exposure channel. The demo's section slider translates the cut slice along Z for inspection without regenerating the mesh. Use `?view=cut&pull=0` for the refitted view.

## Closed rock and game rendering

The rock is a hollow triangle shell enclosing a volume. It has no internal grid after extraction. **Cross-section** shows the newly exposed face at z = 0. Use **Flip** to inspect the opposite side. Select **Try sandstone slab** when working with another rock to jump straight to the detachable slab. The cut closes the section for volume queries and contact tests. A freestanding rock can be viewed from behind.

An opaque bank can hide much of the shell. Keep the original buffers for collision, contact queries and growth, then derive a shorter index list for drawing.

```js
import { visibleIndices } from 'geolojs'
import { mesh } from 'geolojs/three'

const draw = visibleIndices(cell, terrain, { clearance: .015 })
const rock = mesh({ ...cell, ...draw }, material)
```

The filter compares each candidate against the actual triangulated elevation grid. It keeps crossings, uncertain faces and geometry outside the finite grid. Draw ranges retain the original vertex IDs. Use the original index ranges for growth and all topology checks. Recompute the draw list when the terrain changes. Use this optimization only where the host actually draws the matching opaque ground.

Use `outcrop({ profile: 'game', form: 'wall', seed: 42, lod: 'mid' })` or set `cliff.profile` on a plan. All game tiers start from the same sampling lattice. The reducer pins the rim of the break and replays internal contractions on the loose slab. Vertices on the section plane can collapse within that plane. The detached section reserves extra triangles around the two rims at distance. A shelf or pillar targets 6,912 / 2,688 / 896 triangles.

The default sandstone creek at seed 42 uses one rock draw per tier. The wall is part of each rock total. The section is a separate view.

| Tier | Closed wall | All closed rocks | Rocks drawn above terrain | Section with slab |
| --- | ---: | ---: | ---: | ---: |
| Near | 12,288 | 28,886 | 25,608 | 13,068 |
| Mid | 4,608 | 12,606 | 11,669 | 5,176 |
| Far | 1,536 | 4,386 | 4,205 | 2,838 |

These are triangle counts. The demo limits small debris independently of the wall and covers fine aggregate with a metric material. `?closed` includes buried faces. `?closed&dense` disables the reduction pass on the selected lattice. `?profile=full` uses finer sampling for close inspection and targets 76,000 triangles near and 44,000 mid for the uncut creek wall.

The water reflects a coarse bank and the surroundings through a reduced planar view. Ripples follow the stream course and sampled bed depth. The surface omits fine debris from reflections and uses approximate optical absorption. Its phase advances during the camera traverse.

## Ground and contacts

Supply `terrain: { origin: [x,z], step: [dx,dz], rows }` with positive spacing and rectangular rows in increasing Z, each row in increasing X. The surface splits each cell along the upper-right to lower-left diagonal in array order. Samples clamp to the grid edge. Omit the grid for level ground.

If your terrain is an irregular mesh, pass its own triangles instead: `terrain: { positions, indices }`, Y up, with one height per XZ position. Stones then rest on the faces you draw, including any ridge between their vertices. Typed arrays pass through the worker. Each object reports `coverage`, the share of its footprint above supplied triangles. Below 1 the stone reaches past the border or over a hole, so send a wider patch. `heightAt` returns NaN there, and a stone with no ground at all raises a range error.

Loose pieces settle vertically. The solver tests projected facet intersections, including edge crossings. `embed` controls terrain penetration in metres. Use `restOn: ['left','right']` after defining earlier supports. A capstone without an explicit tilt searches for a two-contact angle around its transverse axis. A slab resting on one previous piece searches for an angle touching both the piece and the ground. Place supports along its local X axis. Inspect the returned contacts if a span is unreachable. This is a geometric placement solver. It does not simulate friction, tipping or arbitrary rigid-body collisions. Explicit pieces may overlap unless the host specifies their support relationships or keeps them apart.

Enable `mask` for a footprint with depth and apron. `sampleMask` returns positive depression in metres and a 0–1 gravel weight. The host chooses how to blend these into its terrain.

## Streams and moisture

A constant `waterline` suits a pond. For a stream, describe the surface along its course:

```js
const stage = uniform(0)
const site = compile({ pieces, terrain, water: { line: [[0, 1, 0], [10, .7, 1], [20, .4, 0]], up: [0, 1, 0] } })
const material = stoneMaterial('granite', { waterDistance: true, waterStage: stage, moss: .85 })
stage.value = .1 // 10 cm higher, same buffers
```

Each cell receives `waterDistance`, the signed height above the local water level in metres. Positive is dry. Wetness and the mossy bank band read the same value. Set `up` if the reach is rotated in world space. Pass your own TSL float node as `waterDistance` to use a level from your water simulation, or call `waterDistance(positions, { line, up })` yourself. The host still draws the water.

## Road interface

```js
import { Corridor, talusFan } from 'geolojs'

const road = new Corridor()
const section = {
  id: 'bend-7', kind: 'chip', diameter: [.035, .12], width: .56, count: 100,
  line: [[0, 0], [3, .4], [6, 1]],
  lining: { depth: .28, stations: [
    { id: 'p0', toe: [0,0,-1], crest: [0,2,-2] },
    { id: 'p1', toe: [3,0,-.6], crest: [3,2.4,-1.7] },
    { id: 'p2', toe: [6,0,0], crest: [6,2,-1] }
  ] }
}
const update = road.update({ sections: [section], lod: 'mid', metresPerPixel: .06 })
const terrain = { origin: [-2, 0], step: [4, 3], rows: [[.72, .9], [0, .18]] }
const debris = talusFan({ id: 'fan', origin: [0, 0], length: 3, width: 4, count: 24 }, { terrain })
```

The fan extends from its origin towards positive Z at zero yaw. A height grid steers fragments down the local slope. Each fragment carries a finite runout budget and can cross a small rise. The fan boundary, piece radius and exclusions constrain final placement. Without a grid the fan uses uniform area proposals. Pass the same grid to `compile` to settle the returned pieces.

Use a stable ID for each independently editable section. Pass either a line or an `area` polygon and optionally an array of `exclude` polygons. Density is bounded by available space; an explicit `count` is limited to 10,000 pieces per section. Exclusions reserve the full piece radius. Lining stations specify the finished toe and crest, ordered with the exposed face to the left of the path in XZ. Supply matching end profiles at adjacent cuts. The road system owns alignment, width, profiles, slopes, drainage, compaction, intersections and exclusions. KonstruktJS owns placed masonry and paving.

`update` returns changed IDs, removed IDs and a map of per-section results. Unchanged sections retain buffer identity. Section changes, nearby exclusion changes and local grid edits invalidate their affected batches. Replacements are staged before publication. Dispose old GPU resources in the host when replacing an entry. Use separate Corridor instances for independently streamed regions.

Set `metresPerPixel` from the host camera. Smaller loose pieces become `fines` records with position, diameter, projected area, material and color. The optional `gravelTexture(fines, { rock, tile, resolution })` adapter creates a repeating mipmapped texture for the receiving surface. Match UVs to the tile size in metres. Use `gravelCoverage(fines, { origin: [0,0], span: [8,4], resolution: [512,256], rock })` for a single-channel mask at the original locations. Each grain contributes the area of its overlap with each texel, using an equal-area square. Coverage saturates at one. Use the same input near a tile edge on both sides. The caller owns memory limits, texture reuse and disposal.

`gravelData(fines, { rock, seed, resolution, tile })` projects actual fractured chips into a periodic height field at three grain sizes. `resolution` ranges from 2 to 2,048. It returns linear RGBA albedo and tangent-space normal bytes without a renderer. `gravelMaps(data)` wraps those buffers as caller-owned Three.js textures. The example bakes one pair per rock type in a separate worker while the terrain loads. `gravelCoverage` accepts pixel dimensions whose product is at most 16,777,216.

## Three.js and workers

```js
import { mesh } from 'geolojs/three'
import { stoneMaterial, weatherTexture } from 'geolojs/webgpu'
import { GeologyWorker } from 'geolojs/client'

const jobs = new GeologyWorker()
const weather = weatherTexture(512)
const next = await jobs.build({ ...plan, lod: 'mid', revision: 6, joints: true, occlusion: { groundY: 0 } })
if (next) {
  for (const cell of next.cells) {
    const material = stoneMaterial(cell.material, {
      weather, waterline: -.09, moss: .85,
      joints: !!cell.joints, occlusion: !!cell.visibility, sourceCoordinates: !!cell.rockPositions
    })
    scene.add(mesh(cell, material))
  }
}
```

Use Three's WebGPURenderer with either backend for the node material. Provide caller-owned repeating `map`, `normalMap` and `roughnessMap` for metric triplanar texturing. With the classic WebGLRenderer, use `mesh(cell)` for vertex colors or `addTriplanarProjection` on a MeshStandardMaterial with maps. Optional generated maps are documented in [THIRD_PARTY.md](../THIRD_PARTY.md).

For fewer texture reads, pass `normalRoughness` for the base and `erosion: { normalHeight, tile: 1 }` for fine relief. Both linear maps store OpenGL tangent-space normal X and Y in red and green. Blue holds roughness in the first map and height in the second. The example packs these once on load.

Gohrisch uses `erosion: { normalHeight: sandstonePoreTexture(), tile: .72 }`. The optional base map is shared with red sandstone. The generated texture packs tangent normal XY, relative height and a broken rim mask into RGBA. The material recognizes the rim mask on textures from `sandstonePoreTexture()` and leaves unrelated alpha channels alone. For the raw 0.72 m tile, `sandstonePores(size, seed)` returns linear RGBA bytes. The demo's `?synthetic` option works for both Gohrisch forms.

The module worker transfers typed arrays. A newer job terminates its predecessor and resolves that request with null. A lower revision cannot displace a newer one. Keep the existing mesh visible until replacement buffers arrive. Check your current world revision again after any asynchronous texture work. Call `jobs.cancel()` on teardown. The host owns all geometry and material disposal.

`weatherTexture(size, seed)` creates a repeatable, caller-owned data texture for sediment, pores, streaks and moss. Water height remains in world space even when a slab carries its original bedding coordinates. For a separate surface scan pass `erosion: { heightMap, normalMap, tile: 1, stochastic: true }`. Both maps use linear data and repeat wrapping. The stochastic option blends three offset samples on each projection to suppress repetition. Use `debug` with `accessibility`, `moisture`, `moss`, `lichen`, `grain` or `roughness` to inspect a channel. These names also work with the demo query parameter `?debug=...`.

`laminaData(size, seed)` generates a periodic record of truncated cross-bedding in a renderer-free linear RGBA buffer. The channels carry light grains, iron, relief and vertical slope. Pass `laminae: laminaTexture()` and `formation: 'wall'`, `'shelf'` or `'pillar'` to the node material. Use `faceScan: true` only with the optional Rock Face diffuse map at `tile: 2.38`. The demo uses one normal and one height sample per projection for fine erosion. Add `?stochastic` to compare the costlier offset blend.

`bakeOcclusion(cell, options)` can also be run separately on indexed geometry with normals. It approximates local sky visibility with deterministic directional depth maps, up to 64 directions and a maximum resolution of 512. The optional ground plane is horizontal. The bake only sees geometry supplied to it, so a host can merge neighboring cells before baking when continuity across their boundaries matters.

The previous [procedural rocks and cliffs project](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs) remains accessible through `geolojs/legacy/planner`, `geolojs/legacy/compiler`, `geolojs/legacy/field`, `geolojs/legacy/materials` and the original RefinementWorker. Pass `now: () => performance.now()` to request timing from the legacy synchronous compiler.

## Reproducible checks

Run `npm run check` for geometry, worker parity, type checking, production bundling, package isolation and the [FELDEN field-edge benchmark](../demo/feldrain.json). Run `npm run benchmark` alone for fresh timings. Install Chromium with `npx playwright install chromium` and run `npm run qa` on a WebGPU-capable machine for the full check plus visual tests. `npm run test:visual` runs only the browser suite against a fresh build. The suite starts its own loopback server and saves captures in the ignored output directory.

The benchmark builds 73 stones from six runs, with a 5.84 m access gap. It checks level ground, the sampled slope, the supplied steep variant and an additional reverse-grade stress case. These two slopes add or subtract 0.32 × (z + 6) metres at each measured sample. The test measures 120 Fibonacci-sphere directions per stone, using both the outer support and the first radial surface crossing. The two measures distinguish unchanged extreme points from detail recessed into faces.

One local run of the measured slope on Node.js 24.14.0 gave the following results. Timings depend on the machine and other running workloads.

| Tier | CPU median | Triangles | Buffer bytes | Rock draws | Radial p95 vs near |
| --- | ---: | ---: | ---: | ---: | ---: |
| Near | 48.20 ms | 23,360 | 565,896 | 1 | — |
| Mid | 19.13 ms | 8,030 | 197,976 | 1 | 0.221 cm |
| Far | 10.27 ms | 3,066 | 78,840 | 1 | 0.469 cm |

The field-edge numbers exclude terrain, vegetation, lighting passes and the river scene. The benchmark reports median synchronous CPU time over seven measured builds after warm-up and writes `output/feldrain.json`. The time in the demo includes worker startup and may include texture loading.

The browser suite follows 33 camera positions over the field edge, the exposed wall with terrain depth, and the complete freestanding shell. At each LOD transition it also renders the previous level at the same pose. Two unlit masks isolate outline coverage and symmetric edge distance at 960 × 600. A separate comparison uses the shaded pixels. Rock draw counts exclude terrain and the canvas color conversion pass.

Run `npm run benchmark:creek` after a production build. Add `-- --gpu` for WebGPU, or compare builds with `npm run benchmark:creek -- ../previous-build .`. Both directories need a built `dist`. Comparisons alternate the two builds over four 31-frame passes at 1280 × 720. The timing includes CPU submission, rendering, color conversion and a synchronous one-pixel readback. Geometry counts include the reflection pass and exclude the static shadow map update.

One local Chromium comparison used the default surroundings of each version and the same camera path. The figures include the change of scenery. Use `--woodland` to keep the forest in both versions.

| Default creek | Rock triangles | Submitted triangles | Draws | WebGL 2 median | WebGPU median |
| --- | ---: | ---: | ---: | ---: | ---: |
| v0.2 woodland | 347,484 | 1,129,603 | 18 | 6.1 ms | 5.2 ms |
| v0.3 graybox | 25,699 | 42,953 | 10 | 2.6 ms | 3.8 ms |

[MIT](../LICENSE) · Max Liebscher
