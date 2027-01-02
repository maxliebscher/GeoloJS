<h1 align="center">GeoloJS</h1>
<p align="center">Procedural gorges, natural arches, riverbanks and soil for <strong>Three.js</strong> · WebGPU &amp; WebGL&nbsp;2</p>

<p align="center">
  <a href="https://github.com/maxliebscher/GeoloJS/stargazers"><img src="https://img.shields.io/github/stars/maxliebscher/GeoloJS?style=flat-square&amp;labelColor=1e2433&amp;color=d9ae74" alt="GitHub stars"></a>
  <a href="https://github.com/maxliebscher/GeoloJS/releases"><img src="https://img.shields.io/github/package-json/v/maxliebscher/GeoloJS?style=flat-square&amp;labelColor=1e2433&amp;color=434b63&amp;label=version" alt="Version"></a>
  <a href="https://github.com/maxliebscher/GeoloJS/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-434b63?style=flat-square&amp;labelColor=1e2433" alt="License MIT"></a>
  <a href="https://github.com/maxliebscher/GeoloJS/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/maxliebscher/GeoloJS/pages.yml?style=flat-square&amp;labelColor=1e2433&amp;branch=main&amp;label=build" alt="Build status"></a>
  <a href="https://threejs.org"><img src="https://img.shields.io/badge/three.js-r185%E2%80%93r188-434b63?style=flat-square&amp;labelColor=1e2433&amp;logo=threedotjs" alt="three.js r185 to r188"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/"><img src="https://img.shields.io/badge/WebGL%202%20%2B%20WebGPU-434b63?style=flat-square&amp;labelColor=1e2433" alt="WebGL 2 and WebGPU"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/"><img src="https://img.shields.io/badge/live-demo-434b63?style=flat-square&amp;labelColor=1e2433" alt="Live demo"></a>
  <a href="https://github.com/sponsors/maxliebscher"><img src="https://img.shields.io/badge/%E2%99%A5-sponsor-d9ae74?style=flat-square&amp;labelColor=1e2433" alt="Sponsor"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/open-lab.svg" width="328" alt="Open the live lab"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/GeoloJS-Launch.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/launch.jpg">
    <img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/launch.webp" width="100%" alt="Play the trailer with sound. Red-hot basalt columns shoot out of the ground and cool. Boulders crack, towers wear thin and a slab breaks out of a wall and slides home.">
  </picture></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/GeoloJS-Launch.mp4"><strong>Launch trailer · 31 seconds · Sound on</strong></a><br>
  <a href="https://maxliebscher.github.io/GeoloJS/?tour">World tour</a> ·
  <a href="#cabinet-of-curiosities">Gallery</a> ·
  <a href="#gorges-and-rockfall">Gorges</a> ·
  <a href="#landforms">Landforms</a> ·
  <a href="#natural-arches">Arches</a> ·
  <a href="#banks-and-cuts">Banks &amp; cuts</a> ·
  <a href="#quick-start">Quick&nbsp;start</a> ·
  <a href="#for-games">For games</a> ·
  <a href="https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md">Guide</a> ·
  <a href="https://github.com/maxliebscher/GeoloJS/blob/main/THIRD_PARTY.md">Sources</a> ·
  <a href="https://github.com/maxliebscher/GeoloJS/blob/main/LICENSE">MIT</a>
</p>

