<h1 align="center">GeoloJS</h1>
<p align="center">Strange stone, grown from a seed, for <strong>Three.js</strong> · WebGPU &amp; WebGL&nbsp;2</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/"><img src="docs/media/open-lab.svg" width="328" alt="Open the live lab"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/GeoloJS-Launch.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/launch.jpg">
    <img src="docs/media/launch.webp" width="100%" alt="Play the trailer with sound. Red-hot basalt columns shoot out of the ground and cool. Boulders crack, towers wear thin and a slab breaks out of a wall and slides home.">
  </picture></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/GeoloJS-Launch.mp4"><strong>Launch trailer · 31 seconds · Sound on</strong></a><br>
  <a href="#cabinet-of-curiosities">Gallery</a> ·
  <a href="#quick-start">Quick&nbsp;start</a> ·
  <a href="#for-games">For games</a> ·
  <a href="docs/guide.md">Guide</a> ·
  <a href="THIRD_PARTY.md">Sources</a> ·
  <a href="LICENSE">MIT</a>
</p>

**[Cool a lava flow](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=organ).** Drag **Cooling** from slow to fast. The stout columns split into slim ones and the tangle above them tightens.

**[Pull a slab out of the wall](https://maxliebscher.github.io/GeoloJS/?view=cut).** Slide it home again. Every point on the fresh fracture has a mate on the other side.

GeoloJS builds rock formations, loose stones and gravel from a seed and a handful of numbers. The meshes are closed, come in three levels of detail and need no model files. The core runs in a browser, a worker or Node.js.

## Cabinet of curiosities

Every picture opens a live scene. In **Rock formations**, choose a shape and drag its slider. **New variation** generates another example. **Download 3D** saves the rocks as a GLB file.

To explore a fracture, open **Cross-section** and drag **Move slab**. If you have a different rock selected, choose **Try sandstone slab**. **Flip** shows the opposite side.

Use your browser’s Back button to undo a choice. **Help → Copy scene link** shares the current rock, surface, variation and slider settings. Camera movement stays local.

### Born in fire

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=organ"><img src="docs/media/organ.webp" width="49%" alt="Stout basalt columns below a tangle of slimmer ones, with fallen drums in front"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=rosette"><img src="docs/media/rosette.webp" width="49%" alt="Basalt columns arranged like petals around a dark core"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=basalt&amp;variant=causeway"><img src="docs/media/causeway.webp" width="98%" alt="Hexagonal basalt steps descending into the sea"></a>
</p>

[Organ pipes](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=organ) follow Svartifoss in Iceland, and the [rosette](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=rosette) follows Hljóðaklettar. On the [causeway](https://maxliebscher.github.io/GeoloJS/?kind=basalt&variant=causeway), cross joints break the columns into steps with shallow ball-and-socket faces.

### Grown in the ground

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=concretion&amp;variant=split"><img src="docs/media/split.webp" width="49%" alt="Round boulders cut open to show calcite veins"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=concretion&amp;variant=trovant"><img src="docs/media/trovant.webp" width="49%" alt="Swollen sandstone boulders with merging lobes"></a>
</p>

[Septarian boulders](https://maxliebscher.github.io/GeoloJS/?kind=concretion&variant=split) crack from the inside and fill with calcite, like those on Koekohe Beach in New Zealand. [Trovants](https://maxliebscher.github.io/GeoloJS/?kind=concretion&variant=trovant) from Romania swell into lobes.

### Worn by ice and wind

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=spires"><img src="docs/media/spires.webp" width="49%" alt="Banded hoodoo towers with hard caps"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=goblins"><img src="docs/media/goblins.webp" width="49%" alt="Squat red goblins with thin necks"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=chimneys"><img src="docs/media/chimneys.webp" width="49%" alt="Pale cones carrying dark cap stones"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&amp;variant=mushroom"><img src="docs/media/mushroom.webp" width="49%" alt="A white chalk mushroom on a narrow stem"></a>
</p>

All towers of one site cut through the same beds, so a hard layer stands out at the same height on each. Compare the [spires](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=spires) of Bryce Canyon and the [goblins](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=goblins) of Utah with Cappadocian [fairy chimneys](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=chimneys) and a chalk [mushroom](https://maxliebscher.github.io/GeoloJS/?kind=hoodoo&variant=mushroom) from the White Desert.

### Sharpened by rain

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=corridor"><img src="docs/media/corridor.webp" width="32%" alt="Fluted limestone blades around a narrow passage"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=maze"><img src="docs/media/maze.webp" width="32%" alt="A dense forest of limestone blades"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?kind=tsingy&amp;variant=blade"><img src="docs/media/blade.webp" width="32%" alt="Single fluted limestone blades"></a>
</p>

The [corridor](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=corridor) through Madagascar's tsingy stays wide enough for a player. The [maze](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=maze) follows a joint network. [Single blades](https://maxliebscher.github.io/GeoloJS/?kind=tsingy&variant=blade) are there for your own layouts.

### Down to the creek

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?environment=woodland"><img src="docs/media/creek.webp" width="98%" alt="A red sandstone wall above a creek with a fallen slab and rounded cobbles"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GeoloJS/?view=cut"><img src="docs/media/section.webp" width="32%" alt="A section through red sandstone with a slab pulled out of its socket"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?rock=gohrisch&amp;environment=woodland"><img src="docs/media/gohrisch.webp" width="32%" alt="Dark, pitted Elbe sandstone ledges in a forest"></a>
  <a href="https://maxliebscher.github.io/GeoloJS/?rock=granite&amp;environment=woodland"><img src="docs/media/granite.webp" width="32%" alt="Rounded granite blocks above a creek"></a>
</p>

Follow one [red sandstone](https://maxliebscher.github.io/GeoloJS/?environment=woodland) from the bedrock to slabs, river cobbles and the gravel on a path. [Elbe sandstone](https://maxliebscher.github.io/GeoloJS/?rock=gohrisch&environment=woodland), [limestone](https://maxliebscher.github.io/GeoloJS/?rock=limestone&environment=woodland) and [granite](https://maxliebscher.github.io/GeoloJS/?rock=granite&environment=woodland) break and weather in their own ways.

### Stone surfaces

Compare [banded gneiss](https://maxliebscher.github.io/GeoloJS/?surface=gneiss), [travertine](https://maxliebscher.github.io/GeoloJS/?surface=travertine&view=stones) or [desert varnish](https://maxliebscher.github.io/GeoloJS/?surface=varnish&view=cut) in **Cliff & creek**, **Cross-section**, **Individual stones** and **Field edge**. Pick a rock under **Shape** to get its natural appearance. **Surface** changes the finish while keeping the camera and geometry in place. Pick the rock again or choose **Original rock** to restore its own surface.

All ten [procedural finishes](docs/guide.md#stone-surfaces) supply tileable color, normals, roughness and height without scans or a renderer.

## Quick start

GeoloJS is not on npm yet. Install it from GitHub next to Three.js.

```sh
npm install three@0.185 https://github.com/maxliebscher/GeoloJS/archive/refs/heads/main.tar.gz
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

This uses vertex colors and works with any Three.js renderer. For weathering, moss, wet banks and close-up relief, use the [node material](docs/guide.md#threejs-and-workers). It runs on `WebGPURenderer` with either backend.

## For games

| You need | GeoloJS gives you |
| --- | --- |
| Few draw calls | One indexed buffer per rock type and cell |
| Distance levels | `near`, `mid` and `far` share a plan. The spires go from 26,572 to 10,248 to 2,456 triangles. |
| Collision | One convex prism per column, tower or blade. The prisms keep the tsingy corridor open for a body of 0.3 m radius. |
| Pits and trenches | [Layered soil cuts](docs/guide.md#soil-profiles) with sampled contacts, roots and loose gravel |
| Your own terrain | [Pass your triangles](docs/guide.md#ground-and-contacts), and stones rest on the faces you draw |
| Rivers | [Wet rock and moss](docs/guide.md#streams-and-moisture) that follow a sloping water surface |
| No stalls | [Module worker](docs/guide.md#threejs-and-workers) with transferred buffers |
| Another engine | GLB export in the lab, plain typed arrays in the core |

The [guide](docs/guide.md) covers every option, from process values and fractures to roadside gravel.

## Run locally

Use Node.js 24 and run `npm ci` followed by `npm run dev`. Open [the local demo](http://127.0.0.1:8796/). Drag to rotate and scroll or pinch to zoom. **Reset** recenters the camera and **Tour** starts a short camera move. The example pauses when idle and caps motion at 60 fps. Use `?gl` to force WebGL 2, `?raw` for rock vertex colors or `?synthetic` to omit both optional scans. Start on a [shelf](https://maxliebscher.github.io/GeoloJS/?form=shelf), [cut pillar](https://maxliebscher.github.io/GeoloJS/?form=pillar&view=cut), [specimen group](https://maxliebscher.github.io/GeoloJS/?view=stones) or [measured field edge](https://maxliebscher.github.io/GeoloJS/?view=field). The parameters `rock`, `seed`, `lod` and `slope` also accept the values used by the example.

To install your own build, run `npm pack` here, then install the resulting tarball in the consuming project with `npm install /path/to/geolojs-0.6.1.tgz`. Install `three@0.185.0` for the adapters. The core imports no renderer and has no clock, camera, editor, network requests or animation loop.

The trailer renders from the same demo with `npm run film`. It needs ffmpeg.

## Sources and license

The forms are procedural interpretations. No survey, scan or photograph of the named places is used. [THIRD_PARTY.md](THIRD_PARTY.md) lists the papers behind them and the optional surface maps in the demo. GeoloJS is [MIT licensed](LICENSE).