**[Take a geological world tour](https://maxliebscher.github.io/GeoloJS/?tour).** Travel from the sandstone gorges of Saxony to the lava flows of Iceland and the limestone pinnacles of Madagascar. Each of the 14 stops is a procedural study inspired by a real place. Touch the scene to pause. Choose **Explore** to keep that view and change the rock.

**[Follow the gorge](https://maxliebscher.github.io/GeoloJS/?view=gorge).** Walk beneath a wedged boulder, then compare the wall **Before** and **After** a rockfall. The missing stone lies in the streambed, down to the last fracture vertex.

**[Walk through a rock gate](https://maxliebscher.github.io/GeoloJS/?kind=arch).** Press **Tour** to pass under the sandstone roof. Select **Natural arches** again to try the desert span and the sea arch.

**[Bend a riverbank](https://maxliebscher.github.io/GeoloJS/?view=bank).** Choose **Edit line**. Lift the amber points, move the blue ones, then raise **Water** to see how much of the gravel bar disappears.

**[Cool a lava flow](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=organ).** Drag **Cooling** from slow to fast. The stout columns split into slim ones and the tangle above them tightens.

**[Pull a slab out of the wall](https://maxliebscher.github.io/GeoloJS/?view=cut).** Slide it home again. Every point on the fresh fracture has a mate on the other side.

GeoloJS builds rock formations, loose stones and gravel from a seed and a handful of numbers. The meshes are closed, come in three levels of detail and need no model files. The core runs in a browser, a worker or Node.js.

## Cabinet of curiosities

Every picture opens a live scene. **Random** (or **R**) picks a different example and generates a new seed. **Vary scene** keeps your settings and generates the next variation. Back returns to the previous result. Use **← →** to step through the 58 examples. On a phone, swipe across **Browse**. Open **Browse** to pick a picture or start the **World tour**. Scroll over a menu to change just that setting.

In **Formations**, select a family again to cycle through its shapes. Drag the slider to change the rock. **Download 3D** saves the rocks as a GLB file.

To explore a fracture, open **Cross-section** and drag the slab directly or use **Move slab**. Drag the wall to rotate the view. If you have a different rock selected, choose **Try sandstone slab**. **Flip** shows the opposite side.

Use your browser’s Back button to undo a choice. **Help → Copy scene link** shares the current rock, surface, variation and slider settings. Gorge links remember the distance along the walk. Free camera angles stay local.

### Gorges and rockfall

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?view=gorge"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/gorge-saxony.webp" width="100%" alt="A fresh break above fallen Elbe sandstone in a wooded ravine"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?view=gorge&amp;gorge=alpine&amp;walk=42"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/gorge-alpine.webp" width="49%" alt="A blue-green Alpine river narrows between inclined beds of limestone"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?view=gorge&amp;gorge=slot&amp;walk=37.6"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/gorge-slot.webp" width="49%" alt="The dry floor of a winding slot canyon in red sandstone"></a>
</p>

The gallery opens at the bend in each picture. **Reset** takes you to the start. Drag to look around. Scroll, press **W** or **S**, or use the **Walk** slider. **Next stop** jumps between viewpoints. The play button starts a guided walk. Choose **Before** to restore the intact ledge and **After** to release the block. Press **After** again to replay it. Try the [wedged stone](https://maxliebscher.github.io/GeoloJS/?view=gorge&walk=25) or the [weathering hollows](https://maxliebscher.github.io/GeoloJS/?view=gorge&walk=83).

The [gorge generator](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#gorges-and-rockfall) follows a line of metre-scale station cuts. It returns closed rock bodies, an open bed, contact points and the matching faces of each fall. Stream sections independently and mix detail levels at a shared cut. [Cast a ray](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#testing-clearance) to find the floor or test headroom under a boulder. **Download 3D** includes the closed walls, debris, channel and station plan.

### Landforms

<p>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=fold"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-fold.webp" width="100%" alt="Pale sandstone layers bending around a fold and continuing into the next trough"></a>
</p>

Follow the pale band through the [folded beds](https://maxliebscher.github.io/GeoloJS/?kind=landform&variant=fold). The stone keeps its original bedding coordinates as the layers bend. In [honeycomb sandstone](https://maxliebscher.github.io/GeoloJS/?kind=landform&variant=tafoni), erosion joins neighbouring cavities beneath a harder roof.

<p>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=tafoni"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-tafoni.webp" width="49%" alt="Clusters of cavities in orange sandstone"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=graniteTor"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-graniteTor.webp" width="49%" alt="Rounded joint blocks in a granite tor"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=talus"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-talus.webp" width="49%" alt="A scree fan below a limestone headwall"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=pavement"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-pavement.webp" width="49%" alt="Solution fissures across a limestone pavement"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=mesa"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-mesa.webp" width="49%" alt="Flat caprock and a fluted debris skirt on a desert mesa"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=seaStack"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-seaStack.webp" width="49%" alt="A sea stack and a chain of low rocks at the waterline"></a>
</p>

<p>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=rocheMoutonnee"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-rocheMoutonnee.webp" width="49%" alt="Glacial grooves lead up a gentle granite slope to a broken edge"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=landform&amp;variant=potholes"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/landform-potholes.webp" width="49%" alt="Deep cylindrical pools in a basalt bench"></a>
</p>

In [ice-carved granite](https://maxliebscher.github.io/GeoloJS/?kind=landform&variant=rocheMoutonnee), follow the grooves uphill. Turn the rock around and increase **Plucking** to open the steps on its steep face. In [glacial potholes](https://maxliebscher.github.io/GeoloJS/?kind=landform&variant=potholes), change **Scour** to see separate basins join.

Select **Landforms** again to move through all nine examples. Try changing **Debris** on the scree fan and **Waves** on the sea stack. All three detail levels share a summit. The [guide](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#landforms) shows the placement and collision data.

### Natural arches

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=arch"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/arch-gate.webp" width="100%" alt="A dark sandstone gate with a low vaulted roof and ferns on sheltered ledges"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=arch&amp;variant=bridge"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/arch-bridge.webp" width="49%" alt="A long red sandstone arch above a clear passage"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=arch&amp;variant=seaArch"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/arch-seaArch.webp" width="49%" alt="An inclined limestone arch reflected in coastal water"></a>
</p>

Each [arch](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#natural-arches) has a continuous roof, two ground contacts and a passage through the rock. The far mesh uses 1,584 triangles. A shared, optional material map adds small branching fractures.

### Banks and cuts

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?bank=loess"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/bank-loess.webp" width="49%" alt="A wooded loess bluff above water and a gravel bar"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?bank=chalk"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/bank-chalk.webp" width="49%" alt="Pale chalk coast cut by dark joints"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?bank=sandstone"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/bank-sandstone.webp" width="49%" alt="Thick sandstone beds exposed in a dry cutting"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?bank=slate"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/bank-slate.webp" width="49%" alt="Slanting slate sheets and fallen fragments in a gorge"></a>
</p>

The same [line generator](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#banks-and-cuts) follows a bend through loess, chalk, sandstone or slate. **Download 3D** saves the closed wall, its colors, four masks and the metric control points in a GLB. The water, plants and loose gravel stay in the demo.

For a closer look underground, compare [loess over gravel](https://maxliebscher.github.io/GeoloJS/?preset=loessOverGravel), [clay over chalk](https://maxliebscher.github.io/GeoloJS/?preset=clayOverChalk), a [river terrace](https://maxliebscher.github.io/GeoloJS/?preset=riverTerrace) and [forest soil](https://maxliebscher.github.io/GeoloJS/?preset=forestBrownEarth).

### Born in fire

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=organ"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/organ.webp" width="49%" alt="Stout basalt columns below a tangle of slimmer ones, with fallen drums in front"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=rosette"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/rosette.webp" width="49%" alt="Basalt columns arranged like petals around a dark core"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=causeway"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/causeway.webp" width="98%" alt="Hexagonal basalt steps descending into the sea"></a>
</p>

[Organ pipes](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=organ) follow Svartifoss in Iceland, and the [rosette](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=rosette) follows Hljóðaklettar. On the [causeway](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=causeway), cross joints break the columns into steps with shallow ball-and-socket faces.

### Grown in the ground

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=concretion&amp;variant=split"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/split.webp" width="49%" alt="Round boulders cut open to show calcite veins"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=concretion&amp;variant=trovant"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/trovant.webp" width="49%" alt="Swollen sandstone boulders with merging lobes"></a>
</p>

[Septarian boulders](https://maxliebscher.github.io/GeoloJS/?kind=concretion&variant=split) crack from the inside and fill with calcite, like those on Koekohe Beach in New Zealand. [Trovants](https://maxliebscher.github.io/GeoloJS/?kind=concretion&variant=trovant) from Romania swell into lobes.

### Worn by ice and wind

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=spires"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/spires.webp" width="49%" alt="Banded hoodoo towers with hard caps"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=goblins"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/goblins.webp" width="49%" alt="Squat red goblins with thin necks"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=chimneys"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/chimneys.webp" width="49%" alt="Pale cones carrying dark cap stones"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=mushroom"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/mushroom.webp" width="49%" alt="A white chalk mushroom on a narrow stem"></a>
</p>

All towers of one site cut through the same beds, so a hard layer stands out at the same height on each. Compare the [spires](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=spires) of Bryce Canyon and the [goblins](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=goblins) of Utah with Cappadocian [fairy chimneys](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=chimneys) and a chalk [mushroom](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=mushroom) from the White Desert.

### Sharpened by rain

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=corridor"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/corridor.webp" width="32%" alt="Fluted limestone blades around a narrow passage"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=maze"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/maze.webp" width="32%" alt="A dense forest of limestone blades"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=blade"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/blade.webp" width="32%" alt="Single fluted limestone blades"></a>
</p>

The [corridor](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=corridor) through Madagascar's tsingy stays wide enough for a player. The [maze](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=maze) follows a joint network. [Single blades](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=blade) are there for your own layouts.

### Down to the creek

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?environment=woodland"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/creek.webp" width="98%" alt="A red sandstone wall above a creek with a fallen slab and rounded cobbles"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?view=cut"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/section.webp" width="32%" alt="A section through red sandstone with a slab pulled out of its socket"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?rock=gohrisch&amp;environment=woodland"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/gohrisch.webp" width="32%" alt="Dark, pitted Elbe sandstone ledges in a forest"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?rock=granite&amp;environment=woodland"><img src="https://raw.githubusercontent.com/maxliebscher/GeoloJS/main/docs/media/granite.webp" width="32%" alt="Rounded granite blocks above a creek"></a>
</p>

Follow one [red sandstone](https://maxliebscher.github.io/GeoloJS/?environment=woodland) from the bedrock to slabs, river cobbles and the gravel on a path. [Elbe sandstone](https://maxliebscher.github.io/GeoloJS/?rock=gohrisch&environment=woodland), [limestone](https://maxliebscher.github.io/GeoloJS/?rock=limestone&environment=woodland) and [granite](https://maxliebscher.github.io/GeoloJS/?rock=granite&environment=woodland) break and weather in their own ways.

### Stone surfaces

Compare [banded gneiss](https://maxliebscher.github.io/GeoloJS/?surface=gneiss), [travertine](https://maxliebscher.github.io/GeoloJS/?surface=travertine&view=stones) or [desert varnish](https://maxliebscher.github.io/GeoloJS/?surface=varnish&view=cut) in **Cliff & creek**, **Cross-section**, **Individual stones** and **Field edge**. Pick a rock under **Shape** to get its natural appearance. **Surface** changes the finish while keeping the camera and geometry in place. Pick the rock again or choose **Original rock** to restore its own surface.

All ten [procedural finishes](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#stone-surfaces) supply tileable color, normals, roughness and height without scans or a renderer.

## Quick start

Install GeoloJS next to Three.js.

```sh
npm install geolojs three
```

```js
import { compile } from 'geolojs'
import { mesh } from 'geolojs/three'

const site = compile({
  seed: 42, lod: 'near',
  formations: [
    { id: 'pipes', kind: 'basalt', form: 'organ', cooling: .35 },
    { id: 'gorge', kind: 'tsingy', form: 'corridor', rain: .6, x: 14 }
  ],
  pieces: [{ id: 'drum', kind: 'drum', rock: 'basalt', x: 1, z: 3, size: [1.1, .45, .43] }]
})
for (const cell of site.cells) scene.add(mesh(cell))
```

This uses vertex colors and works with any Three.js renderer. For weathering, moss, wet banks and close-up relief, use the [node material](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#threejs-and-workers). It runs on `WebGPURenderer` with either backend.

## For games

| You need | GeoloJS gives you |
| --- | --- |
| Few draw calls | One indexed buffer per rock type and cell |
| Distance levels | `near`, `mid` and `far` share a plan. Each arch uses 24,768, 6,240 and 1,584 triangles. |
| Collision | Convex prisms follow the arch and keep the opening clear. Columns, towers and blades have individual prisms. |
| A curved bank | [Paired toe and crest points](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#banks-and-cuts), local edits and stable seams between levels |
| Pits and trenches | [Layered soil cuts](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#soil-profiles) with sampled contacts, roots and loose gravel |
| Your own terrain | [Pass your triangles](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#ground-and-contacts), and stones rest on the faces you draw |
| Vegetation | [Seeded planting points](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#vegetation-and-ground-cover) with face normals and interpolated bank masks |
| Rivers | [Wet rock and moss](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#streams-and-moisture) that follow a sloping water surface |
| Background builds | [Module worker](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md#threejs-and-workers) with transferred buffers |
| Another engine | GLB export in the lab, plain typed arrays in the core |

The [guide](https://github.com/maxliebscher/GeoloJS/blob/main/docs/guide.md) covers every option, from process values and fractures to roadside gravel.

## Run locally

Use Node.js 24 and run `npm ci` followed by `npm run dev`. Open the address printed by Vite. Drag to rotate and scroll or pinch to zoom. **Reset** recenters the camera and **Tour** starts a short camera move. The example pauses when idle and caps motion at 60 fps. Use `?gl` to force WebGL 2, `?raw` for rock vertex colors or `?synthetic` to omit both optional scans. Start on a [shelf](https://maxliebscher.github.io/GeoloJS/?form=shelf), [cut pillar](https://maxliebscher.github.io/GeoloJS/?form=pillar&view=cut), [specimen group](https://maxliebscher.github.io/GeoloJS/?view=stones) or [measured field edge](https://maxliebscher.github.io/GeoloJS/?view=field). The parameters `rock`, `seed`, `lod` and `slope` also accept the values used by the example.

To install your own build, run `npm pack` here, then install the resulting tarball in the consuming project with `npm install /path/to/geolojs-0.10.0.tgz`. The core imports no renderer and has no clock, camera, editor, network requests or animation loop.

Run `npm run film` to render the original 31-second launch trailer from the demo. It needs ffmpeg.

## Sources and license

The forms are procedural interpretations. Field references guide their shapes. The package contains no survey data, photographs or scan meshes. [THIRD_PARTY.md](https://github.com/maxliebscher/GeoloJS/blob/main/THIRD_PARTY.md) lists the papers behind them and the optional surface maps in the demo. GeoloJS is [MIT licensed](https://github.com/maxliebscher/GeoloJS/blob/main/LICENSE).
